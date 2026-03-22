# Synthesis Pipeline Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build the 3-pass LLM synthesis pipeline that takes source payloads and produces structured context briefs.

**Architecture:** Thin LLM client abstraction (Claude implementation first) -> deterministic preprocessor -> Pass 1 parallel extraction -> Pass 2 reconciliation -> Pass 3 brief generation. All pipeline types validated with Zod. Prompts live in dedicated builder functions.

**Tech Stack:** TypeScript, Zod (new dep), `@anthropic-ai/sdk` (new dep), Vitest

---

### Task 1: Add Zod dependency and pipeline types

**Files:**
- Modify: `package.json` (add `zod` dependency)
- Create: `src/pipeline/types.ts`

**Step 1: Install zod**

Run: `npm install zod`

**Step 2: Create pipeline types**

Create `src/pipeline/types.ts` with all the types the pipeline needs. These are internal to the pipeline — the existing `Brief`, `BriefContradiction`, and `BriefPerson` types in `src/types/briefs.ts` are the DB-facing types. Pipeline types get mapped to those at the end.

```typescript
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

export const reconciledPersonSchema = z.object({
  canonicalName: z.string(),
  aliases: z.array(z.string()),
  role: z.string().optional(),
  stance: z.string().optional(),
  activityLevel: z.enum(['high', 'medium', 'low']),
  sources: z.array(z.string()),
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

export const reconciliationResultSchema = z.object({
  unifiedTimeline: z.array(timelineEventSchema),
  contradictions: z.array(contradictionSchema),
  people: z.array(reconciledPersonSchema),
  staleness: z.array(stalenessFlagSchema),
  gaps: z.array(gapSchema),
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
// Pipeline orchestration
// ---------------------------------------------------------------------------

export interface SourceExtraction {
  sourceType: SourceType;
  facts: ExtractedFacts;
  tokenUsage: { input: number; output: number };
}

export interface PipelineOpts {
  tokenBudget?: number;
  temperature?: number;
  onProgress?: (stage: string) => void;
}

export interface PipelineResult {
  brief: GeneratedBrief;
  reconciliation: ReconciliationResult;
  extractions: SourceExtraction[];
  tokenUsage: { pass1: number; pass2: number; pass3: number; total: number };
  generationTimeMs: number;
}
```

**Step 3: Run type check**

Run: `npx tsc --noEmit`
Expected: No errors (the file only defines types and Zod schemas, no usage yet)

**Step 4: Commit**

```bash
git add package.json package-lock.json src/pipeline/types.ts
git commit -m "🏷️ chore: add zod and define synthesis pipeline types"
```

---

### Task 2: LLM client abstraction + Claude implementation

**Files:**
- Create: `src/pipeline/llm/types.ts`
- Create: `src/pipeline/llm/claude.ts`
- Create: `src/pipeline/llm/index.ts`
- Create: `src/pipeline/llm/claude.test.ts`
- Modify: `package.json` (add `@anthropic-ai/sdk`)

**Step 1: Install Anthropic SDK**

Run: `npm install @anthropic-ai/sdk`

**Step 2: Create LLM types**

Create `src/pipeline/llm/types.ts` — re-exports the LLM-related types from pipeline types for ergonomic imports:

```typescript
export type { LlmClient, LlmRequest, LlmResult, LlmMessage } from '../types';
```

**Step 3: Write the failing test**

Create `src/pipeline/llm/claude.test.ts`:

```typescript
import { describe, it, expect, vi } from 'vitest';
import { z } from 'zod';
import { createClaudeClient } from './claude';

// Mock the Anthropic SDK so tests don't hit the real API.
// We verify that createClaudeClient correctly:
// 1. Sends the schema description in the system prompt
// 2. Parses and validates the JSON response
// 3. Returns token usage
// 4. Retries once on validation failure

const mockCreate = vi.fn();
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = { create: mockCreate };
  },
}));

const testSchema = z.object({
  name: z.string(),
  value: z.number(),
});

describe('createClaudeClient', () => {
  beforeEach(() => {
    mockCreate.mockReset();
  });

  it('parses a valid JSON response', async () => {
    mockCreate.mockResolvedValueOnce({
      content: [{ type: 'text', text: '{"name": "test", "value": 42}' }],
      usage: { input_tokens: 10, output_tokens: 5 },
    });

    const client = createClaudeClient({ apiKey: 'test-key' });
    const result = await client.complete({
      system: 'You are a test assistant.',
      messages: [{ role: 'user', content: 'Return a name and value.' }],
      schema: testSchema,
    });

    expect(result.data).toEqual({ name: 'test', value: 42 });
    expect(result.tokenUsage).toEqual({ input: 10, output: 5 });
  });

  it('retries once on validation failure then succeeds', async () => {
    // First call returns invalid JSON (missing "value")
    mockCreate.mockResolvedValueOnce({
      content: [{ type: 'text', text: '{"name": "test"}' }],
      usage: { input_tokens: 10, output_tokens: 5 },
    });
    // Retry returns valid JSON
    mockCreate.mockResolvedValueOnce({
      content: [{ type: 'text', text: '{"name": "test", "value": 99}' }],
      usage: { input_tokens: 12, output_tokens: 6 },
    });

    const client = createClaudeClient({ apiKey: 'test-key' });
    const result = await client.complete({
      system: 'You are a test assistant.',
      messages: [{ role: 'user', content: 'Return a name and value.' }],
      schema: testSchema,
    });

    expect(result.data).toEqual({ name: 'test', value: 99 });
    // Token usage from the successful retry
    expect(result.tokenUsage).toEqual({ input: 12, output: 6 });
    expect(mockCreate).toHaveBeenCalledTimes(2);
  });

  it('throws after retry also fails validation', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: '{"bad": true}' }],
      usage: { input_tokens: 10, output_tokens: 5 },
    });

    const client = createClaudeClient({ apiKey: 'test-key' });
    await expect(
      client.complete({
        system: 'Test.',
        messages: [{ role: 'user', content: 'Return something.' }],
        schema: testSchema,
      }),
    ).rejects.toThrow();
    expect(mockCreate).toHaveBeenCalledTimes(2);
  });

  it('extracts JSON from markdown code fences', async () => {
    mockCreate.mockResolvedValueOnce({
      content: [{ type: 'text', text: '```json\n{"name": "fenced", "value": 7}\n```' }],
      usage: { input_tokens: 10, output_tokens: 5 },
    });

    const client = createClaudeClient({ apiKey: 'test-key' });
    const result = await client.complete({
      system: 'Test.',
      messages: [{ role: 'user', content: 'Return.' }],
      schema: testSchema,
    });

    expect(result.data).toEqual({ name: 'fenced', value: 7 });
  });

  it('passes model and temperature to the SDK', async () => {
    mockCreate.mockResolvedValueOnce({
      content: [{ type: 'text', text: '{"name": "x", "value": 1}' }],
      usage: { input_tokens: 1, output_tokens: 1 },
    });

    const client = createClaudeClient({ apiKey: 'test-key', model: 'claude-sonnet-4-20250514' });
    await client.complete({
      system: 'Test.',
      messages: [{ role: 'user', content: 'Go.' }],
      schema: testSchema,
      temperature: 0.3,
      maxTokens: 500,
    });

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'claude-sonnet-4-20250514',
        temperature: 0.3,
        max_tokens: 500,
      }),
    );
  });
});
```

