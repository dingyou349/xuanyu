/**
 * 紫微「流派叠层」显示层状态 —— 把逐字 helper（借宫/太岁入卦/气数位/活盘）
 * 套到盘面上，产出渲染期可直接消费的角标与借入星。
 *
 * 为什么不进引擎：这五个开关（borrowPalace / taiSuiRuGua / qishuWei / huoPan / zhongxian）
 * 是画盘期后处理——纯由已起好的 chart 推导，零碰安星。故放在渲染层：引擎输出与开关无关，开关只改“怎么画”。
 *
 * 逐字来源（`src/ai/original/eastern/ziweiVerbatim/`）：
 *   · `ziweiOverlays` → `qiShuWei` / `borrowedStars` / `taiSuiRuGua`
 *   · `ziweiCore`     → `relabelPalaces`（活盘太极点重排）
 */
import { qiShuWei, borrowedStars, taiSuiRuGua } from "../../ai/original/eastern/ziweiVerbatim/ziweiOverlays";
import { relabelPalaces } from "../../ai/original/eastern/ziweiVerbatim/ziweiCore";
import type {
  ZiWeiBorrowedStar,
  ZiWeiChartLike,
  ZiWeiTaiSuiMatch,
  ZiWeiTaiSuiRelative,
} from "./ziweiTypes";

/** 角标：与 `drawCornerTag(txt, color, slot)` 同参（竖排 2 字、slot 错列防叠）。 */
export interface ZiWeiOverlayMark {
  text: string;
  color: string;
  slot: number;
}

export interface ZiWeiOverlayInput {
  chart: ZiWeiChartLike | null | undefined;
  /** 扩展键（`readZiWeiExtraOptions` 的产物）。 */
  extras: Record<string, unknown>;
  /** 活盘太极点（物理宫序）；null = 未设，回落本命宫名。 */
  taijiIdx?: number | null;
  /** 紫云关系人列表 `[{branch, role, sex}]`。 */
  taiSuiRelatives?: ZiWeiTaiSuiRelative[];
}

export interface ZiWeiOverlayState {
  /** 物理宫序 → 该宫角标（可能多个，按 slot 排）。 */
  marksByZi: Map<number, ZiWeiOverlayMark[]>;
  /** 物理宫序 → 借入正曜（仅空宫有值）。 */
  borrowedByZi: Map<number, ZiWeiBorrowedStar[]>;
  /** 物理宫序 → 活盘重排后的人事宫名（huoPan 未开或未设太极点则缺省）。 */
  houseNameByZi: Map<number, string>;
  qiShu: ReturnType<typeof qiShuWei> | null;
  taiSui: ZiWeiTaiSuiMatch[];
}

// 使用三主题校准语义令牌，确保在墨夜 / 宣纸 / 素白下皆保持清晰对比度。
const MARK_COLORS = {
  qishuWei: "var(--ziwei-overlay-qishu, var(--xy-seal))",
  taiSuiRuGua: "var(--ziwei-overlay-taisui, var(--xy-warning))",
  huoPan: "var(--ziwei-overlay-huopan, var(--xy-chart-aspect-45, var(--xy-info)))",
};

const EMPTY: ZiWeiOverlayState = {
  marksByZi: new Map(),
  borrowedByZi: new Map(),
  houseNameByZi: new Map(),
  qiShu: null,
  taiSui: [],
};

function branchOf(chart: ZiWeiChartLike | null | undefined, idx: number): string {
  const h = chart?.houses?.[idx];
  return String((h && h.ganzi) || "").charAt(1);
}

/**
 * 命宫索引：优先用引擎给的 `lifeHouseIndex`；后端盘不带该字段时按 `isLife` 反查。
 * 两者都缺则返回 -1（调用方各自判空，不臆造命宫）。
 */
function lifeIndexOf(chart: ZiWeiChartLike | null | undefined): number {
  const direct = Number(chart?.lifeHouseIndex);
  if (Number.isInteger(direct) && direct >= 0 && direct < 12) return direct;
  const houses = chart?.houses;
  if (!Array.isArray(houses)) return -1;
  for (let i = 0; i < houses.length; i++) {
    const house = houses[i];
    if (house && (house.isLife === true || house.is_life === true)) return i;
  }
  return -1;
}

