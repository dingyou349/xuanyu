//! Native-only encrypted secret vault slots stored in local SQLite.
//!
//! Security boundary: these methods are deliberately NEVER mounted on the local
//! HTTP server (`server.rs`). Only the Tauri native command bridge invokes them
//! after encrypting/decrypting payloads with an OS-protected master key.

use serde::{Deserialize, Serialize};
use sqlx::Row;

use super::{now, Storage, StoreError};

const MAX_SLOT_KEY_LEN: usize = 96;
const MAX_VAULT_SLOTS: i64 = 64;
const MAX_CIPHERTEXT_B64_LEN: usize = 360 * 1024; // ~270 KiB raw ciphertext
const MAX_AAD_LEN: usize = 256;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultSlotRecord {
    pub slot_key: String,
    pub alg: String,
    pub nonce_b64: String,
    pub cipher_b64: String,
    pub aad: String,
    pub updated_at: String,
}

pub fn validate_slot_key(slot_key: &str) -> Result<&str, StoreError> {
    let trimmed = slot_key.trim();
    if trimmed.is_empty() || trimmed.len() > MAX_SLOT_KEY_LEN || trimmed.contains("..") {
        return Err(StoreError::Invalid("无效的保险库槽位标识".into()));
    }
    let valid = trimmed
        .bytes()
        .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || matches!(b, b'.' | b'_' | b':' | b'-'));
    if !valid {
        return Err(StoreError::Invalid("无效的保险库槽位标识字符".into()));
    }
    Ok(trimmed)
}

impl Storage {
    /// Insert or update an already-encrypted vault slot envelope.
    pub async fn put_vault_slot(
        &self,
        slot_key: &str,
        alg: &str,
        nonce_b64: &str,
        cipher_b64: &str,
        aad: &str,
    ) -> Result<VaultSlotRecord, StoreError> {
        let key = validate_slot_key(slot_key)?;
        if alg != "AES-256-GCM" {
            return Err(StoreError::Invalid("不支持的加密算法".into()));
        }
        if nonce_b64.is_empty() || nonce_b64.len() > 64 {
            return Err(StoreError::Invalid("无效的加密随机向量".into()));
        }
        if cipher_b64.is_empty() || cipher_b64.len() > MAX_CIPHERTEXT_B64_LEN {
            return Err(StoreError::Invalid("密文数据超出容量限制".into()));
        }
        if aad.is_empty() || aad.len() > MAX_AAD_LEN {
            return Err(StoreError::Invalid("无效的加密关联数据".into()));
        }

        let _gate = self.write_gate.lock().await;

        let existing: Option<String> = sqlx::query_scalar(
            "SELECT slot_key FROM encrypted_vault_slots WHERE slot_key = ?",
        )
        .bind(key)
        .fetch_optional(&self.pool)
        .await?;

        if existing.is_none() {
            let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM encrypted_vault_slots")
                .fetch_one(&self.pool)
                .await?;
            if count >= MAX_VAULT_SLOTS {
                return Err(StoreError::Invalid("本机安全保险库槽位数量已达上限".into()));
            }
        }

        let updated_at = now();
        sqlx::query(
            "INSERT INTO encrypted_vault_slots (slot_key, alg, nonce_b64, cipher_b64, aad, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(slot_key) DO UPDATE SET
               alg = excluded.alg,
               nonce_b64 = excluded.nonce_b64,
               cipher_b64 = excluded.cipher_b64,
               aad = excluded.aad,
               updated_at = excluded.updated_at",
        )
        .bind(key)
        .bind(alg)
        .bind(nonce_b64)
        .bind(cipher_b64)
        .bind(aad)
        .bind(&updated_at)
        .execute(&self.pool)
        .await?;

        Ok(VaultSlotRecord {
            slot_key: key.to_string(),
            alg: alg.to_string(),
            nonce_b64: nonce_b64.to_string(),
            cipher_b64: cipher_b64.to_string(),
            aad: aad.to_string(),
            updated_at,
        })
    }

    /// Fetch an encrypted vault slot envelope by key.
    pub async fn get_vault_slot(&self, slot_key: &str) -> Result<Option<VaultSlotRecord>, StoreError> {
        let key = validate_slot_key(slot_key)?;
        let row = sqlx::query(
            "SELECT slot_key, alg, nonce_b64, cipher_b64, aad, updated_at
             FROM encrypted_vault_slots WHERE slot_key = ?",
        )
        .bind(key)
        .fetch_optional(&self.pool)
        .await?;

        let Some(row) = row else {
            return Ok(None);
        };
        Ok(Some(VaultSlotRecord {
            slot_key: row.try_get("slot_key")?,
            alg: row.try_get("alg")?,
            nonce_b64: row.try_get("nonce_b64")?,
            cipher_b64: row.try_get("cipher_b64")?,
            aad: row.try_get("aad")?,
            updated_at: row.try_get("updated_at")?,
        }))
    }

    /// Remove a single encrypted vault slot.
    pub async fn delete_vault_slot(&self, slot_key: &str) -> Result<bool, StoreError> {
        let key = validate_slot_key(slot_key)?;
        let _gate = self.write_gate.lock().await;
        let result = sqlx::query("DELETE FROM encrypted_vault_slots WHERE slot_key = ?")
            .bind(key)
            .execute(&self.pool)
            .await?;
        Ok(result.rows_affected() > 0)
    }

    /// List existing vault slot keys without returning ciphertexts.
    pub async fn list_vault_slot_keys(&self) -> Result<Vec<String>, StoreError> {
        let rows = sqlx::query(
            "SELECT slot_key FROM encrypted_vault_slots ORDER BY slot_key ASC",
        )
        .fetch_all(&self.pool)
        .await?;
        let mut keys = Vec::with_capacity(rows.len());
        for row in rows {
            keys.push(row.try_get::<String, _>("slot_key")?);
        }
        Ok(keys)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn vault_slot_crud_and_validation() {
        let storage = Storage::open_memory().await.expect("open memory db");

        assert!(storage
            .put_vault_slot("../evil", "AES-256-GCM", "abc", "def", "aad")
            .await
            .is_err());
        assert!(storage
            .put_vault_slot("auth.session.refresh.v1", "PLAIN", "abc", "def", "aad")
            .await
            .is_err());

        let saved = storage
            .put_vault_slot(
                "auth.session.refresh.v1",
                "AES-256-GCM",
                "bm9uY2UxMjM0NTY3",
                "Y2lwaGVydGV4dA==",
                "xuanyu:local-vault:v1:auth.session.refresh.v1",
            )
            .await
            .expect("put vault slot");
        assert_eq!(saved.slot_key, "auth.session.refresh.v1");

        let loaded = storage
            .get_vault_slot("auth.session.refresh.v1")
            .await
            .expect("get vault slot")
            .expect("slot exists");
        assert_eq!(loaded.cipher_b64, "Y2lwaGVydGV4dA==");

        let keys = storage.list_vault_slot_keys().await.expect("list keys");
        assert_eq!(keys, vec!["auth.session.refresh.v1".to_string()]);

        let deleted = storage
            .delete_vault_slot("auth.session.refresh.v1")
            .await
            .expect("delete slot");
        assert!(deleted);
        assert!(storage
            .get_vault_slot("auth.session.refresh.v1")
            .await
            .expect("get after delete")
            .is_none());
    }
}
