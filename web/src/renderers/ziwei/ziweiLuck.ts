import { Lunar, LunarYear } from "lunar-javascript";
import { DI_ZI, SI_HUA_MAP } from "./ziweiConstants";
import { julianDayIndex } from "../BaZiLuckFlowPanel";
import liuChangQuJson from "../../platform/ziwei/tables/ziweiliuchangqu.json";
import { parseYearFromDateStr } from "../../ai/original/eastern/dateStrSafe";
import { ganzhiYearBase } from "../../ai/original/eastern/ziweiVerbatim/ganzhiYearBase";
import { childLimits as sourceChildLimits } from "../../ai/original/eastern/ziweiVerbatim/ziweiCore";

export const GANS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"] as const;
export const LUNAR_MONTHS = [
  "正月", "二月", "三月", "四月", "五月", "六月",
  "七月", "八月", "九月", "十月", "冬月", "腊月"
] as const;
export const SHICHEN = DI_ZI;

export const WU_HU_DUN: Record<string, string> = {
  甲: "丙", 乙: "戊", 丙: "庚", 丁: "壬", 戊: "甲",
  己: "丙", 庚: "戊", 辛: "庚", 壬: "壬", 癸: "甲",
};

export const ZI_HOUR_START: Record<string, string> = {
  甲: "甲", 己: "甲", 乙: "丙", 庚: "丙", 丙: "戊",
  辛: "戊", 丁: "庚", 壬: "庚", 戊: "壬", 癸: "壬",
};

export const XIAOXIAN_START: Record<string, string> = {
  子: "戌", 丑: "未", 寅: "辰", 卯: "丑", 辰: "戌", 巳: "未",
  午: "辰", 未: "丑", 申: "戌", 酉: "未", 戌: "辰", 亥: "丑",
};

export const FLOW_JIANG_START: Record<string, string> = {
  申: "子", 子: "子", 辰: "子",
  寅: "午", 午: "午", 戌: "午",
  巳: "酉", 酉: "酉", 丑: "酉",
  亥: "卯", 卯: "卯", 未: "卯",
};

export const FLOW_JIANG_ORDER = [
  "将星", "攀鞍", "岁驿", "息神", "华盖", "劫煞",
  "灾煞", "天煞", "指背", "咸池", "月煞", "亡神"
];

export const FLOW_SUI_ORDER = [
  "岁建", "晦气", "丧门", "贯索", "官符", "小耗",
  "岁破", "龙德", "白虎", "天德", "吊客", "病符"
];

export const LU_CUN_POS: Record<string, string> = {
  甲: "寅", 乙: "卯", 丙: "巳", 戊: "巳", 丁: "午",
  己: "午", 庚: "申", 辛: "酉", 壬: "亥", 癸: "子",
};

export const KUI_YUE_POS: Record<string, { kui: string; yue: string }> = {
  甲: { kui: "丑", yue: "未" },
  乙: { kui: "子", yue: "申" },
  丙: { kui: "亥", yue: "酉" },
  丁: { kui: "亥", yue: "酉" },
  戊: { kui: "丑", yue: "未" },
  己: { kui: "子", yue: "申" },
  庚: { kui: "丑", yue: "未" },
  辛: { kui: "午", yue: "寅" },
  壬: { kui: "卯", yue: "巳" },
  癸: { kui: "卯", yue: "巳" },
};

export const YI_MA_POS: Record<string, string> = {
  申: "寅", 子: "寅", 辰: "寅",
  寅: "申", 午: "申", 戌: "申",
  巳: "亥", 酉: "亥", 丑: "亥",
  亥: "巳", 卯: "巳", 未: "巳",
};

export const ZW_PERIOD_PREFIX: Record<string, string> = {
  daxian: "运",
  liunian: "年",
  xiaoxian: "限",
  liuyue: "月",
  liuri: "日",
  liushi: "时",
};

export const ZW_PERIOD_COLOR: Record<string, string> = {
  daxian: "#dab16f",
  liunian: "#9333ea",
  xiaoxian: "var(--nebula-violet)",
  liuyue: "#16a34a",
  liuri: "#e11d48",
  liushi: "#ea580c",
};

export interface LuckItem {
  id: string;
  level: "daxian" | "liunian" | "xiaoxian" | "liuyue" | "liuri" | "liushi";
  mingIndex: number;
  ganzi: string;
  gan: string;
  zhi: string;
  top: string;
  sub: string;
  start?: number;
  end?: number;
  year?: number;
  age?: number;
  month?: number;
  day?: number;
  hourIdx?: number;
  sihuaGan?: string;
  houseIndex?: number;
}

