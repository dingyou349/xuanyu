import { parseCivilInputDate } from "../platform/calendar/civilCalendar";
import { readDirectionSettings, writeDirectionSettings } from "./directionSettingsStore";
import { coordinateNumber, validLocationCoordinate } from "./returnInputs";
import type { TechniqueResult } from "../techniques/protocol";
import type { AstroChartBody, UnknownRecord } from "./directionTypes";

export type ReturnKind = "solar" | "lunar";

export type ReturnPoint = { id: string; lon: number; sign?: string; signlon?: number; house?: string };

export type ReturnSide = {
  date: string;
  pos?: { lat?: number; lon?: number };
  techniqueResult?: TechniqueResult;
  chart?: { objects: ReturnPoint[]; aspects?: unknown };
  dirParams?: {
    date?: string;
    time?: string;
    zone?: string;
    lat?: string;
    lon?: string;
    hsys?: number;
    [key: string]: unknown;
  };
  lots?: ReturnPoint[];
  dirChart?: {
    chart?: AstroChartBody;
    lots?: ReturnPoint[];
    params?: UnknownRecord;
    aspects?: UnknownRecord;
    guoStarSect?: unknown;
    [key: string]: unknown;
  };
  secLuneReturn?: ReturnSide | null;
};

export type ReturnWheelEnvelope = {
  result: {
    chart: AstroChartBody;
    params: UnknownRecord;
    lots: ReturnPoint[];
    aspects?: UnknownRecord;
    guoStarSect?: unknown;
  };
};

export type ReturnView = "singlechart" | "nautalchart" | "doublechart" | "secsinglechart" | "secdoublechart";
export type ReturnStep = "1y" | "1mo";

export type ReturnPanelSession = {
  view: ReturnView;
  step: ReturnStep;
  orb: number;
  useOtherLocation: boolean;
  returnLat: string;
  returnLon: string;
  locationSource: string;
  natalSeed?: string;
  selectedDate?: string;
  selectedTime?: string;
  returnZone?: string;
};

export function retainedReturnLocation(
  session: Pick<ReturnPanelSession, "useOtherLocation" | "returnLat" | "returnLon" | "locationSource"> | undefined,
  lat: string,
  lon: string,
) {
  if (!session) return { useOtherLocation: false, returnLat: lat, returnLon: lon };
  let oldLat = lat;
  let oldLon = lon;
  try {
    const value = JSON.parse(session.locationSource);
    if (Array.isArray(value)) {
      oldLat = String(value[1] ?? lat);
      oldLon = String(value[2] ?? lon);
    }
  } catch {
    /* Fall back to current natal coordinates. */
  }
  const valid =
    validLocationCoordinate(oldLat, 90) &&
    validLocationCoordinate(oldLon, 180) &&
    validLocationCoordinate(lat, 90) &&
    validLocationCoordinate(lon, 180);
  const moved =
    valid &&
    (Math.abs(coordinateNumber(oldLat) - coordinateNumber(lat)) > 1e-8 ||
      Math.abs(coordinateNumber(oldLon) - coordinateNumber(lon)) > 1e-8);
  return {
    useOtherLocation: session.useOtherLocation || moved,
    returnLat:
      !session.useOtherLocation && moved
        ? oldLat
        : !session.useOtherLocation && !validLocationCoordinate(session.returnLat, 90)
          ? lat
          : session.returnLat,
    returnLon:
      !session.useOtherLocation && moved
        ? oldLon
        : !session.useOtherLocation && !validLocationCoordinate(session.returnLon, 180)
          ? lon
          : session.returnLon,
  };
}

export function readReturnInverse(kind: ReturnKind): boolean {
  const value = readDirectionSettings()[kind === "solar" ? "solarReturnInverse" : "lunarReturnInverse"];
  return typeof value === "boolean" ? value : true;
}

export function saveReturnInverse(kind: ReturnKind, inverse: boolean): void {
  writeDirectionSettings({ [kind === "solar" ? "solarReturnInverse" : "lunarReturnInverse"]: inverse }, false);
}

export function wheelOfReturnSide(side?: ReturnSide | null): ReturnWheelEnvelope | null {
  const dir = side?.dirChart;
  const chart = dir?.chart;
  if (!chart || !Array.isArray(chart.objects) || chart.objects.length === 0) return null;
  return {
    result: {
      chart,
      params: dir?.params || side?.dirParams || {},
      lots: dir?.lots || side?.lots || [],
      aspects: dir?.aspects,
      guoStarSect: dir?.guoStarSect,
    },
  };
}

export function validReturnResult(result: ReturnSide): boolean {
  const stamp = String(result?.date || "").trim();
  const parts = /^(-?\d{1,6}[-/]\d{1,2}[-/]\d{1,2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(stamp);
  return (
    Boolean(parts) &&
    Boolean(parseCivilInputDate(parts![1])) &&
    Number(parts![2]) < 24 &&
    Number(parts![3]) < 60 &&
    Number(parts![4] || 0) < 60 &&
    Boolean(wheelOfReturnSide(result))
  );
}
