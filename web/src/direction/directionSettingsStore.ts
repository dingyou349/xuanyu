export const DIRECTED_FIGURES_SETTINGS_KEY = 'horosa.direction.settings.v1';
export const DIRECTED_FIGURES_SETTINGS_EVENT = 'xuanyu:direction-settings-changed';

const isRecord = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** Read `horosa.direction.settings.v1` values safely, distinguishing storage errors from corrupt JSON. */
export function tryReadDirectionSettings(): { ok: boolean; values: Record<string, unknown> } {
  let raw: string | null;
  try { raw = localStorage.getItem(DIRECTED_FIGURES_SETTINGS_KEY); } catch { return { ok: false, values: {} }; }
  if (!raw) return { ok: true, values: {} };
  try {
    const parsed = JSON.parse(raw);
    return { ok: true, values: isRecord(parsed) && isRecord(parsed.values) ? parsed.values : {} };
  } catch { return { ok: true, values: {} }; }
}

export const readDirectionSettings = (): Record<string, unknown> => tryReadDirectionSettings().values;

/** Merge a patch into `horosa.direction.settings.v1` without dropping sibling technique keys. */
export function writeDirectionSettings(patch: Record<string, unknown>, dispatch = true): void {
  try {
    let state: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(localStorage.getItem(DIRECTED_FIGURES_SETTINGS_KEY) || 'null');
      if (isRecord(parsed)) state = parsed;
    } catch { /* Invalid JSON is repaired by the next explicit write. */ }
    const values = isRecord(state.values) ? state.values : {};
    localStorage.setItem(DIRECTED_FIGURES_SETTINGS_KEY, JSON.stringify({ ...state, v: 1, values: { ...values, ...patch } }));
    if (dispatch) window.dispatchEvent(new Event(DIRECTED_FIGURES_SETTINGS_EVENT));
  } catch { /* Keep the active choice if storage is unavailable. */ }
}

export function loadMappedDirectionSettings<F extends string, T extends Record<F, string>>(
  fields: Record<F, string>, defaults: T, isValid: (field: F, value: unknown) => boolean,
): T {
  const saved = readDirectionSettings();
  return Object.fromEntries((Object.keys(fields) as F[]).map((field) => {
    const candidate = saved[fields[field]];
    return [field, isValid(field, candidate) && typeof candidate === 'string' ? candidate : defaults[field]];
  })) as T;
}

export function saveMappedDirectionSetting<F extends string>(
  fields: Record<F, string>, field: F, value: string, isValid: (field: F, value: unknown) => boolean,
): void {
  if (isValid(field, value)) writeDirectionSettings({ [fields[field]]: value });
}
