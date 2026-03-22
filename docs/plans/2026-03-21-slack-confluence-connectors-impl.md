# Slack & Confluence Connectors Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add Slack and Confluence source connectors with format converters, settings UI, demo fixture data, and wiring into the compile pipeline.

**Architecture:** Each connector follows the existing pattern: typed API response interfaces, pure mapping function (testable, no side effects), format converter in the connector layer, and a SourceConnector object that handles auth/HTTP. Both use API token auth. Demo scenario extended with Slack threads and a Confluence page for DOSSIER-42.

**Tech Stack:** TypeScript, Vitest, Tauri IPC (getSetting/setSetting), Slack Web API, Confluence REST API v2

**Design doc:** `docs/plans/2026-03-21-slack-confluence-connectors-design.md`

---

## Task 1: Slack mrkdwn-to-markdown converter

**Files:**
- Create: `src/connectors/slack-mrkdwn.ts`
- Create: `src/connectors/slack-mrkdwn.test.ts`

**Step 1: Write the test file**

```typescript
import { describe, it, expect } from 'vitest';
import { slackMrkdwnToMarkdown } from './slack-mrkdwn';

describe('slackMrkdwnToMarkdown', () => {
  it('converts bold', () => {
    expect(slackMrkdwnToMarkdown('*bold text*')).toBe('**bold text**');
  });

  it('converts italic', () => {
    expect(slackMrkdwnToMarkdown('_italic text_')).toBe('*italic text*');
  });

  it('converts strikethrough', () => {
    expect(slackMrkdwnToMarkdown('~strike text~')).toBe('~~strike text~~');
  });

  it('preserves inline code', () => {
    expect(slackMrkdwnToMarkdown('`code here`')).toBe('`code here`');
  });

  it('preserves code blocks', () => {
    const input = '```\nconst x = 1;\n```';
    expect(slackMrkdwnToMarkdown(input)).toBe('```\nconst x = 1;\n```');
  });

  it('converts user mentions with provided user map', () => {
    const users = new Map([['U123', 'Alice']]);
    expect(slackMrkdwnToMarkdown('<@U123>', users)).toBe('@Alice');
  });

  it('keeps raw user ID when not in map', () => {
    expect(slackMrkdwnToMarkdown('<@U999>')).toBe('@U999');
  });

  it('converts labeled links', () => {
    expect(slackMrkdwnToMarkdown('<https://example.com|Example>')).toBe('[Example](https://example.com)');
  });

  it('converts bare links', () => {
    expect(slackMrkdwnToMarkdown('<https://example.com>')).toBe('https://example.com');
  });

  it('converts channel references', () => {
    expect(slackMrkdwnToMarkdown('<#C123|general>')).toBe('#general');
  });

  it('handles mixed formatting', () => {
    const input = '*bold* and _italic_ with <https://x.com|link>';
    const expected = '**bold** and *italic* with [link](https://x.com)';
    expect(slackMrkdwnToMarkdown(input)).toBe(expected);
  });

  it('does not convert formatting inside code blocks', () => {
    const input = '```\n*not bold* _not italic_\n```';
    expect(slackMrkdwnToMarkdown(input)).toBe('```\n*not bold* _not italic_\n```');
  });

  it('preserves newlines', () => {
    expect(slackMrkdwnToMarkdown('line 1\nline 2')).toBe('line 1\nline 2');
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `npx vitest run src/connectors/slack-mrkdwn.test.ts`
Expected: FAIL — module not found

**Step 3: Write the converter**

```typescript
/**
 * Convert Slack mrkdwn to standard markdown.
 *
 * Slack uses its own formatting syntax that's close to but not the same
 * as markdown. This converter handles the differences:
 * - *bold* → **bold**
 * - _italic_ → *italic*
 * - ~strike~ → ~~strike~~
 * - <@U123> → @DisplayName (via user map)
 * - <url|text> → [text](url)
 * - <#C123|channel> → #channel
 *
 * Code blocks (```) are left untouched — no conversion inside them.
 */
export function slackMrkdwnToMarkdown(
  text: string,
  userMap?: Map<string, string>,
): string {
  // Split on code blocks to avoid converting formatting inside them
  const parts = text.split(/(```[\s\S]*?```)/);

  return parts
    .map((part, i) => {
      // Odd indices are code blocks — leave them alone
      if (i % 2 === 1) return part;
      return convertInline(part, userMap);
    })
    .join('');
}

