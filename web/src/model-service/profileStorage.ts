import type { ModelRoute } from "../ai/modelRouting";
import {
  emitCustomProvidersChanged,
  mirrorCustomProvidersToDurableStore,
  readDurableCustomProviders,
} from "../ai/customProviderPersistence";
import { clearAiExternalToolSecrets } from "../ai/aiExternalTools";
import { clearProviderConnectionTelemetry } from "../ai/providerTelemetry";
import {
  clearProviderSecretsFromNativeVault,
  hydrateVaultSecretsForProfiles,
  mergeProviderSecrets,
  persistableProviderStateForDisk,
  resetCustomProviderMemorySecrets,
  syncProviderSecretsToNativeVault,
} from "./providerSecretVault";

export { resetCustomProviderMemorySecrets };
import { normalizeProviderFormBase, stripEndpointActionSuffix } from "../../../shared/ai/provider-setup";
import {
  API_PRESETS,
  asRecord,
  CUSTOM_CFG_STORAGE_KEY,
  CUSTOM_PROFILES_STORAGE_KEY,
  MODE_STORAGE_KEY,
  SESSIONS_STORAGE_KEY,
  type AiMode,
  type ChatSession,
  type CustomApiConfig,
  type CustomApiProfiles,
  type CustomApiProfilesRead,
  type CustomModelSelection,
} from "./types";
import { customRequestOptions } from "./reasoningHelpers";

/** In-memory identity for credentials, protocol and routing headers. */
export function customProviderConnectionKey(config: CustomApiConfig): string {
  return JSON.stringify([
    config.providerPreset,
    normalizeProviderFormBase(stripEndpointActionSuffix(config.endpoint)) ?? config.endpoint.trim(),
    config.apiKey.trim(),
    config.providerPreset === "anthropic" ? config.authStyle ?? "x-api-key" : "",
    config.extraHeadersJson?.trim() || "",
  ]);
}

export function isCurrentCustomProviderConnection(providerId: string, config: CustomApiConfig): boolean {
  const profiles = loadCustomApiProfiles();
  const current = profiles.valid && profiles.state.profiles.find((item) => item.id === providerId);
  return !!current && customProviderConnectionKey(current.config) === customProviderConnectionKey(config);
}

const MAX_ALLOWED_CUSTOM_MAX_TOKENS = 10_000_000;
const MAX_TOKENS_POLICY_UPSTREAM_DEFAULT = "upstream-default";

export function getDefaultCustomConfig(): CustomApiConfig {
  return {
    providerPreset: "deepseek",
    endpoint: "https://api.deepseek.com/v1",
    apiKey: "",
    model: "deepseek-chat",
    temperature: 0.7,
    maxTokens: 0,
  };
}

export function resolveDefaultAiMode(hasSession: boolean): "server" | "custom" {
  if (hasSession) return "server";
  const hasCustom = loadCustomApiProfiles().state.profiles.some((profile) => Boolean(profile.config.endpoint.trim()));
  return hasCustom ? "custom" : "server";
}

export function getStoredAiMode(fallback: AiMode = "server"): AiMode {
  const safeFallback: AiMode = fallback === "platform" ? "server" : fallback;
  try {
    const val = localStorage.getItem(MODE_STORAGE_KEY);
    if (val === "custom" || val === "server") return val;
    if (val === "platform") return safeFallback;
  } catch {}
  return safeFallback;
}

export function setStoredAiMode(mode: AiMode): boolean {
  try {
    localStorage.setItem(MODE_STORAGE_KEY, mode);
    const current = loadCustomApiProfiles();
    if (current.valid) {
      void mirrorCustomProvidersToDurableStore(current.state, mode);
    }
    emitCustomProvidersChanged();
    return true;
  } catch {
    return false;
  }
}

export function normalizeCustomConfig(
  value: unknown,
  options?: { migrateLegacyDefaultMaxTokens?: boolean },
): CustomApiConfig {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("服务配置格式无效");
  const raw = value as Record<string, unknown>;
  const rawMax = raw.maxTokens;
  const normalizedMax =
    rawMax === undefined || rawMax === null || rawMax === ""
      ? 0
      : options?.migrateLegacyDefaultMaxTokens && rawMax === 4096
        ? 0
        : rawMax;
  const config = { ...getDefaultCustomConfig(), ...raw, maxTokens: normalizedMax } as CustomApiConfig;
  if (
    !Object.prototype.hasOwnProperty.call(API_PRESETS, config.providerPreset) ||
    typeof config.endpoint !== "string" ||
    typeof config.apiKey !== "string" ||
    typeof config.model !== "string" ||
    (config.authStyle !== undefined && !["x-api-key", "bearer", "both"].includes(config.authStyle)) ||
    !Number.isFinite(config.temperature) ||
    config.temperature < 0 ||
    config.temperature > 2 ||
    !Number.isInteger(config.maxTokens) ||
    config.maxTokens < 0 ||
    config.maxTokens > MAX_ALLOWED_CUSTOM_MAX_TOKENS
  ) {
    throw new Error("服务配置格式无效");
  }
  customRequestOptions(config);
  return config;
}

