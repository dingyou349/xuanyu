/**
 * 八字「桌面端前端派生段」补齐（对齐星阙桌面端）。
 *
 * 事实（2026-10-19 实测）：
 *  - 星阙桌面端 v3.11.3 的八字页，五行力量 / 格局·用神 / 月令司令 等段落由**前端本地引擎**计算
 *    （原版 utils/baziLunarLocal），核心只给四柱、农历、大运等基础数据；
 *  - 本仓 Web 走后端固定核心，`result.bazi` 不含 `wuxingStat / gejuYongShen / fenYe / mangpai`，
 *    因此这些面板在 Web 模式缺失；
 *  - 本仓 `platform/offline/offlineBazi.computeBazi` 即原版前端引擎移植；
 *    实测同参数（2026-10-19 04:05:48 / 119.3167E / +08:00 / 男 / 真太阳时）与桌面端 1:1：
 *    五行 木16.3% 火38% 土30.2% 金15.5% 水0%、日主火「中和」、失令(囚)·得地(4根)·得势(1透)、
 *    格局「食神格」（月令食·本气透干，相神金透干(庚)得力）、节气「寒露后第12天」。
 *
 * 原则：
 *  - **只补核心缺失的派生字段**，绝不覆盖核心的四柱 / 农历 / 大运等权威字段；
 *  - 本地引擎与核心四柱不一致时**拒绝合并**（fail closed，并在 provenance 记录原因），
 *    避免用另一套干支算出的派生值污染盘面；
 *  - 合并后写入 `bazi.localDerived` 标注来源与字段，便于 AI 快照/审计区分。
 */
import { computeBazi } from "../offline/offlineBazi";

/** 需要补齐的派生字段（核心不提供；桌面端由前端计算）。 */
export const BAZI_LOCAL_DERIVED_FIELDS = ["wuxing", "wuxingStat", "geju", "yongshen", "gejuYongShen", "fenYe", "mangpai", "dayun"] as const;

export interface BaziLocalDerivedProvenance {
  source: "original-offline-engine";
  engine: "platform/offline/offlineBazi.computeBazi";
  fields: string[];
  skipped?: "pillar-mismatch" | "local-engine-failed" | "no-core-result";
  note: string;
}

function pillarToken(pillar: any): string {
  const stem = pillar?.stem?.cell ?? pillar?.stem ?? "";
  const branch = pillar?.branch?.cell ?? pillar?.branch ?? "";
  return `${stem}${branch}`;
}

/** 提取核心四柱 token（年/月/日/时）。 */
function corePillarTokens(coreBazi: any): string[] {
  const fc = coreBazi?.fourColumns;
  if (!fc) return [];
  return ["year", "month", "day", "time"].map((key) => pillarToken(fc[key]));
}

/** 提取本地引擎四柱 token（年/月/日/时，与核心同序）。 */
function localPillarTokens(localBazi: any): string[] {
  const fc = localBazi?.fourColumns;
  if (!fc) return [];
  return ["year", "month", "day", "time"].map((key) => pillarToken(fc[key]));
}

/**
 * 给后端核心八字结果补齐桌面端前端的派生段。
 *
 * @param chart `/charts/calculate` 返回的 chart（含 `result.bazi`）
 * @param params 计算参数（date/time/zone/lon/lat/gender/timeAlg/…，与原版前端同签名）
 * @returns 新 chart；不修改入参
 */
export function mergeBaziLocalDerived(chart: any, params: any): any {
  const coreBazi = chart?.result?.bazi;
  if (!coreBazi) return chart;

  const finish = (provenance: BaziLocalDerivedProvenance) => ({
    ...chart,
    result: {
      ...chart.result,
      bazi: { ...coreBazi, localDerived: provenance },
    },
  });

  let local: any;
  try {
    // 原版前端引擎的「排盘口径」是顶层键（cangVersion/fenyeVersion/phaseType/godKeyPos/
    // timeAlg/after23NewDay/lateZiHourUseNextDay/…）；Web 表单把它们放在 options 里，
    // 直接透传会静默退回缺省口径。这里按「options 打底、顶层优先」展开，保持用户所选口径。
    const localParams: Record<string, unknown> = {
      ...(params?.options || {}),
      ...(params || {}),
    };
    local = computeBazi(localParams);
  } catch {
    return finish({
      source: "original-offline-engine",
      engine: "platform/offline/offlineBazi.computeBazi",
      fields: [],
      skipped: "local-engine-failed",
      note: "本地引擎计算失败，派生段未补齐（保留核心结果，不伪造）。",
    });
  }
  const localBazi = local?.bazi;
  if (!localBazi) {
    return finish({
      source: "original-offline-engine",
      engine: "platform/offline/offlineBazi.computeBazi",
      fields: [],
      skipped: "local-engine-failed",
      note: "本地引擎未返回 bazi，派生段未补齐。",
    });
  }

  // 四柱一致性闸门：本地与核心四柱必须逐柱相同，否则不合并（避免两套干支混用）。
  const coreTokens = corePillarTokens(coreBazi);
  const localTokens = localPillarTokens(localBazi);
  const pillarsMatch =
    coreTokens.length === 4 && localTokens.length === 4 && coreTokens.every((t, i) => t && t === localTokens[i]);
  if (!pillarsMatch) {
    return finish({
      source: "original-offline-engine",
      engine: "platform/offline/offlineBazi.computeBazi",
      fields: [],
      skipped: "pillar-mismatch",
      note: `本地引擎四柱(${localTokens.join("/")})与核心(${coreTokens.join("/")})不一致，派生段拒绝合并。`,
    });
  }

  const merged: Record<string, unknown> = { ...coreBazi };
  const filled: string[] = [];
  for (const field of BAZI_LOCAL_DERIVED_FIELDS) {
    const value = (localBazi as Record<string, unknown>)[field];
    if (value === undefined || value === null) continue;
    // 只补缺：核心已有该字段时保留核心值（核心权威，不覆盖）。
    const current = (coreBazi as Record<string, unknown>)[field];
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
      ? `已按本地前端引擎补齐 ${filled.join("、")}（核心不提供该派生段，桌面端亦由前端计算）。`
      : "核心已提供全部派生字段，未做补充。",
  } satisfies BaziLocalDerivedProvenance;
  return { ...chart, result: { ...chart.result, bazi: merged } };
}
