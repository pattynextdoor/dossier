import { describe, it, expect, beforeEach } from 'vitest';
import { mapSlackSearchToPayload, SlackThread } from './slack';
import type { TicketRef } from '@/types/sources';

// ---------------------------------------------------------------------------
// Realistic Slack thread fixtures
// ---------------------------------------------------------------------------

function makeThread(overrides?: Partial<SlackThread>): SlackThread {
  return {
    channelId: 'C0001',
    channelName: 'eng-backend',
    threadTs: '1710300000.000100',
    permalink: 'https://acme.slack.com/archives/C0001/p1710300000000100',
    messages: [
      { user: 'Alice', text: 'Found an issue with the auth flow in PROJ-123', ts: '1710300000.000100' },
      { user: 'Bob', text: 'I can reproduce this -- looks like the token refresh is failing', ts: '1710300060.000200' },
      { user: 'Alice', text: 'Filed a fix in PR #42', ts: '1710300120.000300' },
    ],
    ...overrides,
  };
}

function makeSingleMessageThread(): SlackThread {
  return {
    channelId: 'C0002',
    channelName: 'general',
    threadTs: '1710400000.000100',
    permalink: 'https://acme.slack.com/archives/C0002/p1710400000000100',
    messages: [
      { user: 'Charlie', text: 'Quick note about PROJ-123: deploy is done', ts: '1710400000.000100' },
    ],
  };
}

const ticketRef: TicketRef = {
  externalId: 'PROJ-123',
  sourceType: 'jira',
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('mapSlackSearchToPayload', () => {
  let payload: ReturnType<typeof mapSlackSearchToPayload>;

  beforeEach(() => {
    payload = mapSlackSearchToPayload(
      [makeThread(), makeSingleMessageThread()],
      ticketRef,
    );
  });

  it('returns sourceType slack', () => {
    expect(payload.sourceType).toBe('slack');
    expect(payload.ticketRef).toBe(ticketRef);
    expect(payload.fetchedAt).toBeTruthy();
    expect(new Date(payload.fetchedAt).toISOString()).toBe(payload.fetchedAt);
  });

  it('creates one chunk per thread', () => {
    expect(payload.chunks).toHaveLength(2);
  });

  it('sets kind to thread when >1 message', () => {
    const threadChunk = payload.chunks.find((c) => c.id === 'slack-C0001-1710300000.000100');
    expect(threadChunk).toBeDefined();
    expect(threadChunk!.kind).toBe('thread');
  });

  it('sets kind to message when exactly 1 message', () => {
    const msgChunk = payload.chunks.find((c) => c.id === 'slack-C0002-1710400000.000100');
    expect(msgChunk).toBeDefined();
    expect(msgChunk!.kind).toBe('message');
  });

  it('includes channel name in chunk content', () => {
    const chunk = payload.chunks[0];
    expect(chunk.content).toContain('**#eng-backend**');
  });

  it('includes author attribution in chunk content', () => {
    const chunk = payload.chunks[0];
    expect(chunk.content).toContain('**Alice:**');
    expect(chunk.content).toContain('**Bob:**');
  });

  it('includes message text in content', () => {
    const chunk = payload.chunks[0];
    expect(chunk.content).toContain('Found an issue with the auth flow in PROJ-123');
    expect(chunk.content).toContain('I can reproduce this');
    expect(chunk.content).toContain('Filed a fix in PR #42');
  });

  it('extracts deduplicated people from all messages', () => {
    // Alice appears twice in the thread but should be deduplicated
    expect(payload.people).toContain('Alice');
    expect(payload.people).toContain('Bob');
    expect(payload.people).toContain('Charlie');
    const aliceCount = payload.people.filter((p) => p === 'Alice').length;
    expect(aliceCount).toBe(1);
    expect(payload.people).toHaveLength(3);
  });

  it('collects thread permalink URLs', () => {
    expect(payload.urls).toContain('https://acme.slack.com/archives/C0001/p1710300000000100');
    expect(payload.urls).toContain('https://acme.slack.com/archives/C0002/p1710400000000100');
    expect(payload.urls).toHaveLength(2);
  });

  it('computes dateRange from Slack ts timestamps', () => {
    // Earliest: 1710300000.000100 -> 2024-03-13T06:00:00.000Z
    // Latest: 1710400000.000100 -> 2024-03-14T09:46:40.000Z
    const earliest = new Date(payload.dateRange.earliest);
    const latest = new Date(payload.dateRange.latest);
    expect(earliest.getTime()).toBeLessThan(latest.getTime());
    // Verify they're valid ISO strings
    expect(payload.dateRange.earliest).toBe(earliest.toISOString());
    expect(payload.dateRange.latest).toBe(latest.toISOString());
  });

  it('generates correct chunk IDs', () => {
    expect(payload.chunks[0].id).toBe('slack-C0001-1710300000.000100');
    expect(payload.chunks[1].id).toBe('slack-C0002-1710400000.000100');
  });

  it('handles empty thread list', () => {
    const result = mapSlackSearchToPayload([], ticketRef);
    expect(result.sourceType).toBe('slack');
    expect(result.chunks).toHaveLength(0);
    expect(result.people).toHaveLength(0);
    expect(result.urls).toHaveLength(0);
    expect(result.dateRange.earliest).toBe('');
    expect(result.dateRange.latest).toBe('');
  });
});
