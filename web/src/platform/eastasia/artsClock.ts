import { artsBirthParams, type ArtsParams } from "./input";
import { eastAsiaFacts, tibetanCivilDayNumber } from "./eastAsiaArts.js";
import { parseZoneHours } from "../zeri/beijingTimeShift.js";

const DAY = 86400000;

export function eastAsiaClockBucket(source: ArtsParams, now = Date.now()) {
  const p = artsBirthParams(source);
  if (!p) return null;
  const facts = eastAsiaFacts(p);
  if (!facts) return null;
  const zone = parseZoneHours(p.zone);
  const jd = now / DAY + 2440587.5;
  return {
    tibetanDay: tibetanCivilDayNumber(jd, p.lon),
    civilYear: new Date(now + zone * 3600000).getUTCFullYear(),
    progressionDay: Math.floor(jd - (facts.julianDay - zone / 24)),
  };
}

/** Next of local 5am, civil midnight, and the next full day since birth. */
export function nextArtsClockBoundary(source: ArtsParams, now: number): number {
  const p = artsBirthParams(source);
  if (!p) return now + DAY;
  const zone = parseZoneHours(p.zone) * 3600000;
  const local = (p.lon / 360) * DAY - 5 * 3600000;
  const civil = (Math.floor((now + zone) / DAY) + 1) * DAY - zone;
  const tibetan = (Math.floor((now + local) / DAY) + 1) * DAY - local;
  const facts = eastAsiaFacts(p);
  const birth = facts ? (facts.julianDay - parseZoneHours(p.zone) / 24 - 2440587.5) * DAY : now;
  const progression = birth + (Math.floor((now - birth) / DAY) + 1) * DAY;
  return Math.min(civil, tibetan, progression) + 5;
}
