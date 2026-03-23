import { describe, it, expect, vi } from 'vitest';
import { extractFromSource, extractAll } from './extraction';
import type { PreparedExtraction } from '@/types/sources';
import type { LlmClient, ExtractedFacts, LlmRequest } from './types';
import { extractedFactsSchema } from './types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makePrepared(sourceType: 'jira' | 'github', text: string, contentHash = 'abc123'): PreparedExtraction {
  return {
    sourceType,
    ticketRef: { externalId: 'TEST-1', sourceType: 'jira' },
    text,
    contentHash,
    chunkCount: 1,
    truncated: false,
    people: ['Alice'],
    dateRange: { earliest: '2026-03-10', latest: '2026-03-15' },
  };
}

const fakeFacts: ExtractedFacts = {
  summary: 'Test summary',
  decisionPoints: [],
  stances: [],
  openQuestions: [],
  blockers: [],
  risks: [],
  people: [],
  timeline: [],
  currentStatus: 'In Progress',
};

function makeMockLlm(response: ExtractedFacts = fakeFacts): LlmClient {
  return {
    complete: vi.fn().mockResolvedValue({
      data: response,
      tokenUsage: { input: 100, output: 50 },
    }),
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('extractFromSource', () => {
  it('calls the LLM with the source text and returns extracted facts', async () => {
    const llm = makeMockLlm();
    const prepared = makePrepared('jira', 'Some jira content');

    const result = await extractFromSource(prepared, llm, 'TEST-1: Fix the bug');

    expect(result.sourceType).toBe('jira');
    expect(result.facts).toEqual(fakeFacts);
    expect(result.tokenUsage).toEqual({ input: 100, output: 50 });
    expect(llm.complete).toHaveBeenCalledOnce();
  });

  it('includes source type hint in the prompt', async () => {
    const llm = makeMockLlm();
    const prepared = makePrepared('github', 'PR content');

    await extractFromSource(prepared, llm, 'TEST-1: Fix the bug');

    const call = (llm.complete as ReturnType<typeof vi.fn>).mock.calls[0][0] as LlmRequest<ExtractedFacts>;
    expect(call.messages[0].content).toContain('GitHub');
  });

  it('includes ticket title in the prompt', async () => {
    const llm = makeMockLlm();
    const prepared = makePrepared('jira', 'content');

    await extractFromSource(prepared, llm, 'TEST-1: Fix the bug');

    const call = (llm.complete as ReturnType<typeof vi.fn>).mock.calls[0][0] as LlmRequest<ExtractedFacts>;
    expect(call.messages[0].content).toContain('TEST-1: Fix the bug');
  });
});

describe('extractAll', () => {
  it('extracts all sources in parallel', async () => {
    const llm = makeMockLlm();
    const sources = [
      makePrepared('jira', 'Jira content'),
      makePrepared('github', 'GitHub content'),
    ];

    const result = await extractAll(sources, llm, 'TEST-1: Fix the bug');

    expect(result.extractions).toHaveLength(2);
    expect(result.extractions[0].sourceType).toBe('jira');
    expect(result.extractions[1].sourceType).toBe('github');
    expect(result.changed).toEqual(['jira', 'github']);
    expect(result.cached).toEqual([]);
    expect(llm.complete).toHaveBeenCalledTimes(2);
  });

  it('continues when one source fails and others succeed', async () => {
    const llm: LlmClient = {
      complete: vi.fn()
        .mockRejectedValueOnce(new Error('LLM failed for jira'))
        .mockResolvedValueOnce({
          data: fakeFacts,
          tokenUsage: { input: 100, output: 50 },
        }),
    };
    const sources = [
      makePrepared('jira', 'Jira content'),
      makePrepared('github', 'GitHub content'),
    ];

    const result = await extractAll(sources, llm, 'TEST-1: Fix');
    expect(result.extractions).toHaveLength(1);
    expect(result.extractions[0].sourceType).toBe('github');
  });

  it('throws when all sources fail', async () => {
    const llm: LlmClient = {
      complete: vi.fn().mockRejectedValue(new Error('LLM down')),
    };
    const sources = [
      makePrepared('jira', 'Jira content'),
      makePrepared('github', 'GitHub content'),
    ];

    await expect(extractAll(sources, llm, 'TEST-1')).rejects.toThrow('All source extractions failed');
  });

  it('calls onProgress for each source', async () => {
    const llm = makeMockLlm();
    const onProgress = vi.fn();
    const sources = [makePrepared('jira', 'content')];

    await extractAll(sources, llm, 'TEST-1', { onProgress });
    expect(onProgress).toHaveBeenCalledWith('extracting:jira');
  });

  it('serves from cache when content hash matches', async () => {
    const llm = makeMockLlm();
    const sources = [
      makePrepared('jira', 'Jira content', 'hash-jira'),
      makePrepared('github', 'GitHub content', 'hash-github'),
    ];

    const cachedExtractions = new Map([
      ['jira' as const, {
        contentHash: 'hash-jira',
        facts: fakeFacts,
        tokenUsage: { input: 200, output: 100 },
      }],
    ]);

    const result = await extractAll(sources, llm, 'TEST-1', { cachedExtractions });

    expect(result.cached).toEqual(['jira']);
    expect(result.changed).toEqual(['github']);
    expect(result.extractions).toHaveLength(2);
    // Jira should use cached token usage, not the mock's
    const jiraExtraction = result.extractions.find((e) => e.sourceType === 'jira');
    expect(jiraExtraction?.tokenUsage).toEqual({ input: 200, output: 100 });
    // LLM should only be called for github
    expect(llm.complete).toHaveBeenCalledTimes(1);
  });

  it('re-extracts when content hash does not match cache', async () => {
    const llm = makeMockLlm();
    const sources = [
      makePrepared('jira', 'Jira content', 'new-hash'),
    ];

    const cachedExtractions = new Map([
      ['jira' as const, {
        contentHash: 'old-hash',
        facts: fakeFacts,
        tokenUsage: { input: 200, output: 100 },
      }],
    ]);

    const result = await extractAll(sources, llm, 'TEST-1', { cachedExtractions });

    expect(result.cached).toEqual([]);
    expect(result.changed).toEqual(['jira']);
    expect(llm.complete).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// Unified extraction schema validation
// ---------------------------------------------------------------------------

describe('unified extraction schema', () => {
  it('validates extraction with decision points and stances', () => {
    const result = extractedFactsSchema.safeParse({
      summary: 'Test',
      decisionPoints: [{
        topic: 'auth approach',
        position: 'Use OAuth2',
        confidence: 'explicit_decision',
        attribution: { sourceType: 'jira', url: 'https://jira.com/1' },
      }],
      stances: [{
        person: 'Alice',
        topic: 'auth approach',
        position: 'Pro-OAuth2',
        evidence: 'OAuth2 is the way to go',
        attribution: { sourceType: 'slack', url: 'https://slack.com/1' },
      }],
      openQuestions: [],
      blockers: [],
      risks: [],
      people: [],
      timeline: [],
      currentStatus: 'In Progress',
    });
    expect(result.success).toBe(true);
  });

  it('validates extraction with empty decision arrays', () => {
    const result = extractedFactsSchema.safeParse({
      summary: 'Test',
      decisionPoints: [],
      stances: [],
      openQuestions: [],
      blockers: [],
      risks: [],
      people: [],
      timeline: [],
      currentStatus: 'Done',
    });
    expect(result.success).toBe(true);
  });
});
