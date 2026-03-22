# Tauri IPC Command Handlers — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Implement 10 Tauri IPC commands so the frontend can read/write connections, settings, and tickets to SQLite.

**Architecture:** Rust command functions take `State<Mutex<Connection>>`, run SQL queries, return serde-serialized results. A TypeScript wrapper layer (`src/lib/ipc.ts`) provides typed functions over `invoke()`. Frontend owns ID generation.

**Tech Stack:** Rust (rusqlite, serde, serde_json, tauri::State), TypeScript (`@tauri-apps/api/core`)

**Design doc:** `docs/plans/2026-03-20-tauri-ipc-commands-design.md`

---

### Task 1: Rust Structs + Connection Commands

**Files:**
- Modify: `src-tauri/src/commands/mod.rs`

**Step 1: Write failing test for `save_connection` and `get_connections`**

Add to the bottom of `src-tauri/src/commands/mod.rs`:

```rust
#[cfg(test)]
mod tests {
    use super::*;
    use crate::db;
    use std::path::Path;
    use std::sync::Mutex;
    use tauri::State;

    /// Helper: create an in-memory DB wrapped in State-compatible Mutex.
    fn test_db() -> Mutex<rusqlite::Connection> {
        let conn = db::init_db(Path::new(":memory:")).expect("init_db should succeed");
        Mutex::new(conn)
    }

    #[test]
    fn save_and_get_connections() {
        let db = test_db();
        let connection = Connection {
            id: "conn-1".into(),
            source_type: "jira".into(),
            display_name: Some("Patty's Jira".into()),
            status: "connected".into(),
            last_sync: Some("2026-03-20T10:00:00Z".into()),
            config: Some(serde_json::json!({"cloud_id": "abc123"})),
        };

        save_connection_impl(&db, connection.clone()).unwrap();

        let all = get_connections_impl(&db).unwrap();
        assert_eq!(all.len(), 1);
        assert_eq!(all[0].id, "conn-1");
        assert_eq!(all[0].source_type, "jira");
        assert_eq!(all[0].display_name, Some("Patty's Jira".into()));
    }
}
```

**Step 2: Run test to verify it fails**

Run: `cd /Users/patty/dev/dossier/src-tauri && cargo test save_and_get_connections -- --nocapture`

Expected: FAIL — `Connection` struct and `_impl` functions don't exist yet.

**Step 3: Implement structs and connection commands**

Write the full contents of `src-tauri/src/commands/mod.rs`:

```rust
use rusqlite::params;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;

// ── Types ──────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Connection {
    pub id: String,
    pub source_type: String,
    pub display_name: Option<String>,
    pub status: String,
    pub last_sync: Option<String>,
    pub config: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Ticket {
    pub id: String,
    pub external_id: String,
    pub source_type: String,
    pub title: Option<String>,
    pub status: Option<String>,
    pub assignee: Option<String>,
    pub project: Option<String>,
    pub url: Option<String>,
    pub last_fetched: Option<String>,
    pub raw: Option<serde_json::Value>,
}

// ── Internal implementations (testable without Tauri runtime) ──────────

fn get_connections_impl(db: &Mutex<rusqlite::Connection>) -> Result<Vec<Connection>, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, source_type, display_name, status, last_sync, config FROM connections")
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| {
            let config_str: Option<String> = row.get(5)?;
            Ok(Connection {
                id: row.get(0)?,
                source_type: row.get(1)?,
                display_name: row.get(2)?,
                status: row.get(3)?,
                last_sync: row.get(4)?,
                config: config_str.and_then(|s| serde_json::from_str(&s).ok()),
            })
        })
        .map_err(|e| e.to_string())?;

    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

fn get_connection_impl(db: &Mutex<rusqlite::Connection>, id: String) -> Result<Connection, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    conn.query_row(
        "SELECT id, source_type, display_name, status, last_sync, config FROM connections WHERE id = ?1",
        params![id],
        |row| {
            let config_str: Option<String> = row.get(5)?;
            Ok(Connection {
                id: row.get(0)?,
                source_type: row.get(1)?,
                display_name: row.get(2)?,
                status: row.get(3)?,
                last_sync: row.get(4)?,
                config: config_str.and_then(|s| serde_json::from_str(&s).ok()),
            })
        },
    )
    .map_err(|e| e.to_string())
}

fn save_connection_impl(db: &Mutex<rusqlite::Connection>, connection: Connection) -> Result<(), String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let config_str = connection.config.map(|v| v.to_string());
    conn.execute(
        "INSERT OR REPLACE INTO connections (id, source_type, display_name, status, last_sync, config)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            connection.id,
            connection.source_type,
            connection.display_name,
            connection.status,
            connection.last_sync,
            config_str,
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

fn delete_connection_impl(db: &Mutex<rusqlite::Connection>, id: String) -> Result<(), String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM connections WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

// ── Tauri commands (thin wrappers over _impl functions) ────────────────

#[tauri::command]
pub fn get_connections(db: tauri::State<Mutex<rusqlite::Connection>>) -> Result<Vec<Connection>, String> {
    get_connections_impl(&db)
}

#[tauri::command]
pub fn get_connection(db: tauri::State<Mutex<rusqlite::Connection>>, id: String) -> Result<Connection, String> {
    get_connection_impl(&db, id)
}

#[tauri::command]
pub fn save_connection(db: tauri::State<Mutex<rusqlite::Connection>>, connection: Connection) -> Result<(), String> {
    save_connection_impl(&db, connection)
}

#[tauri::command]
pub fn delete_connection(db: tauri::State<Mutex<rusqlite::Connection>>, id: String) -> Result<(), String> {
    delete_connection_impl(&db, id)
}
```

Note the pattern: each Tauri command is a thin wrapper that delegates to an `_impl` function. The `_impl` functions take `&Mutex<rusqlite::Connection>` (testable without the Tauri runtime). The Tauri commands take `tauri::State<...>` which derefs to the same thing.

**Step 4: Run test to verify it passes**

Run: `cd /Users/patty/dev/dossier/src-tauri && cargo test save_and_get_connections -- --nocapture`

Expected: PASS

**Step 5: Commit**

```
git add src-tauri/src/commands/mod.rs
git commit -m "feat(ipc): add connection CRUD commands with Rust structs"
```

---

### Task 2: Connection Commands — Additional Tests

**Files:**
- Modify: `src-tauri/src/commands/mod.rs` (tests section)

**Step 1: Add tests for get_connection, delete_connection, and upsert behavior**

Append to the `tests` module:

```rust
    #[test]
    fn get_connection_by_id() {
        let db = test_db();
        let connection = Connection {
            id: "conn-1".into(),
            source_type: "slack".into(),
            display_name: Some("Work Slack".into()),
            status: "connected".into(),
            last_sync: None,
            config: None,
        };
        save_connection_impl(&db, connection).unwrap();

        let result = get_connection_impl(&db, "conn-1".into()).unwrap();
        assert_eq!(result.source_type, "slack");

        let missing = get_connection_impl(&db, "nonexistent".into());
        assert!(missing.is_err());
    }

    #[test]
    fn upsert_connection_overwrites() {
        let db = test_db();
        let v1 = Connection {
            id: "conn-1".into(),
            source_type: "jira".into(),
            display_name: Some("Old Name".into()),
            status: "disconnected".into(),
            last_sync: None,
            config: None,
        };
        save_connection_impl(&db, v1).unwrap();

        let v2 = Connection {
            id: "conn-1".into(),
            source_type: "jira".into(),
            display_name: Some("New Name".into()),
            status: "connected".into(),
            last_sync: Some("2026-03-20T12:00:00Z".into()),
            config: None,
        };
        save_connection_impl(&db, v2).unwrap();

        let all = get_connections_impl(&db).unwrap();
        assert_eq!(all.len(), 1);
        assert_eq!(all[0].display_name, Some("New Name".into()));
        assert_eq!(all[0].status, "connected");
    }

    #[test]
    fn delete_connection_removes_row() {
        let db = test_db();
        let connection = Connection {
            id: "conn-1".into(),
            source_type: "github".into(),
            display_name: None,
            status: "connected".into(),
            last_sync: None,
            config: None,
        };
        save_connection_impl(&db, connection).unwrap();

        delete_connection_impl(&db, "conn-1".into()).unwrap();

        let all = get_connections_impl(&db).unwrap();
        assert!(all.is_empty());
    }
```