export function normalizeCustomProfiles(
  value: unknown,
  options?: { migrateLegacyDefaultMaxTokens?: boolean },
): CustomApiProfiles {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("服务配置列表格式无效");
  const data = value as Omit<CustomApiProfiles, "version"> & {
    version: number;
    activeId?: string;
    maxTokensPolicy?: string;
  };
  if (![1, 2].includes(data.version) || !Array.isArray(data.profiles) || data.profiles.length > 50) {
    throw new Error("服务配置列表格式无效");
  }
  const migrateLegacy = Boolean(
    options?.migrateLegacyDefaultMaxTokens && data.maxTokensPolicy !== MAX_TOKENS_POLICY_UPSTREAM_DEFAULT,
  );
  const ids = new Set<string>();
  const profiles = data.profiles.map((profile) => {
    if (
      !profile ||
      typeof profile.id !== "string" ||
      !profile.id ||
      ids.has(profile.id) ||
      typeof profile.name !== "string" ||
      !profile.name.trim() ||
      profile.name.length > 80
    ) {
      throw new Error("服务配置列表格式无效");
    }
    ids.add(profile.id);
    const config = normalizeCustomConfig(profile.config, { migrateLegacyDefaultMaxTokens: migrateLegacy });
    config.model = config.model.trim();
    const models = data.version === 1 ? (config.model ? [config.model] : []) : profile.models;
    if (!Array.isArray(models) || models.some((model) => typeof model !== "string" || !model.trim())) {
      throw new Error("供应商模型列表格式无效");
    }
    const unique = [...new Set(models.map((model) => model.trim()))];
    if (unique.length ? !unique.includes(config.model) : config.model !== "") {
      throw new Error("供应商默认模型不存在");
    }
    return { id: profile.id, name: profile.name.trim(), config, models: unique };
  });
  if (data.version === 1) {
    const active = profiles.find((profile) => profile.id === data.activeId);
    if (!active) throw new Error("当前服务配置不存在");
    return { version: 2, selection: { providerId: active.id, modelId: active.config.model, legacyFinal: true }, profiles };
  }
  const selection = data.selection;
  if (
    selection !== null &&
    (!selection ||
      typeof selection.providerId !== "string" ||
      !selection.providerId ||
      typeof selection.modelId !== "string" ||
      (!selection.modelId && !selection.legacyFinal) ||
      (selection.legacyFinal !== undefined && selection.legacyFinal !== true))
  ) {
    throw new Error("模型选择格式无效");
  }
  const active = profiles.find((profile) => profile.id === selection?.providerId);
  const available =
    selection &&
    active &&
    (active.models.includes(selection.modelId) || (selection.legacyFinal && !selection.modelId && !active.models.length));
  return { version: 2, selection: available ? selection : null, profiles };
}

/** Read without migration writes; a malformed store is retained and fails closed. */
export function loadCustomApiProfiles(): CustomApiProfilesRead {
  const safeState: CustomApiProfiles = { version: 2, selection: null, profiles: [] };
  try {
    const raw = localStorage.getItem(CUSTOM_PROFILES_STORAGE_KEY);
    const legacy = localStorage.getItem(CUSTOM_CFG_STORAGE_KEY);
    const snapshot = JSON.stringify([raw, legacy]);
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw);
      const parsedRec = asRecord(parsed);
      const legacyRetained =
        typeof parsedRec?.legacySource === "string" && (legacy === null || parsedRec.legacySource === legacy);
      return {
        valid: true,
        state: mergeProviderSecrets(normalizeCustomProfiles(parsed, { migrateLegacyDefaultMaxTokens: true })),
        snapshot,
        legacyRetained,
      };
    }
    const state =
      legacy === null
        ? safeState
        : normalizeCustomProfiles(
            {
              version: 1,
              activeId: "current",
              profiles: [{ id: "current", name: "当前服务", config: JSON.parse(legacy) as unknown }],
            },
            { migrateLegacyDefaultMaxTokens: true },
          );
    return { valid: true, state: mergeProviderSecrets(state), snapshot, legacyRetained: false };
  } catch {
    return { valid: false, state: safeState, snapshot: "", legacyRetained: false };
  }
}

