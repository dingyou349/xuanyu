import { useEffect, useState } from "react";
import { requestSanshiZiweiChart } from "../../platform/sanshi/ziweiSihua";
import type { SanshiWorkspace } from "../../platform/sanshiCase";
import type { QimenCalendarSource } from "../../platform/qimen/qimenAdapter";
import { requestQimenWorkspacePan, resolveQimenCalendar } from "../../platform/qimen/qimenWorkspace";
import { resolveQimenRoute } from "../../platform/qimen/route";
import { buildTaiyiBackendRequest } from "../../platform/taiyi/backendRequest";
import { extractTaiyiEpochRefusal, resolveTaiyiDayConst, resolveTaiyiYearBound } from "../../platform/taiyi/compute";
import { calculateChartNative } from "../../platform/tauriBridge";
import type { DivinationMoment } from "../shared/DivinationTimeField";
import { decimalCoordinate, isRecord, type SanshiSourceChart } from "./sanshiTypes";

interface SanshiAstroNativeReply {
  result?: {
    chart?: {
      objects?: Array<{ id?: string; sign?: string; [key: string]: unknown }>;
      [key: string]: unknown;
    };
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

interface SanshiTaiyiNativeReply {
  result?: Record<string, unknown> | null;
  [key: string]: unknown;
}

export interface UseSanshiSourcesArgs {
  chart?: SanshiSourceChart;
  frozen: SanshiWorkspace | null;
  frozenActive: boolean;
  damagedFrozen: boolean;
  moment: DivinationMoment;
  place: { lon?: number | string; lat?: number | string; cityName: string };
  sex: number;
  timeAlg: number;
  paiPanType: number;
  school: string;
  qijuMethod: string;
  taiyiStyle: number;
  taiyiAccum: number;
  taiyiTimeBasis: "direct" | "trueSolar";
  boundary: { after23NewDay: number; lateZiHourUseNextDay: number };
  extras: Record<string, string | number | boolean>;
  effectiveOptions: Record<string, unknown>;
  readingKey: string;
  retryCount: number;
}

export function useSanshiSources({
  chart,
  frozen,
  frozenActive,
  damagedFrozen,
  moment,
  place,
  sex,
  timeAlg,
  paiPanType,
  school,
  qijuMethod,
  taiyiStyle,
  taiyiAccum,
  taiyiTimeBasis,
  boundary,
  extras,
  effectiveOptions,
  readingKey,
  retryCount,
}: UseSanshiSourcesArgs) {
  // A sanshi envelope is not a star chart. Fetch a reference chart for this
  // exact cast and never reuse an earlier response after the inputs change.
  const customAyanamsa = Number(extras.zodiacal) === 1 && extras.siderealAyanamsa === "user";
  const customT0 = String(extras.userAyanT0 ?? "").trim();
  const customDeg = String(extras.userAyanDeg ?? "").trim();
  const customAyanamsaValid =
    !customAyanamsa || (customT0 !== "" && customDeg !== "" && Number.isFinite(Number(customT0)) && Number.isFinite(Number(customDeg)));
  const astroParams = {
    date: moment.date,
    time: moment.time,
    zone: moment.zone,
    lat: place.lat,
    lon: place.lon,
    gender: sex === 0 ? "female" : "male",
    hsys: Number(extras.hsys),
    zodiacal: Number(extras.zodiacal),
    siderealAyanamsa: String(extras.siderealAyanamsa),
    ...(customAyanamsa && customAyanamsaValid ? { userAyanT0: Number(customT0), userAyanDeg: Number(customDeg) } : {}),
  };
  const astroKey = JSON.stringify([astroParams, customAyanamsaValid, customT0, customDeg]);
  const [astroState, setAstroState] = useState<{ key: string; chart?: SanshiAstroNativeReply; error?: string } | null>(null);

  useEffect(() => {
    if (chart?.kind !== "sanshi") return;
    if (frozenActive || damagedFrozen) return;
    let active = true;
    setAstroState(null);
    if (!customAyanamsaValid) {
      setAstroState({ key: astroKey, error: "请填写有效的自定义参考历元和岁差角。" });
      return () => {
        active = false;
      };
    }
    if (!moment.date || !moment.time || !moment.zone || place.lat == null || place.lon == null) {
      setAstroState({ key: astroKey, error: "缺少起盘时地。" });
      return () => {
        active = false;
      };
    }
    void calculateChartNative<SanshiAstroNativeReply>({ kind: "astrology", name: "三式起课星盘", fullAstrology: true, params: astroParams })
      .then((value) => {
        const bodies = value?.result?.chart?.objects;
        if (!Array.isArray(bodies) || !bodies.some((body) => body?.id === "Sun" && typeof body.sign === "string" && body.sign)) {
          throw new Error("星历盘缺少太阳位置。");
        }
        if (active) setAstroState({ key: astroKey, chart: value });
      })
      .catch((error) => {
        if (active) setAstroState({ key: astroKey, error: error instanceof Error ? error.message : String(error) });
      });
    return () => {
      active = false;
    };
  }, [chart?.kind, astroKey, frozenActive, damagedFrozen, retryCount]);

  const currentAstro: unknown = frozenActive
    ? frozen?.computed.snapshotData?.liurengChartForLr
    : chart?.kind === "sanshi"
      ? astroState?.key === astroKey
        ? astroState.chart
        : null
      : chart;

  const latitude = decimalCoordinate(place.lat, true);
  const longitude = decimalCoordinate(place.lon, false);
  const validCastPlace = Boolean(moment.date && moment.time && moment.zone && latitude !== undefined && longitude !== undefined);
  const needsLiveSources = chart?.kind === "sanshi" && !frozenActive && !damagedFrozen;
  const qimenParams = { ...moment, latitude, longitude, gender: sex === 0 ? "female" : "male", options: effectiveOptions };
  const needsBackendQimen = !resolveQimenRoute(qimenParams, { backendAvailable: true }).needsLocalEngine;

  // Only service inputs belong to this key. Changes to reading, the outer ring or other schools reuse the current Qimen data.
  const qimenCalendarKey = JSON.stringify([moment, latitude, longitude, sex, timeAlg, boundary]);
  const [qimenCalendarState, setQimenCalendarState] = useState<{ key: string; source?: QimenCalendarSource; error?: string } | null>(null);
  useEffect(() => {
    if (chart?.kind !== "sanshi" || frozenActive || damagedFrozen || !validCastPlace) return;
    let active = true;
    setQimenCalendarState(null);
    void resolveQimenCalendar(qimenParams)
      .then((source) => {
        if (active) setQimenCalendarState({ key: qimenCalendarKey, source });
      })
      .catch((error) => {
        if (active) setQimenCalendarState({ key: qimenCalendarKey, error: error instanceof Error ? error.message : String(error) });
      });
    return () => {
      active = false;
    };
  }, [chart?.kind, qimenCalendarKey, frozenActive, damagedFrozen, validCastPlace, retryCount]);

  const currentCalendar = qimenCalendarState?.key === qimenCalendarKey ? qimenCalendarState.source : undefined;
  const qimenKey = JSON.stringify([qimenCalendarKey, paiPanType, school, qijuMethod]);
  const [qimenState, setQimenState] = useState<{ key: string; source?: QimenCalendarSource; error?: string } | null>(null);
  useEffect(() => {
    if (!currentCalendar || chart?.kind !== "sanshi" || frozenActive || damagedFrozen || !needsBackendQimen) return;
    let active = true;
    setQimenState(null);
    void requestQimenWorkspacePan(qimenParams, currentCalendar)
      .then(({ pan }) => {
        if (active) setQimenState({ key: qimenKey, source: { ...currentCalendar, backendPan: pan } });
      })
      .catch((error) => {
        if (active) setQimenState({ key: qimenKey, error: error instanceof Error ? error.message : String(error) });
      });
    return () => {
      active = false;
    };
  }, [chart?.kind, qimenKey, currentCalendar, frozenActive, damagedFrozen, needsBackendQimen]);

  const currentQimen = needsBackendQimen && qimenState?.key === qimenKey ? qimenState.source : undefined;
  const qimenCalendar = currentQimen ?? currentCalendar;
  const qimenServiceError =
    (qimenCalendarState?.key === qimenCalendarKey ? qimenCalendarState.error : undefined) ||
    (needsBackendQimen && qimenState?.key === qimenKey ? qimenState.error : undefined);

  const taiyiKey = JSON.stringify([
    moment,
    place.lat,
    place.lon,
    sex,
    taiyiStyle,
    taiyiAccum,
    taiyiTimeBasis,
    extras.taiyiYearBound,
    extras.taiyiDayConst,
    extras.gameTheory,
    boundary.after23NewDay,
    boundary.lateZiHourUseNextDay,
  ]);
  const [taiyiState, setTaiyiState] = useState<{
    key: string;
    pan?: Record<string, unknown> | null;
    error?: string;
    unavailable?: string;
  } | null>(null);

  useEffect(() => {
    if (chart?.kind !== "sanshi" || frozenActive || damagedFrozen) return;
    let active = true;
    setTaiyiState(null);
    const latNum = decimalCoordinate(place.lat, true);
    const lonNum = decimalCoordinate(place.lon, false);
    if (!moment.date || !moment.time || !moment.zone || latNum === undefined || lonNum === undefined) {
      setTaiyiState({ key: taiyiKey, error: "缺少有效起盘时地。" });
      return () => {
        active = false;
      };
    }
    const request = buildTaiyiBackendRequest({
      params: { ...moment, latitude: latNum, longitude: lonNum },
      style: taiyiStyle,
      tn: taiyiAccum,
      yearBound: resolveTaiyiYearBound(extras.taiyiYearBound),
      dayConst: resolveTaiyiDayConst(extras.taiyiDayConst),
      sex,
      timeBasis: taiyiTimeBasis,
      after23NewDay: boundary.after23NewDay === 1,
      lateZiHourUseNextDay: boundary.lateZiHourUseNextDay === 1,
      gameTheory: Number(extras.gameTheory) === 1,
      includeDisplayMetadata: true,
      name: "三式太乙",
    });
    void calculateChartNative<SanshiTaiyiNativeReply>(request)
      .then((value) => {
        const pan = value?.result;
        const refusal = extractTaiyiEpochRefusal(pan);
        if (refusal) {
          if (active) setTaiyiState({ key: taiyiKey, pan: null, unavailable: refusal });
          return;
        }
        if (!isRecord(pan) || !(Array.isArray(pan.palace16) || pan.kook != null || pan.taiyiPalace != null)) {
          throw new Error("太乙盘暂未生成有效结果，请稍后重试。");
        }
        if (active) setTaiyiState({ key: taiyiKey, pan });
      })
      .catch((error) => {
        const refusal = extractTaiyiEpochRefusal(error);
        if (active) {
          setTaiyiState(
            refusal
              ? { key: taiyiKey, pan: null, unavailable: refusal }
              : { key: taiyiKey, error: error instanceof Error ? error.message : String(error) },
          );
        }
      });
    return () => {
      active = false;
    };
  }, [chart?.kind, taiyiKey, frozenActive, damagedFrozen, retryCount]);

  const currentTaiyi: unknown = frozenActive
    ? frozen?.computed.taiyi
    : taiyiState?.key === taiyiKey
      ? taiyiState.pan
      : null;
  const currentTaiyiUnavailable = frozenActive
    ? frozen?.computed.taiyiUnavailable
    : taiyiState?.key === taiyiKey
      ? taiyiState.unavailable
      : undefined;

  const ziweiKey = JSON.stringify([readingKey, retryCount]);
  const [ziweiState, setZiweiState] = useState<{ key: string; chart?: Record<string, unknown>; error?: string } | null>(null);
  useEffect(() => {
    if (!needsLiveSources || !validCastPlace) return;
    let active = true;
    void requestSanshiZiweiChart({
      ...moment,
      latitude,
      longitude,
      gender: sex === 0 ? "female" : "male",
      timeAlg,
      after23NewDay: boundary.after23NewDay === 1,
      lateZiHourUseNextDay: boundary.lateZiHourUseNextDay === 1,
    })
      .then((zwChart) => {
        if (active) setZiweiState({ key: ziweiKey, chart: zwChart });
      })
      .catch((error) => {
        if (active) setZiweiState({ key: ziweiKey, error: error instanceof Error ? error.message : String(error) });
      });
    return () => {
      active = false;
    };
  }, [needsLiveSources, validCastPlace, ziweiKey]);

  const currentZiwei = ziweiState?.key === ziweiKey ? ziweiState.chart : undefined;
  const astroError = astroState?.key === astroKey ? astroState.error : undefined;
  const taiyiError = taiyiState?.key === taiyiKey ? taiyiState.error : undefined;
  const ziweiError = ziweiState?.key === ziweiKey ? ziweiState.error : undefined;
  const sourceError =
    needsLiveSources && validCastPlace
      ? [
          qimenServiceError && `奇门服务：${qimenServiceError}`,
          astroError && `星历盘：${astroError}`,
          taiyiError && `太乙推算：${taiyiError}`,
          ziweiError && `紫微四化：${ziweiError}`,
        ]
          .filter(Boolean)
          .join(" · ")
      : "";
  const pendingSources =
    needsLiveSources &&
    validCastPlace &&
    ((!qimenServiceError && (!qimenCalendar || (needsBackendQimen && !currentQimen))) ||
      (!currentAstro && !astroError) ||
      (!currentTaiyi && !taiyiError && !currentTaiyiUnavailable) ||
      (!currentZiwei && !ziweiError));

  return {
    validCastPlace,
    needsLiveSources,
    currentAstro,
    qimenCalendar,
    currentTaiyi,
    currentTaiyiUnavailable,
    currentZiwei,
    sourceError,
    pendingSources,
  };
}
