import { archiveRevision } from "../../archive/archiveRevision";
import { buildPlanMessages, parseReadOnlyPlan, preparePlanData } from "../actionPlan";
import { createAiWorkspaceId } from "../aiWorkspaceStore";
import { prepareAnnualContext } from "../annualContext";
import { BUILTIN_ANNUAL_FORMAT } from "../commands";
import { createComplexPlan, planScenario } from "../complexPlan";
import { mountBudgetForModel } from "../mountBudget";
import { readToolStorageSnapshot } from "../oracle/aiPanelHelpers";
import { streamAiText } from "../piTextCompletion";
import { runUtilityTask } from "../utilityTasks";
import type { UseAiStreamTurnDeps } from "./turnTypes";

/**
 * Executes `/plan <goal>`: handles both structured complex plans and LLM planner drafts.
 */
export async function runReadOnlyPlan(deps: UseAiStreamTurnDeps, goal: string, rawText: string): Promise<void> {
  const {
    activeChart,
    partnerChart,
    aiMode,
    activeServerModel,
    customConfig,
    modelRouting,
    configuredFinalRoute,
    modelLabel,
    contextModel,
    advancedSettings,
    safePlanSettings,
    mountedReferences,
    planDataSource,
    planSignature,
    planAuthority,
    contextBlocked,
    getOrchestrationSelection,
    planScopeCurrent,
    setPendingPlan,
    setQuestion,
    setIsStreaming,
    streamAbortRef,
    setError,
    isCurrent,
  } = deps;

  if (!goal.trim()) {
    setError("请输入计划目标，例如 /plan 总结已启用的资料");
    return;
  }
  if (goal.length > 2000) {
    setError("计划目标超过 2000 字，请缩短后重试");
    return;
  }
  if (!modelRouting.valid) {
    setError("模型方案数据损坏，请先检查本机存储。");
    return;
  }
  const storageSnapshot = readToolStorageSnapshot();
  if (storageSnapshot === null) {
    setError("无法核对本机设置，请重新打开问策。");
    return;
  }
  const scope = {
    signature: planSignature,
    authority: planAuthority,
    storageSnapshot,
    archiveVersion: archiveRevision(),
    model: modelLabel("final"),
    route: aiMode === "custom" ? configuredFinalRoute : undefined,
  };
  const scenario = planScenario(goal);
  if (scenario) {
    if (scenario === "pair" && (!activeChart || !partnerChart)) {
      setError("请先挂载合盘双方的命盘。");
      return;
    }
    if (scenario !== "election" && (!safePlanSettings.sourceContextInjectionEnabled || contextBlocked)) {
      setError("请开启技法上下文注入并等待所选盘面计算完成。");
      return;
    }
    const candidates =
      safePlanSettings.sourceContextInjectionEnabled && !contextBlocked ? getOrchestrationSelection().candidates : [];
    if (scenario !== "election" && !candidates.length) {
      setError("当前没有可用的所选技法结果。");
      return;
    }
    setPendingPlan({
      ...scope,
      goal: goal.trim(),
      plan: createComplexPlan(scenario),
      data: [],
      complex: {
        scenario,
        techniques: candidates.map((item) => ({ key: item.key, title: item.label, content: item.context })),
        materials: safePlanSettings.materialInjectionEnabled
          ? mountedReferences.materials.filter((item) => item.enabled && item.content.trim())
          : [],
        chartBudget: Math.min(40_000, safePlanSettings.mountBudgetChars ?? mountBudgetForModel(contextModel)),
        materialBudget: Math.min(20_000, safePlanSettings.materialBudgetChars),
        materialLimit: safePlanSettings.maxMaterialsPerSend,
      },
    });
    setQuestion((value) => (value === rawText ? "" : value));
    return;
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 60000);
  streamAbortRef.current = controller;
  setIsStreaming(true);
  setPendingPlan(null);
  setError("");
  try {
    const output = await streamAiText({
      mode: aiMode,
      serverModel: activeServerModel || undefined,
      customConfig: aiMode === "custom" ? customConfig : undefined,
      task: "planner",
      routeOverride: aiMode === "custom" ? { ...modelRouting.state.routes.planner } : undefined,
      sampling: { temperature: null, topP: null, thinkingLevel: advancedSettings.thinkingLevel },
      messages: buildPlanMessages(goal),
      signal: controller.signal,
      onChunk: () => {},
    });
    if (!isCurrent() || controller.signal.aborted || streamAbortRef.current !== controller) return;
    if (!planScopeCurrent(scope)) throw Error("命盘、资料、模型或会话在规划期间已变化，请重新生成计划。");
    const plan = parseReadOnlyPlan(output);
    if (contextBlocked && plan.steps.some((step) => step.tool === "get_current_context")) {
      throw Error("所选技法仍在计算，请等待结果就绪后重新生成计划。");
    }
    const data = preparePlanData(plan, planDataSource);
    setPendingPlan({ ...scope, goal: goal.trim(), plan, data });
    setQuestion((value) => (value === rawText ? "" : value));
  } catch (error) {
    if (isCurrent() && streamAbortRef.current === controller && (!controller.signal.aborted || timedOut)) {
      setError(timedOut ? "计划生成超时，请重试。" : error instanceof Error ? error.message : "计划生成失败，请重试。");
    }
  } finally {
    window.clearTimeout(timer);
    if (streamAbortRef.current === controller) {
      streamAbortRef.current = null;
      if (isCurrent()) setIsStreaming(false);
    }
  }
}

