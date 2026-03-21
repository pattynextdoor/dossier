# Source Connectors (Jira + GitHub) — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Implement Jira and GitHub source connectors that fetch real API data, convert to `SourcePayload`, and are tested with JSON fixtures.

**Architecture:** TypeScript connector classes implement `SourceConnector`. Credentials read from Settings table via `getSetting()`. HTTP via `fetch()`. ADF-to-markdown is a pure function module. Mapping functions are extracted for unit testability.

**Tech Stack:** TypeScript, Vitest, Jira REST API v3, GitHub REST API, ADF JSON format

**Design doc:** `docs/plans/2026-03-20-source-connectors-design.md`

---

### Task 1: Add Vitest

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`

**Step 1: Install Vitest**

Run: `cd /Users/patty/dev/dossier && npm install -D vitest`

**Step 2: Create Vitest config**

Create `vitest.config.ts`:

```typescript
import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    globals: true,
  },
});
```

This mirrors the `@/` alias from `vite.config.ts` so tests can use the same imports.

**Step 3: Add test script to package.json**

Add to the `"scripts"` section in `package.json`:

```json
"test": "vitest run",
"test:watch": "vitest"
```

**Step 4: Verify Vitest runs**

Run: `cd /Users/patty/dev/dossier && npm test`

Expected: "No test files found" (or similar empty pass). No errors.

**Step 5: Commit**

```
git add package.json package-lock.json vitest.config.ts
git commit -m "🔧 chore: add Vitest test runner with path alias config"
```

---

### Task 2: ADF-to-Markdown Converter — Tests

**Files:**
- Create: `src/connectors/adf-to-markdown.test.ts`

**Step 1: Write comprehensive tests for the ADF converter**

Create `src/connectors/adf-to-markdown.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { adfToMarkdown } from './adf-to-markdown';

