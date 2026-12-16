import { Lunar, LunarYear } from "lunar-javascript";
import { DI_ZI } from "./ziweiConstants";
import { parseYearFromDateStr } from "../../ai/original/eastern/dateStrSafe";
import { ganzhiYearBase } from "../../ai/original/eastern/ziweiVerbatim/ganzhiYearBase";
import {
  LUNAR_MONTHS,
  SHICHEN,
  XIAOXIAN_START,
  ZW_PERIOD_PREFIX,
  dayGanziByDate,
  getDouJun,
  hourGan,
  monthGan,
  yearGanzi,
  type LuckItem,
  type LuckSelection,
} from "./ziweiLuckTables";
import { asZiWeiChartLike } from "./ziweiTypes";

export { LUNAR_MONTHS, type LuckItem, type LuckSelection } from "./ziweiLuckTables";
export {
  childLimits,
  collectSanhePalaces,
  getFlowJiangSui,
  getFlowStars,
  getLayerSihua,
} from "./ziweiLuckFlows";

export function emptyLuckSel(): LuckSelection {
  return {
    daxian: null,
    liunian: null,
    xiaoxian: null,
    liuyue: null,
    liuri: null,
    liushi: null,
  };
}

export function houseIdxByBranch(
  rawChart: unknown,
  zhi: string,
): number {
  const chart = asZiWeiChartLike(rawChart);
  if (!chart || !chart.houses || !zhi) return -1;
  return chart.houses.findIndex((h) => Boolean(h && h.ganzi && h.ganzi.charAt(1) === zhi));
}

export function houseName(
  rawChart: unknown,
  idx?: number | null,
  short = false,
): string {
  const chart = asZiWeiChartLike(rawChart);
  if (!chart || !chart.houses || idx === undefined || idx === null || idx < 0) return "—";
  const h = chart.houses[idx];
  const name = h && h.name ? h.name : "—";
  return short ? name.replace(/[宫宮]$/, "") : name;
}

export function birthYearOf(rawChart: unknown): number {
  const chart = asZiWeiChartLike(rawChart);
  if (chart && chart.birth) {
    const y = parseYearFromDateStr(String(chart.birth));
    if (!Number.isNaN(y)) {
      const pillar = `${chart.yearGan || ""}${chart.yearZi || ""}`.trim();
      return pillar.length >= 2 ? ganzhiYearBase(y, pillar) : y;
    }
  }
  return 2000;
}

export function buildDaxianItems(rawChart: unknown): LuckItem[] {
  const chart = asZiWeiChartLike(rawChart);
  if (!chart || !chart.houses) return [];
  const arr: { i: number; start: number; end: number; ganzi: string }[] = [];
  for (let i = 0; i < 12; i++) {
    const house = chart.houses[i];
    const d = house?.direction;
    if (Array.isArray(d) && d.length >= 2) {
      arr.push({ i, start: d[0], end: d[1], ganzi: house?.ganzi || "" });
    }
  }
  arr.sort((a, b) => a.start - b.start);
  return arr.map((x) => ({
    id: `dx-${x.i}`,
    level: "daxian",
    mingIndex: x.i,
    ganzi: x.ganzi,
    gan: x.ganzi.charAt(0),
    zhi: x.ganzi.charAt(1),
    start: x.start,
    end: x.end,
    top: `${x.start}~${x.end}`,
    sub: `${x.ganzi}限`,
  }));
}

export function buildLiunianItems(
  rawChart: unknown,
  daxian: LuckItem | null,
): LuckItem[] {
  const chart = asZiWeiChartLike(rawChart);
  if (!chart || !daxian || daxian.start == null || daxian.end == null) return [];
  const birthY = birthYearOf(chart);
  const startYear = birthY + daxian.start - 1;
  const out: LuckItem[] = [];
  const count = daxian.end - daxian.start + 1;
  for (let k = 0; k < count; k++) {
    const year = startYear + k;
    const gz = yearGanzi(year);
    if (!gz || gz.length < 2) continue;
    const zhi = gz.charAt(1);
    const mingIndex = houseIdxByBranch(chart, zhi);
    out.push({
      id: `ln-${year}`,
      level: "liunian",
      year,
      age: daxian.start + k,
      ganzi: gz,
      gan: gz.charAt(0),
      zhi,
      mingIndex,
      top: `${year}`,
      sub: `${gz}`,
    });
  }
  return out;
}