/** The snapshot prevents an open dialog from replacing another tab's edits. */
export function saveCustomApiProfiles(state: CustomApiProfiles, expectedSnapshot: string): void {
  const current = loadCustomApiProfiles();
  if (!current.valid) throw new Error("服务配置数据损坏，原数据已保留，请检查本机存储。");
  if (current.snapshot !== expectedSnapshot) throw new Error("服务配置已被其他页面修改，请关闭后重新打开。");
  const normalized = normalizeCustomProfiles(state);
  const [rawProfiles, legacy] = JSON.parse(current.snapshot) as [string | null, string | null];
  const migratedSource = rawProfiles === null ? legacy : current.legacyRetained ? legacy : null;
  const diskState = persistableProviderStateForDisk(normalized);
  const persisted = { ...diskState, maxTokensPolicy: MAX_TOKENS_POLICY_UPSTREAM_DEFAULT };
  const raw = JSON.stringify(migratedSource === null ? persisted : { ...persisted, legacySource: migratedSource });
  syncProviderSecretsToNativeVault(normalized);
  try {
    localStorage.setItem(CUSTOM_PROFILES_STORAGE_KEY, raw);
  } catch {
    throw new Error("服务配置保存失败，请检查本机存储或空间。");
  }
  for (const profile of current.state.profiles) {
    const next = normalized.profiles.find((candidate) => candidate.id === profile.id);
    if (!next || customProviderConnectionKey(profile.config) !== customProviderConnectionKey(next.config)) {
      clearProviderConnectionTelemetry(profile.id);
    }
  }
  if (migratedSource !== null) {
    try {
      if (localStorage.getItem(CUSTOM_CFG_STORAGE_KEY) === migratedSource) localStorage.removeItem(CUSTOM_CFG_STORAGE_KEY);
      if (
        localStorage.getItem(CUSTOM_CFG_STORAGE_KEY) !== migratedSource &&
        localStorage.getItem(CUSTOM_PROFILES_STORAGE_KEY) === raw
      ) {
        localStorage.setItem(CUSTOM_PROFILES_STORAGE_KEY, JSON.stringify(persisted));
      }
    } catch {
      /* The dialog explains when a migrated copy remains. */
    }
  }
  void mirrorCustomProvidersToDurableStore(diskState, getStoredAiMode());
  emitCustomProvidersChanged();
}

export function hydrateCustomApiSecretsFromNativeVault(): Promise<boolean> {
  return hydrateVaultSecretsForProfiles(
    loadCustomApiProfiles,
    (diskState) => {
      localStorage.setItem(
        CUSTOM_PROFILES_STORAGE_KEY,
        JSON.stringify({ ...diskState, maxTokensPolicy: MAX_TOKENS_POLICY_UPSTREAM_DEFAULT }),
      );
      localStorage.removeItem(CUSTOM_CFG_STORAGE_KEY);
      void mirrorCustomProvidersToDurableStore(diskState, getStoredAiMode());
    },
    emitCustomProvidersChanged,
  );
}

export async function hydrateCustomApiProfilesFromDurableStore(): Promise<{ restored: boolean; mode?: AiMode }> {
  try {
    if (localStorage.getItem(CUSTOM_PROFILES_STORAGE_KEY) !== null || localStorage.getItem(CUSTOM_CFG_STORAGE_KEY) !== null) {
      await hydrateCustomApiSecretsFromNativeVault();
      return { restored: false };
    }
    const backup = await readDurableCustomProviders();
    if (!backup || backup.state.profiles.length === 0) {
      await hydrateCustomApiSecretsFromNativeVault();
      return { restored: false };
    }
    const normalized = normalizeCustomProfiles(backup.state, { migrateLegacyDefaultMaxTokens: true });
    const diskState = persistableProviderStateForDisk(normalized);
    syncProviderSecretsToNativeVault(normalized);
    localStorage.setItem(
      CUSTOM_PROFILES_STORAGE_KEY,
      JSON.stringify({ ...diskState, maxTokensPolicy: MAX_TOKENS_POLICY_UPSTREAM_DEFAULT }),
    );
    if ((backup.mode === "custom" || backup.mode === "platform" || backup.mode === "server") && localStorage.getItem(MODE_STORAGE_KEY) === null) {
      localStorage.setItem(MODE_STORAGE_KEY, backup.mode);
    }
    await hydrateCustomApiSecretsFromNativeVault();
    emitCustomProvidersChanged();
    return { restored: true, mode: getStoredAiMode() };
  } catch {
    return { restored: false };
  }
}