**Step 2: Run all tests**

Run: `cd /Users/patty/dev/dossier/src-tauri && cargo test -- --nocapture`

Expected: All PASS

**Step 3: Commit**

```
git add src-tauri/src/commands/mod.rs
git commit -m "test(ipc): add connection get, upsert, and delete tests"
```

---

### Task 3: Settings Commands

**Files:**
- Modify: `src-tauri/src/commands/mod.rs`

**Step 1: Write failing test for settings**

Append to the `tests` module:

```rust
    #[test]
    fn set_and_get_setting() {
        let db = test_db();

        set_setting_impl(&db, "ai_model".into(), serde_json::json!("claude-sonnet")).unwrap();

        let value = get_setting_impl(&db, "ai_model".into()).unwrap();
        assert_eq!(value, Some(serde_json::json!("claude-sonnet")));

        let missing = get_setting_impl(&db, "nonexistent".into()).unwrap();
        assert_eq!(missing, None);
    }

    #[test]
    fn delete_setting_removes_key() {
        let db = test_db();

        set_setting_impl(&db, "theme".into(), serde_json::json!("dark")).unwrap();
        delete_setting_impl(&db, "theme".into()).unwrap();

        let value = get_setting_impl(&db, "theme".into()).unwrap();
        assert_eq!(value, None);
    }
```

**Step 2: Run test to verify it fails**

Run: `cd /Users/patty/dev/dossier/src-tauri && cargo test set_and_get_setting -- --nocapture`

Expected: FAIL — `_impl` functions don't exist.

**Step 3: Implement settings commands**

Add to `src-tauri/src/commands/mod.rs` above the Tauri command wrappers:

```rust
// ── Settings ───────────────────────────────────────────────────────────

fn get_setting_impl(db: &Mutex<rusqlite::Connection>, key: String) -> Result<Option<serde_json::Value>, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let result = conn.query_row(
        "SELECT value FROM settings WHERE key = ?1",
        params![key],
        |row| {
            let value_str: String = row.get(0)?;
            Ok(value_str)
        },
    );

    match result {
        Ok(s) => serde_json::from_str(&s).map(Some).map_err(|e| e.to_string()),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

fn set_setting_impl(db: &Mutex<rusqlite::Connection>, key: String, value: serde_json::Value) -> Result<(), String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT OR REPLACE INTO settings (key, value) VALUES (?1, ?2)",
        params![key, value.to_string()],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

fn delete_setting_impl(db: &Mutex<rusqlite::Connection>, key: String) -> Result<(), String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM settings WHERE key = ?1", params![key])
        .map_err(|e| e.to_string())?;
    Ok(())
}
```

And the Tauri wrappers:

```rust
#[tauri::command]
pub fn get_setting(db: tauri::State<Mutex<rusqlite::Connection>>, key: String) -> Result<Option<serde_json::Value>, String> {
    get_setting_impl(&db, key)
}

#[tauri::command]
pub fn set_setting(db: tauri::State<Mutex<rusqlite::Connection>>, key: String, value: serde_json::Value) -> Result<(), String> {
    set_setting_impl(&db, key, value)
}

#[tauri::command]
pub fn delete_setting(db: tauri::State<Mutex<rusqlite::Connection>>, key: String) -> Result<(), String> {
    delete_setting_impl(&db, key)
}
```

**Step 4: Run tests**

Run: `cd /Users/patty/dev/dossier/src-tauri && cargo test -- --nocapture`

Expected: All PASS

