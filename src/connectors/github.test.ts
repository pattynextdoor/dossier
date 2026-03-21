import { describe, it, expect, beforeEach } from 'vitest';
import { mapGitHubSearchToPayload, GitHubPRDetail, GitHubReview } from './github';
import type { TicketRef } from '@/types/sources';

// ---------------------------------------------------------------------------
// Realistic GitHub API fixtures
// ---------------------------------------------------------------------------

function makePRDetail(overrides?: Partial<GitHubPRDetail>): GitHubPRDetail {
  return {
    number: 42,
    title: 'Add OAuth2 login flow',
    state: 'open',
    html_url: 'https://github.com/acme/api/pull/42',
    body: 'Implements the OAuth2 login flow as described in PROJ-123.',
    user: { login: 'alice' },
    head: { ref: 'feat/oauth2-login' },
    base: { ref: 'main' },
    additions: 250,
    deletions: 30,
    changed_files: 8,
    merged: false,
    created_at: '2026-03-10T09:00:00Z',
    updated_at: '2026-03-15T14:00:00Z',
    ...overrides,
  };
}

function makeReviews(): GitHubReview[] {
  return [
    {
      id: 1001,
      user: { login: 'bob' },
      state: 'CHANGES_REQUESTED',
      body: 'Please add error handling for the token refresh.',
      submitted_at: '2026-03-12T10:30:00Z',
      html_url: 'https://github.com/acme/api/pull/42#pullrequestreview-1001',
    },
    {
      id: 1002,
      user: { login: 'charlie' },
      state: 'APPROVED',
      body: '',
      submitted_at: '2026-03-14T16:00:00Z',
      html_url: 'https://github.com/acme/api/pull/42#pullrequestreview-1002',
    },
  ];
}

const ticketRef: TicketRef = {
  externalId: 'PROJ-123',
  sourceType: 'jira',
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('mapGitHubSearchToPayload', () => {
  let payload: ReturnType<typeof mapGitHubSearchToPayload>;

  beforeEach(() => {
    payload = mapGitHubSearchToPayload(
      [{ detail: makePRDetail(), reviews: makeReviews() }],
      ticketRef,
    );
  });

  it('returns a valid SourcePayload with sourceType github', () => {
    expect(payload.sourceType).toBe('github');
    expect(payload.ticketRef).toBe(ticketRef);
    expect(payload.fetchedAt).toBeTruthy();
    expect(new Date(payload.fetchedAt).toISOString()).toBe(payload.fetchedAt);
  });

  it('creates a pr chunk with title, state, branch info, stats, and body', () => {
    const prChunk = payload.chunks.find((c) => c.kind === 'pr');
    expect(prChunk).toBeDefined();
    expect(prChunk!.id).toBe('github-pr-42');
    expect(prChunk!.content).toContain('## PR #42: Add OAuth2 login flow');
    expect(prChunk!.content).toContain('**State:** open');
    expect(prChunk!.content).toContain('**Branch:** feat/oauth2-login -> main');
    expect(prChunk!.content).toContain('**Stats:** +250 -30 across 8 files');
    expect(prChunk!.content).toContain('Implements the OAuth2 login flow');
    expect(prChunk!.url).toBe('https://github.com/acme/api/pull/42');
  });

  it('creates a review chunk per review including empty-body reviews', () => {
    const reviewChunks = payload.chunks.filter((c) => c.kind === 'review');
    expect(reviewChunks).toHaveLength(2);

    const first = reviewChunks[0];
    expect(first.id).toBe('github-review-1001');
    expect(first.content).toContain('**bob** -- CHANGES_REQUESTED');
    expect(first.content).toContain('Please add error handling for the token refresh.');
    expect(first.author).toBe('bob');
    expect(first.timestamp).toBe('2026-03-12T10:30:00Z');

    const second = reviewChunks[1];
    expect(second.id).toBe('github-review-1002');
    expect(second.content).toContain('**charlie** -- APPROVED');
    expect(second.content).toContain('(no comment)');
    expect(second.author).toBe('charlie');
  });

  it('extracts deduplicated people from PR author and reviewers', () => {
    expect(payload.people).toContain('alice');
    expect(payload.people).toContain('bob');
    expect(payload.people).toContain('charlie');
    expect(payload.people).toHaveLength(3);
  });

  it('deduplicates people when reviewer is also PR author', () => {
    const reviews: GitHubReview[] = [
      {
        id: 2001,
        user: { login: 'alice' },
        state: 'APPROVED',
        body: 'LGTM',
        submitted_at: '2026-03-13T12:00:00Z',
        html_url: 'https://github.com/acme/api/pull/42#pullrequestreview-2001',
      },
    ];
    const result = mapGitHubSearchToPayload(
      [{ detail: makePRDetail(), reviews }],
      ticketRef,
    );
    // alice appears as both PR author and reviewer, should only show once
    const aliceCount = result.people.filter((p) => p === 'alice').length;
    expect(aliceCount).toBe(1);
  });

  it('computes dateRange across PR and review timestamps', () => {
    // Earliest: PR created 2026-03-10
    expect(payload.dateRange.earliest).toBe('2026-03-10T09:00:00Z');
    // Latest: PR updated 2026-03-15
    expect(payload.dateRange.latest).toBe('2026-03-15T14:00:00Z');
  });

  it('collects PR URLs', () => {
    expect(payload.urls).toContain('https://github.com/acme/api/pull/42');
    expect(payload.urls).toHaveLength(1);
  });

  it('handles empty PR list with zero chunks', () => {
    const result = mapGitHubSearchToPayload([], ticketRef);
    expect(result.sourceType).toBe('github');
    expect(result.chunks).toHaveLength(0);
    expect(result.people).toHaveLength(0);
    expect(result.urls).toHaveLength(0);
    expect(result.dateRange.earliest).toBe('');
    expect(result.dateRange.latest).toBe('');
  });

  it('handles PR with no reviews', () => {
    const result = mapGitHubSearchToPayload(
      [{ detail: makePRDetail(), reviews: [] }],
      ticketRef,
    );
    // Should have 1 pr chunk and 0 review chunks
    expect(result.chunks).toHaveLength(1);
    expect(result.chunks[0].kind).toBe('pr');

    // People should still include PR author
    expect(result.people).toContain('alice');
    expect(result.people).toHaveLength(1);
  });

  it('shows merged state when PR is merged', () => {
    const result = mapGitHubSearchToPayload(
      [{ detail: makePRDetail({ merged: true, state: 'closed' }), reviews: [] }],
      ticketRef,
    );
    const prChunk = result.chunks.find((c) => c.kind === 'pr');
    expect(prChunk!.content).toContain('**State:** merged');
  });
});