describe('adfToMarkdown', () => {
  it('returns empty string for null/undefined input', () => {
    expect(adfToMarkdown(null)).toBe('');
    expect(adfToMarkdown(undefined)).toBe('');
  });

  it('converts a simple paragraph', () => {
    const adf = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Hello world' }],
        },
      ],
    };
    expect(adfToMarkdown(adf)).toBe('Hello world\n\n');
  });

  it('converts headings (h1-h3)', () => {
    const adf = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Title' }],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Subtitle' }],
        },
        {
          type: 'heading',
          attrs: { level: 3 },
          content: [{ type: 'text', text: 'Section' }],
        },
      ],
    };
    expect(adfToMarkdown(adf)).toBe('# Title\n\n## Subtitle\n\n### Section\n\n');
  });

  it('converts bullet lists', () => {
    const adf = {
      type: 'doc',
      content: [
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'First' }],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Second' }],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(adfToMarkdown(adf)).toBe('- First\n- Second\n\n');
  });

  it('converts ordered lists', () => {
    const adf = {
      type: 'doc',
      content: [
        {
          type: 'orderedList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Step one' }],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Step two' }],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(adfToMarkdown(adf)).toBe('1. Step one\n2. Step two\n\n');
  });

  it('converts code blocks with language', () => {
    const adf = {
      type: 'doc',
      content: [
        {
          type: 'codeBlock',
          attrs: { language: 'typescript' },
          content: [{ type: 'text', text: 'const x = 1;' }],
        },
      ],
    };
    expect(adfToMarkdown(adf)).toBe('```typescript\nconst x = 1;\n```\n\n');
  });

  it('converts code blocks without language', () => {
    const adf = {
      type: 'doc',
      content: [
        {
          type: 'codeBlock',
          content: [{ type: 'text', text: 'plain code' }],
        },
      ],
    };
    expect(adfToMarkdown(adf)).toBe('```\nplain code\n```\n\n');
  });

  it('converts blockquotes', () => {
    const adf = {
      type: 'doc',
      content: [
        {
          type: 'blockquote',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'A quoted paragraph' }],
            },
          ],
        },
      ],
    };
    expect(adfToMarkdown(adf)).toBe('> A quoted paragraph\n\n');
  });

  it('converts horizontal rules', () => {
    const adf = {
      type: 'doc',
      content: [
        { type: 'rule' },
      ],
    };
    expect(adfToMarkdown(adf)).toBe('---\n\n');
  });

  it('converts inline marks: strong, em, code, strike', () => {
    const adf = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'bold', marks: [{ type: 'strong' }] },
            { type: 'text', text: ' and ' },
            { type: 'text', text: 'italic', marks: [{ type: 'em' }] },
            { type: 'text', text: ' and ' },
            { type: 'text', text: 'code', marks: [{ type: 'code' }] },
            { type: 'text', text: ' and ' },
            { type: 'text', text: 'struck', marks: [{ type: 'strike' }] },
          ],
        },
      ],
    };
    expect(adfToMarkdown(adf)).toBe(
      '**bold** and *italic* and `code` and ~~struck~~\n\n'
    );
  });

  it('converts links', () => {
    const adf = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Click here',
              marks: [{ type: 'link', attrs: { href: 'https://example.com' } }],
            },
          ],
        },
      ],
    };
    expect(adfToMarkdown(adf)).toBe('[Click here](https://example.com)\n\n');
  });

  it('converts inlineCard nodes', () => {
    const adf = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'See ' },
            {
              type: 'inlineCard',
              attrs: { url: 'https://company.atlassian.net/browse/ENG-100' },
            },
          ],
        },
      ],
    };
    const result = adfToMarkdown(adf);
    expect(result).toContain('https://company.atlassian.net/browse/ENG-100');
  });

  it('converts mention nodes', () => {
    const adf = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Assigned to ' },
            {
              type: 'mention',
              attrs: { id: 'abc123', text: '@Sarah Chen' },
            },
          ],
        },
      ],
    };
    expect(adfToMarkdown(adf)).toBe('Assigned to @Sarah Chen\n\n');
  });

  it('converts hardBreak nodes', () => {
    const adf = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Line one' },
            { type: 'hardBreak' },
            { type: 'text', text: 'Line two' },
          ],
        },
      ],
    };
    expect(adfToMarkdown(adf)).toBe('Line one\nLine two\n\n');
  });

  it('converts tables', () => {
    const adf = {
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableHeader',
                  content: [
                    { type: 'paragraph', content: [{ type: 'text', text: 'Name' }] },
                  ],
                },
                {
                  type: 'tableHeader',
                  content: [
                    { type: 'paragraph', content: [{ type: 'text', text: 'Role' }] },
                  ],
                },
              ],
            },
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableCell',
                  content: [
                    { type: 'paragraph', content: [{ type: 'text', text: 'Alice' }] },
                  ],
                },
                {
                  type: 'tableCell',
                  content: [
                    { type: 'paragraph', content: [{ type: 'text', text: 'Engineer' }] },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    const result = adfToMarkdown(adf);
    expect(result).toContain('| Name | Role |');
    expect(result).toContain('| --- | --- |');
    expect(result).toContain('| Alice | Engineer |');
  });

  it('converts media/mediaSingle to placeholder', () => {
    const adf = {
      type: 'doc',
      content: [
        {
          type: 'mediaSingle',
          content: [
            {
              type: 'media',
              attrs: { type: 'file', id: 'abc', collection: 'xyz' },
            },
          ],
        },
      ],
    };
    expect(adfToMarkdown(adf)).toContain('[attachment]');
  });

  it('passes through unknown nodes gracefully', () => {
    const adf = {
      type: 'doc',
      content: [
        {
          type: 'unknownNodeType',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'nested text' }],
            },
          ],
        },
      ],
    };
    // Should not throw, should extract nested text
    expect(adfToMarkdown(adf)).toContain('nested text');
  });

  it('handles nested marks (bold italic)', () => {
    const adf = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'bold and italic',
              marks: [{ type: 'strong' }, { type: 'em' }],
            },
          ],
        },
      ],
    };
    expect(adfToMarkdown(adf)).toBe('***bold and italic***\n\n');
  });

  it('handles empty doc', () => {
    const adf = { type: 'doc', content: [] };
    expect(adfToMarkdown(adf)).toBe('');
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd /Users/patty/dev/dossier && npx vitest run src/connectors/adf-to-markdown.test.ts`

Expected: FAIL — module `./adf-to-markdown` does not exist.

**Step 3: Commit test file**

```
git add src/connectors/adf-to-markdown.test.ts
git commit -m "test(connectors): add ADF-to-markdown converter test suite"
```

---

### Task 3: ADF-to-Markdown Converter — Implementation

**Files:**
- Create: `src/connectors/adf-to-markdown.ts`

**Step 1: Implement the converter**

Create `src/connectors/adf-to-markdown.ts`:

```typescript
// ADF (Atlassian Document Format) to Markdown converter.
// Pure function: takes an ADF JSON document, returns markdown string.
// Handles the node types that appear in Jira issue descriptions and comments.
// Unknown nodes pass through their text content (never crash).

interface AdfNode {
  type: string;
  content?: AdfNode[];
  text?: string;
  marks?: AdfMark[];
  attrs?: Record<string, unknown>;
}

interface AdfMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export function adfToMarkdown(doc: AdfNode | null | undefined): string {
  if (!doc || !doc.content) return '';
  return convertNodes(doc.content, { listType: 'none', listIndex: 0 }).trimEnd() + (doc.content.length > 0 ? '\n' : '');
}

interface Context {
  listType: 'bullet' | 'ordered' | 'none';
  listIndex: number;
}

function convertNodes(nodes: AdfNode[], ctx: Context): string {
  let out = '';
  for (const node of nodes) {
    out += convertNode(node, ctx);
  }
  return out;
}

function convertNode(node: AdfNode, ctx: Context): string {
  switch (node.type) {
    case 'text':
      return renderText(node);

    case 'paragraph':
      return convertInline(node.content) + '\n\n';

    case 'heading': {
      const level = (node.attrs?.level as number) ?? 1;
      const hashes = '#'.repeat(Math.min(level, 6));
      return `${hashes} ${convertInline(node.content)}\n\n`;
    }

    case 'bulletList':
      return (
        (node.content ?? [])
          .map((item) => convertNode(item, { listType: 'bullet', listIndex: 0 }))
          .join('') + '\n'
      );

    case 'orderedList':
      return (
        (node.content ?? [])
          .map((item, i) => convertNode(item, { listType: 'ordered', listIndex: i + 1 }))
          .join('') + '\n'
      );

    case 'listItem': {
      const prefix = ctx.listType === 'ordered' ? `${ctx.listIndex}. ` : '- ';
      const inner = convertInline(
        node.content?.[0]?.type === 'paragraph' ? node.content[0].content : node.content
      );
      return `${prefix}${inner}\n`;
    }

    case 'codeBlock': {
      const lang = (node.attrs?.language as string) ?? '';
      const code = (node.content ?? []).map((n) => n.text ?? '').join('');
      return `\`\`\`${lang}\n${code}\n\`\`\`\n\n`;
    }

    case 'blockquote': {
      const inner = convertNodes(node.content ?? [], ctx).trimEnd();
      return inner
        .split('\n')
        .filter((line) => line.trim() !== '')
        .map((line) => `> ${line}`)
        .join('\n') + '\n\n';
    }

    case 'rule':
      return '---\n\n';

    case 'table':
      return renderTable(node) + '\n';

    case 'mediaSingle':
    case 'media':
      return '[attachment]\n\n';

    case 'hardBreak':
      return '\n';

    case 'inlineCard': {
      const url = node.attrs?.url as string;
      return url ? `[${url}](${url})` : '';
    }

    case 'mention': {
      const name = node.attrs?.text as string;
      return name ?? '@unknown';
    }

    case 'emoji': {
      const shortName = node.attrs?.shortName as string;
      return shortName ?? '';
    }

    default:
      // Unknown node: try to extract text from children
      if (node.content) {
        return convertNodes(node.content, ctx);
      }
      return node.text ?? '';
  }
}

function convertInline(nodes: AdfNode[] | undefined): string {
  if (!nodes) return '';
  return nodes.map((node) => convertNode(node, { listType: 'none', listIndex: 0 })).join('');
}

function renderText(node: AdfNode): string {
  let text = node.text ?? '';
  if (!node.marks) return text;

  for (const mark of node.marks) {
    switch (mark.type) {
      case 'strong':
        text = `**${text}**`;
        break;
      case 'em':
        text = `*${text}*`;
        break;
      case 'code':
        text = `\`${text}\``;
        break;
      case 'strike':
        text = `~~${text}~~`;
        break;
      case 'link': {
        const href = mark.attrs?.href as string;
        if (href) text = `[${text}](${href})`;
        break;
      }
    }
  }
  return text;
}

function renderTable(node: AdfNode): string {
  const rows = node.content ?? [];
  if (rows.length === 0) return '';

  const lines: string[] = [];

  for (let i = 0; i < rows.length; i++) {
    const cells = rows[i].content ?? [];
    const cellTexts = cells.map((cell) => {
      const inner = convertNodes(cell.content ?? [], { listType: 'none', listIndex: 0 }).trim();
      return inner;
    });
    lines.push(`| ${cellTexts.join(' | ')} |`);

    // Add separator after first row (header)
    if (i === 0) {
      lines.push(`| ${cellTexts.map(() => '---').join(' | ')} |`);
    }
  }

  return lines.join('\n') + '\n';
}
```

**Step 2: Run tests**

Run: `cd /Users/patty/dev/dossier && npx vitest run src/connectors/adf-to-markdown.test.ts`

Expected: All PASS

**Step 3: Commit**

```
git add src/connectors/adf-to-markdown.ts
git commit -m "✨ feat(connectors): implement ADF-to-markdown converter"
```

---

### Task 4: Jira Connector — Mapping Tests

**Files:**
- Create: `src/connectors/jira.test.ts`

**Step 1: Write tests for the Jira response-to-SourcePayload mapping**

The key insight: we extract the pure mapping function `mapJiraIssueToPayload` so it can be tested with a JSON fixture without hitting the Jira API.

Create `src/connectors/jira.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { mapJiraIssueToPayload } from './jira';
import type { TicketRef } from '@/types/sources';

// Minimal fixture matching the shape of a Jira v3 issue response
// with expand=changelog and fields including comment
const jiraIssueFixture = {
  key: 'ENG-4521',
  fields: {
    summary: 'Add retry logic to payment webhook handler',
    description: {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'We need to add retry logic with exponential backoff.' },
          ],
        },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Blocked on ' },
            {
              type: 'inlineCard',
              attrs: { url: 'https://company.atlassian.net/browse/ENG-4489' },
            },
          ],
        },
      ],
    },
    status: { name: 'In Progress' },
    assignee: { displayName: 'Alex Kim', accountId: 'user-alex' },
    reporter: { displayName: 'Sarah Chen', accountId: 'user-sarah' },
    priority: { name: 'High' },
    labels: ['backend', 'payments'],
    created: '2026-03-10T09:00:00.000+0000',
    updated: '2026-03-20T14:30:00.000+0000',
    comment: {
      comments: [
        {
          id: 'c1',
          author: { displayName: 'Sarah Chen', accountId: 'user-sarah' },
          created: '2026-03-12T10:00:00.000+0000',
          body: {
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [
                  { type: 'text', text: 'Let\'s use exponential backoff with max 3 retries.' },
                ],
              },
            ],
          },
        },
        {
          id: 'c2',
          author: { displayName: 'Alex Kim', accountId: 'user-alex' },
          created: '2026-03-15T16:00:00.000+0000',
          body: {
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [
                  { type: 'text', text: 'PR is up: #892. Ready for review.' },
                ],
              },
            ],
          },
        },
      ],
    },
  },
  changelog: {
    histories: [
      {
        id: 'h1',
        created: '2026-03-11T08:00:00.000+0000',
        author: { displayName: 'Sarah Chen' },
        items: [
          {
            field: 'status',
            fromString: 'To Do',
            toString: 'In Progress',
          },
        ],
      },
      {
        id: 'h2',
        created: '2026-03-14T12:00:00.000+0000',
        author: { displayName: 'Alex Kim' },
        items: [
          {
            field: 'assignee',
            fromString: null,
            toString: 'Alex Kim',
          },
        ],
      },
    ],
  },
};

