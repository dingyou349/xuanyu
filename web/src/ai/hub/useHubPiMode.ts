import { useCallback, useRef, useState } from "react";
import { getSessionGeneration } from "../../api";
import { customFinalRoute, type ChatMessage, type ChatSession } from "../../aiModelService";
import type { Chart, Session } from "../../types";
import type { AgentConversationTurn } from "../agent/types";
import type { AskMode } from "../AiAgentModeMenu";
import { createAiWorkspaceId, loadMaterials } from "../aiWorkspaceStore";
import { buildMaterialContext } from "../aiSendContext";
import { goalTaskStore } from "../goalTaskStore";
import { buildSingleTechniqueContext } from "../pairContext";
import { readMaterialToolData } from "../materialReadTools";
import { buildAskContext, loadApprovedRecordTools, readToolStorageSnapshot, savedAgentSteps } from "../oracle/aiPanelHelpers";
import { createPiTools } from "../piToolCatalog";
import { streamPiModel } from "../piModelTransport";
import type { ReadOnlyToolCall } from "../readOnlyTools";
import { scheduledOwner } from "../scheduledTaskRuntime";
import { scheduledTaskStore } from "../scheduledTaskStore";
import { sourceSignature } from "../sourceIdentity";
import { subjectFactsSendText } from "../subjectFacts";
import { publishTaskTrigger, readDeniedTools } from "../taskSchedule";
import { readTaskToolData } from "../taskReadTools";
import { addEvidenceGuide, createTurnEvidence, saveTurnEvidence } from "../turnEvidence";
import { useAiPiTurn } from "../useAiPiTurn";
import { turnsFromChatSession } from "./hubChartAndGuide";
import type { useHubModelRuntime } from "./useHubModelRuntime";
import type { useHubTechniqueComputation } from "./useHubTechniqueComputation";
import type { useHubWorkspacePrefs } from "./useHubWorkspacePrefs";

export interface PiRetryPreviewState {
  answerId: string;
  userMsg: ChatMessage;
  modelLabel: string;
}

