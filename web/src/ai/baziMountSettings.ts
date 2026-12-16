import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';

type Data = Record<string, unknown>;
// A number of Western techniques share the same freshly calculated natal
// chart, so a change of its day-boundary inputs must invalidate them too.
const DAY_BOUNDARY_MOUNT_KEYS = new Set([
  'bazi', 'dayun', 'ziwei', 'sihua', 'canping', 'heluo', 'yizhangjing', 'zhengchuan',
  'natal', 'astrochart', 'aspects', 'dignities', 'firdaria', 'vedic', 'indiachart', 'nakshatra', 'dasha',
  'primarydirect', 'primarydirchart', 'relocation', 'astrochart_like', 'relative', 'synastry', 'composite',
  'balbillus', 'triplicityrulers', 'keypoints', 'lunationphase', 'persiandirected',
  'planetaryages', 'yearsystem129', 'decennials', 'zodialrelease', 'zodiacalrelease', 'agepoint',
  'distributions', 'prog', 'vedicprog', 'jaynesprog', 'planetaryarc', 'extrareturns', 'returntimeline',
  'prenatalsyzygy', 'ephemeris', 'profection', 'solararc', 'solarreturn', 'lunarreturn', 'givenyear',
]);

/** Resolve natal chart flags once for both the request and its AI snapshot. */
export function natalMountDayBoundaryParams(...layers: Data[]): Data {
  const flag = (name: string, fallback: () => number) => {
    const value = layers.map(layer => layer?.[name]).find(value =>
      value !== undefined && value !== null && (typeof value !== 'string' || value.trim() !== ''));
    // The native astro contract accepts numeric binary flags, not booleans.
    if (value === false) return 0;
    if (value === true) return 1;
    return value ?? fallback();
  };
  return { after23NewDay: flag('after23NewDay', defaultAfter23NewDay),
    lateZiHourUseNextDay: flag('lateZiHourUseNextDay', defaultLateZiHourUseNextDay) };
}

/** Match the reference's per-record values first, then its live global day rules. */
export function baziMountParams(params: Data): Data {
  return { ...params, timeAlg: params.timeAlg ?? 0,
    after23NewDay: params.after23NewDay ?? defaultAfter23NewDay(),
    lateZiHourUseNextDay: params.lateZiHourUseNextDay ?? defaultLateZiHourUseNextDay(),
    phaseType: params.phaseType ?? 0,
    // The local engine does not implement latitude-adjusted solar terms.
    // Match the reference mount, which always sends 0 even for old records.
    adjustJieqi: 0 };
}

export function usesBaziMountDayBoundary(keys: string[]): boolean {
  return keys.some(key => DAY_BOUNDARY_MOUNT_KEYS.has(key));
}

export function baziMountDayBoundaryFingerprint(keys: string[]) {
  return usesBaziMountDayBoundary(keys) ? [defaultAfter23NewDay(), defaultLateZiHourUseNextDay()] : null;
}
