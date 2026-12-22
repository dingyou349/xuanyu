import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type ChatSession } from "../../aiModelService";
import type { UserProfile } from "../../profile/profileManager";
import type { Chart } from "../../types";
import type { AgentContextSnapshot, AgentConversationTurn } from "../agent/types";
import { loadBundles, type AiWorkspaceBundle } from "../aiWorkspaceStore";
import { skillDirective, type SkillPack } from "../skillPacks";
import { sourceSignature } from "../sourceIdentity";
import { SUBJECT_FACTS_EVENT } from "../subjectFacts";
import { estimateHistoryTokens } from "../aiHistoryWindow";
import { countCompactableMessages, messagesAfterCompact } from "../utilityTasks";
import { profileFromChart, turnsFromChatSession } from "./hubChartAndGuide";
import { computeHubSendContextPreview, resolveHubEffectivePersonalStyle } from "./hubSendContext";
import { readAutoResumePref, runHubUtilitySlashCommand, saveAutoResumePref } from "./hubSlashCommands";
import type { useHubModelRuntime } from "./useHubModelRuntime";
import type { useHubTechniqueComputation } from "./useHubTechniqueComputation";
import type { useHubWorkspacePrefs } from "./useHubWorkspacePrefs";

export function useHubWorkspaceContext(params: {
  sharedCoordinator: boolean;
  manualSelfSelected: boolean;
  currentChart?: Chart | null;
  requiredSourceSignature?: string;
  snapshot: AgentContextSnapshot;
  runtime: ReturnType<typeof useHubModelRuntime>;
  prefs: ReturnType<typeof useHubWorkspacePrefs>;
  techCompute: ReturnType<typeof useHubTechniqueComputation>;
  turns: AgentConversationTurn[];
  question: string;
  pendingSkill: { pack: SkillPack; sourceSig: string } | null;
  accountOwner?: string;
  setRestoredTurns?: (next: AgentConversationTurn[]) => void;
  setActionFeedback?: (value: string) => void;
  setErrorAlert?: (value: string) => void;
}) {
  const {
    sharedCoordinator,
    manualSelfSelected,
    currentChart,
    requiredSourceSignature,
    snapshot,
    runtime,
    prefs,
    techCompute,
    turns,
    question,
    pendingSkill,
    accountOwner = "",
    setRestoredTurns,
    setActionFeedback,
    setErrorAlert,
  } = params;

  const [bundlesState, setBundlesState] = useState<AiWorkspaceBundle[]>(loadBundles);
  const [factsTick, setFactsTick] = useState(0);

  useEffect(() => {
    setBundlesState(loadBundles());
    const syncBundles = () => setBundlesState(loadBundles());
    const syncFacts = () => setFactsTick((n) => n + 1);
    window.addEventListener("storage", syncBundles);
    window.addEventListener(SUBJECT_FACTS_EVENT, syncFacts);
    return () => {
      window.removeEventListener("storage", syncBundles);
      window.removeEventListener(SUBJECT_FACTS_EVENT, syncFacts);
    };
  }, [runtime.isSettingsOpen, runtime.isTechniqueModalOpen]);

  const effectiveSelfProfile: UserProfile | null = useMemo(
    () =>
      !sharedCoordinator && !manualSelfSelected && currentChart?.name
        ? (profileFromChart(currentChart) ?? snapshot.selfProfile)
        : snapshot.selfProfile,
    [currentChart, manualSelfSelected, sharedCoordinator, snapshot.selfProfile],
  );

  const activeChartForHub = techCompute.effectiveSelfChart ?? (techCompute.selfOverrideSet ? null : currentChart);
  const effectiveSubjectProfile =
    !sharedCoordinator && techCompute.selfOverrideSet && !techCompute.effectiveSelfChart
      ? null
      : effectiveSelfProfile;
  const sourceMatchesSignature = Boolean(
    activeChartForHub &&
      (!requiredSourceSignature ||
        techCompute.selfOverrideSet ||
        requiredSourceSignature === sourceSignature(activeChartForHub)),
  );
  const currentSourceSig = useMemo(
    () =>
      activeChartForHub
        ? `${activeChartForHub.id || ""}:${activeChartForHub.name || ""}:${sourceSignature(activeChartForHub)}`
        : snapshot.selfProfile
          ? `${snapshot.selfProfile.id}:${snapshot.selfProfile.date}:${snapshot.selfProfile.time}`
          : "none",
    [activeChartForHub, snapshot.selfProfile],
  );
  const chartContextText = !snapshot.orchestration ? (techCompute.techniqueContext?.fullText ?? "") : "";

  const activeStoredSession: ChatSession | null = useMemo(() => {
    if (!runtime.activeChatId) return null;
    return runtime.localSessions.find((s) => s.id === runtime.activeChatId) ?? null;
  }, [runtime.activeChatId, runtime.localSessions]);

  const [sessionPromptDraft, setSessionPromptDraftState] = useState(
    () => activeStoredSession?.sessionSystemPrompt ?? "",
  );
  const promptDirtyRef = useRef(false);
  const promptBaseUpdatedAtRef = useRef<number | undefined>(activeStoredSession?.updatedAt);
  const lastSessionIdRef = useRef<string | null>(activeStoredSession?.id ?? null);
  useEffect(() => {
    const nextId = activeStoredSession?.id ?? null;
    if (lastSessionIdRef.current !== nextId) {
      lastSessionIdRef.current = nextId;
      promptDirtyRef.current = false;
      promptBaseUpdatedAtRef.current = activeStoredSession?.updatedAt;
      setSessionPromptDraftState(activeStoredSession?.sessionSystemPrompt ?? "");
      return;
    }
    if (!promptDirtyRef.current) {
      promptBaseUpdatedAtRef.current = activeStoredSession?.updatedAt;
      setSessionPromptDraftState(activeStoredSession?.sessionSystemPrompt ?? "");
    }
  }, [activeStoredSession?.id, activeStoredSession?.updatedAt, activeStoredSession?.sessionSystemPrompt]);

  const setSessionPromptDraft = useCallback((next: string) => {
    promptDirtyRef.current = true;
    setSessionPromptDraftState(next);
  }, []);

  const commitSessionPrompt = useCallback(() => {
    const baseUpdatedAt = promptBaseUpdatedAtRef.current;
    promptDirtyRef.current = false;
    runtime.updateSessionMeta({ sessionSystemPrompt: sessionPromptDraft }, baseUpdatedAt);
  }, [runtime, sessionPromptDraft]);

  const effectivePersonalStyle = useMemo(
    () =>
      resolveHubEffectivePersonalStyle({
        personalStyle: prefs.personalStyle,
        layers: prefs.personalStyleLayersRead.layers,
        chart: activeChartForHub,
        chartIdentity: prefs.chartIdentity,
        selectedTechniqueKeys: snapshot.techniquePolicy.customKeys,
        sessionPersona: activeStoredSession?.persona,
      }),
    [
      activeChartForHub,
      activeStoredSession?.persona,
      prefs.chartIdentity,
      prefs.personalStyle,
      prefs.personalStyleLayersRead.layers,
      snapshot.techniquePolicy.customKeys,
    ],
  );

  const sendPreview = useMemo(
    () =>
      computeHubSendContextPreview({
        userPrompt: factsTick >= 0 ? question : question,
        orchestration: snapshot.orchestration,
        chartContextText,
        budgetSource: !snapshot.orchestration ? techCompute.techniqueContext?.budgetSource : undefined,
        turns,
        storedMessages: activeStoredSession?.messages,
        modelLabel: runtime.activeModelId || runtime.activeModelLabel,
        aiMode: runtime.aiMode,
        extraDirectiveText: pendingSkill ? skillDirective(pendingSkill.pack) : undefined,
        advancedSettings: prefs.advancedSettings,
        routingRead: prefs.routingRead,
        materials: prefs.materials,
        bundles: bundlesState,
        templates: prefs.templates,
        mountReferenceIds: activeStoredSession?.mountReferenceIds ?? null,
        sessionSystemPrompt: sessionPromptDraft || activeStoredSession?.sessionSystemPrompt,
        compact: activeStoredSession?.compact ?? null,
        subjectFactsSelf: activeChartForHub ?? null,
        subjectFactsPartner: techCompute.effectivePartnerChart ?? null,
        activeTemplate: prefs.activeTemplate,
        memoryPromptText: prefs.memoryPromptText,
        personalStyle: effectivePersonalStyle,
        bundlePrompt: prefs.bundlePrompt,
      }),
    [
      activeChartForHub,
      activeStoredSession?.compact,
      activeStoredSession?.messages,
      activeStoredSession?.mountReferenceIds,
      activeStoredSession?.sessionSystemPrompt,
      bundlesState,
      chartContextText,
      effectivePersonalStyle,
      factsTick,
      pendingSkill,
      prefs.activeTemplate,
      prefs.advancedSettings,
      prefs.bundlePrompt,
      prefs.materials,
      prefs.memoryPromptText,
      prefs.routingRead,
      prefs.templates,
      question,
      runtime.activeModelId,
      runtime.activeModelLabel,
      runtime.aiMode,
      sessionPromptDraft,
      snapshot.orchestration,
      techCompute.effectivePartnerChart,
      techCompute.techniqueContext?.budgetSource,
      turns,
    ],
  );

  const [autoResume, setAutoResumeState] = useState<boolean>(() => readAutoResumePref(accountOwner).enabled);
  const [resumeNotice, setResumeNotice] = useState("");
  const lastOwnerForResumeRef = useRef(accountOwner);
  useEffect(() => {
    if (lastOwnerForResumeRef.current !== accountOwner) {
      lastOwnerForResumeRef.current = accountOwner;
      setAutoResumeState(readAutoResumePref(accountOwner).enabled);
      setResumeNotice("");
    }
  }, [accountOwner]);
  useEffect(() => {
    if (!autoResume || !runtime.activeChatId) return;
    saveAutoResumePref(accountOwner, { enabled: true, lastId: runtime.activeChatId });
  }, [accountOwner, autoResume, runtime.activeChatId]);
  const handleAutoResumeChange = useCallback(
    (enabled: boolean) => {
      const res = saveAutoResumePref(accountOwner, { enabled, lastId: runtime.activeChatId });
      if (!res.ok) {
        setResumeNotice(res.error);
        return;
      }
      setResumeNotice("");
      setAutoResumeState(enabled);
    },
    [accountOwner, runtime.activeChatId],
  );

  const [dismissedCompactIds, setDismissedCompactIds] = useState<string[]>([]);
  const compactReminder = useMemo(() => {
    const threshold = prefs.advancedSettings.compactReminderTokens;
    if (!threshold || !activeStoredSession) return false;
    if (dismissedCompactIds.includes(activeStoredSession.id)) return false;
    const uncompacted = messagesAfterCompact(activeStoredSession.messages, activeStoredSession.compact ?? null);
    if (countCompactableMessages(uncompacted) < 4) return false;
    const tokens = estimateHistoryTokens(uncompacted.map((m) => m.content).join("\n"));
    return tokens >= threshold;
  }, [activeStoredSession, dismissedCompactIds, prefs.advancedSettings.compactReminderTokens]);

  const handleDismissCompactReminder = useCallback(() => {
    if (!activeStoredSession) return;
    setDismissedCompactIds((prev) => (prev.includes(activeStoredSession.id) ? prev : [...prev, activeStoredSession.id]));
  }, [activeStoredSession]);

  const handleManualCompact = useCallback(async () => {
    const sess = runtime.activeChatSession ?? runtime.localSessions[0];
    if (!sess) return;
    try {
      const outcome = await runHubUtilitySlashCommand({
        kind: "compact",
        argsText: "",
        messages: sess.messages,
        previousCompact: sess.compact ?? null,
        aiMode: runtime.aiMode === "custom" ? "custom" : "server",
        serverModel: runtime.catalog.activeServerModel,
        customConfig: runtime.customConfig,
        activeModelId: runtime.activeModelId,
      });
      if (!outcome.ok) {
        setErrorAlert?.(outcome.error);
        return;
      }
      if (outcome.kind === "compact") {
        runtime.updateSessionMeta({ compact: outcome.compact });
        setActionFeedback?.("已压缩对话摘要");
      }
    } catch (err) {
      setErrorAlert?.(err instanceof Error ? err.message : "辅助任务失败，原会话已保留");
    }
  }, [runtime, setActionFeedback, setErrorAlert]);

  const [rewindTarget, setRewindTarget] = useState<{
    turnId: string;
    removeFromIndex: number;
    removedCount: number;
    willDropCompact: boolean;
    baseMessageIds: string[];
    baseUpdatedAt: number;
  } | null>(null);
  const [rewindError, setRewindError] = useState("");

  const openRewindForTurn = useCallback(
    (turnId: string) => {
      if (!activeStoredSession) return;
      const cleanId = turnId.replace(/-u$/, "");
      const idx = activeStoredSession.messages.findIndex(
        (m) => m.id === turnId || m.id === cleanId || m.id === `${cleanId}-u`,
      );
      if (idx < 0) return;
      const compactIdx = activeStoredSession.compact
        ? activeStoredSession.messages.findIndex((m) => m.id === activeStoredSession.compact?.throughId)
        : -1;
      setRewindError("");
      setRewindTarget({
        turnId,
        removeFromIndex: idx,
        removedCount: activeStoredSession.messages.length - idx,
        willDropCompact: Boolean(activeStoredSession.compact) && (compactIdx < 0 || compactIdx >= idx),
        baseMessageIds: activeStoredSession.messages.map((m) => m.id),
        baseUpdatedAt: activeStoredSession.updatedAt,
      });
    },
    [activeStoredSession],
  );

  const confirmRewind = useCallback(() => {
    if (!rewindTarget) return;
    const res = runtime.rewindActiveSession(
      rewindTarget.removeFromIndex,
      rewindTarget.baseMessageIds,
      rewindTarget.baseUpdatedAt,
    );
    if (!res.ok) {
      setRewindError(res.error);
      return;
    }
    setRewindTarget(null);
    setRewindError("");
    setRestoredTurns?.(turnsFromChatSession(res.updatedMain, effectiveSelfProfile?.id || "rewound"));
    setActionFeedback?.("已回退到所选轮次");
  }, [effectiveSelfProfile?.id, rewindTarget, runtime, setActionFeedback, setRestoredTurns]);

  const prepareEditRewind = useCallback(
    (turnId: string): boolean => {
      if (activeStoredSession) {
        const cleanId = turnId.replace(/-u$/, "");
        const idx = activeStoredSession.messages.findIndex(
          (m) => m.id === turnId || m.id === cleanId || m.id === `${cleanId}-u`,
        );
        if (idx >= 0) {
          const res = runtime.rewindActiveSession(
            idx,
            activeStoredSession.messages.map((m) => m.id),
            activeStoredSession.updatedAt,
          );
          if (res.ok) {
            setRestoredTurns?.(turnsFromChatSession(res.updatedMain, effectiveSelfProfile?.id || "rewound"));
            return true;
          }
        }
      }
      const turnIdx = turns.findIndex((t) => t.id === turnId);
      if (turnIdx >= 0) {
        setRestoredTurns?.(turns.slice(0, turnIdx));
        return true;
      }
      return false;
    },
    [activeStoredSession, effectiveSelfProfile?.id, runtime, setRestoredTurns, turns],
  );

  const handleForkTurn = useCallback(
    (turnId?: string) => {
      const res = runtime.forkActiveSession(turnId);
      if (!res.ok) {
        setErrorAlert?.(res.error);
        return;
      }
      setRestoredTurns?.(turnsFromChatSession(res.branch, effectiveSelfProfile?.id || "branch"));
      setActionFeedback?.("已从当前消息创建分支");
    },
    [effectiveSelfProfile?.id, runtime, setActionFeedback, setErrorAlert, setRestoredTurns],
  );

  return {
    bundlesState,
    effectiveSelfProfile,
    activeChartForHub,
    effectiveSubjectProfile,
    sourceMatchesSignature,
    currentSourceSig,
    chartContextText,
    activeStoredSession,
    sessionPromptDraft,
    setSessionPromptDraft,
    commitSessionPrompt,
    effectivePersonalStyle,
    sendPreview,
    autoResume,
    resumeNotice,
    handleAutoResumeChange,
    compactReminder,
    handleDismissCompactReminder,
    handleManualCompact,
    prepareEditRewind,
    handleForkTurn,
    openRewindForTurn,
    rewindState: {
      open: Boolean(rewindTarget),
      removedCount: rewindTarget?.removedCount ?? 0,
      willDropCompact: rewindTarget?.willDropCompact ?? false,
      error: rewindError,
      onConfirm: confirmRewind,
      onCancel: () => {
        setRewindTarget(null);
        setRewindError("");
      },
    },
  };
}
