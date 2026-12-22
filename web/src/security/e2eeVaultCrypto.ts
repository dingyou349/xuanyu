/**
 * Zero-knowledge client-side E2EE vault cryptographic primitives (WebCrypto).
 *
 * Hierarchy:
 *   Passphrase  --PBKDF2-SHA256 (600,000 iters, 16B salt)--> KEK --AES-256-GCM--> wrappedDek
 *   RecoveryKey --HKDF-SHA256 (32B random secret)----------> RK  --AES-256-GCM--> recoveryWrappedDek
 *   DEK (256-bit random) --HKDF-SHA256 (slot context)------> SlotKey --AES-256-GCM(AAD)--> ciphertext
 *
 * Plaintext passphrases, recovery keys, DEKs, and payloads never leave the device.
 */

export const E2EE_VAULT_VERSION = 1;
export const E2EE_KDF_ALGORITHM = "PBKDF2-SHA256" as const;
export const E2EE_CIPHER_ALGORITHM = "AES-256-GCM" as const;
export const DEFAULT_E2EE_KDF_ITERATIONS = 600_000;
export const MIN_E2EE_KDF_ITERATIONS = 600_000;

export type E2eeVaultSlotName =
  | "ai_custom_secrets"
  | "ai_external_tools"
  | "ai_conversations_private"
  | "private_memory";

export interface E2eeEnvelope {
  algorithm: typeof E2EE_CIPHER_ALGORITHM;
  ivB64: string;
  ciphertextB64: string;
  aad: string;
}

export interface E2eeVaultBundle {
  vaultVersion: number;
  kdfAlgorithm: typeof E2EE_KDF_ALGORITHM;
  kdfIterations: number;
  kdfSaltB64: string;
  wrappedDek: E2eeEnvelope;
  recoveryWrappedDek: E2eeEnvelope;
}

export interface CreatedE2eeVault {
  bundle: E2eeVaultBundle;
  dekBytes: Uint8Array;
  recoveryKeyFormatted: string;
}

export interface EncryptedSlotEnvelope {
  cipherAlgorithm: typeof E2EE_CIPHER_ALGORITHM;
  ivB64: string;
  ciphertextB64: string;
  aad: string;
}

const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 unambiguous chars (5 bits/char)
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function requireSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("当前运行环境不支持浏览器加密能力，请使用 HTTPS 或桌面版。");
  }
  return subtle;
}

