import type { UserProfile } from "../profile/profileManager";
import type { WorkbenchView } from "../routes/workbenchSession";
import { parseCivilInputDate } from "../platform/calendar/civilCalendar";
import { asRecord } from "./directionTypes";

export interface TemporaryDirectionSource {
  ownerKey: string;
  viewId: string;
  view: WorkbenchView;
  profile: UserProfile;
}

/** Only explicit, owner-bound temporary natal results can seed a direction session. */
export function temporaryDirectionSource(
  view: WorkbenchView | null | undefined, viewId: string | undefined, ownerKey: string,
): TemporaryDirectionSource | null {
  if (!viewId || !view || view.chart.kind !== "astrology" || view.provenance.origin !== "anonymous" ||
      view.temporaryOwnerKey !== ownerKey) return null;
  const p = asRecord(view.chart.params);
  const rawDate = typeof p.date === "string" ? p.date.trim() : "";
  const date = rawDate && !rawDate.startsWith("-") && Number(p.ad ?? asRecord(p.options).ad) < 0
    ? `-${rawDate.replace(/^\+/, "")}` : rawDate;
  const time = typeof p?.time === "string" ? p.time.trim() : "";
  const zone = typeof p?.zone === "string" ? p.zone.trim() : "";
  const clock = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(time);
  const offset = /^([+-])(\d{2}):(\d{2})$/.exec(zone);
  const coordinate = (value: unknown, axis: "lat" | "lon"): number => {
    const text = String(value ?? "").trim().toLowerCase();
    const dms = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(text);
    if (dms) {
      if (!(axis === "lat" ? /[ns]/ : /[ew]/).test(dms[2]) || Number(dms[3]) >= 60 || Number(dms[4] || 0) >= 60) return NaN;
      const degrees = Number(dms[1]) + Number(dms[3]) / 60 + Number(dms[4] || 0) / 3600;
      return /[sw]/.test(dms[2]) ? -degrees : degrees;
    }
    return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) ? Number(text) : NaN;
  };
  const calculatedLat = coordinate(p?.lat ?? p?.latitude, "lat");
  const calculatedLon = coordinate(p?.lon ?? p?.longitude, "lon");
  const original = (view.chart as typeof view.chart & {sourceCoordinates?: {lat?: unknown; lon?: unknown}}).sourceCoordinates;
  const latitude = original ? coordinate(original.lat, "lat") : calculatedLat;
  const longitude = original ? coordinate(original.lon, "lon") : calculatedLon;
  const conflicting = (a: unknown, b: unknown, axis: "lat" | "lon") => a != null && b != null &&
    (!Number.isFinite(coordinate(a, axis)) || !Number.isFinite(coordinate(b, axis)) || Math.abs(coordinate(a, axis) - coordinate(b, axis)) > 1e-8);
  const gender = p?.gender;
  if (!parseCivilInputDate(date) || !clock || Number(clock[1]) > 23 || Number(clock[2]) > 59 || Number(clock[3] || 0) > 59 ||
      !offset || Number(offset[2]) > 14 || Number(offset[3]) > 59 || (Number(offset[2]) === 14 && Number(offset[3]) !== 0) ||
      conflicting(p?.lat, p?.latitude, "lat") || conflicting(p?.lon, p?.longitude, "lon") ||
      !Number.isFinite(calculatedLat) || !Number.isFinite(calculatedLon) ||
      Math.abs(latitude - calculatedLat) > 1 / 120 + 1e-8 || Math.abs(longitude - calculatedLon) > 1 / 120 + 1e-8 ||
      !Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) || Math.abs(longitude) > 180 ||
      (gender !== "male" && gender !== "female")) return null;
  const profile: UserProfile = {
    id: `temporary-direction:${viewId}`,
    name: view.chart.name || "临时命盘",
    date, time, zone, latitude, longitude, gender,
    cityName: typeof p.cityName === "string" ? p.cityName : typeof p.place === "string" ? p.place : undefined,
    isDst: p.isDst === true,
    createdAt: 0, updatedAt: 0,
  };
  return { ownerKey, viewId, view, profile };
}
