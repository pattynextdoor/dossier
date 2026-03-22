# Structured Brief UI Redesign

**Date:** 2026-03-21
**Status:** Approved
**Scope:** Replace markdown-dump brief view with structured components rendered from typed JSON output

---

## Problem

The brief view renders `result.brief.markdown` through `ReactMarkdown` with generic styling. The output looks like a README, not a product. The design system and prototype (`prototypes/context-brief-v2.html`) spec custom components for every section (person rows with avatars, vertical timeline with source-colored icons, open question cards with warning/insight tinting, meta chips, code rows), but none of these exist as React components. The LLM outputs flat markdown and the UI has no structured data to render against.

## Solution

Change Pass 3 (generation) to output structured JSON instead of markdown. The UI renders each section with its own designed component. The LLM retains editorial judgment (curating which people/events matter, writing context descriptions) but outputs typed data the UI can render.

---

## 1. New Types

### `StructuredBrief` (replaces `GeneratedBrief`)

```typescript
interface StructuredBrief {
  // Narrative sections (LLM writes as prose, may contain **bold** and [links](url))
  summary: string;
  currentApproach: string;

  // Structured sections (LLM curates from reconciliation data)
  keyPeople: BriefPerson[];
  timeline: BriefTimelineEvent[];
  openQuestions: BriefQuestion[];
  contradictions: BriefContradiction[];
  blockers: BriefBlocker[];
  recommendedReading: BriefReadingItem[];

  // Metadata (LLM curates from ticket + extraction data)
  ticketTitle: string;
  meta: BriefMeta[];

  // Agent format (unchanged)
  agentFormat: string;
}

interface BriefPerson {
  name: string;
  initials: string;       // e.g. "MR" for Marcus Rivera
  role: string;           // e.g. "Developer/Assignee"
  context: string;        // e.g. "Built WebSocket server, shared retry pattern"
  activityLevel: 'high' | 'medium' | 'low';
}

interface BriefTimelineEvent {
  date: string;           // e.g. "2026-03-07" (ISO date, no time)
  description: string;    // plain text, may contain **bold**
  sourceType: string;     // 'jira' | 'github' | 'slack' | 'confluence' | 'granola'
  url?: string;           // link to original source
  quote?: string;         // optional direct quote
  sourceLabel?: string;   // e.g. "Slack - #payments-team" or "Jira - PAY-1234"
}

interface BriefQuestion {
  question: string;       // the question text
  severity: 'warning' | 'insight';  // warning = unresolved gap, insight = AI-surfaced
  raisedBy?: string;      // person or source that raised it
  attribution?: string;   // source link
}

interface BriefContradiction {
  severity: 'high' | 'medium' | 'low';
  description: string;
  factA: { claim: string; source: string };
  factB: { claim: string; source: string };
  resolution?: string;    // which source is current and why
}

interface BriefBlocker {
  description: string;
  owner?: string;
  sourceType?: string;
  url?: string;
}

interface BriefReadingItem {
  title: string;
  url: string;
  sourceType: string;
  why: string;            // one-line reason to read this
}

interface BriefMeta {
  label: string;          // e.g. "Status", "Sprint", "Reporter"
  value: string;          // e.g. "In Progress", "Sprint 4", "Sarah Chen"
}
```

### Backward compatibility

`GeneratedBrief.markdown` is still used by:
- "Copy Markdown" action: Generate markdown from structured data at copy time (simple template)
- `agentFormat`: Stays as a string field on `StructuredBrief`

No breaking changes to Pass 1 or Pass 2 types.

---

## 2. Component Architecture

```
BriefView
└── BriefContent
    ├── BriefHeader          — ticket badge, title (28px/-0.04em), meta chips, source badges
    ├── Divider
    ├── SectionLabel          — "SUMMARY"
    ├── BriefSummary          — ReactMarkdown for narrative prose
    ├── Divider
    ├── SectionLabel          — "DECISION TRAIL  {n} events"
    ├── Timeline              — vertical line, source-colored icons, dates, quotes
    ├── Divider
    ├── SectionLabel          — "KEY PEOPLE  {n}"
    ├── PersonRow[]           — avatar initials, name, role, context
    ├── Divider
    ├── SectionLabel          — "OPEN QUESTIONS  {n} gaps"
    ├── QuestionCard[]        — warning (amber) or insight (purple) tinted cards
    ├── Divider  (only if contradictions exist)
    ├── SectionLabel          — "CONTRADICTIONS"
    ├── ContradictionCard[]   — severity badge, factA vs factB, resolution
    ├── Divider  (only if blockers exist)
    ├── SectionLabel          — "BLOCKERS & RISKS"
    ├── BlockerRow[]
    ├── Divider
    ├── SectionLabel          — "RECOMMENDED READING"
    └── ReadingRow[]          — source icon, title, why-read-this line
```

### Rules

- Sections with zero items don't render (no empty state)
- `summary` and `currentApproach` render through `ReactMarkdown` (they contain inline bold/links)
- All other sections render with custom components using design system tokens
- All components are in `src/components/brief/`

### Section Nav

- Sticky left-side nav on viewports > 1024px
- Lists section labels, highlights current section via IntersectionObserver
- Smooth-scroll on click
- Collapses away on narrow viewports
- Component: `src/components/brief/SectionNav.tsx`

---

## 3. Component Specs (from design system + prototype)

### BriefHeader

