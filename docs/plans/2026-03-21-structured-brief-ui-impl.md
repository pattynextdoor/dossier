# Structured Brief UI Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the markdown-dump brief view with structured JSON output from Pass 3 and custom React components for each section, matching the design prototype.

**Architecture:** Change `GeneratedBrief` to `StructuredBrief` (typed JSON with arrays for people, timeline, questions, etc.). Update the Pass 3 prompt to request JSON. Build section components (`Timeline`, `PersonRow`, `QuestionCard`, etc.) that render from structured data. Add a `briefToMarkdown()` utility for the "Copy Markdown" action.

**Tech Stack:** React 19, TypeScript, Zod 4, Tailwind CSS, react-markdown (for narrative sections only), lucide-react (icons)

**Design doc:** `docs/plans/2026-03-21-structured-brief-ui-design.md`
**Prototype reference:** `prototypes/context-brief-v2.html`
**Design system:** `docs/DESIGN-SYSTEM.md`

---

## Task 1: Add StructuredBrief types to pipeline

**Files:**
- Modify: `src/pipeline/types.ts`

**Step 1: Add the new Zod schemas after the existing `generatedBriefSchema`**

Add these schemas at the end of the "Pass 3" section in `src/pipeline/types.ts`, before the "Pipeline orchestration" section:

```typescript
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
});

export type BriefPerson = z.infer<typeof briefPersonSchema>;

export const briefTimelineEventSchema = z.object({
  date: z.string(),
  description: z.string(),
  sourceType: z.string(),
  url: z.string().optional(),
  quote: z.string().optional(),
  sourceLabel: z.string().optional(),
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
  agentFormat: z.string(),
});

export type StructuredBrief = z.infer<typeof structuredBriefSchema>;
```

**Step 2: Update PipelineResult to use StructuredBrief**

In the `PipelineResult` interface, change:
```typescript
// Old:
brief: GeneratedBrief;
// New:
brief: StructuredBrief;
```