**Step 4: Run test to verify it fails**

Run: `npx vitest run src/pipeline/llm/claude.test.ts`
Expected: FAIL — `./claude` module doesn't exist yet

**Step 5: Implement the Claude client**

Create `src/pipeline/llm/claude.ts`:

```typescript
import Anthropic from '@anthropic-ai/sdk';
import type { ZodType } from 'zod';
import type { LlmClient, LlmRequest, LlmResult } from './types';

export interface ClaudeClientOpts {
  apiKey: string;
  model?: string;
}

const DEFAULT_MODEL = 'claude-sonnet-4-20250514';
const DEFAULT_MAX_TOKENS = 4096;

/**
 * Extracts JSON from a response string that may be wrapped in markdown
 * code fences (```json ... ```).
 */
function extractJson(text: string): string {
  const fenceMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
  return fenceMatch ? fenceMatch[1].trim() : text.trim();
}

/**
 * Converts a Zod schema to a human-readable description for the system prompt.
 * We use JSON-serializable shape description rather than full JSON Schema
 * to keep prompts concise and LLM-friendly.
 */
function schemaToPromptDescription(schema: ZodType): string {
  // zod's .shape is available on ZodObject — for other types, fall back to describe
  try {
    const jsonSchema = JSON.stringify(schema._def, null, 2);
    // This is a rough representation; the system prompt will include a clearer
    // description alongside the schema constraint.
    return jsonSchema;
  } catch {
    return String(schema.description ?? 'structured JSON object');
  }
}

export function createClaudeClient(opts: ClaudeClientOpts): LlmClient {
  const anthropic = new Anthropic({ apiKey: opts.apiKey });
  const model = opts.model ?? DEFAULT_MODEL;

  return {
    async complete<T>(request: LlmRequest<T>): Promise<LlmResult<T>> {
      const systemPrompt = [
        request.system,
        '',
        'IMPORTANT: Respond with ONLY valid JSON. No markdown, no explanation, no wrapping.',
        'The JSON must conform to this schema:',
        schemaToPromptDescription(request.schema),
      ].join('\n');

      const makeCall = async (messages: Anthropic.MessageParam[]) => {
        const response = await anthropic.messages.create({
          model,
          max_tokens: request.maxTokens ?? DEFAULT_MAX_TOKENS,
          temperature: request.temperature,
          system: systemPrompt,
          messages,
        });

        const textBlock = response.content.find((b) => b.type === 'text');
        const rawText = textBlock && 'text' in textBlock ? textBlock.text : '';
        const jsonStr = extractJson(rawText);
        const parsed = JSON.parse(jsonStr);
        const validated = request.schema.parse(parsed);

        return {
          data: validated as T,
          tokenUsage: {
            input: response.usage.input_tokens,
            output: response.usage.output_tokens,
          },
        };
      };

      const messages: Anthropic.MessageParam[] = request.messages.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      try {
        return await makeCall(messages);
      } catch (firstError) {
        // Retry once with the error appended so the LLM can self-correct
        const retryMessages: Anthropic.MessageParam[] = [
          ...messages,
          {
            role: 'assistant',
            content: 'I will fix the JSON.',
          },
          {
            role: 'user',
            content: `Your previous response failed validation: ${firstError instanceof Error ? firstError.message : String(firstError)}. Please return corrected JSON.`,
          },
        ];

        return await makeCall(retryMessages);
      }
    },
  };
}
```

**Step 6: Create barrel export**

Create `src/pipeline/llm/index.ts`:

