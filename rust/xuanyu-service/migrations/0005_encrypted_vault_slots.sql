-- Encrypted local secret vault slots (desktop native IPC only; NEVER exposed via HTTP).
-- Each row holds an OS-master-key-protected AES-256-GCM ciphertext envelope.
CREATE TABLE IF NOT EXISTS encrypted_vault_slots (
    slot_key    TEXT PRIMARY KEY,
    alg         TEXT NOT NULL,
    nonce_b64   TEXT NOT NULL,
    cipher_b64  TEXT NOT NULL,
    aad         TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);
