import { describe, it, expect } from "vitest";
import { confluenceStorageToMarkdown } from "./confluence-storage";

describe("confluenceStorageToMarkdown", () => {
  // -- Edge cases --

  it("returns empty string for empty input", () => {
    expect(confluenceStorageToMarkdown("")).toBe("");
  });

  it("returns empty string for whitespace-only input", () => {
    expect(confluenceStorageToMarkdown("   \n  ")).toBe("");
  });

  // -- Paragraphs --

  it("converts paragraphs to text with double newlines", () => {
    const input = "<p>Hello world</p><p>Second paragraph</p>";
    expect(confluenceStorageToMarkdown(input)).toBe(
      "Hello world\n\nSecond paragraph"
    );
  });

  // -- Headings --

  it("converts h1 through h6", () => {
    const input = "<h1>Title</h1><h2>Subtitle</h2><h3>Section</h3><h4>Sub</h4><h5>Minor</h5><h6>Tiny</h6>";
    expect(confluenceStorageToMarkdown(input)).toBe(
      "# Title\n\n## Subtitle\n\n### Section\n\n#### Sub\n\n##### Minor\n\n###### Tiny"
    );
  });

  // -- Inline formatting --

  it("converts bold text", () => {
    expect(confluenceStorageToMarkdown("<p><strong>bold</strong></p>")).toBe(
      "**bold**"
    );
  });

  it("converts italic text", () => {
    expect(confluenceStorageToMarkdown("<p><em>italic</em></p>")).toBe(
      "*italic*"
    );
  });

  it("converts inline code", () => {
    expect(confluenceStorageToMarkdown("<p><code>foo()</code></p>")).toBe(
      "`foo()`"
    );
  });

  it("converts mixed inline formatting", () => {
    const input = "<p>Some <strong>bold</strong> and <em>italic</em> text</p>";
    expect(confluenceStorageToMarkdown(input)).toBe(
      "Some **bold** and *italic* text"
    );
  });

  // -- Links --

  it("converts links", () => {
    const input = '<p><a href="https://example.com">Example</a></p>';
    expect(confluenceStorageToMarkdown(input)).toBe(
      "[Example](https://example.com)"
    );
  });

  // -- Lists --

  it("converts unordered lists", () => {
    const input = "<ul><li>One</li><li>Two</li><li>Three</li></ul>";
    expect(confluenceStorageToMarkdown(input)).toBe(
      "- One\n- Two\n- Three"
    );
  });

  it("converts ordered lists", () => {
    const input = "<ol><li>First</li><li>Second</li><li>Third</li></ol>";
    expect(confluenceStorageToMarkdown(input)).toBe(
      "1. First\n2. Second\n3. Third"
    );
  });

  // -- Code blocks --

  it("converts code macro without language", () => {
    const input =
      '<ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[const x = 1;]]></ac:plain-text-body></ac:structured-macro>';
    expect(confluenceStorageToMarkdown(input)).toBe(
      "```\nconst x = 1;\n```"
    );
  });

  it("converts code macro with language parameter", () => {
    const input =
      '<ac:structured-macro ac:name="code"><ac:parameter ac:name="language">typescript</ac:parameter><ac:plain-text-body><![CDATA[const x: number = 1;]]></ac:plain-text-body></ac:structured-macro>';
    expect(confluenceStorageToMarkdown(input)).toBe(
      "```typescript\nconst x: number = 1;\n```"
    );
  });

  // -- Info/note/warning/tip panels --

  it("converts info panel to blockquote", () => {
    const input =
      '<ac:structured-macro ac:name="info"><ac:rich-text-body><p>Important info here</p></ac:rich-text-body></ac:structured-macro>';
    expect(confluenceStorageToMarkdown(input)).toBe(
      "> **Info:** Important info here"
    );
  });

  it("converts note panel to blockquote", () => {
    const input =
      '<ac:structured-macro ac:name="note"><ac:rich-text-body><p>Note content</p></ac:rich-text-body></ac:structured-macro>';
    expect(confluenceStorageToMarkdown(input)).toBe(
      "> **Note:** Note content"
    );
  });

  it("converts warning panel to blockquote", () => {
    const input =
      '<ac:structured-macro ac:name="warning"><ac:rich-text-body><p>Danger!</p></ac:rich-text-body></ac:structured-macro>';
    expect(confluenceStorageToMarkdown(input)).toBe(
      "> **Warning:** Danger!"
    );
  });

  it("converts tip panel to blockquote", () => {
    const input =
      '<ac:structured-macro ac:name="tip"><ac:rich-text-body><p>Helpful tip</p></ac:rich-text-body></ac:structured-macro>';
    expect(confluenceStorageToMarkdown(input)).toBe(
      "> **Tip:** Helpful tip"
    );
  });

  // -- Unsupported macros --

  it("renders unsupported macros as placeholder", () => {
    const input =
      '<ac:structured-macro ac:name="jira"><ac:parameter ac:name="key">PROJ-123</ac:parameter></ac:structured-macro>';
    expect(confluenceStorageToMarkdown(input)).toBe("[macro: jira]");
  });

  // -- Tables --

  it("converts tables with headers", () => {
    const input =
      "<table><tr><th>Name</th><th>Value</th></tr><tr><td>Foo</td><td>Bar</td></tr><tr><td>Baz</td><td>Qux</td></tr></table>";
    expect(confluenceStorageToMarkdown(input)).toBe(
      "| Name | Value |\n| --- | --- |\n| Foo | Bar |\n| Baz | Qux |"
    );
  });

  it("converts tables without explicit th (first row as header)", () => {
    const input =
      "<table><tbody><tr><td>A</td><td>B</td></tr><tr><td>C</td><td>D</td></tr></tbody></table>";
    expect(confluenceStorageToMarkdown(input)).toBe(
      "| A | B |\n| --- | --- |\n| C | D |"
    );
  });

  // -- Misc elements --

  it("converts br to newline", () => {
    expect(confluenceStorageToMarkdown("<p>Line one<br/>Line two</p>")).toBe(
      "Line one\nLine two"
    );
  });

  it("converts hr to ---", () => {
    expect(confluenceStorageToMarkdown("<hr/>")).toBe("---");
  });

  // -- Images and attachments --

  it("converts images to placeholder", () => {
    const input = '<ac:image><ri:attachment ri:filename="diagram.png"/></ac:image>';
    expect(confluenceStorageToMarkdown(input)).toBe(
      "[attachment: diagram.png]"
    );
  });

  it("converts img tags to placeholder", () => {
    const input = '<img src="https://example.com/img.png" alt="screenshot"/>';
    expect(confluenceStorageToMarkdown(input)).toBe("[image]");
  });

  // -- Unknown tags --

  it("strips unknown HTML tags but preserves text", () => {
    const input = "<div><span>Some text</span></div>";
    expect(confluenceStorageToMarkdown(input)).toBe("Some text");
  });

  // -- Newline cleanup --

  it("collapses triple+ newlines to double", () => {
    const input = "<p>One</p><p></p><p></p><p>Two</p>";
    expect(confluenceStorageToMarkdown(input)).toBe("One\n\nTwo");
  });

  // -- Combined content --

  it("handles a realistic mixed document", () => {
    const input = [
      "<h1>Design Doc</h1>",
      "<p>This is the <strong>overview</strong>.</p>",
      '<ac:structured-macro ac:name="info"><ac:rich-text-body><p>Read this first</p></ac:rich-text-body></ac:structured-macro>',
      "<h2>Details</h2>",
      "<ul><li>Item A</li><li>Item B</li></ul>",
      '<ac:structured-macro ac:name="code"><ac:parameter ac:name="language">python</ac:parameter><ac:plain-text-body><![CDATA[print("hello")]]></ac:plain-text-body></ac:structured-macro>',
    ].join("");

    const result = confluenceStorageToMarkdown(input);
    expect(result).toContain("# Design Doc");
    expect(result).toContain("**overview**");
    expect(result).toContain("> **Info:** Read this first");
    expect(result).toContain("## Details");
    expect(result).toContain("- Item A\n- Item B");
    expect(result).toContain('```python\nprint("hello")\n```');
  });
});