```typescript
export { createClaudeClient } from './claude';
export type { ClaudeClientOpts } from './claude';
export type { LlmClient, LlmRequest, LlmResult, LlmMessage } from './types';
```

**Step 7: Run tests to verify they pass**

Run: `npx vitest run src/pipeline/llm/claude.test.ts`
Expected: 5 tests PASS

**Step 8: Commit**

```bash
git add src/pipeline/llm/ package.json package-lock.json
git commit -m "✨ feat(pipeline): add LLM client abstraction with Claude implementation"
```

---

### Task 3: Preprocessor

**Files:**
- Modify: `src/pipeline/preprocessor.ts`
- Create: `src/pipeline/preprocessor.test.ts`

**Step 1: Write the failing tests**

Create `src/pipeline/preprocessor.test.ts`:

```typescript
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
  it('returns one PreparedExtraction per source payload', () => {
    const payloads = [
      makePayload('jira', [
        makeChunk({ id: '1', url: 'https://jira/1', content: 'Jira content' }),
      ]),
      makePayload('github', [
        makeChunk({ id: '2', url: 'https://github/2', content: 'GitHub content' }),
      ]),
    ];

    const result = prepareForExtraction(payloads);
    expect(result).toHaveLength(2);
    expect(result[0].sourceType).toBe('jira');
    expect(result[1].sourceType).toBe('github');
  });

  it('sorts chunks chronologically within each source', () => {
    const payloads = [
      makePayload('jira', [
        makeChunk({ id: '1', url: 'https://jira/1', timestamp: '2026-03-15T15:00:00Z', content: 'later' }),
        makeChunk({ id: '2', url: 'https://jira/2', timestamp: '2026-03-15T09:00:00Z', content: 'earlier' }),
      ]),
    ];

    const result = prepareForExtraction(payloads);
    expect(result[0].text).toMatch(/earlier[\s\S]*later/);
  });

  it('deduplicates chunks with the same URL (keeps longer content)', () => {
    const payloads = [
      makePayload('jira', [
        makeChunk({ id: '1', url: 'https://jira/1', content: 'short' }),
        makeChunk({ id: '2', url: 'https://jira/1', content: 'this is the longer version of the content' }),
      ]),
    ];

    const result = prepareForExtraction(payloads);
    expect(result[0].text).toContain('longer version');
    expect(result[0].chunkCount).toBe(1);
  });

  it('truncates oldest chunks first when over budget', () => {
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
    const result = prepareForExtraction(payloads, { tokenBudget: 600 });
    expect(result[0].truncated).toBe(true);
    // Should keep the most recent chunks
    expect(result[0].text).not.toContain('jira/1');
    expect(result[0].text).toContain('jira/3');
  });

  it('always preserves the issue chunk (kind=issue) even when truncating', () => {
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

    const result = prepareForExtraction(payloads, { tokenBudget: 600 });
    expect(result[0].text).toContain('The ticket description');
  });

  it('carries forward people and dateRange metadata', () => {
    const payloads = [
      makePayload('jira', [
        makeChunk({ id: '1', url: 'https://jira/1', content: 'test' }),
      ]),
    ];

    const result = prepareForExtraction(payloads);
    expect(result[0].people).toEqual(['Alice', 'Bob']);
    expect(result[0].dateRange.earliest).toBeDefined();
  });

  it('adds chunk delimiters with author and timestamp', () => {
    const payloads = [
      makePayload('jira', [
        makeChunk({
          id: '1', url: 'https://jira/1',
          author: 'Alice', timestamp: '2026-03-15T10:00:00Z',
          content: 'First comment',
        }),
      ]),
    ];

    const result = prepareForExtraction(payloads);
    expect(result[0].text).toContain('Alice');
    expect(result[0].text).toContain('2026-03-15');
    expect(result[0].text).toContain('First comment');
  });

  it('handles empty payloads array', () => {
    const result = prepareForExtraction([]);
    expect(result).toEqual([]);
  });

  it('handles a payload with no chunks', () => {
    const payloads = [makePayload('jira', [])];
    const result = prepareForExtraction(payloads);
    expect(result).toHaveLength(1);
    expect(result[0].text).toBe('');
    expect(result[0].chunkCount).toBe(0);
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `npx vitest run src/pipeline/preprocessor.test.ts`
Expected: FAIL — `prepareForExtraction` throws "Not implemented"

**Step 3: Implement the preprocessor**

Replace the contents of `src/pipeline/preprocessor.ts`:

```typescript
import type { SourcePayload, SourceChunk, PreparedExtraction } from '@/types/sources';

const DEFAULT_TOKEN_BUDGET = 16_000;
const CHARS_PER_TOKEN = 4;

interface PreprocessOpts {
  tokenBudget?: number;
}

/**
 * Estimate token count from character length.
 * Simple heuristic — no tokenizer dependency needed.
 */
function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

/**
 * Format a chunk into delimited text for the LLM prompt.
 */
function formatChunk(chunk: SourceChunk): string {
  const parts: string[] = [];
  const metaParts: string[] = [];
  if (chunk.author) metaParts.push(chunk.author);
  if (chunk.timestamp) metaParts.push(chunk.timestamp.slice(0, 10));
  if (chunk.kind) metaParts.push(chunk.kind);
  metaParts.push(chunk.url);

  parts.push(`--- ${metaParts.join(' | ')} ---`);
  parts.push(chunk.content);
  return parts.join('\n');
}

/**
 * Deduplicates chunks by URL. When two chunks share a URL, keeps the one
 * with more content (longer string).
 */
