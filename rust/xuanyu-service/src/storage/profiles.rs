//! Birth profiles (`horosa.user_profiles` in the browser) stored in SQLite.

use super::{Storage, StoreError};
use serde_json::{json, Value};
use sqlx::Row;

fn text<'a>(value: &'a Value, field: &str, min: usize, max: usize) -> Result<&'a str, StoreError> {
    let Some(text) = value.get(field).and_then(Value::as_str) else {
        return Err(StoreError::Invalid(format!(
            "profile.{field} must be a string"
        )));
    };
    let length = text.chars().count();
    if length < min || length > max {
        return Err(StoreError::Invalid(format!(
            "profile.{field} must contain {min}–{max} Unicode codepoints"
        )));
    }
    Ok(text)
}

fn optional_text(value: &Value, field: &str, max: usize) -> Result<String, StoreError> {
    match value.get(field) {
        None | Some(Value::Null) => Ok(String::new()),
        Some(Value::String(text)) if text.chars().count() <= max => Ok(text.clone()),
        Some(Value::String(_)) => Err(StoreError::Invalid(format!(
            "profile.{field} must contain at most {max} Unicode codepoints"
        ))),
        _ => Err(StoreError::Invalid(format!(
            "profile.{field} must be a string"
        ))),
    }
}

fn valid_time(value: &str) -> bool {
    let mut parts = value.split(':');
    let (Some(hour), Some(minute), Some(second), None) =
        (parts.next(), parts.next(), parts.next(), parts.next())
    else {
        return false;
    };
    if hour.len() != 2 || minute.len() != 2 || second.len() != 2 {
        return false;
    }
    match (
        hour.parse::<u32>(),
        minute.parse::<u32>(),
        second.parse::<u32>(),
    ) {
        (Ok(hour), Ok(minute), Ok(second)) => hour < 24 && minute < 60 && second < 60,
        _ => false,
    }
}

fn valid_zone(value: &str) -> bool {
    let Some(rest) = value.strip_prefix('+').or_else(|| value.strip_prefix('-')) else {
        return false;
    };
    let Some((hours, minutes)) = rest.split_once(':') else {
        return false;
    };
    if hours.len() != 2 || minutes.len() != 2 {
        return false;
    }
    match (hours.parse::<u32>(), minutes.parse::<u32>()) {
        (Ok(hours), Ok(minutes)) => hours <= 14 && minutes < 60,
        _ => false,
    }
}

pub fn validate_profile(profile: &Value) -> Result<(), StoreError> {
    if !profile.is_object() {
        return Err(StoreError::Invalid("profile must be an object".into()));
    }
    text(profile, "id", 1, 80)?;
    text(profile, "name", 1, 80)?;
    let gender = text(profile, "gender", 1, 16)?;
    if gender != "male" && gender != "female" {
        return Err(StoreError::Invalid(
            "profile.gender must be male or female".into(),
        ));
    }
    let date = text(profile, "date", 10, 10)?;
    if chrono::NaiveDate::parse_from_str(date, "%Y-%m-%d").is_err() {
        return Err(StoreError::Invalid(
            "profile.date must be YYYY-MM-DD".into(),
        ));
    }
    let time = text(profile, "time", 8, 8)?;
    if !valid_time(time) {
        return Err(StoreError::Invalid("profile.time must be HH:MM:SS".into()));
    }
    let zone = text(profile, "zone", 6, 6)?;
    if !valid_zone(zone) {
        return Err(StoreError::Invalid("profile.zone must be ±HH:MM".into()));
    }
    let latitude = profile.get("latitude").and_then(Value::as_f64);
    if !latitude.is_some_and(|value| (-90.0..=90.0).contains(&value)) {
        return Err(StoreError::Invalid(
            "profile.latitude must be between -90 and 90".into(),
        ));
    }
    let longitude = profile.get("longitude").and_then(Value::as_f64);
    if !longitude.is_some_and(|value| (-180.0..=180.0).contains(&value)) {
        return Err(StoreError::Invalid(
            "profile.longitude must be between -180 and 180".into(),
        ));
    }
    optional_text(profile, "category", 80)?;
    optional_text(profile, "cityName", 80)?;
    optional_text(profile, "notes", 20000)?;
    if let Some(is_dst) = profile.get("isDst") {
        if !is_dst.is_boolean() && !is_dst.is_null() {
            return Err(StoreError::Invalid(
                "profile.isDst must be a boolean".into(),
            ));
        }
    }
    if let Some(pinned) = profile.get("pinned") {
        if !pinned.is_boolean() && !pinned.is_null() {
            return Err(StoreError::Invalid(
                "profile.pinned must be a boolean".into(),
            ));
        }
    }
    if let Some(last_used) = profile.get("lastUsedAt") {
        if !last_used.is_null() && last_used.as_i64().is_none() {
            return Err(StoreError::Invalid(
                "profile.lastUsedAt must be an integer timestamp or null".into(),
            ));
        }
    }
    for field in ["createdAt", "updatedAt"] {
        if profile.get(field).and_then(Value::as_i64).is_none() {
            return Err(StoreError::Invalid(format!(
                "profile.{field} must be an integer timestamp"
            )));
        }
    }
    Ok(())
}

