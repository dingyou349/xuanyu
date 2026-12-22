export interface PersonalStyleSettings {
  text: string;
  enabled: boolean;
}

export const PERSONAL_STYLE_KEY = 'xuanyu.ai.personalStyle.v2';
export const PERSONAL_STYLE_EVENT = 'xuanyu:personal-style-changed';
export const LEGACY_PERSONAL_STYLE_KEY = 'xuanyu.ai.personalStyle.v1';
export const PERSONAL_STYLE_LIMIT = 6000;

/** An invalid new record fails closed; only a missing record falls back to the old format. */
export function loadPersonalStyle(): PersonalStyleSettings {
  try {
    const raw = localStorage.getItem(PERSONAL_STYLE_KEY);
    if (raw === null) {
      const text = (localStorage.getItem(LEGACY_PERSONAL_STYLE_KEY) || '').slice(0, PERSONAL_STYLE_LIMIT);
      return { text, enabled: Boolean(text.trim()) };
    }
    const value: unknown = JSON.parse(raw);
    if (value && typeof value === 'object' && 'text' in value && 'enabled' in value &&
      typeof value.text === 'string' && typeof value.enabled === 'boolean') {
      return { text: value.text.slice(0, PERSONAL_STYLE_LIMIT), enabled: value.enabled };
    }
  } catch {
    // Storage may be unavailable or its record may be corrupt. Never inject it.
  }
  return { text: '', enabled: false };
}

export function savePersonalStyle(settings: PersonalStyleSettings): void {
  try {
    localStorage.setItem(PERSONAL_STYLE_KEY, JSON.stringify({
      text: settings.text.slice(0, PERSONAL_STYLE_LIMIT),
      enabled: settings.enabled,
    }));
  } catch {
    // Restricted WebView or blocked storage must not break session transitions.
  }
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new Event(PERSONAL_STYLE_EVENT));
    } catch {
      /* Ignore */
    }
  }
}
