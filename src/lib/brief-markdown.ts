import type { StructuredBrief } from '@/pipeline/types';

/**
 * Convert a StructuredBrief to an agent-optimized context block.
 *
 * Unlike the LLM-generated agentFormat (which compresses to 400-800 words
 * and drops detail), this deterministically serializes the FULL brief so
 * an AI coding agent has complete context: timeline with quotes, URLs,
 * contradiction details, recommended reading, etc.
 */
export function briefToAgentFormat(brief: StructuredBrief, ticketId: string): string {
  const lines: string[] = [];

  lines.push(`<context source="Dossier" ticket="${ticketId}" generated="${new Date().toISOString()}">`);
  lines.push('');

  // Meta
  if (brief.meta.length > 0) {
    lines.push(brief.meta.map((m) => `${m.label}: ${m.value}`).join(' | '));
    lines.push('');
  }

  // Summary & current approach — the most critical context
  lines.push(`SUMMARY: ${brief.summary}`);
  if (brief.currentApproach) {
    lines.push('');
    lines.push(`CURRENT APPROACH: ${brief.currentApproach}`);
  }
  lines.push('');

  // People — who to ask about what
  if (brief.keyPeople.length > 0) {
    lines.push('PEOPLE:');
    for (const p of brief.keyPeople) {
      lines.push(`- ${p.name} (${p.role}, ${p.activityLevel} activity) -- ${p.context}`);
    }
    lines.push('');
  }

  // Timeline — full event history with quotes and source links
  if (brief.timeline.length > 0) {
    lines.push('TIMELINE:');
    for (const event of brief.timeline) {
      const src = event.url ? ` [${event.sourceLabel ?? event.sourceType}: ${event.url}]` : '';
      lines.push(`- ${event.date}: ${event.description}${src}`);
      if (event.quote) {
        lines.push(`  > "${event.quote}"`);
      }
    }
    lines.push('');
  }

  // Contradictions — where sources disagree
  if (brief.contradictions.length > 0) {
    lines.push('CONTRADICTIONS:');
    for (const c of brief.contradictions) {
      lines.push(`- [${c.severity.toUpperCase()}] ${c.description}`);
      lines.push(`  Source A (${c.factA.source}): "${c.factA.claim}"`);
      lines.push(`  Source B (${c.factB.source}): "${c.factB.claim}"`);
      if (c.resolution) {
        lines.push(`  Resolution: ${c.resolution}`);
      }
    }
    lines.push('');
  }

  // Open questions — what's unresolved or worth investigating
  if (brief.openQuestions.length > 0) {
    lines.push('UNRESOLVED QUESTIONS:');
    for (const q of brief.openQuestions) {
      const badge = q.severity === 'warning' ? 'OPEN' : 'INSIGHT';
      const by = q.raisedBy ? ` (raised by ${q.raisedBy})` : '';
      lines.push(`- [${badge}] ${q.question}${by}`);
    }
    lines.push('');
  }

  // Blockers
  if (brief.blockers.length > 0) {
    lines.push('BLOCKERS:');
    for (const b of brief.blockers) {
      const owner = b.owner ? ` (owner: ${b.owner})` : '';
      const url = b.url ? ` ${b.url}` : '';
      lines.push(`- ${b.description}${owner}${url}`);
    }
    lines.push('');
  }

  // Recommended reading — where to go for deeper context
  if (brief.recommendedReading.length > 0) {
    lines.push('RECOMMENDED READING:');
    for (const r of brief.recommendedReading) {
      lines.push(`- ${r.title} (${r.sourceType}): ${r.url}`);
      lines.push(`  Why: ${r.why}`);
    }
    lines.push('');
  }

  lines.push('</context>');

  return lines.join('\n');
}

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
