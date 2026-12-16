import type { UserProfile } from "../../profile/profileManager";
import { planAgentTurn } from "./intentRouter";
import type { ChartCalculatorFn } from "./dimensionCalculators";
import { mergePrecomputeOrchestration } from "./overviewCatalog";
import { loadAgentTechniquePolicy, saveAgentTechniquePolicy } from "./overviewPreferences";
import type {
  AgentContextSnapshot,
  AgentConversationTurn,
  AgentTechniquePolicy,
  OrchestrationResult,
  SubmitAgentTurnOptions,
} from "./types";

export type { SubmitAgentTurnOptions };

export interface AgentContextStore {
  getSnapshot: () => AgentContextSnapshot;
  subscribe: (listener: () => void) => () => void;
  setSelfProfile: (profile: UserProfile | null) => void;
  setPartnerProfile: (profile: UserProfile | null) => void;
  setTechniquePolicy: (policy: AgentTechniquePolicy) => void;
  dismissSwitchNotification: () => void;
  abortActiveTurn: () => void;
  resetConversation: () => void;
  precomputeInitialOrchestration: (options?: {
    query?: string;
    activeChartKind?: string;
    calculateChart?: ChartCalculatorFn;
  }) => Promise<OrchestrationResult | null>;
  patchOrchestration: (updater: (current: OrchestrationResult | null) => OrchestrationResult | null) => void;
  submitTurn: (options: SubmitAgentTurnOptions) => Promise<AgentConversationTurn | null>;
}

function profileIdentityKey(profile: UserProfile | null | undefined): string {
  if (!profile) return "";
  return [
    profile.id,
    profile.name,
    profile.gender,
    profile.date,
    profile.time,
    profile.zone,
    profile.latitude,
    profile.longitude,
  ].join("|");
}

