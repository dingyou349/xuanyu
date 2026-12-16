import { useCallback, useEffect, useRef, useState } from "react";
import { isMundaneCase } from "../../platform/mundane/mundaneCase";
import { momentKey, normalizeDateText, normalizeTimeText } from "../../platform/election";
import type { ElectionGeo } from "../../platform/election/electionNative";
import { stripDivinationClassical } from "../horary/useDivinationClassical";
import {
  MUNDANE_MAIN_PLANET_CN,
  MundaneBackendUnavailableError,
  PLANET_CN,
  PLANET_CN_V,
  PLANET_GLYPH,
  SIGN_KEYS,
  SIGNS,
  mundaneFactsOf,
} from "../../platform/mundane/index";
import type {
  MundaneAscendingRuler,
  MundaneBackendTask,
  MundaneCaseExtra,
  MundaneCaseSeed,
  MundaneChartResult,
  MundaneFacts,
  MundaneRecord,
} from "./mundaneTypes";

export const BE_HINT = "本地计算服务暂未返回结果，请稍后重试。";

export function asRecord(value: unknown): MundaneRecord | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as MundaneRecord) : null;
}

export function unwrapResult(response: unknown): unknown {
  const rec = asRecord(response);
  return rec && "Result" in rec && rec.Result !== undefined ? rec.Result : response;
}

export function coordinateValue(raw: unknown, axis: "lat" | "lon"): number | null {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const match = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(text);
  let result: number;
  if (match) {
    const marker = match[2].toLowerCase(), minute = Number(match[3]), second = Number(match[4] || 0);
    if (!(axis === "lat" ? /[ns]/ : /[ew]/).test(marker) || minute >= 60 || second >= 60) return null;
    result = (Number(match[1]) + minute / 60 + second / 3600) * (marker === "s" || marker === "w" ? -1 : 1);
  } else {
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
    result = Number(text);
  }
  return Number.isFinite(result) && Math.abs(result) <= (axis === "lat" ? 90 : 180) ? result : null;
}

/** 从 props.chart 规整出星盘结果对象；只搬运，不补造字段。 */
export function mundaneValueOf(chart: unknown): MundaneChartResult | null {
  const rec = asRecord(chart);
  if (!rec) return null;
  const inner = asRecord(rec.result);
  if (inner && inner.chart) return inner as MundaneChartResult;
  if (rec.chart) return rec as MundaneChartResult;
  return null;
}

export function readMundaneCaseSeed(chart: unknown): MundaneCaseSeed | null {
  if (!isMundaneCase(chart)) return null;
  const chartRec = asRecord(chart);
  const result = mundaneValueOf(chart);
  const params = asRecord(chartRec?.params) || {};
  const date = normalizeDateText(String(params.date || ""));
  const time = normalizeTimeText(String(params.time || ""));
  const zone = String(params.zone || "");
  const lat = String(params.lat ?? params.latitude ?? "");
  const lon = String(params.lon ?? params.longitude ?? "");
  if (!result || !momentKey(date, time) || !/^[+-]\d{2}:\d{2}$/.test(zone)
    || coordinateValue(lat, "lat") === null || coordinateValue(lon, "lon") === null) return null;
  const settings = asRecord(chartRec?.settings);
  const extra = (asRecord(settings?.extra) || {}) as MundaneCaseExtra;
  return {
    result: { ...result, params: { ...stripDivinationClassical(result.params), ...params } },
    params,
    date,
    time,
    zone,
    lat,
    lon,
    extra,
  };
}

// Identify the calculation frame independently of any fields omitted by the service response.
export function mundaneFrameKey(
  geo: Pick<ElectionGeo, "hsys" | "zodiacal" | "siderealAyanamsa" | "tradition" | "userAyanT0" | "userAyanDeg" | "backendOverrides">,
): string {
  const zodiacal = geo.zodiacal ?? 0;
  const ayanamsa = zodiacal === 1 ? geo.siderealAyanamsa || "" : "";
  return JSON.stringify([
    geo.hsys ?? 0,
    zodiacal,
    ayanamsa,
    geo.tradition ?? 1,
    ayanamsa === "user" ? geo.userAyanT0 ?? null : null,
    ayanamsa === "user" ? geo.userAyanDeg ?? null : null,
    geo.backendOverrides || {},
  ]);
}

export const caseYear = (value: unknown, fallback: number): number =>
  Number.isInteger(value) && Number(value) >= -3000 && Number(value) <= 3000 ? Number(value) : fallback;

const signTable = SIGNS as Record<string, { cn?: string; modality?: string; domicile?: string } | undefined>;
const glyphTable = PLANET_GLYPH as Record<string, string | undefined>;
const planetCnTable = PLANET_CN as Record<string, string | undefined>;
const planetCnVTable = PLANET_CN_V as Record<string, string | undefined>;
const mainPlanetCnTable = MUNDANE_MAIN_PLANET_CN as Record<string, string | undefined>;

export const signCnOf = (key: string): string => signTable[key]?.cn || key;
export const glyphOf = (key: string): string => glyphTable[key] || "";
export const pcn = (key: string): string => planetCnTable[String(key || "").toLowerCase()] || key;
export const pcnV = (key: string): string => planetCnVTable[String(key || "").toLowerCase()] || key;

/** 上升座 → 年主星（同源 buildFacts + SIGNS 口径）。 */
export function ascendingRulerOf(result: MundaneChartResult | null): MundaneAscendingRuler | null {
  try {
    const facts = mundaneFactsOf(result) as MundaneFacts | null;
    if (!facts || !facts.meta) return null;
    const key = facts.meta.ascSign
      || (facts.meta.ascLon != null ? SIGN_KEYS[Math.floor((((facts.meta.ascLon % 360) + 360) % 360) / 30)] : null);
    const sign = key ? signTable[key] : null;
    if (!key || !sign) return null;
    const domicile = sign.domicile || "";
    return {
      signKey: key,
      signCn: sign.cn || key,
      modality: sign.modality || "",
      rulerKey: domicile,
      rulerCn: mainPlanetCnTable[domicile] || domicile,
    };
  } catch {
    return null;
  }
}

/** 后端任务的统一状态：任何失败都落到 err（面板据此显式提示）。 */
export function useBackendTask<T>(): MundaneBackendTask<T> {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [data, setData] = useState<T | null>(null);
  const sequence = useRef(0);
  const run = useCallback(async (job: (isCurrent: () => boolean) => Promise<T>) => {
    const token = ++sequence.current;
    setBusy(true); setErr(""); setData(null);
    try {
      const next = await job(() => token === sequence.current);
      if (token === sequence.current) setData(next);
    } catch (error: unknown) {
      if (token === sequence.current) {
        setData(null);
        const msg = error instanceof Error ? error.message : String(error);
        setErr(error instanceof MundaneBackendUnavailableError ? BE_HINT : msg);
      }
    } finally {
      if (token === sequence.current) setBusy(false);
    }
  }, []);
  const invalidate = useCallback(() => { sequence.current++; setBusy(false); setData(null); setErr(""); }, []);
  useEffect(() => () => { sequence.current++; }, []);
  return { busy, err, data, run, invalidate };
}
