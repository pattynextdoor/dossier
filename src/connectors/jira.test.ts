import { describe, it, expect, beforeEach } from 'vitest';
import { mapJiraIssueToPayload, JiraIssueResponse } from './jira';
import type { TicketRef } from '@/types/sources';

// ---------------------------------------------------------------------------
// Realistic Jira v3 API fixture
// ---------------------------------------------------------------------------

function makeFixture(): JiraIssueResponse {
  return {
    key: 'PROJ-123',
    fields: {
      summary: 'Implement OAuth2 login flow',
      description: {
        version: 1,
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'We need to add OAuth2 support for the ' },
              {
                type: 'text',
                text: 'login page',
                marks: [{ type: 'strong' }],
              },
              { type: 'text', text: '.' },
            ],
          },
          {
            type: 'heading',
            attrs: { level: 2 },
            content: [{ type: 'text', text: 'Acceptance Criteria' }],
          },
          {
            type: 'bulletList',
            content: [
              {
                type: 'listItem',
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'text', text: 'User can log in with Google' }],
                  },
                ],
              },
              {
                type: 'listItem',
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'text', text: 'Token is stored securely' }],
                  },
                ],
              },
            ],
          },
        ],
      },
      status: { name: 'In Progress' },
      assignee: { displayName: 'Alice Johnson', accountId: 'acc-alice' },
      reporter: { displayName: 'Bob Smith', accountId: 'acc-bob' },
      priority: { name: 'High' },
      labels: ['backend', 'security'],
      created: '2026-03-01T10:00:00.000Z',
      updated: '2026-03-18T14:30:00.000Z',
      comment: {
        comments: [
          {
            id: '10001',
            author: { displayName: 'Charlie Dev', accountId: 'acc-charlie' },
            body: {
              version: 1,
              type: 'doc',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'text', text: 'I started working on the Google provider.' },
                  ],
                },
              ],
            },
            created: '2026-03-05T09:15:00.000Z',
            updated: '2026-03-05T09:15:00.000Z',
          },
          {
            id: '10002',
            author: { displayName: 'Alice Johnson', accountId: 'acc-alice' },
            body: {
              version: 1,
              type: 'doc',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'text', text: 'Make sure we handle token refresh as well.' },
                  ],
                },
              ],
            },
            created: '2026-03-06T11:00:00.000Z',
            updated: '2026-03-06T11:00:00.000Z',
          },
        ],
      },
    },
    changelog: {
      histories: [
        {
          id: 'h1',
          author: { displayName: 'Bob Smith', accountId: 'acc-bob' },
          created: '2026-03-02T08:00:00.000Z',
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
          author: { displayName: 'Alice Johnson', accountId: 'acc-alice' },
          created: '2026-03-10T16:00:00.000Z',
          items: [
            {
              field: 'priority',
              fromString: 'Medium',
              toString: 'High',
            },
            {
              field: 'assignee',
              fromString: null,
              toString: 'Alice Johnson',
            },
          ],
        },
      ],
    },
  };
}

const ticketRef: TicketRef = {
  externalId: 'PROJ-123',
  sourceType: 'jira',
};

