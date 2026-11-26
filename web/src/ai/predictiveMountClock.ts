import { useEffect, useState } from 'react';

// These reference snapshot builders append buildCurrentMomentLines. Their
// exported text changes with the local clock even for an explicit target date.
const CURRENT_MOMENT_KEYS = new Set([
  'firdaria', 'planetaryages', 'keypoints', 'balbillus', 'triplicityrulers', 'yearsystem129',
  'decennials', 'lunationphase', 'persiandirected', 'zodialrelease', 'zodiacalrelease',
  'agepoint', 'distributions', 'ephemeris', 'prenatalsyzygy', 'returntimeline', 'extrareturns',
  'planetaryarc', 'prog', 'vedicprog', 'jaynesprog', 'primarydirect',
]);
const usesCurrentMoment = (keys: readonly string[]) => keys.some(key => CURRENT_MOMENT_KEYS.has(key));

/** Invalidate source-bound text once its displayed export minute changes. */
export function predictiveMountClockFingerprint(keys: readonly string[], now = Date.now()): string {
  return usesCurrentMoment(keys) ? String(Math.floor(now / 60_000)) : '';
}

/** Wake mounted views at minute boundaries and after a suspended view returns. */
export function usePredictiveMountClockRevision(keys: readonly string[]): number {
  const [revision, setRevision] = useState(0);
  const active = usesCurrentMoment(keys);
  useEffect(() => {
    if (!active) return;
    const changed = () => setRevision(value => value + 1);
    const wake = () => { if (document.visibilityState === 'visible') changed(); };
    const now = Date.now();
    const timer = window.setTimeout(changed, 60_000 - now % 60_000 + 50);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
    };
  }, [active, revision]);
  return revision;
}
