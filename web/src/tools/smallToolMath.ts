import { civilJdnOfYmd, civilJuldayDisplay, civilYmdOfJdn, formatCivilDate, astroYear, parseCivilInputDate } from "../platform/calendar/civilCalendar";

const radians = (degrees: number) => degrees * Math.PI / 180;
const degrees = (radiansValue: number) => radiansValue * 180 / Math.PI;
const normalize = (value: number) => ((value % 360) + 360) % 360;

/** Civil-day arithmetic follows the same Julian/Gregorian transition as the calendar. */
export function addCivilDays(date: string, amount: number): string {
  const parts = parseCivilInputDate(date);
  if (!parts || !Number.isSafeInteger(amount)) throw new Error("请输入有效日期和整数天数。");
  const result = civilYmdOfJdn(civilJdnOfYmd(parts.year, parts.month, parts.day) + amount);
  if (!Number.isFinite(result.year) || Math.abs(result.year) > 999999) throw new Error("结果日期超出可表示范围。");
  return formatCivilDate(astroYear(result.year), result.month, result.day);
}

export function differenceCivilDays(start: string, end: string): number {
  const a = parseCivilInputDate(start), b = parseCivilInputDate(end);
  if (!a || !b) throw new Error("请输入有效日期。");
  return civilJdnOfYmd(b.year, b.month, b.day) - civilJdnOfYmd(a.year, a.month, a.day);
}

/** Reference tool uses a fixed 23.44° obliquity, independent of date. */
export function convertCelestialCoordinates(lon: number, lat: number, from: "ecliptic" | "equatorial") {
  if (!Number.isFinite(lon) || lon < 0 || lon > 360 || !Number.isFinite(lat) || Math.abs(lat) > 90) {
    throw new Error("经度须为 0–360°，纬度须为 −90–90°。");
  }
  const lambda = radians(lon), beta = radians(lat), eps = radians(from === "ecliptic" ? 23.44 : -23.44);
  const x = Math.cos(beta) * Math.cos(lambda);
  const y = Math.cos(beta) * Math.sin(lambda), z = Math.sin(beta);
  const rotatedY = y * Math.cos(eps) - z * Math.sin(eps);
  const rotatedZ = y * Math.sin(eps) + z * Math.cos(eps);
  return { lon: normalize(degrees(Math.atan2(rotatedY, x))), lat: degrees(Math.asin(Math.max(-1, Math.min(1, rotatedZ)))) };
}

export type HorizonInput = {
  date: string; time: string; zone: string; latitude: number; longitude: number;
  coordLon: number; coordLat: number; type: "ecliptic" | "equatorial";
};

/** The reference's local calculation: mean obliquity, GMST and 0°C/1000 hPa refraction. */
export function calculateHorizon(input: HorizonInput) {
  const date = parseCivilInputDate(input.date);
  const time = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(input.time);
  const zone = /^([+-])(\d{1,2}):?(\d{2})$/.exec(input.zone.trim());
  if (!date || !time || !zone || Number(time[1]) > 23 || Number(time[2]) > 59 || Number(time[3] || 0) > 59 || Number(zone[2]) > 14 || Number(zone[3]) > 59 || (Number(zone[2]) === 14 && Number(zone[3]) !== 0)) {
    throw new Error("请选择有效的日期、时间和时区。");
  }
  if (![input.latitude, input.longitude, input.coordLon, input.coordLat].every(Number.isFinite) || Math.abs(input.latitude) > 90 || Math.abs(input.longitude) > 180 || input.coordLon < 0 || input.coordLon > 360 || Math.abs(input.coordLat) > 90) {
    throw new Error("请填写有效的观测地点及坐标。");
  }
  const offset = (zone[1] === "-" ? -1 : 1) * (Number(zone[2]) + Number(zone[3]) / 60);
  const hour = Number(time[1]) + Number(time[2]) / 60 + Number(time[3] || 0) / 3600 - offset;
  const jd = civilJuldayDisplay(date.year, date.month, date.day, hour);
  const t = (jd - 2451545) / 36525;
  let ra: number, declination: number;
  if (input.type === "ecliptic") {
    const eps = radians(23.4392911 - 0.0130042 * t - 1.64e-7 * t * t + 5.04e-7 * t * t * t);
    const lon = radians(input.coordLon), lat = radians(input.coordLat);
    declination = Math.asin(Math.max(-1, Math.min(1, Math.sin(lat) * Math.cos(eps) + Math.cos(lat) * Math.sin(eps) * Math.sin(lon))));
    ra = normalize(degrees(Math.atan2(Math.sin(lon) * Math.cos(lat) * Math.cos(eps) - Math.sin(lat) * Math.sin(eps), Math.cos(lon) * Math.cos(lat))));
  } else { ra = input.coordLon; declination = radians(input.coordLat); }
  const gmst = normalize(280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * t * t - t * t * t / 38710000);
  const h = radians(normalize(gmst + input.longitude - ra)), observer = radians(input.latitude);
  const altitudeTrue = degrees(Math.asin(Math.max(-1, Math.min(1, Math.sin(observer) * Math.sin(declination) + Math.cos(observer) * Math.cos(declination) * Math.cos(h)))));
  const azimuth = normalize(degrees(Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(observer) - Math.tan(declination) * Math.cos(observer))));
  let altitudeAppa = altitudeTrue;
  if (altitudeTrue > -1) {
    const tan = Math.tan(radians(altitudeTrue + 10.3 / (altitudeTrue + 5.11)));
    if (Math.abs(tan) > 1e-9) altitudeAppa += (1000 / 1010) * (283 / 273) * 1.02 / tan / 60;
  }
  return { azimuth, altitudeTrue, altitudeAppa };
}
