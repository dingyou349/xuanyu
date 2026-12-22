import { useSyncExternalStore } from "react";
import type { ChatSession } from "../aiModelService";

export type MobileHomePane = "stage" | "oracle";
export type MobileArtifactSnap = "half" | "full";
export type MobileArtifactMode = "plain" | "chart" | "overview" | "dial" | "dome";

export const RESTORE_ORACLE_CHAT_EVENT = "xuanyu:restore-oracle-chat";
export const MUTATE_ORACLE_CHAT_EVENT = "xuanyu:mutate-oracle-chat";
export const SESSIONS_UPDATED_EVENT = "xuanyu:sessions-updated";
export const OPEN_VOICE_ORB_EVENT = "xuanyu:open-voice-orb";
export const OPEN_MOBILE_PROFILE_PICKER_EVENT = "xuanyu:open-mobile-profile-picker";
export const OPEN_MOBILE_MODEL_SHEET_EVENT = "xuanyu:open-mobile-model-sheet";

export function requestOpenMobileModelSheet(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_MOBILE_MODEL_SHEET_EVENT));
  }
}

export type OracleChatMutation =
  | { action: "pin"; sessionId: string; favorite: boolean }
  | { action: "rename"; sessionId: string; title: string }
  | { action: "delete"; sessionId: string };

export function requestMutateOracleChat(mutation: OracleChatMutation): boolean {
  if (typeof window === "undefined") return false;
  const ev = new CustomEvent<OracleChatMutation>(MUTATE_ORACLE_CHAT_EVENT, {
    detail: mutation,
    cancelable: true,
  });
  window.dispatchEvent(ev);
  return ev.defaultPrevented;
}

export interface MobileHomeState {
  pane: MobileHomePane;
  hasLiveChart: boolean;
  artifactSheetOpen: boolean;
  artifactSnap: MobileArtifactSnap;
  artifactRequestedMode: MobileArtifactMode | null;
  artifactRequestToken: number;
  artifactChartLabel: string;
  drawerOpen: boolean;
  activeChatId: string | null;
  publishedSessions: ChatSession[] | null;
  activeModelLabel: string;
  activeThinkingLabel: string;
}

let state: MobileHomeState = {
  pane: "oracle",
  hasLiveChart: false,
  artifactSheetOpen: false,
  artifactSnap: "half",
  artifactRequestedMode: null,
  artifactRequestToken: 0,
  artifactChartLabel: "",
  drawerOpen: false,
  activeChatId: null,
  publishedSessions: null,
  activeModelLabel: "",
  activeThinkingLabel: "",
};

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): MobileHomeState {
  return state;
}

export function setMobileHomePane(pane: MobileHomePane): void {
  if (state.pane === pane) return;
  state = { ...state, pane };
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-mobile-home-pane", pane);
  }
  emit();
}

export function setMobileHomeHasLiveChart(hasLiveChart: boolean): void {
  if (state.hasLiveChart === hasLiveChart) return;
  state = { ...state, hasLiveChart };
  emit();
}

export function setMobileArtifactChartLabel(label: string): void {
  if (state.artifactChartLabel === label) return;
  state = { ...state, artifactChartLabel: label };
  emit();
}

export function setMobileChatHeaderMeta(meta: {
  activeModelLabel: string;
  activeThinkingLabel: string;
}): void {
  if (
    state.activeModelLabel === meta.activeModelLabel &&
    state.activeThinkingLabel === meta.activeThinkingLabel
  ) {
    return;
  }
  state = {
    ...state,
    activeModelLabel: meta.activeModelLabel,
    activeThinkingLabel: meta.activeThinkingLabel,
  };
  emit();
}

export function openMobileArtifactSheet(options?: {
  mode?: MobileArtifactMode;
  snap?: MobileArtifactSnap;
}): void {
  const nextSnap = options?.snap ?? (options?.mode && options.mode !== "plain" ? "full" : "half");
  state = {
    ...state,
    artifactSheetOpen: true,
    artifactSnap: nextSnap,
    artifactRequestedMode: options?.mode ?? state.artifactRequestedMode,
    artifactRequestToken: state.artifactRequestToken + 1,
    drawerOpen: false,
  };
  emit();
}

export function closeMobileArtifactSheet(): void {
  if (!state.artifactSheetOpen) return;
  state = { ...state, artifactSheetOpen: false };
  emit();
}

export function setMobileArtifactSnap(snap: MobileArtifactSnap): void {
  if (state.artifactSnap === snap) return;
  state = { ...state, artifactSnap: snap };
  emit();
}

export function setMobileDrawerOpen(open: boolean): void {
  if (state.drawerOpen === open) return;
  state = {
    ...state,
    drawerOpen: open,
    ...(open ? { artifactSheetOpen: false } : {}),
  };
  emit();
}

export function toggleMobileDrawer(): void {
  setMobileDrawerOpen(!state.drawerOpen);
}

export function notifySessionsUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(SESSIONS_UPDATED_EVENT));
  }
}

export function setOracleSidebarSessions(
  sessions: ChatSession[],
  activeChatId: string | null,
): void {
  if (state.publishedSessions === sessions && state.activeChatId === activeChatId) return;
  state = {
    ...state,
    publishedSessions: sessions,
    activeChatId,
  };
  emit();
}

let pendingRestoreChatId: string | null = null;

export function requestRestoreOracleChat(sessionId: string): void {
  pendingRestoreChatId = sessionId;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(RESTORE_ORACLE_CHAT_EVENT, { detail: { sessionId } }));
  }
}

export function consumePendingRestoreOracleChat(): string | null {
  const id = pendingRestoreChatId;
  pendingRestoreChatId = null;
  return id;
}

export function getMobileHomeState(): MobileHomeState {
  return state;
}

export function useMobileHomeState(): MobileHomeState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
