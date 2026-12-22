//! Tauri OS-protected local secret vault bridge.
//!
//! Uses an OS-protected 256-bit master key (Windows DPAPI CurrentUser, macOS Keychain,
//! or 0o600 keyfile fallback on other Unix platforms) to seal/open per-slot secrets via
//! AES-256-GCM (`ring::aead`) and persists ONLY ciphertext envelopes in the native
//! SQLite `encrypted_vault_slots` table (never exposed over HTTP).

use std::path::{Path, PathBuf};

use base64::Engine as _;
use ring::aead::{Aad, LessSafeKey, Nonce, UnboundKey, AES_256_GCM};
use ring::rand::{SecureRandom, SystemRandom};
use serde::Serialize;
use xuanyu_service::storage::{vault::validate_slot_key, Storage};

use crate::portless_storage::NativeStorage;

const MASTER_KEY_LEN: usize = 32;
const NONCE_LEN: usize = 12;
const MAX_PLAINTEXT_BYTES: usize = 256 * 1024;
#[cfg(target_os = "windows")]
const DPAPI_KEY_FILENAME: &str = "master-key.dpapi";
#[cfg(not(target_os = "windows"))]
const UNIX_KEY_FILENAME: &str = "master-key.bin";
const AAD_PREFIX: &str = "xuanyu:local-vault:v1:";

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultStatus {
    pub available: bool,
    pub provider: &'static str,
    pub slot_count: usize,
}

fn slot_aad(slot_key: &str) -> String {
    format!("{AAD_PREFIX}{slot_key}")
}

fn encrypt_with_master_key(master_key: &[u8; MASTER_KEY_LEN], slot_key: &str, plaintext: &[u8]) -> Result<(String, String, String), String> {
    if plaintext.len() > MAX_PLAINTEXT_BYTES {
        return Err("敏感配置内容超出安全上限（256 KB）".into());
    }
    let rng = SystemRandom::new();
    let mut nonce_bytes = [0u8; NONCE_LEN];
    rng.fill(&mut nonce_bytes)
        .map_err(|_| "生成加密随机向量失败".to_string())?;

    let unbound = UnboundKey::new(&AES_256_GCM, master_key)
        .map_err(|_| "初始化加密密钥失败".to_string())?;
    let key = LessSafeKey::new(unbound);

    let aad = slot_aad(slot_key);
    let mut in_out = plaintext.to_vec();
    key.seal_in_place_append_tag(
        Nonce::assume_unique_for_key(nonce_bytes),
        Aad::from(aad.as_bytes()),
        &mut in_out,
    )
    .map_err(|_| "本机敏感数据加密失败".to_string())?;

    let b64 = base64::engine::general_purpose::STANDARD;
    Ok((b64.encode(nonce_bytes), b64.encode(&in_out), aad))
}

fn decrypt_with_master_key(
    master_key: &[u8; MASTER_KEY_LEN],
    slot_key: &str,
    nonce_b64: &str,
    cipher_b64: &str,
    stored_aad: &str,
) -> Result<Vec<u8>, String> {
    let expected_aad = slot_aad(slot_key);
    if stored_aad != expected_aad {
        return Err("本机密文校验失败：槽位上下文不匹配".into());
    }
    let b64 = base64::engine::general_purpose::STANDARD;
    let nonce_vec = b64
        .decode(nonce_b64.trim())
        .map_err(|_| "密文随机向量解码失败".to_string())?;
    if nonce_vec.len() != NONCE_LEN {
        return Err("密文随机向量长度无效".into());
    }
    let mut nonce_bytes = [0u8; NONCE_LEN];
    nonce_bytes.copy_from_slice(&nonce_vec);

    let mut ciphertext = b64
        .decode(cipher_b64.trim())
        .map_err(|_| "密文数据解码失败".to_string())?;

    let unbound = UnboundKey::new(&AES_256_GCM, master_key)
        .map_err(|_| "初始化解密密钥失败".to_string())?;
    let key = LessSafeKey::new(unbound);

    let plaintext = key
        .open_in_place(
            Nonce::assume_unique_for_key(nonce_bytes),
            Aad::from(expected_aad.as_bytes()),
            &mut ciphertext,
        )
        .map_err(|_| "本机密文解密或完整性校验失败".to_string())?;
    Ok(plaintext.to_vec())
}

