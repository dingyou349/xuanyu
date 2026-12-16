import { civilInputDateKey, civilInputMomentWallMs } from '../platform/calendar/civilCalendar';
import { zodiacalCode } from '../renderers/astro/astroOriginalRadixParams';
import { getIndiaSchoolDefaults, normalizeIndiaAyanamsa, normalizeIndiaHouseSystem } from './original/eastern/AstroConst';

type Data = Record<string, unknown>;
const asRec = (value: unknown): Data => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {});
const REQUIRED_POINTS = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Asc', 'MC'];

/** Match the reference headless India chart defaults, independently of western settings. */
export function indiaMountParams(params: Data): Data {
  const school = params.indiaSchool ? getIndiaSchoolDefaults(params.indiaSchool) : undefined;
  const house = normalizeIndiaHouseSystem(params.indiaHsys ?? school?.hsys ?? 0);
  const ayanamsa = normalizeIndiaAyanamsa(params.indiaAyanamsa || school?.ayanamsa || 'lahiri');
  const nodeType = params.indiaNodeType === 'true' ? 'true' : 'mean';
  return { ...params, hsys: house, indiaHsys: house, indiaAyanamsa: ayanamsa,
    ayanamsa, siderealMode: ayanamsa, nodeType, indiaNodeType: nodeType, zodiacal: 1 };
}

function moment(birth: unknown, ad: unknown): number {
  const parts = /^(\S+)[ T](\S+)$/.exec(String(birth ?? '').trim());
  return parts ? civilInputMomentWallMs(`${civilInputDateKey(parts[1], ad)} ${parts[2]}`) : NaN;
}

function zoneMinutes(value: unknown): number {
  const match = /^([+-])(\d{2}):?(\d{2})$/.exec(String(value ?? '').trim());
  if (!match) return NaN;
  const hours = Number(match[2]), minutes = Number(match[3]);
  if (hours > 14 || minutes >= 60 || (hours === 14 && minutes !== 0)) return NaN;
  return (hours * 60 + minutes) * (match[1] === '-' ? -1 : 1);
}

// The core may echo an exact decimal or a compass value rounded to minutes.
// Compare the minute form using the same seconds-first rounding as the core.
function matchesCoordinate(value: unknown, expected: number, axis: 'lat' | 'lon'): boolean {
  if (!Number.isFinite(expected)) return false;
  const text = String(value ?? '').trim();
  const compass = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(text);
  if (compass) {
    if (!(axis === 'lat' ? /^[ns]$/i : /^[ew]$/i).test(compass[2]!) ||
        Number(compass[3]) >= 60 || Number(compass[4] || 0) >= 60) return false;
    const sign = /[sw]/i.test(compass[2]!) ? -1 : 1;
    const degrees = Number(compass[1]), minutes = Number(compass[3]);
    if (degrees > (axis === 'lat' ? 90 : 180)) return false;
    if (compass[4] === undefined) {
      const actual = sign * (degrees * 60 + minutes);
      const wanted = Math.sign(expected) * Math.floor(Math.round(Math.abs(expected) * 3600) / 60);
      return actual === wanted;
    }
    const actual = sign * (degrees + minutes / 60 + Number(compass[4]) / 3600);
    return Math.abs(actual - expected) <= 1 / 3600;
  }
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return false;
  return Math.abs(Number(text) - expected) <= 1 / 3600;
}

/** A returned chart must belong to this source before its text can be mounted. */
export function validateNatalMount(result: Data, requested: Data, kind: 'astrology' | 'india'): void {
  const actual = asRec(result?.params);
  const chart = asRec(result?.chart);
  const geo = asRec(chart.geo);
  const actualMoment = moment(actual.birth, actual.ad);
  const requestedMoment = moment(`${requested.date} ${requested.time}`, requested.ad);
  const expectedZone = zoneMinutes(requested.zone);
  if (!result?.params || !Number.isFinite(actualMoment) || actualMoment !== requestedMoment ||
      !Number.isFinite(expectedZone) || zoneMinutes(actual.zone) !== expectedZone ||
      !matchesCoordinate(actual.lat, Number(requested.lat), 'lat') ||
      !matchesCoordinate(actual.lon, Number(requested.lon), 'lon') ||
      !matchesCoordinate(geo.lat, Number(requested.lat), 'lat') ||
      !matchesCoordinate(geo.lon, Number(requested.lon), 'lon')) {
    throw Error('本命盘来源时间、时区或地点与当前命盘不一致');
  }
  if (kind === 'astrology' && (actual.hsys == null || Number(actual.hsys) !== Number(requested.hsys) ||
      zodiacalCode(actual.zodiacal) === null || zodiacalCode(actual.zodiacal) !== zodiacalCode(requested.zodiacal) ||
      (zodiacalCode(requested.zodiacal) === 1 && requested.siderealAyanamsa &&
        String(actual.siderealAyanamsa ?? '').toLowerCase() !== String(requested.siderealAyanamsa).toLowerCase()))) {
    throw Error('本命盘宫制、黄道或岁差与当前设置不一致');
  }
  if (kind === 'india' && (actual.chartnum == null || Number(actual.chartnum) !== Number(requested.chartnum ?? requested.fractal ?? 1) ||
      actual.hsys == null || Number(actual.hsys) !== Number(requested.indiaHsys) ||
      String(actual.ayanamsa ?? '').toLowerCase() !== String(requested.indiaAyanamsa).toLowerCase() ||
      String(actual.nodeType ?? '').toLowerCase() !== String(requested.indiaNodeType).toLowerCase() ||
      zodiacalCode(actual.zodiacal) !== 1)) {
    throw Error('印度占星分盘、宫制、岁差或交点与当前设置不一致');
  }
  const objects = chart.objects, houses = chart.houses;
  if (!Array.isArray(objects) || !Array.isArray(houses) || houses.length !== 12 ||
      new Set(houses.map((house: unknown) => asRec(house).id)).size !== 12 ||
      houses.some((rawHouse: unknown) => {
        const house = asRec(rawHouse);
        return !/^House(?:[1-9]|1[0-2])$/.test(String(house.id)) ||
          typeof house.lon !== 'number' || !Number.isFinite(house.lon);
      }) ||
      !REQUIRED_POINTS.every(id => {
        const matches = objects.map(asRec).filter((item) => item.id === id);
        return matches.length === 1 && typeof matches[0].lon === 'number' && Number.isFinite(matches[0].lon);
      })) {
    throw Error('本命盘缺少完整星体或十二宫');
  }
}
