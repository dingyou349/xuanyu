export const ZIWEI_SIHUA_CUSTOM_STORAGE_KEY = 'ziweiSihuaCustom';
export const ZIWEI_BRIGHTNESS_CUSTOM_STORAGE_KEY = 'ziweiBrightnessCustom';
export const ZIWEI_CUSTOM_SETTINGS_EVENT = 'horosa:ziwei-custom-settings-changed';

/** Custom local tables can affect either purple-star mount, independently of the saved source. */
export function ziweiCustomSettingsFingerprint(keys: string[]) {
  if (!keys.some(key => key === 'ziwei' || key === 'sihua')) return null;
  try {
    return [localStorage.getItem(ZIWEI_SIHUA_CUSTOM_STORAGE_KEY), localStorage.getItem(ZIWEI_BRIGHTNESS_CUSTOM_STORAGE_KEY)];
  } catch {
    return [null, null];
  }
}

export function notifyZiweiCustomSettingsChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ZIWEI_CUSTOM_SETTINGS_EVENT));
}
