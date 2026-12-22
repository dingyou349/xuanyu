import { navigateAppPath } from "../../routes/router";
import { getSessionGeneration } from "../../api";
import { getStoredAiMode, getStoredCustomConfig, resolveDefaultAiMode } from "../../aiModelService";
import { SUPPORTED_TECHNIQUES } from "../../aiTechniqueContext";
import { planComparison } from "../aiComparison";
import { mainlineMessages } from "../aiReview";
import { buildMaterialContext } from "../aiSendContext";
import { loadAdvancedSettings, loadBundles, loadMaterials, loadTemplates } from "../aiWorkspaceStore";
import { commandAvailability, findCommand, type parseSlashInput } from "../commandSupport";
import { resolveZeriSubTab } from "../commands";
import { applyModelProfile, clearActiveModelProfile, readModelRouting } from "../modelRouting";
import { resolveMountReferences } from "../mountReferences";
import { readToolStorageSnapshot } from "../oracle/aiPanelHelpers";
import { validateReadOnlyToolOptions } from "../readOnlyTools";
import { scheduledOwner } from "../scheduledTaskRuntime";
import { renderSkill, skillDirective, validateSkillPack } from "../skillPacks";
import { canonicalSourceValue } from "../sourceIdentity";
import { subjectFactsSendText } from "../subjectFacts";
import { readDeniedTools } from "../taskSchedule";
import { runAnnualCommand, runPairCommand } from "./turnAnnualPairCommands";
import { runReadOnlyPlan, runUtilityCommand } from "./turnCommands";
import type { UseAiStreamTurnDeps } from "./turnTypes";

export type ParsedSlashInput = NonNullable<ReturnType<typeof parseSlashInput>>;

/**
 * Pure/adapter slash-command router for AI workspace commands.
 * Returns `"handled"` when the command completed its own action or reported an error,
 * or `"continue-brief"` when the command is a brief prompt shortcut that continues into chat streaming.
 */
