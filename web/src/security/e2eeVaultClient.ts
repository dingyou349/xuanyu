/**
 * Zero-knowledge E2EE Cloud Vault client & in-memory key lock controller.
 *
 * - Default-off: users explicitly opt in via Settings -> 账号与安全.
 * - Unlocked DEK lives ONLY in JS module memory and is zeroized immediately on
 *   lock, logout, or account switch.
 */

import { apiV2 } from "../api/applicationClient";
import { getSession } from "../api/sessionState";
import {
  createE2eeVaultBundle,
  decryptVaultSlotPayload,
  encryptVaultSlotPayload,
  rewrapVaultPassphrase,
  unlockVaultWithPassphrase,
  unlockVaultWithRecoveryKey,
  zeroizeUint8Array,
  type E2eeEnvelope,
  type E2eeVaultSlotName,
} from "./e2eeVaultCrypto";

export interface E2eeVaultMeta {
  vaultVersion: number;
  kdfAlgorithm: string;
  kdfIterations: number;
  kdfSaltB64: string;
  wrappedDek: E2eeEnvelope;
  recoveryWrappedDek?: E2eeEnvelope;
  keyVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface E2eeVaultSlotSummary {
  slotName: E2eeVaultSlotName;
  keyVersion: number;
  revision: number;
  cipherAlgorithm: string;
  sizeBytes: number;
  updatedAt: string;
}

export interface E2eeVaultSlotRecord extends E2eeVaultSlotSummary {
  ivB64: string;
  ciphertextB64: string;
  aad: string;
}

export interface E2eeVaultStatus {
  enabled: boolean;
  storageReady: boolean;
  meta?: E2eeVaultMeta;
  slots: E2eeVaultSlotSummary[];
  totalSizeBytes: number;
  quotaBytes: number;
}

export interface E2eeLockSnapshot {
  unlocked: boolean;
  userId: string | null;
  keyVersion: number;
}

const E2EE_LOCK_EVENT = "xuanyu:e2ee-vault-lock-changed";
const ACCOUNT_CHANGED_EVENT = "xuanyu:session-account-changed";

let activeDek: Uint8Array | null = null;
let activeUserId: string | null = null;
let activeKeyVersion = 0;

if (typeof window !== "undefined") {
  window.addEventListener(ACCOUNT_CHANGED_EVENT, () => {
    lockE2eeVault();
  });
}

function emitLockChanged(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new Event(E2EE_LOCK_EVENT));
  } catch {
    /* Ignore restricted environments */
  }
}

function setUnlockedState(userId: string, dek: Uint8Array, keyVersion: number): void {
  zeroizeUint8Array(activeDek);
  activeDek = dek;
  activeUserId = userId;
  activeKeyVersion = keyVersion;
  emitLockChanged();
}

/** Zeroizes and clears the unlocked DEK from memory immediately. */
export function lockE2eeVault(): void {
  const hadKey = activeDek !== null || activeUserId !== null;
  zeroizeUint8Array(activeDek);
  activeDek = null;
  activeUserId = null;
  activeKeyVersion = 0;
  if (hadKey) emitLockChanged();
}

export function getE2eeLockSnapshot(): E2eeLockSnapshot {
  const currentUserId = getSession()?.user.id ?? null;
  const matched = Boolean(activeDek && activeUserId && currentUserId && activeUserId === currentUserId);
  return {
    unlocked: matched,
    userId: matched ? activeUserId : null,
    keyVersion: matched ? activeKeyVersion : 0,
  };
}

export function subscribeE2eeLock(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(E2EE_LOCK_EVENT, onChange);
  return () => window.removeEventListener(E2EE_LOCK_EVENT, onChange);
}

function requireUnlocked(userId: string): { dek: Uint8Array; keyVersion: number } {
  if (!activeDek || activeUserId !== userId || activeKeyVersion < 1) {
    throw new Error("请先输入你的加密口令解锁云端保险库。");
  }
  return { dek: activeDek, keyVersion: activeKeyVersion };
}

function requireSignedInUserId(): string {
  const userId = getSession()?.user.id;
  if (!userId) throw new Error("请先登录后再使用云端加密同步。");
  return userId;
}

export async function fetchE2eeVaultStatus(signal?: AbortSignal): Promise<E2eeVaultStatus> {
  return apiV2<E2eeVaultStatus>("/me/e2ee-vault", "GET", undefined, signal);
}

/**
 * Enables opt-in zero-knowledge E2EE cloud sync for the signed-in user.
 * Returns the one-time Recovery Key that the user must save offline.
 */
