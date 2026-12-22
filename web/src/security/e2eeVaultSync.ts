/**
 * Bridges local sensitive client configurations (custom AI provider API keys & external tool tokens)
 * with the opt-in zero-knowledge E2EE cloud vault slots.
 */

import {
  readAiExternalTools,
  saveAiExternalTools,
  type AiExternalToolSettings,
} from "../ai/aiExternalTools";
import {
  exportCustomProvidersBackup,
  mergeImportedCustomProviders,
  parseCustomProvidersBackup,
} from "../ai/customProviderPersistence";
import { loadCustomApiProfiles, saveCustomApiProfiles } from "../model-service/profileStorage";
import {
  fetchE2eeVaultStatus,
  pullE2eeVaultSlot,
  pushE2eeVaultSlot,
  type E2eeVaultStatus,
} from "./e2eeVaultClient";

interface EncryptedCustomProvidersPayload {
  schema: "xuanyu.e2ee.ai_custom_secrets.v1";
  syncedAt: string;
  backupJson: string;
}

interface EncryptedExternalToolsPayload {
  schema: "xuanyu.e2ee.ai_external_tools.v1";
  syncedAt: string;
  settings: AiExternalToolSettings;
}

export interface E2eeSyncSummary {
  pushedCustomProviders: boolean;
  pushedExternalTools: boolean;
  providerCount: number;
}

export interface E2eeRestoreSummary {
  restoredProvidersAdded: number;
  restoredProvidersUpdated: number;
  restoredExternalTools: boolean;
}

function revisionForSlot(status: E2eeVaultStatus, slotName: string): number {
  return status.slots.find((item) => item.slotName === slotName)?.revision ?? 0;
}

/** Encrypts and uploads local custom AI providers & external tool tokens into the user's E2EE vault. */
export async function pushLocalSecretsToE2eeVault(signal?: AbortSignal): Promise<E2eeSyncSummary> {
  const status = await fetchE2eeVaultStatus(signal);
  if (!status.enabled) {
    throw new Error("请先开启端到端加密同步。");
  }

  let pushedCustomProviders = false;
  let providerCount = 0;
  const loaded = loadCustomApiProfiles();
  if (loaded.valid && loaded.state.profiles.length > 0) {
    const payload: EncryptedCustomProvidersPayload = {
      schema: "xuanyu.e2ee.ai_custom_secrets.v1",
      syncedAt: new Date().toISOString(),
      backupJson: exportCustomProvidersBackup(loaded.state, { includeSecrets: true }),
    };
    await pushE2eeVaultSlot(
      "ai_custom_secrets",
      payload,
      revisionForSlot(status, "ai_custom_secrets"),
      signal,
    );
    pushedCustomProviders = true;
    providerCount = loaded.state.profiles.length;
  }

  let pushedExternalTools = false;
  const tools = readAiExternalTools();
  const hasToolsConfig = Boolean(
    tools.mcpEnabled ||
      tools.mcpUrl ||
      tools.mcpToken ||
      tools.webSearchEnabled ||
      tools.webReadEnabled ||
      tools.webUrl ||
      tools.webToken ||
      Object.keys(tools.searchProfiles).length > 0,
  );
  if (hasToolsConfig) {
    const payload: EncryptedExternalToolsPayload = {
      schema: "xuanyu.e2ee.ai_external_tools.v1",
      syncedAt: new Date().toISOString(),
      settings: tools,
    };
    await pushE2eeVaultSlot(
      "ai_external_tools",
      payload,
      revisionForSlot(status, "ai_external_tools"),
      signal,
    );
    pushedExternalTools = true;
  }

  return { pushedCustomProviders, pushedExternalTools, providerCount };
}

/** Downloads, decrypts, and merges encrypted custom AI providers & external tool tokens back onto this device. */
export async function pullLocalSecretsFromE2eeVault(signal?: AbortSignal): Promise<E2eeRestoreSummary> {
  const status = await fetchE2eeVaultStatus(signal);
  if (!status.enabled) {
    throw new Error("云端未开启端到端加密同步。");
  }

  let restoredProvidersAdded = 0;
  let restoredProvidersUpdated = 0;
  let restoredExternalTools = false;

  if (status.slots.some((s) => s.slotName === "ai_custom_secrets")) {
    const { payload } = await pullE2eeVaultSlot<EncryptedCustomProvidersPayload>("ai_custom_secrets", signal);
    if (payload?.schema === "xuanyu.e2ee.ai_custom_secrets.v1" && typeof payload.backupJson === "string") {
      const parsed = parseCustomProvidersBackup(payload.backupJson);
      const current = loadCustomApiProfiles();
      if (current.valid) {
        const merged = mergeImportedCustomProviders(current.state.profiles, parsed.profiles);
        const nextSelection = current.state.selection ?? parsed.selection;
        saveCustomApiProfiles(
          { version: 2, selection: nextSelection, profiles: merged.profiles },
          current.snapshot,
        );
        restoredProvidersAdded = merged.added;
        restoredProvidersUpdated = merged.updated;
      }
    }
  }

  if (status.slots.some((s) => s.slotName === "ai_external_tools")) {
    const { payload } = await pullE2eeVaultSlot<EncryptedExternalToolsPayload>("ai_external_tools", signal);
    if (payload?.schema === "xuanyu.e2ee.ai_external_tools.v1" && payload.settings) {
      saveAiExternalTools(payload.settings);
      restoredExternalTools = true;
    }
  }

  return { restoredProvidersAdded, restoredProvidersUpdated, restoredExternalTools };
}
