import { chartZoneCurrentCivil } from '../renderers/astro/astroOriginalRadixParams';
import { transitOrbDefault } from '../direction/transitOrbFollow';
import { classicalGlobalValue } from '../renderers/astroClassical/classicalChartGlobals.js';

type DataRecord = Record<string, unknown>;
const asRec = (value: unknown): DataRecord => value && typeof value === 'object' && !Array.isArray(value) ? (value as DataRecord) : {};

function sourceSettings(source: DataRecord, key: string) {
  const params = asRec(source.params);
  const saved = asRec(source.settings);
  const scoped = asRec(saved[key]);
  return { ...asRec(params.options), ...params, ...saved, ...scoped };
}

export function usesDefaultPlanetaryArcMoment(source: DataRecord | null): boolean {
  return !!source && !String(sourceSettings(source, 'planetaryarc').targetDatetime ?? '').trim();
}

export function usesDefaultTimedMoment(source: DataRecord | null, key: string): boolean {
  return !!source && !String(sourceSettings(source, key).datetime ?? '').trim();
}

/** Include the chart-local day only when the progression uses its default target. */
export function progressionDateFingerprint(source: DataRecord | null, keys: string[]): unknown {
  if (!source) return null;
  return keys.filter(key => key === 'prog' || key === 'vedicprog' || key === 'jaynesprog' || key === 'planetaryarc' || key === 'returntimeline' || key === 'ephemeris' || key === 'profection' || key === 'solararc' || key === 'solarreturn' || key === 'lunarreturn' || key === 'givenyear').sort().map(key => {
    const params = asRec(source.params);
    const settings = sourceSettings(source, key);
    if (key === 'ephemeris') {
      const mode = String(classicalGlobalValue('eclipseTimeMode') || 'max');
      try { return [key, chartZoneCurrentCivil(new Date(), String(params.zone || '')).date, mode]; }
      catch { return [key, null, mode]; }
    }
    if (key === 'returntimeline') {
      try { return [key, chartZoneCurrentCivil(new Date(), String(params.zone || '')).date.slice(0, 4)]; }
      catch { return [key, null]; }
    }
    if (key === 'solarreturn' || key === 'lunarreturn' || key === 'givenyear') {
      const raw = settings.asporb;
      const orb = raw !== undefined && raw !== null && String(raw).trim() !== '' && Number.isFinite(Number(raw)) ? Number(raw) : transitOrbDefault();
      if (!usesDefaultTimedMoment(source, key)) return [key, null, orb];
      try { return [key, chartZoneCurrentCivil(new Date(), String(params.zone || '')).date.slice(0, 4), orb]; }
      catch { return [key, null, orb]; }
    }
    if (key === 'planetaryarc' || key === 'profection' || key === 'solararc') {
      const raw = settings.asporb;
      const orb = raw !== undefined && raw !== null && String(raw).trim() !== '' && Number.isFinite(Number(raw)) ? Number(raw) : transitOrbDefault();
      const useDefault = key === 'planetaryarc' ? usesDefaultPlanetaryArcMoment(source) : usesDefaultTimedMoment(source, key);
      if (!useDefault) return [key, null, orb];
      try {
        const now = chartZoneCurrentCivil(new Date(), String(params.zone || ''));
        return [key, `${now.date} ${now.time.slice(0, 5)}`, orb];
      } catch { return [key, null, orb]; }
    }
    if (String(settings.targetDate ?? '').trim()) return [key, null];
    try { return [key, chartZoneCurrentCivil(new Date(), String(params.zone || '')).date]; }
    catch { return [key, null]; }
  });
}
