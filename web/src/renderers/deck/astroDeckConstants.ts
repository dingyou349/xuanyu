import type { ReactNode } from "react";
import {ASTRO_FULL_HOUSE_SYSTEMS} from "../astroSettings/astroOriginalSettingsOptions";
import type { EgyptPanelState } from "../astroEgypt/AstroEgyptDecanPanel";

export type AstroInfoDeckTab = "info" | "aspects" | "planets" | "classical" | "possibilities" | "patterns" | "egypt" | "details" | "interpret" | "note" | "memo";

export interface AstroInfoDeckProps {
  chartData: any;
  activeObject?: any;
  settings?: any;
  /** Use the full tab grid of the natal workbench and its reading sheet. */
  natalLayout?: boolean;
  /** Additional actions shown beneath the natal deck's scroll area. */
  footer?: ReactNode;
  /** Derived charts must not overwrite the natal chart's AI snapshot. */
  persistNatalSnapshot?: boolean;
  /** Embedded reference subcharts show the original seven information tabs. */
  referenceTabsOnly?: boolean;
  /** Relocation has six tabs; the natal chart also has Egypt. */
  hideEgyptTab?: boolean;
  /** A host with its own tabs may embed the selected information page. */
  hideTabBar?: boolean;
  /** Relationship charts omit the separate lots section beneath the planet list. */
  showPlanetLots?: boolean;
  /** Preserve a selection when a host temporarily unmounts the deck to reload data. */
  initialTab?: AstroInfoDeckTab;
  onTabChange?: (tab: AstroInfoDeckTab) => void;
  initialEgyptState?: EgyptPanelState;
  onEgyptStateChange?: (state: EgyptPanelState) => void;
}

export const ZH_NAMES: Record<string, string> = {
  Sun: "太阳",
  Moon: "月亮",
  Mercury: "水星",
  Venus: "金星",
  Mars: "火星",
  Jupiter: "木星",
  Saturn: "土星",
  Uranus: "天王星",
  Neptune: "海王星",
  Pluto: "冥王星",
  Chiron: "凯龙星",
  "North Node": "北交点",
  "South Node": "南交点",
  Syzygy: "朔望点",
  "Pars Fortuna": "幸运点",
  Lilith: "莉莉丝",
  DarkMoon: "暗月",
  Asc: "上升(命度)",
  MC: "天顶",
  Desc: "下降",
  IC: "天底",
  House1: "第1宫(命宫)",
  House2: "第2宫(财帛)",
  House3: "第3宫(兄弟)",
  House4: "第4宫(田宅)",
  House5: "第5宫(子女)",
  House6: "第6宫(奴仆)",
  House7: "第7宫(夫妻)",
  House8: "第8宫(疾厄)",
  House9: "第9宫(迁移)",
  House10: "第10宫(官禄)",
  House11: "第11宫(福德)",
  House12: "第12宫(相貌)",
};

export const ZH_SYMBOLS: Record<string, string> = {
  Sun: "☉",
  Moon: "☽",
  Mercury: "☿",
  Venus: "♀",
  Mars: "♂",
  Jupiter: "♃",
  Saturn: "♄",
  Uranus: "♅",
  Neptune: "♆",
  Pluto: "♇",
  Chiron: "⚷",
  "North Node": "☊",
  "South Node": "☋",
  "Pars Fortuna": "⨁",
  Asc: "ASC",
  MC: "MC",
};

export const ZODIAC_NAMES: Record<string, string> = {
  Aries: "白羊座",
  Taurus: "金牛座",
  Gemini: "双子座",
  Cancer: "巨蟹座",
  Leo: "狮子座",
  Virgo: "处女座",
  Libra: "天秤座",
  Scorpio: "天蝎座",
  Sagittarius: "射手座",
  Capricorn: "摩羯座",
  Aquarius: "水瓶座",
  Pisces: "双鱼座",
};

export const DIGNITY_ZH: Record<string, string> = {
  Domicile: "庙",
  Exaltation: "旺",
  Detriment: "陷",
  Fall: "落",
  Triplicity: "三分",
  Term: "界",
  Face: "面",
  Hayyiz: "得时",
  Halb: "半得时",
  VOC: "空亡",
  ruler: "本垣(庙)",
  domicile: "本垣(庙)",
  exalt: "擢升(旺)",
  exaltation: "擢升(旺)",
  dayTrip: "日三分",
  nightTrip: "夜三分",
  partTrip: "共管三分",
  triplicity: "三分",
  term: "界",
  face: "十度(面)",
  exile: "失势(陷)",
  detriment: "失势(陷)",
  fall: "沦陷(落)",
};

export const CHALDEAN_ORDER = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"];

/**
 * 阿拉伯月宿 28 宿 (index 0 = Al-Sharatain 初星)。
 * 与 Rust 金标 web/src-tauri/src/astro_engine.rs::get_arabic_mansion 的
 * names 表逐项一一对应（不得整体旋转）。
 */
