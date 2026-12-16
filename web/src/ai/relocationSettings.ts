import { chartDetailRequestFields, chartDetailSettingsFor, CHART_DETAIL_SETTINGS_EVENT, CHART_DETAIL_SETTINGS_KEY } from '../renderers/deck/astroChartDetailSettings';
import { getClassicalChartGlobals, CLASSICAL_GLOBALS_EVENT, CLASSICAL_GLOBALS_STORAGE_KEY } from '../renderers/astroClassical/classicalChartGlobals.js';
import { currentEgyptSchool, EGYPT_SCHOOL_STORAGE_KEY } from '../renderers/astroEgypt/egyptianSchools.js';
import { readVoidClassical } from '../renderers/astroSettings/astroInfoDisplayStore';
import { GLOBAL_SETTINGS_EVENT, GLOBAL_SETUP_STORAGE_KEY } from '../shell/globalSettings';
import { canonicalSourceValue } from './sourceIdentity';

/** The target request and every preference used by either optional section. */
export function relocationExtrasFingerprint(params: Record<string, unknown>): string {
  return canonicalSourceValue({ params, details: chartDetailRequestFields(chartDetailSettingsFor(params)),
    classical: getClassicalChartGlobals(), egypt: currentEgyptSchool(), voidClassical: readVoidClassical() });
}

export function subscribeRelocationSettings(update: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const events = [CHART_DETAIL_SETTINGS_EVENT, CLASSICAL_GLOBALS_EVENT, GLOBAL_SETTINGS_EVENT, 'xuanyu:egypt-school-changed'];
  const keys = [CHART_DETAIL_SETTINGS_KEY, CLASSICAL_GLOBALS_STORAGE_KEY, GLOBAL_SETUP_STORAGE_KEY, EGYPT_SCHOOL_STORAGE_KEY];
  let later: ReturnType<typeof setTimeout> | undefined;
  const storage = (event: StorageEvent) => {
    if (event.key !== null && !keys.includes(event.key)) return;
    update();
    if (event.key === CLASSICAL_GLOBALS_STORAGE_KEY || event.key === null) {
      clearTimeout(later);
      later = setTimeout(update, 1100); // The source store throttles cross-tab refresh.
    }
  };
  events.forEach(event => window.addEventListener(event, update));
  window.addEventListener('storage', storage);
  return () => {
    events.forEach(event => window.removeEventListener(event, update));
    window.removeEventListener('storage', storage);
    clearTimeout(later);
  };
}
