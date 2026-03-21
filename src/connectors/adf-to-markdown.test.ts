import { describe, it, expect } from "vitest";
import { adfToMarkdown } from "./adf-to-markdown";

// Helper to build a minimal ADF document wrapper.
function doc(...content: unknown[]) {
  return { type: "doc", content };
}

function para(...content: unknown[]) {
  return { type: "paragraph", content };
}

function text(value: string, marks?: unknown[]) {
  return { type: "text", text: value, ...(marks ? { marks } : {}) };
}

describe("adfToMarkdown", () => {
  // -- Edge cases --

  it("returns empty string for null input", () => {
    expect(adfToMarkdown(null)).toBe("");
  });

  it("returns empty string for undefined input", () => {
    expect(adfToMarkdown(undefined)).toBe("");
  });

  it("returns empty string for doc with empty content array", () => {
    expect(adfToMarkdown({ type: "doc", content: [] })).toBe("");
  });

  // -- Paragraphs --

  it("converts a simple paragraph", () => {
    const result = adfToMarkdown(doc(para(text("Hello world"))));
    expect(result).toBe("Hello world\n");
  });

  it("converts multiple paragraphs", () => {
    const result = adfToMarkdown(doc(para(text("First")), para(text("Second"))));
    expect(result).toBe("First\n\nSecond\n");
  });

  // -- Headings --

  it("converts heading level 1", () => {
    const result = adfToMarkdown(
      doc({ type: "heading", attrs: { level: 1 }, content: [text("Title")] })
    );
    expect(result).toBe("# Title\n");
  });

  it("converts heading level 2", () => {
    const result = adfToMarkdown(
      doc({ type: "heading", attrs: { level: 2 }, content: [text("Subtitle")] })
    );
    expect(result).toBe("## Subtitle\n");
  });

  it("converts heading level 3", () => {
    const result = adfToMarkdown(
      doc({ type: "heading", attrs: { level: 3 }, content: [text("Section")] })
    );
    expect(result).toBe("### Section\n");
  });

  // -- Bullet lists --

  it("converts a bullet list", () => {
    const result = adfToMarkdown(
      doc({
        type: "bulletList",
        content: [
          { type: "listItem", content: [para(text("Alpha"))] },
          { type: "listItem", content: [para(text("Beta"))] },
        ],
      })
    );
    expect(result).toBe("- Alpha\n- Beta\n");
  });

  // -- Ordered lists --

  it("converts an ordered list", () => {
    const result = adfToMarkdown(
      doc({
        type: "orderedList",
        content: [
          { type: "listItem", content: [para(text("First"))] },
          { type: "listItem", content: [para(text("Second"))] },
          { type: "listItem", content: [para(text("Third"))] },
        ],
      })
    );
    expect(result).toBe("1. First\n2. Second\n3. Third\n");
  });

  // -- Code blocks --

  it("converts a code block without language", () => {
    const result = adfToMarkdown(
      doc({ type: "codeBlock", content: [text("const x = 1;")] })
    );
    expect(result).toBe("```\nconst x = 1;\n```\n");
  });

  it("converts a code block with language", () => {
    const result = adfToMarkdown(
      doc({
        type: "codeBlock",
        attrs: { language: "typescript" },
        content: [text("const x = 1;")],
      })
    );
    expect(result).toBe("```typescript\nconst x = 1;\n```\n");
  });

  // -- Blockquotes --

  it("converts a blockquote", () => {
    const result = adfToMarkdown(
      doc({ type: "blockquote", content: [para(text("Wise words"))] })
    );
    expect(result).toBe("> Wise words\n");
  });

  // -- Horizontal rules --

  it("converts a horizontal rule", () => {
    const result = adfToMarkdown(doc({ type: "rule" }));
    expect(result).toBe("---\n");
  });

  // -- Inline marks --

  it("converts strong (bold) text", () => {
    const result = adfToMarkdown(
      doc(para(text("bold", [{ type: "strong" }])))
    );
    expect(result).toBe("**bold**\n");
  });

  it("converts em (italic) text", () => {
    const result = adfToMarkdown(doc(para(text("italic", [{ type: "em" }]))));
    expect(result).toBe("*italic*\n");
  });

  it("converts code mark", () => {
    const result = adfToMarkdown(doc(para(text("code", [{ type: "code" }]))));
    expect(result).toBe("`code`\n");
  });

  it("converts strike mark", () => {
    const result = adfToMarkdown(
      doc(para(text("deleted", [{ type: "strike" }])))
    );
    expect(result).toBe("~~deleted~~\n");
  });

  // -- Links --

  it("converts a link mark", () => {
    const result = adfToMarkdown(
      doc(
        para(
          text("click here", [
            { type: "link", attrs: { href: "https://example.com" } },
          ])
        )
      )
    );
    expect(result).toBe("[click here](https://example.com)\n");
  });

  // -- Inline cards --

  it("converts an inlineCard node", () => {
    const result = adfToMarkdown(
      doc(
        para({
          type: "inlineCard",
          attrs: { url: "https://jira.example.com/browse/PROJ-123" },
        })
      )
    );
    expect(result).toBe(
      "[https://jira.example.com/browse/PROJ-123](https://jira.example.com/browse/PROJ-123)\n"
    );
  });

  // -- Mentions --

  it("converts a mention node", () => {
    const result = adfToMarkdown(
      doc(para({ type: "mention", attrs: { text: "@alice" } }))
    );
    expect(result).toBe("@alice\n");
  });

  // -- Hard breaks --

  it("converts a hardBreak node", () => {
    const result = adfToMarkdown(
      doc(para(text("line one"), { type: "hardBreak" }, text("line two")))
    );
    expect(result).toBe("line one\nline two\n");
  });

  // -- Tables --

  it("converts a table with header and data row", () => {
    const result = adfToMarkdown(
      doc({
        type: "table",
        content: [
          {
            type: "tableRow",
            content: [
              { type: "tableHeader", content: [para(text("Name"))] },
              { type: "tableHeader", content: [para(text("Value"))] },
            ],
          },
          {
            type: "tableRow",
            content: [
              { type: "tableCell", content: [para(text("foo"))] },
              { type: "tableCell", content: [para(text("bar"))] },
            ],
          },
        ],
      })
    );
    expect(result).toBe(
      "| Name | Value |\n| --- | --- |\n| foo | bar |\n"
    );
  });

  // -- Media --

  it("converts a mediaSingle/media node to placeholder", () => {
    const result = adfToMarkdown(
      doc({ type: "mediaSingle", content: [{ type: "media", attrs: { id: "abc" } }] })
    );
    expect(result).toBe("[attachment]\n");
  });

  // -- Unknown nodes --

  it("handles unknown node types gracefully", () => {
    const result = adfToMarkdown(
      doc({
        type: "someFutureNode",
        content: [para(text("still works"))],
      })
    );
    expect(result).toBe("still works\n");
  });

  // -- Nested marks --

  it("handles nested marks (bold + italic)", () => {
    const result = adfToMarkdown(
      doc(para(text("emphasis", [{ type: "strong" }, { type: "em" }])))
    );
    expect(result).toBe("***emphasis***\n");
  });

  // -- Emoji --

  it("converts an emoji node", () => {
    const result = adfToMarkdown(
      doc(para({ type: "emoji", attrs: { shortName: ":thumbsup:" } }))
    );
    expect(result).toBe(":thumbsup:\n");
  });
});
