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

  // Decisions
  if (brief.decisions && brief.decisions.length > 0) {
    lines.push('## Decisions');
    lines.push('');
    for (const d of brief.decisions) {
      lines.push(`### ${d.topic} [${d.status.toUpperCase()}]`);
      lines.push('');
      lines.push(`**Current:** ${d.currentState}`);
      lines.push('');
      if (d.history.length > 0) {
        lines.push('**Evolution:**');
        for (const h of d.history) {
          const meta = [h.source, h.author, h.date].filter(Boolean).join(', ');
          lines.push(`- ${h.position} (${meta})`);
        }
        lines.push('');
      }
      if (d.staleReferences.length > 0) {
        lines.push('**Stale references:**');
        for (const s of d.staleReferences) {
          const link = s.url ? ` [link](${s.url})` : '';
          lines.push(`- ${s.source}: ${s.description}${link}`);
        }
        lines.push('');
      }
    }
  }

  // Timeline
  if (brief.timeline.length > 0) {
    lines.push(`## Timeline`);
    lines.push('');
    for (const event of brief.timeline) {
      const url = event.url ? ` [${event.sourceLabel ?? event.sourceType}](${event.url})` : '';
      const decisionTag = event.decisionTopic ? ` [${event.decisionTopic}]` : '';
      lines.push(`- **${event.date}:** ${event.description}${decisionTag}${url}`);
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
      if (person.stances && person.stances.length > 0) {
        for (const s of person.stances) {
          lines.push(`  - ${s.topic}: "${s.position}"${s.date ? ` (${s.date})` : ''}`);
        }
      }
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