fn generate_random_master_key() -> Result<[u8; MASTER_KEY_LEN], String> {
    let rng = SystemRandom::new();
    let mut key = [0u8; MASTER_KEY_LEN];
    rng.fill(&mut key)
        .map_err(|_| "生成本机主密钥失败".to_string())?;
    Ok(key)
}

fn zeroize_bytes(buf: &mut [u8]) {
    for b in buf.iter_mut() {
        unsafe {
            std::ptr::write_volatile(b, 0);
        }
    }
    std::sync::atomic::compiler_fence(std::sync::atomic::Ordering::SeqCst);
}

#[cfg(target_os = "windows")]
mod os_key {
    use super::*;
    use std::ffi::c_void;
    use std::ptr;

    const CRYPTPROTECT_UI_FORBIDDEN: u32 = 0x1;
    const DPAPI_ENTROPY: &[u8] = b"xuanyu.desktop.masterkey.v1";

    #[repr(C)]
    struct DataBlob {
        cb_data: u32,
        pb_data: *mut u8,
    }

    #[link(name = "crypt32")]
    extern "system" {
        fn CryptProtectData(
            p_data_in: *const DataBlob,
            sz_data_descr: *const u16,
            p_optional_entropy: *const DataBlob,
            pv_reserved: *mut c_void,
            p_prompt_struct: *const c_void,
            dw_flags: u32,
            p_data_out: *mut DataBlob,
        ) -> i32;

        fn CryptUnprotectData(
            p_data_in: *const DataBlob,
            ppsz_data_descr: *mut *mut u16,
            p_optional_entropy: *const DataBlob,
            pv_reserved: *mut c_void,
            p_prompt_struct: *const c_void,
            dw_flags: u32,
            p_data_out: *mut DataBlob,
        ) -> i32;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn LocalFree(hmem: *mut c_void) -> *mut c_void;
    }

    pub const PROVIDER_NAME: &str = "windows-dpapi";

    pub(crate) fn dpapi_protect(plain: &[u8]) -> Result<Vec<u8>, String> {
        let mut entropy_buf = DPAPI_ENTROPY.to_vec();
        let in_blob = DataBlob {
            cb_data: u32::try_from(plain.len()).map_err(|_| "主密钥长度溢出".to_string())?,
            pb_data: plain.as_ptr() as *mut u8,
        };
        let entropy_blob = DataBlob {
            cb_data: entropy_buf.len() as u32,
            pb_data: entropy_buf.as_mut_ptr(),
        };
        let mut out_blob = DataBlob {
            cb_data: 0,
            pb_data: ptr::null_mut(),
        };
        let descr: Vec<u16> = "Xuanyu Local Vault Master Key\0".encode_utf16().collect();
        let ok = unsafe {
            CryptProtectData(
                &in_blob,
                descr.as_ptr(),
                &entropy_blob,
                ptr::null_mut(),
                ptr::null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out_blob,
            )
        };
        if ok == 0 || out_blob.pb_data.is_null() {
            return Err("Windows DPAPI 保护主密钥失败".into());
        }
        let result = unsafe {
            let slice = std::slice::from_raw_parts(out_blob.pb_data, out_blob.cb_data as usize);
            let copied = slice.to_vec();
            LocalFree(out_blob.pb_data as *mut c_void);
            copied
        };
        Ok(result)
    }

    pub(crate) fn dpapi_unprotect(protected: &[u8]) -> Result<Vec<u8>, String> {
        let mut entropy_buf = DPAPI_ENTROPY.to_vec();
        let in_blob = DataBlob {
            cb_data: u32::try_from(protected.len()).map_err(|_| "密文主密钥长度溢出".to_string())?,
            pb_data: protected.as_ptr() as *mut u8,
        };
        let entropy_blob = DataBlob {
            cb_data: entropy_buf.len() as u32,
            pb_data: entropy_buf.as_mut_ptr(),
        };
        let mut out_blob = DataBlob {
            cb_data: 0,
            pb_data: ptr::null_mut(),
        };
        let ok = unsafe {
            CryptUnprotectData(
                &in_blob,
                ptr::null_mut(),
                &entropy_blob,
                ptr::null_mut(),
                ptr::null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out_blob,
            )
        };
        if ok == 0 || out_blob.pb_data.is_null() {
            return Err("Windows DPAPI 解密主密钥失败".into());
        }
        let result = unsafe {
            let slice = std::slice::from_raw_parts_mut(out_blob.pb_data, out_blob.cb_data as usize);
            let copied = slice.to_vec();
            zeroize_bytes(slice);
            LocalFree(out_blob.pb_data as *mut c_void);
            copied
        };
        Ok(result)
    }

