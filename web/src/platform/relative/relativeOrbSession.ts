import { partnersFromChartParams } from "./relativeMobile";

export type RelativeOrbSettings = { orbs?: Record<string, number> | null; orbScale?: number | null };
const SESSION_KEY = "horosa.relative.settings.v1";

/** Same identity used by the relationship workbench, excluding display names. */
export function relativePairIdentity(params: unknown): string {
  const pair = partnersFromChartParams(params);
  if (!pair) return "";
  const identity = ({ date, time, zone, latitude, longitude }: typeof pair.a) => ({ date, time, zone, latitude, longitude });
  return JSON.stringify([identity(pair.a), identity(pair.b)]);
}

/** Carry only the selected pair's orb overrides back from the single chart. */
export function rememberRelativeOrbs(identity: string | undefined, settings?: RelativeOrbSettings): void {
  if (!identity || !settings) return;
  const patch: RelativeOrbSettings = {};
  if (settings.orbs === null || (settings.orbs && typeof settings.orbs === "object" && !Array.isArray(settings.orbs) &&
    Object.values(settings.orbs).every(value => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 30)))
    patch.orbs = settings.orbs;
  if (settings.orbScale === null || (typeof settings.orbScale === "number" && Number.isFinite(settings.orbScale) &&
    settings.orbScale >= 0.5 && settings.orbScale <= 2.5)) patch.orbScale = settings.orbScale;
  if (!Object.keys(patch).length) return;
  try {
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    const values = saved?.identity === identity && saved.values && typeof saved.values === "object" && !Array.isArray(saved.values)
      ? saved.values : {};
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ identity, values: { ...values, ...patch } }));
  } catch { /* The existing workbench remains usable if session storage is unavailable. */ }
}
