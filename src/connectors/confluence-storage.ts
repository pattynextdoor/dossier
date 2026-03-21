// Confluence storage format to Markdown converter.
// Pure function: takes Confluence storage format XHTML string, returns markdown.
// This lives in the connector layer because format conversion is mechanical
// work that belongs here, not in the synthesis pipeline.
//
// Uses regex/string-based conversion rather than a full DOM parser.
// Handles the 90% case of Confluence content: headings, paragraphs, inline
// formatting, lists, tables, code macros, info/note/warning/tip panels,
// images, and attachments.

/**
 * Convert Confluence storage format (XHTML with Atlassian custom elements)
 * to a standard markdown string.
 */
export function confluenceStorageToMarkdown(html: string): string {
  if (!html || !html.trim()) return "";

  let md = html;

  // --- Confluence-specific macros (must run before generic HTML handling) ---

  // Code blocks: <ac:structured-macro ac:name="code"> with optional language param
  // and <ac:plain-text-body><![CDATA[...]]></ac:plain-text-body>
  md = md.replace(
    /<ac:structured-macro\s+ac:name="code">([\s\S]*?)<\/ac:structured-macro>/gi,
    (_match, inner: string) => {
      const langMatch = inner.match(
        /<ac:parameter\s+ac:name="language">([^<]+)<\/ac:parameter>/i
      );
      const lang = langMatch ? langMatch[1] : "";
      const bodyMatch = inner.match(
        /<ac:plain-text-body><!\[CDATA\[([\s\S]*?)\]\]><\/ac:plain-text-body>/i
      );
      const code = bodyMatch ? bodyMatch[1] : "";
      return `\n\n\`\`\`${lang}\n${code}\n\`\`\`\n\n`;
    }
  );

  // Info/note/warning/tip panels → blockquotes
  md = md.replace(
    /<ac:structured-macro\s+ac:name="(info|note|warning|tip)">([\s\S]*?)<\/ac:structured-macro>/gi,
    (_match, name: string, inner: string) => {
      const bodyMatch = inner.match(
        /<ac:rich-text-body>([\s\S]*?)<\/ac:rich-text-body>/i
      );
      const label = name.charAt(0).toUpperCase() + name.slice(1);
      // Recursively convert the inner content, then prefix with blockquote
      const bodyHtml = bodyMatch ? bodyMatch[1] : "";
      // Strip paragraph tags from inner content for clean blockquote
      const bodyText = stripSimpleHtml(bodyHtml);
      return `\n\n> **${label}:** ${bodyText}\n\n`;
    }
  );

  // Images with attachment filename
  md = md.replace(
    /<ac:image[^>]*>[\s\S]*?<ri:attachment\s+ri:filename="([^"]+)"[^>]*\/>[\s\S]*?<\/ac:image>/gi,
    (_match, filename: string) => `[attachment: ${filename}]`
  );

  // Any remaining ac:image tags
  md = md.replace(/<ac:image[^>]*>[\s\S]*?<\/ac:image>/gi, "[image]");

  // Unsupported macros → [macro: name]
  md = md.replace(
    /<ac:structured-macro\s+ac:name="([^"]+)"[^>]*>[\s\S]*?<\/ac:structured-macro>/gi,
    (_match, name: string) => `[macro: ${name}]`
  );

  // Strip remaining ac: and ri: tags
  md = md.replace(/<\/?(?:ac|ri):[^>]*>/gi, "");

  // --- Standard HTML elements ---

  // Headings h1-h6
  md = md.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_match, level: string, content: string) => {
    const hashes = "#".repeat(Number(level));
    return `\n\n${hashes} ${stripSimpleHtml(content)}\n\n`;
  });

  // Horizontal rules
  md = md.replace(/<hr\s*\/?>/gi, "\n\n---\n\n");

  // Line breaks
  md = md.replace(/<br\s*\/?>/gi, "\n");

  // Tables — need to handle before generic tag stripping
  md = md.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (_match, tableInner: string) => {
    return convertTable(tableInner);
  });

  // Unordered lists
  md = md.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, (_match, inner: string) => {
    const items = extractListItems(inner);
    return "\n\n" + items.map((item) => `- ${stripSimpleHtml(item)}`).join("\n") + "\n\n";
  });

  // Ordered lists
  md = md.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (_match, inner: string) => {
    const items = extractListItems(inner);
    return (
      "\n\n" +
      items.map((item, i) => `${i + 1}. ${stripSimpleHtml(item)}`).join("\n") +
      "\n\n"
    );
  });

  // Paragraphs
  md = md.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (_match, content: string) => {
    return `\n\n${content}\n\n`;
  });

  // Inline formatting — applied after block structure is resolved
  md = md.replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, "**$1**");
  md = md.replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, "**$1**");
  md = md.replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, "*$1*");
  md = md.replace(/<i[^>]*>([\s\S]*?)<\/i>/gi, "*$1*");
  md = md.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, "`$1`");

  // Links
  md = md.replace(
    /<a\s+[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi,
    (_match, href: string, text: string) => `[${stripSimpleHtml(text)}](${href})`
  );

  // Images (standard HTML img tags)
  md = md.replace(/<img[^>]*>/gi, "[image]");

  // Strip any remaining HTML tags but keep their text content
  md = md.replace(/<[^>]+>/g, "");

  // --- Cleanup ---

  // Decode common HTML entities
  md = md.replace(/&amp;/g, "&");
  md = md.replace(/&lt;/g, "<");
  md = md.replace(/&gt;/g, ">");
  md = md.replace(/&quot;/g, '"');
  md = md.replace(/&#39;/g, "'");
  md = md.replace(/&nbsp;/g, " ");

  // Collapse 3+ newlines down to 2
  md = md.replace(/\n{3,}/g, "\n\n");

  // Trim leading/trailing whitespace
  md = md.trim();

  return md;
}

// --- Helpers ---

/**
 * Strip simple HTML tags from a string, keeping text content.
 * Used for inner content of headings, list items, etc.
 */
function stripSimpleHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, "**$1**")
    .replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, "**$1**")
    .replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, "*$1*")
    .replace(/<i[^>]*>([\s\S]*?)<\/i>/gi, "*$1*")
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, "`$1`")
    .replace(/<a\s+[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, "[$2]($1)")
    .replace(/<[^>]+>/g, "")
    .trim();
}

