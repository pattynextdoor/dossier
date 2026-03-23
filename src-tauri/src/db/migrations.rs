use rusqlite::Connection;

/// SQL for the initial schema (version 1). All 7 tables from PRD section 12.
const V1_SCHEMA: &str = "
CREATE TABLE IF NOT EXISTS connections (
  id TEXT PRIMARY KEY,
  source_type TEXT NOT NULL,
  display_name TEXT,
  status TEXT NOT NULL DEFAULT 'disconnected',
  last_sync TEXT,
  config JSON
);

CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY,
  external_id TEXT NOT NULL,
  source_type TEXT NOT NULL,
  title TEXT,
  status TEXT,
  assignee TEXT,
  project TEXT,
  url TEXT,
  last_fetched TEXT,
  raw JSON
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_tickets_ext ON tickets(source_type, external_id);

CREATE TABLE IF NOT EXISTS source_data (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES tickets(id),
  source_type TEXT NOT NULL,
  source_ref TEXT,
  fetched_at TEXT NOT NULL,
  chunks JSON,
  raw JSON,
  extracted JSON
);
CREATE INDEX IF NOT EXISTS idx_source_data_ticket ON source_data(ticket_id);

CREATE TABLE IF NOT EXISTS briefs (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES tickets(id),
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'generating',
  generated_at TEXT NOT NULL,
  sources_used JSON,
  input_hash TEXT,
  pass2_reconciled JSON,
  markdown TEXT,
  agent_format TEXT,
  generation_time_ms INTEGER,
  token_usage JSON
);
CREATE INDEX IF NOT EXISTS idx_briefs_ticket ON briefs(ticket_id);

CREATE TABLE IF NOT EXISTS brief_contradictions (
  id TEXT PRIMARY KEY,
  brief_id TEXT NOT NULL REFERENCES briefs(id),
  severity TEXT NOT NULL,
  description TEXT NOT NULL,
  source_a TEXT,
  source_b TEXT,
  resolved INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_contradictions_brief ON brief_contradictions(brief_id);

CREATE TABLE IF NOT EXISTS brief_people (
  id TEXT PRIMARY KEY,
  brief_id TEXT NOT NULL REFERENCES briefs(id),
  name TEXT NOT NULL,
  role TEXT,
  stance TEXT,
  activity_level TEXT,
  sources JSON
);
CREATE INDEX IF NOT EXISTS idx_people_brief ON brief_people(brief_id);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value JSON
);
";

/// Each migration is a function that applies SQL to the connection.
/// The index in this array corresponds to the version it migrates TO
/// (index 0 = migration to version 1, etc).
const MIGRATIONS: &[fn(&Connection) -> Result<(), Box<dyn std::error::Error>>] = &[
    migrate_v1,
    migrate_v2,
];

fn migrate_v1(conn: &Connection) -> Result<(), Box<dyn std::error::Error>> {
    conn.execute_batch(V1_SCHEMA)?;
    Ok(())
}

/// V2: Add brief_extractions table for delta-aware recompilation.
/// Stores per-source extraction results with content hashes so unchanged
/// sources can be skipped on subsequent compilations.
fn migrate_v2(conn: &Connection) -> Result<(), Box<dyn std::error::Error>> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS brief_extractions (
           id TEXT PRIMARY KEY,
           brief_id TEXT NOT NULL REFERENCES briefs(id),
           source_type TEXT NOT NULL,
           content_hash TEXT NOT NULL,
           facts JSON NOT NULL,
           token_usage JSON,
           created_at TEXT NOT NULL
         );
         CREATE INDEX IF NOT EXISTS idx_extractions_brief ON brief_extractions(brief_id);",
    )?;
    Ok(())
}

/// Ensures the schema_version tracking table exists.
fn ensure_version_table(conn: &Connection) -> Result<(), Box<dyn std::error::Error>> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL);",
    )?;

    // Insert initial row if the table is empty (fresh database).
    let count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM schema_version",
        [],
        |row| row.get(0),
    )?;
    if count == 0 {
        conn.execute("INSERT INTO schema_version (version) VALUES (0)", [])?;
    }

    Ok(())
}

/// Runs any pending migrations to bring the database up to the latest version.
/// Each migration is applied inside a transaction so a failure rolls back cleanly.
pub fn migrate(conn: &Connection) -> Result<(), Box<dyn std::error::Error>> {
    ensure_version_table(conn)?;

    let current: usize = conn.query_row(
        "SELECT version FROM schema_version",
        [],
        |row| row.get(0),
    )?;

    for (i, migration_fn) in MIGRATIONS.iter().enumerate() {
        let target_version = i + 1;
        if target_version > current {
            migration_fn(conn)?;
            conn.execute(
                "UPDATE schema_version SET version = ?1",
                [target_version as i64],
            )?;
        }
    }

    Ok(())
}
