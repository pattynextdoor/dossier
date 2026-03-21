import { describe, it, expect, vi } from 'vitest';
import { compileBrief } from './index';
import type { SourcePayload } from '@/types/sources';
import type { LlmClient, ExtractedFacts, ReconciliationResult, StructuredBrief } from './types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makePayload(sourceType: 'jira' | 'github'): SourcePayload {
  return {
    sourceType,
    ticketRef: { externalId: 'TEST-1', sourceType: 'jira' },
    fetchedAt: '2026-03-15T12:00:00Z',
    chunks: [
      {
        id: `${sourceType}-1`,
        kind: 'issue',
        content: `Content from ${sourceType}`,
        timestamp: '2026-03-15T10:00:00Z',
        url: `https://${sourceType}/1`,
      },
    ],
    people: ['Alice'],
    urls: [`https://${sourceType}/1`],
    dateRange: { earliest: '2026-03-15', latest: '2026-03-15' },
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

const fakeReconciliation: ReconciliationResult = {
  unifiedTimeline: [],
  contradictions: [],
  people: [],
  staleness: [],
  gaps: [],
  currentState: 'In Progress',
};

const fakeBrief: StructuredBrief = {
  ticketTitle: 'Fix the Bug',
  summary: 'Summary here.',
  currentApproach: '',
  meta: [{ label: 'Status', value: 'In Progress' }],
  keyPeople: [],
  timeline: [],
  openQuestions: [],
  contradictions: [],
  blockers: [],
  recommendedReading: [],
  agentFormat: '<context>Summary</context>',
};

// The mock LLM returns different responses based on which pass is calling it.
// Pass 1 gets ExtractedFacts, Pass 2 gets ReconciliationResult, Pass 3 gets StructuredBrief.
// `sourceCount` controls how many Pass 1 calls to expect before switching to Pass 2.
function makeMockLlm(sourceCount = 2): LlmClient {
  let callCount = 0;
  return {
    complete: vi.fn().mockImplementation(() => {
      callCount++;
      if (callCount <= sourceCount) {
        return Promise.resolve({ data: fakeFacts, tokenUsage: { input: 100, output: 50 } });
      } else if (callCount === sourceCount + 1) {
        return Promise.resolve({ data: fakeReconciliation, tokenUsage: { input: 500, output: 200 } });
      } else {
        return Promise.resolve({ data: fakeBrief, tokenUsage: { input: 800, output: 400 } });
      }
    }),
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('compileBrief', () => {
  it('runs the full pipeline and returns a PipelineResult', async () => {
    const llm = makeMockLlm();
    const payloads = [makePayload('jira'), makePayload('github')];

    const result = await compileBrief(payloads, llm, 'TEST-1: Fix the bug');

    expect(result.brief.summary).toContain('Summary');
    expect(result.brief.agentFormat).toContain('context');
    expect(result.extractions).toHaveLength(2);
    expect(result.reconciliation).toEqual(fakeReconciliation);
    expect(result.tokenUsage.pass1).toBe(300); // 2 sources * 150
    expect(result.tokenUsage.pass2).toBe(700);
    expect(result.tokenUsage.pass3).toBe(1200);
    expect(result.tokenUsage.total).toBe(result.tokenUsage.pass1 + result.tokenUsage.pass2 + result.tokenUsage.pass3);
    expect(result.generationTimeMs).toBeGreaterThanOrEqual(0);
  });

  it('calls onProgress at each stage', async () => {
    const llm = makeMockLlm(1);
    const onProgress = vi.fn();
    const payloads = [makePayload('jira')];

    await compileBrief(payloads, llm, 'TEST-1', { onProgress });

    expect(onProgress).toHaveBeenCalledWith('preprocessing');
    expect(onProgress).toHaveBeenCalledWith('extracting:jira');
    expect(onProgress).toHaveBeenCalledWith('reconciling');
    expect(onProgress).toHaveBeenCalledWith('generating');
  });

  it('passes tokenBudget to preprocessor', async () => {
    const llm = makeMockLlm(1);
    const payloads = [makePayload('jira')];

    // Should not throw even with a tiny budget
    const result = await compileBrief(payloads, llm, 'TEST-1', { tokenBudget: 100 });
    expect(result.brief).toBeDefined();
  });

  it('throws when given empty payloads', async () => {
    const llm = makeMockLlm(0);
    await expect(compileBrief([], llm, 'TEST-1')).rejects.toThrow();
  });
});