    pub fn load_or_create_master_key(data_dir: &Path) -> Result<[u8; MASTER_KEY_LEN], String> {
        std::fs::create_dir_all(data_dir)
            .map_err(|e| format!("无法创建本机密钥目录：{e}"))?;
        let key_path = data_dir.join(DPAPI_KEY_FILENAME);
        if key_path.exists() {
            let protected = std::fs::read(&key_path)
                .map_err(|e| format!("读取本机受保护主密钥失败：{e}"))?;
            let mut raw = dpapi_unprotect(&protected)?;
            if raw.len() != MASTER_KEY_LEN {
                zeroize_bytes(&mut raw);
                return Err("本机受保护主密钥格式损坏".into());
            }
            let mut key = [0u8; MASTER_KEY_LEN];
            key.copy_from_slice(&raw);
            zeroize_bytes(&mut raw);
            return Ok(key);
        }

        let key = generate_random_master_key()?;
        let protected = dpapi_protect(&key)?;
        write_atomic(&key_path, &protected)?;
        Ok(key)
    }
}

#[cfg(target_os = "macos")]
mod os_key {
    use super::*;
    use std::os::unix::fs::PermissionsExt;
    use std::process::Command;

    pub const PROVIDER_NAME: &str = "macos-keychain";
    const SERVICE_NAME: &str = "app.xuanyu.local-vault";
    const ACCOUNT_NAME: &str = "master-key-v1";

    pub fn load_or_create_master_key(data_dir: &Path) -> Result<[u8; MASTER_KEY_LEN], String> {
        let b64 = base64::engine::general_purpose::STANDARD;
        if let Ok(output) = Command::new("/usr/bin/security")
            .args(["find-generic-password", "-s", SERVICE_NAME, "-a", ACCOUNT_NAME, "-w"])
            .output()
        {
            if output.status.success() {
                if let Ok(text) = String::from_utf8(output.stdout) {
                    if let Ok(mut raw) = b64.decode(text.trim()) {
                        if raw.len() == MASTER_KEY_LEN {
                            let mut key = [0u8; MASTER_KEY_LEN];
                            key.copy_from_slice(&raw);
                            zeroize_bytes(&mut raw);
                            return Ok(key);
                        }
                        zeroize_bytes(&mut raw);
                    }
                }
            }
        }

        let key = generate_random_master_key()?;
        let encoded = b64.encode(key);
        let stored_in_keychain = Command::new("/usr/bin/security")
            .args([
                "add-generic-password",
                "-U",
                "-s",
                SERVICE_NAME,
                "-a",
                ACCOUNT_NAME,
                "-w",
                &encoded,
            ])
            .status()
            .is_ok_and(|s| s.success());
        if stored_in_keychain {
            return Ok(key);
        }

        // Fallback to 0o600 keyfile inside 0o700 app data dir if Keychain CLI is unavailable.
        load_or_create_unix_file_key(data_dir, Some(key))
    }

