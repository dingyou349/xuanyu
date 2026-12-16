import type { Chart } from "../../types";
import { parseAnnualCommandArgs } from "../annualCommand";
import { parseAnnualYear, prepareAnnualContext } from "../annualContext";
import {
  BUILTIN_ANNUAL_FORMAT,
  BUILTIN_PAIR_FORMAT,
  buildBuiltinAnnualPrompt,
  buildBuiltinPairPrompt,
} from "../commands";
import { preparePairTechniqueResults } from "../pairComputation";
import { buildPairTechniqueContext } from "../pairContext";
import {
  assertDistinctPair,
  loadPairSource,
  pairOptionIsSelf,
  resolvePairSource,
  type PairSourceOption,
} from "../pairSources";

export interface ResolvedCommandTurn {
  query: string;
  overrideChartContextText: string;
  subjectName: string;
  partnerName?: string;
  feedback?: string;
}

export async function executeAnnualSlashCommand(params: {
  raw: string;
  argsText: string;
  sourceContextEnabled: boolean;
  requiredSourceSignature?: string;
  currentChart: Chart | null | undefined;
  activeSelfChart: Chart | null | undefined;
  partnerChart: Chart | null | undefined;
  choices: PairSourceOption[];
  isStillCurrent: () => boolean;
  onSelectSelfChart: (chart: Chart) => void;
  onClearPartner: () => void;
}): Promise<{ kind: "ok"; turn: ResolvedCommandTurn } | { kind: "aborted" } | { kind: "error"; message: string }> {
  const {
    argsText,
    sourceContextEnabled,
    requiredSourceSignature,
    currentChart,
    activeSelfChart,
    partnerChart,
    choices,
    isStillCurrent,
    onSelectSelfChart,
    onClearPartner,
  } = params;

  if (!sourceContextEnabled) {
    return { kind: "error", message: "请先在设置中开启命盘与技法上下文，再使用流年。" };
  }

  let year: number;
  let option: ReturnType<typeof resolvePairSource> | null = null;
  try {
    const args = parseAnnualCommandArgs(argsText);
    year = parseAnnualYear(args.yearText);
    if (args.mention) {
      option = resolvePairSource(
        args.mention,
        choices.filter((item) => item.recordType !== "case"),
      );
      if (requiredSourceSignature !== undefined && !pairOptionIsSelf(option, activeSelfChart, currentChart)) {
        throw Error("当前星运盘已锁定，无法切换本人命盘。");
      }
    }
  } catch (err) {
    return { kind: "error", message: err instanceof Error ? err.message : "请输入有效的四位年份，如 /流年 2027" };
  }

  const controller = new AbortController();
  try {
    const target =
      option && !pairOptionIsSelf(option, activeSelfChart, currentChart)
        ? await loadPairSource(option.key, currentChart)
        : activeSelfChart ?? currentChart ?? null;
    if (!isStillCurrent()) {
      controller.abort();
      return { kind: "aborted" };
    }
    if (!target?.params?.date || target.recordType === "case") {
      return { kind: "error", message: "请先挂载包含完整出生信息的本人命盘。" };
    }

    const result = await prepareAnnualContext(target, year, controller.signal);
    if (!isStillCurrent()) {
      controller.abort();
      return { kind: "aborted" };
    }
    if (!result || result.readyYears <= 0) {
      return { kind: "error", message: `目标年 ${year} 没有可用的目标年流年实算结果，未发送。` };
    }

    if (option && !pairOptionIsSelf(option, activeSelfChart, currentChart)) {
      onSelectSelfChart(target);
      if (partnerChart && (partnerChart === target || (partnerChart.id && partnerChart.id === target.id))) {
        onClearPartner();
      }
    }

    return {
      kind: "ok",
      turn: {
        query: `${buildBuiltinAnnualPrompt(target.name || "当前命盘", year)}\n${BUILTIN_ANNUAL_FORMAT}`,
        overrideChartContextText: result.text,
        subjectName: target.name || "本人",
        feedback: `本轮关联：本人 ${target.name || "本人"}`,
      },
    };
  } catch (err) {
    if (!isStillCurrent()) return { kind: "aborted" };
    return { kind: "error", message: err instanceof Error ? err.message : "流年计算失败" };
  }
}

export async function executePairSlashCommand(params: {
  argsText: string;
  sourceContextEnabled: boolean;
  currentChart: Chart | null | undefined;
  activeSelfChart: Chart | null | undefined;
  partnerChart: Chart | null | undefined;
  choices: PairSourceOption[];
  effectiveKeys: string[];
  isStillCurrent: () => boolean;
  onSelectPartnerChart: (chart: Chart) => void;
}): Promise<
  | { kind: "ok"; turn: ResolvedCommandTurn }
  | { kind: "aborted" }
  | { kind: "error"; message: string; draftQuery?: string; isPairComputeError?: boolean }
> {
  const {
    argsText,
    sourceContextEnabled,
    currentChart,
    activeSelfChart,
    partnerChart,
    choices,
    effectiveKeys,
    isStillCurrent,
    onSelectPartnerChart,
  } = params;

  if (!sourceContextEnabled) {
    return { kind: "error", message: "请先在设置中开启命盘与技法上下文，再使用合盘。" };
  }
  const selfChart = activeSelfChart ?? currentChart ?? null;
  if (!selfChart?.params?.date || selfChart.recordType === "case") {
    return { kind: "error", message: "请先挂载本人命盘后再进行合盘。" };
  }

  const controller = new AbortController();
  let targetPartner: Chart | null = null;
  try {
    if (!argsText.trim()) {
      if (!partnerChart) {
        return { kind: "error", message: "写上对方的名字，例：/合盘 李四（或先选好合盘对方）" };
      }
      targetPartner = partnerChart;
    } else {
      const option = resolvePairSource(
        argsText,
        choices.filter((item) => item.recordType !== "case" && !pairOptionIsSelf(item, selfChart, currentChart)),
      );
      targetPartner = await loadPairSource(option.key, currentChart);
      if (!isStillCurrent()) {
        controller.abort();
        return { kind: "aborted" };
      }
      assertDistinctPair(selfChart, targetPartner);
      onSelectPartnerChart(targetPartner);
    }

    const computed = await preparePairTechniqueResults(selfChart, targetPartner, effectiveKeys, {
      signal: controller.signal,
    });
    if (!isStillCurrent()) {
      controller.abort();
      return { kind: "aborted" };
    }

    const pairCtx = buildPairTechniqueContext(selfChart, targetPartner, effectiveKeys, { computed });
    return {
      kind: "ok",
      turn: {
        query: `${buildBuiltinPairPrompt(selfChart.name || "本人", targetPartner.name || "对方")}\n${BUILTIN_PAIR_FORMAT}`,
        overrideChartContextText: pairCtx.fullText,
        subjectName: selfChart.name || "本人",
        partnerName: targetPartner.name || "对方",
      },
    };
  } catch (err) {
    if (!isStillCurrent()) return { kind: "aborted" };
    const msg = err instanceof Error ? err.message : "合盘读取或计算失败";
    if (targetPartner) {
      return {
        kind: "error",
        message: `双盘计算失败：${msg}`,
        draftQuery: `${buildBuiltinPairPrompt(selfChart.name || "本人", targetPartner.name || "对方")}\n${BUILTIN_PAIR_FORMAT}`,
        isPairComputeError: true,
      };
    }
    return { kind: "error", message: msg };
  }
}
