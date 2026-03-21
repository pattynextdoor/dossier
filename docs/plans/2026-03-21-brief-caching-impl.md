# Brief Caching Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Auto-save compiled briefs to SQLite and auto-load them when revisiting a ticket, eliminating redundant 60+ second pipeline runs.

**Architecture:** Four new Rust IPC commands (get/save/list/delete brief) following the existing `_impl` + Tauri wrapper pattern. Frontend `ipc.ts` gets matching wrappers. `compile.ts` saves after pipeline completes. `use-brief.ts` checks cache before running pipeline. BriefContent shows "Compiled X ago" timestamp.

**Tech Stack:** Rust (rusqlite, serde, serde_json), TypeScript, React

---

### Task 1: Add Brief structs and row-mapping helpers in Rust

**Files:**
- Modify: `src-tauri/src/commands/mod.rs`

**Step 1: Add the Brief-related structs**

Add these structs after the existing `Ticket` struct (around line 47):

```rust
/// Mirrors the `brief_people` table. Extracted person entities with
/// their roles and sentiment, linked to a brief.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BriefPerson {
    pub id: String,
    pub brief_id: String,
    pub name: String,
    pub role: Option<String>,
    pub stance: Option<String>,
    pub activity_level: Option<String>,
    pub sources: Option<serde_json::Value>,
}

/// Mirrors the `brief_contradictions` table. Semantic conflicts between
/// sources detected during reconciliation.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BriefContradiction {
    pub id: String,
    pub brief_id: String,
    pub severity: String,
    pub description: String,
    pub source_a: Option<String>,
    pub source_b: Option<String>,
    pub resolved: Option<i32>,
}

/// Full brief with nested people and contradictions. The `_impl` layer
/// populates `people` and `contradictions` via separate queries.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Brief {
    pub id: String,
    pub ticket_id: String,
    pub version: i32,
    pub status: String,
    pub generated_at: String,
    pub sources_used: Option<serde_json::Value>,
    pub input_hash: Option<String>,
    pub pass2_reconciled: Option<serde_json::Value>,
    pub markdown: Option<String>,
    pub agent_format: Option<String>,
    pub generation_time_ms: Option<i64>,
    pub token_usage: Option<serde_json::Value>,
    pub people: Vec<BriefPerson>,
    pub contradictions: Vec<BriefContradiction>,
}

/// Lightweight brief metadata for list views (no people/contradictions).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BriefSummary {
    pub id: String,
    pub ticket_id: String,
    pub status: String,
    pub generated_at: String,
    pub sources_used: Option<serde_json::Value>,
    pub generation_time_ms: Option<i64>,
    pub token_usage: Option<serde_json::Value>,
}
```

**Step 2: Add row-mapping helper functions**

Add these after the existing `read_ticket_row` function (around line 84):

```rust
fn read_brief_row(row: &rusqlite::Row) -> rusqlite::Result<Brief> {
    let sources_str: Option<String> = row.get(5)?;
    let reconciled_str: Option<String> = row.get(7)?;
    let token_str: Option<String> = row.get(11)?;
    Ok(Brief {
        id: row.get(0)?,
        ticket_id: row.get(1)?,
        version: row.get(2)?,
        status: row.get(3)?,
        generated_at: row.get(4)?,
        sources_used: sources_str.and_then(|s| serde_json::from_str(&s).ok()),
        input_hash: row.get(6)?,
        pass2_reconciled: reconciled_str.and_then(|s| serde_json::from_str(&s).ok()),
        markdown: row.get(8)?,
        agent_format: row.get(9)?,
        generation_time_ms: row.get(10)?,
        token_usage: token_str.and_then(|s| serde_json::from_str(&s).ok()),
        people: Vec::new(),
        contradictions: Vec::new(),
    })
}

fn read_brief_summary_row(row: &rusqlite::Row) -> rusqlite::Result<BriefSummary> {
    let sources_str: Option<String> = row.get(3)?;
    let token_str: Option<String> = row.get(6)?;
    Ok(BriefSummary {
        id: row.get(0)?,
        ticket_id: row.get(1)?,
        status: row.get(2)?,
        generated_at: row.get(3)?,
        sources_used: sources_str.and_then(|s| serde_json::from_str(&s).ok()),
        generation_time_ms: row.get(5)?,
        token_usage: token_str.and_then(|s| serde_json::from_str(&s).ok()),
    })
}

fn read_brief_person_row(row: &rusqlite::Row) -> rusqlite::Result<BriefPerson> {
    let sources_str: Option<String> = row.get(6)?;
    Ok(BriefPerson {
        id: row.get(0)?,
        brief_id: row.get(1)?,
        name: row.get(2)?,
        role: row.get(3)?,
        stance: row.get(4)?,
        activity_level: row.get(5)?,
        sources: sources_str.and_then(|s| serde_json::from_str(&s).ok()),
    })
}

fn read_brief_contradiction_row(row: &rusqlite::Row) -> rusqlite::Result<BriefContradiction> {
    Ok(BriefContradiction {
        id: row.get(0)?,
        brief_id: row.get(1)?,
        severity: row.get(2)?,
        description: row.get(3)?,
        source_a: row.get(4)?,
        source_b: row.get(5)?,
        resolved: row.get(6)?,
    })
}
```

