use chrono::{Datelike, Utc};
use jsonwebtoken::{decode, Algorithm, DecodingKey, Validation};
use rusqlite::params;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;

// Ed25519 public key for verifying license JWTs.
// In production, replace with the real key matching the Cloudflare Worker's private key.
const LICENSE_PUBLIC_KEY_PEM: &str = include_str!("../../dev_public.pem");

const GRACE_PERIOD_DAYS: i64 = 7;
const FREE_MONTHLY_LIMIT: i64 = 5;
const REFRESH_URL: &str = "https://api.usedossier.io/license/refresh";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JwtClaims {
    pub sub: String,
    pub tier: String,
    pub exp: i64,
    pub iat: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LicenseInfo {
    pub key: Option<String>,
    pub tier: String,
    pub email: Option<String>,
    pub expires_at: Option<String>,
    pub last_refreshed: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuotaStatus {
    pub allowed: bool,
    pub used: i64,
    pub limit: i64,
    pub resets_at: String,
    pub tier: String,
}

impl Default for LicenseInfo {
    fn default() -> Self {
        Self {
            key: None,
            tier: "free".to_string(),
            email: None,
            expires_at: None,
            last_refreshed: None,
        }
    }
}

// ---------------------------------------------------------------------------
// Core logic (_impl functions — testable without Tauri runtime)
// ---------------------------------------------------------------------------

/// Reads the `license` setting from SQLite, verifies the JWT signature
/// against the embedded Ed25519 public key, and resolves the effective tier.
///
/// Expiry handling: JWTs that expired within the last 7 days are still
/// treated as valid (grace period). Beyond that, the user falls back to free.
pub fn resolve_tier(db: &Mutex<rusqlite::Connection>) -> Result<LicenseInfo, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;

    // 1. Read the `license` setting (stored as JSON via set_setting_impl).
    let row_result = conn.query_row(
        "SELECT value FROM settings WHERE key = 'license'",
        [],
        |row| {
            let val_str: String = row.get(0)?;
            Ok(val_str)
        },
    );

    let license_json = match row_result {
        Ok(s) => s,
        Err(rusqlite::Error::QueryReturnedNoRows) => return Ok(LicenseInfo::default()),
        Err(e) => return Err(e.to_string()),
    };

    // 2. Deserialize into LicenseInfo.
    let info: LicenseInfo =
        serde_json::from_str(&license_json).map_err(|e| e.to_string())?;

    // 3. If no JWT key present, it's a free-tier record.
    let jwt_key = match &info.key {
        Some(k) if !k.is_empty() => k.clone(),
        _ => return Ok(LicenseInfo::default()),
    };

    // 4. Decode & verify the JWT with Ed25519.
    let decoding_key = DecodingKey::from_ed_pem(LICENSE_PUBLIC_KEY_PEM.as_bytes())
        .map_err(|e| e.to_string())?;

    let mut validation = Validation::new(Algorithm::EdDSA);
    validation.validate_exp = false; // we handle expiry manually
    validation.required_spec_claims.clear();

    let token_data = match decode::<JwtClaims>(&jwt_key, &decoding_key, &validation) {
        Ok(data) => data,
        Err(_) => return Ok(LicenseInfo::default()), // invalid signature → free
    };

    let claims = token_data.claims;

    // 5. Check expiry with grace period.
    let now = Utc::now().timestamp();
    let grace_deadline = claims.exp + (GRACE_PERIOD_DAYS * 86_400);
    if grace_deadline < now {
        return Ok(LicenseInfo::default()); // expired beyond grace → free
    }

    // 6. Valid JWT — return the resolved info.
    Ok(LicenseInfo {
        key: Some(jwt_key),
        tier: claims.tier,
        email: Some(claims.sub),
        expires_at: info.expires_at,
        last_refreshed: info.last_refreshed,
    })
}

/// Counts briefs generated in the current calendar month.
pub fn count_briefs_this_month(db: &Mutex<rusqlite::Connection>) -> Result<i64, String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    let now = Utc::now();
    let first_of_month = format!("{}-{:02}-01T00:00:00Z", now.year(), now.month());

    let count: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM briefs WHERE generated_at >= ?1",
            params![first_of_month],
            |row| row.get(0),
        )
        .map_err(|e| e.to_string())?;

    Ok(count)
}