const ticketRef: TicketRef = {
  externalId: 'ENG-4521',
  sourceType: 'jira',
  url: 'https://company.atlassian.net/browse/ENG-4521',
};

describe('mapJiraIssueToPayload', () => {
  it('returns a valid SourcePayload with correct sourceType', () => {
    const payload = mapJiraIssueToPayload(jiraIssueFixture, ticketRef, 'https://company.atlassian.net');
    expect(payload.sourceType).toBe('jira');
    expect(payload.ticketRef).toEqual(ticketRef);
    expect(payload.fetchedAt).toBeTruthy();
  });

  it('creates an issue chunk from the description', () => {
    const payload = mapJiraIssueToPayload(jiraIssueFixture, ticketRef, 'https://company.atlassian.net');
    const issueChunk = payload.chunks.find((c) => c.kind === 'issue');
    expect(issueChunk).toBeDefined();
    expect(issueChunk!.content).toContain('Add retry logic to payment webhook handler');
    expect(issueChunk!.content).toContain('exponential backoff');
    expect(issueChunk!.content).toContain('In Progress');
  });

  it('creates a comment chunk per comment with markdown content', () => {
    const payload = mapJiraIssueToPayload(jiraIssueFixture, ticketRef, 'https://company.atlassian.net');
    const comments = payload.chunks.filter((c) => c.kind === 'comment');
    expect(comments).toHaveLength(2);
    expect(comments[0].content).toContain('exponential backoff');
    expect(comments[0].author).toBe('Sarah Chen');
    expect(comments[1].content).toContain('PR is up');
    expect(comments[1].author).toBe('Alex Kim');
  });

  it('creates a changelog chunk from history entries', () => {
    const payload = mapJiraIssueToPayload(jiraIssueFixture, ticketRef, 'https://company.atlassian.net');
    const changelog = payload.chunks.find((c) => c.kind === 'changelog');
    expect(changelog).toBeDefined();
    expect(changelog!.content).toContain('status');
    expect(changelog!.content).toContain('To Do');
    expect(changelog!.content).toContain('In Progress');
  });

  it('extracts people from assignee, reporter, and comment authors', () => {
    const payload = mapJiraIssueToPayload(jiraIssueFixture, ticketRef, 'https://company.atlassian.net');
    expect(payload.people).toContain('Alex Kim');
    expect(payload.people).toContain('Sarah Chen');
    // Should be deduplicated
    const unique = new Set(payload.people);
    expect(unique.size).toBe(payload.people.length);
  });

  it('computes dateRange from earliest to latest timestamps', () => {
    const payload = mapJiraIssueToPayload(jiraIssueFixture, ticketRef, 'https://company.atlassian.net');
    expect(payload.dateRange.earliest).toBeTruthy();
    expect(payload.dateRange.latest).toBeTruthy();
    expect(new Date(payload.dateRange.earliest).getTime())
      .toBeLessThanOrEqual(new Date(payload.dateRange.latest).getTime());
  });

  it('builds URLs for the issue and comments', () => {
    const payload = mapJiraIssueToPayload(jiraIssueFixture, ticketRef, 'https://company.atlassian.net');
    expect(payload.urls.length).toBeGreaterThan(0);
    expect(payload.urls).toContain('https://company.atlassian.net/browse/ENG-4521');
  });

  it('handles issue with no comments', () => {
    const noComments = {
      ...jiraIssueFixture,
      fields: {
        ...jiraIssueFixture.fields,
        comment: { comments: [] },
      },
    };
    const payload = mapJiraIssueToPayload(noComments, ticketRef, 'https://company.atlassian.net');
    const comments = payload.chunks.filter((c) => c.kind === 'comment');
    expect(comments).toHaveLength(0);
  });

  it('handles issue with no changelog', () => {
    const noChangelog = {
      ...jiraIssueFixture,
      changelog: { histories: [] },
    };
    const payload = mapJiraIssueToPayload(noChangelog, ticketRef, 'https://company.atlassian.net');
    // Should still work, may or may not have a changelog chunk
    expect(payload.chunks.find((c) => c.kind === 'issue')).toBeDefined();
  });

  it('handles null description', () => {
    const noDesc = {
      ...jiraIssueFixture,
      fields: {
        ...jiraIssueFixture.fields,
        description: null,
      },
    };
    const payload = mapJiraIssueToPayload(noDesc, ticketRef, 'https://company.atlassian.net');
    const issueChunk = payload.chunks.find((c) => c.kind === 'issue');
    expect(issueChunk).toBeDefined();
    // Should still have title and metadata even without description
    expect(issueChunk!.content).toContain('Add retry logic');
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd /Users/patty/dev/dossier && npx vitest run src/connectors/jira.test.ts`

Expected: FAIL — `mapJiraIssueToPayload` not exported from `./jira`.

**Step 3: Commit**

```
git add src/connectors/jira.test.ts
git commit -m "test(connectors): add Jira mapping function test suite with fixtures"
```

---

### Task 5: Jira Connector — Implementation

**Files:**
- Modify: `src/connectors/jira.ts` (replace stub)

**Step 1: Implement the Jira connector**

Replace the contents of `src/connectors/jira.ts`:

```typescript
import { adfToMarkdown } from './adf-to-markdown';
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

// -- Mapping function (pure, testable) --------------------------------------

// These types represent the shape of the Jira v3 API response.
// They're intentionally loose (lots of `any`) because Jira responses
// are complex and we only extract what we need.
interface JiraIssueResponse {
  key: string;
  fields: {
    summary: string;
    description: unknown;
    status: { name: string } | null;
    assignee: { displayName: string; accountId: string } | null;
    reporter: { displayName: string; accountId: string } | null;
    priority: { name: string } | null;
    labels: string[];
    created: string;
    updated: string;
    comment: {
      comments: JiraComment[];
    };
  };
  changelog?: {
    histories: JiraHistory[];
  };
}

interface JiraComment {
  id: string;
  author: { displayName: string; accountId: string };
  created: string;
  body: unknown;
}

interface JiraHistory {
  id: string;
  created: string;
  author: { displayName: string };
  items: { field: string; fromString: string | null; toString: string | null }[];
}

export function mapJiraIssueToPayload(
  issue: JiraIssueResponse,
  ticketRef: TicketRef,
  baseUrl: string
): SourcePayload {
  const now = new Date().toISOString();
  const chunks: SourceChunk[] = [];
  const people = new Set<string>();
  const urls: string[] = [];
  const timestamps: string[] = [];

  const issueUrl = `${baseUrl}/browse/${issue.key}`;
  urls.push(issueUrl);

  // Collect people
  if (issue.fields.assignee) people.add(issue.fields.assignee.displayName);
  if (issue.fields.reporter) people.add(issue.fields.reporter.displayName);

  // Collect timestamps
  if (issue.fields.created) timestamps.push(issue.fields.created);
  if (issue.fields.updated) timestamps.push(issue.fields.updated);

  // Issue chunk: title + metadata + description
  const descMd = adfToMarkdown(issue.fields.description as Parameters<typeof adfToMarkdown>[0]);
  const metaLines = [
    `# ${issue.fields.summary}`,
    '',
    `**Status:** ${issue.fields.status?.name ?? 'Unknown'}`,
    issue.fields.assignee ? `**Assignee:** ${issue.fields.assignee.displayName}` : null,
    issue.fields.reporter ? `**Reporter:** ${issue.fields.reporter.displayName}` : null,
    issue.fields.priority ? `**Priority:** ${issue.fields.priority.name}` : null,
    issue.fields.labels.length > 0 ? `**Labels:** ${issue.fields.labels.join(', ')}` : null,
    '',
    descMd,
  ]
    .filter((line) => line !== null)
    .join('\n');

  chunks.push({
    id: `jira-issue-${issue.key}`,
    kind: 'issue',
    content: metaLines,
    author: issue.fields.reporter?.displayName,
    timestamp: issue.fields.created,
    url: issueUrl,
  });

  // Comment chunks
  for (const comment of issue.fields.comment.comments) {
    people.add(comment.author.displayName);
    timestamps.push(comment.created);

    const commentUrl = `${issueUrl}?focusedCommentId=${comment.id}`;
    urls.push(commentUrl);

    chunks.push({
      id: `jira-comment-${comment.id}`,
      kind: 'comment',
      content: adfToMarkdown(comment.body as Parameters<typeof adfToMarkdown>[0]),
      author: comment.author.displayName,
      timestamp: comment.created,
      url: commentUrl,
    });
  }

  // Changelog chunk
  const histories = issue.changelog?.histories ?? [];
  if (histories.length > 0) {
    const changeLines = histories.map((h) => {
      const changes = h.items
        .map((item) => `${item.field}: ${item.fromString ?? '(none)'} -> ${item.toString ?? '(none)'}`)
        .join(', ');
      return `- ${h.created} ${h.author.displayName}: ${changes}`;
    });

    for (const h of histories) {
      people.add(h.author.displayName);
      timestamps.push(h.created);
    }

    chunks.push({
      id: `jira-changelog-${issue.key}`,
      kind: 'changelog',
      content: changeLines.join('\n'),
      timestamp: histories[0].created,
      url: issueUrl,
    });
  }

  // Compute date range
  const sorted = timestamps.sort();
  const dateRange = {
    earliest: sorted[0] ?? now,
    latest: sorted[sorted.length - 1] ?? now,
  };

  return {
    sourceType: 'jira',
    ticketRef,
    fetchedAt: now,
    chunks,
    people: [...people],
    urls,
    dateRange,
  };
}

// -- Jira Connector class ---------------------------------------------------

export const jiraConnector: SourceConnector = {
  id: 'jira' as SourceType,
  displayName: 'Jira',
  icon: 'jira',

  async status(): Promise<ConnectionStatus> {
    const email = await getSetting<string>('jira_email');
    const token = await getSetting<string>('jira_api_token');
    const baseUrl = await getSetting<string>('jira_base_url');
    if (email && token && baseUrl) return 'connected';
    return 'disconnected';
  },

  async connect(): Promise<void> {
    // No-op for paste-your-token mode.
    // Settings page handles credential entry.
  },

  async disconnect(): Promise<void> {
    // No-op for paste-your-token mode.
  },

  async refreshIfNeeded(): Promise<void> {
    // No-op — basic auth tokens don't expire.
  },

  async fetchContext(ticket: TicketRef, _opts?: FetchOpts): Promise<SourcePayload> {
    const email = await getSetting<string>('jira_email');
    const token = await getSetting<string>('jira_api_token');
    const baseUrlRaw = await getSetting<string>('jira_base_url');

    if (!email || !token || !baseUrlRaw) {
      throw new Error('Jira credentials not configured. Add them in Settings.');
    }

    // Normalize base URL: ensure https:// prefix, strip trailing slash
    const baseUrl = baseUrlRaw.startsWith('http')
      ? baseUrlRaw.replace(/\/+$/, '')
      : `https://${baseUrlRaw.replace(/\/+$/, '')}`;

    const apiBase = `${baseUrl}/rest/api/3`;
    const auth = btoa(`${email}:${token}`);

    const response = await fetch(
      `${apiBase}/issue/${ticket.externalId}?expand=changelog&fields=summary,description,status,assignee,reporter,comment,priority,labels,created,updated`,
      {
        headers: {
          Authorization: `Basic ${auth}`,
          Accept: 'application/json',
        },
      }
    );

    if (response.status === 401 || response.status === 403) {
      throw new Error('Jira credentials invalid or expired.');
    }
    if (response.status === 404) {
      throw new Error(`Ticket ${ticket.externalId} not found in Jira.`);
    }
    if (!response.ok) {
      throw new Error(`Jira API error: ${response.status} ${response.statusText}`);
    }

    const issue: JiraIssueResponse = await response.json();
    return mapJiraIssueToPayload(issue, ticket, baseUrl);
  },
};
```

**Step 2: Run tests**

Run: `cd /Users/patty/dev/dossier && npx vitest run src/connectors/jira.test.ts`

Expected: All PASS

**Step 3: Also run ADF tests to make sure nothing broke**

Run: `cd /Users/patty/dev/dossier && npx vitest run`

Expected: All PASS

**Step 4: Commit**

```
git add src/connectors/jira.ts
git commit -m "✨ feat(connectors): implement Jira connector with ADF conversion"
```

---

### Task 6: GitHub Connector — Mapping Tests

**Files:**
- Create: `src/connectors/github.test.ts`

**Step 1: Write tests for GitHub response-to-SourcePayload mapping**

Create `src/connectors/github.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { mapGitHubSearchToPayload } from './github';
import type { TicketRef } from '@/types/sources';

// Fixture: GitHub search result (one PR) + its detail + reviews
const searchResultFixture = {
  items: [
    {
      number: 892,
      title: 'ENG-4521: Add webhook retry logic',
      html_url: 'https://github.com/acme/api/pull/892',
      user: { login: 'alexkim' },
      state: 'open',
      created_at: '2026-03-15T10:00:00Z',
      updated_at: '2026-03-19T16:00:00Z',
      pull_request: { html_url: 'https://github.com/acme/api/pull/892' },
      repository_url: 'https://api.github.com/repos/acme/api',
    },
  ],
};

const prDetailFixture = {
  number: 892,
  title: 'ENG-4521: Add webhook retry logic',
  body: '## Changes\n\nAdds exponential backoff retry to the payment webhook handler.\n\nCloses ENG-4521',
  html_url: 'https://github.com/acme/api/pull/892',
  user: { login: 'alexkim' },
  state: 'open',
  merged: false,
  head: { ref: 'feature/ENG-4521-webhook-retry' },
  base: { ref: 'main' },
  created_at: '2026-03-15T10:00:00Z',
  updated_at: '2026-03-19T16:00:00Z',
  additions: 145,
  deletions: 23,
  changed_files: 4,
};

const reviewsFixture = [
  {
    id: 1,
    user: { login: 'sarahchen' },
    state: 'CHANGES_REQUESTED',
    body: 'Looks good overall but we need to handle the max retry case. What happens after 3 retries fail?',
    submitted_at: '2026-03-17T14:00:00Z',
  },
  {
    id: 2,
    user: { login: 'marcusr' },
    state: 'APPROVED',
    body: '',
    submitted_at: '2026-03-19T09:00:00Z',
  },
];

const ticketRef: TicketRef = {
  externalId: 'ENG-4521',
  sourceType: 'jira',
  url: 'https://company.atlassian.net/browse/ENG-4521',
};

describe('mapGitHubSearchToPayload', () => {
  const prData = [{ detail: prDetailFixture, reviews: reviewsFixture }];

  it('returns a valid SourcePayload with correct sourceType', () => {
    const payload = mapGitHubSearchToPayload(prData, ticketRef);
    expect(payload.sourceType).toBe('github');
    expect(payload.ticketRef).toEqual(ticketRef);
  });

  it('creates a pr chunk per PR with title and body', () => {
    const payload = mapGitHubSearchToPayload(prData, ticketRef);
    const prChunks = payload.chunks.filter((c) => c.kind === 'pr');
    expect(prChunks).toHaveLength(1);
    expect(prChunks[0].content).toContain('ENG-4521: Add webhook retry logic');
    expect(prChunks[0].content).toContain('exponential backoff');
    expect(prChunks[0].content).toContain('open');
    expect(prChunks[0].author).toBe('alexkim');
    expect(prChunks[0].url).toBe('https://github.com/acme/api/pull/892');
  });

  it('creates a review chunk per non-empty review', () => {
    const payload = mapGitHubSearchToPayload(prData, ticketRef);
    const reviews = payload.chunks.filter((c) => c.kind === 'review');
    // Only the review with a body should appear
    expect(reviews).toHaveLength(1);
    expect(reviews[0].content).toContain('CHANGES_REQUESTED');
    expect(reviews[0].content).toContain('max retry case');
    expect(reviews[0].author).toBe('sarahchen');
  });

  it('still includes empty-body reviews as approval/rejection signals', () => {
    // Actually, let's include all reviews since the state itself is useful
    const payload = mapGitHubSearchToPayload(prData, ticketRef);
    const reviews = payload.chunks.filter((c) => c.kind === 'review');
    // Both reviews should be present (state is the signal, not body)
    expect(reviews).toHaveLength(2);
    expect(reviews[1].content).toContain('APPROVED');
    expect(reviews[1].author).toBe('marcusr');
  });

  it('extracts people from PR author and reviewers', () => {
    const payload = mapGitHubSearchToPayload(prData, ticketRef);
    expect(payload.people).toContain('alexkim');
    expect(payload.people).toContain('sarahchen');
    expect(payload.people).toContain('marcusr');
  });

  it('computes dateRange across PR and reviews', () => {
    const payload = mapGitHubSearchToPayload(prData, ticketRef);
    expect(new Date(payload.dateRange.earliest).getTime())
      .toBeLessThanOrEqual(new Date(payload.dateRange.latest).getTime());
  });

  it('collects PR URLs', () => {
    const payload = mapGitHubSearchToPayload(prData, ticketRef);
    expect(payload.urls).toContain('https://github.com/acme/api/pull/892');
  });

  it('handles empty PR list', () => {
    const payload = mapGitHubSearchToPayload([], ticketRef);
    expect(payload.chunks).toHaveLength(0);
    expect(payload.people).toHaveLength(0);
  });

  it('handles PR with no reviews', () => {
    const noReviews = [{ detail: prDetailFixture, reviews: [] }];
    const payload = mapGitHubSearchToPayload(noReviews, ticketRef);
    const prChunks = payload.chunks.filter((c) => c.kind === 'pr');
    const reviewChunks = payload.chunks.filter((c) => c.kind === 'review');
    expect(prChunks).toHaveLength(1);
    expect(reviewChunks).toHaveLength(0);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `cd /Users/patty/dev/dossier && npx vitest run src/connectors/github.test.ts`

Expected: FAIL — `mapGitHubSearchToPayload` not exported from `./github`.

**Step 3: Commit**

```
git add src/connectors/github.test.ts
git commit -m "test(connectors): add GitHub mapping function test suite with fixtures"
```

---

### Task 7: GitHub Connector — Implementation

**Files:**
- Modify: `src/connectors/github.ts` (replace stub)

**Step 1: Implement the GitHub connector**

Replace the contents of `src/connectors/github.ts`:

```typescript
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

// -- Types for GitHub API responses -----------------------------------------

interface GitHubSearchResult {
  items: GitHubSearchItem[];
}

interface GitHubSearchItem {
  number: number;
  title: string;
  html_url: string;
  user: { login: string };
  state: string;
  created_at: string;
  updated_at: string;
  repository_url: string;
}

interface GitHubPRDetail {
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  user: { login: string };
  state: string;
  merged: boolean;
  head: { ref: string };
  base: { ref: string };
  created_at: string;
  updated_at: string;
  additions: number;
  deletions: number;
  changed_files: number;
}

interface GitHubReview {
  id: number;
  user: { login: string };
  state: string;
  body: string | null;
  submitted_at: string;
}

interface PRWithReviews {
  detail: GitHubPRDetail;
  reviews: GitHubReview[];
}

// -- Mapping function (pure, testable) --------------------------------------

export function mapGitHubSearchToPayload(
  prs: PRWithReviews[],
  ticketRef: TicketRef
): SourcePayload {
  const now = new Date().toISOString();
  const chunks: SourceChunk[] = [];
  const people = new Set<string>();
  const urls: string[] = [];
  const timestamps: string[] = [];

  for (const { detail, reviews } of prs) {
    people.add(detail.user.login);
    urls.push(detail.html_url);
    timestamps.push(detail.created_at, detail.updated_at);

    // PR state line
    const state = detail.merged ? 'merged' : detail.state;
    const stats = `+${detail.additions} -${detail.deletions} across ${detail.changed_files} files`;
    const branch = `${detail.head.ref} -> ${detail.base.ref}`;

    const prContent = [
      `## PR #${detail.number}: ${detail.title}`,
      '',
      `**State:** ${state} | **Branch:** ${branch}`,
      `**Stats:** ${stats}`,
      '',
      detail.body ?? '(no description)',
    ].join('\n');

    chunks.push({
      id: `github-pr-${detail.number}`,
      kind: 'pr',
      content: prContent,
      author: detail.user.login,
      timestamp: detail.created_at,
      url: detail.html_url,
    });

    // Review chunks
    for (const review of reviews) {
      people.add(review.user.login);
      timestamps.push(review.submitted_at);

      const reviewContent = [
        `**${review.user.login}** — ${review.state}`,
        '',
        review.body || '(no comment)',
      ].join('\n');

      chunks.push({
        id: `github-review-${detail.number}-${review.id}`,
        kind: 'review',
        content: reviewContent,
        author: review.user.login,
        timestamp: review.submitted_at,
        url: detail.html_url,
      });
    }
  }

  const sorted = timestamps.sort();
  return {
    sourceType: 'github',
    ticketRef,
    fetchedAt: now,
    chunks,
    people: [...people],
    urls,
    dateRange: {
      earliest: sorted[0] ?? now,
      latest: sorted[sorted.length - 1] ?? now,
    },
  };
}

// -- GitHub Connector class -------------------------------------------------

const GITHUB_API = 'https://api.github.com';
const MAX_PRS = 5;

async function githubFetch(path: string, token: string): Promise<Response> {
  return fetch(`${GITHUB_API}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
}

export const githubConnector: SourceConnector = {
  id: 'github' as SourceType,
  displayName: 'GitHub',
  icon: 'github',

  async status(): Promise<ConnectionStatus> {
    const token = await getSetting<string>('github_token');
    if (token) return 'connected';
    return 'disconnected';
  },

  async connect(): Promise<void> {
    // No-op for paste-your-token mode.
  },

  async disconnect(): Promise<void> {
    // No-op for paste-your-token mode.
  },

  async refreshIfNeeded(): Promise<void> {
    // No-op — PATs don't expire (unless fine-grained with expiry).
  },

  async fetchContext(ticket: TicketRef, _opts?: FetchOpts): Promise<SourcePayload> {
    const token = await getSetting<string>('github_token');

    if (!token) {
      throw new Error('GitHub token not configured. Add it in Settings.');
    }

    // Search for PRs mentioning the ticket ID
    const searchResponse = await githubFetch(
      `/search/issues?q=${encodeURIComponent(ticket.externalId)}+type:pr&per_page=${MAX_PRS}`,
      token
    );

    if (searchResponse.status === 401) {
      throw new Error('GitHub token invalid.');
    }
    if (!searchResponse.ok) {
      throw new Error(`GitHub search error: ${searchResponse.status} ${searchResponse.statusText}`);
    }

    const searchResult: GitHubSearchResult = await searchResponse.json();

    // For each PR, fetch detail + reviews
    const prData: PRWithReviews[] = [];

    for (const item of searchResult.items.slice(0, MAX_PRS)) {
      // Extract owner/repo from repository_url
      // e.g. "https://api.github.com/repos/acme/api" -> "/repos/acme/api"
      const repoPath = item.repository_url.replace(GITHUB_API, '');

      const [detailRes, reviewsRes] = await Promise.all([
        githubFetch(`${repoPath}/pulls/${item.number}`, token),
        githubFetch(`${repoPath}/pulls/${item.number}/reviews`, token),
      ]);

      if (!detailRes.ok || !reviewsRes.ok) continue;

      const detail: GitHubPRDetail = await detailRes.json();
      const reviews: GitHubReview[] = await reviewsRes.json();

      prData.push({ detail, reviews });
    }

    return mapGitHubSearchToPayload(prData, ticket);
  },
};
```

**Step 2: Run tests**

Run: `cd /Users/patty/dev/dossier && npx vitest run src/connectors/github.test.ts`

Expected: All PASS (or some may need adjustment — see Step 3)

**Step 3: Adjust tests if needed**

The test for "still includes empty-body reviews" expects 2 review chunks. Verify the implementation matches — it should, since we iterate all reviews regardless of body content.

**Step 4: Run full test suite**

Run: `cd /Users/patty/dev/dossier && npx vitest run`

Expected: All PASS (ADF tests + Jira tests + GitHub tests)

**Step 5: Commit**

```
git add src/connectors/github.ts
git commit -m "✨ feat(connectors): implement GitHub connector with PR search and reviews"
```

---

### Task 8: Connector Registry and Barrel Export

**Files:**
- Modify: `src/connectors/index.ts` (replace stub)

**Step 1: Replace the barrel export with a registry**

Replace the contents of `src/connectors/index.ts`:

```typescript
import { jiraConnector } from './jira';
import { githubConnector } from './github';
import type { SourceConnector, SourceType } from '@/types/sources';

export { jiraConnector } from './jira';
export { githubConnector } from './github';
export { adfToMarkdown } from './adf-to-markdown';
export { mapJiraIssueToPayload } from './jira';
export { mapGitHubSearchToPayload } from './github';

const connectors: Record<string, SourceConnector> = {
  jira: jiraConnector,
  github: githubConnector,
};

export function getConnector(sourceType: SourceType): SourceConnector | undefined {
  return connectors[sourceType];
}

export function getAllConnectors(): SourceConnector[] {
  return Object.values(connectors);
}
```

**Step 2: Verify TypeScript compiles**

Run: `cd /Users/patty/dev/dossier && npx tsc --noEmit`

Expected: No errors

**Step 3: Run full test suite**

Run: `cd /Users/patty/dev/dossier && npx vitest run`

Expected: All PASS

**Step 4: Commit**

```
git add src/connectors/index.ts
git commit -m "✨ feat(connectors): add connector registry with barrel exports"
```

---

### Task 9: Full Build Verification

**Step 1: Run TypeScript type check**

Run: `cd /Users/patty/dev/dossier && npx tsc --noEmit`

Expected: No errors

**Step 2: Run all tests**

Run: `cd /Users/patty/dev/dossier && npx vitest run`

Expected: All PASS

**Step 3: Run Rust tests (make sure nothing broke)**

Run: `cd /Users/patty/dev/dossier/src-tauri && cargo test -- --nocapture`

Expected: All 9 PASS

**Step 4: Verify Tauri builds**

Run: `cd /Users/patty/dev/dossier/src-tauri && cargo build`

Expected: Compiles with no errors
