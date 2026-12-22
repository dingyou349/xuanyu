import type { TechniqueSettingsDomain } from "../design/techniqueCapabilities";
import type { UnifiedSettingsHubContext } from "./ChatGptSettingsModal";

export type SettingsTabId =
  | "general"
  | "appearance"
  | "model"
  | "mcp"
  | "personalization"
  | "speech"
  | "chart"
  | "data"
  | "account";

const VALID_SETTINGS_TABS = new Set<SettingsTabId>([
  "general",
  "appearance",
  "model",
  "mcp",
  "personalization",
  "speech",
  "chart",
  "data",
  "account",
]);

export interface OpenUnifiedSettingsDetail {
  tab?: SettingsTabId;
  activeDomains?: readonly TechniqueSettingsDomain[];
  activeTechniqueLabel?: string;
}

export interface LiveSettingsHubBridge {
  hubContext: UnifiedSettingsHubContext;
  onOpenSubscription: () => void;
  onOpenExternal?: () => void;
  onCloseExternal?: () => void;
}

export const OPEN_UNIFIED_SETTINGS_EVENT = "xuanyu:open-unified-settings";
export const APPEARANCE_CHANGED_EVENT = "xuanyu:appearance-select";
export const OPEN_ABOUT_MODAL_EVENT = "xuanyu:open-about-modal";
export const AI_WORKSPACE_STORE_EVENT = "xuanyu:ai-workspace-store-changed";
export const AI_SKILL_PACKS_EVENT = "xuanyu:ai-skill-packs-changed";
export const AI_AUTO_RESUME_EVENT = "xuanyu:ai-auto-resume-changed";
export const DIANJI_STATE_CHANGED_EVENT = "xuanyu:dianji-state-changed";

export function emitSettingsBusEvent(name: string, detail?: unknown): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

export function requestOpenAboutModal(tab: "about" | "legal" = "about"): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<"about" | "legal">(OPEN_ABOUT_MODAL_EVENT, { detail: tab, cancelable: true }));
}

type HubSettingsHandler = (detail: OpenUnifiedSettingsDetail) => void;
const HUB_SETTINGS_HANDLER_KEY = Symbol.for("xuanyu.hubSettingsHandler");
const LIVE_HUB_BRIDGE_KEY = Symbol.for("xuanyu.liveSettingsHubBridge");
const LIVE_HUB_OWNER_KEY = Symbol.for("xuanyu.liveSettingsHubOwner");
const LIVE_HUB_LISTENERS_KEY = Symbol.for("xuanyu.liveSettingsHubListeners");
const GLOBAL_HOST_COUNT_KEY = Symbol.for("xuanyu.globalSettingsHostCount");
const GLOBAL_HOST_OPEN_KEY = Symbol.for("xuanyu.globalSettingsHostOpen");
const LAST_TAB_STORAGE_KEY = "xuanyu.settings.lastTab";

type GlobalHubSettingsHost = typeof globalThis & {
  [HUB_SETTINGS_HANDLER_KEY]?: HubSettingsHandler | null;
  [LIVE_HUB_BRIDGE_KEY]?: LiveSettingsHubBridge | null;
  [LIVE_HUB_OWNER_KEY]?: symbol | null;
  [LIVE_HUB_LISTENERS_KEY]?: Set<() => void>;
  [GLOBAL_HOST_COUNT_KEY]?: number;
  [GLOBAL_HOST_OPEN_KEY]?: boolean;
};

function notifyLiveHubListeners(): void {
  const host = globalThis as GlobalHubSettingsHost;
  host[LIVE_HUB_LISTENERS_KEY]?.forEach((listener) => listener());
}

export function setLiveSettingsHubBridge(owner: symbol, bridge: LiveSettingsHubBridge): void {
  const host = globalThis as GlobalHubSettingsHost;
  host[LIVE_HUB_OWNER_KEY] = owner;
  host[LIVE_HUB_BRIDGE_KEY] = bridge;
  notifyLiveHubListeners();
}