/// Combines tier resolution and brief counting to produce a quota status.
/// Pro users have unlimited briefs (limit = -1). Free users get 5/month.
pub fn check_quota_impl(db: &Mutex<rusqlite::Connection>) -> Result<QuotaStatus, String> {
    let info = resolve_tier(db)?;
    let used = count_briefs_this_month(db)?;

    let now = Utc::now();
    // First of next month, for the `resets_at` field.
    let (next_year, next_month) = if now.month() == 12 {
        (now.year() + 1, 1)
    } else {
        (now.year(), now.month() + 1)
    };
    let resets_at = format!("{}-{:02}-01T00:00:00Z", next_year, next_month);

    if info.tier == "pro" {
        Ok(QuotaStatus {
            allowed: true,
            used,
            limit: -1,
            resets_at,
            tier: "pro".to_string(),
        })
    } else {
        Ok(QuotaStatus {
            allowed: used < FREE_MONTHLY_LIMIT,
            used,
            limit: FREE_MONTHLY_LIMIT,
            resets_at,
            tier: "free".to_string(),
        })
    }
}

/// Validate and store a license key JWT.
pub fn activate_license_impl(
    db: &Mutex<rusqlite::Connection>,
    key: &str,
) -> Result<LicenseInfo, String> {
    let decoding_key = DecodingKey::from_ed_pem(LICENSE_PUBLIC_KEY_PEM.as_bytes())
        .map_err(|e| format!("Invalid public key: {}", e))?;

    let mut validation = Validation::new(Algorithm::EdDSA);
    validation.validate_exp = false;

    let token_data = decode::<JwtClaims>(key, &decoding_key, &validation)
        .map_err(|_| "Invalid license key".to_string())?;

    let claims = token_data.claims;
    let now = Utc::now();

    let info = LicenseInfo {
        key: Some(key.to_string()),
        tier: claims.tier,
        email: Some(claims.sub),
        expires_at: Some(
            chrono::DateTime::from_timestamp(claims.exp, 0)
                .map(|dt| dt.to_rfc3339())
                .unwrap_or_default(),
        ),
        last_refreshed: Some(now.to_rfc3339()),
    };

    let conn = db.lock().map_err(|e| e.to_string())?;
    let json = serde_json::to_string(&info).map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT OR REPLACE INTO settings (key, value) VALUES ('license', ?1)",
        params![json],
    )
    .map_err(|e| e.to_string())?;

    Ok(info)
}

// ---------------------------------------------------------------------------
// License refresh
// ---------------------------------------------------------------------------

#[derive(Debug, Deserialize)]
struct RefreshResponse {
    key: Option<String>,
    #[allow(dead_code)]
    tier: Option<String>,
}

pub async fn refresh_license_impl(
    db: &Mutex<rusqlite::Connection>,
) -> Result<LicenseInfo, String> {
    let current = resolve_tier(db)?;
    let key = match &current.key {
        Some(k) if !k.is_empty() => k.clone(),
        _ => return Ok(current),
    };

    let client = reqwest::Client::new();
    let response = client
        .post(REFRESH_URL)
        .json(&serde_json::json!({ "key": key }))
        .send()
        .await
        .map_err(|e| format!("Refresh request failed: {}", e))?;

    if !response.status().is_success() {
        return Err(format!("Refresh server returned {}", response.status()));
    }

    let body: RefreshResponse = response
        .json()
        .await
        .map_err(|e| format!("Invalid refresh response: {}", e))?;

    match body.key {
        Some(new_key) => activate_license_impl(db, &new_key),
        None => {
            let conn = db.lock().map_err(|e| e.to_string())?;
            conn.execute("DELETE FROM settings WHERE key = 'license'", [])
                .map_err(|e| e.to_string())?;
            Ok(LicenseInfo::default())
        }
    }
}

// ---------------------------------------------------------------------------
// Tauri command wrappers
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn check_quota(
    db: tauri::State<Mutex<rusqlite::Connection>>,
) -> Result<QuotaStatus, String> {
    check_quota_impl(&db)
}

#[tauri::command]
pub fn get_license(
    db: tauri::State<Mutex<rusqlite::Connection>>,
) -> Result<LicenseInfo, String> {
    resolve_tier(&db)
}

#[tauri::command]
pub fn activate_license(
    db: tauri::State<Mutex<rusqlite::Connection>>,
    key: String,
) -> Result<LicenseInfo, String> {
    activate_license_impl(&db, &key)
}

