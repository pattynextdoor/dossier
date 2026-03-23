use rusqlite::Connection;
use std::path::Path;

use super::migrations;

/// Opens (or creates) the SQLite database at the given path, configures it
/// for WAL mode and foreign key enforcement, then runs any pending migrations.
pub fn init_db(path: &Path) -> Result<Connection, Box<dyn std::error::Error>> {
    let conn = Connection::open(path)?;

    // WAL mode gives better concurrent read performance and crash resilience.
    conn.pragma_update(None, "journal_mode", "WAL")?;

    // Foreign keys are off by default in SQLite; we need them for referential integrity.
    conn.pragma_update(None, "foreign_keys", "ON")?;

    migrations::migrate(&conn)?;

    Ok(conn)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The application tables (7 from PRD section 12 + brief_extractions from V2).
    const EXPECTED_TABLES: &[&str] = &[
        "connections",
        "tickets",
        "source_data",
        "briefs",
        "brief_contradictions",
        "brief_people",
        "brief_extractions",
        "settings",
    ];

    #[test]
    fn init_db_creates_all_tables_and_sets_version() {
        // Use a special path that rusqlite interprets as an in-memory database.
        let conn = init_db(Path::new(":memory:")).expect("init_db should succeed");

        // Query sqlite_master for all user tables.
        let mut stmt = conn
            .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
            .expect("prepare should succeed");

        let tables: Vec<String> = stmt
            .query_map([], |row| row.get(0))
            .expect("query should succeed")
            .filter_map(|r| r.ok())
            .collect();

        for expected in EXPECTED_TABLES {
            assert!(
                tables.contains(&expected.to_string()),
                "missing table: {expected}. found: {tables:?}"
            );
        }

        // Also verify the schema_version tracking table exists and is at version 1.
        let version: i64 = conn
            .query_row("SELECT version FROM schema_version", [], |row| row.get(0))
            .expect("schema_version query should succeed");
        assert_eq!(version, 2, "schema_version should be 2 after all migrations");
    }
}
