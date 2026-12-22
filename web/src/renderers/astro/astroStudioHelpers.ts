import type { Chart } from "../../types";
import type { StudioReadingTabItem } from "../../components/workbench";
import type { ScrubberUnit } from "./ChronometerScrubber";
import { ZODIAC_SIGNS } from "./astroConstants";
import { formatSignDms } from "../shared/angleFormat";
import {
  parseAstroCivilTime,
  shiftAstroCivilTime,
  type AstroCivilStep,
} from "../shared/civilTime";
import { asArray, asRecord } from "./astroTypes";

export type MobileProTab = "planets" | "aspects" | "houses" | "elements" | "classical" | "pc_classic" | "more";
export type MobileAstroView = "wheel_deck" | "data_focus" | MobileProTab;
export type NatalRequestParams = Omit<Chart["params"], "options"> & { options?: Record<string, unknown> };

export interface AstroShownPoint {
  name?: string;
  longitude?: number | null;
  [key: string]: unknown;
}

export const MOBILE_VIEW_SESSION_KEY = "xuanyu.astro.mobileView";
export const ASTRO_SCRUBBER_UNITS: readonly ScrubberUnit[] = ["minute", "hour", "day", "month", "year"];
export const MOBILE_UNIT_OPTIONS: ReadonlyArray<{ value: ScrubberUnit; label: string }> = [
  { value: "minute", label: "分" },
  { value: "hour", label: "时" },
  { value: "day", label: "日" },
  { value: "month", label: "月" },
  { value: "year", label: "年" },
];
export const MOBILE_PRO_TABS: readonly StudioReadingTabItem<MobileProTab>[] = [
  { value: "planets", label: "星曜" },
  { value: "aspects", label: "相位" },
  { value: "houses", label: "宫位" },
  { value: "elements", label: "元素" },
  { value: "classical", label: "古典" },
  { value: "pc_classic", label: "古典原典" },
  { value: "more", label: "关联笔记" },
];
export const UNIT_TO_CIVIL_STEP: Record<ScrubberUnit, AstroCivilStep> = {
  minute: "1m",
  hour: "1h",
  day: "1d",
  month: "1mo",
  year: "1y",
  decade: "1y",
};
export const UNIT_SHORT: Record<ScrubberUnit, string> = {
  minute: "分",
  hour: "时",
  day: "日",
  month: "月",
  year: "年",
  decade: "运",
};
export const SCRUBBER_MIN = -24;
export const SCRUBBER_MAX = 24;

const ASTRO_ANCHOR_BODY_MAP: Record<string, string> = {
  sun: "Sun", 太阳: "Sun",
  moon: "Moon", 月亮: "Moon",
  mercury: "Mercury", 水星: "Mercury",
  venus: "Venus", 金星: "Venus",
  mars: "Mars", 火星: "Mars",
  jupiter: "Jupiter", 木星: "Jupiter",
  saturn: "Saturn", 土星: "Saturn",
  uranus: "Uranus", 天王星: "Uranus",
  neptune: "Neptune", 海王星: "Neptune",
  pluto: "Pluto", 冥王星: "Pluto",
  "north node": "North Node", 北交点: "North Node",
  "south node": "South Node", 南交点: "South Node",
  "pars fortuna": "Pars Fortuna", 福点: "Pars Fortuna",
  asc: "Asc", ascendant: "Asc", 上升: "Asc", 上升点: "Asc",
  desc: "Desc", descendant: "Desc", 下降: "Desc", 下降点: "Desc",
  mc: "MC", midheaven: "MC", 中天: "MC", 天顶: "MC",
  ic: "IC", 天底: "IC",
};

export function normalizeAstroAnchorBody(raw: string | undefined): string | null {
  const clean = String(raw ?? "").trim();
  if (!clean) return null;
  const direct = ASTRO_ANCHOR_BODY_MAP[clean.toLowerCase()];
  if (direct) return direct;
  for (const [alias, canonical] of Object.entries(ASTRO_ANCHOR_BODY_MAP)) {
    if (alias.length >= 2 && clean.toLowerCase().includes(alias)) return canonical;
  }
  return null;
}

export function formatMobilePosition(value: unknown): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return formatSignDms(value, { shortSign: true });
}

export function stepCivilMomentByUnit(
  date: string,
  time: string,
  delta: number,
  unit: ScrubberUnit,
): { date: string; time: string } {
  const parsed = parseAstroCivilTime(`${date} ${time}`);
  if (!delta) return parsed;
  const dir: 1 | -1 = delta > 0 ? 1 : -1;
  const multiplier = unit === "decade" ? 10 : 1;
  const count = Math.min(240, Math.abs(Math.trunc(delta)) * multiplier);
  const step = UNIT_TO_CIVIL_STEP[unit];
  let current = parsed;
  for (let i = 0; i < count; i += 1) {
    current = shiftAstroCivilTime(current.date, current.time, step, dir);
  }
  return current;
}

export function normalizeMomentKey(date: string, time: string): string {
  try {
    const parsed = parseAstroCivilTime(`${date} ${time}`);
    return `${parsed.date} ${parsed.time}`;
  } catch {
    return `${date} ${time}`;
  }
}

export function readSessionChoice<T extends string>(key: string, choices: readonly T[], fallback: T): T {
  try {
    const saved = sessionStorage.getItem(key);
    if (saved && choices.includes(saved as T)) return saved as T;
  } catch {
    /* storage is optional */
  }
  return fallback;
}

export function saveSessionChoice(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    /* keep the in-memory selection */
  }
}

export function buildAstroPeekSummary(
  rawChart: Record<string, unknown>,
  shown: readonly AstroShownPoint[],
  fallbackName: string,
): string {
  const objects = asArray(rawChart.objects).map(asRecord);
  const findLon = (ids: string[]) => {
    const fromShown = shown.find(
      (p) => typeof p.name === "string" && ids.includes(p.name) && typeof p.longitude === "number" && Number.isFinite(p.longitude),
    );
    if (fromShown) return fromShown.longitude;
    const fromObjects = objects.find((o) => {
      const id = typeof o.id === "string" ? o.id : typeof o.name === "string" ? o.name : "";
      return ids.includes(id) && typeof o.lon === "number" && Number.isFinite(o.lon);
    });
    return fromObjects?.lon;
  };
  const axesAsc = asRecord(asRecord(rawChart.axes).Asc).lon;
  const firstHouseLon = asRecord(asArray(rawChart.houses)[0]).lon;
  const sunPos = formatMobilePosition(findLon(["Sun"]));
  const moonPos = formatMobilePosition(findLon(["Moon"]));
  const ascPos = formatMobilePosition(findLon(["Asc", "ASC", "Ascendant"]) ?? axesAsc ?? firstHouseLon);
  const parts = [
    sunPos ? `☉ ${sunPos}` : null,
    moonPos ? `☽ ${moonPos}` : null,
    ascPos ? `ASC ${ascPos}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : fallbackName || "本命星盘";
}