function deduplicateChunks(chunks: SourceChunk[]): SourceChunk[] {
  const byUrl = new Map<string, SourceChunk>();
  for (const chunk of chunks) {
    const existing = byUrl.get(chunk.url);
    if (!existing || chunk.content.length > existing.content.length) {
      byUrl.set(chunk.url, chunk);
    }
  }
  return [...byUrl.values()];
}

/**
 * Sorts chunks chronologically by timestamp. Nulls go to the end.
 */
function sortChronologically(chunks: SourceChunk[]): SourceChunk[] {
  return [...chunks].sort((a, b) => {
    if (!a.timestamp && !b.timestamp) return 0;
    if (!a.timestamp) return 1;
    if (!b.timestamp) return -1;
    return a.timestamp.localeCompare(b.timestamp);
  });
}

/**
 * Truncates chunks to fit within a token budget.
 * - The "issue" chunk (ticket description) is always preserved.
 * - Oldest non-issue chunks are dropped first.
 * Returns { chunks, truncated }.
 */
function truncateToBudget(
  chunks: SourceChunk[],
  budgetTokens: number,
): { chunks: SourceChunk[]; truncated: boolean } {
  // Separate the issue chunk (always kept) from the rest
  const issueChunk = chunks.find((c) => c.kind === 'issue');
  const rest = chunks.filter((c) => c.kind !== 'issue');

  let usedTokens = 0;
  if (issueChunk) {
    usedTokens = estimateTokens(formatChunk(issueChunk));
  }

  // Walk from newest to oldest, adding chunks until budget is exhausted
  const reversed = [...rest].reverse();
  const kept: SourceChunk[] = [];

  for (const chunk of reversed) {
    const chunkTokens = estimateTokens(formatChunk(chunk));
    if (usedTokens + chunkTokens <= budgetTokens) {
      kept.push(chunk);
      usedTokens += chunkTokens;
    }
  }

  // Restore chronological order
  kept.reverse();
  const truncated = kept.length < rest.length;

  // Put issue chunk first if it exists
  const final = issueChunk ? [issueChunk, ...kept] : kept;
  return { chunks: final, truncated };
}

/**
 * Pre-processor: deduplicate, sort, truncate, and assemble source chunks
 * into prompt-ready text. Pure function, no LLM calls.
 */
export function prepareForExtraction(
  payloads: SourcePayload[],
  opts?: PreprocessOpts,
): PreparedExtraction[] {
  if (payloads.length === 0) return [];

  const totalBudget = opts?.tokenBudget ?? DEFAULT_TOKEN_BUDGET;
  const perSourceBudget = Math.floor(totalBudget / payloads.length);

  return payloads.map((payload) => {
    let chunks = deduplicateChunks(payload.chunks);
    chunks = sortChronologically(chunks);

    const { chunks: finalChunks, truncated } = truncateToBudget(chunks, perSourceBudget);

    const text = finalChunks.map(formatChunk).join('\n\n');

    return {
      sourceType: payload.sourceType,
      ticketRef: payload.ticketRef,
      text,
      chunkCount: finalChunks.length,
      truncated,
      people: payload.people,
      dateRange: payload.dateRange,
    };
  });
}
```

**Step 4: Run tests to verify they pass**

Run: `npx vitest run src/pipeline/preprocessor.test.ts`
Expected: 9 tests PASS

**Step 5: Commit**

```bash
git add src/pipeline/preprocessor.ts src/pipeline/preprocessor.test.ts
git commit -m "✨ feat(pipeline): implement preprocessor with dedup, sort, and truncation"
```

---

### Task 4: Pass 1 — Extraction prompt builder + orchestration

**Files:**
- Create: `src/pipeline/prompts/extraction.ts`
- Modify: `src/pipeline/extraction.ts`
- Create: `src/pipeline/extraction.test.ts`

**Step 1: Write the failing tests**

Create `src/pipeline/extraction.test.ts`:

```typescript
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
```

**Step 2: Run tests to verify they fail**

Run: `npx vitest run src/pipeline/extraction.test.ts`
Expected: FAIL — functions not exported

**Step 3: Create the extraction prompt builder**

Create `src/pipeline/prompts/extraction.ts`:

```typescript
import type { PreparedExtraction } from '@/types/sources';

const SOURCE_LABELS: Record<string, string> = {
  jira: 'Jira issue tracker',
  github: 'GitHub pull requests and code reviews',
  slack: 'Slack conversations',
  confluence: 'Confluence documentation',
  granola: 'Meeting transcripts',
  linear: 'Linear issue tracker',
};

export function buildExtractionSystemPrompt(): string {
  return `You are a structured fact extractor for software engineering context.

Your job is to extract specific categories of facts from a single source of project data. You are given content from one tool (e.g., Jira, GitHub, Slack) related to a specific ticket.

Rules:
- Only extract what is explicitly stated in the source. Do not infer or speculate.
- If something is ambiguous or unclear, put it in openQuestions.
- Every decision, question, blocker, risk, and timeline event must include attribution (who said it, when, where).
- Keep the summary to 2-3 sentences describing what this source reveals about the ticket.
- currentStatus should reflect the latest state from this source only.`;
}

