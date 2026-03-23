import { z } from 'zod';
import type { SourceType } from '@/types/sources';

// ---------------------------------------------------------------------------
// LLM client abstraction
// ---------------------------------------------------------------------------

export interface LlmMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface LlmRequest<T> {
  system: string;
  messages: LlmMessage[];
  schema: z.ZodType<T>;
  maxTokens?: number;
  temperature?: number;
}

export interface LlmResult<T> {
  data: T;
  tokenUsage: { input: number; output: number };
}

export interface LlmClient {
  complete<T>(request: LlmRequest<T>): Promise<LlmResult<T>>;
}

// ---------------------------------------------------------------------------
// Pass 1: Extraction output
// ---------------------------------------------------------------------------

export const attributionSchema = z.object({
  sourceType: z.string(),
  url: z.string(),
  timestamp: z.string().optional(),
  author: z.string().optional(),
});

export type Attribution = z.infer<typeof attributionSchema>;

export const decisionSchema = z.object({
  description: z.string(),
  madeBy: z.string().optional(),
  timestamp: z.string().optional(),
  attribution: attributionSchema,
});

export type Decision = z.infer<typeof decisionSchema>;

export const openQuestionSchema = z.object({
  question: z.string(),
  raisedBy: z.string().optional(),
  timestamp: z.string().optional(),
  attribution: attributionSchema,
});

export type OpenQuestion = z.infer<typeof openQuestionSchema>;

export const blockerSchema = z.object({
  description: z.string(),
  owner: z.string().optional(),
  attribution: attributionSchema,
});

export type Blocker = z.infer<typeof blockerSchema>;

export const riskSchema = z.object({
  description: z.string(),
  attribution: attributionSchema,
});

export type Risk = z.infer<typeof riskSchema>;

export const personMentionSchema = z.object({
  name: z.string(),
  role: z.string().optional(),
  stance: z.string().optional(),
  attribution: attributionSchema,
});

export type PersonMention = z.infer<typeof personMentionSchema>;

export const timelineEventSchema = z.object({
  date: z.string(),
  description: z.string(),
  significance: z.enum(['high', 'medium', 'low']),
  attribution: attributionSchema,
});

export type TimelineEvent = z.infer<typeof timelineEventSchema>;

export const extractedFactsSchema = z.object({
  summary: z.string(),
  decisions: z.array(decisionSchema),
  openQuestions: z.array(openQuestionSchema),
  blockers: z.array(blockerSchema),
  risks: z.array(riskSchema),
  people: z.array(personMentionSchema),
  timeline: z.array(timelineEventSchema),
  currentStatus: z.string(),
});

export type ExtractedFacts = z.infer<typeof extractedFactsSchema>;

// ---------------------------------------------------------------------------
// Pass 1b: Decision & Stance extraction output
// ---------------------------------------------------------------------------

export const decisionPointSchema = z.object({
  topic: z.string(),
  position: z.string(),
  confidence: z.enum(['explicit_decision', 'suggestion', 'offhand_mention']),
  timestamp: z.string().optional(),
  author: z.string().optional(),
  attribution: attributionSchema,
});

export type DecisionPoint = z.infer<typeof decisionPointSchema>;

export const stanceSchema = z.object({
  person: z.string(),
  topic: z.string(),
  position: z.string(),
  evidence: z.string(),
  timestamp: z.string().optional(),
  attribution: attributionSchema,
});

export type Stance = z.infer<typeof stanceSchema>;

export const decisionExtractionSchema = z.object({
  decisions: z.array(decisionPointSchema),
  stances: z.array(stanceSchema),
});

export type DecisionExtraction = z.infer<typeof decisionExtractionSchema>;

// ---------------------------------------------------------------------------
// Pass 2: Reconciliation output
// ---------------------------------------------------------------------------

export const contradictionSchema = z.object({
  severity: z.enum(['high', 'medium', 'low']),
  description: z.string(),
  factA: z.object({ claim: z.string(), attribution: attributionSchema }),
  factB: z.object({ claim: z.string(), attribution: attributionSchema }),
  resolution: z.string(),
});

export type Contradiction = z.infer<typeof contradictionSchema>;

export const reconciledStanceSchema = z.object({
  topic: z.string(),
  position: z.string(),
  date: z.string().optional(),
});

export type ReconciledStance = z.infer<typeof reconciledStanceSchema>;

export const reconciledPersonSchema = z.object({
  canonicalName: z.string(),
  aliases: z.array(z.string()),
  role: z.string().optional(),
  stance: z.string().optional(),
  activityLevel: z.enum(['high', 'medium', 'low']),
  sources: z.array(z.string()),
  stances: z.array(reconciledStanceSchema).optional(),
});

export type ReconciledPerson = z.infer<typeof reconciledPersonSchema>;

export const stalenessFlagSchema = z.object({
  description: z.string(),
  staleSource: attributionSchema,
  supersededBy: attributionSchema,
});

export type StalenessFlag = z.infer<typeof stalenessFlagSchema>;

export const gapSchema = z.object({
  description: z.string(),
  expectedIn: z.string(),
});

export type Gap = z.infer<typeof gapSchema>;

export const evolvedDecisionSchema = z.object({
  topic: z.string(),
  currentState: z.string(),
  status: z.enum(['resolved', 'active', 'contested']),
  history: z.array(z.object({
    position: z.string(),
    source: z.string(),
    author: z.string().optional(),
    date: z.string().optional(),
  })),
  staleReferences: z.array(z.object({
    source: z.string(),
    url: z.string().optional(),
    description: z.string(),
  })),
});

