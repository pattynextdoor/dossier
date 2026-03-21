import { describe, it, expect } from "vitest";
import { slackMrkdwnToMarkdown } from "./slack-mrkdwn";

describe("slackMrkdwnToMarkdown", () => {
  // -- Bold --

  it("converts *bold* to **bold**", () => {
    expect(slackMrkdwnToMarkdown("this is *bold* text")).toBe(
      "this is **bold** text"
    );
  });

  // -- Italic --

  it("converts _italic_ to *italic*", () => {
    expect(slackMrkdwnToMarkdown("this is _italic_ text")).toBe(
      "this is *italic* text"
    );
  });

  // -- Strikethrough --

  it("converts ~strike~ to ~~strike~~", () => {
    expect(slackMrkdwnToMarkdown("this is ~strike~ text")).toBe(
      "this is ~~strike~~ text"
    );
  });

  // -- Inline code --

  it("leaves `code` unchanged", () => {
    expect(slackMrkdwnToMarkdown("use `console.log` here")).toBe(
      "use `console.log` here"
    );
  });

  // -- Code blocks --

  it("does not convert formatting inside code blocks", () => {
    const input = "before *bold*\n```\n*not bold* _not italic_\n```\nafter *bold*";
    const expected =
      "before **bold**\n```\n*not bold* _not italic_\n```\nafter **bold**";
    expect(slackMrkdwnToMarkdown(input)).toBe(expected);
  });

  // -- User mentions --

  it("converts <@U123> to @U123 without user map", () => {
    expect(slackMrkdwnToMarkdown("hey <@U123ABC>")).toBe("hey @U123ABC");
  });

  it("converts <@U123> to @DisplayName with user map", () => {
    const userMap = new Map([["U123ABC", "Alice"]]);
    expect(slackMrkdwnToMarkdown("hey <@U123ABC>", userMap)).toBe(
      "hey @Alice"
    );
  });

  it("falls back to user ID when not in user map", () => {
    const userMap = new Map([["U999", "Bob"]]);
    expect(slackMrkdwnToMarkdown("hey <@U123ABC>", userMap)).toBe(
      "hey @U123ABC"
    );
  });

  // -- Links --

  it("converts <url|text> to [text](url)", () => {
    expect(
      slackMrkdwnToMarkdown("see <https://example.com|Example>")
    ).toBe("see [Example](https://example.com)");
  });

  it("converts <url> to bare url", () => {
    expect(slackMrkdwnToMarkdown("see <https://example.com>")).toBe(
      "see https://example.com"
    );
  });

  // -- Channel references --

  it("converts <#C123|general> to #general", () => {
    expect(slackMrkdwnToMarkdown("join <#C123ABC|general>")).toBe(
      "join #general"
    );
  });

  // -- Mixed formatting --

  it("handles mixed formatting in one string", () => {
    const input = "*bold* and _italic_ and ~strike~ and <@U1> said <https://x.com|link>";
    const userMap = new Map([["U1", "Pat"]]);
    const expected =
      "**bold** and *italic* and ~~strike~~ and @Pat said [link](https://x.com)";
    expect(slackMrkdwnToMarkdown(input, userMap)).toBe(expected);
  });

  // -- Newlines --

  it("preserves newlines", () => {
    const input = "line one\nline two\nline three";
    expect(slackMrkdwnToMarkdown(input)).toBe("line one\nline two\nline three");
  });

  // -- Edge cases --

  it("returns empty string for empty input", () => {
    expect(slackMrkdwnToMarkdown("")).toBe("");
  });

  it("does not convert formatting inside inline code", () => {
    expect(slackMrkdwnToMarkdown("use `*not bold*` here")).toBe(
      "use `*not bold*` here"
    );
  });
});