fn normalized(profile: &Value) -> Value {
    let mut profile = profile.as_object().cloned().unwrap_or_default();
    profile.entry("category").or_insert_with(|| json!(""));
    profile.entry("cityName").or_insert_with(|| json!(""));
    profile.entry("isDst").or_insert_with(|| json!(false));
    profile.entry("notes").or_insert_with(|| json!(""));
    profile.entry("pinned").or_insert_with(|| json!(false));
    profile.entry("lastUsedAt").or_insert_with(|| Value::Null);
    Value::Object(profile)
}

fn profile_from_row(row: &sqlx::sqlite::SqliteRow) -> Result<Value, StoreError> {
    let last_used: Option<i64> = row.try_get("last_used_at_ms")?;
    Ok(json!({
        "id": row.try_get::<String, _>("id")?,
        "name": row.try_get::<String, _>("name")?,
        "gender": row.try_get::<String, _>("gender")?,
        "category": row.try_get::<String, _>("category")?,
        "date": row.try_get::<String, _>("birth_date")?,
        "time": row.try_get::<String, _>("birth_time")?,
        "zone": row.try_get::<String, _>("zone")?,
        "latitude": row.try_get::<f64, _>("latitude")?,
        "longitude": row.try_get::<f64, _>("longitude")?,
        "cityName": row.try_get::<String, _>("city_name")?,
        "isDst": row.try_get::<i64, _>("is_dst")? != 0,
        "notes": row.try_get::<String, _>("notes")?,
        "pinned": row.try_get::<i64, _>("pinned")? != 0,
        "lastUsedAt": last_used,
        "createdAt": row.try_get::<i64, _>("created_at_ms")?,
        "updatedAt": row.try_get::<i64, _>("updated_at_ms")?,
    }))
}

fn same_expected_profile(current: &Value, expected: &Value) -> bool {
    let expected = normalized(expected);
    // JSON round-trips through JavaScript can serialize 120.0 as 120; compare
    // coordinates numerically while requiring every other persisted field.
    let fields = ["id", "name", "gender", "category", "date", "time", "zone",
                  "cityName", "isDst", "notes", "pinned", "lastUsedAt", "createdAt", "updatedAt"];
    fields.iter().all(|key| current.get(*key) == expected.get(*key))
        && ["latitude", "longitude"].iter().all(|key| {
            matches!((current.get(*key).and_then(Value::as_f64), expected.get(*key).and_then(Value::as_f64)),
                     (Some(a), Some(b)) if a == b)
        })
}

const LIST_PROFILES_SQL: &str = "SELECT id, name, gender, category, birth_date, birth_time, zone, latitude, longitude,
                    city_name, is_dst, notes, pinned, last_used_at_ms, created_at_ms, updated_at_ms
             FROM profiles WHERE deleted_at IS NULL ORDER BY position, created_at_ms, id";

pub const MAX_PROFILES: usize = 500;