export function buildXiaoxianItems(
  rawChart: unknown,
  daxian: LuckItem | null,
): LuckItem[] {
  const chart = asZiWeiChartLike(rawChart);
  if (!chart || !chart.houses || !chart.yearZi || !daxian || daxian.start == null || daxian.end == null) {
    return [];
  }
  const startZhi = XIAOXIAN_START[chart.yearZi];
  if (!startZhi) return [];
  const startIdx = houseIdxByBranch(chart, startZhi);
  if (startIdx < 0) return [];

  // 男顺女逆
  const genderStr = String(chart.gender || "");
  const isFemale =
    genderStr.toLowerCase().includes("female") || genderStr === "女" || genderStr === "0";
  const clockwise = !isFemale;
  const birthY = birthYearOf(chart);
  const out: LuckItem[] = [];

  for (let age = daxian.start; age <= daxian.end; age++) {
    const step = age - 1;
    const idx = clockwise ? (startIdx + step) % 12 : ((startIdx - step) % 12 + 12) % 12;
    const house = chart.houses[idx];
    if (!house) continue;
    const ganzi = house.ganzi || "";
    out.push({
      id: `xx-${age}`,
      level: "xiaoxian",
      age,
      year: birthY + age - 1,
      mingIndex: idx,
      ganzi,
      gan: ganzi.charAt(0),
      zhi: ganzi.charAt(1),
      top: `${age}岁`,
      sub: `${ganzi}`,
    });
  }
  return out;
}

export function buildLiuyueItems(
  rawChart: unknown,
  year: number,
): LuckItem[] {
  const chart = asZiWeiChartLike(rawChart);
  if (!chart || !Number.isFinite(year)) return [];
  const gz = yearGanzi(year);
  const yearGan = gz.charAt(0);
  const yearZhi = gz.charAt(1);
  const anchorZhi = getDouJun(chart.zidou || "寅", yearZhi);
  const anchorIdx = houseIdxByBranch(chart, anchorZhi);
  const out: LuckItem[] = [];
  for (let m = 0; m < 12; m++) {
    const gan = monthGan(yearGan, m);
    const zhi = DI_ZI[(2 + m) % 12]; // 正月建寅
    const mingIndex = anchorIdx < 0 ? -1 : (anchorIdx + m) % 12;
    out.push({
      id: `ly-${year}-${m}`,
      level: "liuyue",
      month: m + 1,
      year,
      ganzi: gan + zhi,
      gan,
      zhi,
      mingIndex,
      top: LUNAR_MONTHS[m],
      sub: `${gan}${zhi}`,
    });
  }
  return out;
}

export function buildLiuriItems(
  rawChart: unknown,
  year: number,
  liuyue: LuckItem | null,
): LuckItem[] {
  const chart = asZiWeiChartLike(rawChart);
  if (!chart || !liuyue || liuyue.month == null) return [];
  let days = 30;
  let firstSolar: Date | null = null;
  try {
    const ly = LunarYear.fromYear(year);
    const lm = ly.getMonth(liuyue.month);
    if (lm && typeof lm.getDayCount === "function") days = lm.getDayCount();
  } catch {
    days = 30;
  }
  try {
    const s = Lunar.fromYmd(year, liuyue.month, 1).getSolar();
    firstSolar = new Date(s.getYear(), s.getMonth() - 1, s.getDay(), 0, 0, 0);
  } catch {
    firstSolar = null;
  }
  const out: LuckItem[] = [];
  for (let d = 1; d <= days; d++) {
    let ganzi = "";
    if (firstSolar) {
      const dt = new Date(firstSolar.getFullYear(), firstSolar.getMonth(), firstSolar.getDate() + (d - 1), 0, 0, 0);
      ganzi = dayGanziByDate(dt);
    }
    const zhi = ganzi ? ganzi.charAt(1) : "";
    const mingIndex = (liuyue.mingIndex + (d - 1)) % 12;
    out.push({
      id: `lr-${year}-${liuyue.month}-${d}`,
      level: "liuri",
      day: d,
      year,
      ganzi,
      gan: ganzi ? ganzi.charAt(0) : "",
      zhi,
      mingIndex,
      top: `${d}`,
      sub: ganzi || `${d}日`,
    });
  }
  return out;
}