function convertInline(text: string, userMap?: Map<string, string>): string {
  let result = text;

  // Channel references: <#C123|general> → #general
  result = result.replace(/<#[A-Z0-9]+\|([^>]+)>/g, '#$1');

  // User mentions: <@U123> → @DisplayName
  result = result.replace(/<@([A-Z0-9]+)>/g, (_match, userId: string) => {
    const name = userMap?.get(userId) ?? userId;
    return `@${name}`;
  });

  // Labeled links: <url|text> → [text](url)
  result = result.replace(/<(https?:\/\/[^|>]+)\|([^>]+)>/g, '[$2]($1)');

  // Bare links: <url> → url
  result = result.replace(/<(https?:\/\/[^>]+)>/g, '$1');

  // Bold: *text* → **text** (but not inside words, not **)
  result = result.replace(/(^|\s)\*([^\s*][^*]*[^\s*]|\S)\*(?=\s|$|[.,!?;:])/g, '$1**$2**');

  // Italic: _text_ → *text*
  result = result.replace(/(^|\s)_([^\s_][^_]*[^\s_]|\S)_(?=\s|$|[.,!?;:])/g, '$1*$2*');

  // Strikethrough: ~text~ → ~~text~~
  result = result.replace(/(^|\s)~([^\s~][^~]*[^\s~]|\S)~(?=\s|$|[.,!?;:])/g, '$1~~$2~~');

  return result;
}
```

**Step 4: Run tests**

Run: `npx vitest run src/connectors/slack-mrkdwn.test.ts`
Expected: All pass

**Step 5: Commit**

```
git add src/connectors/slack-mrkdwn.ts src/connectors/slack-mrkdwn.test.ts
git commit -m "✨ feat(connectors): add Slack mrkdwn-to-markdown converter"
```

---

## Task 2: Confluence storage-to-markdown converter

**Files:**
- Create: `src/connectors/confluence-storage.ts`
- Create: `src/connectors/confluence-storage.test.ts`

**Step 1: Write the test file**

```typescript
import { describe, it, expect } from 'vitest';
import { confluenceStorageToMarkdown } from './confluence-storage';

describe('confluenceStorageToMarkdown', () => {
  it('converts paragraphs', () => {
    expect(confluenceStorageToMarkdown('<p>Hello world</p>')).toBe('Hello world\n\n');
  });

  it('converts headings', () => {
    expect(confluenceStorageToMarkdown('<h1>Title</h1>')).toBe('# Title\n\n');
    expect(confluenceStorageToMarkdown('<h3>Sub</h3>')).toBe('### Sub\n\n');
  });

  it('converts bold and italic', () => {
    expect(confluenceStorageToMarkdown('<p><strong>bold</strong> and <em>italic</em></p>'))
      .toBe('**bold** and *italic*\n\n');
  });

  it('converts links', () => {
    expect(confluenceStorageToMarkdown('<p><a href="https://x.com">link</a></p>'))
      .toBe('[link](https://x.com)\n\n');
  });

  it('converts unordered lists', () => {
    const input = '<ul><li>one</li><li>two</li></ul>';
    expect(confluenceStorageToMarkdown(input)).toBe('- one\n- two\n\n');
  });

  it('converts ordered lists', () => {
    const input = '<ol><li>first</li><li>second</li></ol>';
    expect(confluenceStorageToMarkdown(input)).toBe('1. first\n2. second\n\n');
  });

  it('converts code blocks', () => {
    const input = '<ac:structured-macro ac:name="code"><ac:parameter ac:name="language">typescript</ac:parameter><ac:plain-text-body><![CDATA[const x = 1;]]></ac:plain-text-body></ac:structured-macro>';
    expect(confluenceStorageToMarkdown(input)).toBe('```typescript\nconst x = 1;\n```\n\n');
  });

  it('converts inline code', () => {
    expect(confluenceStorageToMarkdown('<p><code>foo</code></p>')).toBe('`foo`\n\n');
  });

  it('converts info/note/warning panels to blockquotes', () => {
    const input = '<ac:structured-macro ac:name="info"><ac:rich-text-body><p>Important note</p></ac:rich-text-body></ac:structured-macro>';
    expect(confluenceStorageToMarkdown(input)).toContain('> Important note');
  });

  it('renders unsupported macros as placeholder', () => {
    const input = '<ac:structured-macro ac:name="jira"><ac:parameter ac:name="key">PROJ-1</ac:parameter></ac:structured-macro>';
    expect(confluenceStorageToMarkdown(input)).toBe('[macro: jira]\n\n');
  });

  it('converts tables', () => {
    const input = '<table><tr><th>Name</th><th>Role</th></tr><tr><td>Alice</td><td>Dev</td></tr></table>';
    const result = confluenceStorageToMarkdown(input);
    expect(result).toContain('| Name | Role |');
    expect(result).toContain('| Alice | Dev |');
  });

  it('handles empty input', () => {
    expect(confluenceStorageToMarkdown('')).toBe('');
  });

  it('strips unknown HTML tags but keeps text', () => {
    expect(confluenceStorageToMarkdown('<div><span>text</span></div>')).toContain('text');
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `npx vitest run src/connectors/confluence-storage.test.ts`
Expected: FAIL

**Step 3: Write the converter**

```typescript
/**
 * Convert Confluence storage format (XHTML) to standard markdown.
 *
 * Confluence storage format uses HTML with Atlassian-specific custom elements
 * (ac:structured-macro, ac:rich-text-body, etc.). This converter handles
 * common elements and renders unsupported macros as placeholders.
 *
 * This is a simple regex/string-based converter — not a full HTML parser.
 * It handles the 90% case well enough for brief synthesis.
 */
export function confluenceStorageToMarkdown(html: string): string {
  if (!html) return '';

  let result = html;

  // -- Code blocks (must be first — protect from other conversions) --
  result = result.replace(
    /<ac:structured-macro ac:name="code"[^>]*>[\s\S]*?<ac:parameter ac:name="language">([^<]*)<\/ac:parameter>[\s\S]*?<ac:plain-text-body><!\[CDATA\[([\s\S]*?)\]\]><\/ac:plain-text-body>[\s\S]*?<\/ac:structured-macro>/g,
    (_m, lang: string, code: string) => `\`\`\`${lang}\n${code}\n\`\`\`\n\n`,
  );
  // Code block without language
  result = result.replace(
    /<ac:structured-macro ac:name="code"[^>]*>[\s\S]*?<ac:plain-text-body><!\[CDATA\[([\s\S]*?)\]\]><\/ac:plain-text-body>[\s\S]*?<\/ac:structured-macro>/g,
    (_m, code: string) => `\`\`\`\n${code}\n\`\`\`\n\n`,
  );

  // -- Info/note/warning panels → blockquotes --
  result = result.replace(
    /<ac:structured-macro ac:name="(?:info|note|warning|tip)"[^>]*>[\s\S]*?<ac:rich-text-body>([\s\S]*?)<\/ac:rich-text-body>[\s\S]*?<\/ac:structured-macro>/g,
    (_m, body: string) => {
      const inner = confluenceStorageToMarkdown(body).trim();
      return inner.split('\n').map((line) => `> ${line}`).join('\n') + '\n\n';
    },
  );

  // -- Unsupported macros → placeholder --
  result = result.replace(
    /<ac:structured-macro ac:name="([^"]*)"[^>]*>[\s\S]*?<\/ac:structured-macro>/g,
    (_m, name: string) => `[macro: ${name}]\n\n`,
  );

  // -- Tables --
  result = result.replace(/<table[^>]*>([\s\S]*?)<\/table>/g, (_m, tableBody: string) => {
    const rows: string[][] = [];
    const rowMatches = tableBody.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g);
    for (const rowMatch of rowMatches) {
      const cells: string[] = [];
      const cellMatches = rowMatch[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g);
      for (const cellMatch of cellMatches) {
        cells.push(stripTags(cellMatch[1]).trim());
      }
      rows.push(cells);
    }
    if (rows.length === 0) return '';

    const lines: string[] = [];
    lines.push('| ' + rows[0].join(' | ') + ' |');
    lines.push('| ' + rows[0].map(() => '---').join(' | ') + ' |');
    for (let i = 1; i < rows.length; i++) {
      lines.push('| ' + rows[i].join(' | ') + ' |');
    }
    return lines.join('\n') + '\n\n';
  });

  // -- Headings --
  for (let i = 6; i >= 1; i--) {
    const prefix = '#'.repeat(i);
    result = result.replace(
      new RegExp(`<h${i}[^>]*>([\\s\\S]*?)<\\/h${i}>`, 'g'),
      (_m, content: string) => `${prefix} ${stripTags(content).trim()}\n\n`,
    );
  }

  // -- Lists --
  result = result.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/g, (_m, items: string) => {
    const lis = [...items.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)];
    return lis.map((li) => `- ${stripTags(li[1]).trim()}`).join('\n') + '\n\n';
  });
  result = result.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/g, (_m, items: string) => {
    const lis = [...items.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)];
    return lis.map((li, idx) => `${idx + 1}. ${stripTags(li[1]).trim()}`).join('\n') + '\n\n';
  });

  // -- Inline formatting --
  result = result.replace(/<strong>([\s\S]*?)<\/strong>/g, '**$1**');
  result = result.replace(/<em>([\s\S]*?)<\/em>/g, '*$1*');
  result = result.replace(/<code>([\s\S]*?)<\/code>/g, '`$1`');
  result = result.replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g, '[$2]($1)');

  // -- Paragraphs --
  result = result.replace(/<p[^>]*>([\s\S]*?)<\/p>/g, (_m, content: string) => {
    return `${stripTags(content).trim()}\n\n`;
  });

  // -- Line breaks --
  result = result.replace(/<br\s*\/?>/g, '\n');

  // -- Horizontal rules --
  result = result.replace(/<hr\s*\/?>/g, '---\n\n');

  // -- Images and attachments --
  result = result.replace(/<ac:image[^>]*>[\s\S]*?<ri:attachment ri:filename="([^"]*)"[^>]*\/>[\s\S]*?<\/ac:image>/g, '[attachment: $1]');
  result = result.replace(/<ac:image[^>]*>[\s\S]*?<\/ac:image>/g, '[image]');

  // -- Strip remaining HTML tags --
  result = stripTags(result);

  // -- Clean up whitespace --
  result = result.replace(/\n{3,}/g, '\n\n');

  return result;
}

