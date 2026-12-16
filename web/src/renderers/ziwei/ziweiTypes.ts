import type React from "react";
import type { OptionValue, Params } from "../../types";
import type {
  ZiWeiChartData,
  ZiWeiHouseData,
  ZiWeiPattern,
  ZiWeiStar,
} from "./ziweiConstants";

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function asArray<T = unknown>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export interface ZiWeiBorrowedStar {
  name: string;
  sihua?: string;
  borrowed?: boolean;
  fromIndex?: number;
  starlight?: string | null;
}

export interface ZiWeiTaiSuiRelative {
  branch?: string;
  role?: string;
  sex?: string;
}

export interface ZiWeiTaiSuiMatch {
  branch: string;
  role: string;
  sex?: string;
  houseIndex: number;
  dou: string;
}

export interface ZiWeiNongliLike {
  year?: string | number;
  yearGanZi?: string;
  yearJieqi?: string;
  yearGZByLunar?: string;
  month?: string;
  monthGanZi?: string;
  day?: string;
  dayGanZi?: string;
  time?: string;
  birth?: string;
  clockTime?: string;
  leap?: boolean;
  timeAlgApplied?: boolean;
  lateZiAdvancedDay?: boolean;
}

export interface ZiWeiFourPillarsLike {
  year?: string;
  month?: string;
  day?: string;
  time?: string;
}

export type ZiWeiStarLike =
  | string
  | ZiWeiStar
  | {
      name?: string;
      starlight?: string;
      sihua?: string;
      type?: string;
    };

export interface ZiWeiHouseLike {
  name?: string;
  ganzi?: string;
  direction?: [number, number] | number[] | null;
  smallDirection?: number[];
  small_direction?: number[];
  starsMain?: readonly ZiWeiStarLike[];
  stars_main?: readonly ZiWeiStarLike[];
  starsAssist?: readonly ZiWeiStarLike[];
  stars_assist?: readonly ZiWeiStarLike[];
  starsEvil?: readonly ZiWeiStarLike[];
  stars_evil?: readonly ZiWeiStarLike[];
  starsSmall?: readonly ZiWeiStarLike[];
  stars_small?: readonly ZiWeiStarLike[];
  starsOthersGood?: readonly ZiWeiStarLike[];
  stars_others_good?: readonly ZiWeiStarLike[];
  starsOthersBad?: readonly ZiWeiStarLike[];
  stars_others_bad?: readonly ZiWeiStarLike[];
  isLife?: boolean;
  is_life?: boolean;
  isBody?: boolean;
  is_body?: boolean;
  phase?: string;
}

export interface ZiWeiPatternLike extends Partial<ZiWeiPattern> {
  name?: string;
  broken?: boolean;
  logic?: string;
}

export interface ZiWeiChartLike
  extends Partial<
    Omit<ZiWeiChartData, "houses" | "nongli" | "fourPillars" | "patterns" | "gender">
  > {
  houses?: readonly ZiWeiHouseLike[];
  nongli?: ZiWeiNongliLike | string;
  fourPillars?: ZiWeiFourPillarsLike | string;
  fourColumns?: Record<string, { ganzi?: string; ganZhi?: string }> | null;
  patterns?: readonly ZiWeiPatternLike[];
  gender?: string | number;
  male?: boolean;
  wuxingJu?: number | string;
  zone?: string;
  lon?: number | string;
  lat?: number | string;
  dualAlt?: ZiWeiChartLike | null;
}

export interface ZiWeiChartParamsLike extends Partial<Omit<Params, "gender" | "options">> {
  gender?: string | number;
  timeAlg?: number;
  options?: Record<string, OptionValue | unknown>;
  taiSuiRelatives?: ZiWeiTaiSuiRelative[];
}

export interface ZiWeiResultEnvelope {
  chart?: ZiWeiChartLike | null;
  ziwei?: ZiWeiChartLike | null;
  houses?: readonly ZiWeiHouseLike[];
  dualAlt?: ZiWeiChartLike | null;
  patterns?: readonly ZiWeiPatternLike[];
  lifePalace?: unknown;
  bodyPalace?: unknown;
  dayMaster?: unknown;
  lifeLord?: unknown;
  bodyLord?: unknown;
}

export interface ZiWeiStarHoverProps extends React.HTMLAttributes<HTMLDivElement> {
  "data-star-interactive"?: string;
  "data-touch-tooltip-trigger"?: string;
}

export function extractStarName(star: ZiWeiStarLike | null | undefined): string {
  if (!star) return "";
  return typeof star === "string" ? star : star.name || "";
}

function normalizeStarList(raw: unknown): ZiWeiStar[] {
  if (!Array.isArray(raw)) return [];
  const out: ZiWeiStar[] = [];
  for (const item of raw) {
    if (typeof item === "string") {
      if (item) out.push({ name: item });
      continue;
    }
    const rec = asRecord(item);
    if (!rec) continue;
    const name = asString(rec.name);
    if (!name) continue;
    const star: ZiWeiStar = { name };
    if (typeof rec.starlight === "string") star.starlight = rec.starlight;
    if (typeof rec.sihua === "string") star.sihua = rec.sihua;
    if (
      rec.type === "main" ||
      rec.type === "assist" ||
      rec.type === "evil" ||
      rec.type === "small"
    ) {
      star.type = rec.type;
    }
    out.push(star);
  }
  return out;
}

function normalizeDirection(raw: unknown): [number, number] | undefined {
  if (!Array.isArray(raw) || raw.length < 2) return undefined;
  const start = asNumber(raw[0]);
  const end = asNumber(raw[1]);
  if (start === null || end === null) return undefined;
  return [start, end];
}

function normalizeSmallDirection(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const out: number[] = [];
  for (const v of raw) {
    const num = asNumber(v);
    if (num !== null) out.push(num);
  }
  return out;
}

export function normalizeZiWeiHouses(rawHouses: unknown): ZiWeiHouseData[] {
  if (!Array.isArray(rawHouses)) return [];
  return rawHouses.map((entry) => {
    const raw = (asRecord(entry) ?? {}) as ZiWeiHouseLike;
    return {
      name: asString(raw.name),
      ganzi: asString(raw.ganzi),
      phase: typeof raw.phase === "string" ? raw.phase : undefined,
      isLife: Boolean(raw.isLife ?? raw.is_life),
      isBody: Boolean(raw.isBody ?? raw.is_body),
      direction: normalizeDirection(raw.direction),
      smallDirection: normalizeSmallDirection(raw.smallDirection ?? raw.small_direction),
      starsMain: normalizeStarList(raw.starsMain ?? raw.stars_main),
      starsAssist: normalizeStarList(raw.starsAssist ?? raw.stars_assist),
      starsEvil: normalizeStarList(raw.starsEvil ?? raw.stars_evil),
      starsSmall: normalizeStarList(raw.starsSmall ?? raw.stars_small),
      starsOthersGood: normalizeStarList(raw.starsOthersGood ?? raw.stars_others_good),
      starsOthersBad: normalizeStarList(raw.starsOthersBad ?? raw.stars_others_bad),
    };
  });
}

export function asResultEnvelope(value: unknown): ZiWeiResultEnvelope {
  const rec = asRecord(value);
  return rec ? (rec as ZiWeiResultEnvelope) : {};
}

export function asZiWeiChartLike(value: unknown): ZiWeiChartLike | null {
  const rec = asRecord(value);
  return rec ? (rec as ZiWeiChartLike) : null;
}