export function buildExtractionUserPrompt(
  prepared: PreparedExtraction,
  ticketTitle: string,
): string {
  const sourceLabel = SOURCE_LABELS[prepared.sourceType] ?? prepared.sourceType;

  return `## Ticket: ${ticketTitle}

## Source: ${sourceLabel}

The following is ${sourceLabel} data related to the ticket above. Extract structured facts from it.

---

${prepared.text}`;
}
```

**Step 4: Implement extraction orchestration**

Replace the contents of `src/pipeline/extraction.ts`:

```typescript
import type { PreparedExtraction } from '@/types/sources';
import type { LlmClient, SourceExtraction, PipelineOpts } from './types';
import { extractedFactsSchema } from './types';
import { buildExtractionSystemPrompt, buildExtractionUserPrompt } from './prompts/extraction';

/**
 * Run Pass 1 extraction for a single source.
 * Sends the prepared text to the LLM with the extraction prompt
 * and validates the response against the ExtractedFacts schema.
 */
export async function extractFromSource(
  prepared: PreparedExtraction,
  llm: LlmClient,
  ticketTitle: string,
): Promise<SourceExtraction> {
  const result = await llm.complete({
    system: buildExtractionSystemPrompt(),
    messages: [
      {
        role: 'user',
        content: buildExtractionUserPrompt(prepared, ticketTitle),
      },
    ],
    schema: extractedFactsSchema,
    temperature: 0.2,
  });

  return {
    sourceType: prepared.sourceType,
    facts: result.data,
    tokenUsage: result.tokenUsage,
  };
}

/**
 * Run Pass 1 extraction for all sources in parallel.
 * Continues if some sources fail (graceful degradation).
 * Throws only if ALL sources fail.
 */
export async function extractAll(
  sources: PreparedExtraction[],
  llm: LlmClient,
  ticketTitle: string,
  opts?: Pick<PipelineOpts, 'onProgress'>,
): Promise<SourceExtraction[]> {
  const results = await Promise.allSettled(
    sources.map(async (source) => {
      opts?.onProgress?.(`extracting:${source.sourceType}`);
      return extractFromSource(source, llm, ticketTitle);
    }),
  );

  const succeeded = results
    .filter((r): r is PromiseFulfilledResult<SourceExtraction> => r.status === 'fulfilled')
    .map((r) => r.value);

  if (succeeded.length === 0) {
    throw new Error('All source extractions failed');
  }

  return succeeded;
}
```

**Step 5: Run tests to verify they pass**

Run: `npx vitest run src/pipeline/extraction.test.ts`
Expected: 7 tests PASS

**Step 6: Commit**

```bash
git add src/pipeline/extraction.ts src/pipeline/extraction.test.ts src/pipeline/prompts/extraction.ts
git commit -m "✨ feat(pipeline): implement Pass 1 per-source extraction with prompt builder"
```

---

### Task 5: Pass 2 — Reconciliation prompt builder + orchestration

**Files:**
- Create: `src/pipeline/prompts/reconciliation.ts`
- Modify: `src/pipeline/reconciliation.ts`
- Create: `src/pipeline/reconciliation.test.ts`

**Step 1: Write the failing tests**

Create `src/pipeline/reconciliation.test.ts`:

```typescript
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
});
```

**Step 2: Run tests to verify they fail**

Run: `npx vitest run src/pipeline/reconciliation.test.ts`
Expected: FAIL — `reconcile` not exported

**Step 3: Create the reconciliation prompt builder**

Create `src/pipeline/prompts/reconciliation.ts`:

```typescript
import type { SourceExtraction } from '../types';

export function buildReconciliationSystemPrompt(): string {
  return `You are a cross-source reconciliation engine for software engineering context.

You receive structured facts extracted from multiple sources (Jira, GitHub, Slack, etc.) about the same ticket. Your job is to reconcile — NOT summarize.

Specifically:
1. **Unified Timeline**: Merge events from all sources chronologically. Remove exact duplicates. Keep events that describe the same thing from different perspectives as separate entries.
2. **Contradictions**: Find where sources disagree on facts. Assign severity:
   - HIGH: Sources disagree on current approach, status, or key decisions
   - MEDIUM: Sources disagree on details, timelines, or ownership
   - LOW: Minor inconsistencies (naming, formatting)
   For each contradiction, state which source is more current and why (usually recency wins, but consider authority — a PM's decision overrides a stale doc).
3. **People**: Merge identities across sources. "Sarah Chen" in Jira and "@sarah" in Slack are the same person. Determine their role, stance, and activity level.
4. **Staleness**: Flag documents or comments that have been superseded by later discussions or decisions.
5. **Gaps**: Identify expected information that's missing. Acceptance criteria mentioned but undefined? A blocker with no follow-up? A person mentioned but never seen?

currentState should synthesize what is actually true right now, resolving contradictions.`;
}

