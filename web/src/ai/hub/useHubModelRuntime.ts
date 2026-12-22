import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getSessionGeneration } from "../../api";
import { cloudConversationSyncEnabled, hostedCloudAiEnabled } from "../../cloudCapabilities";
import {
  SESSIONS_STORAGE_KEY, customFinalRoute, getChatSessions, getStoredAiMode, loadCustomApiProfiles,
  resolveCustomApiSelection, resolveDefaultAiMode, saveCustomApiProfiles, setStoredAiMode, upsertChatSession,
  type AiMode, type ChatSession, type CustomApiProfile, type CustomModelSelection,
} from "../../aiModelService";
import { AiConversationSync, type ConversationSyncSnapshot } from "../aiConversationSync";
import { CUSTOM_PROVIDERS_CHANGED_EVENT } from "../customProviderPersistence";
import { readModelRouting } from "../modelRouting";
import { setOracleSidebarSessions } from "../../mobile/mobileHomeBridge";
import { resolveHubActiveModelLabel } from "../panel/serverCatalogHelpers";
import { useAiServerCatalog } from "../panel/useAiServerCatalog";
import { trialDeviceId } from "../trialIdentity";
import { readAutoResumePref } from "./hubSlashCommands";
import {
  createConversationTransport, createSyncStorageAdapter, forkSessionInStorage, persistTurnsToStorage,
  rewindSessionInStorage, saveSessionPersonaToStorage, updateSessionMetaInStorage, type PersistTurnsMeta,
} from "./hubSessionPersistence";
import type { Session } from "../../types";
import type { AgentConversationTurn, AgentTurnExecutionMode } from "../agent/types";

export interface UseHubModelRuntimeArgs {
  session?: Session | null;
  visible?: boolean;
}

