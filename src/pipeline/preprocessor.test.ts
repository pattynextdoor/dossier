import { describe, it, expect } from 'vitest';
import { prepareForExtraction } from './preprocessor';
import type { SourcePayload, SourceChunk } from '@/types/sources';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeChunk(overrides: Partial<SourceChunk> & { id: string; url: string }): SourceChunk {
  return {
    kind: 'comment',
    content: overrides.content ?? `Content for ${overrides.id}`,
    timestamp: overrides.timestamp ?? '2026-03-15T10:00:00Z',
    ...overrides,
  };
}

function makePayload(
  sourceType: 'jira' | 'github',
  chunks: SourceChunk[],
): SourcePayload {
  const timestamps = chunks
    .map((c) => c.timestamp)
    .filter(Boolean)
    .sort() as string[];
  return {
    sourceType,
    ticketRef: { externalId: 'TEST-1', sourceType: 'jira' },
    fetchedAt: '2026-03-15T12:00:00Z',
    chunks,
    people: ['Alice', 'Bob'],
    urls: chunks.map((c) => c.url),
    dateRange: {
      earliest: timestamps[0] ?? '2026-03-15T00:00:00Z',
      latest: timestamps[timestamps.length - 1] ?? '2026-03-15T23:59:59Z',
    },
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('prepareForExtraction', () => {
  it('returns one PreparedExtraction per source payload', async () => {
    const payloads = [
      makePayload('jira', [
        makeChunk({ id: '1', url: 'https://jira/1', content: 'Jira content' }),
      ]),
      makePayload('github', [
        makeChunk({ id: '2', url: 'https://github/2', content: 'GitHub content' }),
      ]),
    ];

    const result = await prepareForExtraction(payloads);
    expect(result).toHaveLength(2);
    expect(result[0].sourceType).toBe('jira');
    expect(result[1].sourceType).toBe('github');
  });

  it('computes a contentHash for each prepared extraction', async () => {
    const payloads = [
      makePayload('jira', [
        makeChunk({ id: '1', url: 'https://jira/1', content: 'Jira content' }),
      ]),
    ];

    const result = await prepareForExtraction(payloads);
    expect(result[0].contentHash).toBeDefined();
    expect(result[0].contentHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('produces stable hashes for identical content', async () => {
    const payloads = [
      makePayload('jira', [
        makeChunk({ id: '1', url: 'https://jira/1', content: 'Jira content' }),
      ]),
    ];

    const result1 = await prepareForExtraction(payloads);
    const result2 = await prepareForExtraction(payloads);
    expect(result1[0].contentHash).toBe(result2[0].contentHash);
  });

  it('sorts chunks chronologically within each source', async () => {
    const payloads = [
      makePayload('jira', [
        makeChunk({ id: '1', url: 'https://jira/1', timestamp: '2026-03-15T15:00:00Z', content: 'later' }),
        makeChunk({ id: '2', url: 'https://jira/2', timestamp: '2026-03-15T09:00:00Z', content: 'earlier' }),
      ]),
    ];

    const result = await prepareForExtraction(payloads);
    expect(result[0].text).toMatch(/earlier[\s\S]*later/);
  });

  it('deduplicates chunks with the same URL (keeps longer content)', async () => {
    const payloads = [
      makePayload('jira', [
        makeChunk({ id: '1', url: 'https://jira/1', content: 'short' }),
        makeChunk({ id: '2', url: 'https://jira/1', content: 'this is the longer version of the content' }),
      ]),
    ];

    const result = await prepareForExtraction(payloads);
    expect(result[0].text).toContain('longer version');
    expect(result[0].chunkCount).toBe(1);
  });

  it('truncates oldest chunks first when over budget', async () => {
    // Create chunks that exceed a small budget
    const longContent = 'x'.repeat(1000);
    const payloads = [
      makePayload('jira', [
        makeChunk({ id: '1', url: 'https://jira/1', timestamp: '2026-03-10T00:00:00Z', content: longContent, kind: 'comment' }),
        makeChunk({ id: '2', url: 'https://jira/2', timestamp: '2026-03-12T00:00:00Z', content: longContent, kind: 'comment' }),
        makeChunk({ id: '3', url: 'https://jira/3', timestamp: '2026-03-14T00:00:00Z', content: longContent, kind: 'comment' }),
      ]),
    ];

    // Budget of 600 tokens (~2400 chars) — only fits ~2 chunks
    const result = await prepareForExtraction(payloads, { tokenBudget: 600 });
    expect(result[0].truncated).toBe(true);
    // Should keep the most recent chunks
    expect(result[0].text).not.toContain('jira/1');
    expect(result[0].text).toContain('jira/3');
  });

  it('always preserves the issue chunk (kind=issue) even when truncating', async () => {
    const longContent = 'x'.repeat(1000);
    const payloads = [
      makePayload('jira', [
        makeChunk({
          id: '1', url: 'https://jira/issue', kind: 'issue',
          timestamp: '2026-01-01T00:00:00Z', content: 'The ticket description',
        }),
        makeChunk({ id: '2', url: 'https://jira/2', timestamp: '2026-03-14T00:00:00Z', content: longContent }),
        makeChunk({ id: '3', url: 'https://jira/3', timestamp: '2026-03-15T00:00:00Z', content: longContent }),
      ]),
    ];

    const result = await prepareForExtraction(payloads, { tokenBudget: 600 });
    expect(result[0].text).toContain('The ticket description');
  });

  it('carries forward people and dateRange metadata', async () => {
    const payloads = [
      makePayload('jira', [
        makeChunk({ id: '1', url: 'https://jira/1', content: 'test' }),
      ]),
    ];

    const result = await prepareForExtraction(payloads);
    expect(result[0].people).toEqual(['Alice', 'Bob']);
    expect(result[0].dateRange.earliest).toBeDefined();
  });

  it('adds chunk delimiters with author and timestamp', async () => {
    const payloads = [
      makePayload('jira', [
        makeChunk({
          id: '1', url: 'https://jira/1',
          author: 'Alice', timestamp: '2026-03-15T10:00:00Z',
          content: 'First comment',
        }),
      ]),
    ];

    const result = await prepareForExtraction(payloads);
    expect(result[0].text).toContain('Alice');
    expect(result[0].text).toContain('2026-03-15');
    expect(result[0].text).toContain('First comment');
  });

  it('handles empty payloads array', async () => {
    const result = await prepareForExtraction([]);
    expect(result).toEqual([]);
  });

  it('handles a payload with no chunks', async () => {
    const payloads = [makePayload('jira', [])];
    const result = await prepareForExtraction(payloads);
    expect(result).toHaveLength(1);
    expect(result[0].text).toBe('');
    expect(result[0].chunkCount).toBe(0);
  });
});
