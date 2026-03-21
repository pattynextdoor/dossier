import type { ReconciliationResult, SourceExtraction } from '../types';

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
