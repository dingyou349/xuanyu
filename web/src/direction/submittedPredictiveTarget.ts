import type { Params } from "../types";
import { parseCivilInputDate } from "../platform/calendar/civilCalendar";
import { parseCoordinateDegrees } from "../platform/coordinateDegrees";

export interface SubmittedPredictiveTarget {
  date: string;
  time: string;
  zone?: string;
  latitude?: number;
  longitude?: number;
  arcSource?: string;
}

export function submittedPredictiveTarget(options: Params["options"]): SubmittedPredictiveTarget | undefined {
  const date = String(options?.targetDate ?? "").replaceAll("/", "-");
  const time = String(options?.targetTime ?? "");
  if (!parseCivilInputDate(date) || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time)) return;
  const zone = String(options?.targetZone ?? "");
  return {
    date,
    time: time.length === 5 ? `${time}:00` : time,
    zone: /^(?:[+-](?:0\d|1[0-3]):[0-5]\d|[+-]14:00)$/.test(zone) ? zone : undefined,
    latitude: parseCoordinateDegrees(options?.targetLatitude, "latitude"),
    longitude: parseCoordinateDegrees(options?.targetLongitude, "longitude"),
    arcSource: typeof options?.arcSource === "string" ? options.arcSource : undefined,
  };
}
