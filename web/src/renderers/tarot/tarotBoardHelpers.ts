import type { Chart } from "../../types";
import type { PhysicalDrawnRowInput } from "./TarotSidebarSettings";
import {
  nativeEndpoint,
  type NativeStarqueRequest,
  type TarotDrawnEntry,
} from "./starqueNativeContract";
import { getDeckCards } from "./engine/deckRegistry.js";
import { newEntropySeed, TAROT_ENTROPY_BYTES } from "../../platform/castRandom";
import {
  parseNativeTarotArchive,
  type NativeTarotArchive,
  type NativeTarotContext,
} from "./starqueNativeArchive";
import { chartZoneCurrentCivil, shiftAstroCivilTime } from "../shared/civilTime";
import { parseCoordinateDegrees } from "../../platform/coordinateDegrees";
import { asRecord } from "./tarotRecordHelpers";

function timeStamp(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    date.getFullYear() +
    "-" +
    pad(date.getMonth() + 1) +
    "-" +
    pad(date.getDate()) +
    " " +
    pad(date.getHours()) +
    ":" +
    pad(date.getMinutes()) +
    ":" +
    pad(date.getSeconds())
  );
}

function sourceCoordinate(value: string, axis: "latitude" | "longitude"): string {
  if (!value.trim()) return "";
  const coordinate = parseCoordinateDegrees(value, axis);
  if (coordinate === undefined) return "";
  const seconds = Math.round(Math.abs(coordinate) * 3600);
  const degrees = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const direction = axis === "latitude" ? (coordinate < 0 ? "s" : "n") : coordinate < 0 ? "w" : "e";
  return `${degrees}${direction}${String(minutes).padStart(2, "0")}`;
}

export function sourceSeed(time: string, chart?: Chart, geo?: { lat: string; lon: string }): string {
  // Original TarotMain.seedFromFields order: name|date|time|lat|lon.
  const [date, clock] = time.split(" ");
  const parts = [
    chart?.name || "",
    date || "",
    clock || "",
    sourceCoordinate(geo?.lat || "", "latitude"),
    sourceCoordinate(geo?.lon || "", "longitude"),
  ].filter(Boolean);
  return parts.length ? parts.join("|") : "xuanyu-tarot-default";
}

export function coordinateText(value: unknown, axis: "latitude" | "longitude"): string {
  const number = parseCoordinateDegrees(value, axis);
  return number === undefined ? "" : String(number);
}

export function initialTime(chart?: Chart, previous?: Record<string, unknown> | null): string {
  if (typeof previous?.castTime === "string" && previous.castTime) return previous.castTime;
  if (chart?.params?.date && chart?.params?.time) {
    const clock = String(chart.params.time);
    return `${chart.params.date} ${/^\d{2}:\d{2}$/.test(clock) ? `${clock}:00` : clock}`;
  }
  try {
    const now = chartZoneCurrentCivil(new Date(), String(chart?.params?.zone || ""));
    return `${now.date} ${now.time}`;
  } catch {
    return timeStamp(new Date());
  }
}

export function validateContext(context: NativeTarotContext): NativeTarotContext {
  const match = /^(-?\d{4,6}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(context.castTime.trim());
  if (!match) throw new Error("时间格式须为 YYYY-MM-DD HH:mm:ss，无法确认当前时地");
  shiftAstroCivilTime(match[1], match[2], "1m", 1);
  if (context.lat.trim() && parseCoordinateDegrees(context.lat, "latitude") === undefined)
    throw new Error("请输入有效纬度");
  if (context.lon.trim() && parseCoordinateDegrees(context.lon, "longitude") === undefined)
    throw new Error("请输入有效经度");
  if (context.zone.trim()) chartZoneCurrentCivil(new Date(), context.zone);
  return {
    ...context,
    castTime: context.castTime.trim(),
    lat: context.lat.trim(),
    lon: context.lon.trim(),
    zone: context.zone.trim(),
  };
}

export function nextRandomSeed(): string {
  return newEntropySeed(TAROT_ENTROPY_BYTES);
}

export function drawnToInput(
  deckId: string,
  drawn: TarotDrawnEntry[] | null | undefined,
): PhysicalDrawnRowInput[] {
  if (!drawn?.length) return [];
  const sidOf: Record<number, string> = {};
  for (const card of getDeckCards(deckId) as Array<{ id: number; sid?: string }>) {
    if (card?.sid) sidOf[card.id] = card.sid;
  }
  return drawn.map((entry) => ({ sid: sidOf[entry.id] || "", reversed: Boolean(entry.reversed) }));
}

export function archiveFromChart(raw: unknown): NativeTarotArchive | null {
  if (raw == null) return null;
  const record = asRecord(raw);
  const rawResult = asRecord(record?.result);
  if (!record || !record.request || !rawResult || record.version !== 1) throw new Error("图表中的塔罗档案格式无效");
  const req = record.request as NativeStarqueRequest;
  const endpoint = nativeEndpoint(req.deckId);
  const legacyEtteilla = endpoint === "tarot/etteilla-full-report" && !rawResult.endpoint;
  const archive = parseNativeTarotArchive({
    version: 1,
    savedAt: record.savedAt,
    request: req,
    ...(record.formatRevision !== undefined ? { formatRevision: record.formatRevision } : {}),
    ...(record.context !== undefined ? { context: record.context } : {}),
    cardStyle: record.cardStyle,
    result: legacyEtteilla
      ? {
          endpoint,
          reading: rawResult.reading,
          reportPreview: rawResult.reportPreview,
          reportLevel: "complete-native-report",
        }
      : rawResult,
  });
  if (archive.context) validateContext(archive.context);
  return archive;
}
