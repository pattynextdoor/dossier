// Slack mrkdwn to standard Markdown converter.
// Pure function: takes a Slack mrkdwn string, returns standard markdown.
// This lives in the connector layer because format conversion is mechanical
// work that belongs here, not in the synthesis pipeline.

/**
 * Convert Slack mrkdwn formatting to standard Markdown.
 *
 * Approach: split on code-block fences (```) so we never touch formatting
 * inside fenced blocks, then apply inline conversions on the non-code parts.
 */
export function slackMrkdwnToMarkdown(
  text: string,
  userMap?: Map<string, string>
): string {
  if (!text) return "";

  // Split on code block fences. Odd-indexed segments are inside code blocks.
  const segments = text.split("```");

  return segments
    .map((segment, i) => {
      // Odd indices are code block contents -- leave them untouched.
      if (i % 2 === 1) return "```" + segment + "```";
      return convertInline(segment, userMap);
    })
    .join("");
}

/**
 * Apply all inline mrkdwn-to-markdown conversions on a single text segment
 * that is known to be outside a code block.
 */
function convertInline(
  text: string,
  userMap?: Map<string, string>
): string {
  // We need to protect inline code spans from conversion too.
  // Split on backtick-delimited code spans; odd segments are inside code.
  const parts = text.split(/(`[^`]+`)/);

  return parts
    .map((part, i) => {
      // Odd indices are inline code spans -- leave them untouched.
      if (i % 2 === 1) return part;
      return convertFormattingAndLinks(part, userMap);
    })
    .join("");
}

/**
 * Convert formatting markers and special Slack link syntax in plain text
 * (no code spans or code blocks).
 */
function convertFormattingAndLinks(
  text: string,
  userMap?: Map<string, string>
): string {
  let result = text;

  // Channel references: <#C123|general> -> #general
  result = result.replace(/<#[A-Z0-9]+\|([^>]+)>/g, "#$1");

  // User mentions: <@U123> -> @DisplayName or @U123
  result = result.replace(/<@([A-Z0-9]+)>/g, (_match, userId: string) => {
    const name = userMap?.get(userId);
    return name ? `@${name}` : `@${userId}`;
  });

  // Links with display text: <url|text> -> [text](url)
  result = result.replace(/<([^|>]+)\|([^>]+)>/g, "[$2]($1)");

  // Bare links: <url> -> url
  result = result.replace(/<([^>]+)>/g, "$1");

  // Bold: *text* -> **text**
  // Use word-boundary-aware pattern to avoid matching stray asterisks.
  result = result.replace(/(?<![\\*])\*([^\s*](?:[^*]*[^\s*])?)\*(?!\*)/g, "**$1**");

  // Italic: _text_ -> *text*
  result = result.replace(/(?<!\\)_([^\s_](?:[^_]*[^\s_])?)_/g, "*$1*");

  // Strikethrough: ~text~ -> ~~text~~
  result = result.replace(/(?<!\\)~([^\s~](?:[^~]*[^\s~])?)~/g, "~~$1~~");

  return result;
}
