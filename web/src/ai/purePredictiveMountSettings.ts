import { loadBalbillusSettings } from '../direction/balbillusSettings';
import { loadKeypointsMode } from '../direction/keypointsSettings';
import { loadTriplicitySettings } from '../direction/triplicitySettings';
import { classicalGlobalValue } from '../renderers/astroClassical/classicalChartGlobals.js';
import { PERSIAN_YEAR_TYPES } from '../direction/persianSymbolicOriginal';

type Data = Record<string, unknown>;
const directionSettingsKey = 'horosa.direction.settings.v1';
const systems = ['Dorothean', 'Ptolemaic', 'PtolemaicWaterVariant'];

function persianDefaults(): Data {
  let values: Data = {};
  try {
    const parsed = JSON.parse(localStorage.getItem(directionSettingsKey) || '{}') as Data;
    const saved = parsed?.values;
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) values = saved as Data;
  } catch { /* Use the page's defaults when settings cannot be read. */ }
  const maxYears = Number(values.persianMaxYears);
  return {
    rateKey: ['persian', 'prophected', 'naibod', 'periodic'].includes(String(values.persianRateKey || '')) ? values.persianRateKey : 'persian',
    direction: values.persianDirection === 'converse' ? 'converse' : 'direct',
    maxYears: [50, 90, 120, 150, 200].includes(maxYears) ? maxYears : 90,
    persianYear: typeof values.persianYear === 'string' && Object.hasOwn(PERSIAN_YEAR_TYPES, values.persianYear) ? values.persianYear : 'solar',
  };
}

/** Reference-page settings supply defaults; a selected technique's own values win. */
export function purePredictiveMountOptions(key: string, settings: Data): Data {
  let defaults: Data;
  if (key === 'balbillus') defaults = loadBalbillusSettings();
  else if (key === 'triplicityrulers') {
    const recordSystem = String(settings.triplicity || '');
    const globalSystem = String(classicalGlobalValue('triplicity') || '');
    defaults = { ...loadTriplicitySettings(), system: systems.includes(recordSystem) ? recordSystem :
      systems.includes(globalSystem) ? globalSystem : 'Dorothean' };
  } else if (key === 'keypoints') defaults = { mode: loadKeypointsMode() };
  else if (key === 'persiandirected') defaults = persianDefaults();
  else return {};
  for (const name of Object.keys(defaults)) {
    const value = settings[name];
    // The reference strips flat values known to belong to the other
    // technique before filling page defaults. Unknown values still reach the
    // builder's own normalization, matching the reference's behavior.
    if (name === 'mode' && ((key === 'balbillus' && ['soul', 'body'].includes(String(value))) ||
        (key === 'keypoints' && ['nearest', 'forward'].includes(String(value))))) continue;
    if (value !== undefined && value !== null && value !== '') defaults[name] = value;
  }
  return defaults;
}

/** Page settings and the global triplicity system are part of the result identity. */
export function purePredictiveSettingsFingerprint(keys: readonly string[]): string {
  const values = Object.fromEntries([...new Set(keys)]
    .filter(key => ['balbillus', 'triplicityrulers', 'keypoints', 'persiandirected'].includes(key))
    .sort().map(key => [key, purePredictiveMountOptions(key, {})]));
  return Object.keys(values).length ? JSON.stringify(values) : '';
}