Keep the old `GeneratedBrief` type and schema in the file for now (don't delete — other things may reference it during migration). Just change `PipelineResult`.

**Step 3: Run type-check**

Run: `npx tsc --noEmit`
Expected: Type errors in `generation.ts`, `BriefContent.tsx`, and `ActionBar.tsx` because they still use the old shape. This is expected — we fix them in subsequent tasks.

**Step 4: Commit**

```
git add src/pipeline/types.ts
git commit -m "🏷️ feat(pipeline): add StructuredBrief types for structured brief output"
```

---

## Task 2: Update Pass 3 prompt and generation

**Files:**
- Modify: `src/pipeline/prompts/generation.ts`
- Modify: `src/pipeline/generation.ts`

**Step 1: Rewrite the generation system prompt**

Replace the entire `buildGenerationSystemPrompt()` function in `src/pipeline/prompts/generation.ts`:

```typescript
export function buildGenerationSystemPrompt(): string {
  return `You are a context brief generator for software engineers.

You receive reconciled data about a ticket (unified timeline, contradictions, people, gaps) and produce a structured brief as JSON.

## Output Schema

Return a JSON object with these fields:

### ticketTitle (string)
Short, readable title. Shorten verbose Jira titles. Example: "WebSocket Notification Migration" not "DOSSIER-42: Migrate user notifications from polling to WebSocket-based real-time delivery system".

### summary (string)
2-3 sentences. Current state first, not original plan. May contain **bold** and [links](url) inline markdown.

### currentApproach (string)
1-3 sentences describing what's actively being built/done. May contain **bold** and [links](url) inline markdown. If no distinct approach beyond the summary, return an empty string.

### meta (array of {label, value})
3-5 most useful metadata pairs from the ticket. Examples: Status, Sprint, Reporter, Epic, Priority. Only include what's present in the data.

### keyPeople (array of {name, initials, role, context, activityLevel})
The 3-6 most relevant people. "initials" is 2 uppercase letters (first letter of first + last name). "context" is a single sentence describing their involvement and what they're useful for. "activityLevel" is high/medium/low based on how recently and frequently they appear.

### timeline (array of {date, description, sourceType, url?, quote?, sourceLabel?})
The 5-8 most significant events, chronologically. "date" is ISO date (YYYY-MM-DD). "description" may contain **bold** for emphasis. "sourceType" is one of: jira, github, slack, confluence, granola, linear. "quote" is an optional direct quote from the source. "sourceLabel" is a human-readable source reference like "Slack - #payments-team" or "Jira - PAY-1234".

### openQuestions (array of {question, severity, raisedBy?, attribution?})
Unresolved questions and AI-surfaced insights. "severity" is either "warning" (explicitly raised, unresolved) or "insight" (you inferred this gap or concern from the data). "question" text may contain **bold** for the key point.

### contradictions (array of {severity, description, factA: {claim, source}, factB: {claim, source}, resolution?})
Where sources disagree. Only include if contradictions exist. "severity" is high/medium/low. "resolution" explains which source is current and why, if determinable.

### blockers (array of {description, owner?, sourceType?, url?})
Active blockers and risks. Only include if they exist.

### recommendedReading (array of {title, url, sourceType, why})
Top 2-4 source documents to read, in priority order. "why" is one sentence explaining what you'll learn from this source.

### agentFormat (string)
Compressed format for pasting into AI coding tools. Use this structure:

<context source="Dossier" ticket="TICKET_ID" generated="ISO_DATE">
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

## Rules
- 400-800 words total across summary + currentApproach + all descriptions.
- Omit empty arrays (return [] if no contradictions, blockers, etc.).
- Every description should be concise and actionable.
- Source attribution via URLs where available.
- Return valid JSON only.`;
}
```

The `buildGenerationUserPrompt` function stays the same — it already serializes reconciliation data correctly.

**Step 2: Update generation.ts to use the new schema**

In `src/pipeline/generation.ts`, change the import and schema reference:

```typescript
import type { LlmClient, ReconciliationResult, SourceExtraction, StructuredBrief, PipelineOpts } from './types';
import { structuredBriefSchema } from './types';

export async function generateBrief(
  reconciliation: ReconciliationResult,
  extractions: SourceExtraction[],
  llm: LlmClient,
  ticketTitle: string,
  opts?: Pick<PipelineOpts, 'onProgress'>,
): Promise<{ data: StructuredBrief; tokenUsage: { input: number; output: number } }> {
  opts?.onProgress?.('generating');

  const result = await llm.complete({
    system: buildGenerationSystemPrompt(),
    messages: [
      {
        role: 'user',
        content: buildGenerationUserPrompt(reconciliation, extractions, ticketTitle),
      },
    ],
    schema: structuredBriefSchema,
    temperature: 0.4,
  });

  return {
    data: result.data,
    tokenUsage: result.tokenUsage,
  };
}
```

**Step 3: Run type-check**

Run: `npx tsc --noEmit`
Expected: Errors in `BriefContent.tsx` and `ActionBar.tsx` only (they still reference `brief.markdown`). Pipeline-side should be clean.

**Step 4: Commit**

```
git add src/pipeline/prompts/generation.ts src/pipeline/generation.ts
git commit -m "✨ feat(pipeline): update Pass 3 to output StructuredBrief JSON"
```

---

## Task 3: Create briefToMarkdown utility

This utility converts `StructuredBrief` to markdown for the "Copy Markdown" action, replacing the old `brief.markdown` field.

**Files:**
- Create: `src/lib/brief-markdown.ts`

**Step 1: Write the utility**

```typescript
import type { StructuredBrief } from '@/pipeline/types';

/**
 * Convert a StructuredBrief to human-readable markdown.
 * Used by the "Copy Markdown" action — generates the same quality
 * as the old LLM-produced markdown, but from structured data.
 */
export function briefToMarkdown(brief: StructuredBrief, ticketId: string): string {
  const lines: string[] = [];

  // Title
  lines.push(`# ${ticketId}: ${brief.ticketTitle}`);
  lines.push('');

  // Meta
  if (brief.meta.length > 0) {
    lines.push(brief.meta.map((m) => `**${m.label}:** ${m.value}`).join(' | '));
    lines.push('');
  }

  // Summary
  lines.push('## Summary');
  lines.push('');
  lines.push(brief.summary);
  lines.push('');

  // Current Approach
  if (brief.currentApproach) {
    lines.push('## Current Approach');
    lines.push('');
    lines.push(brief.currentApproach);
    lines.push('');
  }

  // Timeline
  if (brief.timeline.length > 0) {
    lines.push(`## Timeline`);
    lines.push('');
    for (const event of brief.timeline) {
      const url = event.url ? ` [${event.sourceLabel ?? event.sourceType}](${event.url})` : '';
      lines.push(`- **${event.date}:** ${event.description}${url}`);
      if (event.quote) {
        lines.push(`  > ${event.quote}`);
      }
    }
    lines.push('');
  }

  // Key People
  if (brief.keyPeople.length > 0) {
    lines.push('## Key People');
    lines.push('');
    for (const person of brief.keyPeople) {
      lines.push(`- **${person.name}** (${person.role}) — ${person.context}`);
    }
    lines.push('');
  }

  // Open Questions
  if (brief.openQuestions.length > 0) {
    lines.push('## Open Questions');
    lines.push('');
    for (const q of brief.openQuestions) {
      const badge = q.severity === 'warning' ? '[UNRESOLVED]' : '[INSIGHT]';
      lines.push(`- ${badge} ${q.question}`);
    }
    lines.push('');
  }

  // Contradictions
  if (brief.contradictions.length > 0) {
    lines.push('## Contradictions');
    lines.push('');
    for (const c of brief.contradictions) {
      lines.push(`- [${c.severity.toUpperCase()}] ${c.description}`);
      lines.push(`  - ${c.factA.source}: "${c.factA.claim}"`);
      lines.push(`  - ${c.factB.source}: "${c.factB.claim}"`);
      if (c.resolution) {
        lines.push(`  - Resolution: ${c.resolution}`);
      }
    }
    lines.push('');
  }

  // Blockers
  if (brief.blockers.length > 0) {
    lines.push('## Blockers & Risks');
    lines.push('');
    for (const b of brief.blockers) {
      const owner = b.owner ? ` (${b.owner})` : '';
      lines.push(`- ${b.description}${owner}`);
    }
    lines.push('');
  }

  // Recommended Reading
  if (brief.recommendedReading.length > 0) {
    lines.push('## Recommended Reading');
    lines.push('');
    for (const r of brief.recommendedReading) {
      lines.push(`1. [${r.title}](${r.url}) — ${r.why}`);
    }
    lines.push('');
  }

  return lines.join('\n').trim();
}
```

**Step 2: Run type-check**

Run: `npx tsc --noEmit`
Expected: Still errors in UI files (not fixed yet). This file should be clean.

**Step 3: Commit**

```
git add src/lib/brief-markdown.ts
git commit -m "✨ feat(brief): add briefToMarkdown utility for copy action"
```

---

## Task 4: Create brief section components

Build all the section-level components in `src/components/brief/`. These are pure presentational components — they take typed props and render styled HTML matching the design system and prototype.

**Files:**
- Create: `src/components/brief/Divider.tsx`
- Create: `src/components/brief/SectionLabel.tsx`
- Create: `src/components/brief/BriefHeader.tsx`
- Create: `src/components/brief/Timeline.tsx`
- Create: `src/components/brief/PersonRow.tsx`
- Create: `src/components/brief/QuestionCard.tsx`
- Create: `src/components/brief/ContradictionCard.tsx`
- Create: `src/components/brief/BlockerRow.tsx`
- Create: `src/components/brief/ReadingRow.tsx`
- Create: `src/components/brief/SectionNav.tsx`
- Create: `src/components/brief/index.ts`

**Reference files:**
- `prototypes/context-brief-v2.html` — gold standard for all visual specs
- `docs/DESIGN-SYSTEM.md` — color tokens, typography, spacing
- `src/index.css` — CSS custom property names (note: uses `--ds-primary` not `--primary`)

**Important CSS token mapping:** The prototype uses `--primary`, `--body`, etc. but the app's `index.css` uses `--ds-primary`, `--body`, `--ds-secondary`, `--ds-tertiary`, `--ds-border`. Use the `--ds-` prefixed versions.

**Step 1: Create the directory**

Run: `mkdir -p src/components/brief`

**Step 2: Create Divider.tsx**

```tsx
export function Divider() {
  return (
    <div
      style={{
        width: '100%',
        height: '1px',
        background: 'var(--ds-border)',
        margin: '28px 0',
      }}
    />
  );
}
```

**Step 3: Create SectionLabel.tsx**

```tsx
interface SectionLabelProps {
  children: React.ReactNode;
  count?: string;
  id?: string;
}