export function buildReconciliationUserPrompt(extractions: SourceExtraction[]): string {
  const sections = extractions.map((ext) => {
    const facts = ext.facts;
    const parts = [
      `## ${ext.sourceType.toUpperCase()} Extraction`,
      '',
      `**Summary:** ${facts.summary}`,
      `**Current Status:** ${facts.currentStatus}`,
      '',
    ];

    if (facts.decisions.length > 0) {
      parts.push('**Decisions:**');
      for (const d of facts.decisions) {
        parts.push(`- ${d.description} (by ${d.madeBy ?? 'unknown'}, ${d.timestamp ?? 'no date'}) [${d.attribution.url}]`);
      }
      parts.push('');
    }

    if (facts.openQuestions.length > 0) {
      parts.push('**Open Questions:**');
      for (const q of facts.openQuestions) {
        parts.push(`- ${q.question} (raised by ${q.raisedBy ?? 'unknown'}) [${q.attribution.url}]`);
      }
      parts.push('');
    }

    if (facts.blockers.length > 0) {
      parts.push('**Blockers:**');
      for (const b of facts.blockers) {
        parts.push(`- ${b.description} (owner: ${b.owner ?? 'unknown'}) [${b.attribution.url}]`);
      }
      parts.push('');
    }

    if (facts.risks.length > 0) {
      parts.push('**Risks:**');
      for (const r of facts.risks) {
        parts.push(`- ${r.description} [${r.attribution.url}]`);
      }
      parts.push('');
    }

    if (facts.people.length > 0) {
      parts.push('**People:**');
      for (const p of facts.people) {
        parts.push(`- ${p.name} (${p.role ?? 'unknown role'}${p.stance ? `, stance: ${p.stance}` : ''}) [${p.attribution.url}]`);
      }
      parts.push('');
    }

    if (facts.timeline.length > 0) {
      parts.push('**Timeline:**');
      for (const t of facts.timeline) {
        parts.push(`- [${t.date}] ${t.description} (${t.significance}) [${t.attribution.url}]`);
      }
      parts.push('');
    }

    return parts.join('\n');
  });

  return `Reconcile the following extracted facts from ${extractions.length} sources about the same ticket.\n\n${sections.join('\n---\n\n')}`;
}
```

**Step 4: Implement reconciliation orchestration**

Replace the contents of `src/pipeline/reconciliation.ts`:

```typescript
import type { LlmClient, SourceExtraction, ReconciliationResult, PipelineOpts } from './types';
import { reconciliationResultSchema } from './types';
import { buildReconciliationSystemPrompt, buildReconciliationUserPrompt } from './prompts/reconciliation';

/**
 * Run Pass 2: cross-source reconciliation.
 * Single LLM call that merges all extraction results, detects contradictions,
 * maps people across sources, and identifies gaps.
 */
export async function reconcile(
  extractions: SourceExtraction[],
  llm: LlmClient,
  opts?: Pick<PipelineOpts, 'onProgress'>,
): Promise<{ data: ReconciliationResult; tokenUsage: { input: number; output: number } }> {
  opts?.onProgress?.('reconciling');

  const result = await llm.complete({
    system: buildReconciliationSystemPrompt(),
    messages: [
      {
        role: 'user',
        content: buildReconciliationUserPrompt(extractions),
      },
    ],
    schema: reconciliationResultSchema,
    temperature: 0.2,
  });

  return {
    data: result.data,
    tokenUsage: result.tokenUsage,
  };
}
```

**Step 5: Run tests to verify they pass**

Run: `npx vitest run src/pipeline/reconciliation.test.ts`
Expected: 3 tests PASS

**Step 6: Commit**

```bash
git add src/pipeline/reconciliation.ts src/pipeline/reconciliation.test.ts src/pipeline/prompts/reconciliation.ts
git commit -m "✨ feat(pipeline): implement Pass 2 cross-source reconciliation"
```

---

### Task 6: Pass 3 — Generation prompt builder + orchestration

**Files:**
- Create: `src/pipeline/prompts/generation.ts`
- Modify: `src/pipeline/generation.ts`
- Create: `src/pipeline/generation.test.ts`

**Step 1: Write the failing tests**

Create `src/pipeline/generation.test.ts`:

```typescript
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
```

**Step 2: Run tests to verify they fail**

Run: `npx vitest run src/pipeline/generation.test.ts`
Expected: FAIL — `generateBrief` not exported

**Step 3: Create the generation prompt builder**

Create `src/pipeline/prompts/generation.ts`:

```typescript
import type { ReconciliationResult, SourceExtraction } from '../types';

export function buildGenerationSystemPrompt(): string {
  return `You are a context brief generator for software engineers.

You receive reconciled data about a ticket (unified timeline, contradictions, people, gaps) and produce a structured brief in two formats.

## Format 1: Markdown Brief

Use this exact section structure. Omit sections that have no relevant data.

### Always include:
1. **Summary** — 2-3 sentences. Current state, not original plan. Lead with what's true now.
2. **Key People** — Name, role, stance, last active. Who to talk to if stuck.
3. **Timeline** — Chronological significant events. Highlight direction changes.
4. **Open Questions** — Raised but unresolved. Who raised it, where, why it matters.
5. **Contradictions** — Where sources disagree. Which is current. What needs updating.
6. **Recommended Reading Order** — Top 2-3 things to read. What to skip and why.

### Include if relevant (you decide based on data):
- **Impact & Symptoms** — for bugs/incidents
- **Root Cause Analysis** — for bugs/incidents
- **Acceptance Criteria** — for features/stories
- **Design Decisions** — for features/refactors
- **Migration/Rollback Plan** — for refactors/infrastructure
- **Affected Consumers** — for refactors/cross-team
- **Dependency Map** — for epics/cross-team
- **Findings & Recommendation** — for spikes/investigations

Optional sections appear between Timeline and Open Questions.

### Rules:
- 400-800 words total. Every section earns its space.
- Empty sections are worse than missing sections.
- Source attribution on every fact: link to original source inline.
- Contradiction severity badges: [HIGH], [MEDIUM], [LOW].
- Staleness warnings where relevant.

## Format 2: Agent Format

Compressed format for pasting into AI coding tools. Use this structure:

<context source="Dossier" ticket="TICKET_ID" generated="ISO_DATE">
Instruction preamble for the receiving LLM.

CURRENT STATE: ...
STALE: (if any)

PEOPLE:
- Name (role) — stance

CONTRADICTIONS:
1. [SEVERITY] description

UNRESOLVED:
1. [PRIORITY] question

RELEVANT CODE: (if any)
</context>

Return a JSON object with two fields: "markdown" (the full brief) and "agentFormat" (the compressed block).`;
}