function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, '');
}
```

**Step 4: Run tests**

Run: `npx vitest run src/connectors/confluence-storage.test.ts`
Expected: All pass

**Step 5: Commit**

```
git add src/connectors/confluence-storage.ts src/connectors/confluence-storage.test.ts
git commit -m "✨ feat(connectors): add Confluence storage-to-markdown converter"
```

---

## Task 3: Slack connector

**Files:**
- Create: `src/connectors/slack.ts`
- Create: `src/connectors/slack.test.ts`

**Step 1: Write the test file**

Test the pure mapping function `mapSlackSearchToPayload`. The test fixture simulates what the Slack API returns after search + thread fetches.

```typescript
import { describe, it, expect } from 'vitest';
import { mapSlackSearchToPayload, SlackThread } from './slack';
import type { TicketRef } from '@/types/sources';

const TICKET_REF: TicketRef = {
  externalId: 'PROJ-123',
  sourceType: 'jira',
};

function makeFixture(): SlackThread[] {
  return [
    {
      channelId: 'C001',
      channelName: 'engineering',
      threadTs: '1710000000.000100',
      permalink: 'https://acme.slack.com/archives/C001/p1710000000000100',
      messages: [
        {
          user: 'Alice Johnson',
          text: 'Has anyone looked at *PROJ-123* yet? The requirements seem unclear.',
          ts: '1710000000.000100',
        },
        {
          user: 'Bob Smith',
          text: 'I started scoping it. The _main concern_ is the API rate limits.',
          ts: '1710000100.000200',
        },
      ],
    },
    {
      channelId: 'C002',
      channelName: 'product',
      threadTs: '1710100000.000100',
      permalink: 'https://acme.slack.com/archives/C002/p1710100000000100',
      messages: [
        {
          user: 'Charlie PM',
          text: 'Decision: we go with approach B for PROJ-123. See <https://docs.google.com/doc123|the RFC> for details.',
          ts: '1710100000.000100',
        },
      ],
    },
  ];
}