export type EvolvedDecision = z.infer<typeof evolvedDecisionSchema>;

export const reconciliationResultSchema = z.object({
  unifiedTimeline: z.array(timelineEventSchema),
  contradictions: z.array(contradictionSchema),
  people: z.array(reconciledPersonSchema),
  staleness: z.array(stalenessFlagSchema),
  gaps: z.array(gapSchema),
  decisions: z.array(evolvedDecisionSchema).optional(),
  currentState: z.string(),
});

export type ReconciliationResult = z.infer<typeof reconciliationResultSchema>;

// ---------------------------------------------------------------------------
// Pass 3: Generation output
// ---------------------------------------------------------------------------

export const generatedBriefSchema = z.object({
  markdown: z.string(),
  agentFormat: z.string(),
});

export type GeneratedBrief = z.infer<typeof generatedBriefSchema>;

// ---------------------------------------------------------------------------
// Pass 3: Structured brief output (replaces GeneratedBrief)
// ---------------------------------------------------------------------------

export const briefMetaSchema = z.object({
  label: z.string(),
  value: z.string(),
});

export type BriefMeta = z.infer<typeof briefMetaSchema>;

export const briefPersonSchema = z.object({
  name: z.string(),
  initials: z.string(),
  role: z.string(),
  context: z.string(),
  activityLevel: z.enum(['high', 'medium', 'low']),
  stances: z.array(z.object({
    topic: z.string(),
    position: z.string(),
    date: z.string().optional(),
  })).optional(),
});

export type BriefPerson = z.infer<typeof briefPersonSchema>;

export const briefTimelineEventSchema = z.object({
  date: z.string(),
  description: z.string(),
  sourceType: z.string(),
  url: z.string().optional(),
  quote: z.string().optional(),
  sourceLabel: z.string().optional(),
  decisionTopic: z.string().optional(),
});

export type BriefTimelineEvent = z.infer<typeof briefTimelineEventSchema>;

export const briefQuestionSchema = z.object({
  question: z.string(),
  severity: z.enum(['warning', 'insight']),
  raisedBy: z.string().optional(),
  attribution: z.string().optional(),
});

export type BriefQuestion = z.infer<typeof briefQuestionSchema>;

export const briefContradictionSchema = z.object({
  severity: z.enum(['high', 'medium', 'low']),
  description: z.string(),
  factA: z.object({ claim: z.string(), source: z.string() }),
  factB: z.object({ claim: z.string(), source: z.string() }),
  resolution: z.string().optional(),
});

export type BriefContradiction = z.infer<typeof briefContradictionSchema>;

export const briefBlockerSchema = z.object({
  description: z.string(),
  owner: z.string().optional(),
  sourceType: z.string().optional(),
  url: z.string().optional(),
});

export type BriefBlocker = z.infer<typeof briefBlockerSchema>;

export const briefReadingItemSchema = z.object({
  title: z.string(),
  url: z.string(),
  sourceType: z.string(),
  why: z.string(),
});

export type BriefReadingItem = z.infer<typeof briefReadingItemSchema>;

export const briefDecisionSchema = z.object({
  topic: z.string(),
  currentState: z.string(),
  status: z.enum(['resolved', 'active', 'contested']),
  history: z.array(z.object({
    position: z.string(),
    source: z.string(),
    author: z.string().optional(),
    date: z.string().optional(),
  })),
  staleReferences: z.array(z.object({
    source: z.string(),
    url: z.string().optional(),
    description: z.string(),
  })),
});

export type BriefDecision = z.infer<typeof briefDecisionSchema>;

export const structuredBriefSchema = z.object({
  ticketTitle: z.string(),
  summary: z.string(),
  currentApproach: z.string(),
  meta: z.array(briefMetaSchema),
  keyPeople: z.array(briefPersonSchema),
  timeline: z.array(briefTimelineEventSchema),
  openQuestions: z.array(briefQuestionSchema),
  contradictions: z.array(briefContradictionSchema),
  blockers: z.array(briefBlockerSchema),
  recommendedReading: z.array(briefReadingItemSchema),
  decisions: z.array(briefDecisionSchema).optional(),
  agentFormat: z.string(),
});

export type StructuredBrief = z.infer<typeof structuredBriefSchema>;

// ---------------------------------------------------------------------------
// Pipeline orchestration
// ---------------------------------------------------------------------------

export interface SourceExtraction {
  sourceType: SourceType;
  facts: ExtractedFacts;
  tokenUsage: { input: number; output: number };
  contentHash?: string;
}

/** Cached extraction entry for delta-aware recompilation. */
export interface CachedExtractionEntry {
  contentHash: string;
  facts: ExtractedFacts;
  tokenUsage: { input: number; output: number };
}

export interface SourceDecisionExtraction {
  sourceType: SourceType;
  decisions: DecisionExtraction;
  tokenUsage: { input: number; output: number };
}

export interface PipelineOpts {
  tokenBudget?: number;
  temperature?: number;
  onProgress?: (stage: string) => void;
  onDelta?: (changed: SourceType[], unchanged: SourceType[]) => void;
  cachedExtractions?: Map<SourceType, CachedExtractionEntry>;
}

export interface PipelineResult {
  brief: StructuredBrief;
  reconciliation: ReconciliationResult;
  extractions: SourceExtraction[];
  tokenUsage: { pass1: number; pass2: number; pass3: number; total: number };
  generationTimeMs: number;
  generatedAt?: string;
}