export function SectionLabel({ children, count, id }: SectionLabelProps) {
  return (
    <div
      id={id}
      style={{
        fontSize: '13px',
        fontWeight: 600,
        textTransform: 'uppercase',
        letterSpacing: '0.1em',
        color: 'var(--ds-tertiary)',
        marginBottom: '16px',
      }}
    >
      {children}
      {count && (
        <span
          style={{
            fontWeight: 400,
            fontSize: '11px',
            letterSpacing: '0',
            textTransform: 'none',
            marginLeft: '8px',
            fontFamily: 'var(--font-mono)',
          }}
        >
          {count}
        </span>
      )}
    </div>
  );
}
```

**Step 4: Create BriefHeader.tsx**

```tsx
import { SourceBadge, getSourceColor } from '../SourceBadge';
import type { BriefMeta } from '@/pipeline/types';
import type { SourceType } from '@/types/sources';

const SOURCE_NAMES: Record<string, string> = {
  jira: 'Jira',
  github: 'GitHub',
  slack: 'Slack',
  confluence: 'Confluence',
  granola: 'Granola',
  linear: 'Linear',
};

interface BriefHeaderProps {
  ticketId: string;
  ticketTitle: string;
  meta: BriefMeta[];
  sourcesUsed: SourceType[];
  generatedAt: string;
  tokenCount: number;
  generationTimeSec: number;
}