/**
 * Extract list item contents from the inner HTML of a ul/ol.
 */
function extractListItems(listHtml: string): string[] {
  const items: string[] = [];
  const re = /<li[^>]*>([\s\S]*?)<\/li>/gi;
  let match;
  while ((match = re.exec(listHtml)) !== null) {
    items.push(match[1]);
  }
  return items;
}

/**
 * Convert an HTML table to markdown table format.
 * Treats the first row as a header regardless of th vs td.
 */
function convertTable(tableHtml: string): string {
  // Strip tbody wrapper if present
  const inner = tableHtml.replace(/<\/?tbody[^>]*>/gi, "");

  // Extract rows
  const rows: string[][] = [];
  const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let rowMatch;
  while ((rowMatch = rowRe.exec(inner)) !== null) {
    const cells: string[] = [];
    const cellRe = /<(?:td|th)[^>]*>([\s\S]*?)<\/(?:td|th)>/gi;
    let cellMatch;
    while ((cellMatch = cellRe.exec(rowMatch[1])) !== null) {
      cells.push(stripSimpleHtml(cellMatch[1]));
    }
    if (cells.length > 0) {
      rows.push(cells);
    }
  }

  if (rows.length === 0) return "";

  const colCount = Math.max(...rows.map((r) => r.length));
  const lines: string[] = [];

  for (let i = 0; i < rows.length; i++) {
    const cells = rows[i];
    while (cells.length < colCount) cells.push("");
    lines.push("| " + cells.join(" | ") + " |");
    if (i === 0) {
      lines.push("| " + cells.map(() => "---").join(" | ") + " |");
    }
  }

  return "\n\n" + lines.join("\n") + "\n\n";
}
