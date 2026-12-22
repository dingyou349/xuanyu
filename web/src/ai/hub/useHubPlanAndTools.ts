import { useCallback, useMemo, useRef, useState } from "react";
import { customFinalRoute, streamChatCompletion, type ChatMessage, type ChatSession } from "../../aiModelService";
import { archiveRevision } from "../../archive/archiveRevision";
import type { Chart, Session } from "../../types";
import { buildPlanExecutionMessages, buildPlanMessages, parseReadOnlyPlan, planConversationText, preparePlanData, type PlanDataSource, type ReadOnlyPlan } from "../actionPlan";
import { createAiWorkspaceId, type AiWorkspaceBundle } from "../aiWorkspaceStore";
import { createComplexPlan, defaultPlanChoice, planScenario, prepareComplexPlan, type ComplexPlanChoice } from "../complexPlan";
import { resolveMountReferences } from "../mountReferences";
import { readToolStorageSnapshot } from "../oracle/aiPanelHelpers";
import { validateReadOnlyToolOptions } from "../readOnlyTools";
import { scheduledOwner } from "../scheduledTaskRuntime";
import { subjectFactsSendText } from "../subjectFacts";
import { readDeniedTools } from "../taskSchedule";
import { addEvidenceGuide, createTurnEvidence, saveTurnEvidence } from "../turnEvidence";
import { turnsFromChatSession } from "./hubChartAndGuide";
import { buildToolsDialogProps, isPlanToolsScopeCurrent, type ActivePlanExec, type PendingHubPlan, type PendingHubTools } from "./hubPlanToolsSupport";
import { buildComplexPlanSource } from "./hubSlashCommands";
import type { AgentConversationTurn } from "../agent/types";
import type { useHubModelRuntime } from "./useHubModelRuntime";
import type { useHubTechniqueComputation } from "./useHubTechniqueComputation";
import type { useHubWorkspacePrefs } from "./useHubWorkspacePrefs";