export async function setupE2eeVault(
  passphrase: string,
  options?: { iterations?: number; signal?: AbortSignal },
): Promise<{ meta: E2eeVaultMeta; recoveryKey: string }> {
  const userId = requireSignedInUserId();
  const created = await createE2eeVaultBundle(userId, passphrase, { iterations: options?.iterations });
  try {
    const resp = await apiV2<{ enabled: boolean; meta: E2eeVaultMeta }>(
      "/me/e2ee-vault/setup",
      "PUT",
      created.bundle,
      options?.signal,
    );
    setUnlockedState(userId, created.dekBytes, resp.meta.keyVersion);
    return {
      meta: resp.meta,
      recoveryKey: created.recoveryKeyFormatted,
    };
  } catch (error) {
    zeroizeUint8Array(created.dekBytes);
    throw error;
  }
}

export async function unlockE2eeVaultWithPassphrase(
  passphrase: string,
  meta: E2eeVaultMeta,
): Promise<void> {
  const userId = requireSignedInUserId();
  const dek = await unlockVaultWithPassphrase(userId, passphrase, meta);
  setUnlockedState(userId, dek, meta.keyVersion);
}

export async function unlockE2eeVaultWithRecoveryKey(
  recoveryKey: string,
  meta: E2eeVaultMeta,
): Promise<void> {
  const userId = requireSignedInUserId();
  if (!meta.recoveryWrappedDek) {
    throw new Error("当前加密保险库未配置恢复密钥。");
  }
  const dek = await unlockVaultWithRecoveryKey(userId, recoveryKey, meta.recoveryWrappedDek);
  setUnlockedState(userId, dek, meta.keyVersion);
}

export async function updateE2eeVaultPassphrase(
  newPassphrase: string,
  options?: { rotateRecoveryKey?: boolean; iterations?: number; signal?: AbortSignal },
): Promise<{ meta: E2eeVaultMeta; newRecoveryKey?: string }> {
  const userId = requireSignedInUserId();
  const { dek, keyVersion } = requireUnlocked(userId);
  const rewrapped = await rewrapVaultPassphrase(userId, dek, newPassphrase, {
    iterations: options?.iterations,
    rotateRecoveryKey: options?.rotateRecoveryKey,
  });
  const resp = await apiV2<{ ok: boolean; meta: E2eeVaultMeta }>(
    "/me/e2ee-vault/passphrase",
    "PUT",
    {
      expectedKeyVersion: keyVersion,
      kdfAlgorithm: rewrapped.kdfAlgorithm,
      kdfIterations: rewrapped.kdfIterations,
      kdfSaltB64: rewrapped.kdfSaltB64,
      wrappedDek: rewrapped.wrappedDek,
      ...(rewrapped.recoveryWrappedDek ? { recoveryWrappedDek: rewrapped.recoveryWrappedDek } : {}),
    },
    options?.signal,
  );
  activeKeyVersion = resp.meta.keyVersion;
  emitLockChanged();
  return {
    meta: resp.meta,
    newRecoveryKey: rewrapped.newRecoveryKeyFormatted,
  };
}

export async function disableAndWipeE2eeVault(signal?: AbortSignal): Promise<void> {
  requireSignedInUserId();
  await apiV2<{ ok: boolean }>("/me/e2ee-vault", "DELETE", undefined, signal);
  lockE2eeVault();
}

export async function pushE2eeVaultSlot<T>(
  slotName: E2eeVaultSlotName,
  payload: T,
  expectedRevision: number,
  signal?: AbortSignal,
): Promise<E2eeVaultSlotRecord> {
  const userId = requireSignedInUserId();
  const { dek, keyVersion } = requireUnlocked(userId);
  const envelope = await encryptVaultSlotPayload(dek, userId, slotName, keyVersion, payload);
  return apiV2<E2eeVaultSlotRecord>(
    `/me/e2ee-vault/slots/${slotName}`,
    "PUT",
    {
      expectedRevision,
      keyVersion,
      cipherAlgorithm: envelope.cipherAlgorithm,
      ivB64: envelope.ivB64,
      ciphertextB64: envelope.ciphertextB64,
      aad: envelope.aad,
    },
    signal,
  );
}

export async function pullE2eeVaultSlot<T>(
  slotName: E2eeVaultSlotName,
  signal?: AbortSignal,
): Promise<{ record: E2eeVaultSlotRecord; payload: T }> {
  const userId = requireSignedInUserId();
  const { dek } = requireUnlocked(userId);
  const record = await apiV2<E2eeVaultSlotRecord>(`/me/e2ee-vault/slots/${slotName}`, "GET", undefined, signal);
  const payload = await decryptVaultSlotPayload<T>(dek, userId, slotName, record);
  return { record, payload };
}

export async function deleteE2eeVaultSlot(slotName: E2eeVaultSlotName, signal?: AbortSignal): Promise<void> {
  requireSignedInUserId();
  await apiV2<{ ok: boolean }>(`/me/e2ee-vault/slots/${slotName}`, "DELETE", undefined, signal);
}
