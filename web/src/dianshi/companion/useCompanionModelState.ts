import { useCallback, useEffect, useMemo, useState } from "react";
import { applicationApiBase } from "../../api";
import {
  getStoredAiMode,
  loadCustomApiProfiles,
  resolveCustomApiSelection,
  resolveDefaultAiMode,
  saveCustomApiProfiles,
  setStoredAiMode,
  type AiMode,
  type CustomModelSelection,
  type ThinkingLevel,
} from "../../aiModelService";
import {
  clampThinkingLevelToSupport,
  getModelUpstreamMetadata,
  getRememberedModelThinkingLevel,
  rememberModelThinkingLevel,
  resolveModelReasoningSupport,
  useUpstreamModelMetaVersion,
} from "../../ai/providerTelemetry";
import { useAiServerCatalog } from "../../ai/serverCatalog";
import { hostedCloudAiEnabled } from "../../cloudCapabilities";
import type { Session } from "../../types";

/**
 * 灵枢伴读模型与推理深度状态：
 * 与主问策共享云端模型目录、自定义模型配置及思考深度记忆。
 */
export function useCompanionModelState(open: boolean, session?: Session | null) {
  useUpstreamModelMetaVersion();
  const hostedAi = hostedCloudAiEnabled();

  const [aiMode, setAiModeState] = useState<AiMode>(() =>
    hostedAi ? getStoredAiMode(resolveDefaultAiMode(Boolean(session?.accessToken))) : "custom",
  );
  const [customState, setCustomState] = useState(() => loadCustomApiProfiles().state);
  const [thinkingLevel, setThinkingLevelState] = useState<ThinkingLevel>("low");

  const catalog = useAiServerCatalog({
    session,
    origin: 0,
    aiMode,
    enabled: open && hostedAi,
  });

  useEffect(() => {
    if (!open) return;
    setCustomState(loadCustomApiProfiles().state);
    if (hostedAi) {
      setAiModeState(getStoredAiMode(resolveDefaultAiMode(Boolean(session?.accessToken))));
    }
  }, [open, hostedAi, session?.accessToken]);

  const activeCustomConfig = useMemo(
    () => (aiMode === "custom" ? resolveCustomApiSelection(customState) : undefined),
    [aiMode, customState],
  );
  const activeCustomProfile = useMemo(
    () => customState.profiles.find((p) => p.id === customState.selection?.providerId),
    [customState],
  );

  const activeModelId = useMemo(() => {
    if (aiMode === "server") return catalog.activeServerModel || catalog.serverModels[0] || "";
    return activeCustomConfig?.model || "";
  }, [aiMode, catalog.activeServerModel, catalog.serverModels, activeCustomConfig?.model]);

  const activeModelLabel = useMemo(() => {
    if (aiMode === "server") {
      if (!activeModelId) return catalog.isSyncingServerCatalog ? "正在连接云端模型…" : "玄语云端模型";
      return catalog.serverModelMeta[activeModelId]?.displayName || activeModelId;
    }
    if (aiMode === "custom") return activeCustomConfig?.model || "未配置自定义模型";
    return "本机离线模式";
  }, [aiMode, activeModelId, catalog.isSyncingServerCatalog, catalog.serverModelMeta, activeCustomConfig?.model]);

  const reasoningSupport = useMemo(() => {
    if (!activeModelId) return null;
    if (aiMode === "custom" && activeCustomProfile) {
      const meta = getModelUpstreamMetadata(activeCustomProfile.id, activeModelId);
      return resolveModelReasoningSupport(
        activeModelId,
        activeCustomProfile.config.providerPreset || "custom",
        meta,
        activeCustomProfile.config.endpoint,
      );
    }
    return resolveModelReasoningSupport(activeModelId, "server");
  }, [aiMode, activeModelId, activeCustomProfile]);

  const effectiveThinking = useMemo(() => {
    if (!reasoningSupport?.supported) return "default" as ThinkingLevel;
    return clampThinkingLevelToSupport(thinkingLevel, reasoningSupport);
  }, [reasoningSupport, thinkingLevel]);

  const selectServerModel = useCallback(
    (modelId: string) => {
      setAiModeState("server");
      setStoredAiMode("server");
      catalog.setServerModelPreference(modelId);
      try {
        const key = session?.user?.id
          ? `xuanyu.ai.server-model.v1:${applicationApiBase}:${session.user.id}`
          : `xuanyu.ai.server-model.v1:${applicationApiBase}:guest`;
        localStorage.setItem(key, modelId);
      } catch {
        /* noop */
      }
      const saved = getRememberedModelThinkingLevel(undefined, modelId);
      if (saved) setThinkingLevelState(saved);
    },
    [catalog, session?.user?.id],
  );

  const selectCustomModel = useCallback((selection: CustomModelSelection) => {
    setAiModeState("custom");
    setStoredAiMode("custom");
    const loaded = loadCustomApiProfiles();
    const nextState = { ...loaded.state, selection };
    try {
      saveCustomApiProfiles(nextState, loaded.snapshot);
    } catch {
      /* ignore concurrent storage write */
    }
    setCustomState(nextState);
    const saved = getRememberedModelThinkingLevel(selection.providerId, selection.modelId);
    if (saved) setThinkingLevelState(saved);
    return resolveCustomApiSelection(nextState);
  }, []);

  const updateThinkingLevel = useCallback(
    (level: ThinkingLevel) => {
      setThinkingLevelState(level);
      if (activeModelId) {
        rememberModelThinkingLevel(aiMode === "custom" ? activeCustomProfile?.id : undefined, activeModelId, level);
      }
    },
    [activeModelId, aiMode, activeCustomProfile?.id],
  );

  return {
    aiMode,
    catalog,
    customProfiles: customState.profiles,
    customSelection: customState.selection,
    activeCustomConfig,
    activeModelId,
    activeModelLabel,
    reasoningSupport,
    thinkingLevel: effectiveThinking,
    selectServerModel,
    selectCustomModel,
    updateThinkingLevel,
  };
}