export interface LuckSelection {
  daxian: LuckItem | null;
  liunian: LuckItem | null;
  xiaoxian: LuckItem | null;
  liuyue: LuckItem | null;
  liuri: LuckItem | null;
  liushi: LuckItem | null;
}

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

export function yearGanzi(year: number): string {
  if (!Number.isFinite(year)) return "";
  const gi = (((year - 4) % 10) + 10) % 10;
  const zi = (((year - 4) % 12) + 12) % 12;
  return GANS[gi] + DI_ZI[zi];
}

export function monthGan(yearGan: string, monthIdx: number): string {
  const start = WU_HU_DUN[yearGan] || "丙";
  const si = GANS.indexOf(start as any);
  if (si < 0) return "";
  return GANS[(si + monthIdx) % 10];
}

export function hourGan(dayGan: string, hourIdx: number): string {
  const start = ZI_HOUR_START[dayGan] || "甲";
  const si = GANS.indexOf(start as any);
  if (si < 0) return "";
  return GANS[(si + hourIdx) % 10];
}

const DAY_ANCHOR_JDI = julianDayIndex(2026, 5, 18);
const DAY_ANCHOR_IDX = 28; // 壬辰

export function dayGanziByDate(date: Date): string {
  const jdi = julianDayIndex(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const idx = (((jdi - DAY_ANCHOR_JDI + DAY_ANCHOR_IDX) % 60) + 60) % 60;
  return GANS[idx % 10] + DI_ZI[idx % 12];
}

export function houseIdxByBranch(chart: any, zhi: string): number {
  if (!chart || !chart.houses || !zhi) return -1;
  return chart.houses.findIndex((h: any) => h && h.ganzi && h.ganzi.charAt(1) === zhi);
}

export function houseName(chart: any, idx?: number | null, short = false): string {
  if (!chart || !chart.houses || idx === undefined || idx === null || idx < 0) return "—";
  const h = chart.houses[idx];
  const name = h && h.name ? h.name : "—";
  return short ? name.replace(/[宫宮]$/, "") : name;
}

export function getDouJun(zidou: string, yearzi: string): string {
  const ziidx = DI_ZI.indexOf(zidou);
  const yearziIdx = DI_ZI.indexOf(yearzi);
  if (ziidx < 0 || yearziIdx < 0) return "寅";
  const idx = (ziidx + yearziIdx) % 12;
  return DI_ZI[idx];
}

export function birthYearOf(chart: any): number {
  if (chart && chart.birth) {
    const y = parseYearFromDateStr(String(chart.birth));
    if (!Number.isNaN(y)) {
      const pillar = `${chart.yearGan || ""}${chart.yearZi || ""}`.trim();
      return pillar.length >= 2 ? ganzhiYearBase(y, pillar) : y;
    }
  }
  return 2000;
}

export function buildDaxianItems(chart: any): LuckItem[] {
  if (!chart || !chart.houses) return [];
  const arr: { i: number; start: number; end: number; ganzi: string }[] = [];
  for (let i = 0; i < 12; i++) {
    const d = chart.houses[i]?.direction;
    if (Array.isArray(d)) {
      arr.push({ i, start: d[0], end: d[1], ganzi: chart.houses[i].ganzi || "" });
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

export function buildLiunianItems(chart: any, daxian: LuckItem | null): LuckItem[] {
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

export function buildXiaoxianItems(chart: any, daxian: LuckItem | null): LuckItem[] {
  if (!chart || !chart.houses || !chart.yearZi || !daxian || daxian.start == null || daxian.end == null)
    return [];
  const startZhi = XIAOXIAN_START[chart.yearZi];
  if (!startZhi) return [];
  const startIdx = houseIdxByBranch(chart, startZhi);
  if (startIdx < 0) return [];

  // 男顺女逆
  const isFemale = String(chart.gender || "").toLowerCase().includes("female") || String(chart.gender || "") === "女" || String(chart.gender || "") === "0";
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

export function buildLiuyueItems(chart: any, year: number): LuckItem[] {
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

export function buildLiuriItems(chart: any, year: number, liuyue: LuckItem | null): LuckItem[] {
  if (!chart || !liuyue || liuyue.month == null) return [];
  let days = 30;
  let firstSolar: Date | null = null;
  try {
    const ly = LunarYear.fromYear(year);
    const lm = ly.getMonth(liuyue.month);
    if (lm && typeof lm.getDayCount === "function") days = lm.getDayCount();
  } catch (e) {
    days = 30;
  }
  try {
    const s = Lunar.fromYmd(year, liuyue.month, 1).getSolar();
    firstSolar = new Date(s.getYear(), s.getMonth() - 1, s.getDay(), 0, 0, 0);
  } catch (e) {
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

export function buildLiushiItems(chart: any, liuri: LuckItem | null): LuckItem[] {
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

export function matchXiaoxian(chart: any, daxian: LuckItem | null, age?: number | null): LuckItem | null {
  if (!chart || !daxian || age === undefined || age === null) return null;
  return buildXiaoxianItems(chart, daxian).find((x) => x.age === age) || null;
}

export function luckSelectDaxian(chart: any, item: LuckItem, prev?: LuckSelection): LuckSelection {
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

export function luckSelectLiunian(chart: any, item: LuckItem, prev?: LuckSelection): LuckSelection {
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

export function luckSelectLiuyue(chart: any, item: LuckItem, prev?: LuckSelection): LuckSelection {
  return {
    ...(prev || emptyLuckSel()),
    liuyue: item,
    liuri: null,
    liushi: null,
  };
}

export function luckSelectLiuri(chart: any, item: LuckItem, prev?: LuckSelection): LuckSelection {
  return {
    ...(prev || emptyLuckSel()),
    liuri: item,
    liushi: null,
  };
}

export function luckSelectLiushi(chart: any, item: LuckItem, prev?: LuckSelection): LuckSelection {
  return {
    ...(prev || emptyLuckSel()),
    liushi: item,
  };
}

export function rederiveLuckSel(chart: any, sel?: LuckSelection): LuckSelection {
  if (!sel || !chart || !chart.houses) return sel || emptyLuckSel();
  const out = emptyLuckSel();
  if (sel.daxian) {
    out.daxian = buildDaxianItems(chart).find((d) => d.start === sel.daxian?.start) || sel.daxian;
  }
  if (sel.liunian && out.daxian) {
    out.liunian = buildLiunianItems(chart, out.daxian).find((l) => l.year === sel.liunian?.year) || null;
  }
  if (sel.xiaoxian && out.daxian) {
    out.xiaoxian = matchXiaoxian(chart, out.daxian, sel.xiaoxian.age);
  }
  if (sel.liuyue) {
    out.liuyue = buildLiuyueItems(chart, sel.liuyue.year || 2000).find((m) => m.month === sel.liuyue?.month) || null;
  }
  if (sel.liuri && out.liuyue) {
    out.liuri = buildLiuriItems(chart, sel.liuri.year || 2000, out.liuyue).find((d) => d.day === sel.liuri?.day) || null;
  }
  if (sel.liushi && out.liuri) {
    out.liushi = buildLiushiItems(chart, out.liuri).find((h) => h.hourIdx === sel.liushi?.hourIdx) || null;
  }
  return out;
}

export function luckDeepestMingIndex(sel?: LuckSelection | null): number | null {
  if (!sel) return null;
  const d = sel.liushi || sel.liuri || sel.liuyue || sel.liunian || sel.daxian || null;
  return d && d.mingIndex !== undefined && d.mingIndex !== null ? d.mingIndex : null;
}

export function luckLabelLayers(sel?: LuckSelection | null): { key: string; prefix: string; mingIndex: number }[] {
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

export function getLayerSihua(
  chart: any,
  gan?: string
): { star: string; hua: string; houseIndex: number }[] {
  const res: { star: string; hua: string; houseIndex: number }[] = [];
  if (!chart || !gan) return res;
  const ganhua = SI_HUA_MAP[gan];
  if (!ganhua) return res;
  const huaNames = ["禄", "权", "科", "忌"];
  const houses = chart.houses || [];

  for (let hi = 0; hi < 4; hi++) {
    const starName = ganhua[hi];
    const hua = huaNames[hi];
    if (!starName) continue;
    let foundHouseIdx = -1;
    for (let i = 0; i < 12; i++) {
      const h = houses[i];
      if (!h) continue;
      const all = (h.starsMain || []).concat(h.starsAssist || []);
      if (all.some((s: any) => (typeof s === "string" ? s : s?.name) === starName)) {
        foundHouseIdx = i;
        break;
      }
    }
    if (foundHouseIdx >= 0) {
      res.push({ star: starName, hua, houseIndex: foundHouseIdx });
    }
  }
  return res;
}

export function getFlowStars(gan?: string, zhi?: string): { name: string; zhi: string }[] {
  const out: { name: string; zhi: string }[] = [];
  if (!gan) return out;
  const lu = LU_CUN_POS[gan];
  if (lu) {
    out.push({ name: "流禄", zhi: lu });
    const li = DI_ZI.indexOf(lu);
    if (li >= 0) {
      out.push({ name: "流羊", zhi: DI_ZI[(li + 1) % 12] });
      out.push({ name: "流陀", zhi: DI_ZI[(li + 11) % 12] });
    }
  }
  const ky = KUI_YUE_POS[gan];
  if (ky) {
    out.push({ name: "流魁", zhi: ky.kui });
    out.push({ name: "流钺", zhi: ky.yue });
  }
  const lcq = liuChangQuJson as any;
  if (lcq) {
    const chang = lcq["流昌"]?.[gan];
    const qu = lcq["流曲"]?.[gan];
    if (chang) out.push({ name: "流昌", zhi: chang });
    if (qu) out.push({ name: "流曲", zhi: qu });
  }
  if (zhi) {
    const ym = YI_MA_POS[zhi];
    if (ym) out.push({ name: "流马", zhi: ym });
    const ziIdx = DI_ZI.indexOf(zhi);
    if (ziIdx >= 0) {
      // 卯起子逆数到流年支安红鸾，对冲为天喜
      const luanIdx = ((3 - ziIdx) % 12 + 12) % 12;
      out.push({ name: "流鸾", zhi: DI_ZI[luanIdx] });
      out.push({ name: "流喜", zhi: DI_ZI[(luanIdx + 6) % 12] });
    }
  }
  return out;
}

export function getFlowJiangSui(zhi?: string): { name: string; zhi: string; group: "jiang" | "sui" }[] {
  const out: { name: string; zhi: string; group: "jiang" | "sui" }[] = [];
  if (!zhi) return out;
  const jStart = DI_ZI.indexOf(FLOW_JIANG_START[zhi] || "");
  if (jStart >= 0) {
    for (let i = 0; i < 12; i++) {
      out.push({ name: "流" + FLOW_JIANG_ORDER[i], zhi: DI_ZI[(jStart + i) % 12], group: "jiang" });
    }
  }
  const ziIdx = DI_ZI.indexOf(zhi);
  if (ziIdx >= 0) {
    for (let i = 0; i < 12; i++) {
      out.push({ name: "流" + FLOW_SUI_ORDER[i], zhi: DI_ZI[(ziIdx + i) % 12], group: "sui" });
    }
  }
  return out;
}

export function collectSanhePalaces(
  chart: any,
  mingIdx: number
): { runName: string; palaceName: string; ganZhi: string; houseIndex: number; stars: string[] }[] {
  if (!chart || !chart.houses || typeof mingIdx !== "number" || mingIdx < 0) return [];
  const idx = ((mingIdx % 12) + 12) % 12;
  const caiboIdx = (idx + 8) % 12;
  const guanluIdx = (idx + 4) % 12;

  const buildOne = (runName: string, i: number) => {
    const h = chart.houses[i] || {};
    const stars = (h.starsMain || [])
      .concat(h.starsAssist || [])
      .map((s: any) => (typeof s === "string" ? s : s?.name || ""))
      .filter(Boolean);
    return {
      runName,
      palaceName: h.name || "",
      ganZhi: h.ganzi || "",
      houseIndex: i,
      stars,
    };
  };

  return [buildOne("运财帛宫", caiboIdx), buildOne("运官禄宫", guanluIdx)];
}

// 童限计算
export function childLimits(chart: any): { id: string; top: string; sub: string; houseIndex: number }[] {
  if (!chart || !Array.isArray(chart.houses)) return [];
  return sourceChildLimits(Number(chart.wuxingJu), chart.lifeHouseIndex).map((item: any) => {
    const house = chart.houses[item.houseIndex];
    return {
      id: `child-${item.age}`,
      top: `${item.age}岁`,
      sub: `${house?.name || item.houseName}(${house?.ganzi || ""})`,
      houseIndex: item.houseIndex,
    };
  });
}