export function buildLiushiItems(
  rawChart: unknown,
  liuri: LuckItem | null,
): LuckItem[] {
  const chart = asZiWeiChartLike(rawChart);
  if (!chart || !liuri || !liuri.gan) return [];
  const out: LuckItem[] = [];
  for (let h = 0; h < 12; h++) {
    const gan = hourGan(liuri.gan, h);
    const zhi = DI_ZI[h];
    const mingIndex = (liuri.mingIndex + h) % 12;
    out.push({
      id: `ls-${liuri.day}-${h}`,
      level: "liushi",
      hourIdx: h,
      ganzi: gan + zhi,
      gan,
      zhi,
      mingIndex,
      top: `${SHICHEN[h]}时`,
      sub: `${gan}${zhi}`,
    });
  }
  return out;
}

function matchXiaoxian(
  rawChart: unknown,
  daxian: LuckItem | null,
  age?: number | null,
): LuckItem | null {
  const chart = asZiWeiChartLike(rawChart);
  if (!chart || !daxian || age === undefined || age === null) return null;
  return buildXiaoxianItems(chart, daxian).find((x) => x.age === age) || null;
}

export function luckSelectDaxian(
  _chart: unknown,
  item: LuckItem,
  prev?: LuckSelection,
): LuckSelection {
  return {
    ...(prev || emptyLuckSel()),
    daxian: item,
    liunian: null,
    xiaoxian: null,
    liuyue: null,
    liuri: null,
    liushi: null,
  };
}

export function luckSelectLiunian(
  chart: unknown,
  item: LuckItem,
  prev?: LuckSelection,
): LuckSelection {
  const base = prev || emptyLuckSel();
  const xx = matchXiaoxian(chart, base.daxian, item ? item.age : null);
  return {
    ...base,
    liunian: item,
    xiaoxian: xx,
    liuyue: null,
    liuri: null,
    liushi: null,
  };
}

export function luckSelectLiuyue(
  _chart: unknown,
  item: LuckItem,
  prev?: LuckSelection,
): LuckSelection {
  return {
    ...(prev || emptyLuckSel()),
    liuyue: item,
    liuri: null,
    liushi: null,
  };
}

export function luckSelectLiuri(
  _chart: unknown,
  item: LuckItem,
  prev?: LuckSelection,
): LuckSelection {
  return {
    ...(prev || emptyLuckSel()),
    liuri: item,
    liushi: null,
  };
}

export function luckSelectLiushi(
  _chart: unknown,
  item: LuckItem,
  prev?: LuckSelection,
): LuckSelection {
  return {
    ...(prev || emptyLuckSel()),
    liushi: item,
  };
}

export function luckDeepestMingIndex(sel?: LuckSelection | null): number | null {
  if (!sel) return null;
  const d = sel.liushi || sel.liuri || sel.liuyue || sel.liunian || sel.daxian || null;
  return d && d.mingIndex !== undefined && d.mingIndex !== null ? d.mingIndex : null;
}

export function luckLabelLayers(
  sel?: LuckSelection | null,
): { key: string; prefix: string; mingIndex: number }[] {
  const out: { key: string; prefix: string; mingIndex: number }[] = [];
  if (!sel) return out;
  if (sel.daxian) out.push({ key: "daxian", prefix: ZW_PERIOD_PREFIX.daxian, mingIndex: sel.daxian.mingIndex });
  if (sel.liunian) out.push({ key: "liunian", prefix: ZW_PERIOD_PREFIX.liunian, mingIndex: sel.liunian.mingIndex });
  if (sel.xiaoxian) out.push({ key: "xiaoxian", prefix: ZW_PERIOD_PREFIX.xiaoxian, mingIndex: sel.xiaoxian.mingIndex });
  if (sel.liuyue) out.push({ key: "liuyue", prefix: ZW_PERIOD_PREFIX.liuyue, mingIndex: sel.liuyue.mingIndex });
  if (sel.liuri) out.push({ key: "liuri", prefix: ZW_PERIOD_PREFIX.liuri, mingIndex: sel.liuri.mingIndex });
  if (sel.liushi) out.push({ key: "liushi", prefix: ZW_PERIOD_PREFIX.liushi, mingIndex: sel.liushi.mingIndex });
  return out;
}