/**
 * Executes `/compact` and `/init` utility model tasks.
 */
export async function runUtilityCommand(
  deps: UseAiStreamTurnDeps,
  commandName: "compact" | "init",
  argsText: string,
  customPrompt?: string,
): Promise<void> {
  const {
    aiMode,
    activeServerModel,
    customConfig,
    modelLabel,
    advancedSettings,
    chatMessages,
    conversationMessages,
    validCompact,
    setCompact,
    activeChatId,
    selectChatId,
    persistConversation,
    setIsStreaming,
    streamAbortRef,
    setError,
    setShowConversationStatus,
    setInitDraft,
    setWorkspaceTab,
    setQuestion,
    isCurrent,
  } = deps;

  setIsStreaming(true);
  const controller = new AbortController();
  streamAbortRef.current = controller;
  const utilityModel = modelLabel("utility");
  try {
    const output = await runUtilityTask(commandName, {
      messages: commandName === "compact" ? conversationMessages : chatMessages,
      config: customConfig,
      mode: aiMode === "server" ? "server" : "custom",
      serverModel: activeServerModel || undefined,
      instruction: argsText,
      previousSummary: commandName === "compact" ? validCompact?.summary : undefined,
      thinkingLevel: advancedSettings.thinkingLevel,
      signal: controller.signal,
    });
    if (!isCurrent() || controller.signal.aborted) return;
    if (commandName === "compact") {
      const lastMessage = chatMessages.at(-1);
      if (!lastMessage) return;
      const next = {
        summary: output,
        throughId: lastMessage.id,
        coveredCount: chatMessages.length,
        model: utilityModel,
        createdAt: Date.now(),
      };
      const conversationId = activeChatId || createAiWorkspaceId("conversation");
      if (!activeChatId) selectChatId(conversationId);
      setCompact(next);
      persistConversation(conversationId, chatMessages, next);
      setShowConversationStatus(true);
    } else {
      setInitDraft(output);
      setWorkspaceTab("advanced");
    }
    if (customPrompt === undefined) setQuestion("");
  } catch (error) {
    if (isCurrent() && !controller.signal.aborted) {
      setError(error instanceof Error ? error.message : "辅助调用失败，原会话已保留");
    }
  } finally {
    if (streamAbortRef.current === controller) {
      streamAbortRef.current = null;
      if (isCurrent()) setIsStreaming(false);
    }
  }
}
