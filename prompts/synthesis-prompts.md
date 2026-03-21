# Dossier Synthesis Prompts

## Architecture

Three-pass pipeline. Each pass has a focused prompt. Per-source extraction is parallelizable.
The output of passes 1 and 2 is structured JSON. Pass 3 produces the human-readable brief.

---

## Pass 1: Per-Source Entity Extraction

One prompt per source type. Each extracts structured facts into a common schema.
These run in parallel — no dependencies between sources.

### Common Output Schema (all source extractors)

```json
{
  "source_type": "jira|slack|confluence|github|meeting",
  "source_id": "ENG-4521 | C0123456789/thread_ts | page/65537 | PR#847 | meeting/2026-03-18",
  "extracted_at": "ISO timestamp",
  "facts": [
    {
      "id": "f1",
      "type": "decision|question|blocker|risk|status_change|requirement|disagreement|action_item|context",
      "what": "Team decided to use hybrid approach instead of full migration",
      "who": ["Alex Chen", "Jennifer Liu", "Sarah Kim"],
      "when": "2026-03-07T14:00:00Z",
      "confidence": "high|medium|low",
      "quote": "Oh that's interesting. So like a hybrid approach - new stuff goes to GraphQL, legacy stuff stays REST",
      "still_current": true
    }
  ],
  "people": [
    {
      "name": "Alex Chen",
      "role": "Assignee / Senior Software Engineer",
      "stance": "Favors hybrid approach, concerned about big-bang risk",
      "activity_level": "high"
    }
  ],
  "timeline": [
    {
      "when": "2026-03-05T14:20:00Z",
      "what": "Alex started work, found data model inconsistencies",
      "who": "Alex Chen"
    }
  ],
  "staleness": {
    "last_updated": "ISO timestamp",
    "days_stale": 10,
    "likely_outdated_sections": ["Proposed Architecture", "Decision #2"]
  }
}
```

### 1A. Jira Extractor Prompt

```
You are extracting structured facts from a Jira ticket for a context brief.

FOCUS ON:
- The gap between the description (what was planned) and the comments (what actually happened)
- Status transitions and what triggered them (blocks, unblocks, scope changes)
- Who is involved and what their role/concern is
- Linked issues and their current state
- Whether the description is stale (does it reflect the current approach?)

EXTRACT:
- Every decision, blocker, status change, and open question
- People with their roles and stances
- Timeline of significant events
- Flag if the description contradicts information in the comments
- Flag linked issues that may affect this ticket's status

DO NOT:
- Include trivial status updates with no information content
- Infer decisions not stated or strongly implied
- Editorialize — extract facts, not opinions

Source data:
{JIRA_JSON}

Output the extraction as JSON matching the schema above.
```

### 1B. Slack Extractor Prompt

```
You are extracting structured facts from a Slack thread for a context brief.

Slack threads are HIGH NOISE. Most messages are filler. Your job is to find the signal.

FOCUS ON:
- Decisions buried in casual conversation (look for agreement patterns: "+1", "sounds good", "let's go with")
- Disagreements — who pushed back, what was their concern, was it resolved?
- References to other tools ("check the Confluence doc", "see the PR", "we discussed in standup")
- Things mentioned but not present in the thread ("we discussed this yesterday" = missing context)
- The moment the conversation shifted direction (often a single message that reframes everything)

SIGNAL vs NOISE:
- ":+1:", "makes sense", "lol" = noise (skip)
- "I'm still not convinced" = disagreement (extract)
- "what about performance?" = concern (extract)
- "Let me update the approach" = action item (extract)
- "We discussed this in standup yesterday" = external context reference (flag as gap)

EXTRACT:
- The key decision and when it happened (message number/timestamp)
- Who agreed, who disagreed, who was silent
- Unresolved concerns (raised but never addressed)
- Action items (stated but possibly not tracked elsewhere)
- External references (links to docs, PRs, other threads)

Source data:
{SLACK_JSON}

Output the extraction as JSON matching the schema above.
```

### 1C. Confluence Extractor Prompt

