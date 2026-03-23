import type { PreparedExtraction } from '@/types/sources';

const SOURCE_LABELS: Record<string, string> = {
  jira: 'Jira issue tracker',
  github: 'GitHub pull requests and code reviews',
  slack: 'Slack conversations',
  confluence: 'Confluence documentation',
  granola: 'Meeting transcripts',
  linear: 'Linear issue tracker',
};

export function buildDecisionExtractionSystemPrompt(): string {
  return `You are a decision and stance extractor for software engineering context.

Your job is to identify decisions and individual stances from a single source of project data. You focus exclusively on two things:

## 1. Decisions
Identify any explicit or implicit decisions about approach, tooling, scope, architecture, or priorities.

For each decision, assess confidence:
- "explicit_decision": A clear statement that something was decided. ("We're going with X", "Decision: use Y", ticket status changed to reflect choice)
- "suggestion": Someone proposed or recommended something but it wasn't confirmed as decided. ("Maybe we should", "I think we ought to", "What about")
- "offhand_mention": A passing reference to a possible direction without formal proposal. ("could also try X", mentioned in passing)

## 2. Stances
Extract what specific people said about decision topics. Each stance must be grounded in evidence — a direct quote or close paraphrase from the source.

Rules:
- Only extract what is explicitly stated. Do not infer stances from silence.
- Every entry must include attribution (who, when, where).
- A single message can contain both a decision and a stance.
- Group related statements under the same topic string (e.g., "auth approach" not "OAuth" and "authentication method" separately).
- Use short, consistent topic labels that would be recognizable across sources.
- If no decisions or stances are present, return empty arrays.`;
}

export function buildDecisionExtractionUserPrompt(
  prepared: PreparedExtraction,
  ticketTitle: string,
): string {
  const sourceLabel = SOURCE_LABELS[prepared.sourceType] ?? prepared.sourceType;

  return `## Ticket: ${ticketTitle}

## Source: ${sourceLabel}

Extract all decisions and individual stances from the following ${sourceLabel} data related to the ticket above.

---

${prepared.text}`;
}
