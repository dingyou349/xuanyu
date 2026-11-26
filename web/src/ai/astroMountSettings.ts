import { getClassicalChartGlobals } from '../renderers/astroClassical/classicalChartGlobals.js';
import { currentEgyptSchool } from '../renderers/astroEgypt/egyptianSchools.js';
import { readVoidClassical } from '../renderers/astroSettings/astroInfoDisplayStore';
import { chartDetailSettingsFingerprint } from '../renderers/deck/astroChartDetailSettings';

const ASTRO_MOUNT_KEYS = new Set(['astrochart', 'natal', 'aspects', 'dignities']);

/** Global preferences affect both the requested analysis and its snapshot. */
export function astroMountSettingsFingerprint(keys: readonly string[]): string {
  if (!keys.some(key => ASTRO_MOUNT_KEYS.has(key))) return '';
  return JSON.stringify({ classical: getClassicalChartGlobals(), egypt: currentEgyptSchool(), voidClassical: readVoidClassical(), chartDetails: chartDetailSettingsFingerprint() });
}