export async function dispatchSlashCommand(
  deps: UseAiStreamTurnDeps,
  parsed: ParsedSlashInput,
  rawText: string,
  customPrompt?: string,
): Promise<"handled" | "continue-brief"> {
  const {
    session,
    activeChart,
    partnerChart,
    aiMode,
    customConfig,
    modelRouting,
    configuredFinalRoute,
    modelLabel,
    chatSampling,
    safePlanSettings,
    comparisonSettings,
    comparisonSignature,
    setSelectedTechniques,
    factsText,
    mountReferenceIds,
    planDataSource,
    planMaterial,
    toolsSignature,
    commandContext,
    contextBlocked,
    setAnnualTurn,
    skillSource,
    setPendingSkill,
    setPendingComparison,
    setPendingOrchestration,
    setPendingTools,
    getOrchestrationSelection,
    orchestrationSignature,
    setQuestion,
    chatMessages,
    conversationMessages,
    activeChatIdRef,
    setError,
    setModelRouteNotice,
    setCommandHelp,
    setShowConversationStatus,
    setIsDoctorOpen,
    setIsTaskCenterOpen,
    setGoalCommand,
    setIsResumeOpen,
    setSideQuestion,
    setWorkspaceTab,
    reviewAnswer,
    branchConversation,
  } = deps;

  const command = findCommand(parsed.name, commandContext.skills);
  const hasAnnualMention = command?.name === "流年" && /@\[(?:命盘|命盤):/.test(parsed.argsText);
  const state = commandAvailability(
    command,
    command?.name === "compact"
      ? { ...commandContext, messageCount: conversationMessages.length }
      : hasAnnualMention
        ? { ...commandContext, hasChart: true }
        : commandContext,
  );
  if (!state.available || !command) {
    setError(!state.available ? state.why : "未知指令");
    return "handled";
  }

  setError("");
  setPendingComparison(null);
  setPendingOrchestration(null);
  if (command.kind !== "skill") setPendingSkill(null);

  if (command.kind === "skill") {
    const pack = commandContext.skills.find((item) => item.id === command.bundleId);
    if (!pack) {
      setError("技能已不存在，请重新选择");
      return "handled";
    }
    const skillIssue = validateSkillPack(
      pack,
      commandContext.skills,
      new Set(SUPPORTED_TECHNIQUES.map((item) => item.key)),
    );
    if (skillIssue) {
      setError(skillIssue);
      return "handled";
    }
    const prompt = renderSkill(pack, parsed.argsText, activeChart?.name || "", partnerChart?.name || "");
    if (!prompt) {
      setError("技能展开后的问题为空，请填写参数");
      return "handled";
    }
    if (prompt.length > 2000) {
      setError("技能展开后的问题超过 2000 字，请缩短后重试");
      return "handled";
    }
    if (pack.skill.techniqueKeys.length) setSelectedTechniques(pack.skill.techniqueKeys);
    setPendingSkill({ name: pack.name, text: skillDirective(pack), source: skillSource });
    setQuestion(prompt);
    setWorkspaceTab("chat");
    return "handled";
  }

  if (command.name === "help") {
    setCommandHelp(parsed.argsText);
    setQuestion("");
    return "handled";
  }
  if (command.name === "status") {
    setShowConversationStatus(true);
    setQuestion("");
    return "handled";
  }
  if (command.name === "doctor") {
    setIsDoctorOpen(true);
    setQuestion("");
    return "handled";
  }
  if (command.name === "plan") {
    await runReadOnlyPlan(deps, parsed.argsText, rawText);
    return "handled";
  }
  if (command.name === "tools") {
    const goal = parsed.argsText.trim();
    if (!goal || goal.length > 2000) {
      setError("请输入 1 至 2000 字的只读工具目标。");
      return "handled";
    }
    if (!modelRouting.valid) {
      setError("模型方案数据损坏，请先检查本机存储。");
      return "handled";
    }
    try {
      validateReadOnlyToolOptions(aiMode, chatSampling, customConfig.extraBodyJson);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "模型设置不适用于只读工具对话。");
      return "handled";
    }
    const storageSnapshot = readToolStorageSnapshot();
    const latestRoutes = readModelRouting();
    const storedMaterial = buildMaterialContext(
      resolveMountReferences(mountReferenceIds, loadMaterials(), loadBundles(), loadTemplates()).materials,
      {
        enabled: safePlanSettings.materialInjectionEnabled,
        budgetChars: safePlanSettings.materialBudgetChars,
        maxMaterials: safePlanSettings.maxMaterialsPerSend,
      },
    );
    if (
      storageSnapshot === null ||
      getStoredAiMode(resolveDefaultAiMode(Boolean(session))) !== aiMode ||
      canonicalSourceValue(loadAdvancedSettings()) !== canonicalSourceValue(safePlanSettings) ||
      storedMaterial.text !== planMaterial.text ||
      subjectFactsSendText(activeChart, partnerChart) !== factsText ||
      (aiMode === "custom" &&
        (canonicalSourceValue(getStoredCustomConfig()) !== canonicalSourceValue(customConfig) ||
          !latestRoutes.valid ||
          canonicalSourceValue(latestRoutes.state.routes) !== canonicalSourceValue(modelRouting.state.routes)))
    ) {
      setError("本机资料或模型设置已变化，请刷新或重新检查设置后再试。");
      return "handled";
    }
    const toolOwner = scheduledOwner(session);
    setError("");
    setPendingTools({
      goal,
      raw: rawText,
      source: { ...planDataSource, records: planDataSource.records.map((item) => ({ ...item })) },
      signature: toolsSignature,
      storageSnapshot,
      owner: toolOwner,
      generation: getSessionGeneration(),
      deniedTools: readDeniedTools(toolOwner),
      model: modelLabel("final"),
      mode: aiMode,
      config: { ...customConfig, utility: customConfig.utility ? { ...customConfig.utility } : undefined },
      sampling: { ...chatSampling, stopSequences: [...(chatSampling.stopSequences ?? [])] },
      route: aiMode === "custom" ? configuredFinalRoute : undefined,
      contextBlocked,
      materialOptions: {
        enabled: safePlanSettings.materialInjectionEnabled,
        budgetChars: safePlanSettings.materialBudgetChars,
        maxMaterials: safePlanSettings.maxMaterialsPerSend,
      },
    });
    return "handled";
  }
  if (command.name === "任务") {
    setGoalCommand(null);
    setIsTaskCenterOpen(true);
    setQuestion("");
    return "handled";
  }
  if (command.name === "goal") {
    setGoalCommand({ text: parsed.argsText, raw: rawText, chatId: activeChatIdRef.current });
    setIsTaskCenterOpen(true);
    return "handled";
  }
  if (command.name === "profile") {
    try {
      const read = readModelRouting();
      if (!read.valid) throw Error("模型方案数据损坏，原数据已保留。");
      const name = parsed.argsText.trim();
      const names = Object.keys(read.state.profiles);
      if (!name) {
        setModelRouteNotice(
          names.length
            ? `模型方案：${names.map((item) => (item === read.state.active ? `[${item}]` : item)).join(" · ")}`
            : "尚无方案，可在进阶的按任务用模型中另存。",
        );
      } else if (name === "现状" || name === "none") {
        clearActiveModelProfile();
        setModelRouteNotice("已退出方案标记，当前路由不变。");
      } else {
        if (!applyModelProfile(name)) throw Error(`没有叫「${name}」的模型方案。`);
        setModelRouteNotice(`已切换到方案「${name}」。`);
      }
      setQuestion("");
    } catch (error) {
      setError(error instanceof Error ? error.message : "模型方案切换失败");
    }
    return "handled";
  }
  if (command.name === "fork") {
    const lastMessage = chatMessages.at(-1);
    if (!lastMessage) {
      setError("还没有可分叉的消息");
      return "handled";
    }
    branchConversation(lastMessage.id);
    return "handled";
  }
  if (command.name === "resume") {
    setIsResumeOpen(true);
    setQuestion("");
    return "handled";
  }
  if (command.name === "side") {
    setSideQuestion(parsed.argsText);
    setQuestion("");
    return "handled";
  }
  if (command.name === "流年") {
    await runAnnualCommand(deps, rawText, parsed.argsText);
    return "handled";
  }
  if (command.name === "合盘") {
    await runPairCommand(deps, rawText, parsed.argsText);
    return "handled";
  }
  if (command.name === "审阅") {
    const latest = mainlineMessages(chatMessages).findLast((item) => item.role === "assistant" && item.content.trim());
    if (!latest) {
      setError("还没有可审阅的回答");
      return "handled";
    }
    if (reviewAnswer(latest.id)) setQuestion("");
    return "handled";
  }
  if (command.name === "多模型") {
    if (!parsed.argsText) {
      setError("请输入要对比的问题，例如 /多模型 这个问题");
      return "handled";
    }
    if (parsed.argsText.length > 2000) {
      setError("对比问题超过 2000 字，请缩短后重试");
      return "handled";
    }
    try {
      const model = modelLabel("final");
      const plans = planComparison(comparisonSettings, aiMode, model);
      setPendingComparison({ plans, signature: comparisonSignature });
      setPendingSkill(null);
      setQuestion(parsed.argsText);
      setWorkspaceTab("chat");
    } catch (error) {
      setError(error instanceof Error ? error.message : "对比设置不可用，请检查进阶设置");
    }
    return "handled";
  }
  if (command.name === "编排") {
    if (!parsed.argsText) {
      setError("请输入要分析的问题，例如 /编排 这个问题");
      return "handled";
    }
    if (parsed.argsText.length > 2000) {
      setError("问题超过 2000 字，请缩短后重试");
      return "handled";
    }
    try {
      if (!modelRouting.valid) throw Error("模型方案数据损坏，请先检查本机存储。");
      const selection = getOrchestrationSelection();
      if (!selection.candidates.length) {
        throw Error("所选技法尚无属于当前命盘的真实结果，请先排盘或调整技法。");
      }
      setPendingOrchestration({ ...selection, signature: orchestrationSignature(selection) });
      setPendingSkill(null);
      setAnnualTurn(null);
      setQuestion(parsed.argsText);
      setWorkspaceTab("chat");
    } catch (error) {
      setError(error instanceof Error ? error.message : "无法准备多技法分工");
    }
    return "handled";
  }
  if (command.name === "命主") {
    document.querySelector('[aria-label="命主实况按盘发送"]')?.scrollIntoView?.({ block: "center" });
    setQuestion("");
    return "handled";
  }
  if (command.name === "择日") {
    const tab = resolveZeriSubTab(parsed.argsText);
    if (parsed.argsText && !tab) {
      setError("未识别择日技法，输入 /择日 后选择参数");
      return "handled";
    }
    navigateAppPath(`/chart/input/zeri/${tab || "tianxing"}`);
    setQuestion("");
    return "handled";
  }
  if (command.name === "compact" || command.name === "init") {
    await runUtilityCommand(deps, command.name, parsed.argsText, customPrompt);
    return "handled";
  }

  return "continue-brief";
}
