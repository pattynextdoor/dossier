pub mod license;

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
#[serde(rename_all = "camelCase")]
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
#[serde(rename_all = "camelCase")]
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

/// Mirrors the `brief_people` table. Tracks individuals mentioned
/// across sources and their inferred role/stance in the ticket context.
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

/// Mirrors the `brief_contradictions` table. Captures conflicting
/// information found across different sources during reconciliation.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BriefContradiction {
    pub id: String,
    pub brief_id: String,
    pub severity: String,
    pub description: String,
    pub source_a: Option<String>,
    pub source_b: Option<String>,
    pub resolved: Option<bool>,
}

/// Mirrors the `brief_extractions` table. Stores per-source extraction
/// results with content hashes for delta-aware recompilation.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BriefExtraction {
    pub id: String,
    pub brief_id: String,
    pub source_type: String,
    pub content_hash: String,
    pub facts: serde_json::Value,
    pub token_usage: Option<serde_json::Value>,
    pub created_at: String,
}

/// Mirrors the `briefs` table with nested people and contradictions.
/// This is the full brief representation returned when viewing a single brief.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Brief {
    pub id: String,
    pub ticket_id: String,
    pub version: i64,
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
    pub extractions: Vec<BriefExtraction>,
}

/// Lightweight brief representation for list views. Omits the full
/// markdown content and nested collections to keep list queries fast.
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

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/// Shared row-mapping for the connections table. Extracts all columns in
/// SELECT order and deserializes the JSON `config` column.
fn read_connection_row(row: &rusqlite::Row) -> rusqlite::Result<Connection> {
    let config_str: Option<String> = row.get(5)?;
    Ok(Connection {
        id: row.get(0)?,
        source_type: row.get(1)?,
        display_name: row.get(2)?,
        status: row.get(3)?,
        last_sync: row.get(4)?,
        config: config_str.and_then(|s| serde_json::from_str(&s).ok()),
    })
}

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

/// Row-mapping for the briefs table. People and contradictions are loaded
/// separately, so they start as empty vecs here.
fn read_brief_row(row: &rusqlite::Row) -> rusqlite::Result<Brief> {
    let sources_used_str: Option<String> = row.get(5)?;
    let pass2_reconciled_str: Option<String> = row.get(7)?;
    let token_usage_str: Option<String> = row.get(11)?;

    Ok(Brief {
        id: row.get(0)?,
        ticket_id: row.get(1)?,
        version: row.get(2)?,
        status: row.get(3)?,
        generated_at: row.get(4)?,
        sources_used: sources_used_str.and_then(|s| serde_json::from_str(&s).ok()),
        input_hash: row.get(6)?,
        pass2_reconciled: pass2_reconciled_str.and_then(|s| serde_json::from_str(&s).ok()),
        markdown: row.get(8)?,
        agent_format: row.get(9)?,
        generation_time_ms: row.get(10)?,
        token_usage: token_usage_str.and_then(|s| serde_json::from_str(&s).ok()),
        people: Vec::new(),
        contradictions: Vec::new(),
        extractions: Vec::new(),
    })
}

/// Row-mapping for the lightweight brief summary used in list views.
fn read_brief_summary_row(row: &rusqlite::Row) -> rusqlite::Result<BriefSummary> {
    // SELECT order: id(0), ticket_id(1), status(2), generated_at(3),
    //               sources_used(4), generation_time_ms(5), token_usage(6)
    let sources_used_str: Option<String> = row.get(4)?;
    let token_usage_str: Option<String> = row.get(6)?;

    Ok(BriefSummary {
        id: row.get(0)?,
        ticket_id: row.get(1)?,
        status: row.get(2)?,
        generated_at: row.get(3)?,
        sources_used: sources_used_str.and_then(|s| serde_json::from_str(&s).ok()),
        generation_time_ms: row.get(5)?,
        token_usage: token_usage_str.and_then(|s| serde_json::from_str(&s).ok()),
    })
}

/// Row-mapping for the brief_extractions table. Deserializes the JSON
/// `facts` and `token_usage` columns back into serde_json::Value.
fn read_brief_extraction_row(row: &rusqlite::Row) -> rusqlite::Result<BriefExtraction> {
    let facts_str: String = row.get(4)?;
    let token_usage_str: Option<String> = row.get(5)?;

    Ok(BriefExtraction {
        id: row.get(0)?,
        brief_id: row.get(1)?,
        source_type: row.get(2)?,
        content_hash: row.get(3)?,
        facts: serde_json::from_str(&facts_str).unwrap_or(serde_json::Value::Null),
        token_usage: token_usage_str.and_then(|s| serde_json::from_str(&s).ok()),
        created_at: row.get(6)?,
    })
}

/// Row-mapping for the brief_people table.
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