/**
 * 计算全盘叠层。任一 helper 抛错都不牵连主盘。
 */
export function buildZiWeiOverlayState(input: ZiWeiOverlayInput): ZiWeiOverlayState {
  const { chart, extras, taijiIdx = null } = input;
  if (!chart || !Array.isArray(chart.houses) || chart.houses.length === 0) return EMPTY;

  const marksByZi = new Map<number, ZiWeiOverlayMark[]>();
  const borrowedByZi = new Map<number, ZiWeiBorrowedStar[]>();
  const houseNameByZi = new Map<number, string>();
  const lifeIdx = lifeIndexOf(chart);
  // 逐字 helper 读 `chart.lifeHouseIndex`；后端盘可能不带该字段，此处补齐同一口径。
  const chartForHelpers: ZiWeiChartLike = lifeIdx >= 0 ? { ...chart, lifeHouseIndex: lifeIdx } : chart;
  const pushMark = (idx: number, mark: ZiWeiOverlayMark) => {
    const list = marksByZi.get(idx);
    if (list) list.push(mark);
    else marksByZi.set(idx, [mark]);
  };

  // 河洛气数位：官禄宫（命逆数第 9）角标「气数」。
  let qiShu: ReturnType<typeof qiShuWei> | null = null;
  if (extras.qishuWei === true) {
    try {
      qiShu = qiShuWei(chartForHelpers);
      if (qiShu && qiShu.qiShuIdx >= 0) {
        pushMark(qiShu.qiShuIdx, { text: "气数", color: MARK_COLORS.qishuWei, slot: 0 });
      }
    } catch {
      qiShu = null;
    }
  }

  // 紫云太岁入卦：关系人生肖落同支宫角标「太岁」。
  const relatives = Array.isArray(input.taiSuiRelatives) ? input.taiSuiRelatives : [];
  let taiSui: ZiWeiTaiSuiMatch[] = [];
  if (extras.taiSuiRuGua === true && relatives.length) {
    try {
      taiSui = (taiSuiRuGua(chart, relatives) || []) as ZiWeiTaiSuiMatch[];
      for (let i = 0; i < chart.houses.length; i++) {
        const zhi = branchOf(chart, i);
        if (zhi && taiSui.some((r) => Boolean(r && r.branch === zhi))) {
          pushMark(i, { text: "太岁", color: MARK_COLORS.taiSuiRuGua, slot: 1 });
        }
      }
    } catch {
      taiSui = [];
    }
  }

  // 活盘：太极点角标「太极」+ 人事宫名按太极点逆布（星曜与地支不动）。
  if (extras.huoPan === true && taijiIdx != null && taijiIdx >= 0) {
    pushMark(taijiIdx, { text: "太极", color: MARK_COLORS.huoPan, slot: 2 });
    const kByIndex = relabelPalaces(taijiIdx) as (number | null)[];
    for (let i = 0; i < 12; i++) {
      const k = kByIndex[i];
      if (k == null || lifeIdx < 0) continue;
      // 本命盘同一公式（lifeIdx↔taijiIdx）即得该人事宫的本命宫名——直接取盘上现成名，不另抄名表。
      const srcIdx = ((lifeIdx - k) % 12 + 12) % 12;
      const name = chart.houses[srcIdx]?.name;
      if (name) houseNameByZi.set(i, String(name));
    }
  }

  // 中州借宫：空宫借对宫十四正曜（半透明）。
  if (extras.borrowPalace === true) {
    for (let i = 0; i < 12; i++) {
      try {
        const bor = borrowedStars(chartForHelpers, i) as ZiWeiBorrowedStar[] | null | undefined;
        if (bor && bor.length) borrowedByZi.set(i, bor);
      } catch {
        /* 借宫异常不影响主盘 */
      }
    }
  }

  return { marksByZi, borrowedByZi, houseNameByZi, qiShu, taiSui };
}