describe('mapSlackSearchToPayload', () => {
  it('creates one chunk per thread', () => {
    const result = mapSlackSearchToPayload(makeFixture(), TICKET_REF);
    expect(result.chunks).toHaveLength(2);
  });

  it('sets sourceType to slack', () => {
    const result = mapSlackSearchToPayload(makeFixture(), TICKET_REF);
    expect(result.sourceType).toBe('slack');
  });

  it('uses thread kind for multi-message threads', () => {
    const result = mapSlackSearchToPayload(makeFixture(), TICKET_REF);
    expect(result.chunks[0].kind).toBe('thread');
  });

  it('uses message kind for single-message threads', () => {
    const result = mapSlackSearchToPayload(makeFixture(), TICKET_REF);
    expect(result.chunks[1].kind).toBe('message');
  });

  it('includes channel name in chunk content', () => {
    const result = mapSlackSearchToPayload(makeFixture(), TICKET_REF);
    expect(result.chunks[0].content).toContain('#engineering');
  });

  it('formats messages with author attribution', () => {
    const result = mapSlackSearchToPayload(makeFixture(), TICKET_REF);
    expect(result.chunks[0].content).toContain('**Alice Johnson**');
    expect(result.chunks[0].content).toContain('**Bob Smith**');
  });

  it('extracts people from all messages', () => {
    const result = mapSlackSearchToPayload(makeFixture(), TICKET_REF);
    expect(result.people).toContain('Alice Johnson');
    expect(result.people).toContain('Bob Smith');
    expect(result.people).toContain('Charlie PM');
  });

  it('deduplicates people', () => {
    const threads = makeFixture();
    threads[1].messages[0].user = 'Alice Johnson'; // duplicate
    const result = mapSlackSearchToPayload(threads, TICKET_REF);
    const aliceCount = result.people.filter((p) => p === 'Alice Johnson').length;
    expect(aliceCount).toBe(1);
  });

  it('sets correct URLs', () => {
    const result = mapSlackSearchToPayload(makeFixture(), TICKET_REF);
    expect(result.chunks[0].url).toBe('https://acme.slack.com/archives/C001/p1710000000000100');
  });

  it('computes date range from message timestamps', () => {
    const result = mapSlackSearchToPayload(makeFixture(), TICKET_REF);
    expect(result.dateRange.earliest).toBeTruthy();
    expect(result.dateRange.latest).toBeTruthy();
  });

  it('sets chunk id with channel and thread ts', () => {
    const result = mapSlackSearchToPayload(makeFixture(), TICKET_REF);
    expect(result.chunks[0].id).toBe('slack-C001-1710000000.000100');
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `npx vitest run src/connectors/slack.test.ts`
Expected: FAIL

**Step 3: Write the connector**

```typescript
// Slack source connector.
// Implements SourceConnector interface using Slack Web API with user token auth.
// Format conversion (mrkdwn -> markdown) happens here in the connector layer.

import { slackMrkdwnToMarkdown } from './slack-mrkdwn';
import { getSetting } from '@/lib/ipc';
import type {
  SourceConnector,
  SourcePayload,
  SourceChunk,
  SourceType,
  ConnectionStatus,
  TicketRef,
  FetchOpts,
} from '@/types/sources';

// ---------------------------------------------------------------------------
// Slack API response types
// ---------------------------------------------------------------------------

interface SlackMessage {
  user: string;
  text: string;
  ts: string;
}

export interface SlackThread {
  channelId: string;
  channelName: string;
  threadTs: string;
  permalink: string;
  messages: SlackMessage[];
}

interface SlackSearchMatch {
  iid: string;
  channel: { id: string; name: string };
  ts: string;
  text: string;
  username: string;
  permalink: string;
}

interface SlackSearchResponse {
  ok: boolean;
  error?: string;
  messages?: {
    matches: SlackSearchMatch[];
  };
}

interface SlackRepliesResponse {
  ok: boolean;
  error?: string;
  messages?: Array<{
    user?: string;
    text: string;
    ts: string;
  }>;
}

interface SlackUserResponse {
  ok: boolean;
  user?: { real_name: string; profile?: { display_name?: string } };
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const SLACK_API_BASE = 'https://slack.com/api';
const MAX_SEARCH_RESULTS = 20;
const MAX_THREADS = 10;

// ---------------------------------------------------------------------------
// Pure mapping function (no side effects, easy to test)
// ---------------------------------------------------------------------------

export function mapSlackSearchToPayload(
  threads: SlackThread[],
  ticketRef: TicketRef,
): SourcePayload {
  const chunks: SourceChunk[] = [];
  const peopleSet = new Set<string>();
  const timestamps: number[] = [];
  const urls: string[] = [];

  for (const thread of threads) {
    urls.push(thread.permalink);

    // Collect people and timestamps
    for (const msg of thread.messages) {
      if (msg.user) peopleSet.add(msg.user);
      timestamps.push(parseFloat(msg.ts));
    }

    // Build chunk content: channel header + each message attributed
    const lines: string[] = [`**#${thread.channelName}**`, ''];
    for (const msg of thread.messages) {
      lines.push(`**${msg.user}:** ${msg.text}`);
    }

    const kind = thread.messages.length > 1 ? 'thread' : 'message';

    chunks.push({
      id: `slack-${thread.channelId}-${thread.threadTs}`,
      kind,
      content: lines.join('\n'),
      author: thread.messages[0]?.user,
      timestamp: tsToIso(thread.messages[0]?.ts),
      url: thread.permalink,
    });
  }

  // Date range from timestamps
  const sorted = timestamps.filter(Boolean).sort((a, b) => a - b);
  const dateRange = {
    earliest: sorted.length > 0 ? new Date(sorted[0] * 1000).toISOString() : '',
    latest: sorted.length > 0 ? new Date(sorted[sorted.length - 1] * 1000).toISOString() : '',
  };

  return {
    sourceType: 'slack' as SourceType,
    ticketRef,
    fetchedAt: new Date().toISOString(),
    chunks,
    people: [...peopleSet],
    urls,
    dateRange,
  };
}

function tsToIso(ts?: string): string {
  if (!ts) return '';
  return new Date(parseFloat(ts) * 1000).toISOString();
}

// ---------------------------------------------------------------------------
// Connector (integrates with Tauri IPC for settings, fetch for HTTP)
// ---------------------------------------------------------------------------

export const slackConnector: SourceConnector = {
  id: 'slack',
  displayName: 'Slack',
  icon: 'slack',

  async status(): Promise<ConnectionStatus> {
    const token = await getSetting<string>('slack_user_token');
    return token ? 'connected' : 'disconnected';
  },

  async connect(): Promise<void> {},
  async disconnect(): Promise<void> {},
  async refreshIfNeeded(): Promise<void> {},

  async fetchContext(ticket: TicketRef, _opts?: FetchOpts): Promise<SourcePayload> {
    const token = await getSetting<string>('slack_user_token');
    if (!token) {
      throw new Error('Slack is not configured. Please add your user token in Settings.');
    }

    const headers = { Authorization: `Bearer ${token}` };

    // Step 1: Search for messages mentioning the ticket ID
    const searchUrl = `${SLACK_API_BASE}/search.messages?query=${encodeURIComponent(ticket.externalId)}&count=${MAX_SEARCH_RESULTS}`;
    const searchRes = await fetch(searchUrl, { headers });
    const searchData: SlackSearchResponse = await searchRes.json();

    if (!searchData.ok) {
      if (searchData.error === 'invalid_auth' || searchData.error === 'token_revoked') {
        throw new Error('Slack token is invalid or expired. Update it in Settings.');
      }
      if (searchData.error === 'missing_scope') {
        throw new Error('Slack token is missing required scopes. Ensure it has search:read access.');
      }
      throw new Error(`Slack API error: ${searchData.error}`);
    }

    const matches = searchData.messages?.matches ?? [];

    // Build user cache for resolving display names
    const userCache = new Map<string, string>();

    // Step 2: For each match, fetch the thread (if threaded) or use as standalone
    // Deduplicate by channel+thread_ts to avoid fetching the same thread twice
    const seen = new Set<string>();
    const threadPromises: Promise<SlackThread | null>[] = [];

    for (const match of matches.slice(0, MAX_THREADS * 2)) {
      const key = `${match.channel.id}-${match.ts}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (threadPromises.length >= MAX_THREADS) break;

      threadPromises.push(
        fetchThread(match, token, userCache, headers).catch(() => null),
      );
    }

    const threadResults = await Promise.all(threadPromises);
    const threads = threadResults.filter((t): t is SlackThread => t !== null);

    return mapSlackSearchToPayload(threads, ticket);
  },
};

async function fetchThread(
  match: SlackSearchMatch,
  _token: string,
  userCache: Map<string, string>,
  headers: Record<string, string>,
): Promise<SlackThread> {
  // Fetch thread replies
  const repliesUrl = `${SLACK_API_BASE}/conversations.replies?channel=${match.channel.id}&ts=${match.ts}&limit=50`;
  const repliesRes = await fetch(repliesUrl, { headers });
  const repliesData: SlackRepliesResponse = await repliesRes.json();

  const rawMessages = repliesData.ok && repliesData.messages
    ? repliesData.messages
    : [{ user: undefined, text: match.text, ts: match.ts }];

  // Resolve user IDs to display names
  const messages: SlackMessage[] = [];
  for (const msg of rawMessages) {
    let userName = msg.user ?? match.username ?? 'unknown';

    if (msg.user && !userCache.has(msg.user)) {
      try {
        const userRes = await fetch(`${SLACK_API_BASE}/users.info?user=${msg.user}`, { headers });
        const userData: SlackUserResponse = await userRes.json();
        if (userData.ok && userData.user) {
          const displayName = userData.user.profile?.display_name || userData.user.real_name;
          userCache.set(msg.user, displayName);
        }
      } catch {
        // Keep the raw user ID
      }
    }

    if (msg.user && userCache.has(msg.user)) {
      userName = userCache.get(msg.user)!;
    }

    messages.push({
      user: userName,
      text: slackMrkdwnToMarkdown(msg.text, userCache),
      ts: msg.ts,
    });
  }

  return {
    channelId: match.channel.id,
    channelName: match.channel.name,
    threadTs: match.ts,
    permalink: match.permalink,
    messages,
  };
}
```

**Step 4: Run tests**

Run: `npx vitest run src/connectors/slack.test.ts`
Expected: All pass

**Step 5: Commit**

```
git add src/connectors/slack.ts src/connectors/slack.test.ts
git commit -m "✨ feat(connectors): add Slack connector with search and thread fetching"
```

---

## Task 4: Confluence connector

**Files:**
- Create: `src/connectors/confluence.ts`
- Create: `src/connectors/confluence.test.ts`

**Step 1: Write the test file**

```typescript
import { describe, it, expect } from 'vitest';
import { mapConfluenceSearchToPayload, ConfluencePage } from './confluence';
import type { TicketRef } from '@/types/sources';

const TICKET_REF: TicketRef = {
  externalId: 'PROJ-123',
  sourceType: 'jira',
};

const BASE_URL = 'https://acme.atlassian.net';

function makeFixture(): ConfluencePage[] {
  return [
    {
      id: '12345',
      title: 'PROJ-123 Technical Design',
      spaceKey: 'ENG',
      spaceName: 'Engineering',
      bodyMarkdown: '# Technical Design\n\nThis document covers the architecture for PROJ-123.',
      url: `${BASE_URL}/wiki/spaces/ENG/pages/12345`,
      lastUpdated: '2026-03-10T14:00:00.000Z',
      lastUpdatedBy: 'Alice Johnson',
      comments: [
        {
          id: 'c1',
          author: 'Bob Smith',
          bodyMarkdown: 'Looks good, but we should consider rate limits.',
          created: '2026-03-11T09:00:00.000Z',
          url: `${BASE_URL}/wiki/spaces/ENG/pages/12345#comment-c1`,
        },
      ],
    },
  ];
}

