import { loadAgePointSettings } from '../direction/agePointOptions';
import { loadDistSettings } from '../direction/distributionsOptions';
import { PD_CUSTOM_TERMS_STORAGE } from '../direction/pdOriginalCustomTerms';
import { loadDecennialSettings } from '../direction/decennialsSettings';
import { loadYear129Settings } from '../direction/yearSystem129Settings';
import { loadMinorVariant } from '../direction/progressionSettings';

type Data = Record<string, unknown>;
const present = (value: unknown) => value !== undefined && value !== null && value !== '';

function directionPageValues(): Data {
  try {
    const parsed = JSON.parse(localStorage.getItem('horosa.direction.settings.v1') || '{}') as Data;
    const values = parsed?.values;
    return values && typeof values === 'object' && !Array.isArray(values) ? (values as Data) : {};
  } catch { return {}; }
}

/** Page defaults fill only settings omitted by the selected chart or technique. */
export function natalTimingPageDefaults(key: string, settings: Data): Data {
  let defaults: Data;
  if (key === 'decennials') defaults = loadDecennialSettings();
  else if (key === 'yearsystem129') {
    const values = loadYear129Settings();
    defaults = { ys129StartPlanet: values.startPlanet, ys129Order: values.order,
      ys129YearType: values.yearType, ys129SubRule: values.subRule };
  } else if (['prog', 'vedicprog', 'jaynesprog'].includes(key)) defaults = { minorVariant: loadMinorVariant() };
  else if (['profection', 'solararc', 'planetaryarc'].includes(key)) {
    const values = directionPageValues();
    defaults = { nodeRetrograde: values.nodeRetrograde === true };
    if (key === 'profection') {
      defaults.profGrain = ['y', 'm', 'd'].includes(String(values.profGrain || '')) ? values.profGrain : 'y';
      defaults.profStart = ['asc', 'sect', 'fortune', 'moon', 'mc'].includes(String(values.profStart || '')) ? values.profStart : 'asc';
    }
  } else return settings;
  return { ...defaults, ...Object.fromEntries(Object.entries(settings).filter(([, value]) => present(value))) };
}

/** Saved page defaults are part of the calculation identity, just like source settings. */
export function natalTimingSettingsFingerprint(keys: readonly string[]): string {
  const result: Record<string, unknown> = {};
  if (keys.includes('agepoint')) result.agepoint = loadAgePointSettings();
  if (keys.includes('decennials')) result.decennials = loadDecennialSettings();
  if (keys.includes('yearsystem129')) result.yearsystem129 = loadYear129Settings();
  for (const key of ['prog', 'vedicprog', 'jaynesprog', 'profection', 'solararc', 'planetaryarc']) {
    if (keys.includes(key)) result[key] = natalTimingPageDefaults(key, {});
  }
  if (keys.includes('distributions')) {
    result.distributions = loadDistSettings();
    try { result.customTerms = localStorage.getItem(PD_CUSTOM_TERMS_STORAGE); } catch { result.customTerms = null; }
  }
  return Object.keys(result).length ? JSON.stringify(result) : '';
}
