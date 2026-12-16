import {parseCivilInputDate} from '../platform/calendar/civilCalendar';
import type {UserProfile} from '../profile/profileManager';
import {getClassicalChartGlobals,classicalBackendOverridesFromPlain} from '../renderers/astroClassical/classicalChartGlobals.js';
import {PD_CUSTOM_TERMS_STORAGE} from './pdOriginalCustomTerms';
import {asRecord, isRecord, type UnknownRecord} from './directionTypes';

/** Decimal coordinates for archive metadata; native lat/lon retain their input spelling. */
export function directionCoordinateDegrees(value: string, latitude: boolean): number | null {
  const text = value.trim().toLowerCase();
  const limit = latitude ? 90 : 180;
  const dms = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(text);
  if (dms) {
    const degree = Number(dms[1]), minute = Number(dms[3]), second = Number(dms[4] || 0);
    const magnitude = degree + minute / 60 + second / 3600;
    if (!(latitude ? /[ns]/ : /[ew]/).test(dms[2]) || minute >= 60 || second >= 60 || magnitude > limit) return null;
    return /[sw]/.test(dms[2]) ? -magnitude : magnitude;
  }
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
}

export function buildRadixParamsFromProfile(p: UserProfile, overrides: UnknownRecord = {}) {
  const normDate = String(p.date || '1990-01-01').replace(/\//g, '-');
  const civil = parseCivilInputDate(normDate);
  const birthDate = civil
    ? `${civil.year}-${String(civil.month).padStart(2,'0')}-${String(civil.day).padStart(2,'0')}`
    : normDate;
  const normTime = String(p.time || '12:00:00').length === 5 ? `${p.time}:00` : String(p.time || '12:00:00');
  const normZone = p.zone || '+08:00';
  const lat = p.latitude ?? 30.0;
  const lon = p.longitude ?? 120.0;
  const cityName = p.cityName || p.name || '默认地点';
  const hsys = overrides.hsys !== undefined ? Number(overrides.hsys) : 1;
  const zodiacal = overrides.zodiacal !== undefined ? Number(overrides.zodiacal) : 0;
  const siderealAyanamsa = typeof overrides.siderealAyanamsa === 'string' && overrides.siderealAyanamsa ? overrides.siderealAyanamsa : 'lahiri';
  const base = {
    date: birthDate,
    time: normTime,
    zone: normZone,
    lat: String(lat),
    lon: String(lon),
    latitude: lat,
    longitude: lon,
    gender: p.gender || 'male',
    cityName,
    place: cityName,
    hsys,
    zodiacal,
    siderealAyanamsa,
    birth: `${birthDate} ${normTime}`,
    ...overrides,
  };
  return {
    ...base,
    options: {
      ...base,
      ...asRecord(overrides.options),
    },
  };
}

// The reference seeds newly calculated natal charts from global settings.
// A saved chart keeps its own parameters and bypasses this initializer.
export function initialClassicalParams(): Record<string, unknown> {
  const globals = getClassicalChartGlobals();
  if (Number(globals.termsVariant) === 4) {
    const stars = new Set(['saturn', 'jupiter', 'mars', 'venus', 'mercury']);
    const valid = (table: unknown): boolean =>
      Array.isArray(table) &&
      table.length === 12 &&
      table.every(
        (row: unknown) =>
          Array.isArray(row) &&
          row.length === 5 &&
          row.every(
            (cell: unknown) =>
              Array.isArray(cell) && typeof cell[0] === 'string' && stars.has(cell[0]) && Number(cell[1]) > 0,
          ) &&
          Math.abs(row.reduce((sum: number, cell: unknown) => sum + (Array.isArray(cell) ? Number(cell[1]) || 0 : 0), 0) - 30) < 1e-9,
      );
    let saved: unknown = null;
    try {
      saved = JSON.parse(localStorage.getItem(PD_CUSTOM_TERMS_STORAGE) || 'null');
    } catch {
      /* unavailable or invalid storage */
    }
    if (isRecord(saved) && valid(saved.day)) {
      globals.customTermsDay = saved.day;
      if (valid(saved.night)) globals.customTermsNight = saved.night;
    } else {
      globals.termsVariant = 0;
    }
  }
  return classicalBackendOverridesFromPlain(globals);
}
