# Demo Mode — Design Document

**Date:** 2026-03-21
**Status:** Approved

---

## Overview

Add a "Try with sample data" flow that lets users experience the full Dossier pipeline without configuring any source connectors. Uses a hardcoded realistic scenario that exercises all three pipeline passes, including contradiction detection and multi-person reconciliation.

---

## 1. Entry Point

The home screen idle state (no ticket selected) gains a subtle "or try with sample data" text link below the existing Cmd+K hint. Clicking it navigates to `/brief/DOSSIER-42` — the same route as any real brief. No special demo mode state or feature flags.

---

## 2. Demo Scenario: DOSSIER-42

**Ticket:** "Migrate user notifications from polling to WebSocket"

**Cast (5-6 people):**
- PM — filed the ticket, pushing for Q2 launch, references a planning meeting agreement
- Backend lead — implementing, raised backward compatibility concerns, authored the PR
- Frontend engineer — owns client-side changes, flagged a race condition in PR review
- DevOps engineer — commented about infrastructure costs of persistent connections
- Engineering manager — broke a tie on migration strategy

**Key contradiction:** PM says "we agreed to a hard cutover in the Q2 planning meeting." Backend lead says "we agreed to run both in parallel for 30 days." Neither corrected the other. Pipeline should surface this.

**Jira payload (~12 chunks):**
- Issue description (migration proposal)
- 8 comments spanning 2 weeks (timeline pressure, technical concerns, cost flags, tie-breaking)
- 2 status transitions (To Do → In Progress → In Review)

**GitHub payload (~8 chunks):**
- PR description (implementation summary)
- 3 review comments (race condition, requested changes)
- 1 author response
- Approval with caveat about load testing
- Linked follow-up PR reference

Total: ~20 chunks across 5-6 people over 2 weeks.

---

## 3. Integration

### compile.ts change

In `runCompilation()`, before checking sources:

```
if (ticketId === DEMO_TICKET_ID) {
  fire synthetic fetching:jira and fetching:github progress events (~500ms delay each)
  return compileBrief(getDemoPayloads(), llm, ticketId, { onProgress })
}
```

Still requires an Anthropic API key — the LLM pipeline runs for real.

### BriefView.tsx change

In the idle state (no ticketId), add a text link below the Cmd+K hint that navigates to `/brief/DOSSIER-42`.

### No changes needed

useBrief hook, BriefLoading, BriefContent, ActionBar, SettingsPage — all unchanged.

---

## 4. File Structure

```
src/
  lib/
    demo-scenario.ts    # new: DEMO_TICKET_ID + getDemoPayloads()
    compile.ts          # modify: demo check at top of runCompilation
  components/
    BriefView.tsx       # modify: "try with sample data" link in idle state
```

---

## 5. Not Adding

- No toggle or feature flag — just a recognized ticket ID
- No fake LLM responses — pipeline runs for real
- No demo indicator in the brief output
- No multiple scenarios (one is enough to validate)