function formatTimeAgo(isoDate: string): string {
  const diff = Date.now() - new Date(isoDate).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function BriefHeader({
  ticketId,
  ticketTitle,
  meta,
  sourcesUsed,
  generatedAt,
  tokenCount,
  generationTimeSec,
}: BriefHeaderProps) {
  return (
    <div className="flex flex-col gap-3">
      {/* Generation bar */}
      <div
        className="flex items-center gap-2"
        style={{
          fontSize: '11px',
          fontFamily: 'var(--font-mono)',
          color: 'var(--ds-tertiary)',
          marginBottom: '12px',
        }}
      >
        <span
          style={{
            width: '5px',
            height: '5px',
            borderRadius: '50%',
            background: 'var(--success)',
            display: 'inline-block',
          }}
        />
        <span>Generated {formatTimeAgo(generatedAt)}</span>
        <span style={{ margin: '0 2px' }}>·</span>
        <span>{tokenCount.toLocaleString()} tokens</span>
        <span style={{ margin: '0 2px' }}>·</span>
        <span>{generationTimeSec.toFixed(1)}s</span>
        <div className="ml-auto flex gap-1.5">
          {sourcesUsed.map((src) => (
            <span key={src} style={{ color: getSourceColor(src), fontSize: '10px' }}>
              ✓
            </span>
          ))}
        </div>
      </div>

      {/* Ticket badge */}
      <div
        className="inline-flex items-center gap-1.5"
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: '13px',
          fontWeight: 500,
          color: 'var(--jira)',
        }}
      >
        <span
          style={{
            width: '7px',
            height: '7px',
            background: 'var(--jira)',
            borderRadius: '2px',
            opacity: 0.6,
          }}
        />
        {ticketId}
      </div>

      {/* Title */}
      <h1
        style={{
          fontSize: '28px',
          fontWeight: 600,
          letterSpacing: '-0.04em',
          lineHeight: 1.15,
          color: 'var(--ds-primary)',
          marginBottom: '4px',
        }}
      >
        {ticketTitle}
      </h1>

      {/* Meta chips */}
      {meta.length > 0 && (
        <div className="flex flex-wrap gap-1.5" style={{ marginBottom: '4px' }}>
          {meta.map((m) => (
            <span
              key={m.label}
              className="inline-flex items-center gap-1"
              style={{ fontSize: '12px', marginRight: '14px', padding: '3px 0' }}
            >
              <span style={{ color: 'var(--ds-tertiary)' }}>{m.label}</span>{' '}
              {m.label === 'Status' ? (
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    padding: '2px 6px',
                    borderRadius: '3px',
                    background: 'rgba(76, 154, 255, 0.08)',
                    color: 'var(--jira)',
                  }}
                >
                  {m.value}
                </span>
              ) : (
                <span style={{ color: 'var(--ds-secondary)' }}>{m.value}</span>
              )}
            </span>
          ))}
        </div>
      )}

      {/* Source badges */}
      <div className="flex items-center gap-2 flex-wrap">
        {sourcesUsed.map((src) => (
          <SourceBadge
            key={src}
            name={SOURCE_NAMES[src] ?? src}
            color={getSourceColor(src)}
            status="done"
          />
        ))}
      </div>
    </div>
  );
}
```

**Step 5: Create Timeline.tsx**

```tsx
import ReactMarkdown from 'react-markdown';
import type { BriefTimelineEvent } from '@/pipeline/types';

const SOURCE_ICONS: Record<string, { icon: string; className: string }> = {
  jira: { icon: '◆', className: 'jira' },
  github: { icon: '⑂', className: 'github' },
  slack: { icon: '#', className: 'slack' },
  confluence: { icon: '◇', className: 'confluence' },
  granola: { icon: '●', className: 'granola' },
  linear: { icon: '◆', className: 'linear' },
};

function getSourceIconColor(sourceType: string): string {
  const colors: Record<string, string> = {
    jira: 'var(--jira)',
    github: 'var(--github)',
    slack: 'var(--slack)',
    confluence: 'var(--confluence)',
    granola: 'var(--granola)',
    linear: 'var(--linear)',
  };
  return colors[sourceType] ?? 'var(--ds-secondary)';
}