    fn load_or_create_unix_file_key(
        data_dir: &Path,
        pregenerated: Option<[u8; MASTER_KEY_LEN]>,
    ) -> Result<[u8; MASTER_KEY_LEN], String> {
        std::fs::create_dir_all(data_dir).map_err(|e| format!("无法创建密钥目录：{e}"))?;
        let _ = std::fs::set_permissions(data_dir, std::fs::Permissions::from_mode(0o700));
        let key_path = data_dir.join(UNIX_KEY_FILENAME);
        if key_path.exists() {
            let mut raw = std::fs::read(&key_path).map_err(|e| format!("读取主密钥失败：{e}"))?;
            if raw.len() == MASTER_KEY_LEN {
                let mut key = [0u8; MASTER_KEY_LEN];
                key.copy_from_slice(&raw);
                zeroize_bytes(&mut raw);
                return Ok(key);
            }
            zeroize_bytes(&mut raw);
        }
        let key = match pregenerated {
            Some(k) => k,
            None => generate_random_master_key()?,
        };
        write_atomic(&key_path, &key)?;
        let _ = std::fs::set_permissions(&key_path, std::fs::Permissions::from_mode(0o600));
        Ok(key)
    }
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
mod os_key {
    use super::*;
    #[cfg(unix)]
    use std::os::unix::fs::PermissionsExt;

    pub const PROVIDER_NAME: &str = "os-private-keyfile";

