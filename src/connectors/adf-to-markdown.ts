// ADF (Atlassian Document Format) to Markdown converter.
// Pure function: takes an ADF JSON document, returns a markdown string.
// This lives in the connector layer because format conversion is mechanical
// work that belongs here, not in the synthesis pipeline.

export interface AdfNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: AdfNode[];
  text?: string;
  marks?: AdfMark[];
}

interface AdfMark {
  type: string;
  attrs?: Record<string, unknown>;
}

// Track whether we are inside a list item so paragraph nodes
// can skip the trailing double-newline that would break list formatting.
interface ConvertContext {
  insideListItem: boolean;
  orderedListCounter: number;
}

function defaultContext(): ConvertContext {
  return { insideListItem: false, orderedListCounter: 0 };
}

/**
 * Convert an ADF JSON document (or null/undefined) to a markdown string.
 * Accepts `unknown` so callers don't need to cast API responses.
 */
export function adfToMarkdown(doc: unknown): string {
  if (!doc || typeof doc !== "object") return "";
  const node = doc as AdfNode;
  if (!node.content || node.content.length === 0) return "";
  return convertNodes(node.content, defaultContext()).trimEnd() + "\n";
}

function convertNodes(nodes: AdfNode[], ctx: ConvertContext): string {
  return nodes.map((node) => convertNode(node, ctx)).join("");
}

function convertNode(node: AdfNode, ctx: ConvertContext): string {
  switch (node.type) {
    case "paragraph":
      return convertParagraph(node, ctx);
    case "heading":
      return convertHeading(node, ctx);
    case "bulletList":
      return convertBulletList(node, ctx);
    case "orderedList":
      return convertOrderedList(node, ctx);
    case "listItem":
      return convertListItem(node, ctx);
    case "codeBlock":
      return convertCodeBlock(node);
    case "blockquote":
      return convertBlockquote(node, ctx);
    case "rule":
      return "---\n\n";
    case "table":
      return convertTable(node, ctx);
    case "tableRow":
      return convertTableRow(node, ctx);
    case "tableCell":
    case "tableHeader":
      return convertTableCell(node, ctx);
    case "mediaSingle":
    case "media":
      return "[attachment]\n\n";
    case "text":
      return applyMarks(node.text ?? "", node.marks);
    case "inlineCard":
      return convertInlineCard(node);
    case "mention":
      return (node.attrs?.text as string) ?? "";
    case "emoji":
      return (node.attrs?.shortName as string) ?? "";
    case "hardBreak":
      return "\n";
    default:
      // Unknown node: recurse into children and extract whatever text we can.
      if (node.content) {
        return convertNodes(node.content, ctx);
      }
      return node.text ?? "";
  }
}

// -- Block nodes --

function convertParagraph(node: AdfNode, ctx: ConvertContext): string {
  const text = inlineContent(node, ctx);
  // Inside a list item, paragraphs should not add extra blank lines.
  if (ctx.insideListItem) {
    return text;
  }
  return text + "\n\n";
}

function convertHeading(node: AdfNode, ctx: ConvertContext): string {
  const level = Math.min(Math.max(Number(node.attrs?.level) || 1, 1), 6);
  const hashes = "#".repeat(level);
  const text = inlineContent(node, ctx);
  return `${hashes} ${text}\n\n`;
}

function convertBulletList(node: AdfNode, ctx: ConvertContext): string {
  if (!node.content) return "";
  const items = node.content
    .map((child) => {
      const inner = convertListItemContent(child, ctx);
      return `- ${inner}`;
    })
    .join("\n");
  return items + "\n\n";
}

function convertOrderedList(node: AdfNode, ctx: ConvertContext): string {
  if (!node.content) return "";
  let counter = 0;
  const items = node.content
    .map((child) => {
      counter++;
      const inner = convertListItemContent(child, ctx);
      return `${counter}. ${inner}`;
    })
    .join("\n");
  return items + "\n\n";
}

function convertListItem(node: AdfNode, ctx: ConvertContext): string {
  // This is only reached if a listItem appears outside a list wrapper,
  // which shouldn't happen normally. Handle gracefully.
  return convertListItemContent(node, ctx);
}

function convertListItemContent(node: AdfNode, ctx: ConvertContext): string {
  if (!node.content) return "";
  const listCtx: ConvertContext = { ...ctx, insideListItem: true };
  return node.content
    .map((child) => convertNode(child, listCtx))
    .join("")
    .trim();
}

function convertCodeBlock(node: AdfNode): string {
  const lang = (node.attrs?.language as string) ?? "";
  const code = extractText(node);
  return "```" + lang + "\n" + code + "\n```\n\n";
}

function convertBlockquote(node: AdfNode, ctx: ConvertContext): string {
  if (!node.content) return "";
  // Convert inner content, then prefix each line with >
  const inner = convertNodes(node.content, ctx).trimEnd();
  const quoted = inner
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
  return quoted + "\n\n";
}

// -- Table nodes --

function convertTable(node: AdfNode, ctx: ConvertContext): string {
  if (!node.content) return "";
  const rows = node.content.filter((r) => r.type === "tableRow");
  if (rows.length === 0) return "";

  const tableData = rows.map((row) => {
    const cells = (row.content ?? []).map((cell) => {
      return cellContent(cell, ctx);
    });
    return cells;
  });

  // Determine column count from the widest row.
  const colCount = Math.max(...tableData.map((r) => r.length));

  const lines: string[] = [];
  for (let i = 0; i < tableData.length; i++) {
    const cells = tableData[i];
    // Pad to colCount
    while (cells.length < colCount) cells.push("");
    lines.push("| " + cells.join(" | ") + " |");
    // After the first row, insert separator
    if (i === 0) {
      lines.push("| " + cells.map(() => "---").join(" | ") + " |");
    }
  }

  return lines.join("\n") + "\n\n";
}

function convertTableRow(node: AdfNode, ctx: ConvertContext): string {
  // Normally handled by convertTable; fallback for standalone usage.
  if (!node.content) return "";
  return node.content.map((c) => convertNode(c, ctx)).join("");
}

function convertTableCell(node: AdfNode, ctx: ConvertContext): string {
  return cellContent(node, ctx);
}

function cellContent(node: AdfNode, ctx: ConvertContext): string {
  if (!node.content) return "";
  const cellCtx: ConvertContext = { ...ctx, insideListItem: true };
  return node.content
    .map((child) => convertNode(child, cellCtx))
    .join("")
    .trim();
}

// -- Inline --

function convertInlineCard(node: AdfNode): string {
  const url = (node.attrs?.url as string) ?? "";
  return `[${url}](${url})`;
}

function inlineContent(node: AdfNode, ctx: ConvertContext): string {
  if (!node.content) return "";
  return node.content.map((child) => convertNode(child, ctx)).join("");
}

function applyMarks(text: string, marks?: AdfMark[]): string {
  if (!marks || marks.length === 0) return text;
  let result = text;
  for (const mark of marks) {
    switch (mark.type) {
      case "strong":
        result = `**${result}**`;
        break;
      case "em":
        result = `*${result}*`;
        break;
      case "code":
        result = "`" + result + "`";
        break;
      case "strike":
        result = `~~${result}~~`;
        break;
      case "link":
        result = `[${result}](${(mark.attrs?.href as string) ?? ""})`;
        break;
    }
  }
  return result;
}

// Extract raw text from a node tree (used for code blocks).
function extractText(node: AdfNode): string {
  if (node.text) return node.text;
  if (!node.content) return "";
  return node.content.map(extractText).join("");
}