impl Storage {
    pub async fn list_profiles(&self) -> Result<Vec<Value>, StoreError> {
        let rows = sqlx::query(LIST_PROFILES_SQL).fetch_all(&self.pool).await?;
        rows.iter().map(profile_from_row).collect()
    }

    /// Existing API remains available for older clients.
    pub async fn replace_profiles(&self, profiles: &[Value]) -> Result<Vec<Value>, StoreError> {
        self.replace_profiles_guarded(None, profiles).await
    }

    /// Atomically refuse to replace a list changed since the caller read it.
    pub async fn replace_profiles_if_unchanged(
        &self,
        expected: &[Value],
        profiles: &[Value],
    ) -> Result<Vec<Value>, StoreError> {
        self.replace_profiles_guarded(Some(expected), profiles).await
    }

    async fn replace_profiles_guarded(
        &self,
        expected: Option<&[Value]>,
        profiles: &[Value],
    ) -> Result<Vec<Value>, StoreError> {
        if profiles.is_empty() {
            return Err(StoreError::Invalid(
                "at least one profile must remain".into(),
            ));
        }
        if profiles.len() > MAX_PROFILES {
            return Err(StoreError::Invalid(format!(
                "生辰档案数量不能超过 {MAX_PROFILES} 条"
            )));
        }
        let mut normalized_profiles = Vec::with_capacity(profiles.len());
        for profile in profiles {
            let profile = normalized(profile);
            validate_profile(&profile)?;
            normalized_profiles.push(profile);
        }
        let _gate = self.write_gate.lock().await;
        let mut tx = self.pool.begin().await?;
        if let Some(expected) = expected {
            let rows = sqlx::query(LIST_PROFILES_SQL).fetch_all(&mut *tx).await?;
            let current: Vec<Value> = rows.iter().map(profile_from_row).collect::<Result<_, _>>()?;
            if current.len() != expected.len()
                || !current.iter().zip(expected.iter()).all(|(a, b)| same_expected_profile(a, b))
            {
                return Err(StoreError::Conflict("生辰档案已在其他会话修改，请重新核对后再同步".into()));
            }
        }
        sqlx::query("DELETE FROM profiles")
            .execute(&mut *tx)
            .await?;
        for (position, profile) in normalized_profiles.iter().enumerate() {
            sqlx::query(
                "INSERT INTO profiles(
                    id, name, gender, category, birth_date, birth_time, zone, latitude,
                    longitude, city_name, is_dst, notes, pinned, last_used_at_ms,
                    position, created_at_ms, updated_at_ms
                 ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(profile["id"].as_str().unwrap_or_default())
            .bind(profile["name"].as_str().unwrap_or_default())
            .bind(profile["gender"].as_str().unwrap_or_default())
            .bind(
                profile
                    .get("category")
                    .and_then(Value::as_str)
                    .unwrap_or_default(),
            )
            .bind(profile["date"].as_str().unwrap_or_default())
            .bind(profile["time"].as_str().unwrap_or_default())
            .bind(profile["zone"].as_str().unwrap_or_default())
            .bind(profile["latitude"].as_f64().unwrap_or_default())
            .bind(profile["longitude"].as_f64().unwrap_or_default())
            .bind(
                profile
                    .get("cityName")
                    .and_then(Value::as_str)
                    .unwrap_or_default(),
            )
            .bind(
                if profile
                    .get("isDst")
                    .and_then(Value::as_bool)
                    .unwrap_or(false)
                {
                    1
                } else {
                    0
                },
            )
            .bind(
                profile
                    .get("notes")
                    .and_then(Value::as_str)
                    .unwrap_or_default(),
            )
            .bind(
                if profile
                    .get("pinned")
                    .and_then(Value::as_bool)
                    .unwrap_or(false)
                {
                    1
                } else {
                    0
                },
            )
            .bind(profile.get("lastUsedAt").and_then(Value::as_i64))
            .bind(position as i64)
            .bind(profile["createdAt"].as_i64().unwrap_or_default())
            .bind(profile["updatedAt"].as_i64().unwrap_or_default())
            .execute(&mut *tx)
            .await?;
        }
        tx.commit().await?;
        self.list_profiles().await
    }
}
