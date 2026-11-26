import { GUOLAO_ALL_ASPECTS, MOIRA_PLANET_DEFS } from './qizhengConstants';
import { normalizeAscRaMode } from '../../platform/suzhan/ascRaMode';

export const QIZHENG_DISPLAY_KEY = 'horosa.qizheng.display.v1';
export const QIZHENG_DISPLAY_EVENT = 'horosa:qizheng-display-changed';

/** 七政显示偏好仅含界面设置，不含命盘数据。 */
export function defaultQizhengDisplay() {
  return {
    dignity: true, showAspects: false,
    aspects: ['會', '衝', '刑', '合', '半合'], aspectOrbs: {} as Record<string, number>,
    hiddenPlanets: [] as string[], hiddenGodsBirth: [] as string[], hiddenGodsTransit: [] as string[],
    tenGodSeq: 'org' as 'org' | 'alt',
    ageRing: true, transitRing: true, birthGods: true, westernHouseGrid: true, showMingGong: true, showShensha: true, showZhangguo: true, ascRaMode: normalizeAscRaMode(undefined),
  };
}

export function readQizhengDisplay() {
  const defaults = defaultQizhengDisplay();
  try {
    const raw = globalThis.localStorage?.getItem(QIZHENG_DISPLAY_KEY);
    if (!raw) return defaults;
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return defaults;
    const allowed = new Set(GUOLAO_ALL_ASPECTS);
    const planets = new Set(MOIRA_PLANET_DEFS.map(def => def.label));
    const list = (items: unknown, valid: (item: string) => boolean): string[] => Array.isArray(items)
      ? [...new Set(items.filter((item): item is string => typeof item === 'string' && valid(item)))].slice(0, 128)
      : [];
    const aspects = Array.isArray(value.aspects) ? list(value.aspects, item => allowed.has(item)) : defaults.aspects;
    const orbs: Record<string, number> = {};
    if (value.aspectOrbs && typeof value.aspectOrbs === 'object' && !Array.isArray(value.aspectOrbs)) {
      for (const [key, orb] of Object.entries(value.aspectOrbs)) {
        if (!allowed.has(key) || typeof orb !== 'number' || !Number.isFinite(orb) || orb < 0 || orb > 30) continue;
        orbs[key] = orb;
      }
    }
    const boolean = (key: keyof typeof defaults) => typeof value[key] === 'boolean' ? value[key] : defaults[key];
    return {
      ...defaults,
      ascRaMode: normalizeAscRaMode(value.ascRaMode),
      aspects, aspectOrbs: orbs,
      hiddenPlanets: list(value.hiddenPlanets, item => planets.has(item)),
      hiddenGodsBirth: list(value.hiddenGodsBirth, item => !!item && item.length <= 40),
      hiddenGodsTransit: list(value.hiddenGodsTransit, item => !!item && item.length <= 40),
      tenGodSeq: value.tenGodSeq === 'alt' ? 'alt' : 'org',
      dignity: boolean('dignity') as boolean, showAspects: boolean('showAspects') as boolean,
      ageRing: boolean('ageRing') as boolean, transitRing: boolean('transitRing') as boolean,
      birthGods: boolean('birthGods') as boolean,
      westernHouseGrid: boolean('westernHouseGrid') as boolean,
      showMingGong: boolean('showMingGong') as boolean,
      showShensha: boolean('showShensha') as boolean,
      showZhangguo: boolean('showZhangguo') as boolean,
    };
  } catch {
    return defaults;
  }
}

export function writeQizhengDisplay(display: Record<string, unknown>): void {
  try {
    const storage = globalThis.localStorage;
    if (!storage) return;
    const next = JSON.stringify(display);
    if (storage.getItem(QIZHENG_DISPLAY_KEY) === next) return;
    storage.setItem(QIZHENG_DISPLAY_KEY, next);
    globalThis.dispatchEvent?.(new Event(QIZHENG_DISPLAY_EVENT));
  }
  catch { /* 存储不可用时保留当前页面中的设置 */ }
}
