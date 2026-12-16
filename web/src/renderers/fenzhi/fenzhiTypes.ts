import type { Chart } from "../../types";
import { createNativeTableCache } from "../../platform/nativeTableCache";
import { parseCoordinateDegrees } from "../../platform/coordinateDegrees";
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from "../../platform/yizhangjing/dayBoundary.js";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS } from "../astroSettings/astroOriginalSettingsOptions";
import { ayanamsaParamOf, canonicalAyanamsa, isSiderealZodiacal, userAyanParamsFrom } from "../astroSettings/astroCustomAyanamsa";
import type { FenZhiChartOptions, FenZhiPlace } from "./FenZhiSettings";
import type { SolarTermItem } from "./fenZhiEngine";

export const OVERVIEW = "二十四节气" as const;
export const CHART_VIEWS = ["星盘", "宿盘", "3D盘"] as const;
export const VIEWS = [OVERVIEW, ...CHART_VIEWS] as const;
export type FenZhiView = typeof VIEWS[number];
export type FenZhiChartView = typeof CHART_VIEWS[number];
export type SourceParams = Chart["params"] & Record<string, unknown>;

export const EMPTY_ROWS: SolarTermItem[] = [];
export const DEFAULT_PLACE: FenZhiPlace = {
  latitude: 26 + 4 / 60,
  longitude: 119 + 19 / 60,
  zone: "+08:00",
  name: "福州",
};

export interface FenZhiChartObject {
  id?: string;
  name?: string;
  lon?: number | string;
  longitude?: number | string;
  house?: number | string;
  lonspeed?: number | string;
  speed?: number | string;
  [key: string]: unknown;
}

export interface FenZhiChartHouse {
  id?: string;
  name?: string;
  lon?: number | string;
  longitude?: number | string;
  [key: string]: unknown;
}

export interface FenZhiSeasonChartBody {
  date?: { jd?: number; [key: string]: unknown };
  objects?: FenZhiChartObject[];
  houses?: FenZhiChartHouse[];
  zodiacal?: unknown;
  hsys?: unknown;
  isDiurnal?: boolean;
  [key: string]: unknown;
}

export interface FenZhiSeasonResult {
  chart?: FenZhiSeasonChartBody;
  aspects?: {
    normalAsp?: Record<string, unknown>;
    [key: string]: unknown;
  };
  bodies?: unknown[];
  orbits?: unknown;
  eps?: number;
  nodes?: unknown;
  [key: string]: unknown;
}

export interface FenZhiSeasonParams {
  date?: string;
  time?: string;
  zone?: string;
  ad?: number | string;
  latitude?: number | string;
  longitude?: number | string;
  zodiacal?: unknown;
  hsys?: unknown;
  [key: string]: unknown;
}

export interface FenZhiSeasonalChart {
  nativeSwiss?: boolean;
  completeOriginalJieqiAvailable?: boolean;
  result?: FenZhiSeasonResult;
  chart?: FenZhiSeasonChartBody;
  params?: FenZhiSeasonParams;
  sourceJD?: number;
  [key: string]: unknown;
}

export const requestKey = (input: unknown) => JSON.stringify(input);
export const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
export const readDayRules = () => ({
  after23NewDay: defaultAfter23NewDay(),
  lateZiHourUseNextDay: defaultLateZiHourUseNextDay(),
});

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export const createSeasonCache = () =>
  createNativeTableCache<Record<string, unknown>, FenZhiSeasonalChart>("jieqi/season-real-swiss", requestKey, (value) => {
    const result = isRecord(value) ? (value as FenZhiSeasonalChart) : null;
    if (!result?.nativeSwiss || !result.result?.chart || result.completeOriginalJieqiAvailable === true) {
      throw Error("分至星盘回包不完整");
    }
    return result;
  });

export const createSeasonSpaceCache = () =>
  createNativeTableCache<Record<string, unknown>, Record<string, unknown>>("chart3d", requestKey, (value) => {
    const scene = isRecord(value) ? value : null;
    if (scene?.center !== "geo" || !Array.isArray(scene.bodies) || !scene.bodies.length || !Number.isFinite(scene.jd)) {
      throw Error("天体三维坐标暂未返回，请稍后重试");
    }
    return scene;
  });

export function formatCompactGeoCoord(value: number, positive: string, negative: string): string {
  const totalMinutes = Math.round(Math.abs(value) * 60);
  const degrees = Math.floor(totalMinutes / 60);
  const minutes = String(totalMinutes % 60).padStart(2, "0");
  return `${degrees}°${minutes}′${value < 0 ? negative : positive}`;
}

export function sourcePlace(params?: Chart["params"]): FenZhiPlace {
  const latitude = parseCoordinateDegrees(params?.latitude ?? params?.lat, "latitude");
  const longitude = parseCoordinateDegrees(params?.longitude ?? params?.lon, "longitude");
  if (latitude === undefined || longitude === undefined || !params?.zone) return DEFAULT_PLACE;
  return { latitude, longitude, zone: String(params.zone), name: String(params.cityName ?? params.place ?? "") };
}

export function sourceChartOptions(params?: SourceParams): FenZhiChartOptions {
  const hsys = String(params?.hsys ?? "");
  const house = ASTRO_FULL_HOUSE_SYSTEMS.find(
    (option) => String(option.value) === hsys || option.label.startsWith(`${hsys} (`) || option.label === hsys,
  );
  const ayanamsa = canonicalAyanamsa(ayanamsaParamOf(params));
  const custom = userAyanParamsFrom((key) => params?.[key] ?? params?.options?.[key]);
  return {
    hsys: house?.value ?? 1,
    zodiacal: isSiderealZodiacal(params?.zodiacal) ? 1 : 0,
    siderealAyanamsa: ASTRO_SIDEREAL_AYANAMSA_OPTIONS.some((option) => option.value === ayanamsa) ? ayanamsa : "lahiri",
    userAyanT0: String(custom.userAyanT0 ?? ""),
    userAyanDeg: String(custom.userAyanDeg ?? ""),
  };
}