export function useHubPlanAndTools(params: {
  session?: Session | null;
  runtime: ReturnType<typeof useHubModelRuntime>;
  prefs: ReturnType<typeof useHubWorkspacePrefs>;
  techCompute: ReturnType<typeof useHubTechniqueComputation>;
  currentChart: Chart | null | undefined;
  activeStoredSession: ChatSession | null;
  bundles: AiWorkspaceBundle[];
  setQuestion: (v: string) => void;
  setRestoredTurns: (next: AgentConversationTurn[]) => void;
  setActionFeedback: (v: string) => void;
  setErrorAlert: (v: string) => void;
}) {
  const {
    session,
    runtime,
    prefs,
    techCompute,
    currentChart,
    activeStoredSession,
    bundles,
    setQuestion,
    setRestoredTurns,
    setActionFeedback,
    setErrorAlert,
  } = params;

  const [pendingPlan, setPendingPlan] = useState<PendingHubPlan | null>(null);
  const [pendingTools, setPendingTools] = useState<PendingHubTools | null>(null);
  const [planBusy, setPlanBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const activeExecRef = useRef<ActivePlanExec | null>(null);

  const refs = useMemo(
    () =>
      resolveMountReferences(
        activeStoredSession?.mountReferenceIds ?? null,
        prefs.materials,
        bundles,
        prefs.templates,
      ),
    [activeStoredSession?.mountReferenceIds, bundles, prefs.materials, prefs.templates],
  );

  const materialRead = useMemo(() => {
    const enabled = prefs.advancedSettings.materialInjectionEnabled;
    const budget = prefs.advancedSettings.materialBudgetChars;
    const maxCount = prefs.advancedSettings.maxMaterialsPerSend;
    const text = enabled
      ? refs.materials
          .filter((m) => m.enabled && m.content.trim())
          .slice(0, maxCount)
          .map((m) => `【${m.name}】\n${m.content}`)
          .join("\n\n")
          .slice(0, budget)
      : "";
    return { text, enabled, budget, maxCount };
  }, [prefs.advancedSettings, refs.materials]);

  const planDataSource: PlanDataSource = useMemo(
    () => ({
      sourceText: techCompute.techniqueContext?.fullText ?? "",
      sourceEnabled: prefs.advancedSettings.sourceContextInjectionEnabled,
      materialsText: materialRead.text,
      materialsEnabled: materialRead.enabled,
      records: techCompute.choices.map((c) => ({ name: c.name, label: c.recordType === "case" ? "事盘" : "命盘" })),
    }),
    [materialRead.enabled, materialRead.text, prefs.advancedSettings.sourceContextInjectionEnabled, techCompute.choices, techCompute.techniqueContext?.fullText],
  );

  const isScopeCurrent = useCallback(
    (snap: { storageSnapshot: string; thinkingLevel: string; modelLabel?: string; materialText: string; factsText: string }) =>
      isPlanToolsScopeCurrent(snap, {
        signedIn: Boolean(session),
        aiMode: runtime.aiMode === "custom" ? "custom" : "server",
        customConfig: runtime.customConfig,
        currentChart,
        partnerChart: techCompute.effectivePartnerChart,
      }),
    [currentChart, runtime.aiMode, runtime.customConfig, session, techCompute.effectivePartnerChart],
  );

  const appendAssistantSessionTurn = useCallback(
    (userText: string, answerText: string, partial = false, evidenceEntries: ReturnType<ReturnType<typeof createTurnEvidence>["finish"]>["entries"] = []) => {
      const base = runtime.activeChatSession ?? {
        id: createAiWorkspaceId("conversation"),
        title: userText.slice(0, 36) || "只读工具对话",
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: [],
      };
      const userMsg: ChatMessage = { id: createAiWorkspaceId("msg"), role: "user", content: userText, createdAt: Date.now() };
      const ansMsg: ChatMessage = {
        id: createAiWorkspaceId("msg"),
        role: "assistant",
        content: answerText,
        createdAt: Date.now(),
        ...(partial ? { partial: true } : {}),
        modelInfo: { provider: runtime.aiMode, model: runtime.activeModelId || runtime.activeModelLabel },
      };
      if (evidenceEntries.length) {
        saveTurnEvidence(session?.user?.id || "guest", ansMsg.id, evidenceEntries);
      }
      const nextSession: ChatSession = {
        ...base,
        updatedAt: Date.now(),
        messages: [...base.messages, userMsg, ansMsg],
      };
      runtime.saveConversationSession(nextSession);
      runtime.setActiveChatId(nextSession.id);
      setRestoredTurns(turnsFromChatSession(nextSession, currentChart?.name || "plan"));
    },
    [currentChart?.name, runtime, session?.user?.id, setRestoredTurns],
  );

  const startPlan = useCallback(
    async (goal: string, rawText: string) => {
      if (!prefs.advancedSettings.readOnlyPlanEnabled) {
        setErrorAlert("请先在「设置 → 进阶 → 只读工具」中开启「AI 只读计划」（允许使用 /plan 和 /tools）。");
        return;
      }
      if (!goal.trim()) {
        setErrorAlert("请输入计划目标，例如 /plan 总结已启用的资料");
        return;
      }
      if (goal.length > 2000) {
        setErrorAlert("计划目标超过 2000 字，请缩短后重试");
        return;
      }
      if (!prefs.routingRead.valid) {
        setErrorAlert("模型方案数据损坏，请先检查本机存储。");
        return;
      }
      const storageSnapshot = readToolStorageSnapshot();
      if (storageSnapshot === null) {
        setErrorAlert("无法核对本机设置，请重试。");
        return;
      }
      const snap = {
        storageSnapshot,
        thinkingLevel: prefs.advancedSettings.thinkingLevel,
        modelLabel: runtime.activeModelLabel,
        materialText: materialRead.text,
        factsText: subjectFactsSendText(currentChart, techCompute.effectivePartnerChart),
      };
      const scenario = planScenario(goal.trim());
      if (scenario) {
        const source = buildComplexPlanSource({
          scenario,
          layers: techCompute.techniqueContext?.layers ?? [],
          materials: refs.materials,
          settings: prefs.advancedSettings,
        });
        setPendingPlan({
          goal: goal.trim(),
          rawText,
          plan: createComplexPlan(scenario),
          data: [],
          storageSnapshot,
          archiveVersion: archiveRevision(),
          thinkingLevel: prefs.advancedSettings.thinkingLevel,
          modelLabel: runtime.activeModelLabel,
          materialText: materialRead.text,
          factsText: snap.factsText,
          chatId: runtime.activeChatId,
          complex: { source, choice: defaultPlanChoice(goal.trim(), source), prepared: false, error: "" },
        });
        setErrorAlert("");
        setQuestion("");
        return;
      }
      const controller = new AbortController();
      abortRef.current = controller;
      setPlanBusy(true);
      setErrorAlert("");
      try {
        const finalRoute = customFinalRoute(prefs.routingRead.state.routes.final, runtime.customSelection);
        const raw = await streamChatCompletion({
          mode: runtime.aiMode === "custom" ? "custom" : "server",
          serverModel: runtime.catalog.activeServerModel || undefined,
          customConfig: runtime.aiMode === "custom" ? runtime.customConfig : undefined,
          task: "planner",
          routeOverride: finalRoute,
          sampling: {
            temperature: prefs.advancedSettings.temperature ?? null,
            topP: prefs.advancedSettings.topP ?? null,
            thinkingLevel: prefs.advancedSettings.thinkingLevel,
          },
          messages: buildPlanMessages(goal),
          signal: controller.signal,
          onChunk: () => {},
        });
        if (!isScopeCurrent(snap)) {
          setErrorAlert("规划期间已变化，请重新生成计划。");
          return;
        }
        const plan = parseReadOnlyPlan(raw);
        const data = preparePlanData(plan, planDataSource);
        setPendingPlan({
          goal: goal.trim(),
          rawText,
          plan,
          data,
          storageSnapshot,
          archiveVersion: archiveRevision(),
          thinkingLevel: prefs.advancedSettings.thinkingLevel,
          modelLabel: runtime.activeModelLabel,
          materialText: materialRead.text,
          factsText: snap.factsText,
          chatId: runtime.activeChatId,
        });
        setQuestion("");
      } catch (err) {
        if (!(err instanceof Error && err.name === "AbortError")) {
          setErrorAlert(err instanceof Error ? err.message : "只读计划生成失败");
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setPlanBusy(false);
      }
    },
    [currentChart, isScopeCurrent, materialRead.text, planDataSource, prefs.advancedSettings, prefs.routingRead, refs.materials, runtime, setErrorAlert, setQuestion, techCompute.effectivePartnerChart, techCompute.techniqueContext?.layers],
  );

  const preparePendingComplex = useCallback(async () => {
    if (!pendingPlan?.complex) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setPlanBusy(true);
    try {
      const prepared = await prepareComplexPlan(pendingPlan.plan, pendingPlan.complex.source, pendingPlan.complex.choice, controller.signal);
      setPendingPlan((prev) =>
        prev && prev.complex
          ? { ...prev, plan: prepared.plan, data: prepared.data, complex: { ...prev.complex, prepared: true, error: "" } }
          : prev,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "准备核对数据失败";
      setPendingPlan((prev) => (prev && prev.complex ? { ...prev, complex: { ...prev.complex, prepared: false, error: msg } } : prev));
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setPlanBusy(false);
    }
  }, [pendingPlan]);

  const approvePlan = useCallback(async () => {
    if (!pendingPlan) return;
    if (!isScopeCurrent(pendingPlan) || !prefs.advancedSettings.readOnlyPlanEnabled) {
      setErrorAlert("规划期间已变化，请重新生成计划。");
      setPendingPlan(null);
      return;
    }
    const target = pendingPlan;
    setPendingPlan(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setPlanBusy(true);
    let partialText = "";
    const evidence = createTurnEvidence();
    const entries = target.data.flatMap((d) => evidence.addTool(d.tool, d.label, d.content));
    const messages = addEvidenceGuide(buildPlanExecutionMessages(target.goal, target.plan, target.data), entries);
    evidence.markDispatched(entries);
    const execState: ActivePlanExec = {
      controller,
      userText: planConversationText(target.goal, target.plan),
      getPartial: () => partialText,
      evidence,
      entries,
      finalized: false,
    };
    activeExecRef.current = execState;
    try {
      const output = await streamChatCompletion({
        mode: runtime.aiMode === "custom" ? "custom" : "server",
        serverModel: runtime.catalog.activeServerModel || undefined,
        customConfig: runtime.aiMode === "custom" ? runtime.customConfig : undefined,
        task: "final",
        sampling: {
          temperature: prefs.advancedSettings.temperature ?? null,
          topP: prefs.advancedSettings.topP ?? null,
          thinkingLevel: prefs.advancedSettings.thinkingLevel,
        },
        messages,
        signal: controller.signal,
        onChunk: (delta) => {
          partialText += delta;
        },
      });
      if (!execState.finalized) {
        execState.finalized = true;
        const cited = evidence.finish((output || partialText).trim() || "计划执行完成。");
        appendAssistantSessionTurn(execState.userText, cited.text, false, cited.entries);
        setActionFeedback("已执行只读计划");
      }
    } catch (err) {
      const aborted = controller.signal.aborted || (err instanceof Error && err.name === "AbortError");
      if (aborted) {
        if (!execState.finalized) {
          execState.finalized = true;
          const cited = evidence.finish(partialText.trim() || "计划执行已停止。");
          appendAssistantSessionTurn(execState.userText, cited.text, true, cited.entries);
        }
      } else {
        setErrorAlert(err instanceof Error ? err.message : "计划执行失败");
      }
    } finally {
      if (activeExecRef.current === execState) activeExecRef.current = null;
      if (abortRef.current === controller) abortRef.current = null;
      setPlanBusy(false);
    }
  }, [appendAssistantSessionTurn, isScopeCurrent, pendingPlan, prefs.advancedSettings, runtime, setActionFeedback, setErrorAlert]);

  const startTools = useCallback(
    (goal: string, rawText: string) => {
      if (!prefs.advancedSettings.readOnlyPlanEnabled) {
        setErrorAlert("请先在「设置 → 进阶 → 只读工具」中开启「AI 只读计划」（允许使用 /plan 和 /tools）。");
        return;
      }
      if (!goal.trim()) {
        setErrorAlert("请输入目标问题，例如 /tools 分析已启用的资料");
        return;
      }
      if (!prefs.routingRead.valid) {
        setErrorAlert("模型方案数据损坏，请先检查本机存储。");
        return;
      }
      try {
        validateReadOnlyToolOptions(
          runtime.aiMode,
          {
            temperature: prefs.advancedSettings.temperature ?? null,
            topP: prefs.advancedSettings.topP ?? null,
            thinkingLevel: prefs.advancedSettings.thinkingLevel,
            jsonOutput: prefs.advancedSettings.jsonOutput,
          },
          runtime.customConfig.extraBodyJson,
        );
      } catch (err) {
        setErrorAlert(err instanceof Error ? err.message : "模型设置不适用于只读工具对话。");
        return;
      }
      const storageSnapshot = readToolStorageSnapshot();
      if (storageSnapshot === null) {
        setErrorAlert("无法核对本机设置，请重试。");
        return;
      }
      const owner = scheduledOwner(session ?? null);
      setErrorAlert("");
      setPendingTools({
        goal: goal.trim(),
        rawText,
        source: planDataSource,
        storageSnapshot,
        owner,
        model: runtime.activeModelLabel,
        materialText: materialRead.text,
        factsText: subjectFactsSendText(currentChart, techCompute.effectivePartnerChart),
        thinkingLevel: prefs.advancedSettings.thinkingLevel,
        contextBlocked: techCompute.computing,
        materialBudgetChars: materialRead.budget,
        materialEnabled: materialRead.enabled,
        maxMaterials: materialRead.maxCount,
        reviewToolResults: prefs.advancedSettings.reviewToolResults,
        deniedTools: readDeniedTools(owner),
      });
    },
    [currentChart, materialRead, planDataSource, prefs.advancedSettings, prefs.routingRead.valid, runtime, session, setErrorAlert, techCompute.computing, techCompute.effectivePartnerChart],
  );

  const toolsDialogProps = pendingTools
    ? buildToolsDialogProps({
        pendingTools,
        aiMode: runtime.aiMode === "custom" ? "custom" : "server",
        serverModel: runtime.catalog.activeServerModel,
        customConfig: runtime.customConfig,
        advancedSettings: prefs.advancedSettings,
        isCurrent: () => isScopeCurrent(pendingTools),
        onComplete: (answerText) => {
          appendAssistantSessionTurn(pendingTools.goal, answerText);
          setPendingTools(null);
          setQuestion("");
        },
        onClose: () => setPendingTools(null),
      })
    : null;

  const abortPlan = useCallback(() => {
    const exec = activeExecRef.current;
    if (exec && !exec.finalized) {
      exec.finalized = true;
      const cited = exec.evidence.finish(exec.getPartial().trim() || "计划执行已停止。");
      appendAssistantSessionTurn(exec.userText, cited.text, true, cited.entries);
    }
    abortRef.current?.abort();
  }, [appendAssistantSessionTurn]);

  const complexPlanProps = pendingPlan?.complex
    ? {
        materials: refs.materials,
        choice: pendingPlan.complex.choice,
        prepared: pendingPlan.complex.prepared,
        error: pendingPlan.complex.error,
        onChangePlan: (nextPlan: ReadOnlyPlan) =>
          setPendingPlan((prev) => (prev?.complex ? { ...prev, plan: nextPlan, data: [], complex: { ...prev.complex, prepared: false, error: "" } } : prev)),
        onChangeChoice: (nextChoice: ComplexPlanChoice) =>
          setPendingPlan((prev) => (prev?.complex ? { ...prev, data: [], complex: { ...prev.complex, choice: nextChoice, prepared: false, error: "" } } : prev)),
        onPrepare: () => void preparePendingComplex(),
      }
    : null;

  return {
    pendingPlan,
    complexPlanProps,
    planBusy,
    startPlan,
    approvePlan,
    cancelPlan: () => setPendingPlan(null),
    abortPlan,
    startTools,
    toolsDialogProps,
  };
}