/// Row-mapping for the brief_contradictions table. The `resolved` column
/// is stored as INTEGER (0/1) in SQLite but exposed as Option<bool> in Rust.
fn read_brief_contradiction_row(row: &rusqlite::Row) -> rusqlite::Result<BriefContradiction> {
    let resolved_int: Option<i64> = row.get(6)?;

    Ok(BriefContradiction {
        id: row.get(0)?,
        brief_id: row.get(1)?,
        severity: row.get(2)?,
        description: row.get(3)?,
        source_a: row.get(4)?,
        source_b: row.get(5)?,
        resolved: resolved_int.map(|v| v != 0),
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
        .query_map([], read_connection_row)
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
        read_connection_row,
    )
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
// Brief commands — _impl layer
// ---------------------------------------------------------------------------

/// Returns the most recent brief for a given ticket, including its
/// people and contradictions loaded via separate queries.
fn get_brief_impl(
    db: &Mutex<rusqlite::Connection>,
    ticket_id: &str,
) -> Result<Option<Brief>, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;

    // Fetch the most recent brief for this ticket.
    let result = conn.query_row(
        "SELECT id, ticket_id, version, status, generated_at, sources_used,
                input_hash, pass2_reconciled, markdown, agent_format,
                generation_time_ms, token_usage
         FROM briefs WHERE ticket_id = ?1
         ORDER BY generated_at DESC LIMIT 1",
        params![ticket_id],
        read_brief_row,
    );

    let mut brief = match result {
        Ok(b) => b,
        Err(rusqlite::Error::QueryReturnedNoRows) => return Ok(None),
        Err(e) => return Err(e.to_string()),
    };

    // Load associated people.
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

    // Load associated contradictions.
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

    // Load associated extractions.
    let mut ext_stmt = conn
        .prepare(
            "SELECT id, brief_id, source_type, content_hash, facts, token_usage, created_at
             FROM brief_extractions WHERE brief_id = ?1",
        )
        .map_err(|e| e.to_string())?;

    brief.extractions = ext_stmt
        .query_map(params![brief.id], read_brief_extraction_row)
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    Ok(Some(brief))
}

/// Saves a brief by replacing any existing brief for the same ticket_id.
/// This is a "replace" strategy: delete old data, then insert fresh rows.
/// Using a transaction ensures we never end up with orphaned children.
fn save_brief_impl(
    db: &Mutex<rusqlite::Connection>,
    brief: &Brief,
) -> Result<(), String> {
    // --- Quota enforcement (the law) ---
    let quota = license::check_quota_impl(db)?;
    if !quota.allowed {
        return Err(format!(
            "QUOTA_EXCEEDED:{}:{}:{}",
            quota.used, quota.limit, quota.resets_at
        ));
    }

    let conn = db.lock().map_err(|e| e.to_string())?;

    // Delete any existing briefs (and their children) for this ticket.
    // Children must be deleted first due to foreign key constraints.
    let mut stmt = conn
        .prepare("SELECT id FROM briefs WHERE ticket_id = ?1")
        .map_err(|e| e.to_string())?;
    let existing_ids: Vec<String> = stmt
        .query_map(params![brief.ticket_id], |row| row.get(0))
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    drop(stmt);

    for old_id in &existing_ids {
        conn.execute("DELETE FROM brief_extractions WHERE brief_id = ?1", params![old_id])
            .map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM brief_contradictions WHERE brief_id = ?1", params![old_id])
            .map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM brief_people WHERE brief_id = ?1", params![old_id])
            .map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM briefs WHERE id = ?1", params![old_id])
            .map_err(|e| e.to_string())?;
    }

    // Serialize JSON fields for the briefs table.
    let sources_used_json = brief
        .sources_used
        .as_ref()
        .map(|v| serde_json::to_string(v).unwrap_or_default());
    let pass2_reconciled_json = brief
        .pass2_reconciled
        .as_ref()
        .map(|v| serde_json::to_string(v).unwrap_or_default());
    let token_usage_json = brief
        .token_usage
        .as_ref()
        .map(|v| serde_json::to_string(v).unwrap_or_default());

    conn.execute(
        "INSERT INTO briefs (id, ticket_id, version, status, generated_at, sources_used,
                             input_hash, pass2_reconciled, markdown, agent_format,
                             generation_time_ms, token_usage)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
        params![
            brief.id,
            brief.ticket_id,
            brief.version,
            brief.status,
            brief.generated_at,
            sources_used_json,
            brief.input_hash,
            pass2_reconciled_json,
            brief.markdown,
            brief.agent_format,
            brief.generation_time_ms,
            token_usage_json,
        ],
    )
    .map_err(|e| e.to_string())?;

    // Insert people rows.
    for person in &brief.people {
        let sources_json = person
            .sources
            .as_ref()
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
        )
        .map_err(|e| e.to_string())?;
    }

    // Insert contradiction rows.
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
                contra.resolved.map(|v| v as i64),
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    // Insert extraction rows.
    for ext in &brief.extractions {
        let facts_json = serde_json::to_string(&ext.facts).unwrap_or_default();
        let token_usage_json = ext
            .token_usage
            .as_ref()
            .map(|v| serde_json::to_string(v).unwrap_or_default());

        conn.execute(
            "INSERT INTO brief_extractions (id, brief_id, source_type, content_hash, facts, token_usage, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                ext.id,
                brief.id,
                ext.source_type,
                ext.content_hash,
                facts_json,
                token_usage_json,
                ext.created_at,
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    Ok(())
}

/// Returns a list of brief summaries ordered by most recent first.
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

/// Deletes a brief and its associated people and contradictions.
/// Children are deleted first to respect foreign key constraints.
fn delete_brief_impl(
    db: &Mutex<rusqlite::Connection>,
    id: &str,
) -> Result<(), String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM brief_extractions WHERE brief_id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM brief_contradictions WHERE brief_id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM brief_people WHERE brief_id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM briefs WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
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

    // -- Brief tests --------------------------------------------------------

    /// Creates a Brief with one person and one contradiction for testing.
    /// Requires a ticket to already exist (FK constraint).
    fn make_brief(id: &str, ticket_id: &str, generated_at: &str) -> Brief {
        Brief {
            id: id.to_string(),
            ticket_id: ticket_id.to_string(),
            version: 1,
            status: "complete".to_string(),
            generated_at: generated_at.to_string(),
            sources_used: Some(serde_json::json!(["jira", "slack"])),
            input_hash: Some("abc123".to_string()),
            pass2_reconciled: Some(serde_json::json!({"merged": true})),
            markdown: Some("# Brief\nSome content".to_string()),
            agent_format: Some("structured".to_string()),
            generation_time_ms: Some(1500),
            token_usage: Some(serde_json::json!({"input": 1000, "output": 500})),
            people: vec![BriefPerson {
                id: format!("{}-person-1", id),
                brief_id: id.to_string(),
                name: "Alice".to_string(),
                role: Some("engineer".to_string()),
                stance: Some("supportive".to_string()),
                activity_level: Some("high".to_string()),
                sources: Some(serde_json::json!(["jira", "slack"])),
            }],
            contradictions: vec![BriefContradiction {
                id: format!("{}-contra-1", id),
                brief_id: id.to_string(),
                severity: "medium".to_string(),
                description: "Timeline mismatch between Jira and Slack".to_string(),
                source_a: Some("jira".to_string()),
                source_b: Some("slack".to_string()),
                resolved: Some(false),
            }],
            extractions: vec![BriefExtraction {
                id: format!("{}-ext-1", id),
                brief_id: id.to_string(),
                source_type: "jira".to_string(),
                content_hash: "abc123hash".to_string(),
                facts: serde_json::json!({"summary": "Test extraction"}),
                token_usage: Some(serde_json::json!({"input": 100, "output": 50})),
                created_at: generated_at.to_string(),
            }],
        }
    }

    #[test]
    fn save_and_get_brief() {
        let db = test_db();
        // Briefs have a FK to tickets, so create the ticket first.
        let ticket = make_ticket("t-1", "PROJ-100", "jira", "2026-03-20T12:00:00Z");
        save_ticket_impl(&db, &ticket).expect("save ticket");

        let brief = make_brief("b-1", "t-1", "2026-03-20T12:30:00Z");
        save_brief_impl(&db, &brief).expect("save brief");

        let found = get_brief_impl(&db, "t-1")
            .expect("get should succeed")
            .expect("should return Some");

        assert_eq!(found.id, "b-1");
        assert_eq!(found.ticket_id, "t-1");
        assert_eq!(found.version, 1);
        assert_eq!(found.status, "complete");
        assert_eq!(found.markdown, Some("# Brief\nSome content".to_string()));
        assert_eq!(found.sources_used, Some(serde_json::json!(["jira", "slack"])));
        assert_eq!(found.token_usage, Some(serde_json::json!({"input": 1000, "output": 500})));
        assert_eq!(found.generation_time_ms, Some(1500));

        // Verify nested people
        assert_eq!(found.people.len(), 1);
        assert_eq!(found.people[0].name, "Alice");
        assert_eq!(found.people[0].role, Some("engineer".to_string()));
        assert_eq!(found.people[0].sources, Some(serde_json::json!(["jira", "slack"])));

        // Verify nested contradictions
        assert_eq!(found.contradictions.len(), 1);
        assert_eq!(found.contradictions[0].severity, "medium");
        assert_eq!(found.contradictions[0].resolved, Some(false));

        // Verify nested extractions
        assert_eq!(found.extractions.len(), 1);
        assert_eq!(found.extractions[0].source_type, "jira");
        assert_eq!(found.extractions[0].content_hash, "abc123hash");
    }

    #[test]
    fn save_brief_overwrites_existing() {
        let db = test_db();
        let ticket = make_ticket("t-2", "PROJ-200", "jira", "2026-03-20T12:00:00Z");
        save_ticket_impl(&db, &ticket).expect("save ticket");

        // Save first brief
        let brief1 = make_brief("b-old", "t-2", "2026-03-20T12:00:00Z");
        save_brief_impl(&db, &brief1).expect("save first brief");

        // Save second brief for the same ticket (should replace)
        let mut brief2 = make_brief("b-new", "t-2", "2026-03-20T13:00:00Z");
        brief2.markdown = Some("# Updated brief".to_string());
        brief2.people[0].name = "Bob".to_string();
        save_brief_impl(&db, &brief2).expect("save second brief");

        // Should only find the new brief
        let found = get_brief_impl(&db, "t-2")
            .expect("get should succeed")
            .expect("should return Some");
        assert_eq!(found.id, "b-new");
        assert_eq!(found.markdown, Some("# Updated brief".to_string()));
        assert_eq!(found.people.len(), 1);
        assert_eq!(found.people[0].name, "Bob");

        // Verify old people and contradictions are deleted by checking counts
        let conn = db.lock().unwrap();
        let people_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM brief_people", [], |row| row.get(0))
            .unwrap();
        let contra_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM brief_contradictions", [], |row| row.get(0))
            .unwrap();
        let ext_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM brief_extractions", [], |row| row.get(0))
            .unwrap();
        assert_eq!(people_count, 1, "only new brief's person should remain");
        assert_eq!(contra_count, 1, "only new brief's contradiction should remain");
        assert_eq!(ext_count, 1, "only new brief's extraction should remain");
    }

    #[test]
    fn get_brief_returns_none_for_missing_ticket() {
        let db = test_db();
        let result = get_brief_impl(&db, "nonexistent-ticket")
            .expect("get should succeed");
        assert!(result.is_none(), "nonexistent ticket should return None");
    }

    #[test]
    fn list_briefs_ordered_by_generated_at() {
        let db = test_db();

        // Create two tickets (briefs FK to tickets)
        let t1 = make_ticket("t-a", "PROJ-A", "jira", "2026-03-20T12:00:00Z");
        let t2 = make_ticket("t-b", "PROJ-B", "jira", "2026-03-20T12:00:00Z");
        save_ticket_impl(&db, &t1).expect("save ticket a");
        save_ticket_impl(&db, &t2).expect("save ticket b");

        // Save older brief first, then newer
        let older = make_brief("b-older", "t-a", "2026-03-19T10:00:00Z");
        let newer = make_brief("b-newer", "t-b", "2026-03-20T10:00:00Z");
        save_brief_impl(&db, &older).expect("save older brief");
        save_brief_impl(&db, &newer).expect("save newer brief");

        let list = list_briefs_impl(&db, 10).expect("list should succeed");
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].id, "b-newer", "newest brief should be first");
        assert_eq!(list[1].id, "b-older", "oldest brief should be second");

        // Verify summary fields are populated
        assert_eq!(list[0].sources_used, Some(serde_json::json!(["jira", "slack"])));
        assert_eq!(list[0].generation_time_ms, Some(1500));
    }

    #[test]
    fn delete_brief_cascades() {
        let db = test_db();
        let ticket = make_ticket("t-del", "PROJ-DEL", "jira", "2026-03-20T12:00:00Z");
        save_ticket_impl(&db, &ticket).expect("save ticket");

        let brief = make_brief("b-del", "t-del", "2026-03-20T12:30:00Z");
        save_brief_impl(&db, &brief).expect("save brief");

        // Verify data exists before delete
        assert!(get_brief_impl(&db, "t-del").unwrap().is_some());

        delete_brief_impl(&db, "b-del").expect("delete should succeed");

        // Brief should be gone
        assert!(get_brief_impl(&db, "t-del").unwrap().is_none());

        // People and contradictions should also be gone
        let conn = db.lock().unwrap();
        let people_count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM brief_people WHERE brief_id = ?1",
                params!["b-del"],
                |row| row.get(0),
            )
            .unwrap();
        let contra_count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM brief_contradictions WHERE brief_id = ?1",
                params!["b-del"],
                |row| row.get(0),
            )
            .unwrap();
        let ext_count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM brief_extractions WHERE brief_id = ?1",
                params!["b-del"],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(people_count, 0, "people should be deleted");
        assert_eq!(contra_count, 0, "contradictions should be deleted");
        assert_eq!(ext_count, 0, "extractions should be deleted");
    }
}
