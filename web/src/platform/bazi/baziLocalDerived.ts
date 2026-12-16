/**
 * 八字「桌面端前端派生段」补齐（对齐星阙桌面端）。
 *
 * 原则：
 *  - **只补核心缺失的派生字段**，绝不覆盖核心的四柱 / 农历 / 大运等权威字段；
 *  - 本地引擎与核心四柱不一致时**拒绝合并**（fail closed，并在 provenance 记录原因）；
 *  - 合并后写入 `bazi.localDerived` 标注来源与字段，便于 AI 快照/审计区分。
 */
import { computeBazi } from "../offline/offlineBazi";

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : null;
}

/** 需要补齐的派生字段（核心不提供；桌面端由前端计算）。 */
const BAZI_LOCAL_DERIVED_FIELDS = ["wuxing", "wuxingStat", "geju", "yongshen", "gejuYongShen", "fenYe", "mangpai", "dayun"] as const;

export interface BaziLocalDerivedProvenance {
  source: "original-offline-engine";
  engine: "platform/offline/offlineBazi.computeBazi";
  fields: string[];
  skipped?: "pillar-mismatch" | "local-engine-failed" | "no-core-result";
  note: string;
}

function pillarToken(pillar: unknown): string {
  const p = asRecord(pillar);
  if (!p) return "";
  const stemObj = asRecord(p.stem);
  const branchObj = asRecord(p.branch);
  const stem = stemObj?.cell ?? p.stem ?? "";
  const branch = branchObj?.cell ?? p.branch ?? "";
  return `${String(stem)}${String(branch)}`;
}

/** 提取四柱 token（年/月/日/时）。 */
function pillarTokens(bazi: UnknownRecord): string[] {
  const fc = asRecord(bazi.fourColumns);
  if (!fc) return [];
  return ["year", "month", "day", "time"].map((key) => pillarToken(fc[key]));
}

/**
 * 给后端核心八字结果补齐桌面端前端的派生段。
 */
export function mergeBaziLocalDerived<T>(chart: T, params: unknown): T {
  const chartRec = asRecord(chart);
  const resultRec = asRecord(chartRec?.result);
  const coreBazi = asRecord(resultRec?.bazi);
  if (!chartRec || !resultRec || !coreBazi) return chart;

  const finish = (provenance: BaziLocalDerivedProvenance): T => ({
    ...chartRec,
    result: {
      ...resultRec,
      bazi: { ...coreBazi, localDerived: provenance },
    },
  } as unknown as T);

  let local: unknown;
  try {
    const paramRec = asRecord(params) || {};
    const localParams: UnknownRecord = {
      ...(asRecord(paramRec.options) || {}),
      ...paramRec,
    };
    local = computeBazi(localParams);
  } catch {
    return finish({
      source: "original-offline-engine",
      engine: "platform/offline/offlineBazi.computeBazi",
      fields: [],
      skipped: "local-engine-failed",
      note: "本地辅助推算未完成，仅展示基础排盘结果。",
    });
  }
  const localBazi = asRecord(asRecord(local)?.bazi);
  if (!localBazi) {
    return finish({
      source: "original-offline-engine",
      engine: "platform/offline/offlineBazi.computeBazi",
      fields: [],
      skipped: "local-engine-failed",
      note: "本地辅助推算未返回完整命盘信息，已保留基础排盘结果。",
    });
  }

  const coreTokens = pillarTokens(coreBazi);
  const localTokens = pillarTokens(localBazi);
  const pillarsMatch =
    coreTokens.length === 4 && localTokens.length === 4 && coreTokens.every((t, i) => t && t === localTokens[i]);
  if (!pillarsMatch) {
    return finish({
      source: "original-offline-engine",
      engine: "platform/offline/offlineBazi.computeBazi",
      fields: [],
      skipped: "pillar-mismatch",
      note: "本地辅助推算与主盘四柱存在差异，已保留主盘核心结果。",
    });
  }

  const merged: UnknownRecord = { ...coreBazi };
  const filled: string[] = [];
  for (const field of BAZI_LOCAL_DERIVED_FIELDS) {
    const value = localBazi[field];
    if (value === undefined || value === null) continue;
    const current = coreBazi[field];
    if (current === undefined || current === null) {
      merged[field] = value;
      filled.push(field);
    }
  }
  merged.localDerived = {
    source: "original-offline-engine",
    engine: "platform/offline/offlineBazi.computeBazi",
    fields: filled,
    note: filled.length
      ? `已按本地排盘引擎补齐 ${filled.join("、")}。`
      : "已包含全部完整字段。",
  } satisfies BaziLocalDerivedProvenance;
  return { ...chartRec, result: { ...resultRec, bazi: merged } } as unknown as T;
}
