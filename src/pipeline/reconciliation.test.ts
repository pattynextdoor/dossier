import { describe, it, expect, vi } from 'vitest';
import { reconcile } from './reconciliation';
import type { LlmClient, SourceExtraction, SourceDecisionExtraction, ReconciliationResult, LlmRequest } from './types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeExtraction(sourceType: 'jira' | 'github'): SourceExtraction {
  return {
    sourceType,
    facts: {
      summary: `Summary from ${sourceType}`,
      decisions: [
        {
          description: `Decision from ${sourceType}`,
          madeBy: 'Alice',
          timestamp: '2026-03-15',
          attribution: { sourceType, url: `https://${sourceType}/1`, timestamp: '2026-03-15' },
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

  // -------------------------------------------------------------------------
  // Decision extraction integration
  // -------------------------------------------------------------------------

  const fakeDecisionExtraction: SourceDecisionExtraction = {
    sourceType: 'slack',
    decisions: {
      decisions: [{
        topic: 'auth approach',
        position: 'Use OAuth2',
        confidence: 'explicit_decision',
        attribution: { sourceType: 'slack', url: 'https://slack.com/msg' },
      }],
      stances: [{
        person: 'Sarah',
        topic: 'auth approach',
        position: 'Pro-OAuth2',
        evidence: 'OAuth2 is the way to go',
        attribution: { sourceType: 'slack', url: 'https://slack.com/msg' },
      }],
    },
    tokenUsage: { input: 80, output: 40 },
  };

  it('includes decision extractions in prompt when provided', async () => {
    const llm = makeMockLlm();
    await reconcile([makeExtraction('jira')], llm, {
      decisionExtractions: [fakeDecisionExtraction],
    });

    const call = (llm.complete as ReturnType<typeof vi.fn>).mock.calls[0][0] as LlmRequest<ReconciliationResult>;
    expect(call.messages[0].content).toContain('DECISION EXTRACTIONS');
    expect(call.messages[0].content).toContain('auth approach');
    expect(call.messages[0].content).toContain('Sarah');
  });

  it('works without decision extractions (backward compatible)', async () => {
    const llm = makeMockLlm();
    await reconcile([makeExtraction('jira')], llm);

    const call = (llm.complete as ReturnType<typeof vi.fn>).mock.calls[0][0] as LlmRequest<ReconciliationResult>;
    expect(call.messages[0].content).not.toContain('DECISION EXTRACTIONS');
  });
});
