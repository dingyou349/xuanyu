import { chartZoneCurrentCivil } from '../renderers/astroOriginalRadixParams';
import { transitOrbDefault } from '../direction/transitOrbFollow';
import { classicalGlobalValue } from '../renderers/astroClassical/classicalChartGlobals.js';

function sourceSettings(source: Record<string, any>, key: string) {
  const params = source.params || {};
  const saved = source.settings || {};
  const scoped = saved[key] && typeof saved[key] === 'object' ? saved[key] : {};
  return { ...params.options, ...params, ...saved, ...scoped };
}

export function usesDefaultPlanetaryArcMoment(source: Record<string, any> | null): boolean {
  return !!source && !String(sourceSettings(source, 'planetaryarc').targetDatetime ?? '').trim();
}

export function usesDefaultTimedMoment(source: Record<string, any> | null, key: string): boolean {
  return !!source && !String(sourceSettings(source, key).datetime ?? '').trim();
}

/** Include the chart-local day only when the progression uses its default target. */
export function progressionDateFingerprint(source: Record<string, any> | null, keys: string[]): unknown {
  if (!source) return null;
  return keys.filter(key => key === 'prog' || key === 'vedicprog' || key === 'jaynesprog' || key === 'planetaryarc' || key === 'returntimeline' || key === 'ephemeris' || key === 'profection' || key === 'solararc' || key === 'solarreturn' || key === 'lunarreturn' || key === 'givenyear').sort().map(key => {
    const params = source.params || {};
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
