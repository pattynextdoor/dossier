import { describe, it, expect, beforeEach } from 'vitest';
import { mapConfluenceSearchToPayload, ConfluencePage, ConfluenceComment } from './confluence';
import type { TicketRef } from '@/types/sources';

// ---------------------------------------------------------------------------
// Realistic Confluence fixtures
// ---------------------------------------------------------------------------

function makeComment(overrides?: Partial<ConfluenceComment>): ConfluenceComment {
  return {
    id: '9001',
    author: 'bob',
    bodyMarkdown: 'Looks good, but we should revisit the error handling.',
    created: '2026-03-14T11:00:00Z',
    url: 'https://acme.atlassian.net/wiki/pages/9001',
    ...overrides,
  };
}

function makePage(overrides?: Partial<ConfluencePage>): ConfluencePage {
  return {
    id: '12345',
    title: 'PROJ-123 Design Doc',
    spaceKey: 'ENG',
    spaceName: 'Engineering',
    bodyMarkdown: 'This document describes the design for the new auth flow.',
    url: 'https://acme.atlassian.net/wiki/spaces/ENG/pages/12345',
    lastUpdated: '2026-03-15T09:00:00Z',
    lastUpdatedBy: 'alice',
    comments: [makeComment()],
    ...overrides,
  };
}

const ticketRef: TicketRef = {
  externalId: 'PROJ-123',
  sourceType: 'jira',
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('mapConfluenceSearchToPayload', () => {
  let payload: ReturnType<typeof mapConfluenceSearchToPayload>;

  beforeEach(() => {
    payload = mapConfluenceSearchToPayload([makePage()], ticketRef);
  });

  it('returns sourceType confluence', () => {
    expect(payload.sourceType).toBe('confluence');
    expect(payload.ticketRef).toBe(ticketRef);
    expect(payload.fetchedAt).toBeTruthy();
    expect(new Date(payload.fetchedAt).toISOString()).toBe(payload.fetchedAt);
  });

  it('creates page and comment chunks', () => {
    const pageChunks = payload.chunks.filter((c) => c.kind === 'page');
    const commentChunks = payload.chunks.filter((c) => c.kind === 'comment');
    expect(pageChunks).toHaveLength(1);
    expect(commentChunks).toHaveLength(1);
  });

  it('page chunk includes title and space name', () => {
    const pageChunk = payload.chunks.find((c) => c.kind === 'page');
    expect(pageChunk).toBeDefined();
    expect(pageChunk!.id).toBe('confluence-page-12345');
    expect(pageChunk!.content).toContain('# PROJ-123 Design Doc');
    expect(pageChunk!.content).toContain('**Space:** Engineering');
    expect(pageChunk!.content).toContain('by alice');
    expect(pageChunk!.content).toContain('This document describes the design for the new auth flow.');
  });

  it('comment chunk has correct author', () => {
    const commentChunk = payload.chunks.find((c) => c.kind === 'comment');
    expect(commentChunk).toBeDefined();
    expect(commentChunk!.id).toBe('confluence-comment-9001');
    expect(commentChunk!.author).toBe('bob');
    expect(commentChunk!.content).toContain('Looks good, but we should revisit the error handling.');
  });

  it('extracts people from page and comment authors', () => {
    expect(payload.people).toContain('alice');
    expect(payload.people).toContain('bob');
    expect(payload.people).toHaveLength(2);
  });

  it('deduplicates people when comment author matches page author', () => {
    const page = makePage({
      comments: [makeComment({ author: 'alice' })],
    });
    const result = mapConfluenceSearchToPayload([page], ticketRef);
    const aliceCount = result.people.filter((p) => p === 'alice').length;
    expect(aliceCount).toBe(1);
  });

  it('uses correct page URL', () => {
    expect(payload.urls).toContain('https://acme.atlassian.net/wiki/spaces/ENG/pages/12345');
  });

  it('computes dateRange from lastUpdated and comment timestamps', () => {
    // Comment created: 2026-03-14, page updated: 2026-03-15
    expect(payload.dateRange.earliest).toBe('2026-03-14T11:00:00Z');
    expect(payload.dateRange.latest).toBe('2026-03-15T09:00:00Z');
  });

  it('handles pages with no comments', () => {
    const page = makePage({ comments: [] });
    const result = mapConfluenceSearchToPayload([page], ticketRef);
    expect(result.chunks).toHaveLength(1);
    expect(result.chunks[0].kind).toBe('page');
    expect(result.people).toContain('alice');
    expect(result.people).toHaveLength(1);
  });

  it('uses correct chunk ID prefixes', () => {
    const pageChunk = payload.chunks.find((c) => c.kind === 'page');
    const commentChunk = payload.chunks.find((c) => c.kind === 'comment');
    expect(pageChunk!.id).toMatch(/^confluence-page-/);
    expect(commentChunk!.id).toMatch(/^confluence-comment-/);
  });

  it('handles empty page list with zero chunks', () => {
    const result = mapConfluenceSearchToPayload([], ticketRef);
    expect(result.sourceType).toBe('confluence');
    expect(result.chunks).toHaveLength(0);
    expect(result.people).toHaveLength(0);
    expect(result.urls).toHaveLength(0);
    expect(result.dateRange.earliest).toBe('');
    expect(result.dateRange.latest).toBe('');
  });
});
