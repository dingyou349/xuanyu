import { DEFAULT_TONGSHU_SETTINGS, getTongshuOptionsKey, TONGSHU_SCHOOL_MAP } from './tongshuSchools.js';

export const TONGSHU_STORAGE_KEY = 'xuanyu.calendar.tongshu';
export const TONGSHU_SETTINGS_EVENT = 'xuanyu:tongshu-settings';

export type TongshuSettings = { school: string; event: string; liexiuUse: string; mingYear: string };

/** Same normalized settings are used by the calendar page and AI timepoint. */
export function loadTongshuSettings(): TongshuSettings {
  const { school, event, liexiuUse, mingYear } = DEFAULT_TONGSHU_SETTINGS;
  const fallback: TongshuSettings = { school, event, liexiuUse, mingYear };
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(TONGSHU_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      school: typeof parsed?.school === 'string' && Object.hasOwn(TONGSHU_SCHOOL_MAP, parsed.school) ? parsed.school : fallback.school,
      event: typeof parsed?.event === 'string' && parsed.event ? parsed.event : fallback.event,
      liexiuUse: typeof parsed?.liexiuUse === 'string' && parsed.liexiuUse ? parsed.liexiuUse : fallback.liexiuUse,
      mingYear: typeof parsed?.mingYear === 'string' && parsed.mingYear ? parsed.mingYear : fallback.mingYear,
    };
  } catch { return fallback; }
}

export function saveTongshuSettings(settings: TongshuSettings, date?: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const before = JSON.stringify(loadTongshuSettings());
    localStorage.setItem(TONGSHU_STORAGE_KEY, JSON.stringify({ ...settings, optionsKey: getTongshuOptionsKey({ ...settings, date: date ?? null }) }));
    if (typeof window !== 'undefined' && before !== JSON.stringify(loadTongshuSettings()))
      window.dispatchEvent(new Event(TONGSHU_SETTINGS_EVENT));
  } catch { /* Storage unavailable: keep the page's in-memory settings. */ }
}