function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  globalThis.crypto.getRandomValues(out);
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBytes(raw: string): Uint8Array {
  const normalized = raw.trim().replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function zeroizeUint8Array(buf: Uint8Array | null | undefined): void {
  if (!buf) return;
  buf.fill(0);
}

export function formatRecoveryKey(rawBytes: Uint8Array): string {
  // Encode 32 bytes (256 bits) into 52 base32 chars grouped by 4: XXXX-XXXX-...
  let bits = 0;
  let value = 0;
  let chars = "";
  for (const byte of rawBytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      chars += RECOVERY_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    chars += RECOVERY_ALPHABET[(value << (5 - bits)) & 31];
  }
  const groups: string[] = [];
  for (let i = 0; i < chars.length; i += 4) {
    groups.push(chars.slice(i, i + 4));
  }
  return groups.join("-");
}

export function normalizeRecoveryKey(input: string): Uint8Array {
  const cleaned = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (cleaned.length < 40) {
    throw new Error("恢复密钥格式无效，请检查是否完整复制。");
  }
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of cleaned) {
    const idx = RECOVERY_ALPHABET.indexOf(ch);
    if (idx < 0) {
      throw new Error("恢复密钥包含无效字符，请核对后重试。");
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  if (bytes.length < 32) {
    throw new Error("恢复密钥长度不足，请核对后重试。");
  }
  return new Uint8Array(bytes.slice(0, 32));
}

function dekWrapAad(userId: string): string {
  return `xuanyu:e2ee:v${E2EE_VAULT_VERSION}:${userId}:dek`;
}

function recoveryWrapAad(userId: string): string {
  return `xuanyu:e2ee:v${E2EE_VAULT_VERSION}:${userId}:recovery`;
}

export function slotEnvelopeAad(userId: string, slotName: E2eeVaultSlotName, keyVersion: number): string {
  return `xuanyu:e2ee:v${E2EE_VAULT_VERSION}:${userId}:${slotName}:kv${keyVersion}`;
}

async function derivePassphraseKek(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const subtle = requireSubtle();
  const baseKey = await subtle.importKey(
    "raw",
    textEncoder.encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: toArrayBuffer(salt),
      iterations,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function deriveRecoveryKek(recoveryKeyBytes: Uint8Array, userId: string): Promise<CryptoKey> {
  const subtle = requireSubtle();
  const baseKey = await subtle.importKey("raw", toArrayBuffer(recoveryKeyBytes), "HKDF", false, ["deriveKey"]);
  return subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: textEncoder.encode(`xuanyu:e2ee:recovery-salt:v${E2EE_VAULT_VERSION}`),
      info: textEncoder.encode(`xuanyu:e2ee:recovery-kek:${userId}`),
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function deriveSlotAesKey(dekBytes: Uint8Array, slotName: E2eeVaultSlotName): Promise<CryptoKey> {
  const subtle = requireSubtle();
  const baseKey = await subtle.importKey("raw", toArrayBuffer(dekBytes), "HKDF", false, ["deriveKey"]);
  return subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: textEncoder.encode(`xuanyu:e2ee:slot-salt:v${E2EE_VAULT_VERSION}`),
      info: textEncoder.encode(`xuanyu:e2ee:slot:${slotName}`),
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function aesGcmEncrypt(key: CryptoKey, plaintext: Uint8Array, aad: string): Promise<E2eeEnvelope> {
  const subtle = requireSubtle();
  const iv = randomBytes(12);
  const cipherBuf = await subtle.encrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
      additionalData: textEncoder.encode(aad),
      tagLength: 128,
    },
    key,
    toArrayBuffer(plaintext),
  );
  return {
    algorithm: E2EE_CIPHER_ALGORITHM,
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(cipherBuf)),
    aad,
  };
}

async function aesGcmDecrypt(key: CryptoKey, envelope: Pick<E2eeEnvelope, "ivB64" | "ciphertextB64" | "aad">, expectedAad: string): Promise<Uint8Array> {
  if (envelope.aad !== expectedAad) {
    throw new Error("密文上下文校验失败，已中止解密。");
  }
  const subtle = requireSubtle();
  const iv = base64ToBytes(envelope.ivB64);
  const ct = base64ToBytes(envelope.ciphertextB64);
  const plainBuf = await subtle.decrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
      additionalData: textEncoder.encode(expectedAad),
      tagLength: 128,
    },
    key,
    toArrayBuffer(ct),
  );
  return new Uint8Array(plainBuf);
}

/**
 * Generates a brand-new 256-bit DEK and 256-bit Recovery Key, wrapping the DEK
 * under both the user's passphrase (PBKDF2-SHA256) and the recovery key.
 */
export async function createE2eeVaultBundle(
  userId: string,
  passphrase: string,
  options?: { iterations?: number },
): Promise<CreatedE2eeVault> {
  if (!userId.trim()) throw new Error("缺少账号标识，无法初始化加密同步。");
  if (passphrase.length < 8) throw new Error("加密口令长度至少需要 8 位字符。");

  const iterations = options?.iterations ?? DEFAULT_E2EE_KDF_ITERATIONS;
  const salt = randomBytes(16);
  const dekBytes = randomBytes(32);
  const recoveryRaw = randomBytes(32);

  try {
    const passKek = await derivePassphraseKek(passphrase, salt, iterations);
    const wrappedDek = await aesGcmEncrypt(passKek, dekBytes, dekWrapAad(userId));

    const recKek = await deriveRecoveryKek(recoveryRaw, userId);
    const recoveryWrappedDek = await aesGcmEncrypt(recKek, dekBytes, recoveryWrapAad(userId));

    return {
      bundle: {
        vaultVersion: E2EE_VAULT_VERSION,
        kdfAlgorithm: E2EE_KDF_ALGORITHM,
        kdfIterations: iterations,
        kdfSaltB64: bytesToBase64(salt),
        wrappedDek,
        recoveryWrappedDek,
      },
      dekBytes,
      recoveryKeyFormatted: formatRecoveryKey(recoveryRaw),
    };
  } finally {
    zeroizeUint8Array(recoveryRaw);
  }
}

/** Unwraps the 256-bit DEK using the user's passphrase. */
export async function unlockVaultWithPassphrase(
  userId: string,
  passphrase: string,
  meta: { kdfSaltB64: string; kdfIterations: number; wrappedDek: E2eeEnvelope },
): Promise<Uint8Array> {
  const salt = base64ToBytes(meta.kdfSaltB64);
  const kek = await derivePassphraseKek(passphrase, salt, meta.kdfIterations);
  try {
    const dek = await aesGcmDecrypt(kek, meta.wrappedDek, dekWrapAad(userId));
    if (dek.length !== 32) throw new Error("密钥长度异常");
    return dek;
  } catch {
    throw new Error("加密口令不正确，无法解锁云端密文。");
  }
}

/** Unwraps the 256-bit DEK using the 256-bit Recovery Key. */
export async function unlockVaultWithRecoveryKey(
  userId: string,
  recoveryKeyInput: string,
  recoveryWrappedDek: E2eeEnvelope,
): Promise<Uint8Array> {
  const recoveryRaw = normalizeRecoveryKey(recoveryKeyInput);
  try {
    const recKek = await deriveRecoveryKek(recoveryRaw, userId);
    const dek = await aesGcmDecrypt(recKek, recoveryWrappedDek, recoveryWrapAad(userId));
    if (dek.length !== 32) throw new Error("密钥长度异常");
    return dek;
  } catch {
    throw new Error("恢复密钥无效，无法解锁云端密文。");
  } finally {
    zeroizeUint8Array(recoveryRaw);
  }
}

/**
 * Re-wraps an already unlocked DEK under a new passphrase (fresh salt & IV),
 * leaving existing encrypted cloud slots intact and readable.
 */
export async function rewrapVaultPassphrase(
  userId: string,
  dekBytes: Uint8Array,
  newPassphrase: string,
  options?: { iterations?: number; rotateRecoveryKey?: boolean },
): Promise<{
  kdfAlgorithm: typeof E2EE_KDF_ALGORITHM;
  kdfIterations: number;
  kdfSaltB64: string;
  wrappedDek: E2eeEnvelope;
  recoveryWrappedDek?: E2eeEnvelope;
  newRecoveryKeyFormatted?: string;
}> {
  if (newPassphrase.length < 8) throw new Error("新的加密口令长度至少需要 8 位字符。");
  const iterations = options?.iterations ?? DEFAULT_E2EE_KDF_ITERATIONS;
  const salt = randomBytes(16);
  const passKek = await derivePassphraseKek(newPassphrase, salt, iterations);
  const wrappedDek = await aesGcmEncrypt(passKek, dekBytes, dekWrapAad(userId));

  if (!options?.rotateRecoveryKey) {
    return {
      kdfAlgorithm: E2EE_KDF_ALGORITHM,
      kdfIterations: iterations,
      kdfSaltB64: bytesToBase64(salt),
      wrappedDek,
    };
  }

  const recoveryRaw = randomBytes(32);
  try {
    const recKek = await deriveRecoveryKek(recoveryRaw, userId);
    const recoveryWrappedDek = await aesGcmEncrypt(recKek, dekBytes, recoveryWrapAad(userId));
    return {
      kdfAlgorithm: E2EE_KDF_ALGORITHM,
      kdfIterations: iterations,
      kdfSaltB64: bytesToBase64(salt),
      wrappedDek,
      recoveryWrappedDek,
      newRecoveryKeyFormatted: formatRecoveryKey(recoveryRaw),
    };
  } finally {
    zeroizeUint8Array(recoveryRaw);
  }
}

/** Encrypts a JSON-serializable payload for a specific vault slot with AAD binding. */
export async function encryptVaultSlotPayload<T>(
  dekBytes: Uint8Array,
  userId: string,
  slotName: E2eeVaultSlotName,
  keyVersion: number,
  payload: T,
): Promise<EncryptedSlotEnvelope> {
  const slotKey = await deriveSlotAesKey(dekBytes, slotName);
  const aad = slotEnvelopeAad(userId, slotName, keyVersion);
  const plaintext = textEncoder.encode(JSON.stringify(payload));
  const env = await aesGcmEncrypt(slotKey, plaintext, aad);
  return {
    cipherAlgorithm: E2EE_CIPHER_ALGORITHM,
    ivB64: env.ivB64,
    ciphertextB64: env.ciphertextB64,
    aad: env.aad,
  };
}

/** Decrypts and parses a JSON payload from an encrypted cloud slot envelope. */
export async function decryptVaultSlotPayload<T>(
  dekBytes: Uint8Array,
  userId: string,
  slotName: E2eeVaultSlotName,
  record: { keyVersion: number; ivB64: string; ciphertextB64: string; aad: string },
): Promise<T> {
  const slotKey = await deriveSlotAesKey(dekBytes, slotName);
  const expectedAad = slotEnvelopeAad(userId, slotName, record.keyVersion);
  const plainBytes = await aesGcmDecrypt(slotKey, record, expectedAad);
  const jsonText = textDecoder.decode(plainBytes);
  return JSON.parse(jsonText) as T;
}
