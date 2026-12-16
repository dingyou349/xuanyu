import { useEffect, useState } from "react";
import { invokeQizhengElectionRpc } from "./qizhengElectionRpc";
import type { QizhengBody } from "./qizhengTypes";

export interface QizhengElectionPanInput {
  enabled: boolean;
  date?: string;
  time?: string;
  staticDate?: string;
  staticTime?: string;
  zone?: string;
  latitude?: string | number | null;
  longitude?: string | number | null;
  eleLifeMode?: string;
  eleLifeCustomTime?: string;
  nodeType?: string;
  lilithType?: string;
  transitObjects?: readonly QizhengBody[] | null;
}

export interface QizhengElectionPlanet {
  id: string;
  label: string;
  lonTropical: number;
  lat: number;
  speedLon: number;
  retrograde: boolean;
  azimuth: number;
  altitudeTrue: number;
  altitudeAppa: number;
}

export interface QizhengElectionPanData {
  planets: QizhengElectionPlanet[];
  jdUt: number;
  housesBySystem: Record<string, number[]>;
  staticHousesBySystem: Record<string, number[]> | null;
  staticAsc: number | null;
  stellarLon: { name: string; lon: number }[] | null;
  ascmc: { asc: number | null; mc: number | null };
  rise: Record<string, string | number | null>;
  lifeDeg: number | null;
  lifeJd: number;
  sunAzimuthSpeedDegPerMin: number;
  trueSolarTime: string | null;
  equationOfTimeMin: number;
  skippedExtraBodies?: number[];
}

type PanState = { key: string; data?: QizhengElectionPanData; error?: string };

export function parseQizhengElectionCoordinate(value: string | number | null | undefined, axis: "lat" | "lon"): number | null {
  if (value === null || value === undefined) return null;
  let result: number;
  if (typeof value === "number") {
    result = value;
  } else {
    const text = value.trim();
    if (!text) return null;
    const compass = /^(\d+(?:\.\d+)?)([nsew])(\d+(?:\.\d+)?)?(?::(\d+(?:\.\d+)?))?$/i.exec(text);
    if (compass) {
      const direction = compass[2].toLowerCase();
      if (axis === "lat" ? !"ns".includes(direction) : !"ew".includes(direction)) return null;
      const minute = Number(compass[3] || 0);
      const second = Number(compass[4] || 0);
      if (minute >= 60 || second >= 60) return null;
      result = (direction === "s" || direction === "w" ? -1 : 1) *
        (Number(compass[1]) + minute / 60 + second / 3600);
    } else if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) {
      result = Number(text);
    } else {
      return null;
    }
  }
  return Number.isFinite(result) && Math.abs(result) <= (axis === "lat" ? 90 : 180) ? result : null;
}

function numeric(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

function electionExtraBodies(objects: readonly QizhengBody[] | null | undefined) {
  const rows = Array.isArray(objects) ? objects : [];
  const extras: { id: string; label: string; lon: number; lat: number; speed: number }[] = [];
  for (const [id, label] of [["PurpleClouds", "炁"], ["Uranus", "天"], ["Neptune", "海"], ["Pluto", "冥"]]) {
    const object = rows.find(row => row?.id === id || (id === "PurpleClouds" && row?.id === "Purple Clouds"));
    const lon = numeric(object?.lon);
    if (lon === null) continue;
    extras.push({ id, label, lon,
      lat: id === "PurpleClouds" ? 0 : numeric(object?.lat) ?? 0,
      speed: id === "PurpleClouds" ? 0 : numeric(object?.lonspeed) ?? 0 });
  }
  return extras;
}

/** Fetch the same dynamic/static wheel state as the reference seven-planet workbench. */
export function useQizhengElectionPan(input: QizhengElectionPanInput): {
  data: QizhengElectionPanData | null; loading: boolean; error: string | null;
} {
  const [state, setState] = useState<PanState | null>(null);
  const lat = parseQizhengElectionCoordinate(input.latitude, "lat");
  const lon = parseQizhengElectionCoordinate(input.longitude, "lon");
  const complete = !!(input.date && input.time && input.staticDate && input.staticTime && input.zone)
    && lat !== null && lon !== null;
  const request = complete ? {
    date: input.date, time: input.time, staticDate: input.staticDate, staticTime: input.staticTime,
    zone: input.zone, gpsLat: lat, gpsLon: lon,
    eleLifeMode: ["sunrise", "noon", "sunset", "custom"].includes(input.eleLifeMode || "")
      ? input.eleLifeMode : "sunrise",
    ...(input.eleLifeCustomTime ? { eleLifeCustomTime: input.eleLifeCustomTime } : {}),
    nodeType: input.nodeType === "true" ? "true" : "mean",
    lilithType: input.lilithType === "true" ? "true" : "mean",
    ayanamsaDeg: 0,
    extraBodies: electionExtraBodies(input.transitObjects),
  } : null;
  // Key the visible result by the complete request so an old response cannot
  // appear under a different time, location, option or set of transit bodies.
  const key = request ? JSON.stringify(request) : "";

  useEffect(() => {
    if (!input.enabled || !key) {
      setState(null);
      return;
    }
    let cancelled = false;
    setState({ key });
    void invokeQizhengElectionRpc<unknown>("qizhengelection/pan", JSON.parse(key))
      .then(value => {
        if (!value || typeof value !== "object" || !Array.isArray((value as QizhengElectionPanData).planets)) {
          throw new Error("择日盘回包缺少星体数据");
        }
        if (!cancelled) setState({ key, data: value as QizhengElectionPanData });
      })
      .catch(reason => {
        if (!cancelled) setState({ key, error: reason instanceof Error ? reason.message : String(reason) });
      });
    return () => { cancelled = true; };
  }, [input.enabled, key]);

  if (!input.enabled) return { data: null, loading: false, error: null };
  if (!complete) return { data: null, loading: false, error: "择日盘需要完整时刻、时区和有效经纬度。" };
  if (!state || state.key !== key || (!state.data && !state.error)) return { data: null, loading: true, error: null };
  return { data: state.data ?? null, loading: false, error: state.error ?? null };
}