function formatDate(isoDate: string): string {
  const d = new Date(isoDate);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

interface TimelineProps {
  events: BriefTimelineEvent[];
}

export function Timeline({ events }: TimelineProps) {
  const iconInfo = (sourceType: string) =>
    SOURCE_ICONS[sourceType] ?? { icon: '•', className: '' };

  return (
    <div className="relative">
      {/* Vertical line */}
      <div
        style={{
          position: 'absolute',
          left: '7px',
          top: '8px',
          bottom: '8px',
          width: '1px',
          background: 'var(--ds-border)',
        }}
      />

      {events.map((event, i) => (
        <div
          key={i}
          className="relative"
          style={{
            paddingLeft: '32px',
            paddingBottom: i === events.length - 1 ? 0 : '24px',
          }}
        >
          {/* Source icon */}
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: '2px',
              width: '15px',
              height: '15px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '9px',
              background: 'var(--bg)',
              zIndex: 1,
              borderRadius: '3px',
              color: getSourceIconColor(event.sourceType),
            }}
          >
            {iconInfo(event.sourceType).icon}
          </div>

          <div>
            {/* Date */}
            <div
              style={{
                fontSize: '11px',
                color: 'var(--ds-tertiary)',
                fontFamily: 'var(--font-mono)',
                marginBottom: '4px',
              }}
            >
              {formatDate(event.date)}
            </div>

            {/* Description — supports inline markdown bold */}
            <div
              className="brief-tl-text"
              style={{ fontSize: '13px', color: 'var(--body)', lineHeight: 1.55 }}
            >
              <ReactMarkdown
                components={{
                  p: ({ children }) => <span>{children}</span>,
                  strong: ({ children }) => (
                    <strong style={{ color: 'var(--ds-primary)', fontWeight: 500 }}>
                      {children}
                    </strong>
                  ),
                  a: ({ href, children }) => (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: 'var(--jira)', textDecoration: 'underline', textUnderlineOffset: '2px' }}
                    >
                      {children}
                    </a>
                  ),
                }}
              >
                {event.description}
              </ReactMarkdown>
            </div>

            {/* Quote */}
            {event.quote && (
              <div
                style={{
                  marginTop: '8px',
                  padding: '8px 12px',
                  background: 'var(--card-bg)',
                  borderLeft: '2px solid var(--ds-border)',
                  borderRadius: '0 4px 4px 0',
                  fontSize: '13px',
                  color: 'var(--ds-secondary)',
                  fontStyle: 'italic',
                  lineHeight: 1.5,
                }}
              >
                "{event.quote}"
              </div>
            )}

            {/* Source attribution */}
            {event.sourceLabel && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '11px',
                  color: 'var(--ds-tertiary)',
                  marginTop: '6px',
                  cursor: event.url ? 'pointer' : 'default',
                }}
              >
                {event.url ? (
                  <a
                    href={event.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-[var(--ds-secondary)]"
                    style={{ color: 'var(--ds-tertiary)', textDecoration: 'none' }}
                  >
                    {event.sourceLabel} →
                  </a>
                ) : (
                  <span>{event.sourceLabel}</span>
                )}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
```

**Step 6: Create PersonRow.tsx**

```tsx
import type { BriefPerson } from '@/pipeline/types';

interface PersonRowProps {
  person: BriefPerson;
}

export function PersonRow({ person }: PersonRowProps) {
  return (
    <div
      className="flex items-start gap-2.5 rounded-md transition-colors"
      style={{
        padding: '10px 8px',
        margin: '0 -8px',
        cursor: 'default',
      }}
      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--surface-hover)')}
      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
    >
      {/* Avatar */}
      <div
        className="flex items-center justify-center shrink-0"
        style={{
          width: '28px',
          height: '28px',
          borderRadius: '50%',
          fontSize: '11px',
          fontWeight: 600,
          background: '#111318',
          color: 'var(--ds-secondary)',
          marginTop: '1px',
        }}
      >
        {person.initials}
      </div>

      <div>
        <div style={{ fontSize: '14px', fontWeight: 500, color: 'var(--ds-primary)' }}>
          {person.name}
        </div>
        <div style={{ fontSize: '13px', color: 'var(--ds-secondary)', marginTop: '1px' }}>
          {person.role}
        </div>
        <div style={{ fontSize: '12px', color: 'var(--ds-tertiary)', marginTop: '2px' }}>
          {person.context}
        </div>
      </div>
    </div>
  );
}
```

**Step 7: Create QuestionCard.tsx**

```tsx
import ReactMarkdown from 'react-markdown';
import type { BriefQuestion } from '@/pipeline/types';

interface QuestionCardProps {
  question: BriefQuestion;
}

export function QuestionCard({ question }: QuestionCardProps) {
  const isWarning = question.severity === 'warning';

  return (
    <div
      className="flex gap-2 items-start rounded-md"
      style={{
        padding: '10px 12px',
        marginBottom: '6px',
        background: isWarning ? 'rgba(251, 191, 36, 0.03)' : 'rgba(167, 139, 250, 0.03)',
        border: `1px solid ${isWarning ? 'rgba(251, 191, 36, 0.08)' : 'rgba(167, 139, 250, 0.08)'}`,
      }}
    >
      <span
        className="shrink-0"
        style={{
          marginTop: '1px',
          fontSize: '12px',
          width: '16px',
          textAlign: 'center',
          color: isWarning ? 'var(--warning)' : 'var(--insight)',
        }}
      >
        {isWarning ? '▲' : '◈'}
      </span>
      <span style={{ fontSize: '13px', color: 'var(--body)', lineHeight: 1.55 }}>
        <ReactMarkdown
          components={{
            p: ({ children }) => <span>{children}</span>,
            strong: ({ children }) => (
              <strong style={{ color: 'var(--ds-primary)', fontWeight: 500 }}>
                {children}
              </strong>
            ),
          }}
        >
          {question.question}
        </ReactMarkdown>
      </span>
    </div>
  );
}
```

**Step 8: Create ContradictionCard.tsx**

```tsx
import type { BriefContradiction } from '@/pipeline/types';

interface ContradictionCardProps {
  contradiction: BriefContradiction;
}

const SEVERITY_COLORS: Record<string, string> = {
  high: '#ef4444',
  medium: 'var(--warning)',
  low: 'var(--ds-tertiary)',
};

export function ContradictionCard({ contradiction }: ContradictionCardProps) {
  const color = SEVERITY_COLORS[contradiction.severity] ?? 'var(--ds-tertiary)';

  return (
    <div
      className="rounded-md"
      style={{
        padding: '10px 12px',
        marginBottom: '6px',
        background: 'var(--card-bg)',
        border: '1px solid var(--ds-border)',
      }}
    >
      {/* Severity + description */}
      <div className="flex items-baseline gap-2" style={{ marginBottom: '8px' }}>
        <span
          style={{
            fontSize: '10px',
            fontWeight: 600,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            padding: '2px 6px',
            borderRadius: '3px',
            background: `${color}15`,
            color,
          }}
        >
          {contradiction.severity}
        </span>
        <span style={{ fontSize: '13px', color: 'var(--body)', lineHeight: 1.55 }}>
          {contradiction.description}
        </span>
      </div>

      {/* Fact A */}
      <div style={{ fontSize: '12px', color: 'var(--ds-secondary)', marginBottom: '4px', paddingLeft: '8px' }}>
        <span style={{ color: 'var(--ds-tertiary)' }}>{contradiction.factA.source}:</span>{' '}
        "{contradiction.factA.claim}"
      </div>

      {/* Fact B */}
      <div style={{ fontSize: '12px', color: 'var(--ds-secondary)', marginBottom: contradiction.resolution ? '8px' : '0', paddingLeft: '8px' }}>
        <span style={{ color: 'var(--ds-tertiary)' }}>{contradiction.factB.source}:</span>{' '}
        "{contradiction.factB.claim}"
      </div>

      {/* Resolution */}
      {contradiction.resolution && (
        <div style={{ fontSize: '12px', color: 'var(--ds-tertiary)', fontStyle: 'italic', paddingLeft: '8px' }}>
          Resolution: {contradiction.resolution}
        </div>
      )}
    </div>
  );
}
```

**Step 9: Create BlockerRow.tsx**

```tsx
import type { BriefBlocker } from '@/pipeline/types';

interface BlockerRowProps {
  blocker: BriefBlocker;
}

export function BlockerRow({ blocker }: BlockerRowProps) {
  return (
    <div
      className="flex items-start gap-2 rounded-md"
      style={{ padding: '8px', margin: '0 -8px' }}
    >
      <span style={{ color: '#ef4444', fontSize: '12px', marginTop: '2px', flexShrink: 0 }}>●</span>
      <div>
        <div style={{ fontSize: '13px', color: 'var(--body)', lineHeight: 1.55 }}>
          {blocker.description}
        </div>
        {blocker.owner && (
          <div style={{ fontSize: '12px', color: 'var(--ds-tertiary)', marginTop: '2px' }}>
            Owner: {blocker.owner}
          </div>
        )}
      </div>
    </div>
  );
}
```

**Step 10: Create ReadingRow.tsx**

```tsx
import type { BriefReadingItem } from '@/pipeline/types';

const SOURCE_ICONS: Record<string, string> = {
  jira: '◆',
  github: '⑂',
  slack: '#',
  confluence: '◇',
  granola: '●',
  linear: '◆',
};

function getSourceIconColor(sourceType: string): string {
  const colors: Record<string, string> = {
    jira: 'var(--jira)',
    github: 'var(--github)',
    slack: 'var(--slack)',
    confluence: 'var(--confluence)',
    granola: 'var(--granola)',
    linear: 'var(--linear)',
  };
  return colors[sourceType] ?? 'var(--ds-secondary)';
}

interface ReadingRowProps {
  item: BriefReadingItem;
  index: number;
}

export function ReadingRow({ item, index }: ReadingRowProps) {
  return (
    <a
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-start gap-2.5 rounded-md no-underline transition-colors"
      style={{
        padding: '10px 8px',
        margin: '0 -8px',
        textDecoration: 'none',
        cursor: 'pointer',
      }}
      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--surface-hover)')}
      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
    >
      {/* Source icon */}
      <span
        className="shrink-0 flex items-center justify-center"
        style={{
          width: '18px',
          height: '18px',
          fontSize: '14px',
          marginTop: '1px',
          color: getSourceIconColor(item.sourceType),
        }}
      >
        {SOURCE_ICONS[item.sourceType] ?? '•'}
      </span>

      <div className="min-w-0">
        <div style={{ fontSize: '14px', fontWeight: 500, color: 'var(--ds-primary)' }}>
          {index + 1}. {item.title}
        </div>
        <div style={{ fontSize: '13px', color: 'var(--ds-secondary)', marginTop: '2px' }}>
          {item.why}
        </div>
      </div>
    </a>
  );
}
```

**Step 11: Create SectionNav.tsx**

```tsx
import { useState, useEffect } from 'react';

