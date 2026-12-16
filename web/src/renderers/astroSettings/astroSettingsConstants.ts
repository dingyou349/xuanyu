import type { AstroCivilStep } from "./astroCivilStep";
import type { OpenAstroChartSettings } from "./AstroChartSettings";
export interface StarOption {
  id: string;
  name: string;
  symbol: string;
  category: "traditional" | "modern" | "points" | "asteroids" | "angles";
  color?: string;
}

export const ASTRO_STAR_CATALOG: StarOption[] = [
  // 1. 古典七曜 (Traditional 7 Planets)
  { id: "Sun", name: "太阳", symbol: "☉", category: "traditional", color: "#f59e0b" },
  { id: "Moon", name: "月亮", symbol: "☽", category: "traditional", color: "#e0e7ff" },
  { id: "Mercury", name: "水星", symbol: "☿", category: "traditional", color: "var(--starlight-cyan)" },
  { id: "Venus", name: "金星", symbol: "♀", category: "traditional", color: "var(--aurora-teal)" },
  { id: "Mars", name: "火星", symbol: "♂", category: "traditional", color: "#f87171" },
  { id: "Jupiter", name: "木星", symbol: "♃", category: "traditional", color: "#fbbf24" },
  { id: "Saturn", name: "土星", symbol: "♄", category: "traditional", color: "#a78bfa" },

  // 2. 现代三王星 (Modern Outer Planets)
  { id: "Uranus", name: "天王星", symbol: "♅", category: "modern", color: "#22d3ee" },
  { id: "Neptune", name: "海王星", symbol: "♆", category: "modern", color: "#818cf8" },
  { id: "Pluto", name: "冥王星", symbol: "♇", category: "modern", color: "var(--nebula-violet)" },

  // 3. 虚点与交点 (Nodes & Arabic Parts)
  { id: "North Node", name: "北交点", symbol: "☊", category: "points", color: "#f472b6" },
  { id: "South Node", name: "南交点", symbol: "☋", category: "points", color: "#fb7185" },
  { id: "Pars Fortuna", name: "福点", symbol: "⨁", category: "points", color: "var(--xy-accent)" },

  // 4. 小行星与虚星 (Asteroids & Lilith)
  { id: "Chiron", name: "凯龙星", symbol: "⚷", category: "asteroids", color: "#a3e635" },
  { id: "Dark Moon", name: "莉莉丝", symbol: "⚸", category: "asteroids", color: "#e879f9" },

  // 5. 四轴角点 (Angles)
  { id: "Asc", name: "上升点", symbol: "ASC", category: "angles", color: "var(--xy-accent)" },
  { id: "MC", name: "天顶", symbol: "MC", category: "angles", color: "var(--xy-accent)" },
  { id: "Desc", name: "下降点", symbol: "DSC", category: "angles", color: "#94a3b8" },
  { id: "IC", name: "天底", symbol: "IC", category: "angles", color: "#94a3b8" },
];

export const ALL_STAR_IDS: string[] = ASTRO_STAR_CATALOG.map((s) => s.id);

export function normalizeStarId(rawId: string): string {
  if (!rawId) return "";
  const id = rawId.trim();
  if (id === "Lilith" || id === "DarkMoon") return "Dark Moon";
  if (id === "TrueNode" || id === "MeanNode" || id === "NorthNode" || id === "Node")
    return "North Node";
  if (id === "SouthNode") return "South Node";
  if (id === "ParsFortuna" || id === "Fortune" || id === "Part of Fortune")
    return "Pars Fortuna";
  return id;
}

export function isStarSelected(
  starId: string,
  visibleStars?: string[],
): boolean {
  if (!visibleStars || !Array.isArray(visibleStars)) return true;
  if (visibleStars.includes(starId)) return true;
  const norm = normalizeStarId(starId);
  if (visibleStars.includes(norm)) return true;
  const lower = starId.toLowerCase();
  return visibleStars.some(
    (s) =>
      s.toLowerCase() === lower || normalizeStarId(s).toLowerCase() === lower,
  );
}

export function getInitialVisibleStars(): string[] {
  try {
    const raw =
      typeof window !== "undefined"
        ? localStorage.getItem("xuanyu.astro.visibleStars")
        : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.every((id) => typeof id === "string")) return parsed;
    }
  } catch {}
  return [...ALL_STAR_IDS];
}

