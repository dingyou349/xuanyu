import { lazy, Suspense, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { logout } from "../api";
import type { TechniqueSettingsDomain } from "../design/techniqueCapabilities";
import type { AppearanceMode } from "../shell/PrecisionTopRail";
import type { Session } from "../types";
import {
  getLastSettingsTab,
  getLiveSettingsHubBridge,
  markGlobalSettingsHostMounted,
  OPEN_UNIFIED_SETTINGS_EVENT,
  setGlobalSettingsOpen,
  subscribeLiveSettingsHubBridge,
  type OpenUnifiedSettingsDetail,
  type SettingsTabId,
} from "./settingsEvents";

const ChatGptSettingsModal = lazy(() =>
  import("./ChatGptSettingsModal").then((m) => ({ default: m.ChatGptSettingsModal })),
);

export interface AppUnifiedSettingsHostProps {
  session?: Session | null;
  appVersion?: string;
  onSelectAppearance?: (mode: AppearanceMode) => void;
  onLogin?: () => void;
  onNavigate?: (page: string) => void;
  onNotice?: (text: string) => void;
}

/**
 * Single app-wide host for Unified Settings across all spaces (`#home`, 排盘, 历典, 典籍, 玄学史, 星社, 档案).
 * Automatically hydrates live Agent Hub runtime/preferences when `#home` is active, and remembers
 * the last visited settings tab seamlessly across spaces.
 */
export function AppUnifiedSettingsHost({
  session = null,
  appVersion,
  onSelectAppearance,
  onLogin,
  onNavigate,
  onNotice,
}: AppUnifiedSettingsHostProps) {
  const [visited, setVisited] = useState(false);
  const [state, setState] = useState<{
    open: boolean;
    tab: SettingsTabId;
    activeDomains?: readonly TechniqueSettingsDomain[];
    activeTechniqueLabel?: string;
  }>({ open: false, tab: "general" });

  const liveBridge = useSyncExternalStore(
    subscribeLiveSettingsHubBridge,
    getLiveSettingsHubBridge,
    () => null,
  );

  useEffect(() => markGlobalSettingsHostMounted(), []);

  useEffect(() => {
    const onOpen = (event: Event) => {
      if (event.defaultPrevented) return;
      event.preventDefault();
      const detail = (event as CustomEvent<OpenUnifiedSettingsDetail>).detail ?? {};
      const nextTab = detail.tab ?? getLastSettingsTab();
      setGlobalSettingsOpen(true);
      setVisited(true);
      setState({
        open: true,
        tab: nextTab,
        activeDomains: detail.activeDomains,
        activeTechniqueLabel: detail.activeTechniqueLabel,
      });
      getLiveSettingsHubBridge()?.onOpenExternal?.();
    };
    window.addEventListener(OPEN_UNIFIED_SETTINGS_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_UNIFIED_SETTINGS_EVENT, onOpen);
  }, []);

  const closeHost = useCallback(() => {
    setGlobalSettingsOpen(false);
    setState((prev) => ({ ...prev, open: false }));
    getLiveSettingsHubBridge()?.onCloseExternal?.();
  }, []);

  const wiredHubContext = useMemo(() => {
    if (!liveBridge) return undefined;
    const base = liveBridge.hubContext;
    return {
      ...base,
      onOpenDoctor: () => {
        closeHost();
        base.onOpenDoctor();
      },
      onOpenTaskCenter: () => {
        closeHost();
        base.onOpenTaskCenter();
      },
    };
  }, [closeHost, liveBridge]);

  const handleOpenSubscription = useMemo(() => {
    if (!liveBridge) return undefined;
    return () => {
      closeHost();
      liveBridge.onOpenSubscription();
    };
  }, [closeHost, liveBridge]);

  if (!visited) return null;

  return (
    <Suspense fallback={null}>
      <ChatGptSettingsModal
        open={state.open}
        initialTab={state.tab}
        appVersion={appVersion}
        session={session}
        hubContext={wiredHubContext}
        activeDomains={state.activeDomains}
        activeTechniqueLabel={state.activeTechniqueLabel}
        onSelectAppearance={onSelectAppearance}
        onLogin={onLogin}
        onOpenSubscription={handleOpenSubscription}
        onSignOut={() => {
          void logout().then(() => onNotice?.("已退出登录"));
        }}
        onNavigate={onNavigate}
        onClose={closeHost}
      />
    </Suspense>
  );
}