**Step 5: Commit**

```
git add src-tauri/src/commands/mod.rs
git commit -m "feat(ipc): add settings get/set/delete commands"
```

---

### Task 4: Ticket Commands

**Files:**
- Modify: `src-tauri/src/commands/mod.rs`

**Step 1: Write failing test for tickets**

Append to the `tests` module:

```rust
    #[test]
    fn save_and_get_ticket_by_external_id() {
        let db = test_db();
        let ticket = Ticket {
            id: "t-1".into(),
            external_id: "ENG-4521".into(),
            source_type: "jira".into(),
            title: Some("Add retry logic to webhook handler".into()),
            status: Some("In Progress".into()),
            assignee: Some("Alex Kim".into()),
            project: Some("ENG".into()),
            url: Some("https://company.atlassian.net/browse/ENG-4521".into()),
            last_fetched: Some("2026-03-20T10:00:00Z".into()),
            raw: Some(serde_json::json!({"key": "ENG-4521"})),
        };
        save_ticket_impl(&db, ticket).unwrap();

        let found = get_ticket_impl(&db, "jira".into(), "ENG-4521".into()).unwrap();
        assert!(found.is_some());
        let t = found.unwrap();
        assert_eq!(t.title, Some("Add retry logic to webhook handler".into()));

        let missing = get_ticket_impl(&db, "jira".into(), "NOPE-1".into()).unwrap();
        assert!(missing.is_none());
    }

    #[test]
    fn list_recent_tickets_ordered_by_last_fetched() {
        let db = test_db();

        let old = Ticket {
            id: "t-old".into(),
            external_id: "ENG-100".into(),
            source_type: "jira".into(),
            title: Some("Old ticket".into()),
            status: None,
            assignee: None,
            project: None,
            url: None,
            last_fetched: Some("2026-03-01T00:00:00Z".into()),
            raw: None,
        };
        let new = Ticket {
            id: "t-new".into(),
            external_id: "ENG-200".into(),
            source_type: "jira".into(),
            title: Some("New ticket".into()),
            status: None,
            assignee: None,
            project: None,
            url: None,
            last_fetched: Some("2026-03-20T00:00:00Z".into()),
            raw: None,
        };

        save_ticket_impl(&db, old).unwrap();
        save_ticket_impl(&db, new).unwrap();

        let recent = list_recent_tickets_impl(&db, 10).unwrap();
        assert_eq!(recent.len(), 2);
        assert_eq!(recent[0].external_id, "ENG-200"); // newest first
        assert_eq!(recent[1].external_id, "ENG-100");

        let limited = list_recent_tickets_impl(&db, 1).unwrap();
        assert_eq!(limited.len(), 1);
        assert_eq!(limited[0].external_id, "ENG-200");
    }
```

**Step 2: Run test to verify it fails**

Run: `cd /Users/patty/dev/dossier/src-tauri && cargo test save_and_get_ticket -- --nocapture`

Expected: FAIL — `_impl` functions don't exist.

**Step 3: Implement ticket commands**

Add to `src-tauri/src/commands/mod.rs` above the Tauri command wrappers:

```rust
// ── Tickets ────────────────────────────────────────────────────────────

fn read_ticket_row(row: &rusqlite::Row) -> rusqlite::Result<Ticket> {
    let raw_str: Option<String> = row.get(9)?;
    Ok(Ticket {
        id: row.get(0)?,
        external_id: row.get(1)?,
        source_type: row.get(2)?,
        title: row.get(3)?,
        status: row.get(4)?,
        assignee: row.get(5)?,
        project: row.get(6)?,
        url: row.get(7)?,
        last_fetched: row.get(8)?,
        raw: raw_str.and_then(|s| serde_json::from_str(&s).ok()),
    })
}

fn get_ticket_impl(
    db: &Mutex<rusqlite::Connection>,
    source_type: String,
    external_id: String,
) -> Result<Option<Ticket>, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let result = conn.query_row(
        "SELECT id, external_id, source_type, title, status, assignee, project, url, last_fetched, raw
         FROM tickets WHERE source_type = ?1 AND external_id = ?2",
        params![source_type, external_id],
        read_ticket_row,
    );

    match result {
        Ok(t) => Ok(Some(t)),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

fn save_ticket_impl(db: &Mutex<rusqlite::Connection>, ticket: Ticket) -> Result<(), String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let raw_str = ticket.raw.map(|v| v.to_string());
    conn.execute(
        "INSERT OR REPLACE INTO tickets (id, external_id, source_type, title, status, assignee, project, url, last_fetched, raw)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        params![
            ticket.id,
            ticket.external_id,
            ticket.source_type,
            ticket.title,
            ticket.status,
            ticket.assignee,
            ticket.project,
            ticket.url,
            ticket.last_fetched,
            raw_str,
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

fn list_recent_tickets_impl(db: &Mutex<rusqlite::Connection>, limit: i64) -> Result<Vec<Ticket>, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, external_id, source_type, title, status, assignee, project, url, last_fetched, raw
             FROM tickets ORDER BY last_fetched DESC LIMIT ?1",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt.query_map(params![limit], read_ticket_row).map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}
```

And the Tauri wrappers:

```rust
#[tauri::command]
pub fn get_ticket(
    db: tauri::State<Mutex<rusqlite::Connection>>,
    source_type: String,
    external_id: String,
) -> Result<Option<Ticket>, String> {
    get_ticket_impl(&db, source_type, external_id)
}

#[tauri::command]
pub fn save_ticket(db: tauri::State<Mutex<rusqlite::Connection>>, ticket: Ticket) -> Result<(), String> {
    save_ticket_impl(&db, ticket)
}

#[tauri::command]
pub fn list_recent_tickets(db: tauri::State<Mutex<rusqlite::Connection>>, limit: i64) -> Result<Vec<Ticket>, String> {
    list_recent_tickets_impl(&db, limit)
}
```

**Step 4: Run tests**

Run: `cd /Users/patty/dev/dossier/src-tauri && cargo test -- --nocapture`

Expected: All PASS

**Step 5: Commit**

```
git add src-tauri/src/commands/mod.rs
git commit -m "feat(ipc): add ticket get/save/list-recent commands"
```

---

### Task 5: Register Commands in lib.rs

**Files:**
- Modify: `src-tauri/src/lib.rs`

**Step 1: Update lib.rs to register all commands and remove greet stub**

Replace the full contents of `src-tauri/src/lib.rs`:

```rust
use std::sync::Mutex;

mod commands;
mod connectors;
mod db;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            // Connections
            commands::get_connections,
            commands::get_connection,
            commands::save_connection,
            commands::delete_connection,
            // Settings
            commands::get_setting,
            commands::set_setting,
            commands::delete_setting,
            // Tickets
            commands::get_ticket,
            commands::save_ticket,
            commands::list_recent_tickets,
        ])
        .setup(|app| {
            use tauri::Manager;

            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;

            let conn = db::init_db(&data_dir.join("dossier.db"))
                .expect("failed to initialize database");

            app.manage(Mutex::new(conn));

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

**Step 2: Verify it compiles**

Run: `cd /Users/patty/dev/dossier/src-tauri && cargo build`

Expected: Compiles with no errors. The `greet` function and its import are gone.

**Step 3: Run full test suite**

Run: `cd /Users/patty/dev/dossier/src-tauri && cargo test -- --nocapture`

Expected: All PASS

**Step 4: Commit**

```
git add src-tauri/src/lib.rs
git commit -m "feat(ipc): register all 10 commands and remove greet stub"
```

---

### Task 6: TypeScript Ticket Type

**Files:**
- Modify: `src/types/sources.ts`
- Modify: `src/types/index.ts`

**Step 1: Add Ticket interface to sources.ts**

Add after the `TicketRef` interface in `src/types/sources.ts`:

```typescript
/** Full cached ticket entity from the database. */
export interface Ticket {
  id: string;
  externalId: string;
  sourceType: SourceType;
  title?: string;
  status?: string;
  assignee?: string;
  project?: string;
  url?: string;
  lastFetched?: string;
  raw?: unknown;
}
```

Note: `TicketRef` is the lightweight pointer (just ID + source type). `Ticket` is the full cached entity with all metadata. The Rust struct uses `snake_case` but Tauri auto-converts to `camelCase` when serializing to the frontend.

**Step 2: Re-export Ticket from index.ts**

Update the sources re-export line in `src/types/index.ts` to include `Ticket`:

```typescript
export type {
  SourceType,
  ConnectionStatus,
  TicketRef,
  Ticket,
  SourceChunk,
  SourcePayload,
  FetchOpts,
  SourceConnector,
  PreparedExtraction,
} from './sources';
```

**Step 3: Verify TypeScript compiles**

Run: `cd /Users/patty/dev/dossier && npx tsc --noEmit`

Expected: No errors

**Step 4: Commit**

```
git add src/types/sources.ts src/types/index.ts
git commit -m "feat(types): add Ticket interface for cached ticket entities"
```

---

### Task 7: TypeScript IPC Wrapper

**Files:**
- Create: `src/lib/ipc.ts`

**Step 1: Create the typed wrapper**

Create `src/lib/ipc.ts`:

```typescript
import { invoke } from '@tauri-apps/api/core';
import type { ConnectionConfig } from '@/types/settings';
import type { Ticket, SourceType } from '@/types/sources';

// ── Connections ────────────────────────────────────────────────────────

export async function getConnections(): Promise<ConnectionConfig[]> {
  return invoke('get_connections');
}

export async function getConnection(id: string): Promise<ConnectionConfig> {
  return invoke('get_connection', { id });
}

export async function saveConnection(connection: ConnectionConfig): Promise<void> {
  return invoke('save_connection', { connection });
}

export async function deleteConnection(id: string): Promise<void> {
  return invoke('delete_connection', { id });
}

// ── Settings ───────────────────────────────────────────────────────────

export async function getSetting<T = unknown>(key: string): Promise<T | null> {
  return invoke('get_setting', { key });
}

export async function setSetting<T = unknown>(key: string, value: T): Promise<void> {
  return invoke('set_setting', { key, value });
}

export async function deleteSetting(key: string): Promise<void> {
  return invoke('delete_setting', { key });
}

// ── Tickets ────────────────────────────────────────────────────────────

export async function getTicket(sourceType: SourceType, externalId: string): Promise<Ticket | null> {
  return invoke('get_ticket', { sourceType, externalId });
}

export async function saveTicket(ticket: Ticket): Promise<void> {
  return invoke('save_ticket', { ticket });
}

export async function listRecentTickets(limit: number = 20): Promise<Ticket[]> {
  return invoke('list_recent_tickets', { limit });
}
```

Note: Tauri's `invoke()` auto-converts `camelCase` JS args to `snake_case` Rust params. The return types are automatically deserialized from the Rust serde output.

**Step 2: Verify TypeScript compiles**

Run: `cd /Users/patty/dev/dossier && npx tsc --noEmit`

Expected: No errors

**Step 3: Commit**

```
git add src/lib/ipc.ts
git commit -m "feat(ipc): add typed TypeScript wrapper for all 10 IPC commands"
```

---

### Task 8: Verify Full Build

**Step 1: Run Rust tests**

Run: `cd /Users/patty/dev/dossier/src-tauri && cargo test -- --nocapture`

Expected: All PASS

**Step 2: Run TypeScript type check**

Run: `cd /Users/patty/dev/dossier && npx tsc --noEmit`

Expected: No errors

**Step 3: Run full Tauri dev build**

Run: `cd /Users/patty/dev/dossier && npm run tauri dev`

Expected: App launches, no console errors. The IPC commands are registered but not called by the UI yet — that's fine, the plumbing is in place.

**Step 4: Stop the dev server and commit if any fixes were needed**