export function useHubModelRuntime({ session, visible = true }: UseHubModelRuntimeArgs) {
  const origin = useRef(getSessionGeneration()).current;
  const hostedAi = hostedCloudAiEnabled();
  const [aiMode, setAiModeState] = useState<AiMode>(() =>
    hostedAi ? getStoredAiMode(resolveDefaultAiMode(Boolean(session))) : "custom",
  );
  const [providerRead, setProviderRead] = useState(loadCustomApiProfiles);
  const [providerDraft, setProviderDraft] = useState<ReturnType<typeof loadCustomApiProfiles> | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSubscriptionOpen, setIsSubscriptionOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isDoctorOpen, setIsDoctorOpen] = useState(false);
  const [isTaskCenterOpen, setIsTaskCenterOpen] = useState(false);
  const [isTechniqueModalOpen, setIsTechniqueModalOpen] = useState(false);
  const [isResumeOpen, setIsResumeOpen] = useState(false);
  const [sideDraft, setSideDraft] = useState<string | null>(null);
  const [taskCenterGoalDraft, setTaskCenterGoalDraft] = useState("");
  const accountOwner = session?.user?.id || "";
  const [anonSessions, setAnonSessions] = useState<ChatSession[]>(() => getChatSessions());
  const sync = useMemo(() => {
    if (!accountOwner) return null;
    const generation = getSessionGeneration();
    const transport = cloudConversationSyncEnabled()
      ? createConversationTransport(accountOwner, generation)
      : undefined;
    return new AiConversationSync(accountOwner, createSyncStorageAdapter(), transport);
  }, [accountOwner]);
  const syncRef = useRef<AiConversationSync | null>(sync);
  syncRef.current = sync;
  const [, setSyncTick] = useState(0);
  const lastOwnerRef = useRef(accountOwner);
  const syncSnapshot = sync ? sync.snapshot() : null;
  const localSessions = syncSnapshot ? syncSnapshot.sessions : anonSessions;
  const setLocalSessions = setAnonSessions;
  const chatIdStorageKey = `xuanyu.ai.hub.activeChatId.${accountOwner || "anonymous"}`;
  const [activeChatId, setActiveChatIdState] = useState<string | null>(() => {
    const resumePref = readAutoResumePref(accountOwner);
    if (resumePref.enabled && resumePref.lastId) {
      return localSessions.some((s) => s.id === resumePref.lastId && !s.archived)
        ? resumePref.lastId
        : null;
    }
    try {
      const stored = sessionStorage.getItem(chatIdStorageKey);
      if (stored && localSessions.some((s) => s.id === stored && !s.archived)) return stored;
    } catch {
      // ignore storage failure
    }
    return accountOwner && cloudConversationSyncEnabled()
      ? null
      : (localSessions.find((s) => !s.archived)?.id ?? null);
  });
  const setActiveChatId = useCallback(
    (id: string | null) => {
      setActiveChatIdState(id);
      try {
        if (id) sessionStorage.setItem(chatIdStorageKey, id);
        else sessionStorage.removeItem(chatIdStorageKey);
      } catch {
        // ignore storage failure
      }
    },
    [chatIdStorageKey],
  );

  useEffect(() => {
    setOracleSidebarSessions(localSessions, activeChatId);
  }, [localSessions, activeChatId]);

  useEffect(() => {
    if (lastOwnerRef.current !== accountOwner) {
      lastOwnerRef.current = accountOwner;
      setActiveChatId(null);
    }
    if (!sync) {
      setAnonSessions(getChatSessions());
      return;
    }
    const bump = () => setSyncTick((n) => n + 1);
    const unsubscribe = sync.subscribe(bump);
    bump();
    void sync.synchronize();
    const onOnline = () => {
      void sync.synchronize();
    };
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("online", onOnline);
      unsubscribe();
      sync.dispose();
    };
  }, [accountOwner, setActiveChatId, sync]);

  useEffect(() => {
    const refresh = () => setProviderRead(loadCustomApiProfiles());
    const onStorage = (event: StorageEvent) => {
      if ((event.key === SESSIONS_STORAGE_KEY || event.key === null) && !syncRef.current) {
        setAnonSessions(getChatSessions());
      }
    };
    window.addEventListener(CUSTOM_PROVIDERS_CHANGED_EVENT, refresh);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CUSTOM_PROVIDERS_CHANGED_EVENT, refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const catalog = useAiServerCatalog({
    session,
    origin,
    aiMode,
    enabled: visible && hostedAi,
  });

  const customConfig = useMemo(() => resolveCustomApiSelection(providerRead.state), [providerRead]);
  const customSelection = providerRead.state.selection;
  const customUnavailable = !customConfig.endpoint.trim();

  const setAiMode = useCallback((next: AiMode) => {
    const resolved: AiMode = hostedAi ? next : "custom";
    setAiModeState(resolved);
    setStoredAiMode(resolved);
  }, [hostedAi]);

  const selectServerModel = useCallback(
    (modelId: string) => {
      if (!hostedAi) return;
      setAiMode("server");
      catalog.setServerModelPreference(modelId);
      if (catalog.serverModelKey) {
        try {
          localStorage.setItem(catalog.serverModelKey, modelId);
        } catch {
          // Non-fatal storage error
        }
      }
    },
    [catalog, setAiMode],
  );

  const selectCustomModel = useCallback(
    (selection: CustomModelSelection) => {
      setAiMode("custom");
      const nextState = { ...providerRead.state, selection };
      saveCustomApiProfiles(nextState, providerRead.snapshot);
      setProviderRead(loadCustomApiProfiles());
    },
    [providerRead.snapshot, providerRead.state, setAiMode],
  );

  const saveProfileDraft = useCallback(
    (profiles: CustomApiProfile[], selection?: CustomModelSelection) => {
      const prevSel = providerRead.state.selection;
      const prevStillValid = Boolean(
        prevSel &&
          profiles.some(
            (p) =>
              p.id === prevSel.providerId &&
              (p.models?.length ? p.models : [p.config.model]).includes(prevSel.modelId),
          ),
      );
      const nextSelection = selection ?? (prevStillValid ? prevSel : null);
      saveCustomApiProfiles(
        {
          ...providerRead.state,
          profiles,
          selection: nextSelection,
        },
        providerRead.snapshot,
      );
      setProviderRead(loadCustomApiProfiles());
      setProviderDraft(null);
      if (selection) setAiMode("custom");
    },
    [providerRead.snapshot, providerRead.state, setAiMode],
  );

  const openCustomConfig = useCallback(() => {
    setProviderDraft(loadCustomApiProfiles());
  }, []);

  const executionMode: AgentTurnExecutionMode = useMemo(() => {
    if (aiMode === "custom") {
      return customUnavailable ? "offline" : "custom";
    }
    const trialReady = catalog.trialActive && (!catalog.trialRequiresTurnstile || Boolean(catalog.trialToken));
    const serverReady = Boolean(session && catalog.activeServerModel && !catalog.serverModelUnavailable);
    return serverReady || trialReady ? "server" : "offline";
  }, [aiMode, catalog.activeServerModel, catalog.serverModelUnavailable, catalog.trialActive, catalog.trialRequiresTurnstile, catalog.trialToken, customUnavailable, session]);

  const activeModelId = useMemo(() => {
    if (aiMode === "custom") {
      if (providerRead.state.profiles.length > 0 && !customSelection) return "";
      const routing = readModelRouting();
      const finalRoute = routing.valid ? customFinalRoute(routing.state.routes.final, customSelection) : undefined;
      return finalRoute?.model || customConfig.model || "";
    }
    return catalog.activeServerModel || "";
  }, [aiMode, catalog.activeServerModel, customConfig.model, customSelection, providerRead.state.profiles.length]);

  const activeModelLabel = useMemo(() => {
    const prof = providerRead.state.profiles.find((p) => p.id === customSelection?.providerId);
    return resolveHubActiveModelLabel({
      aiMode, executionMode,
      customProfilesCount: providerRead.state.profiles.length,
      customProviderName: prof?.name,
      hasCustomSelection: Boolean(customSelection),
      activeModelId,
      activeServerModel: catalog.activeServerModel,
      serverModelMeta: catalog.serverModelMeta,
      signedIn: Boolean(session),
      trialActive: catalog.trialActive,
      isUnlimitedMode: catalog.isUnlimitedMode,
      isBootstrappingServerCatalog: catalog.isBootstrappingServerCatalog,
    });
  }, [activeModelId, aiMode, catalog.activeServerModel, catalog.isBootstrappingServerCatalog, catalog.isUnlimitedMode, catalog.serverModelMeta, catalog.trialActive, customSelection, executionMode, providerRead.state.profiles, session]);

  const buildTurnExecutionParams = useCallback(() => {
    const trial =
      !session && catalog.trialActive
        ? {
            device: trialDeviceId(),
            ...(catalog.trialTokenRef.current ? { token: catalog.trialTokenRef.current } : {}),
          }
        : undefined;
    return {
      mode: executionMode,
      serverModel: catalog.activeServerModel || undefined,
      allowTrialModel: !session && catalog.isUnlimitedMode,
      trial,
      customConfig: aiMode === "custom" ? customConfig : undefined,
      temperature: aiMode === "custom" ? customConfig.temperature : undefined,
    };
  }, [aiMode, catalog.activeServerModel, catalog.isUnlimitedMode, catalog.trialActive, catalog.trialTokenRef, customConfig, executionMode, session]);

  const persistTurnsToHistory = useCallback(
    (turns: AgentConversationTurn[], meta?: string | PersistTurnsMeta) => {
      const nextSessions = persistTurnsToStorage({
        turns,
        activeChatId,
        setActiveChatId,
        sync: syncRef.current,
        meta,
      });
      if (nextSessions) setLocalSessions(nextSessions);
    },
    [activeChatId, setActiveChatId],
  );

  const saveSessionPersona = useCallback(
    (personaText: string): { ok: boolean; warning?: string; error?: string } => {
      const result = saveSessionPersonaToStorage({
        personaText,
        activeChatId,
        setActiveChatId,
        sync: syncRef.current,
      });
      if (result.sessions) setLocalSessions(result.sessions);
      return {
        ok: result.ok,
        ...(result.warning ? { warning: result.warning } : {}),
        ...(result.error ? { error: result.error } : {}),
      };
    },
    [activeChatId, setActiveChatId],
  );

  const activeChatSession = useMemo(
    () => (activeChatId ? localSessions.find((s) => s.id === activeChatId) ?? null : null),
    [activeChatId, localSessions],
  );

  const updateSessionMeta = useCallback(
    (
      patch: Partial<Pick<ChatSession, "mountReferenceIds" | "sessionSystemPrompt" | "compact">>,
      baseUpdatedAt?: number,
    ) => {
      const nextSessions = updateSessionMetaInStorage({
        patch,
        activeChatId,
        setActiveChatId,
        sync: syncRef.current,
        baseUpdatedAt,
      });
      if (nextSessions) setLocalSessions(nextSessions);
    },
    [activeChatId, setActiveChatId],
  );

  const forkActiveSession = useCallback(
    (upToTurnId?: string) => {
      if (!activeChatSession) return { ok: false as const, error: "当前没有可分叉的对话" };
      const res = forkSessionInStorage({
        sourceSession: activeChatSession,
        upToTurnId,
        setActiveChatId,
        sync: syncRef.current,
      });
      if (res.ok && res.sessions) setLocalSessions(res.sessions);
      return res;
    },
    [activeChatSession, setActiveChatId],
  );

  const rewindActiveSession = useCallback(
    (removeFromIndex: number, baseMessageIds: string[], baseUpdatedAt: number) => {
      if (!activeChatSession) return { ok: false as const, error: "当前没有可回退的对话" };
      const res = rewindSessionInStorage({
        sourceSession: activeChatSession,
        removeFromIndex,
        baseMessageIds,
        baseUpdatedAt,
        sync: syncRef.current,
      });
      if (res.ok && res.sessions) setLocalSessions(res.sessions);
      return res;
    },
    [activeChatSession],
  );

  const setConversationFlags = useCallback((id: string, flags: { favorite?: boolean; archived?: boolean }) => {
    if (syncRef.current) {
      const prev = syncRef.current.snapshot().sessions.find((item) => item.id === id);
      if (!prev) return false;
      const ok = syncRef.current.save({ ...prev, ...flags, updatedAt: Date.now() });
      if (ok) void syncRef.current.synchronize();
      return ok;
    }
    const prev = getChatSessions().find((item) => item.id === id);
    if (!prev) return false;
    const ok = upsertChatSession({ ...prev, ...flags, updatedAt: Date.now() });
    if (ok) setLocalSessions(getChatSessions());
    return ok;
  }, []);

  const saveConversationSession = useCallback((nextSession: ChatSession): boolean => {
    if (syncRef.current) {
      const ok = syncRef.current.save(nextSession);
      if (ok) void syncRef.current.synchronize();
      return ok;
    }
    const ok = upsertChatSession(nextSession);
    if (ok) setLocalSessions(getChatSessions());
    return ok;
  }, []);

  const getLatestSessions = useCallback(
    () => (syncRef.current ? syncRef.current.snapshot().sessions : getChatSessions()),
    [],
  );

  const anonymousCount = useMemo(
    () => (accountOwner && syncRef.current ? syncRef.current.countImportable(getChatSessions()) : 0),
    [accountOwner, syncSnapshot],
  );

  const retrySync = useCallback(() => {
    void syncRef.current?.synchronize();
  }, []);

  const importAnonymous = useCallback(() => {
    if (!syncRef.current) return;
    syncRef.current.importAnonymous(getChatSessions());
    void syncRef.current.synchronize();
  }, []);

  return {
    aiMode,
    setAiMode,
    selectServerModel,
    selectCustomModel,
    providerRead,
    customConfig,
    customSelection,
    customUnavailable,
    providerDraft,
    setProviderDraft,
    saveProfileDraft,
    openCustomConfig,
    catalog,
    executionMode,
    activeModelId,
    activeModelLabel,
    buildTurnExecutionParams,
    isSettingsOpen,
    setIsSettingsOpen,
    isSubscriptionOpen,
    setIsSubscriptionOpen,
    isHistoryOpen,
    setIsHistoryOpen,
    isDoctorOpen,
    setIsDoctorOpen,
    isTaskCenterOpen,
    setIsTaskCenterOpen,
    isTechniqueModalOpen,
    setIsTechniqueModalOpen,
    isResumeOpen,
    setIsResumeOpen,
    sideDraft,
    setSideDraft,
    taskCenterGoalDraft,
    setTaskCenterGoalDraft,
    localSessions,
    syncSnapshot,
    anonymousCount,
    retrySync,
    importAnonymous,
    getLatestSessions,
    activeChatId,
    activeChatSession,
    setActiveChatId,
    persistTurnsToHistory,
    saveSessionPersona,
    updateSessionMeta,
    forkActiveSession,
    rewindActiveSession,
    saveConversationSession,
    setConversationFlags,
  };
}
