import { parseAnnualCommandArgs } from "../annualCommand";
import { parseAnnualYear, prepareAnnualContext } from "../annualContext";
import {
  BUILTIN_ANNUAL_FORMAT,
  BUILTIN_PAIR_FORMAT,
  buildBuiltinAnnualPrompt,
  buildBuiltinPairPrompt,
} from "../commands";
import { pairComputationSignature } from "../pairContext";
import {
  assertDistinctPair,
  currentSourceIdentity,
  loadPairSource,
  pairOptionIsSelf,
  resolvePairSource,
} from "../pairSources";
import { withRelocationSessionTarget } from "../relocationSessionTarget";
import type { UseAiStreamTurnDeps } from "./turnTypes";

/**
 * Executes `/流年 <year> [@命盘]`.
 */
export async function runAnnualCommand(deps: UseAiStreamTurnDeps, rawText: string, argsText: string): Promise<void> {
  const {
    currentChart,
    activeChart,
    partnerChart,
    setActiveChart,
    setPartnerChart,
    requiredSourceSignature,
    advancedSettings,
    pairChoices,
    pairLatest,
    annualEpoch,
    annualLookup,
    setAnnualLoading,
    setAnnualTurn,
    skillSource,
    skillSourceFor,
    setPendingSkill,
    setQuestion,
    setWorkspaceTab,
    activeChatIdRef,
    setError,
    isCurrent,
  } = deps;

  if (!advancedSettings.sourceContextInjectionEnabled) {
    setError("请先在进阶设置开启命盘与技法上下文，再使用流年。");
    return;
  }
  let year: number;
  let option: ReturnType<typeof resolvePairSource> | null = null;
  try {
    const args = parseAnnualCommandArgs(argsText);
    year = parseAnnualYear(args.yearText);
    if (args.mention) {
      option = resolvePairSource(
        args.mention,
        pairChoices.filter((item) => item.recordType !== "case"),
      );
      if (requiredSourceSignature !== undefined && !pairOptionIsSelf(option, activeChart, currentChart)) {
        throw Error("当前星运盘已锁定，无法切换本人命盘。");
      }
    }
  } catch (error) {
    setError(error instanceof Error ? error.message : "年份或命盘引用无效");
    return;
  }
  const token = ++annualEpoch.current;
  const controller = new AbortController();
  const initial = { question: rawText, source: skillSource, chatId: activeChatIdRef.current, controller };
  annualLookup.current = initial;
  setAnnualLoading(true);
  try {
    const target =
      option && !pairOptionIsSelf(option, activeChart, currentChart)
        ? await loadPairSource(option.key, currentChart)
        : activeChart;
    let latest = pairLatest.current;
    if (
      !isCurrent() ||
      controller.signal.aborted ||
      token !== annualEpoch.current ||
      latest.question !== initial.question ||
      latest.source !== initial.source ||
      activeChatIdRef.current !== initial.chatId
    ) {
      return;
    }
    if (!target?.params?.date || target.recordType === "case") {
      throw Error("请先挂载包含完整出生信息的本人命盘。");
    }
    const result = await prepareAnnualContext(target, year, controller.signal);
    latest = pairLatest.current;
    if (
      !isCurrent() ||
      controller.signal.aborted ||
      token !== annualEpoch.current ||
      latest.question !== initial.question ||
      latest.source !== initial.source ||
      activeChatIdRef.current !== initial.chatId
    ) {
      return;
    }
    if (!result.readyYears) {
      throw Error(`没有可用的目标年流年结果（${year}），请检查年份或命盘计算范围。`);
    }
    const nextPartner =
      option && partnerChart && pairOptionIsSelf(option, partnerChart, currentChart) ? null : partnerChart;
    const source = skillSourceFor(target, nextPartner);
    const prompt = buildBuiltinAnnualPrompt(target.name, year);
    if (target !== activeChart) setActiveChart(target);
    if (nextPartner !== partnerChart) setPartnerChart(nextPartner);
    setPendingSkill({ name: "流年", text: BUILTIN_ANNUAL_FORMAT, source });
    setQuestion(prompt);
    setWorkspaceTab("chat");
    setAnnualTurn({ token, prompt, source, chatId: initial.chatId, text: result.text, year, auto: true });
  } catch (error) {
    if (isCurrent() && !controller.signal.aborted && token === annualEpoch.current) {
      setError(error instanceof Error ? error.message : "流年计算失败，请重试。");
    }
  } finally {
    if (token === annualEpoch.current) {
      annualLookup.current = null;
      if (isCurrent()) setAnnualLoading(false);
    }
  }
}

/**
 * Executes `/合盘 [对方]`.
 */
export async function runPairCommand(deps: UseAiStreamTurnDeps, rawText: string, argsText: string): Promise<void> {
  const {
    currentChart,
    activeChart,
    partnerChart,
    setPartnerChart,
    calculationSelf,
    advancedSettings,
    selectedTechniques,
    techniqueSelection,
    pairCandidates,
    relocationSelections,
    setPairCommandLoading,
    setPendingPairCommand,
    pairCommandEpoch,
    pairLookup,
    pairLatest,
    skillSource,
    skillSourceFor,
    setPendingSkill,
    setQuestion,
    setWorkspaceTab,
    activeChatIdRef,
    setError,
    isCurrent,
  } = deps;

  if (!advancedSettings.sourceContextInjectionEnabled) {
    setError("请先在进阶设置开启命盘与技法上下文，再使用合盘。");
    return;
  }
  if (!argsText && !partnerChart) {
    setError("请写对方名字，或先在双盘挂载中选择对方。");
    return;
  }
  const token = ++pairCommandEpoch.current;
  const initial = {
    question: rawText,
    source: skillSource,
    techniques: techniqueSelection,
    chatId: activeChatIdRef.current,
  };
  pairLookup.current = initial;
  setPairCommandLoading(true);
  try {
    const other = argsText
      ? await loadPairSource(resolvePairSource(argsText, pairCandidates).key, currentChart)
      : partnerChart;
    assertDistinctPair(activeChart, other);
    const latest = pairLatest.current;
    if (
      !isCurrent() ||
      token !== pairCommandEpoch.current ||
      latest.question !== initial.question ||
      latest.source !== initial.source ||
      latest.techniques !== initial.techniques ||
      activeChatIdRef.current !== initial.chatId
    ) {
      return;
    }
    const prompt = buildBuiltinPairPrompt(activeChart?.name ?? "", other.name);
    const source = skillSourceFor(activeChart, other);
    setPartnerChart(other);
    setPendingSkill({ name: "合盘", text: BUILTIN_PAIR_FORMAT, source });
    const otherSelection =
      relocationSelections.partner?.owner === currentSourceIdentity(other) ? relocationSelections.partner : undefined;
    const calculationOther = otherSelection ? withRelocationSessionTarget(other, otherSelection.target) : other;
    setQuestion(prompt);
    setWorkspaceTab("chat");
    setPendingPairCommand({
      token,
      prompt,
      source,
      signature: pairComputationSignature(calculationSelf, calculationOther, selectedTechniques),
      chatId: initial.chatId,
    });
  } catch (error) {
    if (isCurrent() && token === pairCommandEpoch.current) {
      setError(error instanceof Error ? error.message : "对方命盘加载失败，请重试");
    }
  } finally {
    if (token === pairCommandEpoch.current) {
      pairLookup.current = null;
      if (isCurrent()) setPairCommandLoading(false);
    }
  }
}