**Step 3: Verify Rust compiles**

Run: `cd src-tauri && cargo check 2>&1 | tail -5`
Expected: Warnings about unused functions (expected — commands not wired yet)

**Step 4: Commit**

```bash
git add src-tauri/src/commands/mod.rs
git commit -m "🏷️ chore(backend): add Brief structs and row-mapping helpers"
```

---

### Task 2: Implement brief _impl command functions

**Files:**
- Modify: `src-tauri/src/commands/mod.rs`

**Step 1: Add the four _impl functions**

Add these after the existing `list_recent_tickets_impl` function (around line 281):

```rust
// ---------------------------------------------------------------------------
// Brief commands — _impl layer
// ---------------------------------------------------------------------------

fn get_brief_impl(
    db: &Mutex<rusqlite::Connection>,
    ticket_id: &str,
) -> Result<Option<Brief>, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;

    // Get the most recent brief for this ticket
    let brief_result = conn.query_row(
        "SELECT id, ticket_id, version, status, generated_at, sources_used,
                input_hash, pass2_reconciled, markdown, agent_format,
                generation_time_ms, token_usage
         FROM briefs WHERE ticket_id = ?1
         ORDER BY generated_at DESC LIMIT 1",
        params![ticket_id],
        read_brief_row,
    );

    let mut brief = match brief_result {
        Ok(b) => b,
        Err(rusqlite::Error::QueryReturnedNoRows) => return Ok(None),
        Err(e) => return Err(e.to_string()),
    };

    // Load people
    let mut people_stmt = conn
        .prepare(
            "SELECT id, brief_id, name, role, stance, activity_level, sources
             FROM brief_people WHERE brief_id = ?1",
        )
        .map_err(|e| e.to_string())?;

    brief.people = people_stmt
        .query_map(params![brief.id], read_brief_person_row)
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    // Load contradictions
    let mut contra_stmt = conn
        .prepare(
            "SELECT id, brief_id, severity, description, source_a, source_b, resolved
             FROM brief_contradictions WHERE brief_id = ?1",
        )
        .map_err(|e| e.to_string())?;

    brief.contradictions = contra_stmt
        .query_map(params![brief.id], read_brief_contradiction_row)
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    Ok(Some(brief))
}

fn save_brief_impl(
    db: &Mutex<rusqlite::Connection>,
    brief: &Brief,
) -> Result<(), String> {
    let conn = db.lock().map_err(|e| e.to_string())?;

    // Delete any existing brief for this ticket (overwrite, not version)
    conn.execute(
        "DELETE FROM brief_contradictions WHERE brief_id IN (SELECT id FROM briefs WHERE ticket_id = ?1)",
        params![brief.ticket_id],
    ).map_err(|e| e.to_string())?;

    conn.execute(
        "DELETE FROM brief_people WHERE brief_id IN (SELECT id FROM briefs WHERE ticket_id = ?1)",
        params![brief.ticket_id],
    ).map_err(|e| e.to_string())?;

    conn.execute(
        "DELETE FROM briefs WHERE ticket_id = ?1",
        params![brief.ticket_id],
    ).map_err(|e| e.to_string())?;

    // Insert the new brief
    let sources_json = brief.sources_used.as_ref()
        .map(|v| serde_json::to_string(v).unwrap_or_default());
    let reconciled_json = brief.pass2_reconciled.as_ref()
        .map(|v| serde_json::to_string(v).unwrap_or_default());
    let token_json = brief.token_usage.as_ref()
        .map(|v| serde_json::to_string(v).unwrap_or_default());

    conn.execute(
        "INSERT INTO briefs (id, ticket_id, version, status, generated_at, sources_used,
         input_hash, pass2_reconciled, markdown, agent_format, generation_time_ms, token_usage)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
        params![
            brief.id,
            brief.ticket_id,
            brief.version,
            brief.status,
            brief.generated_at,
            sources_json,
            brief.input_hash,
            reconciled_json,
            brief.markdown,
            brief.agent_format,
            brief.generation_time_ms,
            token_json,
        ],
    ).map_err(|e| e.to_string())?;

    // Insert people
    for person in &brief.people {
        let sources_json = person.sources.as_ref()
            .map(|v| serde_json::to_string(v).unwrap_or_default());
        conn.execute(
            "INSERT INTO brief_people (id, brief_id, name, role, stance, activity_level, sources)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                person.id,
                brief.id,
                person.name,
                person.role,
                person.stance,
                person.activity_level,
                sources_json,
            ],
        ).map_err(|e| e.to_string())?;
    }

    // Insert contradictions
    for contra in &brief.contradictions {
        conn.execute(
            "INSERT INTO brief_contradictions (id, brief_id, severity, description, source_a, source_b, resolved)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                contra.id,
                brief.id,
                contra.severity,
                contra.description,
                contra.source_a,
                contra.source_b,
                contra.resolved,
            ],
        ).map_err(|e| e.to_string())?;
    }

    Ok(())
}

fn list_briefs_impl(
    db: &Mutex<rusqlite::Connection>,
    limit: u32,
) -> Result<Vec<BriefSummary>, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, ticket_id, status, generated_at, sources_used,
                    generation_time_ms, token_usage
             FROM briefs ORDER BY generated_at DESC LIMIT ?1",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map(params![limit], read_brief_summary_row)
        .map_err(|e| e.to_string())?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}

fn delete_brief_impl(
    db: &Mutex<rusqlite::Connection>,
    id: &str,
) -> Result<(), String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM brief_contradictions WHERE brief_id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM brief_people WHERE brief_id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM briefs WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}
```

