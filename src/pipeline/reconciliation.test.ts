import { describe, it, expect, vi } from 'vitest';
import { reconcile } from './reconciliation';
import type { LlmClient, SourceExtraction, ReconciliationResult, LlmRequest } from './types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeExtraction(sourceType: 'jira' | 'github'): SourceExtraction {
  return {
    sourceType,
    facts: {
      summary: `Summary from ${sourceType}`,
      decisionPoints: [
        {
          topic: 'auth approach',
          position: `Decision from ${sourceType}`,
          confidence: 'explicit_decision' as const,
          timestamp: '2026-03-15',
          author: 'Alice',
          attribution: { sourceType, url: `https://${sourceType}/1`, timestamp: '2026-03-15' },
        },
      ],
      stances: [
        {
          person: 'Alice',
          topic: 'auth approach',
          position: 'Pro-OAuth2',
          evidence: 'OAuth2 is the way to go',
          attribution: { sourceType, url: `https://${sourceType}/1` },
        },
      ],
      openQuestions: [],
      blockers: [],
      risks: [],
      people: [
        {
          name: 'Alice',
          role: 'engineer',
          attribution: { sourceType, url: `https://${sourceType}/1` },
        },
      ],
      timeline: [
        {
          date: '2026-03-15',
          description: `Event from ${sourceType}`,
          significance: 'medium' as const,
          attribution: { sourceType, url: `https://${sourceType}/1` },
        },
      ],
      currentStatus: 'In Progress',
    },
    tokenUsage: { input: 100, output: 50 },
  };
}

const fakeReconciliation: ReconciliationResult = {
  unifiedTimeline: [],
  contradictions: [],
  people: [
    {
      canonicalName: 'Alice',
      aliases: [],
      role: 'engineer',
      activityLevel: 'high',
      sources: ['jira', 'github'],
    },
  ],
  staleness: [],
  gaps: [],
  currentState: 'In Progress — hybrid approach decided',
};

function makeMockLlm(): LlmClient {
  return {
    complete: vi.fn().mockResolvedValue({
      data: fakeReconciliation,
      tokenUsage: { input: 500, output: 200 },
    }),
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('reconcile', () => {
  it('sends all extractions to the LLM and returns reconciliation result', async () => {
    const llm = makeMockLlm();
    const extractions = [makeExtraction('jira'), makeExtraction('github')];

    const result = await reconcile(extractions, llm);

    expect(result.data).toEqual(fakeReconciliation);
    expect(result.tokenUsage).toEqual({ input: 500, output: 200 });
    expect(llm.complete).toHaveBeenCalledOnce();
  });

  it('includes all source extractions in the prompt', async () => {
    const llm = makeMockLlm();
    const extractions = [makeExtraction('jira'), makeExtraction('github')];

    await reconcile(extractions, llm);

    const call = (llm.complete as ReturnType<typeof vi.fn>).mock.calls[0][0] as LlmRequest<ReconciliationResult>;
    const content = call.messages[0].content;
    expect(content).toContain('jira');
    expect(content).toContain('github');
    expect(content).toContain('Decision from jira');
    expect(content).toContain('Decision from github');
  });

  it('calls onProgress', async () => {
    const llm = makeMockLlm();
    const onProgress = vi.fn();

    await reconcile([makeExtraction('jira')], llm, { onProgress });

    expect(onProgress).toHaveBeenCalledWith('reconciling');
  });

  it('includes decision points and stances in the prompt', async () => {
    const llm = makeMockLlm();
    const extractions = [makeExtraction('jira')];

    await reconcile(extractions, llm);

    const call = (llm.complete as ReturnType<typeof vi.fn>).mock.calls[0][0] as LlmRequest<ReconciliationResult>;
    expect(call.messages[0].content).toContain('auth approach');
    expect(call.messages[0].content).toContain('Alice');
    expect(call.messages[0].content).toContain('Pro-OAuth2');
  });
});
