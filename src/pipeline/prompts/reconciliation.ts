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
6. **Decision Evolution**: Group decisions by topic across sources. For each topic:
   - Determine the current state (most recent authoritative position)
   - Build a history showing how the position evolved
   - Mark status: "resolved" (clear decision made), "active" (under discussion), "contested" (conflicting positions with no resolution)
   - Flag any stale references (documents/comments still referencing superseded positions)
7. **Stance Merge**: Map stances to reconciled people. Add each person's stated positions on decision topics to their profile.

currentState should synthesize what is actually true right now, resolving contradictions.`;
}

export function buildReconciliationUserPrompt(
  extractions: SourceExtraction[],
): string {
  const sections = extractions.map((ext) => {
    const facts = ext.facts;
    const parts = [
      `## ${ext.sourceType.toUpperCase()} Extraction`,
      '',
      `**Summary:** ${facts.summary}`,
      `**Current Status:** ${facts.currentStatus}`,
      '',
    ];

    if (facts.decisionPoints.length > 0) {
      parts.push('**Decision Points:**');
      for (const d of facts.decisionPoints) {
        parts.push(`- [${d.confidence}] "${d.topic}": ${d.position} (by ${d.author ?? 'unknown'}, ${d.timestamp ?? 'no date'}) [${d.attribution.url}]`);
      }
      parts.push('');
    }

    if (facts.stances.length > 0) {
      parts.push('**Stances:**');
      for (const s of facts.stances) {
        parts.push(`- ${s.person} on "${s.topic}": ${s.position}`);
        parts.push(`  Evidence: "${s.evidence}" [${s.attribution.url}]`);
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