export async function recoverCorruptedCustomApiProfiles(): Promise<{ recovered: boolean; mode?: AiMode }> {
  try {
    const backup = await readDurableCustomProviders();
    if (!backup) return { recovered: false };
    const normalized = normalizeCustomProfiles(backup.state, { migrateLegacyDefaultMaxTokens: true });
    const diskState = persistableProviderStateForDisk(normalized);
    syncProviderSecretsToNativeVault(normalized);
    localStorage.setItem(
      CUSTOM_PROFILES_STORAGE_KEY,
      JSON.stringify({ ...diskState, maxTokensPolicy: MAX_TOKENS_POLICY_UPSTREAM_DEFAULT }),
    );
    if (backup.mode === "custom" || backup.mode === "server") localStorage.setItem(MODE_STORAGE_KEY, backup.mode);
    emitCustomProvidersChanged();
    return { recovered: true, mode: backup.mode };
  } catch {
    return { recovered: false };
  }
}

export function resetCorruptedCustomApiProfiles(): void {
  const empty: CustomApiProfiles = { version: 2, selection: null, profiles: [] };
  clearProviderSecretsFromNativeVault();
  clearAiExternalToolSecrets();
  localStorage.removeItem(CUSTOM_CFG_STORAGE_KEY);
  localStorage.removeItem("xuanyu.ai.external-tools.v1");
  localStorage.setItem(CUSTOM_PROFILES_STORAGE_KEY, JSON.stringify(empty));
  void mirrorCustomProvidersToDurableStore(empty, getStoredAiMode());
  emitCustomProvidersChanged();
}

export function resolveCustomApiSelection(state: CustomApiProfiles): CustomApiConfig {
  const { selection } = state;
  const profile = state.profiles.find((item) => item.id === selection?.providerId);
  if (!selection || !profile) {
    return { ...getDefaultCustomConfig(), endpoint: "", model: "" };
  }
  return { ...profile.config, model: selection.modelId };
}

export function customFinalRoute(route: ModelRoute | undefined, selection: CustomModelSelection | null): ModelRoute {
  if (selection?.legacyFinal) return { ...route };
  const { model: _model, ...parameters } = route ?? {};
  return parameters;
}

export function getStoredCustomConfig(): CustomApiConfig {
  return resolveCustomApiSelection(loadCustomApiProfiles().state);
}

export function saveStoredCustomConfig(cfg: CustomApiConfig, expectedSnapshot?: string): boolean {
  try {
    const read = loadCustomApiProfiles();
    if (!read.valid || (expectedSnapshot !== undefined && read.snapshot !== expectedSnapshot)) return false;
    const normalized = normalizeCustomConfig(cfg);
    if (localStorage.getItem(CUSTOM_PROFILES_STORAGE_KEY) === null) {
      localStorage.setItem(CUSTOM_CFG_STORAGE_KEY, JSON.stringify(normalized));
    } else {
      const { selection, profiles } = read.state;
      const active = profiles.find((profile) => profile.id === selection?.providerId);
      if (!active || !selection || !active.models.includes(selection.modelId)) return false;
      const model = normalized.model.trim();
      if (!model) return false;
      const next = {
        ...active,
        models: [...active.models, model],
        config: {
          ...normalized,
          model: active.config.model === selection.modelId ? model : active.config.model,
        },
      };
      saveCustomApiProfiles(
        {
          ...read.state,
          selection: { ...selection, modelId: model },
          profiles: profiles.map((profile) => (profile === active ? next : profile)),
        },
        read.snapshot,
      );
    }
    return true;
  } catch {
    return false;
  }
}

export function getChatSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (raw) {
      const list: unknown = JSON.parse(raw);
      if (Array.isArray(list)) return list as ChatSession[];
    }
  } catch {}
  return [];
}

/** Save the complete list. Storage failure must never silently discard history. */
export function saveChatSessions(list: ChatSession[]): boolean {
  try {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

/** Update one conversation while retaining every other stored session. */
export function upsertChatSession(session: ChatSession): boolean {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    const previous: unknown = raw ? JSON.parse(raw) : [];
    // Preserve an unreadable legacy value instead of replacing it with an empty list.
    if (!Array.isArray(previous)) return false;
    const next = [
      session,
      ...previous.filter((item) => !(item && typeof item === "object" && (item as { id?: unknown }).id === session.id)),
    ];
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}
