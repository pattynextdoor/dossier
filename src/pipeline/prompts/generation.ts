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
