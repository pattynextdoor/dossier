import { describe, it, expect } from 'vitest';
import { mapLinearIssueToPayload, LinearIssue } from './linear';
import type { TicketRef } from '@/types/sources';

const TICKET_REF: TicketRef = {
  externalId: 'ENG-42',
  sourceType: 'linear',
};

function makeFixture(): LinearIssue {
  return {
    id: 'issue-uuid-1',
    identifier: 'ENG-42',
    title: 'Add rate limiting to public API',
    description:
      'We need to add rate limiting to prevent abuse.\n\n## Requirements\n- 100 req/min per user\n- 429 response with retry-after header',
    state: { name: 'In Progress' },
    assignee: { name: 'Alice Johnson', email: 'alice@example.com' },
    creator: { name: 'Bob Smith', email: 'bob@example.com' },
    priority: 2,
    createdAt: '2026-03-01T10:00:00.000Z',
    updatedAt: '2026-03-18T14:30:00.000Z',
    url: 'https://linear.app/acme/issue/ENG-42',
    labels: { nodes: [{ name: 'backend' }, { name: 'security' }] },
    comments: {
      nodes: [
        {
          id: 'comment-1',
          body: 'I started looking at the token bucket approach. Should work well for our scale.',
          createdAt: '2026-03-05T09:00:00.000Z',
          user: { name: 'Alice Johnson', email: 'alice@example.com' },
        },
        {
          id: 'comment-2',
          body: 'Make sure we exempt health check endpoints from rate limiting.',
          createdAt: '2026-03-06T11:00:00.000Z',
          user: { name: 'Charlie Dev', email: 'charlie@example.com' },
        },
      ],
    },
    project: { name: 'API Hardening' },
    team: { name: 'Platform' },
  };
}

describe('mapLinearIssueToPayload', () => {
  it('sets sourceType to linear', () => {
    const result = mapLinearIssueToPayload(makeFixture(), TICKET_REF);
    expect(result.sourceType).toBe('linear');
  });

  it('creates issue and comment chunks', () => {
    const result = mapLinearIssueToPayload(makeFixture(), TICKET_REF);
    expect(result.chunks).toHaveLength(3); // 1 issue + 2 comments
  });

  it('issue chunk includes title and metadata', () => {
    const result = mapLinearIssueToPayload(makeFixture(), TICKET_REF);
    const issueChunk = result.chunks.find((c) => c.kind === 'issue')!;
    expect(issueChunk.content).toContain('Add rate limiting to public API');
    expect(issueChunk.content).toContain('**Status:** In Progress');
    expect(issueChunk.content).toContain('**Assignee:** Alice Johnson');
    expect(issueChunk.content).toContain('**Priority:** High');
    expect(issueChunk.content).toContain('**Team:** Platform');
    expect(issueChunk.content).toContain('**Project:** API Hardening');
    expect(issueChunk.content).toContain('**Labels:** backend, security');
  });

  it('issue chunk includes description markdown', () => {
    const result = mapLinearIssueToPayload(makeFixture(), TICKET_REF);
    const issueChunk = result.chunks.find((c) => c.kind === 'issue')!;
    expect(issueChunk.content).toContain('100 req/min per user');
  });

  it('comment chunks have correct content and author', () => {
    const result = mapLinearIssueToPayload(makeFixture(), TICKET_REF);
    const comments = result.chunks.filter((c) => c.kind === 'comment');
    expect(comments[0].content).toContain('token bucket');
    expect(comments[0].author).toBe('Alice Johnson');
    expect(comments[1].content).toContain('health check');
    expect(comments[1].author).toBe('Charlie Dev');
  });

  it('extracts people from assignee, creator, and commenters', () => {
    const result = mapLinearIssueToPayload(makeFixture(), TICKET_REF);
    expect(result.people).toContain('Alice Johnson');
    expect(result.people).toContain('Bob Smith');
    expect(result.people).toContain('Charlie Dev');
  });

  it('deduplicates people', () => {
    const result = mapLinearIssueToPayload(makeFixture(), TICKET_REF);
    const aliceCount = result.people.filter((p) => p === 'Alice Johnson').length;
    expect(aliceCount).toBe(1);
  });

  it('sets correct issue URL', () => {
    const result = mapLinearIssueToPayload(makeFixture(), TICKET_REF);
    expect(result.urls).toContain('https://linear.app/acme/issue/ENG-42');
  });

  it('computes date range from all timestamps', () => {
    const result = mapLinearIssueToPayload(makeFixture(), TICKET_REF);
    expect(result.dateRange.earliest).toBe('2026-03-01T10:00:00.000Z');
    expect(result.dateRange.latest).toBe('2026-03-18T14:30:00.000Z');
  });

  it('sets chunk IDs with linear prefix', () => {
    const result = mapLinearIssueToPayload(makeFixture(), TICKET_REF);
    expect(result.chunks[0].id).toBe('linear-issue-ENG-42');
    expect(result.chunks[1].id).toBe('linear-comment-comment-1');
  });

  it('handles issue with no description', () => {
    const fixture = makeFixture();
    fixture.description = null;
    const result = mapLinearIssueToPayload(fixture, TICKET_REF);
    expect(result.chunks[0].content).toContain('Add rate limiting');
  });

  it('handles issue with no comments', () => {
    const fixture = makeFixture();
    fixture.comments = { nodes: [] };
    const result = mapLinearIssueToPayload(fixture, TICKET_REF);
    expect(result.chunks).toHaveLength(1);
  });

  it('handles issue with no assignee or creator', () => {
    const fixture = makeFixture();
    fixture.assignee = null;
    fixture.creator = null;
    fixture.comments = { nodes: [] };
    const result = mapLinearIssueToPayload(fixture, TICKET_REF);
    expect(result.people).toHaveLength(0);
  });
});
