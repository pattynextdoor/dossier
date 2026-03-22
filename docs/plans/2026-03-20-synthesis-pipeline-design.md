# Synthesis Pipeline — Design Document

**Date:** 2026-03-20
**Status:** Approved

---

## Overview

Three-pass LLM pipeline that takes source payloads from connectors and produces a structured context brief. A deterministic preprocessor sits in front of the pipeline. All LLM interaction goes through a thin provider abstraction.

```
SourcePayload[] → Preprocessor → Pass 1 (Extraction) → Pass 2 (Reconciliation) → Pass 3 (Generation) → PipelineResult
```

---

## LLM Client Abstraction

Minimal interface. One implementation (Claude) now, others plug in later.

```typescript
// src/pipeline/llm/types.ts
interface LlmClient {
  complete<T>(request: LlmRequest<T>): Promise<LlmResult<T>>;
}

interface LlmRequest<T> {
  system: string;
  messages: LlmMessage[];
  schema: ZodSchema<T>;       // validates + types the response
  maxTokens?: number;
  temperature?: number;
}

interface LlmResult<T> {
  data: T;                     // parsed + validated
  tokenUsage: { input: number; output: number };
}
```

- `schema` does double duty: serialized into the system prompt as JSON schema, and validates the response with Zod
- If validation fails, one automatic retry with the error message appended
- Claude implementation wraps `@anthropic-ai/sdk`, reads API key from config getter (eventually keychain)
- JSON mode prompting: "respond with valid JSON matching this schema"

### Structured Output Strategy

JSON mode with Zod validation (not tool_use/function_calling). Reasons:
- Zod schemas double as documentation for extraction types
- Validation is provider-agnostic
- JSON mode is universal across providers
- Retry-on-bad-parse is simple

---

## Preprocessor

Pure function, no LLM calls. `SourcePayload[] → PreparedExtraction[]`.

### Steps

1. **Deduplicate** — Chunks with same `url` across sources merged (keep longer content). Same-source dupes dropped.
2. **Sort** — Chunks within each source sorted chronologically by `timestamp`. Nulls to end.
3. **Budget calculation** — Total token budget (configurable, default 16K) divided evenly across sources. Ticket description chunk exempt from truncation — always included, its tokens subtracted from that source's budget.
4. **Truncate** — Within each source, if chunks exceed budget, drop oldest first. Individual oversized chunks get tail-truncated with `[... truncated]` marker.
5. **Assemble** — Surviving chunks concatenated into single `text` string with lightweight delimiters (`--- comment by Alice (2026-03-15) ---`). Metadata carried forward.

### Token Counting

Simple heuristic: `chars / 4`. No tokenizer dependency. Close enough for budget purposes, provider-agnostic.

---

## Pass 1: Per-Source Extraction

One LLM call per source, all in parallel (`Promise.all`).

### Output Type

```typescript
interface ExtractedFacts {
  summary: string;                    // 2-3 sentence source summary
  decisions: Decision[];              // what was decided, by whom, when
  openQuestions: OpenQuestion[];      // raised but unresolved
  blockers: Blocker[];                // what's blocking progress
  risks: Risk[];                      // identified risks
  people: PersonMention[];           // who appeared, what role/stance
  timeline: TimelineEvent[];          // significant events in order
  currentStatus: string;             // latest state from this source
}
```

Each sub-type carries attribution: `sourceType`, `url`, `timestamp`, `author`.

### Prompt Strategy

- System prompt defines role + JSON schema
- Includes ticket title/ID for context
- Source-type hint ("This is Jira data" vs "This is GitHub PR data")
- Instruction: "Only extract what's stated. Do not infer or speculate. If ambiguous, put it in openQuestions."

---

## Pass 2: Cross-Source Reconciliation

Single LLM call. All Pass 1 outputs → unified view.

### Output Type

```typescript
interface ReconciliationResult {
  unifiedTimeline: TimelineEvent[];      // merged chronological, dupes removed
  contradictions: Contradiction[];        // where sources disagree
  people: ReconciledPerson[];            // merged identity across sources
  staleness: StalenessFlag[];            // docs/comments that are outdated
  gaps: Gap[];                           // expected info that's missing
  currentState: string;                  // synthesized "what's true right now"
}
```

