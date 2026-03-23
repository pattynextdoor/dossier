import { describe, it, expect, vi } from 'vitest';
import { compileBrief } from './index';
import { getDemoPayloads } from '@/lib/demo-scenario';
import type { LlmClient, LlmRequest } from './types';
import type {
  ExtractedFacts,
  ReconciliationResult,
  StructuredBrief,
} from './types';

/**
 * Creates a mock LLM client that returns schema-valid fixture data
 * for each pipeline pass. The mock inspects the schema description
 * to determine which pass is being called and returns the appropriate
 * fixture.
 */
function createMockLlm(): LlmClient {
  const extractionFixture: ExtractedFacts = {
    summary: 'Migrating notifications from polling to WebSocket.',
    decisions: [
      {
        description: 'Use WebSocket for real-time notifications',
        madeBy: 'Sarah Chen',
        attribution: { sourceType: 'jira', url: 'https://example.com/1' },
      },
    ],
    openQuestions: [
      {
        question: 'Should we keep polling as fallback?',
        raisedBy: 'Marcus Rivera',
        attribution: { sourceType: 'github', url: 'https://example.com/2' },
      },
    ],
    blockers: [],
    risks: [
      {
        description: 'WebSocket connection stability on mobile',
        attribution: { sourceType: 'jira', url: 'https://example.com/3' },
      },
    ],
    people: [
      {
        name: 'Sarah Chen',
        role: 'PM',
        stance: 'Supportive',
        attribution: { sourceType: 'jira', url: 'https://example.com/1' },
      },
      {
        name: 'Marcus Rivera',
        role: 'Backend Engineer',
        attribution: { sourceType: 'github', url: 'https://example.com/2' },
      },
    ],
    timeline: [
      {
        date: '2026-03-15',
        description: 'Ticket created',
        significance: 'high',
        attribution: { sourceType: 'jira', url: 'https://example.com/1' },
      },
    ],
    currentStatus: 'In progress - WebSocket implementation underway.',
  };

  const reconciliationFixture: ReconciliationResult = {
    unifiedTimeline: [
      {
        date: '2026-03-15',
        description: 'Ticket created',
        significance: 'high',
        attribution: { sourceType: 'jira', url: 'https://example.com/1' },
      },
    ],
    contradictions: [
      {
        severity: 'high',
        description: 'Cutover strategy disagreement',
        factA: {
          claim: 'Hard cutover on launch day',
          attribution: { sourceType: 'jira', url: 'https://example.com/1' },
        },
        factB: {
          claim: 'Run polling in parallel for 30 days',
          attribution: { sourceType: 'github', url: 'https://example.com/2' },
        },
        resolution: 'Needs PM decision',
      },
    ],
    people: [
      {
        canonicalName: 'Sarah Chen',
        aliases: [],
        role: 'PM',
        stance: 'Supportive',
        activityLevel: 'high',
        sources: ['jira'],
      },
      {
        canonicalName: 'Marcus Rivera',
        aliases: [],
        role: 'Backend Engineer',
        activityLevel: 'high',
        sources: ['github'],
      },
    ],
    staleness: [],
    gaps: [],
    currentState: 'Active development with unresolved cutover strategy.',
  };

  const briefFixture: StructuredBrief = {
    ticketTitle: 'Migrate user notifications from polling to WebSocket',
    summary: 'The team is migrating the notification system from polling to WebSocket.',
    currentApproach: 'WebSocket implementation with potential polling fallback.',
    meta: [
      { label: 'Status', value: 'In Progress' },
      { label: 'Priority', value: 'High' },
    ],
    keyPeople: [
      {
        name: 'Sarah Chen',
        initials: 'SC',
        role: 'PM',
        context: 'Project lead, pushing for hard cutover',
        activityLevel: 'high',
      },
      {
        name: 'Marcus Rivera',
        initials: 'MR',
        role: 'Backend Engineer',
        context: 'Implementing WebSocket layer, prefers parallel period',
        activityLevel: 'high',
      },
    ],
    timeline: [
      {
        date: '2026-03-15',
        description: 'Ticket created',
        sourceType: 'jira',
      },
    ],
    openQuestions: [
      {
        question: 'Should polling remain as fallback?',
        severity: 'warning',
        raisedBy: 'Marcus Rivera',
      },
    ],
    contradictions: [
      {
        severity: 'high',
        description: 'Cutover strategy disagreement',
        factA: { claim: 'Hard cutover', source: 'Jira' },
        factB: { claim: 'Parallel for 30 days', source: 'GitHub' },
        resolution: 'Needs PM decision',
      },
    ],
    blockers: [],
    recommendedReading: [
      {
        title: 'DOSSIER-42',
        url: 'https://example.com/1',
        sourceType: 'jira',
        why: 'Primary ticket with full context',
      },
    ],
    agentFormat: 'TICKET: DOSSIER-42\nSTATUS: In Progress\nSUMMARY: Migrating notifications.',
  };

  const decisionExtractionFixture = {
    decisions: [],
    stances: [],
  };

  return {
    async complete<T>(request: LlmRequest<T>) {
      let data: unknown;

      // Determine which pass by checking the system prompt.
      // Check reconciliation/generation first since they also contain
      // words like "extracted" that would match extraction checks.
      if (request.system.includes('brief generator')) {
        data = briefFixture;
      } else if (request.system.includes('reconciliation engine')) {
        data = reconciliationFixture;
      } else if (request.system.includes('decision and stance extractor')) {
        data = decisionExtractionFixture;
      } else {
        data = extractionFixture;
      }

      return {
        data: data as T,
        tokenUsage: { input: 100, output: 50 },
      };
    },
  };
}