export function buildGenerationUserPrompt(
  reconciliation: ReconciliationResult,
  extractions: SourceExtraction[],
  ticketTitle: string,
): string {
  const parts: string[] = [
    `## Ticket: ${ticketTitle}`,
    '',
    `## Current State`,
    reconciliation.currentState,
    '',
  ];

  // Unified timeline
  if (reconciliation.unifiedTimeline.length > 0) {
    parts.push('## Unified Timeline');
    for (const event of reconciliation.unifiedTimeline) {
      parts.push(`- [${event.date}] (${event.significance}) ${event.description} [${event.attribution.sourceType}: ${event.attribution.url}]`);
    }
    parts.push('');
  }

  // Contradictions
  if (reconciliation.contradictions.length > 0) {
    parts.push('## Contradictions');
    for (const c of reconciliation.contradictions) {
      parts.push(`- [${c.severity.toUpperCase()}] ${c.description}`);
      parts.push(`  - Source A (${c.factA.attribution.sourceType}): "${c.factA.claim}" [${c.factA.attribution.url}]`);
      parts.push(`  - Source B (${c.factB.attribution.sourceType}): "${c.factB.claim}" [${c.factB.attribution.url}]`);
      parts.push(`  - Resolution: ${c.resolution}`);
    }
    parts.push('');
  }

  // People
  if (reconciliation.people.length > 0) {
    parts.push('## People');
    for (const p of reconciliation.people) {
      const aliases = p.aliases.length > 0 ? ` (aliases: ${p.aliases.join(', ')})` : '';
      parts.push(`- ${p.canonicalName}${aliases} — ${p.role ?? 'unknown role'}, ${p.stance ?? 'no stance'}, activity: ${p.activityLevel}, sources: ${p.sources.join(', ')}`);
    }
    parts.push('');
  }

  // Staleness
  if (reconciliation.staleness.length > 0) {
    parts.push('## Stale Content');
    for (const s of reconciliation.staleness) {
      parts.push(`- ${s.description} (stale: ${s.staleSource.url}, superseded by: ${s.supersededBy.url})`);
    }
    parts.push('');
  }

  // Gaps
  if (reconciliation.gaps.length > 0) {
    parts.push('## Gaps');
    for (const g of reconciliation.gaps) {
      parts.push(`- ${g.description} (expected in: ${g.expectedIn})`);
    }
    parts.push('');
  }

  // Per-source summaries for additional context
  parts.push('## Per-Source Summaries');
  for (const ext of extractions) {
    parts.push(`### ${ext.sourceType.toUpperCase()}`);
    parts.push(ext.facts.summary);
    parts.push(`Status: ${ext.facts.currentStatus}`);
    parts.push('');
  }

  return parts.join('\n');
}
```

**Step 4: Implement generation orchestration**

Replace the contents of `src/pipeline/generation.ts`:

```typescript
import type { LlmClient, ReconciliationResult, SourceExtraction, GeneratedBrief, PipelineOpts } from './types';
import { generatedBriefSchema } from './types';
import { buildGenerationSystemPrompt, buildGenerationUserPrompt } from './prompts/generation';

/**
 * Run Pass 3: brief generation.
 * Single LLM call that takes reconciled data and produces the brief
 * in both human-readable markdown and agent-optimized format.
 */
export async function generateBrief(
  reconciliation: ReconciliationResult,
  extractions: SourceExtraction[],
  llm: LlmClient,
  ticketTitle: string,
  opts?: Pick<PipelineOpts, 'onProgress'>,
): Promise<{ data: GeneratedBrief; tokenUsage: { input: number; output: number } }> {
  opts?.onProgress?.('generating');

  const result = await llm.complete({
    system: buildGenerationSystemPrompt(),
    messages: [
      {
        role: 'user',
        content: buildGenerationUserPrompt(reconciliation, extractions, ticketTitle),
      },
    ],
    schema: generatedBriefSchema,
    temperature: 0.4,
  });

  return {
    data: result.data,
    tokenUsage: result.tokenUsage,
  };
}
```

**Step 5: Run tests to verify they pass**

Run: `npx vitest run src/pipeline/generation.test.ts`
Expected: 5 tests PASS

**Step 6: Commit**

```bash
git add src/pipeline/generation.ts src/pipeline/generation.test.ts src/pipeline/prompts/generation.ts
git commit -m "✨ feat(pipeline): implement Pass 3 brief generation with dual-format output"
```

---

### Task 7: Pipeline orchestrator

**Files:**
- Modify: `src/pipeline/index.ts`
- Create: `src/pipeline/index.test.ts`

**Step 1: Write the failing tests**

Create `src/pipeline/index.test.ts`:

```typescript
import { describe, it, expect, vi } from 'vitest';
import { compileBrief } from './index';
import type { SourcePayload } from '@/types/sources';
import type { LlmClient, ExtractedFacts, ReconciliationResult, GeneratedBrief } from './types';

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

const fakeBrief: GeneratedBrief = {
  markdown: '# Brief\n\nSummary here.',
  agentFormat: '<context>Summary</context>',
};

