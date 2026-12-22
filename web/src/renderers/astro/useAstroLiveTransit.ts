import { useCallback, useEffect, useMemo, useState } from "react";
import type { Chart } from "../../types";
import {
  buildVerifiedAstroRadix,
  chartZoneCurrentCivil,
  predictiveNatalZodiacal,
} from "./astroOriginalRadixParams";
import { classicalBackendOverridesFromPlain } from "../astroClassical/classicalChartGlobals.js";
import { invokeAstroPredictiveNative } from "../../direction/astroPredictiveNativeRpc";
import { loadDirectionCalculation } from "../../direction/directionCalculationCache";
import { transitOrbDefault } from "../../direction/transitOrbFollow";
import {
  asRecord,
  asString,
  type AstroHouseCusp,
  type AstroPointObject,
  type UnknownRecord,
} from "../../direction/directionTypes";

export interface LiveTransitResult {
  date: string;
  pos?: { lat: number; lon: number };
  chart?: { objects?: AstroPointObject[]; aspects?: unknown[] };
  dirParams?: UnknownRecord;
  lots?: unknown[];
  dirChart?: {
    params?: UnknownRecord;
    chart?: { objects?: AstroPointObject[]; houses?: AstroHouseCusp[] };
    lots?: unknown[];
    aspects?: unknown;
    guoStarSect?: unknown;
  };
}

export interface LiveTransitWheel {
  result: {
    chart: { objects?: AstroPointObject[]; houses?: AstroHouseCusp[] };
    params: UnknownRecord;
    lots: unknown[];
    aspects?: unknown;
    guoStarSect?: unknown;
  };
}

function buildLiveTransitWheel(data: LiveTransitResult): LiveTransitWheel | null {
  const dir = data?.dirChart;
  if (!dir?.chart || !Array.isArray(dir.chart.objects) || !dir.chart.objects.length) {
    return null;
  }
  return {
    result: {
      chart: dir.chart,
      params: dir.params || data.dirParams || {},
      lots: dir.lots || data.lots || [],
      aspects: dir.aspects,
      guoStarSect: dir.guoStarSect,
    },
  };
}

export function useAstroLiveTransit(chart: Chart, active: boolean) {
  const chartRec = asRecord(chart);
  const calcId = asString(chartRec.calculationId) || undefined;
  const { params, hasBirth, reason } = useMemo(() => buildVerifiedAstroRadix(chart), [chart]);
  const [refreshTick, setRefreshTick] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<{
    chartKey: string;
    result: LiveTransitResult;
    wheel: LiveTransitWheel;
    zone: string;
  } | null>(null);

  const chartKey = `${calcId ?? ""}:${params.date ?? ""}:${params.time ?? ""}:${params.zone ?? ""}:${params.lat ?? ""}:${params.lon ?? ""}`;

  const refreshNow = useCallback(() => {
    setRefreshTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!active) return;
    if (!hasBirth) {
      setError(reason || "缺少完整本命资料，无法计算实时行运。");
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);

    const zone = String(params.zone || "+08:00");
    let nowCivil: { date: string; time: string };
    try {
      nowCivil = chartZoneCurrentCivil(new Date(), zone);
    } catch {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      nowCivil = {
        date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
        time: `${pad(now.getHours())}:${pad(now.getMinutes())}:00`,
      };
    }
    const minuteTime = `${nowCivil.time.slice(0, 5)}:00`;

    const chartResultParams = asRecord(asRecord(chartRec.result).params);
    const dirLat = String(params.lat ?? params.latitude ?? chartResultParams.lat ?? "");
    const dirLon = String(params.lon ?? params.longitude ?? chartResultParams.lon ?? "");
    const classical = classicalBackendOverridesFromPlain({
      ...asRecord(params.options),
      ...Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined)),
    });
    const orb = transitOrbDefault();
    const request = {
      method: "transits",
      params: {
        ...params,
        ...classical,
        zodiacal: predictiveNatalZodiacal(chart, params.zodiacal),
        datetime: `${nowCivil.date} ${minuteTime}`,
        dirZone: zone,
        dirLat,
        dirLon,
        asporb: Number.isFinite(orb) && (orb > 0 || orb === -1) ? orb : 1,
      },
    };

    loadDirectionCalculation(
      calcId,
      "predictive:live-transit",
      request,
      () => invokeAstroPredictiveNative<LiveTransitResult>("astro_predictive_native", request),
      {
        bypass: refreshTick > 0,
        cacheable: (val) => Boolean(val?.date && buildLiveTransitWheel(val)),
      },
    )
      .then((result) => {
        if (cancelled) return;
        const wheel = buildLiveTransitWheel(result);
        if (!wheel || !result.date) {
          throw new Error("未能获取到此刻行运星盘");
        }
        setData({ chartKey, result, wheel, zone });
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [active, hasBirth, reason, params, chart, calcId, chartKey, refreshTick]);

  const currentData = data && data.chartKey === chartKey ? data : null;

  return {
    loading,
    error,
    result: currentData?.result ?? null,
    wheel: currentData?.wheel ?? null,
    zone: currentData?.zone ?? String(params.zone || "+08:00"),
    momentLabel: currentData?.result.date ?? "",
    params,
    refreshNow,
  };
}