// Mock IPC so saveBrief doesn't try to call Tauri
vi.mock('@/lib/ipc', () => ({
  getSetting: vi.fn().mockResolvedValue(null),
  saveBrief: vi.fn().mockResolvedValue(undefined),
  getBrief: vi.fn().mockResolvedValue(null),
  listBriefs: vi.fn().mockResolvedValue([]),
}));

describe('compileBrief end-to-end', () => {
  it('produces a valid PipelineResult from demo payloads', async () => {
    const payloads = getDemoPayloads();
    const llm = createMockLlm();
    const stages: string[] = [];

    const result = await compileBrief(payloads, llm, 'DOSSIER-42', {
      onProgress: (stage) => stages.push(stage),
    });

    // Result structure
    expect(result).toBeDefined();
    expect(result.brief).toBeDefined();
    expect(result.reconciliation).toBeDefined();
    expect(result.extractions).toBeDefined();
    expect(result.tokenUsage).toBeDefined();
    expect(result.generationTimeMs).toBeGreaterThan(0);

    // Brief content
    expect(result.brief.ticketTitle).toBeTruthy();
    expect(result.brief.summary).toBeTruthy();
    expect(result.brief.keyPeople.length).toBeGreaterThan(0);
    expect(result.brief.agentFormat).toBeTruthy();

    // Reconciliation
    expect(result.reconciliation.people.length).toBeGreaterThan(0);
    expect(result.reconciliation.contradictions.length).toBeGreaterThan(0);

    // Extractions (one per source)
    expect(result.extractions.length).toBeGreaterThanOrEqual(2);
    for (const ext of result.extractions) {
      expect(ext.sourceType).toBeTruthy();
      expect(ext.facts.summary).toBeTruthy();
      expect(ext.tokenUsage.input).toBeGreaterThan(0);
    }

    // Token usage totals
    expect(result.tokenUsage.pass1).toBeGreaterThan(0);
    expect(result.tokenUsage.pass2).toBeGreaterThan(0);
    expect(result.tokenUsage.pass3).toBeGreaterThan(0);
    expect(result.tokenUsage.total).toBe(
      result.tokenUsage.pass1 + result.tokenUsage.pass2 + result.tokenUsage.pass3,
    );
  });

  it('calls onProgress with correct stage sequence', async () => {
    const payloads = getDemoPayloads();
    const llm = createMockLlm();
    const stages: string[] = [];

    await compileBrief(payloads, llm, 'DOSSIER-42', {
      onProgress: (stage) => stages.push(stage),
    });

    // Should follow the pipeline order
    expect(stages).toContain('preprocessing');
    expect(stages).toContain('reconciling');
    expect(stages).toContain('generating');

    // Extraction stages for each source (both fact and decision)
    const extractStages = stages.filter((s) => s.startsWith('extracting:'));
    expect(extractStages.length).toBeGreaterThanOrEqual(2);

    // Decision extraction stages
    const decisionStages = stages.filter((s) => s.startsWith('extracting-decisions:'));
    expect(decisionStages.length).toBeGreaterThanOrEqual(2);

    // Preprocessing should come before extraction
    const prepIdx = stages.indexOf('preprocessing');
    const firstExtract = stages.findIndex((s) => s.startsWith('extracting:') || s.startsWith('extracting-decisions:'));
    expect(prepIdx).toBeLessThan(firstExtract);

    // Reconciling should come after all extractions (fact + decision)
    const reconIdx = stages.indexOf('reconciling');
    const lastExtract = stages.length - 1 - [...stages].reverse().findIndex(
      (s) => s.startsWith('extracting:') || s.startsWith('extracting-decisions:'),
    );
    expect(reconIdx).toBeGreaterThan(lastExtract);

    // Generating should come after reconciling
    const genIdx = stages.indexOf('generating');
    expect(genIdx).toBeGreaterThan(reconIdx);
  });

  it('handles empty payloads by throwing', async () => {
    const llm = createMockLlm();

    await expect(
      compileBrief([], llm, 'DOSSIER-42'),
    ).rejects.toThrow('No source payloads provided');
  });
});