export function useHubPiMode(params: {
  session?: Session | null;
  runtime: ReturnType<typeof useHubModelRuntime>;
  prefs: ReturnType<typeof useHubWorkspacePrefs>;
  techCompute: ReturnType<typeof useHubTechniqueComputation>;
  currentChart: Chart | null | undefined;
  requiredSourceSignature?: string;
  activeStoredSession: ChatSession | null;
  evidenceOwner: string;
  question: string;
  setQuestion: (v: string) => void;
  setRestoredTurns: (next: AgentConversationTurn[]) => void;
  setErrorAlert: (v: string) => void;
}) {
  const {
    session, runtime, prefs, techCompute, currentChart, requiredSourceSignature,
    activeStoredSession, evidenceOwner, question, setQuestion, setRestoredTurns, setErrorAlert,
  } = params;

  const piTurn = useAiPiTurn();
  const [askMode, setAskMode] = useState<AskMode>("chat");
  const [piBusy, setPiBusy] = useState(false);
  const [steeringPending, setSteeringPending] = useState(false);
  const [unsentDraftRecovery, setUnsentDraftRecovery] = useState("");
  const [retryPreview, setRetryPreview] = useState<PiRetryPreviewState | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const latestQuestionRef = useRef(question);
  latestQuestionRef.current = question;

  const commitSession = useCallback(
    (next: ChatSession) => {
      runtime.saveConversationSession(next);
      runtime.setActiveChatId(next.id);
      setRestoredTurns(turnsFromChatSession(next, currentChart?.name || "pi"));
    },
    [currentChart?.name, runtime, setRestoredTurns],
  );

  const executePiTurn = useCallback(
    async (queryText: string, retryUser?: ChatMessage) => {
      const clean = queryText.trim();
      if (!clean || askMode === "chat") return;
      const origin = getSessionGeneration();
      const owner = scheduledOwner(session ?? null);
      const frozenConfig = { ...runtime.customConfig };
      const rawFinalRoute = prefs.routingRead.valid ? prefs.routingRead.state.routes.final : undefined;
      const frozenRoute = customFinalRoute(rawFinalRoute, runtime.customSelection);
      const frozenSampling = {
        temperature: prefs.advancedSettings.temperature ?? null,
        topP: prefs.advancedSettings.topP ?? null,
        thinkingLevel: prefs.advancedSettings.thinkingLevel,
      };
      const frozenModelId = runtime.activeModelId || frozenConfig.model || runtime.catalog.activeServerModel;
      const frozenModelLabel = runtime.activeModelLabel;
      const frozenStorage = readToolStorageSnapshot(false);
      const frozenChartSig = currentChart ? sourceSignature(currentChart) : "";
      const frozenChatId = runtime.activeChatId;

      const isCurrent = () => {
        if (!isSessionCurrentCheck(origin, owner, session)) return false;
        const latestStorage = readToolStorageSnapshot(false);
        if (frozenStorage !== null && latestStorage !== frozenStorage) return false;
        const curChartSig = currentChart ? sourceSignature(currentChart) : "";
        if (curChartSig !== frozenChartSig) return false;
        if (frozenChatId && runtime.activeChatId && runtime.activeChatId !== frozenChatId) return false;
        return true;
      };

      const existingSession = runtime.activeChatSession ?? activeStoredSession;
      const baseSession: ChatSession = existingSession ?? {
        id: createAiWorkspaceId("conversation"),
        title: clean.slice(0, 36) || "工具问策",
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: [],
      };
      const userMsg: ChatMessage = retryUser ?? {
        id: createAiWorkspaceId("message"),
        role: "user",
        content: clean,
        createdAt: Date.now(),
      };
      const ansId = createAiWorkspaceId("message");
      const controller = new AbortController();
      abortRef.current = controller;
      setPiBusy(true);
      setSteeringPending(false);
      setUnsentDraftRecovery("");
      setRetryPreview(null);
      setErrorAlert("");

      const evidence = createTurnEvidence();
      const matEnabled = prefs.advancedSettings.materialInjectionEnabled;
      const matBudget = prefs.advancedSettings.materialBudgetChars;
      const maxMats = prefs.advancedSettings.maxMaterialsPerSend;
      const matResult = buildMaterialContext(loadMaterials(), {
        enabled: matEnabled,
        budgetChars: matBudget,
        maxMaterials: maxMats,
      });
      const effectiveSourceText =
        techCompute.techniqueContext?.fullText ||
        (currentChart ? buildSingleTechniqueContext(currentChart, [], { requiredSourceSignature }).fullText : "");
      const planSource = {
        sourceText: effectiveSourceText,
        sourceEnabled: prefs.advancedSettings.sourceContextInjectionEnabled,
        materialsText: matResult.text,
        materialsEnabled: matEnabled,
        records: techCompute.choices.map((c) => ({ name: c.name, label: c.recordType === "case" ? "事盘" : "命盘" })),
      };
      const tools = createPiTools(
        askMode,
        {
          source: planSource,
          contextBlocked: techCompute.computing && !effectiveSourceText,
          isCurrent,
          chartBudgetChars: prefs.advancedSettings.mountBudgetChars ?? 24_000,
          materialBudgetChars: matBudget,
          owner,
          activeServerModel: runtime.catalog.activeServerModel,
          loadMaterialData: async (calls: ReadOnlyToolCall[], prevChars: number) =>
            readMaterialToolData(calls, loadMaterials(), { enabled: matEnabled, budgetChars: matBudget, maxMaterials: maxMats }, prevChars),
          loadRecordData: async (calls: ReadOnlyToolCall[], approvedIds: string[], sig: AbortSignal) =>
            loadApprovedRecordTools(calls, approvedIds, owner, isCurrent, sig),
          loadTaskData: async (calls: ReadOnlyToolCall[], approvedIds: string[]) => {
            void getSessionGeneration();
            return readTaskToolData(calls, owner, { listGoals: (o) => goalTaskStore.list(o), listScheduled: (o) => scheduledTaskStore.list(o) }, approvedIds);
          },
        },
        currentChart ? { self: currentChart, partner: techCompute.effectivePartnerChart ?? null, requiredSourceSignature } : null,
      );

      const historySlice = retryUser
        ? baseSession.messages.slice(0, Math.max(0, baseSession.messages.findIndex((m) => m.id === retryUser.id) + 1))
        : baseSession.messages;
      const ctx = buildAskContext(
        {
          userPrompt: clean,
          techniqueText: "",
          materials: [],
          template: prefs.activeTemplate,
          conversationMessages: historySlice,
          subjectFactsText: subjectFactsSendText(currentChart, techCompute.effectivePartnerChart),
          conversationSummary: baseSession.compact?.summary,
          personalStyle: prefs.personalStyle.enabled ? prefs.personalStyle.text : "",
          settings: prefs.advancedSettings,
          model: frozenModelId,
        },
        true,
      );

      const res = await piTurn.sendAgent(ansId, {
        messages: ctx.messages,
        signal: controller.signal,
        model: frozenModelId,
        tools,
        reviewToolResults: prefs.advancedSettings.reviewToolResults,
        evidence,
        isCurrent,
        denyTool: (name) => readDeniedTools(owner).includes(name),
        onText: () => setSteeringPending(false),
        onToolCompleted: () => publishTaskTrigger("tool-after", origin),
        generate: (req) =>
          streamPiModel({
            ...req,
            mode: runtime.aiMode === "custom" ? "custom" : "server",
            serverModel: runtime.catalog.activeServerModel || undefined,
            customConfig: frozenConfig,
            routeOverride: frozenRoute,
            sampling: frozenSampling,
          }),
      });

      if (abortRef.current === controller) abortRef.current = null;
      setPiBusy(false);
      setSteeringPending(false);
      if (res.status !== "failed") piTurn.clearActivity();

      const modelInfo: ChatMessage["modelInfo"] =
        runtime.aiMode === "custom"
          ? { provider: "custom", model: frozenModelId || frozenModelLabel }
          : { provider: "server", model: frozenModelId || "server" };

      if (res.unsentSteering?.length) {
        setUnsentDraftRecovery(res.unsentSteering.join("\n\n"));
      }

      if (res.status === "complete") {
        const cited = evidence.finish(res.text.trim() || "问策完成。");
        if (cited.entries.length) saveTurnEvidence(evidenceOwner, ansId, cited.entries);
        const ansMsg: ChatMessage = {
          id: ansId,
          role: "assistant",
          content: cited.text,
          reasoning: res.reasoning || undefined,
          createdAt: Date.now(),
          modelInfo,
          agentSteps: savedAgentSteps(res.steps),
        };
        const nextMsgs = retryUser ? [...baseSession.messages, ansMsg] : [...baseSession.messages, userMsg, ansMsg];
        commitSession({ ...baseSession, updatedAt: Date.now(), messages: nextMsgs });
        publishTaskTrigger("chat-completed", origin);
      } else if (res.status === "aborted") {
        const cited = evidence.finish((res.text || "").trim() || "已停止生成。");
        if (cited.entries.length) saveTurnEvidence(evidenceOwner, ansId, cited.entries);
        const ansMsg: ChatMessage = {
          id: ansId,
          role: "assistant",
          content: cited.text,
          createdAt: Date.now(),
          partial: true,
          modelInfo,
          agentSteps: savedAgentSteps(res.steps ?? []),
          interruption: { userId: userMsg.id, state: "stopped", askMode },
        };
        const nextMsgs = retryUser ? [...baseSession.messages, ansMsg] : [...baseSession.messages, userMsg, ansMsg];
        commitSession({ ...baseSession, updatedAt: Date.now(), messages: nextMsgs });
      } else {
        const msg = res.error instanceof Error ? res.error.message : "问策失败";
        setErrorAlert(msg);
      }
    },
    [activeStoredSession, askMode, commitSession, currentChart, evidenceOwner, piTurn, prefs, requiredSourceSignature, runtime, session, setErrorAlert, techCompute],
  );

  const abortPiTurn = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const submitSteering = useCallback(
    (text: string): boolean => {
      const clean = text.trim();
      if (!clean || !piBusy || steeringPending) return false;
      const ok = piTurn.steer(clean);
      if (ok) {
        setSteeringPending(true);
        setQuestion("");
      }
      return ok;
    },
    [piBusy, piTurn, setQuestion, steeringPending],
  );

  const requestRetryTurn = useCallback(
    (answerId: string) => {
      const sess = runtime.activeChatSession ?? activeStoredSession;
      if (!sess) return;
      const idx = sess.messages.findIndex((m) => m.id === answerId);
      const ans = sess.messages[idx];
      if (!ans || !ans.interruption) return;
      const userMsg = sess.messages.find((m) => m.id === ans.interruption?.userId) ?? sess.messages[idx - 1];
      if (!userMsg || userMsg.role !== "user") return;
      if (ans.interruption.askMode) setAskMode(ans.interruption.askMode);
      setQuestion(userMsg.content);
      setRetryPreview({
        answerId,
        userMsg,
        modelLabel: ans.modelInfo?.model || runtime.activeModelId || runtime.activeModelLabel,
      });
    },
    [activeStoredSession, runtime.activeChatSession, runtime.activeModelId, runtime.activeModelLabel, setQuestion],
  );

  const confirmRetryTurn = useCallback(() => {
    if (!retryPreview) return;
    const target = retryPreview;
    setQuestion("");
    setRetryPreview(null);
    void executePiTurn(target.userMsg.content, target.userMsg);
  }, [executePiTurn, retryPreview, setQuestion]);

  const recoverUnsentDraft = useCallback(() => {
    const parts = [unsentDraftRecovery, latestQuestionRef.current.trim()].filter(Boolean);
    if (parts.length) setQuestion(parts.join("\n\n"));
    setUnsentDraftRecovery("");
  }, [setQuestion, unsentDraftRecovery]);

  return {
    askMode,
    setAskMode,
    piBusy,
    piActivity: piTurn.activity,
    piLive: piTurn.live,
    decidePiTool: piTurn.decide,
    steeringPending,
    submitSteering,
    unsentDraftRecovery,
    recoverUnsentDraft,
    retryPreview,
    requestRetryTurn,
    confirmRetryTurn,
    cancelRetryTurn: () => setRetryPreview(null),
    startPiTurn: (queryText: string) => executePiTurn(queryText),
    abortPiTurn,
  };
}

function isSessionCurrentCheck(origin: number, owner: string, session: Session | null | undefined): boolean {
  return origin === getSessionGeneration() && owner === scheduledOwner(session ?? null);
}
