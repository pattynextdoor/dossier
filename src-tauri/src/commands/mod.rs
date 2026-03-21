// Tauri IPC command handlers
// All frontend-to-backend communication goes through these commands
//
// Architecture: each command group has `_impl` functions that take
// `&Mutex<rusqlite::Connection>` so they can be tested without the
// Tauri runtime. The public `#[tauri::command]` wrappers simply
// extract the State and delegate.

use rusqlite::params;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;

// ---------------------------------------------------------------------------
// Structs
// ---------------------------------------------------------------------------

/// Mirrors the `connections` table. The `config` field holds arbitrary
/// JSON (OAuth tokens, workspace URLs, etc.) and is round-tripped
/// through `serde_json::Value` so the frontend can work with it as a
/// plain object.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Connection {
    pub id: String,
    pub source_type: String,
    pub display_name: Option<String>,
    pub status: String,
    pub last_sync: Option<String>,
    pub config: Option<serde_json::Value>,
}

/// Mirrors the `tickets` table. `raw` stores the full API response
/// so we never lose data even if our schema evolves.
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

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/// Shared row-mapping for the tickets table.  Extracts all columns in
/// SELECT order and deserializes the JSON `raw` column back into a
/// `serde_json::Value`.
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

// ---------------------------------------------------------------------------
// Connection commands — _impl layer
// ---------------------------------------------------------------------------

fn get_connections_impl(
    db: &Mutex<rusqlite::Connection>,
) -> Result<Vec<Connection>, String> {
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

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}

fn get_connection_impl(
    db: &Mutex<rusqlite::Connection>,
    id: &str,
) -> Result<Connection, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    conn.query_row(
        "SELECT id, source_type, display_name, status, last_sync, config FROM connections WHERE id = ?1",
        params![id],
        |row| {
            let cs: Option<String> = row.get(5)?;
            Ok((
                Connection {
                    id: row.get(0)?,
                    source_type: row.get(1)?,
                    display_name: row.get(2)?,
                    status: row.get(3)?,
                    last_sync: row.get(4)?,
                    config: None, // placeholder, filled below
                },
                cs,
            ))
        },
    )
    .map(|(mut c, cs)| {
        c.config = cs.and_then(|s| serde_json::from_str(&s).ok());
        c
    })
    .map_err(|e| e.to_string())
}

fn save_connection_impl(
    db: &Mutex<rusqlite::Connection>,
    connection: &Connection,
) -> Result<(), String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let config_json = connection
        .config
        .as_ref()
        .map(|v| serde_json::to_string(v).unwrap_or_default());

    conn.execute(
        "INSERT OR REPLACE INTO connections (id, source_type, display_name, status, last_sync, config)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            connection.id,
            connection.source_type,
            connection.display_name,
            connection.status,
            connection.last_sync,
            config_json,
        ],
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

fn delete_connection_impl(
    db: &Mutex<rusqlite::Connection>,
    id: &str,
) -> Result<(), String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM connections WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Settings commands — _impl layer
// ---------------------------------------------------------------------------

