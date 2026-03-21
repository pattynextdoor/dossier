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
