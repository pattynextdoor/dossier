# Tauri IPC Command Handlers — Design

**Date:** 2026-03-20
**Status:** Approved

## Goal

Wire up the Rust backend so the frontend can read/write connections, settings, and tickets. This is the plumbing that unblocks source connectors and the settings UI.

## Command Surface

### Connections (4 commands)

| Command | Args | Returns | Purpose |
|---------|------|---------|---------|
| `get_connections` | — | `Vec<Connection>` | List all, for Settings page |
| `get_connection` | `id: String` | `Connection` | Single lookup |
| `save_connection` | `connection: Connection` | `()` | Upsert (insert or replace) |
| `delete_connection` | `id: String` | `()` | Remove a connection |

### Settings (3 commands)

| Command | Args | Returns | Purpose |
|---------|------|---------|---------|
| `get_setting` | `key: String` | `Option<JsonValue>` | Single key lookup |
| `set_setting` | `key: String, value: JsonValue` | `()` | Upsert |
| `delete_setting` | `key: String` | `()` | Remove |

### Tickets (3 commands)

| Command | Args | Returns | Purpose |
|---------|------|---------|---------|
| `get_ticket` | `source_type: String, external_id: String` | `Option<Ticket>` | Lookup by external ID (how the app naturally finds tickets) |
| `save_ticket` | `ticket: Ticket` | `()` | Upsert |
| `list_recent_tickets` | `limit: i64` | `Vec<Ticket>` | Command palette autocomplete, ordered by `last_fetched` desc |

## Rust Types

```rust
#[derive(Debug, Serialize, Deserialize)]
pub struct Connection {
    pub id: String,
    pub source_type: String,
    pub display_name: Option<String>,
    pub status: String,
    pub last_sync: Option<String>,
    pub config: Option<serde_json::Value>,
}

#[derive(Debug, Serialize, Deserialize)]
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
```

Design choices:
- `source_type` and `status` are `String` rather than Rust enums — avoids deserialization failures when adding new source types. TypeScript side has the union types.
- `config` and `raw` are `serde_json::Value` — matches the `JSON` columns in SQLite.
- Settings don't need a struct — just `(String, serde_json::Value)` key-value pairs.

## Error Handling

All commands return `Result<T, String>`. Human-readable error messages. No typed error enum yet — promote when connectors need programmatic error handling.

## Implementation Patterns

1. **State access** — Each command takes `db: State<Mutex<Connection>>`, locks the mutex, runs the query.
2. **Upserts via `INSERT OR REPLACE`** — Frontend owns IDs (generated via `crypto.randomUUID()`). One SQL statement handles create and update.
3. **JSON columns** — `serde_json::to_string()` on write, `serde_json::from_str()` on read. No SQLite JSON functions at the command layer.
4. **Ticket lookup by external ID** — `get_ticket` queries the unique index `idx_tickets_ext ON tickets(source_type, external_id)`.
5. **Recent tickets** — `ORDER BY last_fetched DESC LIMIT ?` for command palette autocomplete.

## TypeScript Wrapper

New file `src/lib/ipc.ts` — typed functions wrapping `invoke()` from `@tauri-apps/api/core`:

```typescript
// -- Connections --
export async function getConnections(): Promise<ConnectionConfig[]> { ... }
export async function getConnection(id: string): Promise<ConnectionConfig> { ... }
export async function saveConnection(connection: ConnectionConfig): Promise<void> { ... }
export async function deleteConnection(id: string): Promise<void> { ... }

// -- Settings --
export async function getSetting<T = unknown>(key: string): Promise<T | null> { ... }
export async function setSetting<T = unknown>(key: string, value: T): Promise<void> { ... }
export async function deleteSetting(key: string): Promise<void> { ... }

// -- Tickets --
export async function getTicket(sourceType: SourceType, externalId: string): Promise<Ticket | null> { ... }
export async function saveTicket(ticket: Ticket): Promise<void> { ... }
export async function listRecentTickets(limit?: number): Promise<Ticket[]> { ... }
```

Each function calls `invoke('command_name', { args })` and returns the typed result.

## New TypeScript Type

Add `Ticket` interface to `src/types/sources.ts` — the full cached entity (title, status, assignee, etc.), distinct from the lightweight `TicketRef` (just ID + source type).

## File Changes

| File | Action |
|------|--------|
| `src-tauri/src/commands/mod.rs` | Implement 10 commands + Connection/Ticket structs |
| `src-tauri/src/lib.rs` | Register all commands, remove `greet` stub |
| `src-tauri/Cargo.toml` | Ensure `serde` + `serde_json` are explicit dependencies |
| `src/types/sources.ts` | Add `Ticket` interface |
| `src/lib/ipc.ts` | New file — typed IPC wrapper functions |

## Not In Scope

- Source data caching commands (wait for connectors)
- Brief CRUD commands (wait for synthesis pipeline)
- Frontend wrapper caching/optimistic updates
- Typed error enum
