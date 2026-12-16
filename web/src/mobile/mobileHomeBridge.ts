import { useSyncExternalStore } from "react";

export type MobileHomePane = "stage" | "oracle";
export type MobileArtifactSnap = "half" | "full";
export type MobileArtifactMode = "plain" | "chart" | "overview" | "dial" | "dome";

export const RESTORE_ORACLE_CHAT_EVENT = "xuanyu:restore-oracle-chat";
export const SESSIONS_UPDATED_EVENT = "xuanyu:sessions-updated";
export const OPEN_VOICE_ORB_EVENT = "xuanyu:open-voice-orb";
export const OPEN_MOBILE_PROFILE_PICKER_EVENT = "xuanyu:open-mobile-profile-picker";

export interface MobileHomeState {
  pane: MobileHomePane;
  hasLiveChart: boolean;
  artifactSheetOpen: boolean;
  artifactSnap: MobileArtifactSnap;
  artifactRequestedMode: MobileArtifactMode | null;
  artifactRequestToken: number;
  artifactChartLabel: string;
  drawerOpen: boolean;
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

export function useMobileHomeState(): MobileHomeState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
