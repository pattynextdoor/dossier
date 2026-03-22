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