- Ticket badge: mono 13px, `--jira` color, with colored dot
- Title: 28px, weight 600, -0.04em tracking, `--primary`
- Meta chips row: 12px, label in `--tertiary`, value in `--secondary`, tag variant (uppercase 10px on tinted bg) for status
- Source badges: existing `SourceBadge` component

### SectionLabel

```css
font-size: 13px;
font-weight: 600;
text-transform: uppercase;
letter-spacing: 0.1em;
color: var(--tertiary);
margin-bottom: 16px;
```

Optional count suffix: 400 weight, 11px, mono, no uppercase.

### Timeline

Vertical 1px line on left (`--border`). Each item:
- Source icon (15x15, colored by source type, positioned absolute left, bg matches app bg)
- Date in mono (11px, `--tertiary`)
- Description (13px, `--body`, strong in `--primary`)
- Optional quote card (left border 2px, `--card-bg` background, italic, 13px)
- Source attribution link (11px, `--tertiary`, hover -> `--secondary`)
- 24px padding-bottom between items

### PersonRow

Interactive row pattern (hover: `--surface-hover`, 6px radius):
- Avatar circle: 28x28, `#111318` bg, 11px weight-600 initials, `--secondary` color
- Name: 14px weight-500, `--primary`
- Role: 13px, `--secondary`
- Context: 12px, `--tertiary`

### QuestionCard

Two variants:
- Warning: `rgba(251, 191, 36, 0.03)` bg, `rgba(251, 191, 36, 0.08)` border, triangle icon
- Insight: `rgba(167, 139, 250, 0.03)` bg, `rgba(167, 139, 250, 0.08)` border, diamond icon
- Text: 13px, `--body`, strong in `--primary`, line-height 1.55

### ContradictionCard

- Severity badge (high=red, medium=amber, low=grey)
- FactA vs FactB with source labels
- Resolution text if present

### ReadingRow

Interactive row pattern:
- Source icon (colored by source type)
- Title: 14px weight-500, `--primary`
- Why: 13px, `--secondary`

---

## 4. Pass 3 Prompt Changes

Update `src/pipeline/prompts/generation.ts` to:
- Request JSON output matching `StructuredBrief` Zod schema
- Keep the same editorial instructions (curate, prioritize, shorten title, write context lines)
- Same temperature (0.4)
- `summary` and `currentApproach` may contain inline markdown (`**bold**`, `[links](url)`)
- All other fields are plain text
- `agentFormat` generation unchanged

The existing Zod validation + auto-retry pattern in the Claude client handles validation.

---

## 5. Copy Markdown

"Copy Markdown" currently copies `result.brief.markdown`. With structured output, generate markdown at copy time from the structured data using a simple template function:

```typescript
function briefToMarkdown(brief: StructuredBrief, ticketId: string): string {
  // Template: ## Title, ## Summary, ## Key People (bullet list), ## Timeline, etc.
}
```

This lives in `src/lib/brief-markdown.ts`. Same output quality, just generated from structured data instead of being the primary format.

---

## 6. What Changes

| File | Change |
|------|--------|
| `src/pipeline/types.ts` | Add `StructuredBrief` and sub-types, deprecate `GeneratedBrief` |
| `src/pipeline/prompts/generation.ts` | JSON schema prompt instead of markdown format |
| `src/pipeline/generation.ts` | Parse/validate new structured output |
| `src/components/BriefContent.tsx` | Rewrite to compose section components |
| `src/components/brief/BriefHeader.tsx` | New: ticket badge, title, meta, sources |
| `src/components/brief/SectionLabel.tsx` | New: uppercase label with optional count |
| `src/components/brief/Timeline.tsx` | New: vertical timeline with source icons |
| `src/components/brief/PersonRow.tsx` | New: avatar + name + role + context |
| `src/components/brief/QuestionCard.tsx` | New: warning/insight tinted cards |
| `src/components/brief/ContradictionCard.tsx` | New: severity + factA/factB + resolution |
| `src/components/brief/BlockerRow.tsx` | New: blocker description + owner |
| `src/components/brief/ReadingRow.tsx` | New: source icon + title + why |
| `src/components/brief/SectionNav.tsx` | New: sticky left nav on wide viewports |
| `src/components/brief/Divider.tsx` | New: 1px border, 28px margin |
| `src/lib/brief-markdown.ts` | New: structured brief -> markdown for copy |
| `src/components/ActionBar.tsx` | Update copy handler to use `briefToMarkdown()` |
| `src/lib/demo-scenario.ts` | Update demo to work with new pipeline output |

## 7. What Doesn't Change

- Pass 1 (extraction) and Pass 2 (reconciliation) — untouched
- Action bar layout/styling — untouched
- Command palette — untouched
- Agent format output — untouched
- Design system tokens/colors/typography — used as-is
- LLM client (`claude.ts`) — same Zod validation pattern, just new schema

## 8. Risks

**LLM producing malformed structured output.** Mitigated by existing Zod validation + auto-retry. The structured schema is more constrained than free-form markdown, which may actually improve reliability.

**Larger JSON output than markdown.** Field names add overhead. Mitigated by keeping descriptions concise in the prompt and setting reasonable max_tokens (4096 is plenty).

**Losing markdown flexibility.** Some briefs may have content that doesn't fit neatly into sections. Mitigated by keeping `summary` and `currentApproach` as markdown strings, and the LLM can put miscellaneous info there.