fn get_setting_impl(
    db: &Mutex<rusqlite::Connection>,
    key: &str,
) -> Result<Option<serde_json::Value>, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let result = conn.query_row(
        "SELECT value FROM settings WHERE key = ?1",
        params![key],
        |row| {
            let val_str: String = row.get(0)?;
            Ok(val_str)
        },
    );

    match result {
        Ok(val_str) => serde_json::from_str(&val_str).map(Some).map_err(|e| e.to_string()),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

fn set_setting_impl(
    db: &Mutex<rusqlite::Connection>,
    key: &str,
    value: &serde_json::Value,
) -> Result<(), String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let value_json = serde_json::to_string(value).map_err(|e| e.to_string())?;

    conn.execute(
        "INSERT OR REPLACE INTO settings (key, value) VALUES (?1, ?2)",
        params![key, value_json],
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

fn delete_setting_impl(
    db: &Mutex<rusqlite::Connection>,
    key: &str,
) -> Result<(), String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM settings WHERE key = ?1", params![key])
        .map_err(|e| e.to_string())?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Ticket commands — _impl layer
// ---------------------------------------------------------------------------

fn get_ticket_impl(
    db: &Mutex<rusqlite::Connection>,
    source_type: &str,
    external_id: &str,
) -> Result<Option<Ticket>, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let result = conn.query_row(
        "SELECT id, external_id, source_type, title, status, assignee, project, url, last_fetched, raw
         FROM tickets WHERE source_type = ?1 AND external_id = ?2",
        params![source_type, external_id],
        read_ticket_row,
    );

    match result {
        Ok(ticket) => Ok(Some(ticket)),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

fn save_ticket_impl(
    db: &Mutex<rusqlite::Connection>,
    ticket: &Ticket,
) -> Result<(), String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let raw_json = ticket
        .raw
        .as_ref()
        .map(|v| serde_json::to_string(v).unwrap_or_default());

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
            raw_json,
        ],
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

fn list_recent_tickets_impl(
    db: &Mutex<rusqlite::Connection>,
    limit: u32,
) -> Result<Vec<Ticket>, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, external_id, source_type, title, status, assignee, project, url, last_fetched, raw
             FROM tickets ORDER BY last_fetched DESC LIMIT ?1",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map(params![limit], read_ticket_row)
        .map_err(|e| e.to_string())?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}

// ---------------------------------------------------------------------------
// Tauri command wrappers
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn get_connections(
    db: tauri::State<Mutex<rusqlite::Connection>>,
) -> Result<Vec<Connection>, String> {
    get_connections_impl(&db)
}

#[tauri::command]
pub fn get_connection(
    db: tauri::State<Mutex<rusqlite::Connection>>,
    id: String,
) -> Result<Connection, String> {
    get_connection_impl(&db, &id)
}

#[tauri::command]
pub fn save_connection(
    db: tauri::State<Mutex<rusqlite::Connection>>,
    connection: Connection,
) -> Result<(), String> {
    save_connection_impl(&db, &connection)
}

#[tauri::command]
pub fn delete_connection(
    db: tauri::State<Mutex<rusqlite::Connection>>,
    id: String,
) -> Result<(), String> {
    delete_connection_impl(&db, &id)
}

#[tauri::command]
pub fn get_setting(
    db: tauri::State<Mutex<rusqlite::Connection>>,
    key: String,
) -> Result<Option<serde_json::Value>, String> {
    get_setting_impl(&db, &key)
}

#[tauri::command]
pub fn set_setting(
    db: tauri::State<Mutex<rusqlite::Connection>>,
    key: String,
    value: serde_json::Value,
) -> Result<(), String> {
    set_setting_impl(&db, &key, &value)
}

#[tauri::command]
pub fn delete_setting(
    db: tauri::State<Mutex<rusqlite::Connection>>,
    key: String,
) -> Result<(), String> {
    delete_setting_impl(&db, &key)
}

#[tauri::command]
pub fn get_ticket(
    db: tauri::State<Mutex<rusqlite::Connection>>,
    source_type: String,
    external_id: String,
) -> Result<Option<Ticket>, String> {
    get_ticket_impl(&db, &source_type, &external_id)
}

#[tauri::command]
pub fn save_ticket(
    db: tauri::State<Mutex<rusqlite::Connection>>,
    ticket: Ticket,
) -> Result<(), String> {
    save_ticket_impl(&db, &ticket)
}

#[tauri::command]
pub fn list_recent_tickets(
    db: tauri::State<Mutex<rusqlite::Connection>>,
    limit: u32,
) -> Result<Vec<Ticket>, String> {
    list_recent_tickets_impl(&db, limit)
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    /// Creates an in-memory SQLite database with the full schema applied,
    /// wrapped in a Mutex so the _impl functions can lock it.
    fn test_db() -> Mutex<rusqlite::Connection> {
        let conn = crate::db::init_db(Path::new(":memory:"))
            .expect("init_db should succeed on :memory:");
        Mutex::new(conn)
    }

    fn make_connection(id: &str, source_type: &str) -> Connection {
        Connection {
            id: id.to_string(),
            source_type: source_type.to_string(),
            display_name: Some(format!("Test {}", id)),
            status: "connected".to_string(),
            last_sync: Some("2026-03-20T00:00:00Z".to_string()),
            config: Some(serde_json::json!({"token": "abc"})),
        }
    }

    fn make_ticket(id: &str, external_id: &str, source_type: &str, last_fetched: &str) -> Ticket {
        Ticket {
            id: id.to_string(),
            external_id: external_id.to_string(),
            source_type: source_type.to_string(),
            title: Some(format!("Ticket {}", external_id)),
            status: Some("open".to_string()),
            assignee: Some("dev@example.com".to_string()),
            project: Some("PROJ".to_string()),
            url: Some(format!("https://example.com/{}", external_id)),
            last_fetched: Some(last_fetched.to_string()),
            raw: Some(serde_json::json!({"key": external_id})),
        }
    }

    // -- Connection tests ---------------------------------------------------

    #[test]
    fn save_and_get_connections() {
        let db = test_db();
        let c = make_connection("conn-1", "jira");

        save_connection_impl(&db, &c).expect("save should succeed");

        let all = get_connections_impl(&db).expect("get_connections should succeed");
        assert_eq!(all.len(), 1);
        assert_eq!(all[0].id, "conn-1");
        assert_eq!(all[0].source_type, "jira");
        assert_eq!(all[0].config, Some(serde_json::json!({"token": "abc"})));
    }

    #[test]
    fn get_connection_by_id() {
        let db = test_db();
        save_connection_impl(&db, &make_connection("conn-2", "slack"))
            .expect("save should succeed");

        let found = get_connection_impl(&db, "conn-2").expect("should find connection");
        assert_eq!(found.source_type, "slack");

        let err = get_connection_impl(&db, "nonexistent");
        assert!(err.is_err(), "nonexistent id should return an error");
    }

    #[test]
    fn upsert_connection_overwrites() {
        let db = test_db();
        let mut c = make_connection("conn-3", "github");
        save_connection_impl(&db, &c).expect("first save");

        c.display_name = Some("Updated".to_string());
        c.status = "disconnected".to_string();
        save_connection_impl(&db, &c).expect("second save (upsert)");

        let all = get_connections_impl(&db).expect("get_connections");
        assert_eq!(all.len(), 1, "upsert should not create a second row");
        assert_eq!(all[0].display_name, Some("Updated".to_string()));
        assert_eq!(all[0].status, "disconnected");
    }

    #[test]
    fn delete_connection_removes_row() {
        let db = test_db();
        save_connection_impl(&db, &make_connection("conn-4", "confluence"))
            .expect("save");

        delete_connection_impl(&db, "conn-4").expect("delete should succeed");

        let all = get_connections_impl(&db).expect("get_connections");
        assert!(all.is_empty(), "connections should be empty after delete");
    }

    // -- Settings tests -----------------------------------------------------

    #[test]
    fn set_and_get_setting() {
        let db = test_db();
        let val = serde_json::json!({"theme": "dark", "fontSize": 14});

        set_setting_impl(&db, "ui_prefs", &val).expect("set should succeed");

        let got = get_setting_impl(&db, "ui_prefs")
            .expect("get should succeed")
            .expect("should return Some");
        assert_eq!(got, val);

        let missing = get_setting_impl(&db, "nonexistent")
            .expect("get nonexistent should succeed");
        assert!(missing.is_none(), "nonexistent key should return None");
    }

    #[test]
    fn delete_setting_removes_key() {
        let db = test_db();
        set_setting_impl(&db, "api_key", &serde_json::json!("secret"))
            .expect("set");

        delete_setting_impl(&db, "api_key").expect("delete should succeed");

        let got = get_setting_impl(&db, "api_key").expect("get after delete");
        assert!(got.is_none(), "deleted setting should return None");
    }

    // -- Ticket tests -------------------------------------------------------

    #[test]
    fn save_and_get_ticket_by_external_id() {
        let db = test_db();
        let t = make_ticket("t-1", "PROJ-100", "jira", "2026-03-20T12:00:00Z");

        save_ticket_impl(&db, &t).expect("save should succeed");

        let found = get_ticket_impl(&db, "jira", "PROJ-100")
            .expect("get should succeed")
            .expect("should return Some");
        assert_eq!(found.id, "t-1");
        assert_eq!(found.title, Some("Ticket PROJ-100".to_string()));
        assert_eq!(found.raw, Some(serde_json::json!({"key": "PROJ-100"})));

        let missing = get_ticket_impl(&db, "jira", "NONEXISTENT")
            .expect("get nonexistent should succeed");
        assert!(missing.is_none(), "nonexistent ticket should return None");
    }

    #[test]
    fn list_recent_tickets_ordered_by_last_fetched() {
        let db = test_db();

        // Save older ticket first, then newer one
        let older = make_ticket("t-old", "OLD-1", "jira", "2026-03-18T00:00:00Z");
        let newer = make_ticket("t-new", "NEW-1", "jira", "2026-03-20T00:00:00Z");

        save_ticket_impl(&db, &older).expect("save older");
        save_ticket_impl(&db, &newer).expect("save newer");

        // Without limit constraint, newest should come first
        let all = list_recent_tickets_impl(&db, 10).expect("list should succeed");
        assert_eq!(all.len(), 2);
        assert_eq!(all[0].id, "t-new", "newest ticket should be first");
        assert_eq!(all[1].id, "t-old", "oldest ticket should be second");

        // Limit to 1 should return only the newest
        let limited = list_recent_tickets_impl(&db, 1).expect("list with limit");
        assert_eq!(limited.len(), 1);
        assert_eq!(limited[0].id, "t-new");
    }
}