**Step 2: Add Tauri command wrappers**

Add these after the existing `list_recent_tickets` wrapper (around line 365):

```rust
// Briefs
#[tauri::command]
pub fn get_brief(
    db: tauri::State<Mutex<rusqlite::Connection>>,
    ticket_id: String,
) -> Result<Option<Brief>, String> {
    get_brief_impl(&db, &ticket_id)
}

#[tauri::command]
pub fn save_brief(
    db: tauri::State<Mutex<rusqlite::Connection>>,
    brief: Brief,
) -> Result<(), String> {
    save_brief_impl(&db, &brief)
}

#[tauri::command]
pub fn list_briefs(
    db: tauri::State<Mutex<rusqlite::Connection>>,
    limit: u32,
) -> Result<Vec<BriefSummary>, String> {
    list_briefs_impl(&db, limit)
}

#[tauri::command]
pub fn delete_brief(
    db: tauri::State<Mutex<rusqlite::Connection>>,
    id: String,
) -> Result<(), String> {
    delete_brief_impl(&db, &id)
}
```

**Step 3: Register commands in lib.rs**

In `src-tauri/src/lib.rs`, add the four new commands to the `invoke_handler` list:

```rust
// Briefs
commands::get_brief,
commands::save_brief,
commands::list_briefs,
commands::delete_brief,
```

**Step 4: Verify Rust compiles**

Run: `cd src-tauri && cargo check 2>&1 | tail -5`
Expected: Compiles cleanly

**Step 5: Commit**

```bash
git add src-tauri/src/commands/mod.rs src-tauri/src/lib.rs
git commit -m "✨ feat(backend): add brief CRUD IPC commands"
```

---

### Task 3: Add Rust tests for brief commands

**Files:**
- Modify: `src-tauri/src/commands/mod.rs` (tests module)

**Step 1: Add test helpers and tests**

Add these inside the existing `mod tests` block, after the `list_recent_tickets_ordered_by_last_fetched` test:

```rust
// -- Brief tests --------------------------------------------------------

fn make_brief(id: &str, ticket_id: &str) -> Brief {
    Brief {
        id: id.to_string(),
        ticket_id: ticket_id.to_string(),
        version: 1,
        status: "complete".to_string(),
        generated_at: "2026-03-21T12:00:00Z".to_string(),
        sources_used: Some(serde_json::json!(["jira", "github"])),
        input_hash: None,
        pass2_reconciled: Some(serde_json::json!({"currentState": "in progress"})),
        markdown: Some("# Brief\nSummary here".to_string()),
        agent_format: Some("Agent format here".to_string()),
        generation_time_ms: Some(45000),
        token_usage: Some(serde_json::json!({"pass1": 1000, "pass2": 500, "pass3": 800, "total": 2300})),
        people: vec![
            BriefPerson {
                id: format!("{}-p1", id),
                brief_id: id.to_string(),
                name: "Alice".to_string(),
                role: Some("Engineer".to_string()),
                stance: Some("Supportive".to_string()),
                activity_level: Some("high".to_string()),
                sources: Some(serde_json::json!(["jira", "github"])),
            },
        ],
        contradictions: vec![
            BriefContradiction {
                id: format!("{}-c1", id),
                brief_id: id.to_string(),
                severity: "high".to_string(),
                description: "Cutover vs parallel".to_string(),
                source_a: Some("jira".to_string()),
                source_b: Some("github".to_string()),
                resolved: Some(0),
            },
        ],
    }
}

#[test]
fn save_and_get_brief() {
    let db = test_db();

    // Need a ticket first (FK constraint)
    let ticket = make_ticket("t-1", "PROJ-100", "jira", "2026-03-21T00:00:00Z");
    save_ticket_impl(&db, &ticket).expect("save ticket");

    let brief = make_brief("b-1", "t-1");
    save_brief_impl(&db, &brief).expect("save brief");

    let found = get_brief_impl(&db, "t-1")
        .expect("get should succeed")
        .expect("should return Some");

    assert_eq!(found.id, "b-1");
    assert_eq!(found.ticket_id, "t-1");
    assert_eq!(found.status, "complete");
    assert_eq!(found.markdown, Some("# Brief\nSummary here".to_string()));
    assert_eq!(found.people.len(), 1);
    assert_eq!(found.people[0].name, "Alice");
    assert_eq!(found.contradictions.len(), 1);
    assert_eq!(found.contradictions[0].severity, "high");
}

#[test]
fn save_brief_overwrites_existing() {
    let db = test_db();
    let ticket = make_ticket("t-2", "PROJ-200", "jira", "2026-03-21T00:00:00Z");
    save_ticket_impl(&db, &ticket).expect("save ticket");

    let brief1 = make_brief("b-2a", "t-2");
    save_brief_impl(&db, &brief1).expect("save first brief");

    let mut brief2 = make_brief("b-2b", "t-2");
    brief2.markdown = Some("Updated brief".to_string());
    brief2.people = vec![];
    brief2.contradictions = vec![];
    save_brief_impl(&db, &brief2).expect("save second brief (overwrite)");

    let found = get_brief_impl(&db, "t-2")
        .expect("get should succeed")
        .expect("should return Some");

    assert_eq!(found.id, "b-2b", "should have the new brief ID");
    assert_eq!(found.markdown, Some("Updated brief".to_string()));
    assert!(found.people.is_empty(), "old people should be deleted");
    assert!(found.contradictions.is_empty(), "old contradictions should be deleted");
}

#[test]
fn get_brief_returns_none_for_missing_ticket() {
    let db = test_db();
    let found = get_brief_impl(&db, "nonexistent")
        .expect("get should succeed");
    assert!(found.is_none());
}

#[test]
fn list_briefs_ordered_by_generated_at() {
    let db = test_db();
    let t1 = make_ticket("t-a", "A-1", "jira", "2026-03-21T00:00:00Z");
    let t2 = make_ticket("t-b", "B-1", "jira", "2026-03-21T00:00:00Z");
    save_ticket_impl(&db, &t1).expect("save t1");
    save_ticket_impl(&db, &t2).expect("save t2");

    let mut older = make_brief("b-older", "t-a");
    older.generated_at = "2026-03-20T00:00:00Z".to_string();
    let newer = make_brief("b-newer", "t-b");

    save_brief_impl(&db, &older).expect("save older");
    save_brief_impl(&db, &newer).expect("save newer");

    let list = list_briefs_impl(&db, 10).expect("list should succeed");
    assert_eq!(list.len(), 2);
    assert_eq!(list[0].id, "b-newer");
    assert_eq!(list[1].id, "b-older");
}

#[test]
fn delete_brief_cascades() {
    let db = test_db();
    let ticket = make_ticket("t-3", "PROJ-300", "jira", "2026-03-21T00:00:00Z");
    save_ticket_impl(&db, &ticket).expect("save ticket");

    let brief = make_brief("b-3", "t-3");
    save_brief_impl(&db, &brief).expect("save brief");

    delete_brief_impl(&db, "b-3").expect("delete should succeed");

    let found = get_brief_impl(&db, "t-3").expect("get after delete");
    assert!(found.is_none(), "brief should be gone");
}
```