    pub fn load_or_create_master_key(data_dir: &Path) -> Result<[u8; MASTER_KEY_LEN], String> {
        std::fs::create_dir_all(data_dir).map_err(|e| format!("无法创建密钥目录：{e}"))?;
        #[cfg(unix)]
        let _ = std::fs::set_permissions(data_dir, std::fs::Permissions::from_mode(0o700));
        let key_path = data_dir.join(UNIX_KEY_FILENAME);
        if key_path.exists() {
            let mut raw = std::fs::read(&key_path).map_err(|e| format!("读取主密钥失败：{e}"))?;
            if raw.len() != MASTER_KEY_LEN {
                zeroize_bytes(&mut raw);
                return Err("本机主密钥文件格式无效".into());
            }
            let mut key = [0u8; MASTER_KEY_LEN];
            key.copy_from_slice(&raw);
            zeroize_bytes(&mut raw);
            return Ok(key);
        }
        let key = generate_random_master_key()?;
        write_atomic(&key_path, &key)?;
        #[cfg(unix)]
        let _ = std::fs::set_permissions(&key_path, std::fs::Permissions::from_mode(0o600));
        Ok(key)
    }
}

fn write_atomic(target: &Path, bytes: &[u8]) -> Result<(), String> {
    let tmp_path: PathBuf = {
        let mut name = target
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("master-key")
            .to_string();
        name.push_str(".tmp");
        target.with_file_name(name)
    };
    std::fs::write(&tmp_path, bytes).map_err(|e| format!("写入本机密钥临时文件失败：{e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&tmp_path, std::fs::Permissions::from_mode(0o600));
    }
    if target.exists() {
        let _ = std::fs::remove_file(target);
    }
    std::fs::rename(&tmp_path, target).map_err(|e| format!("落盘本机受保护密钥失败：{e}"))?;
    Ok(())
}

async fn put_secret_impl(storage: &Storage, data_dir: &Path, slot_key: &str, plaintext: &str) -> Result<(), String> {
    let valid_key = validate_slot_key(slot_key).map_err(|e| e.to_string())?;
    let mut master_key = os_key::load_or_create_master_key(data_dir)?;
    let encrypted = encrypt_with_master_key(&master_key, valid_key, plaintext.as_bytes());
    zeroize_bytes(&mut master_key);
    let (nonce_b64, cipher_b64, aad) = encrypted?;
    storage
        .put_vault_slot(valid_key, "AES-256-GCM", &nonce_b64, &cipher_b64, &aad)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}

async fn get_secret_impl(storage: &Storage, data_dir: &Path, slot_key: &str) -> Result<Option<String>, String> {
    let valid_key = validate_slot_key(slot_key).map_err(|e| e.to_string())?;
    let Some(record) = storage
        .get_vault_slot(valid_key)
        .await
        .map_err(|e| e.to_string())?
    else {
        return Ok(None);
    };
    let mut master_key = os_key::load_or_create_master_key(data_dir)?;
    let decrypted = decrypt_with_master_key(
        &master_key,
        valid_key,
        &record.nonce_b64,
        &record.cipher_b64,
        &record.aad,
    );
    zeroize_bytes(&mut master_key);
    let mut plain_bytes = decrypted?;
    let text = String::from_utf8(plain_bytes.clone())
        .map_err(|_| "本机敏感数据编码无效".to_string());
    zeroize_bytes(&mut plain_bytes);
    Ok(Some(text?))
}

#[tauri::command]
pub async fn vault_status(state: tauri::State<'_, NativeStorage>) -> Result<VaultStatus, String> {
    let storage = state.storage().await?;
    let keys = storage
        .list_vault_slot_keys()
        .await
        .map_err(|e| e.to_string())?;
    Ok(VaultStatus {
        available: true,
        provider: os_key::PROVIDER_NAME,
        slot_count: keys.len(),
    })
}

#[tauri::command]
pub async fn vault_put_secret(
    state: tauri::State<'_, NativeStorage>,
    slot_key: String,
    plaintext: String,
) -> Result<(), String> {
    let storage = state.storage().await?;
    let data_dir = state.data_dir();
    put_secret_impl(&storage, &data_dir, &slot_key, &plaintext).await
}

#[tauri::command]
pub async fn vault_get_secret(
    state: tauri::State<'_, NativeStorage>,
    slot_key: String,
) -> Result<Option<String>, String> {
    let storage = state.storage().await?;
    let data_dir = state.data_dir();
    get_secret_impl(&storage, &data_dir, &slot_key).await
}

#[tauri::command]
pub async fn vault_delete_secret(
    state: tauri::State<'_, NativeStorage>,
    slot_key: String,
) -> Result<bool, String> {
    let storage = state.storage().await?;
    storage
        .delete_vault_slot(&slot_key)
        .await
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn aes_gcm_roundtrip_and_tamper_detection() {
        let key = generate_random_master_key().expect("key");
        let secret = r#"{"apiKey":"sk-test-1234567890"}"#;
        let (nonce, cipher, aad) = encrypt_with_master_key(&key, "ai.custom_providers.secrets.v1", secret.as_bytes())
            .expect("encrypt");
        assert!(!cipher.contains("sk-test-1234567890"));

        let opened = decrypt_with_master_key(&key, "ai.custom_providers.secrets.v1", &nonce, &cipher, &aad)
            .expect("decrypt");
        assert_eq!(opened, secret.as_bytes());

        // Wrong slot key (AAD mismatch) must fail.
        assert!(decrypt_with_master_key(&key, "auth.session.refresh.v1", &nonce, &cipher, &aad).is_err());

        // Tampered ciphertext must fail GCM tag verification.
        let mut raw = base64::engine::general_purpose::STANDARD.decode(&cipher).unwrap();
        raw[0] ^= 0xff;
        let tampered = base64::engine::general_purpose::STANDARD.encode(&raw);
        assert!(decrypt_with_master_key(&key, "ai.custom_providers.secrets.v1", &nonce, &tampered, &aad).is_err());
    }

    #[tokio::test]
    async fn os_master_key_and_sqlite_vault_end_to_end() {
        let tmp_dir = std::env::temp_dir().join(format!(
            "xuanyu-vault-test-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&tmp_dir).expect("create temp dir");
        let db_path = tmp_dir.join("xuanyu.db");
        let storage = Storage::open_at(db_path.clone()).await.expect("open db");

        let secret = "rt_super_secret_token_99887766";
        put_secret_impl(&storage, &tmp_dir, "auth.session.refresh.v1", secret)
            .await
            .expect("put secret");

        // Verify raw SQLite ciphertext does NOT contain plaintext secret.
        let raw_slot = storage
            .get_vault_slot("auth.session.refresh.v1")
            .await
            .expect("get raw slot")
            .expect("slot exists");
        assert!(!raw_slot.cipher_b64.contains(secret));

        // Verify full round-trip decryption using OS-protected master key (Windows DPAPI on Windows).
        let loaded = get_secret_impl(&storage, &tmp_dir, "auth.session.refresh.v1")
            .await
            .expect("get secret");
        assert_eq!(loaded.as_deref(), Some(secret));

        // Verify delete removes secret.
        assert!(storage
            .delete_vault_slot("auth.session.refresh.v1")
            .await
            .expect("delete"));
        assert_eq!(
            get_secret_impl(&storage, &tmp_dir, "auth.session.refresh.v1")
                .await
                .expect("get after delete"),
            None
        );

        storage.close().await;
        let _ = std::fs::remove_dir_all(&tmp_dir);
    }
}
