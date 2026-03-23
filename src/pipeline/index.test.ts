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

const fakeDecisionExtraction = {
  decisions: [],
  stances: [],
};

// The mock LLM returns different responses based on which pass is calling it.
// Pass 1 runs dual extraction: `sourceCount` fact calls + `sourceCount` decision calls
// (in parallel via Promise.all), then Pass 2 reconciliation, then Pass 3 generation.
// We distinguish fact vs decision calls by inspecting the system prompt content,
// since call ordering within Promise.all is nondeterministic.
function makeMockLlm(_sourceCount = 2): LlmClient {
  let reconDone = false;
  return {
    complete: vi.fn().mockImplementation((request: { system: string }) => {
      const sys = request.system;
      if (sys.includes('decision and stance extractor')) {
        return Promise.resolve({ data: fakeDecisionExtraction, tokenUsage: { input: 80, output: 40 } });
      } else if (sys.includes('fact extractor')) {
        return Promise.resolve({ data: fakeFacts, tokenUsage: { input: 100, output: 50 } });
      } else if (!reconDone) {
        reconDone = true;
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
    // Pass 1: 2 fact extractions (150 each) + 2 decision extractions (120 each) = 540
    expect(result.tokenUsage.pass1).toBe(540);
    expect(result.tokenUsage.pass2).toBe(700);
    expect(result.tokenUsage.pass3).toBe(1200);
    expect(result.tokenUsage.total).toBe(result.tokenUsage.pass1 + result.tokenUsage.pass2 + result.tokenUsage.pass3);
    expect(result.generationTimeMs).toBeGreaterThanOrEqual(0);
  });

  it('makes both fact and decision extraction calls per source', async () => {
    const fakePayload: SourcePayload = {
      sourceType: 'jira',
      ticketRef: { externalId: 'TEST-1', sourceType: 'jira' },
      fetchedAt: '2026-03-15T00:00:00Z',
      chunks: [{
        id: 'jira-issue-TEST-1',
        kind: 'issue',
        content: '# TEST-1: Auth Migration\n\nMigrate to OAuth2',
        timestamp: '2026-03-10',
        url: 'https://jira.com/TEST-1',
        raw: {},
      }],
      people: ['Alice'],
      urls: ['https://jira.com/TEST-1'],
      dateRange: { earliest: '2026-03-10', latest: '2026-03-15' },
    };

    const completeFn = vi.fn()
      // Call 1: fact extraction (jira)
      .mockResolvedValueOnce({
        data: {
          summary: 'Auth migration ticket',
          decisions: [],
          openQuestions: [],
          blockers: [],
          risks: [],
          people: [],
          timeline: [],
          currentStatus: 'In Progress',
        },
        tokenUsage: { input: 100, output: 50 },
      })
      // Call 2: decision extraction (jira)
      .mockResolvedValueOnce({
        data: { decisions: [], stances: [] },
        tokenUsage: { input: 80, output: 40 },
      })
      // Call 3: reconciliation
      .mockResolvedValueOnce({
        data: {
          unifiedTimeline: [],
          contradictions: [],
          people: [],
          staleness: [],
          gaps: [],
          decisions: [],
          currentState: 'In progress',
        },
        tokenUsage: { input: 200, output: 100 },
      })
      // Call 4: generation
      .mockResolvedValueOnce({
        data: {
          ticketTitle: 'Auth Migration',
          summary: 'Migrating auth.',
          currentApproach: 'OAuth2',
          meta: [],
          keyPeople: [],
          timeline: [],
          openQuestions: [],
          contradictions: [],
          blockers: [],
          recommendedReading: [],
          decisions: [],
          agentFormat: '',
        },
        tokenUsage: { input: 300, output: 150 },
      });

    const llm: LlmClient = { complete: completeFn };
    const result = await compileBrief([fakePayload], llm, 'TEST-1: Auth Migration');

    // 4 LLM calls: 1 fact + 1 decision + 1 reconciliation + 1 generation
    expect(completeFn).toHaveBeenCalledTimes(4);
    expect(result.brief.ticketTitle).toBe('Auth Migration');
    expect(result.tokenUsage.total).toBeGreaterThan(0);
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