export interface AstroSettings {
  mode: "single" | "multi";
  realtime: boolean;
  stepSize: AstroCivilStep;
  terms: "egyptian" | "ptolemy" | "dorothean";
  zodiacal: number; // 0 = Tropical, 1 = Sidereal
  siderealAyanamsa?: string; // exact Swiss SIDM key, default Lahiri
  userAyanT0?: number; // Swiss SIDM_USER reference JD, not a 47-mode index
  userAyanDeg?: number; // Swiss SIDM_USER ayanamsa at JD
  hsys: number; // 0 = Whole Sign, 1 = Alcabitius, 2 = Regiomontanus, 3 = Placidus, etc.
  // ── 流派预设(七政/希腊化八维；原版 schoolPresets.js 同口径) ──
  // 预设选档一次性写入这些维度；单项被单独改 → 反查落「自定」。界面不下发默认值(零回归)。
  schoolPreset?: string; // UI 记忆(app.schoolPreset 等价)
  termsVariant?: number; // 0 埃及 / 1 托勒密校勘 / 2 托勒密经典 / 3 迦勒底 / 4 自定义
  customTermsDay?: unknown[];
  customTermsNight?: unknown[] | null;
  triplicity?: string; // 三分体系 'Dorothean' | 'Ptolemaic' | 'PtolemaicWaterVariant'
  lotReversal?: number; // 福点昼夜反转 1 反转 / 0 恒昼式
  sectBuffer?: string; // 昼夜判定缓冲 'geo' | 'ptolemy5' | 'apparent'
  lotsDocReverse?: number; // 四点文档序公式 1 开 / 0 关
  aspectModel?: "whole" | "degree" | "custom"; // 相位模型：whole 整座 / degree 度数(moiety) / custom
  orbs?: Record<string, number> | null;
  orbScale?: number | null;
  ringStyle: "current" | "original" | "double" | "single";
  wheelStyle:
    | "classic"
    | "classical"
    | "hellenistic"
    | "medieval"
    | "northIndian"
    | "southIndian";
  showPlanets: boolean;
  showHouses: boolean;
  showAspectLines: boolean;
  fastSwitch: boolean;
  showFirstDegree: boolean;
  showAngles: boolean;
  showBounds: boolean;
  showBoundMap: boolean;
  showDegrees?: boolean;
  showSu28Text?: boolean;
  showSu27?: boolean;
  showAngularTriad?: boolean;
  showCenterHours?: boolean;
  showCenterRamc?: boolean;
  visibleStars?: string[];
}

export const DEFAULT_ASTRO_SETTINGS: AstroSettings = {
  mode: "single",
  realtime: true,
  stepSize: "4m",
  terms: "egyptian",
  zodiacal: 0,
  siderealAyanamsa: "lahiri",
  hsys: 1, // Alcabitius default
  // 流派预设八维默认 = Brennan 档(零回归锚)。
  schoolPreset: "brennan",
  termsVariant: 0,
  triplicity: "Dorothean",
  lotReversal: 1,
  sectBuffer: "geo",
  lotsDocReverse: 0,
  aspectModel: "whole",
  ringStyle: "current",
  wheelStyle: "classic",
  showPlanets: true,
  showHouses: true,
  showAspectLines: true,
  fastSwitch: false,
  showFirstDegree: false,
  showAngles: true,
  showBounds: true,
  showBoundMap: false,
  showDegrees: true,
  visibleStars: getInitialVisibleStars(),
};

export type AstroSidebarChartOptions = {
  userAyanT0?: number;
  userAyanDeg?: number;
  orbs?: Record<string, number> | null;
  orbScale?: number | null;
  customTermsDay?: unknown[];
  customTermsNight?: unknown[] | null;
  solarReturnVariant?: string;
  returnLatitudeMode?: string;
  [key: string]: unknown;
};

export type AstroSidebarChartParams = {
  date?: string;
  time?: string;
  zone?: string;
  ad?: number;
  cityName?: string;
  place?: string;
  latitude?: number;
  longitude?: number;
  lat?: number;
  lon?: number;
  hsys?: number;
  zodiacal?: number;
  siderealAyanamsa?: string;
  userAyanT0?: number;
  userAyanDeg?: number;
  orbs?: Record<string, number> | null;
  orbScale?: number | null;
  customTermsDay?: unknown[];
  customTermsNight?: unknown[] | null;
  solarReturnVariant?: string;
  returnLatitudeMode?: string;
  options?: AstroSidebarChartOptions;
};

export type AstroSidebarChartData = {
  id?: string;
  name?: string;
  kind?: string;
  params?: AstroSidebarChartParams;
  result?: unknown;
};

export interface AstroSettingsSidebarProps {
  chartData?: AstroSidebarChartData | null;
  onRecalculate?: (
    updatedParams: Record<string, unknown>,
    updatedName?: string,
  ) => void;
  settings?: AstroSettings;
  onUpdateSettings?: (settings: AstroSettings) => void;
  isDrawerMode?: boolean;
  /** Keep accordion sections collapsed initially (true on small phones, false in roomy desktop drawer). */
  compactSections?: boolean;
  onCloseDrawer?: () => void;
  onOpenChartSettings?: OpenAstroChartSettings;
}