interface NavSection {
  id: string;
  label: string;
}

interface SectionNavProps {
  sections: NavSection[];
}

export function SectionNav({ sections }: SectionNavProps) {
  const [activeId, setActiveId] = useState<string>(sections[0]?.id ?? '');

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        // Find the first visible section
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
            break;
          }
        }
      },
      { rootMargin: '-80px 0px -60% 0px', threshold: 0 },
    );

    for (const section of sections) {
      const el = document.getElementById(section.id);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [sections]);

  const handleClick = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <nav
      className="hidden xl:flex flex-col gap-1 fixed"
      style={{
        top: '80px',
        left: 'max(16px, calc(50% - 480px))',
        width: '120px',
      }}
    >
      {sections.map((section) => (
        <button
          key={section.id}
          onClick={() => handleClick(section.id)}
          className="text-left transition-colors"
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: '4px 8px',
            borderRadius: '4px',
            fontSize: '11px',
            fontWeight: activeId === section.id ? 500 : 400,
            color: activeId === section.id ? 'var(--ds-primary)' : 'var(--ds-tertiary)',
          }}
        >
          {section.label}
        </button>
      ))}
    </nav>
  );
}
```

**Step 12: Create the barrel export**

Create `src/components/brief/index.ts`:

```typescript
export { Divider } from './Divider';
export { SectionLabel } from './SectionLabel';
export { BriefHeader } from './BriefHeader';
export { Timeline } from './Timeline';
export { PersonRow } from './PersonRow';
export { QuestionCard } from './QuestionCard';
export { ContradictionCard } from './ContradictionCard';
export { BlockerRow } from './BlockerRow';
export { ReadingRow } from './ReadingRow';
export { SectionNav } from './SectionNav';
```

**Step 13: Run type-check**

Run: `npx tsc --noEmit`
Expected: All new components should compile cleanly. Still errors in old `BriefContent.tsx` and `ActionBar.tsx`.

**Step 14: Commit**

```
git add src/components/brief/
git commit -m "✨ feat(ui): add brief section components matching design system"
```

---

## Task 5: Rewrite BriefContent to use structured components

**Files:**
- Modify: `src/components/BriefContent.tsx`

**Step 1: Rewrite the file**

Replace the entire contents of `src/components/BriefContent.tsx`:

```tsx
import { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import type { PipelineResult, StructuredBrief } from '@/pipeline/types';
import type { SourceType } from '@/types/sources';
import {
  Divider,
  SectionLabel,
  BriefHeader,
  Timeline,
  PersonRow,
  QuestionCard,
  ContradictionCard,
  BlockerRow,
  ReadingRow,
  SectionNav,
} from './brief';

interface BriefContentProps {
  ticketId: string;
  result: PipelineResult;
}

/** Inline markdown renderer for narrative sections (summary, currentApproach). */
function NarrativeSection({ text }: { text: string }) {
  return (
    <div style={{ fontSize: '14px', color: 'var(--body)', lineHeight: 1.75 }}>
      <ReactMarkdown
        components={{
          p: ({ children }) => <p style={{ margin: '8px 0' }}>{children}</p>,
          strong: ({ children }) => (
            <strong style={{ color: 'var(--ds-primary)', fontWeight: 500 }}>{children}</strong>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: 'var(--jira)',
                textDecoration: 'underline',
                textUnderlineOffset: '2px',
              }}
            >
              {children}
            </a>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

export function BriefContent({ ticketId, result }: BriefContentProps) {
  const brief: StructuredBrief = result.brief;
  const sourcesUsed = result.extractions.map((e) => e.sourceType);
  const generatedAt = new Date().toISOString();

  // Build nav sections based on what data exists
  const navSections = useMemo(() => {
    const sections: { id: string; label: string }[] = [
      { id: 'section-summary', label: 'Summary' },
    ];
    if (brief.timeline.length > 0)
      sections.push({ id: 'section-timeline', label: 'Timeline' });
    if (brief.keyPeople.length > 0)
      sections.push({ id: 'section-people', label: 'People' });
    if (brief.openQuestions.length > 0)
      sections.push({ id: 'section-questions', label: 'Questions' });
    if (brief.contradictions.length > 0)
      sections.push({ id: 'section-contradictions', label: 'Contradictions' });
    if (brief.blockers.length > 0)
      sections.push({ id: 'section-blockers', label: 'Blockers' });
    if (brief.recommendedReading.length > 0)
      sections.push({ id: 'section-reading', label: 'Reading' });
    return sections;
  }, [brief]);

  return (
    <>
      <SectionNav sections={navSections} />

      <div className="flex flex-col">
        {/* Header */}
        <BriefHeader
          ticketId={ticketId}
          ticketTitle={brief.ticketTitle}
          meta={brief.meta}
          sourcesUsed={sourcesUsed as SourceType[]}
          generatedAt={generatedAt}
          tokenCount={result.tokenUsage.total}
          generationTimeSec={result.generationTimeMs / 1000}
        />

        <Divider />

        {/* Summary */}
        <SectionLabel id="section-summary">Summary</SectionLabel>
        <NarrativeSection text={brief.summary} />

        {/* Current Approach (if present) */}
        {brief.currentApproach && (
          <>
            <div style={{ marginTop: '16px' }}>
              <NarrativeSection text={brief.currentApproach} />
            </div>
          </>
        )}

        {/* Timeline */}
        {brief.timeline.length > 0 && (
          <>
            <Divider />
            <SectionLabel id="section-timeline" count={`${brief.timeline.length} events`}>
              Decision Trail
            </SectionLabel>
            <Timeline events={brief.timeline} />
          </>
        )}

        {/* Key People */}
        {brief.keyPeople.length > 0 && (
          <>
            <Divider />
            <SectionLabel id="section-people" count={`${brief.keyPeople.length}`}>
              Key People
            </SectionLabel>
            {brief.keyPeople.map((person) => (
              <PersonRow key={person.name} person={person} />
            ))}
          </>
        )}

        {/* Open Questions */}
        {brief.openQuestions.length > 0 && (
          <>
            <Divider />
            <SectionLabel
              id="section-questions"
              count={`${brief.openQuestions.length} ${brief.openQuestions.length === 1 ? 'gap' : 'gaps'}`}
            >
              Open Questions
            </SectionLabel>
            {brief.openQuestions.map((q, i) => (
              <QuestionCard key={i} question={q} />
            ))}
          </>
        )}

        {/* Contradictions */}
        {brief.contradictions.length > 0 && (
          <>
            <Divider />
            <SectionLabel id="section-contradictions" count={`${brief.contradictions.length}`}>
              Contradictions
            </SectionLabel>
            {brief.contradictions.map((c, i) => (
              <ContradictionCard key={i} contradiction={c} />
            ))}
          </>
        )}

        {/* Blockers & Risks */}
        {brief.blockers.length > 0 && (
          <>
            <Divider />
            <SectionLabel id="section-blockers" count={`${brief.blockers.length}`}>
              Blockers & Risks
            </SectionLabel>
            {brief.blockers.map((b, i) => (
              <BlockerRow key={i} blocker={b} />
            ))}
          </>
        )}

        {/* Recommended Reading */}
        {brief.recommendedReading.length > 0 && (
          <>
            <Divider />
            <SectionLabel id="section-reading" count={`${brief.recommendedReading.length}`}>
              Recommended Reading
            </SectionLabel>
            {brief.recommendedReading.map((item, i) => (
              <ReadingRow key={i} item={item} index={i} />
            ))}
          </>
        )}
      </div>
    </>
  );
}
```

**Step 2: Run type-check**

Run: `npx tsc --noEmit`
Expected: `BriefContent.tsx` should be clean. Only `ActionBar.tsx` may still have an issue with `brief.markdown` reference.

**Step 3: Commit**

```
git add src/components/BriefContent.tsx
git commit -m "✨ feat(ui): rewrite BriefContent to render structured brief sections"
```

---

## Task 6: Update ActionBar to use briefToMarkdown

**Files:**
- Modify: `src/components/ActionBar.tsx`

**Step 1: Update the copy handler**

Change the import and `copyMarkdown` callback:

```typescript
// Add import at top:
import { briefToMarkdown } from '@/lib/brief-markdown';

// In the component, add ticketId prop:
interface ActionBarProps {
  onCompile: () => void;
  onRegenerate?: () => void;
  briefResult?: PipelineResult | null;
  ticketId?: string;
}

// Update copyMarkdown:
const copyMarkdown = useCallback(async () => {
  if (!briefResult || !ticketId) return;
  const md = briefToMarkdown(briefResult.brief, ticketId);
  await navigator.clipboard.writeText(md);
  setToast("Markdown copied");
}, [briefResult, ticketId]);
```

**Step 2: Update BriefView to pass ticketId to ActionBar**

In `src/components/BriefView.tsx`, update the ActionBar calls that have `briefResult` to also pass `ticketId`:

```tsx
<ActionBar onCompile={onCompile} onRegenerate={retry} briefResult={result} ticketId={ticketId} />
```

And for ActionBar calls without briefResult, add `ticketId`:

```tsx
<ActionBar onCompile={onCompile} ticketId={ticketId} />
```

**Step 3: Run type-check**

Run: `npx tsc --noEmit`
Expected: Clean — no more errors.

**Step 4: Commit**

```
git add src/components/ActionBar.tsx src/components/BriefView.tsx
git commit -m "♻️ refactor(ui): update ActionBar to generate markdown from structured brief"
```

---

## Task 7: Verify build and visual check

**Step 1: Run full type-check**

Run: `npx tsc --noEmit`
Expected: Zero errors.

**Step 2: Run dev build**

Run: `npm run dev` (or `npm run tauri dev` if that's the dev command)
Check: App compiles and starts without errors.

**Step 3: Test with demo data**

1. Open the app
2. Click "try with sample data" or navigate to the DOSSIER-42 demo
3. Wait for the brief to compile
4. Verify the structured sections render (header with title/meta, timeline with icons, person rows with avatars, question cards)
5. Test "Copy Markdown" — paste somewhere and verify it's well-formatted
6. Test "Copy for Agent" — verify it still works

**Step 4: Commit any fixes**

If any visual or type issues found during testing, fix and commit:

```
git commit -m "🐛 fix(ui): address visual issues from structured brief rendering"
```

---

## Execution Notes

- Tasks 1-3 are pipeline changes (types, prompt, utility). Tasks 4-6 are UI changes. Task 7 is verification.
- Tasks can be committed independently — each leaves the codebase in a compiling state (with expected errors in downstream files that get fixed in later tasks).
- The demo scenario doesn't need changes — it uses the real pipeline which will now produce `StructuredBrief` output from the updated Pass 3 prompt.
- If the LLM produces unexpected output shapes during demo testing (Task 7), the Zod validation will catch it and the auto-retry mechanism will attempt self-correction. If it persists, adjust the prompt wording in `src/pipeline/prompts/generation.ts`.