describe('mapConfluenceSearchToPayload', () => {
  it('creates page and comment chunks', () => {
    const result = mapConfluenceSearchToPayload(makeFixture(), TICKET_REF);
    expect(result.chunks).toHaveLength(2); // 1 page + 1 comment
  });

  it('sets sourceType to confluence', () => {
    const result = mapConfluenceSearchToPayload(makeFixture(), TICKET_REF);
    expect(result.sourceType).toBe('confluence');
  });

  it('page chunk includes title and space', () => {
    const result = mapConfluenceSearchToPayload(makeFixture(), TICKET_REF);
    const pageChunk = result.chunks.find((c) => c.kind === 'page')!;
    expect(pageChunk.content).toContain('PROJ-123 Technical Design');
    expect(pageChunk.content).toContain('Engineering');
  });

  it('comment chunk has correct author', () => {
    const result = mapConfluenceSearchToPayload(makeFixture(), TICKET_REF);
    const commentChunk = result.chunks.find((c) => c.kind === 'comment')!;
    expect(commentChunk.author).toBe('Bob Smith');
  });

  it('extracts people from page author and comment authors', () => {
    const result = mapConfluenceSearchToPayload(makeFixture(), TICKET_REF);
    expect(result.people).toContain('Alice Johnson');
    expect(result.people).toContain('Bob Smith');
  });

  it('sets correct page URL', () => {
    const result = mapConfluenceSearchToPayload(makeFixture(), TICKET_REF);
    expect(result.chunks[0].url).toContain('/wiki/spaces/ENG/pages/12345');
  });

  it('computes date range', () => {
    const result = mapConfluenceSearchToPayload(makeFixture(), TICKET_REF);
    expect(result.dateRange.earliest).toBeTruthy();
    expect(result.dateRange.latest).toBeTruthy();
  });

  it('handles pages with no comments', () => {
    const pages = makeFixture();
    pages[0].comments = [];
    const result = mapConfluenceSearchToPayload(pages, TICKET_REF);
    expect(result.chunks).toHaveLength(1);
  });

  it('sets chunk ids with page/comment prefix', () => {
    const result = mapConfluenceSearchToPayload(makeFixture(), TICKET_REF);
    expect(result.chunks[0].id).toBe('confluence-page-12345');
    expect(result.chunks[1].id).toBe('confluence-comment-c1');
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `npx vitest run src/connectors/confluence.test.ts`
Expected: FAIL

**Step 3: Write the connector**

```typescript
// Confluence source connector.
// Implements SourceConnector interface using Confluence REST API with Basic Auth.
// Format conversion (storage format -> markdown) happens here in the connector layer.

import { confluenceStorageToMarkdown } from './confluence-storage';
import { getSetting } from '@/lib/ipc';
import type {
  SourceConnector,
  SourcePayload,
  SourceChunk,
  SourceType,
  ConnectionStatus,
  TicketRef,
  FetchOpts,
} from '@/types/sources';

// ---------------------------------------------------------------------------
// Types used by the mapping function (exported for tests)
// ---------------------------------------------------------------------------

export interface ConfluenceComment {
  id: string;
  author: string;
  bodyMarkdown: string;
  created: string;
  url: string;
}

export interface ConfluencePage {
  id: string;
  title: string;
  spaceKey: string;
  spaceName: string;
  bodyMarkdown: string;
  url: string;
  lastUpdated: string;
  lastUpdatedBy: string;
  comments: ConfluenceComment[];
}

// ---------------------------------------------------------------------------
// Confluence API response types
// ---------------------------------------------------------------------------

interface ConfluenceSearchResult {
  id: string;
  title: string;
  space: { key: string; name: string };
  body?: { storage?: { value: string } };
  version?: { when: string; by?: { displayName: string } };
  _links?: { webui?: string };
  children?: {
    comment?: {
      results: Array<{
        id: string;
        version?: { when: string; by?: { displayName: string } };
        body?: { storage?: { value: string } };
        _links?: { webui?: string };
      }>;
    };
  };
}

interface ConfluenceSearchResponse {
  results: ConfluenceSearchResult[];
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const MAX_PAGES = 10;

// ---------------------------------------------------------------------------
// Pure mapping function (no side effects, easy to test)
// ---------------------------------------------------------------------------

export function mapConfluenceSearchToPayload(
  pages: ConfluencePage[],
  ticketRef: TicketRef,
): SourcePayload {
  const chunks: SourceChunk[] = [];
  const peopleSet = new Set<string>();
  const timestamps: string[] = [];
  const urls: string[] = [];

  for (const page of pages) {
    urls.push(page.url);
    timestamps.push(page.lastUpdated);
    if (page.lastUpdatedBy) peopleSet.add(page.lastUpdatedBy);

    // Page chunk
    const pageContent = [
      `# ${page.title}`,
      `**Space:** ${page.spaceName} | **Last updated:** ${page.lastUpdated.split('T')[0]} by ${page.lastUpdatedBy}`,
      '',
      page.bodyMarkdown,
    ].join('\n');

    chunks.push({
      id: `confluence-page-${page.id}`,
      kind: 'page',
      content: pageContent,
      author: page.lastUpdatedBy,
      timestamp: page.lastUpdated,
      url: page.url,
    });

    // Comment chunks
    for (const comment of page.comments) {
      if (comment.author) peopleSet.add(comment.author);
      timestamps.push(comment.created);

      chunks.push({
        id: `confluence-comment-${comment.id}`,
        kind: 'comment',
        content: comment.bodyMarkdown,
        author: comment.author,
        timestamp: comment.created,
        url: comment.url,
      });
    }
  }

  const validTimestamps = timestamps.filter(Boolean).sort();
  const dateRange = {
    earliest: validTimestamps[0] ?? '',
    latest: validTimestamps[validTimestamps.length - 1] ?? '',
  };

  return {
    sourceType: 'confluence' as SourceType,
    ticketRef,
    fetchedAt: new Date().toISOString(),
    chunks,
    people: [...peopleSet],
    urls,
    dateRange,
  };
}

// ---------------------------------------------------------------------------
// Connector (integrates with Tauri IPC for settings, fetch for HTTP)
// ---------------------------------------------------------------------------

export const confluenceConnector: SourceConnector = {
  id: 'confluence',
  displayName: 'Confluence',
  icon: 'confluence',

  async status(): Promise<ConnectionStatus> {
    const [email, token, baseUrl] = await Promise.all([
      getSetting<string>('confluence_email'),
      getSetting<string>('confluence_api_token'),
      getSetting<string>('confluence_base_url'),
    ]);
    return email && token && baseUrl ? 'connected' : 'disconnected';
  },

  async connect(): Promise<void> {},
  async disconnect(): Promise<void> {},
  async refreshIfNeeded(): Promise<void> {},

  async fetchContext(ticket: TicketRef, _opts?: FetchOpts): Promise<SourcePayload> {
    const [email, token, baseUrl] = await Promise.all([
      getSetting<string>('confluence_email'),
      getSetting<string>('confluence_api_token'),
      getSetting<string>('confluence_base_url'),
    ]);

    if (!email || !token || !baseUrl) {
      throw new Error('Confluence is not configured. Please add your email, API token, and base URL in Settings.');
    }

    const authHeader = `Basic ${btoa(`${email}:${token}`)}`;
    const cleanUrl = baseUrl.replace(/\/$/, '');
    const cql = encodeURIComponent(`text ~ "${ticket.externalId}"`);
    const url = `${cleanUrl}/wiki/rest/api/content/search?cql=${cql}&expand=body.storage,version,space,children.comment.body.storage&limit=${MAX_PAGES}`;

    const response = await fetch(url, {
      headers: {
        Authorization: authHeader,
        Accept: 'application/json',
      },
    });

    if (response.status === 401) {
      throw new Error('Confluence authentication failed. Check your email and API token in Settings.');
    }
    if (response.status === 403) {
      throw new Error('Confluence access denied.');
    }
    if (!response.ok) {
      throw new Error(`Confluence API error: ${response.status} ${response.statusText}`);
    }

    const data: ConfluenceSearchResponse = await response.json();

    // Map API results to our intermediate type (with markdown conversion)
    const pages: ConfluencePage[] = data.results.map((result) => {
      const pageUrl = result._links?.webui
        ? `${cleanUrl}/wiki${result._links.webui}`
        : `${cleanUrl}/wiki/spaces/${result.space.key}/pages/${result.id}`;

      const comments: ConfluenceComment[] = (result.children?.comment?.results ?? []).map((c) => ({
        id: c.id,
        author: c.version?.by?.displayName ?? 'unknown',
        bodyMarkdown: confluenceStorageToMarkdown(c.body?.storage?.value ?? ''),
        created: c.version?.when ?? '',
        url: c._links?.webui ? `${cleanUrl}/wiki${c._links.webui}` : pageUrl,
      }));

      return {
        id: result.id,
        title: result.title,
        spaceKey: result.space.key,
        spaceName: result.space.name,
        bodyMarkdown: confluenceStorageToMarkdown(result.body?.storage?.value ?? ''),
        url: pageUrl,
        lastUpdated: result.version?.when ?? '',
        lastUpdatedBy: result.version?.by?.displayName ?? 'unknown',
        comments,
      };
    });

    return mapConfluenceSearchToPayload(pages, ticket);
  },
};
```

**Step 4: Run tests**

Run: `npx vitest run src/connectors/confluence.test.ts`
Expected: All pass

**Step 5: Commit**

```
git add src/connectors/confluence.ts src/connectors/confluence.test.ts
git commit -m "✨ feat(connectors): add Confluence connector with CQL search"
```

---

## Task 5: Register connectors and update compile pipeline

**Files:**
- Modify: `src/connectors/index.ts`
- Modify: `src/lib/compile.ts`

**Step 1: Update connector registry**

In `src/connectors/index.ts`, add imports and registration:

```typescript
import { jiraConnector } from './jira';
import { githubConnector } from './github';
import { slackConnector } from './slack';
import { confluenceConnector } from './confluence';
import type { SourceConnector, SourceType } from '@/types/sources';

export { jiraConnector } from './jira';
export { githubConnector } from './github';
export { slackConnector } from './slack';
export { confluenceConnector } from './confluence';
export { adfToMarkdown } from './adf-to-markdown';
export { slackMrkdwnToMarkdown } from './slack-mrkdwn';
export { confluenceStorageToMarkdown } from './confluence-storage';
export { mapJiraIssueToPayload } from './jira';
export { mapGitHubSearchToPayload } from './github';
export { mapSlackSearchToPayload } from './slack';
export { mapConfluenceSearchToPayload } from './confluence';

const connectors: Record<string, SourceConnector> = {
  jira: jiraConnector,
  github: githubConnector,
  slack: slackConnector,
  confluence: confluenceConnector,
};

export function getConnector(sourceType: SourceType): SourceConnector | undefined {
  return connectors[sourceType];
}

export function getAllConnectors(): SourceConnector[] {
  return Object.values(connectors);
}
```

**Step 2: Update compile.ts**

Add Slack and Confluence credential checks to `getConfiguredSources()` and update the connector lookup map in `fetchSources()`. Update the demo mode block to show all 4 sources:

In `getConfiguredSources()`, add after the GitHub check:

```typescript
  // Check Slack -- needs user token
  const slackToken = await getSetting<string>('slack_user_token');
  if (slackToken) configured.push('slack');

  // Check Confluence -- needs base URL, email, and API token
  const [confUrl, confEmail, confToken] = await Promise.all([
    getSetting<string>('confluence_base_url'),
    getSetting<string>('confluence_email'),
    getSetting<string>('confluence_api_token'),
  ]);
  if (confUrl && confEmail && confToken) configured.push('confluence');
```

In `fetchSources()`, update the connectors import to use `getConnector`:

```typescript
import { getConnector } from '@/connectors';
```

And change the function body:

```typescript
  const results = await Promise.allSettled(
    sources.map(async (sourceType) => {
      onProgress?.(`fetching:${sourceType}`);
      const connector = getConnector(sourceType);
      if (!connector) throw new Error(`No connector for ${sourceType}`);
      return connector.fetchContext(ticketRef);
    }),
  );
```

In the demo mode block, add Slack and Confluence progress events:

```typescript
  if (ticketId === DEMO_TICKET_ID) {
    onProgress?.('initializing');
    onProgress?.('fetching:jira');
    await new Promise((r) => setTimeout(r, 400));
    onProgress?.('fetching:github');
    await new Promise((r) => setTimeout(r, 400));
    onProgress?.('fetching:slack');
    await new Promise((r) => setTimeout(r, 400));
    onProgress?.('fetching:confluence');
    await new Promise((r) => setTimeout(r, 400));

    const payloads = getDemoPayloads();
    const llm = createClaudeClient({ apiKey });
    return compileBrief(payloads, llm, ticketId, { onProgress });
  }
```

Remove the direct imports of `jiraConnector` and `githubConnector` from compile.ts since we now use `getConnector`.

**Step 3: Run type-check**

Run: `npx tsc --noEmit`
Expected: Clean

**Step 4: Commit**

```
git add src/connectors/index.ts src/lib/compile.ts
git commit -m "🔧 feat(connectors): register Slack and Confluence in pipeline"
```

---

## Task 6: Add demo fixture data for Slack and Confluence

**Files:**
- Modify: `src/lib/demo-scenario.ts`

**Step 1: Add Slack and Confluence chunks and payloads**

After the existing `githubChunks` array and before `DEMO_TICKET_REF`, add:

```typescript
const SLACK_BASE = 'https://acme-corp.slack.com';

const slackChunks: SourceChunk[] = [
  {
    id: 'slack-C100-1710000001',
    kind: 'thread',
    content: `**#notifications-team**

**Jake O'Brien:** Hey team, I ran the numbers on the WebSocket migration. Persistent connections are going to need way more memory than our current HTTP setup. Each connection holds a file descriptor and a chunk of heap. With ~50K concurrent users at peak, I'm estimating we need 2 extra nodes — roughly **$1,200/month** increase. Can we get budget sign-off before Marcus goes further?

**Sarah Chen:** That's fine, approved. The latency improvement justifies it. Our NPS scores specifically call out notification delays. Just make sure we can scale down if traffic is lower than expected.

**Jake O'Brien:** Will do. I'll provision with auto-scaling so we're not paying for idle capacity.`,
    author: "Jake O'Brien",
    timestamp: D(12),
    url: `${SLACK_BASE}/archives/C100/p1710000001`,
  },
  {
    id: 'slack-C100-1710000002',
    kind: 'thread',
    content: `**#notifications-team**

**Marcus Rivera:** Draft PR is up for early eyes: ${GITHUB_BASE}/pull/247. Main thing I want feedback on is the replay buffer approach. I'm using an in-process buffer with sequence numbers rather than Redis. Keeps the architecture simple but means we lose buffer on restart.

**Priya Sharma:** Looking at the connection manager code now. I think there's a race condition — if a client disconnects and reconnects quickly, the old connection's cleanup handler could fire after the new connection registers. That would silently drop the new connection.

**Marcus Rivera:** Good catch, I'll fix that before the formal review. Can you file it as a review comment too so it's tracked?`,
    author: 'Marcus Rivera',
    timestamp: D(8),
    url: `${SLACK_BASE}/archives/C100/p1710000002`,
  },
  {
    id: 'slack-C100-1710000003',
    kind: 'thread',
    content: `**#notifications-team**

**Jake O'Brien:** Maintenance window confirmed for Thursday 2am-4am UTC. I'll be updating the load balancer for sticky sessions. Also bumping the idle timeout from 30s to 60s — Marcus's heartbeat interval is 30s which is cutting it too close to the current LB timeout.

**Marcus Rivera:** Thanks Jake. 60s timeout gives us plenty of headroom. I'll keep the heartbeat at 30s.

**Priya Sharma:** Will the sticky sessions affect our canary deployments? We currently route 5% of traffic to the canary but if sessions are sticky, users would stay pinned to one node.

**Jake O'Brien:** Good question. I'll configure the sticky session to use a separate cookie from the canary routing. They'll be independent.`,
    author: "Jake O'Brien",
    timestamp: D(3),
    url: `${SLACK_BASE}/archives/C100/p1710000003`,
  },
];

const CONFLUENCE_BASE = 'https://acme-corp.atlassian.net';

const confluenceChunks: SourceChunk[] = [
  {
    id: 'confluence-page-98765',
    kind: 'page',
    content: `# WebSocket Migration — Technical Design

**Space:** Engineering | **Last updated:** ${D(11).split('T')[0]} by Marcus Rivera

## Overview

This document describes the migration from polling-based notifications to WebSocket push notifications for DOSSIER-42.

## Architecture

The WebSocket server runs as a sidecar process alongside the existing API server. Connections are authenticated on handshake using the same JWT tokens as the REST API. Each connection is assigned to a user and subscribes to that user's notification channel.

## Event Delivery

Events are assigned monotonically increasing sequence numbers. On reconnect, the client sends its last-seen sequence number and the server replays any missed events from an in-process buffer (max 1,000 events, 1-hour TTL).

## Migration Strategy

**We will run both systems in parallel for 30 days.** New clients (v3.2+) connect via WebSocket. Old clients continue polling. After 30 days, we evaluate WebSocket adoption metrics and plan the polling sunset.

A feature flag (\`ws_notifications_enabled\`) controls which users get WebSocket connections. This allows us to do a gradual rollout by cohort.

## Heartbeat & Connection Health

- Server sends ping every 30 seconds
- Client responds with pong within 5 seconds or connection is considered dead
- Load balancer idle timeout: 60 seconds (to be updated during maintenance window)

## Open Items

- Load testing with ~50K concurrent connections (blocked on infrastructure provisioning)
- Frontend client changes (separate PR by Priya)
- Monitoring dashboard for connection health metrics`,
    author: 'Marcus Rivera',
    timestamp: D(11),
    url: `${CONFLUENCE_BASE}/wiki/spaces/ENG/pages/98765`,
  },
  {
    id: 'confluence-comment-c501',
    kind: 'comment',
    content: `This is a solid design. One concern: the 30-day parallel period adds operational complexity. We need to monitor both systems during that window. Can we add alerting for cases where the WebSocket path drops a notification that the polling path would have caught?`,
    author: 'Priya Sharma',
    timestamp: D(10),
    url: `${CONFLUENCE_BASE}/wiki/spaces/ENG/pages/98765#comment-c501`,
  },
];
```

Then update `getDemoPayloads()` to include the Slack and Confluence payloads:

```typescript
export function getDemoPayloads(): SourcePayload[] {
  return [
    {
      sourceType: 'jira',
      ticketRef: DEMO_TICKET_REF,
      fetchedAt: new Date().toISOString(),
      chunks: jiraChunks,
      people: ['Sarah Chen', 'Marcus Rivera', 'Jake O\'Brien', 'Priya Sharma', 'Lin Wei'],
      urls: [
        `${JIRA_BASE}/browse/DOSSIER-42`,
        'https://grafana.internal/d/ws-notifications',
      ],
      dateRange: { earliest: D(14), latest: D(5) },
    },
    {
      sourceType: 'github',
      ticketRef: DEMO_TICKET_REF,
      fetchedAt: new Date().toISOString(),
      chunks: githubChunks,
      people: ['Marcus Rivera', 'Priya Sharma', 'Jake O\'Brien'],
      urls: [`${GITHUB_BASE}/pull/247`],
      dateRange: { earliest: D(5), latest: D(2) },
    },
    {
      sourceType: 'slack',
      ticketRef: DEMO_TICKET_REF,
      fetchedAt: new Date().toISOString(),
      chunks: slackChunks,
      people: ['Jake O\'Brien', 'Sarah Chen', 'Marcus Rivera', 'Priya Sharma'],
      urls: [
        `${SLACK_BASE}/archives/C100/p1710000001`,
        `${SLACK_BASE}/archives/C100/p1710000002`,
        `${SLACK_BASE}/archives/C100/p1710000003`,
      ],
      dateRange: { earliest: D(12), latest: D(3) },
    },
    {
      sourceType: 'confluence',
      ticketRef: DEMO_TICKET_REF,
      fetchedAt: new Date().toISOString(),
      chunks: confluenceChunks,
      people: ['Marcus Rivera', 'Priya Sharma'],
      urls: [`${CONFLUENCE_BASE}/wiki/spaces/ENG/pages/98765`],
      dateRange: { earliest: D(11), latest: D(10) },
    },
  ];
}
```

**Step 2: Run type-check and tests**

Run: `npx tsc --noEmit && npx vitest run`
Expected: Clean

**Step 3: Commit**

```
git add src/lib/demo-scenario.ts
git commit -m "✨ feat(demo): add Slack and Confluence fixture data for DOSSIER-42"
```

---

## Task 7: Add Slack and Confluence settings UI

**Files:**
- Modify: `src/components/SettingsPage.tsx`

**Step 1: Mark Slack and Confluence as configurable**

In the `SOURCES` array, change:
```typescript
  { id: "slack", name: "Slack", color: "var(--slack)", configurable: true },
  { id: "confluence", name: "Confluence", color: "var(--confluence)", configurable: true },
```

**Step 2: Add SlackConfigForm**

Add after the `GitHubConfigForm` component, following the exact same pattern:

```typescript
function SlackConfigForm({
  onStatusChange,
}: {
  onStatusChange: (status: CardStatus) => void;
}) {
  const [userToken, setUserToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getSetting<string>("slack_user_token").then((t) => {
      if (t) setUserToken(t);
    });
  }, []);

  const handleConnect = async () => {
    if (!userToken) return;
    setSaving(true);
    setError(null);
    onStatusChange("checking");

    try {
      await setSetting("slack_user_token", userToken);

      const response = await fetch("https://slack.com/api/auth.test", {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      const data = await response.json();

      if (!data.ok) {
        throw new Error(
          data.error === "invalid_auth" || data.error === "token_revoked"
            ? "Invalid or expired token"
            : `Slack error: ${data.error}`
        );
      }

      onStatusChange("connected");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection failed");
      onStatusChange("error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 mt-3 pt-3" style={{ borderTop: "1px solid var(--ds-border)" }}>
      <ConfigInput label="User OAuth Token" placeholder="xoxp-..." value={userToken} onChange={setUserToken} type="password" />
      <p className="text-xs" style={{ color: "var(--ds-tertiary)" }}>
        Generate a User OAuth Token from your Slack app. Requires search:read scope.
      </p>
      {error && <p className="text-xs" style={{ color: "var(--destructive)" }}>{error}</p>}
      <button
        onClick={handleConnect}
        disabled={!userToken || saving}
        className="w-full rounded-md px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        style={{ background: "var(--slack)", color: "#ffffff" }}
      >
        {saving ? "Connecting..." : "Connect"}
      </button>
    </div>
  );
}
```

**Step 3: Add ConfluenceConfigForm**

```typescript
function ConfluenceConfigForm({
  onStatusChange,
}: {
  onStatusChange: (status: CardStatus) => void;
}) {
  const [baseUrl, setBaseUrl] = useState("");
  const [email, setEmail] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      getSetting<string>("confluence_base_url"),
      getSetting<string>("confluence_email"),
      getSetting<string>("confluence_api_token"),
    ]).then(([url, em, tok]) => {
      if (url) setBaseUrl(url);
      if (em) setEmail(em);
      if (tok) setApiToken(tok);
    });
  }, []);

  const handleConnect = async () => {
    if (!baseUrl || !email || !apiToken) return;
    setSaving(true);
    setError(null);
    onStatusChange("checking");

    try {
      await Promise.all([
        setSetting("confluence_base_url", baseUrl.replace(/\/$/, "")),
        setSetting("confluence_email", email),
        setSetting("confluence_api_token", apiToken),
      ]);

      const cleanUrl = baseUrl.replace(/\/$/, "");
      const response = await fetch(`${cleanUrl}/wiki/rest/api/space?limit=1`, {
        headers: {
          Authorization: `Basic ${btoa(`${email}:${apiToken}`)}`,
          Accept: "application/json",
        },
      });

      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? "Invalid email or API token"
            : `Confluence returned ${response.status}`
        );
      }

      onStatusChange("connected");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection failed");
      onStatusChange("error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 mt-3 pt-3" style={{ borderTop: "1px solid var(--ds-border)" }}>
      <ConfigInput label="Base URL" placeholder="https://yourcompany.atlassian.net" value={baseUrl} onChange={setBaseUrl} />
      <ConfigInput label="Email" placeholder="you@company.com" value={email} onChange={setEmail} />
      <ConfigInput label="API Token" placeholder="Paste your Atlassian API token" value={apiToken} onChange={setApiToken} type="password" />
      <p className="text-xs" style={{ color: "var(--ds-tertiary)" }}>
        Same Atlassian credentials as Jira — if on the same instance, reuse your Jira email and token.
      </p>
      {error && <p className="text-xs" style={{ color: "var(--destructive)" }}>{error}</p>}
      <button
        onClick={handleConnect}
        disabled={!baseUrl || !email || !apiToken || saving}
        className="w-full rounded-md px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        style={{ background: "var(--confluence)", color: "#ffffff" }}
      >
        {saving ? "Connecting..." : "Connect"}
      </button>
    </div>
  );
}
```

**Step 4: Wire forms into SourceCard**

In the `SourceCard` component, add after the GitHub form rendering line:

```tsx
      {expanded && source.id === "slack" && <SlackConfigForm onStatusChange={setStatus} />}
      {expanded && source.id === "confluence" && <ConfluenceConfigForm onStatusChange={setStatus} />}