function createTurnId(): string {
  return `turn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createAgentContextStore(initial?: {
  selfProfile?: UserProfile | null;
  partnerProfile?: UserProfile | null;
  techniquePolicy?: AgentTechniquePolicy;
}): AgentContextStore {
  let state: AgentContextSnapshot = {
    selfProfile: initial?.selfProfile ?? null,
    partnerProfile: initial?.partnerProfile ?? null,
    techniquePolicy: initial?.techniquePolicy ?? loadAgentTechniquePolicy(),
    turns: [],
    activeTurnId: null,
    busy: false,
    orchestration: null,
    switchNotification: null,
    subjectEpoch: 0,
  };

  const listeners = new Set<() => void>();
  let activeController: AbortController | null = null;
  let precomputeController: AbortController | null = null;
  let precomputeToken = 0;

  const cancelPrecompute = () => {
    precomputeToken += 1;
    if (precomputeController) {
      precomputeController.abort(new DOMException("已取消预排盘", "AbortError"));
      precomputeController = null;
    }
  };

  const notify = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  const updateState = (patch: Partial<AgentContextSnapshot>) => {
    state = { ...state, ...patch };
    notify();
  };

  const updateTurn = (turnId: string, updater: (turn: AgentConversationTurn) => AgentConversationTurn) => {
    state = {
      ...state,
      turns: state.turns.map((item) => (item.id === turnId ? updater(item) : item)),
    };
    notify();
  };

  const abortInFlight = (reason: string) => {
    if (activeController) {
      activeController.abort(new DOMException(reason, "AbortError"));
      activeController = null;
    }
    const hadActive = state.turns.some(
      (t) => t.status === "planning" || t.status === "calculating" || t.status === "streaming",
    );
    if (hadActive || state.busy) {
      state = {
        ...state,
        busy: false,
        turns: state.turns.map((t) =>
          t.status === "planning" || t.status === "calculating" || t.status === "streaming"
            ? { ...t, status: "aborted", errorMessage: reason }
            : t,
        ),
      };
    }
  };

  const setSelfProfile = (profile: UserProfile | null) => {
    if (profileIdentityKey(profile) === profileIdentityKey(state.selfProfile)) return;
    cancelPrecompute();
    const notice = profile ? `已切换命主为「${profile.name || "未命名档案"}」` : "已清除当前命主档案";
    abortInFlight(notice);
    updateState({
      selfProfile: profile,
      orchestration: null,
      switchNotification: notice,
      subjectEpoch: state.subjectEpoch + 1,
    });
  };

  const setPartnerProfile = (profile: UserProfile | null) => {
    if (profileIdentityKey(profile) === profileIdentityKey(state.partnerProfile)) return;
    cancelPrecompute();
    const notice = profile ? `已选定合盘对象「${profile.name || "未命名档案"}」` : "已取消合盘对象";
    abortInFlight(notice);
    // Preserve already-computed self charts on the right stage; only drop stale synastry/partner facts.
    const nextOrchestration = state.orchestration
      ? {
          ...state.orchestration,
          groundedFacts: state.orchestration.groundedFacts.filter(
            (f) => f.key !== "relative" && f.kind !== "synastry",
          ),
          projection: {
            ...state.orchestration.projection,
            partnerChart: null,
            secondaryCharts: Object.fromEntries(
              Object.entries(state.orchestration.projection.secondaryCharts).filter(([k]) => k !== "synastry"),
            ),
          },
        }
      : null;
    updateState({
      partnerProfile: profile,
      orchestration: nextOrchestration,
      switchNotification: notice,
      subjectEpoch: state.subjectEpoch + 1,
    });
  };

  const setTechniquePolicy = (policy: AgentTechniquePolicy) => {
    cancelPrecompute();
    const persisted = saveAgentTechniquePolicy(policy);
    updateState({
      techniquePolicy: persisted,
    });
  };

  const dismissSwitchNotification = () => {
    if (state.switchNotification !== null) {
      updateState({ switchNotification: null });
    }
  };

  const abortActiveTurn = () => {
    abortInFlight("已停止当前推演");
    notify();
  };

  const resetConversation = () => {
    cancelPrecompute();
    abortInFlight("已开启新对话");
    updateState({
      turns: [],
      activeTurnId: null,
      busy: false,
      orchestration: null,
      switchNotification: null,
      subjectEpoch: state.subjectEpoch + 1,
    });
  };

  const precomputeInitialOrchestration = async (options?: {
    query?: string;
    activeChartKind?: string;
    calculateChart?: ChartCalculatorFn;
  }): Promise<OrchestrationResult | null> => {
    const epoch = state.subjectEpoch;
    const selfProfile = state.selfProfile;
    if (!selfProfile || state.busy || state.turns.length > 0) return null;

    cancelPrecompute();
    const token = precomputeToken;
    const controller = new AbortController();
    precomputeController = controller;

    const isStalePrecompute = () =>
      token !== precomputeToken ||
      controller.signal.aborted ||
      state.busy ||
      state.turns.length > 0 ||
      epoch !== state.subjectEpoch;

    const query = options?.query?.trim() || "帮我全面看看性格天赋、事业和感情";
    try {
      const plan = await planAgentTurn(
        {
          query,
          hasSelfProfile: Boolean(selfProfile),
          hasPartnerProfile: Boolean(state.partnerProfile),
          activeChartKind: options?.activeChartKind,
          mountedTechniques: state.techniquePolicy.customKeys,
          preferredMode: state.techniquePolicy.mode,
        },
        { preferRemote: false, signal: controller.signal },
      );
      if (isStalePrecompute()) return null;
      const { orchestrateMultiDimServices } = await import("./multiDimOrchestrator");
      if (isStalePrecompute()) return null;
      const result = await orchestrateMultiDimServices({
        query,
        plan,
        selfProfile,
        partnerProfile: state.partnerProfile,
        calculateChart: options?.calculateChart,
        signal: controller.signal,
      });
      if (isStalePrecompute()) return null;
      const mergedOrchestration = mergePrecomputeOrchestration(state.orchestration, result);
      updateState({ orchestration: mergedOrchestration });
      return mergedOrchestration;
    } catch (error) {
      if (
        controller.signal.aborted ||
        (error instanceof Error && error.name === "AbortError") ||
        isStalePrecompute()
      ) {
        return null;
      }
      throw error;
    } finally {
      if (precomputeController === controller) {
        precomputeController = null;
      }
    }
  };

  const submitTurn = async (options: SubmitAgentTurnOptions): Promise<AgentConversationTurn | null> => {
    const query = options.query.trim();
    if (!query) return null;

    cancelPrecompute();
    abortInFlight("已开始新一轮推演");
    const epoch = state.subjectEpoch;
    const controller = new AbortController();
    activeController = controller;

    const turnId = createTurnId();
    const selfProfile = state.selfProfile;
    const partnerProfile = state.partnerProfile;
    const policy = state.techniquePolicy;

    const history =
      options.historyOverride ??
      state.turns
        .filter((t) => (t.status === "done" || t.status === "partial") && t.markdown.trim())
        .flatMap((t) => [
          { role: "user" as const, content: t.query },
          { role: "assistant" as const, content: t.markdown },
        ]);

    const initialTurn: AgentConversationTurn = {
      id: turnId,
      query,
      createdAt: Date.now(),
      status: "planning",
      markdown: "",
      synthesisCards: [],
      followups: [],
      fallbackUsed: false,
      subjectSignature: profileIdentityKey(selfProfile),
    };

    updateState({
      turns: [...state.turns, initialTurn],
      activeTurnId: turnId,
      busy: true,
      switchNotification: null,
    });

    const isStale = () => epoch !== state.subjectEpoch || controller.signal.aborted;

    try {
      const plan = await planAgentTurn(
        {
          query,
          hasSelfProfile: Boolean(selfProfile),
          hasPartnerProfile: Boolean(partnerProfile && partnerProfile.id !== selfProfile?.id),
          activeChartKind: options.activeChartKind,
          mountedTechniques: policy.customKeys,
          preferredMode: policy.mode,
        },
        {
          signal: controller.signal,
          preferRemote: options.preferRemotePlan ?? options.mode === "server",
        },
      );
      if (isStale()) return null;

      updateTurn(turnId, (t) => ({ ...t, status: "calculating", plan }));

      const { orchestrateMultiDimServices } = await import("./multiDimOrchestrator");
      if (isStale()) return null;
      const orchestration = await orchestrateMultiDimServices({
        query,
        plan,
        selfProfile,
        partnerProfile,
        calculateChart: options.calculateChart,
        signal: controller.signal,
      });
      if (isStale()) return null;

      state = { ...state, orchestration };
      updateTurn(turnId, (t) => ({
        ...t,
        status: "streaming",
        orchestration,
        subjectSignature: orchestration.subjectSignature,
      }));
      options.onProjection?.(orchestration);

      const { runAgentTurn } = await import("./agentStreamClient");
      if (isStale()) return null;
      const outcome = await runAgentTurn({
        query,
        history,
        orchestration,
        selfProfile,
        partnerProfile,
        mode: options.mode,
        serverModel: options.serverModel,
        trial: options.trial,
        customConfig: options.customConfig,
        temperature: options.temperature,
        topP: options.topP,
        thinkingLevel: options.thinkingLevel,
        routeOverride: options.routeOverride,
        systemPromptOverride: options.systemPromptOverride,
        extraSystemPrompt: options.extraSystemPrompt,
        signal: controller.signal,
        callbacks: {
          onChunk: (_delta, fullVisibleMarkdown, reasoningDelta) => {
            if (isStale()) return;
            updateTurn(turnId, (t) => ({
              ...t,
              markdown: fullVisibleMarkdown,
              ...(reasoningDelta ? { reasoning: (t.reasoning ?? "") + reasoningDelta } : {}),
            }));
          },
          onSynthesis: (cards, fallbackUsed) => {
            if (isStale()) return;
            updateTurn(turnId, (t) => ({ ...t, synthesisCards: cards, fallbackUsed }));
          },
          onFollowups: (items) => {
            if (isStale()) return;
            updateTurn(turnId, (t) => ({ ...t, followups: items }));
          },
        },
      });

      if (epoch !== state.subjectEpoch) return null;

      const finalStatus: AgentConversationTurn["status"] = controller.signal.aborted
        ? "aborted"
        : outcome.partial
          ? "partial"
          : "done";

      updateTurn(turnId, (t) => ({
        ...t,
        status: finalStatus,
        markdown: outcome.markdown,
        ...(outcome.reasoning ? { reasoning: outcome.reasoning } : {}),
        synthesisCards: outcome.synthesisCards,
        followups: outcome.followups,
        fallbackUsed: outcome.fallbackUsed,
        ...(outcome.interruptedError ? { errorMessage: outcome.interruptedError } : {}),
      }));
      if (activeController === controller) activeController = null;
      updateState({ busy: false });
      return state.turns.find((t) => t.id === turnId) ?? null;
    } catch (error) {
      if (epoch !== state.subjectEpoch) return null;
      const aborted = controller.signal.aborted || (error instanceof Error && error.name === "AbortError");
      const message = aborted
        ? "已停止生成"
        : error instanceof Error
          ? error.message
          : "推演过程遇到异常，请重试";
      updateTurn(turnId, (t) => ({
        ...t,
        status: aborted ? "aborted" : "error",
        errorMessage: message,
      }));
      if (activeController === controller) activeController = null;
      updateState({ busy: false });
      return state.turns.find((t) => t.id === turnId) ?? null;
    }
  };

  return {
    getSnapshot: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setSelfProfile,
    setPartnerProfile,
    setTechniquePolicy,
    dismissSwitchNotification,
    abortActiveTurn,
    resetConversation,
    precomputeInitialOrchestration,
    patchOrchestration: (updater) => {
      updateState({ orchestration: updater(state.orchestration) });
    },
    submitTurn,
  };
}