#[tauri::command]
pub fn deactivate_license(
    db: tauri::State<Mutex<rusqlite::Connection>>,
) -> Result<(), String> {
    let conn = db.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM settings WHERE key = 'license'", [])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn refresh_license(
    db: tauri::State<'_, Mutex<rusqlite::Connection>>,
) -> Result<LicenseInfo, String> {
    refresh_license_impl(&db).await
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    /// Creates an in-memory SQLite database with the full schema applied.
    fn test_db() -> Mutex<rusqlite::Connection> {
        let conn = crate::db::init_db(Path::new(":memory:"))
            .expect("init_db should succeed on :memory:");
        Mutex::new(conn)
    }

    /// Stores a LicenseInfo as JSON in the `settings` table under key `license`.
    fn set_license(db: &Mutex<rusqlite::Connection>, info: &LicenseInfo) {
        let conn = db.lock().unwrap();
        let json = serde_json::to_string(info).unwrap();
        conn.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES ('license', ?1)",
            params![json],
        )
        .unwrap();
    }

    /// Inserts a ticket (required for FK) then a brief with the given generated_at timestamp.
    fn insert_brief(db: &Mutex<rusqlite::Connection>, id: &str, ticket_id: &str, generated_at: &str) {
        let conn = db.lock().unwrap();
        conn.execute(
            "INSERT OR IGNORE INTO tickets (id, external_id, source_type) VALUES (?1, ?2, 'jira')",
            params![ticket_id, ticket_id],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO briefs (id, ticket_id, version, status, generated_at) VALUES (?1, ?2, 1, 'complete', ?3)",
            params![id, ticket_id, generated_at],
        )
        .unwrap();
    }

    // -- Tier resolution tests -----------------------------------------------

    #[test]
    fn default_tier_is_free_when_no_license() {
        let db = test_db();
        let info = resolve_tier(&db).expect("resolve_tier should succeed");
        assert_eq!(info.tier, "free");
        assert!(info.key.is_none());
    }

    #[test]
    fn default_tier_is_free_when_empty_key() {
        let db = test_db();
        set_license(
            &db,
            &LicenseInfo {
                key: Some("".to_string()),
                ..LicenseInfo::default()
            },
        );
        let info = resolve_tier(&db).expect("resolve_tier should succeed");
        assert_eq!(info.tier, "free");
    }

    #[test]
    fn invalid_jwt_resolves_to_free() {
        let db = test_db();
        set_license(
            &db,
            &LicenseInfo {
                key: Some("not.a.valid.jwt".to_string()),
                ..LicenseInfo::default()
            },
        );
        let info = resolve_tier(&db).expect("resolve_tier should succeed");
        assert_eq!(info.tier, "free");
    }

    // -- Quota tests ---------------------------------------------------------

    #[test]
    fn quota_allows_under_limit() {
        let db = test_db();
        // No briefs, free tier → should be allowed
        let status = check_quota_impl(&db).expect("check_quota should succeed");
        assert!(status.allowed, "should be allowed with 0 briefs");
        assert_eq!(status.used, 0);
        assert_eq!(status.limit, 5);
        assert_eq!(status.tier, "free");
    }

    #[test]
    fn quota_blocks_at_limit() {
        let db = test_db();
        let now = Utc::now();
        let this_month = format!("{}-{:02}-15T12:00:00Z", now.year(), now.month());

        // Insert 5 briefs this month
        for i in 0..5 {
            insert_brief(
                &db,
                &format!("b-{}", i),
                &format!("t-{}", i),
                &this_month,
            );
        }

        let status = check_quota_impl(&db).expect("check_quota should succeed");
        assert!(!status.allowed, "should be blocked at 5 briefs");
        assert_eq!(status.used, 5);
        assert_eq!(status.limit, 5);
    }

    #[test]
    fn quota_ignores_last_month_briefs() {
        let db = test_db();
        let now = Utc::now();
        // Compute last month's date
        let (last_year, last_month) = if now.month() == 1 {
            (now.year() - 1, 12)
        } else {
            (now.year(), now.month() - 1)
        };
        let last_month_date = format!("{}-{:02}-15T12:00:00Z", last_year, last_month);

        insert_brief(&db, "b-old", "t-old", &last_month_date);

        let status = check_quota_impl(&db).expect("check_quota should succeed");
        assert_eq!(status.used, 0, "last month's brief should not count");
        assert!(status.allowed);
    }
}