// The mock LLM returns different responses based on which pass is calling it.
// Pass 1 gets ExtractedFacts, Pass 2 gets ReconciliationResult, Pass 3 gets GeneratedBrief.
function makeMockLlm(): LlmClient {
  let callCount = 0;
  return {
    complete: vi.fn().mockImplementation(() => {
      callCount++;
      // For 2 sources: calls 1-2 are Pass 1, call 3 is Pass 2, call 4 is Pass 3
      if (callCount <= 2) {
        return Promise.resolve({ data: fakeFacts, tokenUsage: { input: 100, output: 50 } });
      } else if (callCount === 3) {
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

    expect(result.brief.markdown).toContain('Brief');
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
    const llm = makeMockLlm();
    const onProgress = vi.fn();
    const payloads = [makePayload('jira')];

    await compileBrief(payloads, llm, 'TEST-1', { onProgress });

    expect(onProgress).toHaveBeenCalledWith('preprocessing');
    expect(onProgress).toHaveBeenCalledWith('extracting:jira');
    expect(onProgress).toHaveBeenCalledWith('reconciling');
    expect(onProgress).toHaveBeenCalledWith('generating');
  });

  it('passes tokenBudget to preprocessor', async () => {
    const llm = makeMockLlm();
    const payloads = [makePayload('jira')];

    // Should not throw even with a tiny budget
    const result = await compileBrief(payloads, llm, 'TEST-1', { tokenBudget: 100 });
    expect(result.brief).toBeDefined();
  });

  it('throws when given empty payloads', async () => {
    const llm = makeMockLlm();
    await expect(compileBrief([], llm, 'TEST-1')).rejects.toThrow();
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `npx vitest run src/pipeline/index.test.ts`
Expected: FAIL — `compileBrief` not exported or throws

**Step 3: Implement the orchestrator**

Replace the contents of `src/pipeline/index.ts`:

```typescript
import type { SourcePayload } from '@/types/sources';
import type { LlmClient, PipelineOpts, PipelineResult } from './types';
import { prepareForExtraction } from './preprocessor';
import { extractAll } from './extraction';
import { reconcile } from './reconciliation';
import { generateBrief } from './generation';

export type { PipelineResult, PipelineOpts } from './types';
export type { LlmClient } from './types';
export { createClaudeClient } from './llm';

/**
 * compileBrief — top-level pipeline orchestrator.
 *
 * Takes source payloads from connectors and runs the full 3-pass
 * synthesis pipeline to produce a structured context brief.
 *
 * Flow: preprocess → extract (parallel) → reconcile → generate
 */
export async function compileBrief(
  payloads: SourcePayload[],
  llm: LlmClient,
  ticketTitle: string,
  opts?: PipelineOpts,
): Promise<PipelineResult> {
  if (payloads.length === 0) {
    throw new Error('No source payloads provided. At least one source is required.');
  }

  const start = Date.now();

  // Step 1: Preprocess
  opts?.onProgress?.('preprocessing');
  const prepared = prepareForExtraction(payloads, {
    tokenBudget: opts?.tokenBudget,
  });

  // Step 2: Pass 1 — per-source extraction (parallel)
  const extractions = await extractAll(prepared, llm, ticketTitle, {
    onProgress: opts?.onProgress,
  });

  const pass1Tokens = extractions.reduce(
    (sum, e) => sum + e.tokenUsage.input + e.tokenUsage.output,
    0,
  );

  // Step 3: Pass 2 — cross-source reconciliation
  const reconciliation = await reconcile(extractions, llm, {
    onProgress: opts?.onProgress,
  });

  const pass2Tokens = pass1Tokens + reconciliation.tokenUsage.input + reconciliation.tokenUsage.output;

  // Step 4: Pass 3 — brief generation
  const brief = await generateBrief(
    reconciliation.data,
    extractions,
    llm,
    ticketTitle,
    { onProgress: opts?.onProgress },
  );

  const pass3Tokens = pass2Tokens + brief.tokenUsage.input + brief.tokenUsage.output;

  return {
    brief: brief.data,
    reconciliation: reconciliation.data,
    extractions,
    tokenUsage: {
      pass1: pass1Tokens,
      pass2: pass2Tokens,
      pass3: pass3Tokens,
      total: pass1Tokens + reconciliation.tokenUsage.input + reconciliation.tokenUsage.output + brief.tokenUsage.input + brief.tokenUsage.output,
    },
    generationTimeMs: Date.now() - start,
  };
}
```

**Step 4: Run tests to verify they pass**

Run: `npx vitest run src/pipeline/index.test.ts`
Expected: 4 tests PASS

**Step 5: Run all pipeline tests together**

Run: `npx vitest run src/pipeline/`
Expected: All tests PASS across all pipeline files

**Step 6: Commit**

```bash
git add src/pipeline/index.ts src/pipeline/index.test.ts
git commit -m "✨ feat(pipeline): implement compileBrief orchestrator wiring all 3 passes"
```

---

### Task 8: Run full test suite and verify types

**Files:** None (verification only)

**Step 1: Run all tests**

Run: `npx vitest run`
Expected: All tests PASS (existing 47 + new pipeline tests)

**Step 2: Run type check**

Run: `npx tsc --noEmit`
Expected: No type errors

**Step 3: Commit any adjustments if needed**

If type checking surfaced issues, fix them and commit:

```bash
git add -A
git commit -m "🐛 fix(pipeline): resolve type errors from full build check"
```

If no issues, skip this step.