**Step 2: Run the tests**

Run: `cd src-tauri && cargo test 2>&1 | tail -20`
Expected: All tests pass (existing 9 + new 5 = 14 total)

**Step 3: Commit**

```bash
git add src-tauri/src/commands/mod.rs
git commit -m "✅ test(backend): add brief CRUD command tests"
```

---

### Task 4: Add frontend IPC wrappers

**Files:**
- Modify: `src/lib/ipc.ts`

**Step 1: Add brief types and IPC functions**

Add these at the bottom of `src/lib/ipc.ts`:

```typescript
// -- Briefs ---------------------------------------------------------------

export interface CachedBriefPerson {
  id: string;
  briefId: string;
  name: string;
  role: string | null;
  stance: string | null;
  activityLevel: string | null;
  sources: string[] | null;
}

export interface CachedBriefContradiction {
  id: string;
  briefId: string;
  severity: string;
  description: string;
  sourceA: string | null;
  sourceB: string | null;
  resolved: number | null;
}

export interface CachedBrief {
  id: string;
  ticketId: string;
  version: number;
  status: string;
  generatedAt: string;
  sourcesUsed: string[] | null;
  inputHash: string | null;
  pass2Reconciled: unknown | null;
  markdown: string | null;
  agentFormat: string | null;
  generationTimeMs: number | null;
  tokenUsage: { pass1: number; pass2: number; pass3: number; total: number } | null;
  people: CachedBriefPerson[];
  contradictions: CachedBriefContradiction[];
}

export interface BriefSummary {
  id: string;
  ticketId: string;
  status: string;
  generatedAt: string;
  sourcesUsed: string[] | null;
  generationTimeMs: number | null;
  tokenUsage: { pass1: number; pass2: number; pass3: number; total: number } | null;
}

export async function getBrief(ticketId: string): Promise<CachedBrief | null> {
  return invoke('get_brief', { ticketId });
}

export async function saveBrief(brief: CachedBrief): Promise<void> {
  return invoke('save_brief', { brief });
}

export async function listBriefs(limit: number = 20): Promise<BriefSummary[]> {
  return invoke('list_briefs', { limit });
}

export async function deleteBrief(id: string): Promise<void> {
  return invoke('delete_brief', { id });
}
```

**Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add src/lib/ipc.ts
git commit -m "✨ feat(ipc): add brief cache IPC wrappers"
```

---

### Task 5: Auto-save briefs after compilation

**Files:**
- Modify: `src/lib/compile.ts`

**Step 1: Add save logic after pipeline completes**

Import `saveBrief` and `CachedBrief` from ipc.ts, then add a save call at the end of `runCompilation`, right before the return statement. The save maps `PipelineResult` to the `CachedBrief` shape:

```typescript
import { getSetting, saveBrief } from '@/lib/ipc';
import type { CachedBrief } from '@/lib/ipc';
```

Add a helper function and modify the return in `runCompilation`:

```typescript
function generateId(): string {
  return crypto.randomUUID();
}

function mapResultToCache(ticketId: string, result: PipelineResult): CachedBrief {
  return {
    id: generateId(),
    ticketId,
    version: 1,
    status: 'complete',
    generatedAt: new Date().toISOString(),
    sourcesUsed: result.extractions.map((e) => e.sourceType),
    inputHash: null,
    pass2Reconciled: result.reconciliation,
    markdown: result.brief.agentFormat,
    agentFormat: result.brief.agentFormat,
    generationTimeMs: result.generationTimeMs,
    tokenUsage: result.tokenUsage,
    people: result.reconciliation.people.map((p) => ({
      id: generateId(),
      briefId: '', // will be set by Rust on insert
      name: p.canonicalName,
      role: p.role ?? null,
      stance: p.stance ?? null,
      activityLevel: p.activityLevel,
      sources: p.sources,
    })),
    contradictions: result.reconciliation.contradictions.map((c) => ({
      id: generateId(),
      briefId: '', // will be set by Rust on insert
      severity: c.severity,
      description: c.description,
      sourceA: c.factA.attribution.sourceType,
      sourceB: c.factB.attribution.sourceType,
      resolved: 0,
    })),
  };
}
```

Then at the end of `runCompilation`, before returning the result (both in the demo path and the normal path), add:

```typescript
// Fire-and-forget cache save
const cached = mapResultToCache(ticketId, result);
saveBrief(cached).catch((err) =>
  console.warn('Failed to cache brief:', err),
);