### Key Behaviors

- **Contradiction detection** — Each carries `severity` (high/medium/low), two conflicting facts with attribution, resolution stating which is current and why (recency usually wins, but LLM reasons about authority)
- **People mapping** — Merges "Sarah Chen" (Jira) + "@sarah" (Slack) + "schen" (GitHub) into canonical `ReconciledPerson` with aggregated role/stance/activity
- **Staleness detection** — If Confluence says X but later Slack decided Y, doc gets a `StalenessFlag`
- **Gaps** — Missing expected info: undefined acceptance criteria, unresolved blockers, mentioned-but-absent people

### Prompt Strategy

- Extracted facts presented as labeled sections (`## Jira Extraction`, `## GitHub Extraction`)
- Instruction: "Your job is to reconcile, not summarize. Find where sources conflict, who the real people are, and what's missing."

---

## Pass 3: Brief Generation

Single LLM call. `ReconciliationResult` + `ExtractedFacts[]` → two output formats.

### Output Type

```typescript
interface GeneratedBrief {
  markdown: string;          // human-readable structured brief
  agentFormat: string;       // compressed <context> block per PRD section 14
}
```

### Markdown Structure (PRD Universal Skeleton)

1. **Summary** — 2-3 sentences, current state not original plan
2. **Key People** — table: name, role, stance, last active
3. **Timeline** — significant events, direction changes highlighted
4. *Optional sections* — Impact & Symptoms, Design Decisions, Acceptance Criteria, etc. (LLM decides)
5. **Open Questions** — who raised it, where, why it matters
6. **Contradictions** — severity badge, what disagrees, which is current
7. **Recommended Reading Order** — top 2-3 links, what to skip

### Agent Format

Compact `<context>` block from PRD section 14. Labels like `[HIGH]`, `STALE`.

### Prompt Strategy

- Full `ReconciliationResult` as structured input
- Brief template with section descriptions and 400-800 word budget
- Two-output instruction with delimiters (`===MARKDOWN===` and `===AGENT===`)
- Optional sections listed with "include only if reconciliation data supports it"
- Source attribution: every fact gets inline source link

---

## Pipeline Orchestrator

Top-level function in `src/pipeline/index.ts`.

```typescript
async function compileBrief(
  payloads: SourcePayload[],
  llm: LlmClient,
  opts?: PipelineOpts
): Promise<PipelineResult>
```

### PipelineResult

```typescript
interface PipelineResult {
  brief: GeneratedBrief;
  reconciliation: ReconciliationResult;
  contradictions: Contradiction[];
  people: ReconciledPerson[];
  tokenUsage: { pass1: number; pass2: number; pass3: number; total: number };
  generationTimeMs: number;
}
```

### PipelineOpts

- `tokenBudget` — preprocessor budget (default 16K)
- `temperature` — LLM temperature (default 0.2 extraction, 0.4 generation)
- `onProgress` — callback for UI status updates ("preprocessing", "extracting:jira", "reconciling", "generating")

### Error Handling (per PRD)

- All Pass 1 extractions fail → throw (critical)
- Some Pass 1 extractions fail → continue with what succeeded, note gaps
- Pass 2 or 3 fails → retry once, then fall back to raw timeline

---

## File Structure

```
src/pipeline/
  llm/
    types.ts          # LlmClient interface, LlmRequest, LlmResult
    claude.ts         # Anthropic SDK implementation
  prompts/
    extraction.ts     # Pass 1 prompt builder + ExtractedFacts schema
    reconciliation.ts # Pass 2 prompt builder + ReconciliationResult schema
    generation.ts     # Pass 3 prompt builder + GeneratedBrief schema
  preprocessor.ts     # deduplicate, sort, budget, truncate
  extraction.ts       # Pass 1 orchestration (parallel LLM calls)
  reconciliation.ts   # Pass 2 orchestration
  generation.ts       # Pass 3 orchestration
  index.ts            # compileBrief() top-level orchestrator
```