const baseUrl = 'https://myteam.atlassian.net';

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('mapJiraIssueToPayload', () => {
  let payload: ReturnType<typeof mapJiraIssueToPayload>;

  beforeEach(() => {
    payload = mapJiraIssueToPayload(makeFixture(), ticketRef, baseUrl);
  });

  it('returns a valid SourcePayload with correct sourceType', () => {
    expect(payload.sourceType).toBe('jira');
    expect(payload.ticketRef).toBe(ticketRef);
    expect(payload.fetchedAt).toBeTruthy();
    // fetchedAt should be a valid ISO timestamp
    expect(new Date(payload.fetchedAt).toISOString()).toBe(payload.fetchedAt);
  });

  it('creates an issue chunk with title, metadata, and ADF-converted content', () => {
    const issueChunk = payload.chunks.find((c) => c.kind === 'issue');
    expect(issueChunk).toBeDefined();
    expect(issueChunk!.id).toBe('jira-issue-PROJ-123');
    expect(issueChunk!.url).toBe('https://myteam.atlassian.net/browse/PROJ-123');

    // Title
    expect(issueChunk!.content).toContain('# Implement OAuth2 login flow');
    // Metadata lines
    expect(issueChunk!.content).toContain('**Status:** In Progress');
    expect(issueChunk!.content).toContain('**Assignee:** Alice Johnson');
    expect(issueChunk!.content).toContain('**Reporter:** Bob Smith');
    expect(issueChunk!.content).toContain('**Priority:** High');
    expect(issueChunk!.content).toContain('**Labels:** backend, security');
    // ADF-converted description
    expect(issueChunk!.content).toContain('**login page**');
    expect(issueChunk!.content).toContain('## Acceptance Criteria');
    expect(issueChunk!.content).toContain('- User can log in with Google');
  });

  it('creates comment chunks with markdown content, authors, and timestamps', () => {
    const commentChunks = payload.chunks.filter((c) => c.kind === 'comment');
    expect(commentChunks).toHaveLength(2);

    const first = commentChunks[0];
    expect(first.id).toBe('jira-comment-10001');
    expect(first.author).toBe('Charlie Dev');
    expect(first.timestamp).toBe('2026-03-05T09:15:00.000Z');
    expect(first.content).toContain('I started working on the Google provider.');
    expect(first.url).toBe(
      'https://myteam.atlassian.net/browse/PROJ-123?focusedCommentId=10001',
    );

    const second = commentChunks[1];
    expect(second.id).toBe('jira-comment-10002');
    expect(second.author).toBe('Alice Johnson');
    expect(second.content).toContain('Make sure we handle token refresh as well.');
  });

  it('creates a changelog chunk from history entries', () => {
    const changelogChunk = payload.chunks.find((c) => c.kind === 'changelog');
    expect(changelogChunk).toBeDefined();
    expect(changelogChunk!.id).toBe('jira-changelog-PROJ-123');

    const content = changelogChunk!.content;
    expect(content).toContain('Bob Smith: status: To Do -> In Progress');
    expect(content).toContain('Alice Johnson: priority: Medium -> High');
    expect(content).toContain('Alice Johnson: assignee: (none) -> Alice Johnson');
  });

  it('extracts deduplicated people from all sources', () => {
    // Alice appears as assignee, comment author, and changelog author -- should only appear once
    expect(payload.people).toContain('Alice Johnson');
    expect(payload.people).toContain('Bob Smith');
    expect(payload.people).toContain('Charlie Dev');
    expect(payload.people).toHaveLength(3);
  });

  it('computes dateRange from all timestamps', () => {
    // Earliest: issue created 2026-03-01
    expect(payload.dateRange.earliest).toBe('2026-03-01T10:00:00.000Z');
    // Latest: issue updated 2026-03-18
    expect(payload.dateRange.latest).toBe('2026-03-18T14:30:00.000Z');
  });

  it('builds URLs for issue and comments', () => {
    expect(payload.urls).toHaveLength(3);
    expect(payload.urls[0]).toBe('https://myteam.atlassian.net/browse/PROJ-123');
    expect(payload.urls[1]).toBe(
      'https://myteam.atlassian.net/browse/PROJ-123?focusedCommentId=10001',
    );
    expect(payload.urls[2]).toBe(
      'https://myteam.atlassian.net/browse/PROJ-123?focusedCommentId=10002',
    );
  });

  it('handles issue with no comments', () => {
    const fixture = makeFixture();
    fixture.fields.comment = { comments: [] };
    const result = mapJiraIssueToPayload(fixture, ticketRef, baseUrl);

    const commentChunks = result.chunks.filter((c) => c.kind === 'comment');
    expect(commentChunks).toHaveLength(0);

    // URLs should only have the issue URL
    expect(result.urls).toHaveLength(1);
    expect(result.urls[0]).toBe('https://myteam.atlassian.net/browse/PROJ-123');
  });

  it('handles issue with no changelog', () => {
    const fixture = makeFixture();
    delete fixture.changelog;
    const result = mapJiraIssueToPayload(fixture, ticketRef, baseUrl);

    const changelogChunk = result.chunks.find((c) => c.kind === 'changelog');
    expect(changelogChunk).toBeUndefined();

    // People should still include assignee, reporter from issue fields
    expect(result.people).toContain('Alice Johnson');
    expect(result.people).toContain('Bob Smith');
  });

  it('handles null description', () => {
    const fixture = makeFixture();
    fixture.fields.description = null;
    const result = mapJiraIssueToPayload(fixture, ticketRef, baseUrl);

    const issueChunk = result.chunks.find((c) => c.kind === 'issue');
    expect(issueChunk).toBeDefined();
    // Should still have the title and metadata, just no description body
    expect(issueChunk!.content).toContain('# Implement OAuth2 login flow');
    expect(issueChunk!.content).toContain('**Status:** In Progress');
  });
});