export function clearLiveSettingsHubBridge(owner: symbol): void {
  const host = globalThis as GlobalHubSettingsHost;
  if (host[LIVE_HUB_OWNER_KEY] !== owner) return;
  host[LIVE_HUB_OWNER_KEY] = null;
  host[LIVE_HUB_BRIDGE_KEY] = null;
  notifyLiveHubListeners();
}

export function getLiveSettingsHubBridge(): LiveSettingsHubBridge | null {
  return (globalThis as GlobalHubSettingsHost)[LIVE_HUB_BRIDGE_KEY] ?? null;
}

export function subscribeLiveSettingsHubBridge(listener: () => void): () => void {
  const host = globalThis as GlobalHubSettingsHost;
  if (!host[LIVE_HUB_LISTENERS_KEY]) host[LIVE_HUB_LISTENERS_KEY] = new Set();
  host[LIVE_HUB_LISTENERS_KEY].add(listener);
  return () => {
    host[LIVE_HUB_LISTENERS_KEY]?.delete(listener);
  };
}

export function markGlobalSettingsHostMounted(): () => void {
  const host = globalThis as GlobalHubSettingsHost;
  host[GLOBAL_HOST_COUNT_KEY] = (host[GLOBAL_HOST_COUNT_KEY] ?? 0) + 1;
  return () => {
    host[GLOBAL_HOST_COUNT_KEY] = Math.max(0, (host[GLOBAL_HOST_COUNT_KEY] ?? 1) - 1);
    if (host[GLOBAL_HOST_COUNT_KEY] === 0) host[GLOBAL_HOST_OPEN_KEY] = false;
  };
}

export function isGlobalSettingsHostMounted(): boolean {
  return ((globalThis as GlobalHubSettingsHost)[GLOBAL_HOST_COUNT_KEY] ?? 0) > 0;
}

export function setGlobalSettingsOpen(open: boolean): void {
  (globalThis as GlobalHubSettingsHost)[GLOBAL_HOST_OPEN_KEY] = open;
}

export function isGlobalSettingsOpen(): boolean {
  return Boolean((globalThis as GlobalHubSettingsHost)[GLOBAL_HOST_OPEN_KEY]);
}

export function rememberSettingsTab(tab: SettingsTabId): void {
  if (!VALID_SETTINGS_TABS.has(tab)) return;
  try {
    sessionStorage.setItem(LAST_TAB_STORAGE_KEY, tab);
  } catch {
    // ignore storage restriction
  }
}

export function getLastSettingsTab(): SettingsTabId {
  try {
    const raw = sessionStorage.getItem(LAST_TAB_STORAGE_KEY) as SettingsTabId | null;
    if (raw && VALID_SETTINGS_TABS.has(raw)) return raw;
  } catch {
    // ignore storage restriction
  }
  return "general";
}

/**
 * Legacy fallback handler used only when `#home` (`AgentHubDialogs`) is rendered
 * without the app-level `AppUnifiedSettingsHost`.
 */
export function registerHubSettingsHandler(handler: HubSettingsHandler): () => void {
  const host = globalThis as GlobalHubSettingsHost;
  host[HUB_SETTINGS_HANDLER_KEY] = handler;
  return () => {
    if (host[HUB_SETTINGS_HANDLER_KEY] === handler) {
      host[HUB_SETTINGS_HANDLER_KEY] = null;
    }
  };
}

export function openUnifiedSettings(detail?: OpenUnifiedSettingsDetail): void {
  const payload = detail ?? {};
  const host = globalThis as GlobalHubSettingsHost;
  const hubHandler = host[HUB_SETTINGS_HANDLER_KEY];
  if (hubHandler && !isGlobalSettingsHostMounted()) {
    hubHandler(payload);
    return;
  }
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<OpenUnifiedSettingsDetail>(OPEN_UNIFIED_SETTINGS_EVENT, {
      detail: payload,
      cancelable: true,
    }),
  );
}