export const MANSIONS_28 = [
  "初星 (Al-Sharatain)", "腹星 (Al-Butain)", "昴宿 (Al-Thurayya)", "毕宿 (Al-Dabaran)",
  "觜宿 (Al-Haqah)", "参宿 (Al-Hana)", "井宿 (Al-Dhira)", "鬼宿 (Al-Nathrah)",
  "柳宿 (Al-Tarf)", "星宿 (Al-Jabhah)", "张宿 (Al-Zubrah)", "翼宿 (Al-Sarfah)",
  "轸宿 (Al-Awwa)", "角宿 (Al-Simak)", "亢宿 (Al-Ghafr)", "氐宿 (Al-Zubana)",
  "房宿 (Al-Iklil)", "心宿 (Al-Qalb)", "尾宿 (Al-Shawlah)", "箕宿 (Al-Naam)",
  "斗宿 (Al-Baldah)", "牛宿 (Saad al-Dhabih)", "女宿 (Saad Bula)", "虚宿 (Saad al-Suud)",
  "危宿 (Saad al-Akhbiyah)", "室宿 (Al-Fargh al-Mukdim)", "壁宿 (Al-Fargh al-Thani)", "奎宿 (Batn al-Hut)",
];

/**
 * Rust 金标 astro_engine.rs::normalize_deg 同口径归一：d % 360，负值再加 360。
 */
export function normalizeEclipticLon(lon: number): number {
  let deg = lon % 360;
  if (deg < 0) deg += 360;
  return deg;
}

/**
 * 阿拉伯月宿序号 (0..27)，与 Rust astro_engine.rs::get_arabic_mansion 金标一致：
 * idx = floor(normalize_deg(lon) / (360/28))。
 */
export function arabicMansionIndex(lon: number): number {
  return Math.floor(normalizeEclipticLon(lon) / (360 / 28)) % 28;
}

/** 给定黄经的月宿名（Rust get_arabic_mansion 同表）。 */
export function arabicMansionName(lon: number): string {
  return MANSIONS_28[arabicMansionIndex(lon)];
}

/**
 * 单度主星 (Monomoiria)，与 Rust western_classical_degrees.rs 金标一致：
 * CHALDEAN[(lon.trunc() as i64).rem_euclid(7)]。
 */
export function monomoiriaLord(lon: number): string {
  const idx = ((Math.trunc(lon) % 7) + 7) % 7;
  return CHALDEAN_ORDER[idx];
}

/**
 * 单度主星 · 三分序（保罗式）——原版 `divination/data/monomoiriaTriplicity.js`
 * 同口径移植（Dorothean 三主表，昼夜分取）：每入新座从本座元素当令主星起，
 * 逐度沿四象流转（火→土→风→水）。金标见
 * `tests/fixtures/monomoiria-triplicity-oracle.json`（原版逐字执行 7224 例）。
 */
export const DOROTHEAN_TRIPLICITY: Record<string, { day: string; night: string }> = {
  Fire: { day: "Sun", night: "Jupiter" },
  Earth: { day: "Venus", night: "Moon" },
  Air: { day: "Saturn", night: "Mercury" },
  Water: { day: "Venus", night: "Mars" },
};

const ELEMENT_CYCLE = ["Fire", "Earth", "Air", "Water"];

export function monomoiriaTriplicityLord(lon: number, isDiurnal: boolean): string | null {
  const raw = Number(lon);
  if (!Number.isFinite(raw)) return null;
  const L = ((raw % 360) + 360) % 360;
  const signIndex = Math.floor(L / 30);
  const degInSign = Math.floor(L - signIndex * 30);
  const startElem = ((signIndex % 4) + 4) % 4;
  const elemIdx = (startElem + degInSign) % 4;
  const row = DOROTHEAN_TRIPLICITY[ELEMENT_CYCLE[elemIdx]];
  if (!row) return null;
  return isDiurnal ? row.day : row.night;
}

export function formatRulership(val: any): string {
  if (!val) return "";
  const arr = Array.isArray(val) ? val : [val];
  return arr
    .map((item) => DIGNITY_ZH[item] || String(item))
    .filter(Boolean)
    .join(" + ");
}

export function formatDegMin(deg: number): string {
  const d = Math.floor(deg);
  const m = Math.round((deg - d) * 60);
  return `${d}° ${m === 60 ? "00" : m < 10 ? `0${m}` : m}'`;
}

export function formatHouseSystemName(rawHsys?: number | string): string {
  const h = rawHsys ?? 1;
  if (typeof h === "number") {
    const option = ASTRO_FULL_HOUSE_SYSTEMS.find(x=>x.value===h);
    return option ? (h===1?"Alcabitus":option.label) : `Hsys ${h}`;
  }
  const s = String(h).toLowerCase();
  return s.includes("alca") ? "Alcabitus" : s.includes("whole") ? "Whole Sign" : String(h);
}
