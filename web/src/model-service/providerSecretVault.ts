import { stripCustomProviderSecrets } from "../ai/customProviderPersistence";
import {
  deleteNativeVaultSecret,
  getNativeVaultSecret,
  isNativeVaultAvailable,
  NATIVE_VAULT_SLOTS,
  putNativeVaultSecret,
} from "../security/nativeVaultBridge";
import { asRecord, type CustomApiConfig, type CustomApiProfiles } from "./types";

export interface ProviderSecretEntry {
  apiKey: string;
  extraHeadersJson?: string;
}

let memoryProviderSecrets: Record<string, ProviderSecretEntry> = {};

export function extractProviderSecretsMap(state: CustomApiProfiles): Record<string, ProviderSecretEntry> {
  const map: Record<string, ProviderSecretEntry> = {};
  for (const profile of state.profiles) {
    const apiKey = profile.config.apiKey.trim();
    const extraHeadersJson = profile.config.extraHeadersJson?.trim() || undefined;
    if (apiKey || extraHeadersJson) {
      map[profile.id] = { apiKey, ...(extraHeadersJson ? { extraHeadersJson } : {}) };
    }
  }
  return map;
}

export function mergeProviderSecrets(state: CustomApiProfiles): CustomApiProfiles {
  if (!isNativeVaultAvailable() || Object.keys(memoryProviderSecrets).length === 0) {
    return state;
  }
  return {
    ...state,
    profiles: state.profiles.map((profile) => {
      const secret = memoryProviderSecrets[profile.id];
      if (!secret) return profile;
      const nextConfig: CustomApiConfig = {
        ...profile.config,
        apiKey: profile.config.apiKey || secret.apiKey,
        ...(profile.config.extraHeadersJson || !secret.extraHeadersJson
          ? {}
          : { extraHeadersJson: secret.extraHeadersJson }),
      };
      return { ...profile, config: nextConfig };
    }),
  };
}

export function persistableProviderStateForDisk(state: CustomApiProfiles): CustomApiProfiles {
  if (!isNativeVaultAvailable()) return state;
  const { profiles } = stripCustomProviderSecrets(state.profiles);
  return { ...state, profiles };
}

export function syncProviderSecretsToNativeVault(state: CustomApiProfiles): void {
  if (!isNativeVaultAvailable()) return;
  const nextSecrets = extractProviderSecretsMap(state);
  memoryProviderSecrets = nextSecrets;
  if (Object.keys(nextSecrets).length > 0) {
    void putNativeVaultSecret(NATIVE_VAULT_SLOTS.AI_CUSTOM_SECRETS, JSON.stringify(nextSecrets));
  } else {
    void deleteNativeVaultSecret(NATIVE_VAULT_SLOTS.AI_CUSTOM_SECRETS);
  }
}

export function resetCustomProviderMemorySecrets(): void {
  memoryProviderSecrets = {};
}

export function clearProviderSecretsFromNativeVault(): void {
  memoryProviderSecrets = {};
  void deleteNativeVaultSecret(NATIVE_VAULT_SLOTS.AI_CUSTOM_SECRETS);
}

export async function readProviderSecretsFromNativeVault(): Promise<Record<string, ProviderSecretEntry>> {
  if (!isNativeVaultAvailable()) return {};
  const stored = await getNativeVaultSecret(NATIVE_VAULT_SLOTS.AI_CUSTOM_SECRETS);
  if (!stored) return {};
  try {
    const obj = asRecord(JSON.parse(stored));
    if (!obj) return {};
    const parsed: Record<string, ProviderSecretEntry> = {};
    for (const [id, entry] of Object.entries(obj)) {
      const rec = asRecord(entry);
      if (!rec) continue;
      const apiKey = typeof rec.apiKey === "string" ? rec.apiKey.trim() : "";
      const extraHeadersJson =
        typeof rec.extraHeadersJson === "string" && rec.extraHeadersJson.trim()
          ? rec.extraHeadersJson.trim()
          : undefined;
      if (apiKey || extraHeadersJson) {
        parsed[id] = { apiKey, ...(extraHeadersJson ? { extraHeadersJson } : {}) };
      }
    }
    return parsed;
  } catch {
    return {};
  }
}

export async function mergeAndPersistVaultSecrets(
  localSecrets: Record<string, ProviderSecretEntry>,
): Promise<{ hadLocalPlaintext: boolean; savedToVault: boolean; hasAnySecret: boolean }> {
  const vaultSecrets = await readProviderSecretsFromNativeVault();
  const merged: Record<string, ProviderSecretEntry> = { ...vaultSecrets, ...localSecrets };
  memoryProviderSecrets = merged;
  const hadLocalPlaintext = Object.keys(localSecrets).length > 0;
  let savedToVault = false;
  if (hadLocalPlaintext) {
    savedToVault = await putNativeVaultSecret(NATIVE_VAULT_SLOTS.AI_CUSTOM_SECRETS, JSON.stringify(merged));
  }
  return { hadLocalPlaintext, savedToVault, hasAnySecret: Object.keys(merged).length > 0 };
}

export async function hydrateVaultSecretsForProfiles(
  readCurrent: () => { valid: boolean; state: CustomApiProfiles },
  rewriteSanitizedDisk: (diskState: CustomApiProfiles) => void,
  emitChanged: () => void,
): Promise<boolean> {
  if (!isNativeVaultAvailable()) return false;
  try {
    const current = readCurrent();
    const localSecrets = current.valid ? extractProviderSecretsMap(current.state) : {};
    const { hadLocalPlaintext, savedToVault, hasAnySecret } = await mergeAndPersistVaultSecrets(localSecrets);
    if (hadLocalPlaintext && savedToVault && current.valid) {
      rewriteSanitizedDisk(persistableProviderStateForDisk(current.state));
    }
    if (hasAnySecret) emitChanged();
    return hasAnySecret;
  } catch {
    return false;
  }
}