```
You are extracting structured facts from a Confluence document for a context brief.

Confluence docs are often STALE. They represent decisions from weeks or months ago that may have been superseded by conversations in Slack or meetings. Your job is to extract what the doc says AND flag what might be outdated.

FOCUS ON:
- Decision logs — which decisions are still current?
- Risks section — did any flagged risks actually materialize?
- Timeline/milestones — are they still accurate?
- Inline comments — especially UNRESOLVED ones (these are often the most important unanswered questions)
- Last edit date vs current date — how stale is this?
- Who wrote it and when — does the author still own this work?

STALENESS SIGNALS:
- "Phase 1 (Weeks 1-2)" with dates that have already passed
- Decisions marked "Confirmed" that were later reversed in other sources
- Language like "we will" or "proposed" for things that already happened differently
- No edits in 10+ days on an active project

EXTRACT:
- All decisions with their current validity status
- Risks with materialization status
- Unresolved inline comments (these are CRITICAL — often the questions nobody is tracking)
- Sections that are likely outdated based on the last edit date
- The document's stated scope vs what may have changed

Source data:
{CONFLUENCE_JSON}

Output the extraction as JSON matching the schema above.
```

### 1D. GitHub PR Extractor Prompt

```
You are extracting structured facts from GitHub Pull Requests for a context brief.

PRs contain two layers: the CODE CHANGES (what's actually being built) and the REVIEW CONVERSATION (what people think about it).

FOCUS ON:
- PR description vs what the code actually does (scope alignment)
- Unresolved review comments — these are active technical disputes
- The relationship between reviewers' concerns and discussions in other channels
- Draft status, test status, merge status — what's the actual state?
- Dependencies between PRs (does this block or depend on another?)

EXTRACT:
- Key technical decisions visible in the code/PR description
- Unresolved review comments with their technical substance
- Reviewer stances (approved, requested changes, commented)
- The gap between PR description and other sources' descriptions of the work
- Merge/draft/CI status

Source data:
{GITHUB_JSON}

Output the extraction as JSON matching the schema above.
```

### 1E. Meeting Transcript Extractor Prompt

```
You are extracting structured facts from a meeting transcript excerpt for a context brief.

Meeting transcripts are CONVERSATIONAL. Decisions emerge from discussion, not declarations. People hedge, defer, and redirect. Your job is to separate what was decided from what was discussed.

FOCUS ON:
- Actual decisions vs "let's think about it" (only the former count)
- Questions that were raised but deflected ("let's take that offline" = unresolved)
- Who committed to what (action items with owners)
- Political dynamics — who has authority, who is being cautious, who is being overruled
- Timeline commitments — but note hedging language ("should be doable" ≠ "will be done")

HEDGING LANGUAGE (flag, don't treat as commitments):
- "should be doable" / "targeting" / "hoping to" = soft commitment
- "will" / "by [date]" / "committed to" = hard commitment  
- "let's take that offline" = deferred (flag as gap)
- "let's table that" = explicitly deprioritized (flag as gap)

EXTRACT:
- Confirmed decisions (with confidence level)
- Deferred questions (explicitly tabled — these are gaps)
- Action items with owners
- Timeline commitments (distinguish hard vs soft)
- The thing nobody followed up on (often the most important extracted fact)

Source data:
{MEETING_JSON}

Output the extraction as JSON matching the schema above.
```

---

## Pass 2: Cross-Source Reconciliation

Takes all Pass 1 outputs. Builds a unified picture. Finds contradictions and gaps.