return result;
```

Add this save logic in both the demo-mode path (after `compileBrief` returns) and the normal path (after `compileBrief` returns).

**Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add src/lib/compile.ts
git commit -m "✨ feat(compile): auto-save briefs to SQLite after compilation"
```

---

### Task 6: Auto-load cached briefs in useBrief hook

**Files:**
- Modify: `src/hooks/use-brief.ts`

**Step 1: Add cache check at start of compile function**

Import `getBrief` from ipc.ts. At the beginning of the `compile` callback (after the `if (!ticketId) return` guard), add a cache check that returns early if a cached brief exists:

```typescript
import { getBrief } from '@/lib/ipc';
```

Inside the `compile` callback, before the `abortRef.current = false` line, add:

```typescript
// Check cache first (skip for retry/recompile)
if (!skipCache) {
  try {
    const cached = await getBrief(ticketId);
    if (cached && cached.status === 'complete' && cached.markdown) {
      // Map cached brief back to PipelineResult shape
      const cachedResult: PipelineResult = {
        brief: JSON.parse(cached.markdown) as StructuredBrief,
        reconciliation: cached.pass2Reconciled as ReconciliationResult,
        extractions: [],
        tokenUsage: cached.tokenUsage ?? { pass1: 0, pass2: 0, pass3: 0, total: 0 },
        generationTimeMs: cached.generationTimeMs ?? 0,
        generatedAt: cached.generatedAt,
      };
      setResult(cachedResult);
      setStatus('complete');
      return;
    }
  } catch {
    // Cache miss or error — proceed with compilation
  }
}
```

To support the `skipCache` flag, change the `compile` signature:

```typescript
const compile = useCallback(async (skipCache = false) => {
```

And update `retry` to pass `true`:

```typescript
const retry = useCallback(() => {
  compile(true);
}, [compile]);
```

Also add `generatedAt` to the `PipelineResult` interface in `src/pipeline/types.ts`:

```typescript
export interface PipelineResult {
  brief: StructuredBrief;
  reconciliation: ReconciliationResult;
  extractions: SourceExtraction[];
  tokenUsage: { pass1: number; pass2: number; pass3: number; total: number };
  generationTimeMs: number;
  generatedAt?: string;  // ISO 8601, set when loading from cache
}
```

Note: when loading from cache, `brief` needs to be the structured JSON. In `compile.ts` Task 5, we stored `result.brief.agentFormat` in the `markdown` column. We should actually store the full structured brief JSON. Update the `mapResultToCache` function to use `JSON.stringify(result.brief)` for the `markdown` field instead of `result.brief.agentFormat`.

**Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add src/hooks/use-brief.ts src/pipeline/types.ts
git commit -m "✨ feat(brief): auto-load cached briefs from SQLite"
```

---

### Task 7: Show "Compiled X ago" timestamp in BriefContent

**Files:**
- Modify: `src/components/BriefContent.tsx`

**Step 1: Add a relative time helper**

Add a small helper function (no library needed):

```typescript
function timeAgo(isoDate: string): string {
  const seconds = Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}
```

**Step 2: Display the timestamp**

In the BriefContent header area, add a "Compiled X ago" line if `generatedAt` is available on the result. The `BriefContent` component receives `result: PipelineResult` — check if `result.generatedAt` exists and render the relative time.

Add near the existing meta line (tokens/duration):

```tsx
{result.generatedAt && (
  <span style={{ color: "var(--ds-tertiary)", fontSize: "12px" }}>
    Compiled {timeAgo(result.generatedAt)}
  </span>
)}
```

**Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

**Step 4: Commit**

```bash
git add src/components/BriefContent.tsx
git commit -m "✨ feat(brief): show relative compilation timestamp"
```
