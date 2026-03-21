# Brief Caching Design

## Goal

Auto-save compiled briefs to SQLite and auto-load them when revisiting a ticket, so users don't wait 60+ seconds for a brief they've already generated.

## Approach

Auto-save on completion, auto-load on navigation. No explicit save/load UI. Cached brief shows instantly with a "Compiled 2h ago" timestamp. User can hit Recompile to force a fresh run.

## Data Flow

**Save path:** `runCompilation` finishes -> map `PipelineResult` to Brief struct -> `saveBrief()` IPC call -> INSERT into `briefs`, `brief_people`, `brief_contradictions` in a transaction. Fire-and-forget (console.warn on failure).

**Load path:** `useBrief` hook fires for a ticket -> `getBrief(ticketId)` IPC call -> if cached, map to `PipelineResult`, set status `complete`, return early. No pipeline run.

**Recompile path:** `retry` function skips cache check -> runs full pipeline -> overwrites cache on completion.

## IPC Commands (Rust)

| Command | Signature | Notes |
|---------|-----------|-------|
| `get_brief` | `(ticket_id: String) -> Option<Brief>` | Joins briefs + people + contradictions |
| `save_brief` | `(brief: Brief) -> ()` | Transaction: DELETE old + INSERT new |
| `list_briefs` | `(limit: u32) -> Vec<BriefSummary>` | For future history UI, no people/contradictions |
| `delete_brief` | `(id: String) -> ()` | Cascading delete |

## Brief Struct

```rust
Brief {
  id: String,                          // UUID
  ticket_id: String,                   // FK to tickets
  version: i32,                        // always 1 for now
  status: String,                      // "complete"
  generated_at: String,                // ISO 8601
  sources_used: serde_json::Value,     // JSON array of source types
  markdown: Option<String>,
  agent_format: Option<String>,
  generation_time_ms: Option<i64>,
  token_usage: Option<serde_json::Value>,
  pass2_reconciled: Option<serde_json::Value>,
  people: Vec<BriefPerson>,
  contradictions: Vec<BriefContradiction>,
}
```

## Frontend Touch Points

- `compile.ts` — Add `saveBrief()` after pipeline completes
- `use-brief.ts` — Add `getBrief()` cache check before pipeline run; `retry` skips cache
- `ipc.ts` — Add `getBrief`, `saveBrief`, `listBriefs`, `deleteBrief` wrappers
- `BriefContent.tsx` — Add "Compiled 2h ago" timestamp line

## What We Skip

- Source data caching (raw connector responses)
- Brief versioning (schema supports it, but overwrite for now)
- Staleness heuristics or auto-recompile
