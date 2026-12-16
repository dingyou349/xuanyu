import { civilYmdExists, parseCivilInputDate } from "../calendar/civilCalendar";
import { parseGeoDegrees } from "../geoDegrees";

export type ArtsParams = Record<string, unknown>;

export interface ArtsCivilParams extends ArtsParams {
  date: string;
  ad: number;
}

export interface ArtsBirthParams extends ArtsCivilParams {
  time: string;
  zone: string;
  lat: number;
  lon: number;
  gender: 0 | 1;
}

/** Validate once before calling a calendar engine that otherwise normalizes dates. */
export function artsCivilParams(source: ArtsParams): ArtsCivilParams | null {
  const options = source.options && typeof source.options === "object" && !Array.isArray(source.options)
    ? (source.options as ArtsParams)
    : {};
  const p: ArtsParams = { ...options, ...source };
  const date = String(p.date ?? "");
  if (!/^-?\d{1,5}[/-]\d{1,2}[/-]\d{1,2}$/.test(date)) return null;
  const parsed = parseCivilInputDate(date);
  if (!parsed || parsed.year === 0) return null;
  const ad = p.ad ?? (parsed.year < 0 ? -1 : 1);
  if (typeof ad === "boolean" || ![1, -1].includes(Number(ad)) || (parsed.year < 0 && Number(ad) > 0)) return null;
  if (!civilYmdExists(Math.abs(parsed.year) * Number(ad), parsed.month, parsed.day)) return null;
  return { ...p, date: date.replaceAll("-", "/").replace(/^\//, "-"), ad: Number(ad) };
}

export function artsBirthParams(source: ArtsParams): ArtsBirthParams | null {
  const p = artsCivilParams(source);
  if (!p) return null;
  const time = String(p.time ?? "");
  const zone = String(p.zone ?? "+08:00");
  const z = /^([+-])(\d{2}):(\d{2})$/.exec(zone);
  if (
    !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time)
    || !z
    || Number(z[2]) > 14
    || Number(z[3]) > 59
    || (Number(z[2]) === 14 && Number(z[3]) !== 0)
  ) return null;
  const lat = parseGeoDegrees(p.lat ?? p.latitude ?? 0, 90);
  const lon = parseGeoDegrees(p.lon ?? p.longitude ?? 0, 180);
  if (lat === null || lon === null) return null;
  return {
    ...p,
    time,
    zone,
    lat,
    lon,
    gender: p.gender === false || ["0", "female", "女", "坤造"].includes(String(p.gender).trim().toLowerCase()) ? 0 : 1,
  };
}