```

**Step 5: Update SourceCard's initial status check**

In the `useEffect` that checks initial connection status, add:

```typescript
      } else if (source.id === "slack") {
        const token = await getSetting<string>("slack_user_token");
        if (token) setStatus("connected");
      } else if (source.id === "confluence") {
        const [url, em, tok] = await Promise.all([
          getSetting<string>("confluence_base_url"),
          getSetting<string>("confluence_email"),
          getSetting<string>("confluence_api_token"),
        ]);
        if (url && em && tok) setStatus("connected");
      }
```

**Step 6: Run type-check**

Run: `npx tsc --noEmit`
Expected: Clean

**Step 7: Commit**

```
git add src/components/SettingsPage.tsx
git commit -m "✨ feat(ui): add Slack and Confluence settings configuration"
```

---

## Task 8: Verify build and test with demo

**Step 1: Run full type-check**

Run: `npx tsc --noEmit`
Expected: Zero errors

**Step 2: Run all tests**

Run: `npx vitest run`
Expected: All pass (including new connector tests)

**Step 3: Run production build**

Run: `npm run build`
Expected: Builds successfully

**Step 4: Test with demo data**

1. Run `npm run tauri dev`
2. Click "try with sample data"
3. Verify loading shows all 4 source badges (Jira, GitHub, Slack, Confluence)
4. Verify the compiled brief shows timeline events from all 4 sources
5. Verify the Slack and Confluence source icons appear in the timeline
6. Check Settings page — Slack and Confluence should show config forms

**Step 5: Commit any fixes**

```
git commit -m "🐛 fix: address issues from Slack/Confluence integration testing"
```
