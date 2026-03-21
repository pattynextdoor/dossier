import { describe, it, expect, vi } from 'vitest';
import { generateBrief } from './generation';
import type { LlmClient, ReconciliationResult, SourceExtraction, GeneratedBrief, LlmRequest } from './types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const fakeReconciliation: ReconciliationResult = {
  unifiedTimeline: [
    {
      date: '2026-03-15',
      description: 'Hybrid approach decided',
      significance: 'high',
      attribution: { sourceType: 'slack', url: 'https://slack/thread/1' },
    },
  ],
  contradictions: [
    {
      severity: 'high',
      description: 'Migration approach',
      factA: {
        claim: 'Full migration',
        attribution: { sourceType: 'jira', url: 'https://jira/1' },
      },
      factB: {
        claim: 'Hybrid approach',
        attribution: { sourceType: 'slack', url: 'https://slack/1' },
      },
      resolution: 'Hybrid is current per Slack thread from Mar 15',
    },
  ],
  people: [
    {
      canonicalName: 'Sarah Chen',
      aliases: ['@sarah'],
      role: 'PM',
      stance: 'wants exponential backoff',
      activityLevel: 'high',
      sources: ['jira', 'slack'],
    },
  ],
  staleness: [],
  gaps: [
    {
      description: 'Post-max-retry behavior undefined',
      expectedIn: 'Jira acceptance criteria',
    },
  ],
  currentState: 'In Progress — hybrid migration approach',
};

const fakeExtractions: SourceExtraction[] = [
  {
    sourceType: 'jira',
    facts: {
      summary: 'Jira ticket for webhook retry logic',
      decisions: [],
      openQuestions: [],
      blockers: [],
      risks: [],
      people: [],
      timeline: [],
      currentStatus: 'In Progress',
    },
    tokenUsage: { input: 100, output: 50 },
  },
];

const fakeBrief: GeneratedBrief = {
  markdown: '# Brief\n\nHybrid approach decided.',
  agentFormat: '<context ticket="TEST-1">Hybrid approach</context>',
};

function makeMockLlm(): LlmClient {
  return {
    complete: vi.fn().mockResolvedValue({
      data: fakeBrief,
      tokenUsage: { input: 800, output: 400 },
    }),
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('generateBrief', () => {
  it('sends reconciliation data to LLM and returns brief in both formats', async () => {
    const llm = makeMockLlm();

    const result = await generateBrief(fakeReconciliation, fakeExtractions, llm, 'TEST-1: Fix webhook retry');

    expect(result.data.markdown).toContain('Brief');
    expect(result.data.agentFormat).toContain('context');
    expect(result.tokenUsage).toEqual({ input: 800, output: 400 });
  });

  it('includes contradictions in the prompt', async () => {
    const llm = makeMockLlm();

    await generateBrief(fakeReconciliation, fakeExtractions, llm, 'TEST-1');

    const call = (llm.complete as ReturnType<typeof vi.fn>).mock.calls[0][0] as LlmRequest<GeneratedBrief>;
    const content = call.messages[0].content;
    expect(content).toContain('Migration approach');
    expect(content).toContain('Full migration');
    expect(content).toContain('Hybrid approach');
  });

  it('includes people in the prompt', async () => {
    const llm = makeMockLlm();

    await generateBrief(fakeReconciliation, fakeExtractions, llm, 'TEST-1');

    const call = (llm.complete as ReturnType<typeof vi.fn>).mock.calls[0][0] as LlmRequest<GeneratedBrief>;
    expect(call.messages[0].content).toContain('Sarah Chen');
  });

  it('includes gaps in the prompt', async () => {
    const llm = makeMockLlm();

    await generateBrief(fakeReconciliation, fakeExtractions, llm, 'TEST-1');

    const call = (llm.complete as ReturnType<typeof vi.fn>).mock.calls[0][0] as LlmRequest<GeneratedBrief>;
    expect(call.messages[0].content).toContain('Post-max-retry behavior undefined');
  });

  it('calls onProgress', async () => {
    const llm = makeMockLlm();
    const onProgress = vi.fn();

    await generateBrief(fakeReconciliation, fakeExtractions, llm, 'TEST-1', { onProgress });

    expect(onProgress).toHaveBeenCalledWith('generating');
  });
});
