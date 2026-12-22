import { useCallback, useEffect, useState } from "react";
import { getActiveProfile } from "../profile/profileManager";
import {
  getStoredAiMode,
  loadCustomApiProfiles,
  resolveCustomApiSelection,
  saveCustomApiProfiles,
  setStoredAiMode,
  type AiMode,
} from "../aiModelService";
import { hostedCloudAiEnabled } from "../cloudCapabilities";
import { CUSTOM_PROVIDERS_CHANGED_EVENT } from "../ai/customProviderPersistence";
import { useHubWorkspacePrefs } from "../ai/hub/useHubWorkspacePrefs";
import type { AiTemplateVariable } from "../ai/aiSendContext";
import type { Session } from "../types";

export const STANDALONE_PREVIEW_VARIABLES: Record<AiTemplateVariable, string> = {
  system_prompt: "当前系统指令",
  source_context: "当前命盘上下文",
  retrieved_context: "已启用的私藏参考资料",
  conversation_history: "最近对话摘要",
  user_prompt: "请结合当前盘面解读",
};

/**
 * Self-contained AI workspace settings controller used when the Unified Settings modal
 * is opened outside `#home` (e.g. from `#techniques`, `#lidian`, `#profile`, `#community`).
 * Persists directly to the same `xuanyu.ai.*` stores and broadcasts live events so
 * `#home` stays 100% in sync without redirecting the user away from their current page.
 */
export function useStandaloneAiSettings(session: Session | null) {
  const hostedAi = hostedCloudAiEnabled();
  const [aiMode, setAiModeState] = useState<AiMode>(() =>
    hostedAi ? getStoredAiMode(session ? "server" : "custom") : "custom",
  );
  const [providerRead, setProviderRead] = useState(loadCustomApiProfiles);
  const [providerDraft, setProviderDraft] = useState<ReturnType<typeof loadCustomApiProfiles> | null>(null);
  const activeProfile = getActiveProfile();

  const prefs = useHubWorkspacePrefs({
    selfProfile: activeProfile,
    partnerProfile: null,
    selectedTechniqueKeys: [],
  });

  useEffect(() => {
    const syncProviders = () => setProviderRead(loadCustomApiProfiles());
    window.addEventListener(CUSTOM_PROVIDERS_CHANGED_EVENT, syncProviders);
    window.addEventListener("storage", syncProviders);
    return () => {
      window.removeEventListener(CUSTOM_PROVIDERS_CHANGED_EVENT, syncProviders);
      window.removeEventListener("storage", syncProviders);
    };
  }, []);

  const setAiMode = useCallback((next: AiMode) => {
    setAiModeState(next);
    setStoredAiMode(next);
  }, []);

  const openCustomConfig = useCallback(() => {
    setProviderDraft(loadCustomApiProfiles());
  }, []);

  const closeCustomConfig = useCallback(() => {
    setProviderDraft(null);
  }, []);

  const saveCustomDraft = useCallback(
    (
      profiles: ReturnType<typeof loadCustomApiProfiles>["state"]["profiles"],
      nextSelection?: ReturnType<typeof loadCustomApiProfiles>["state"]["selection"] | undefined,
    ) => {
      if (!providerDraft) return;
      const nextState = {
        ...providerDraft.state,
        profiles,
        selection: nextSelection ?? providerDraft.state.selection,
      };
      saveCustomApiProfiles(nextState, providerDraft.snapshot);
      setStoredAiMode("custom");
      setAiModeState("custom");
      setProviderRead(loadCustomApiProfiles());
      setProviderDraft(null);
    },
    [providerDraft],
  );

  const selection = providerRead.state.selection ?? null;
  const resolvedConfig = resolveCustomApiSelection(providerRead.state);
  const activeProvider = providerRead.state.profiles.find((p) => p.id === selection?.providerId);
  const activeModelLabel =
    aiMode === "custom"
      ? selection?.modelId || resolvedConfig.model || activeProvider?.config.model || "未选自定义模型"
      : "玄语云端默认模型";

  return {
    hostedAi,
    aiMode,
    setAiMode,
    providerRead,
    providerDraft,
    selection,
    resolvedConfig,
    activeProvider,
    activeModelLabel,
    openCustomConfig,
    closeCustomConfig,
    saveCustomDraft,
    prefs,
    activeProfile,
  };
}
