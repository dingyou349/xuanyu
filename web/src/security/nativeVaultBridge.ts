/**
 * Native OS-protected local secret vault bridge (Tauri Desktop).
 *
 * On Tauri desktop builds, secrets are encrypted with an OS-protected master key
 * (Windows DPAPI / macOS Keychain / Unix 0o600 keyfile) + AES-256-GCM and stored
 * in the native SQLite `encrypted_vault_slots` table (never exposed over HTTP).
 * On pure browser builds, calls cleanly degrade to `{ available: false }`.
 */

import { isTauri } from "../platform/tauriBridge";

export interface NativeVaultStatus {
  available: boolean;
  provider: string;
  slotCount: number;
}

export interface NativeVaultAdapter {
  status: () => Promise<NativeVaultStatus>;
  putSecret: (slotKey: string, plaintext: string) => Promise<void>;
  getSecret: (slotKey: string) => Promise<string | null>;
  deleteSecret: (slotKey: string) => Promise<boolean>;
}

export const NATIVE_VAULT_SLOTS = {
  AUTH_REFRESH: "auth.session.refresh.v1",
  AI_CUSTOM_SECRETS: "ai.custom_providers.secrets.v1",
  AI_EXTERNAL_TOOLS_SECRETS: "ai.external_tools.secrets.v1",
} as const;

let testAdapterOverride: NativeVaultAdapter | null = null;

/** Internal test hook for Vitest verification of native vault offload paths. */
export function setNativeVaultTestAdapter(adapter: NativeVaultAdapter | null): void {
  testAdapterOverride = adapter;
}

export function isNativeVaultAvailable(): boolean {
  return testAdapterOverride !== null || isTauri();
}

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

export async function getNativeVaultStatus(): Promise<NativeVaultStatus> {
  if (testAdapterOverride) {
    return testAdapterOverride.status();
  }
  if (!isTauri()) {
    return { available: false, provider: "browser-only", slotCount: 0 };
  }
  try {
    return await tauriInvoke<NativeVaultStatus>("vault_status");
  } catch {
    return { available: false, provider: "unavailable", slotCount: 0 };
  }
}

export async function putNativeVaultSecret(slotKey: string, plaintext: string): Promise<boolean> {
  if (testAdapterOverride) {
    await testAdapterOverride.putSecret(slotKey, plaintext);
    return true;
  }
  if (!isTauri()) return false;
  try {
    await tauriInvoke<void>("vault_put_secret", { slotKey, plaintext });
    return true;
  } catch {
    return false;
  }
}

export async function getNativeVaultSecret(slotKey: string): Promise<string | null> {
  if (testAdapterOverride) {
    return testAdapterOverride.getSecret(slotKey);
  }
  if (!isTauri()) return null;
  try {
    const value = await tauriInvoke<string | null>("vault_get_secret", { slotKey });
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}

export async function deleteNativeVaultSecret(slotKey: string): Promise<boolean> {
  if (testAdapterOverride) {
    return testAdapterOverride.deleteSecret(slotKey);
  }
  if (!isTauri()) return false;
  try {
    return await tauriInvoke<boolean>("vault_delete_secret", { slotKey });
  } catch {
    return false;
  }
}