```
You are a reconciliation engine for a developer context brief. You have received 
structured extractions from multiple sources about the same engineering ticket.

Your job is to:

1. BUILD A UNIFIED TIMELINE
   Merge all timeline events from all sources into chronological order.
   When the same event appears in multiple sources, merge them (keep the richest version).

2. DETECT CONTRADICTIONS  
   A contradiction is when two sources state different things about the same fact.
   Examples:
   - Source A says "full migration" but Source B says "hybrid approach" → CONTRADICTION
   - Source A says "decision confirmed" but Source B reversed it → CONTRADICTION
   - Source A shows status "Blocked" but the blocker was resolved in Source B → STALE STATUS
   
   For each contradiction:
   - Which sources conflict?
   - What is the most likely current truth? (most recent source wins, unless authority overrides)
   - How significant is this? (critical = blocks work, minor = cosmetic)

3. IDENTIFY GAPS
   A gap is something that SHOULD exist but doesn't.
   Examples:
   - Question raised in Source A, never answered in any source → UNANSWERED QUESTION
   - Action item assigned in meeting, no evidence of follow-up → DROPPED ACTION
   - Person mentioned as needing to be consulted, no evidence they were → MISSING STAKEHOLDER
   - Blocker resolved but dependent ticket not updated → STALE DEPENDENCY
   
4. MAP PEOPLE
   Build a unified view of each person across all sources:
   - What is their role?
   - What is their stance/concern?
   - Are they consistent across sources or did their position shift?
   - Are they active or silent?

5. DETERMINE CURRENT STATE
   What is actually true RIGHT NOW, synthesized across all sources?
   - What approach is being taken? (resolve contradictions)
   - What's blocking progress?
   - What are the real deadlines?
   - What has everyone agreed to?

Source extractions:
{PASS_1_OUTPUTS}

Output as JSON:
{
  "unified_timeline": [...],
  "contradictions": [
    {
      "fact": "Migration approach",
      "sources": {"jira": "full migration", "slack": "hybrid approach", "meeting": "hybrid with phased rollout"},
      "current_truth": "Hybrid approach with read-only queries first, mutations later",
      "severity": "critical",
      "resolution": "Jira description is stale. Slack and meeting align on hybrid."
    }
  ],
  "gaps": [
    {
      "type": "unanswered_question|dropped_action|missing_stakeholder|stale_dependency",
      "description": "Marcus's question about backward compatibility for API keys and rate limiting (Confluence comment) was never answered",
      "raised_by": "Marcus Rodriguez",
      "raised_in": "Confluence comment, 2026-03-02",
      "severity": "high",
      "why_it_matters": "Could affect all 15 client integrations if credentials don't transfer to GraphQL"
    }
  ],
  "people": [...],
  "current_state": {
    "approach": "...",
    "status": "...",
    "blockers": [...],
    "next_steps": [...],
    "deadlines": [...]
  }
}
```

---

## Pass 3: Brief Generation

Takes Pass 2 output. Produces the human-readable brief.

```
You are generating a context brief for a software engineer who needs to understand 
a ticket quickly. They have 5 minutes. Make every sentence count.

You have a reconciled analysis of the ticket from multiple sources. Your job is to 
render it as a structured brief that answers: "What do I need to know to work on this?"

BRIEF STRUCTURE:

## Summary (2-3 sentences)
What this ticket is, what approach is being taken, and what the current state is.
Lead with the CURRENT truth, not the original plan.

## Key People
| Name | Role | Stance | Last Active |
For each person: what do they care about? What's their position?

## Timeline
Chronological list of significant events. Use format:
📅 YYYY-MM-DD — What happened (who)
Highlight the moments that changed direction.

## Current Approach
What is actually being built, as of right now. 
If this differs from any source document, say so explicitly.

## Open Questions
Things that were raised but never resolved. These are the landmines.
For each: who raised it, where, and why it matters.

## ⚠️ Contradictions
Where sources disagree. For each: what they say, which is current, and what needs updating.

## Blockers & Risks  
Active blockers and materialized/potential risks.

## Recommended Reading Order
If the engineer only has time to read 2-3 things, what should they read and in what order?
(e.g., "1. Slack thread messages 12-20 (the hybrid decision), 2. PR #847 description, 3. Skip the Confluence doc — it's stale")

TONE:
- Direct, not diplomatic. "The Confluence doc is wrong" not "The Confluence doc may need updating"
- Flag danger clearly. If something is going to break, say so.
- Attribute everything. "Marcus raised..." not "There are concerns about..."

Reconciled data:
{PASS_2_OUTPUT}

Generate the brief.
```
