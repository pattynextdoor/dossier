import { describe, it, expect, vi } from 'vitest';
import { extractFromSource, extractAll } from './extraction';
import type { PreparedExtraction } from '@/types/sources';
import type { LlmClient, ExtractedFacts, LlmRequest } from './types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makePrepared(sourceType: 'jira' | 'github', text: string): PreparedExtraction {
  return {
    sourceType,
    ticketRef: { externalId: 'TEST-1', sourceType: 'jira' },
    text,
    chunkCount: 1,
    truncated: false,
    people: ['Alice'],
    dateRange: { earliest: '2026-03-10', latest: '2026-03-15' },
  };
}

const fakeFacts: ExtractedFacts = {
  summary: 'Test summary',
  decisions: [],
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

    const results = await extractAll(sources, llm, 'TEST-1: Fix the bug');

    expect(results).toHaveLength(2);
    expect(results[0].sourceType).toBe('jira');
    expect(results[1].sourceType).toBe('github');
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

    const results = await extractAll(sources, llm, 'TEST-1: Fix');
    expect(results).toHaveLength(1);
    expect(results[0].sourceType).toBe('github');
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
});
