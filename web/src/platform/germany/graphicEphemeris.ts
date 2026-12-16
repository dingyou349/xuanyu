import { astroYear, civilJdnOfYmd, civilYmdOfJdn, formatCivilDate, parseCivilInputDate } from '../calendar/civilCalendar';

export const DEFAULT_PLANETS: string[] = [
  'Sun', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto',
];
export const NATAL_LINE_IDS = new Set<string>([
  'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto',
  'North Node', 'South Node', 'Asc', 'MC',
]);

export const GEPHEM_BASES = [90, 45, 22.5] as const;
export const GEPHEM_STORE_KEY = 'horosa.uranian.gephem.v1';
export const GEPHEM_DISPLAY_EVENT = 'xuanyu:uranian-graphic-ephemeris-display-changed';

type GephemBase = typeof GEPHEM_BASES[number];
export type NatalPoint = { id: string; lon: number };
export type GephemDisp = { base?: number; mode?: string; lifeFocus?: string; lifeRate?: string; includeMoon?: boolean };

export function isGraphicEphemerisBase(value: unknown): value is GephemBase {
  return GEPHEM_BASES.some(base => value === base);
}

export function readGraphicEphemerisDisplay(): GephemDisp {
  try { return JSON.parse(localStorage.getItem(GEPHEM_STORE_KEY) || '{}') ?? {}; }
  catch { return {}; }
}

export function persistGephemDisp(patch: GephemDisp): void {
  try {
    const previous = readGraphicEphemerisDisplay();
    localStorage.setItem(GEPHEM_STORE_KEY, JSON.stringify({ ...previous, ...patch }));
    if ((patch.base !== undefined && patch.base !== previous.base) ||
        (patch.includeMoon !== undefined && Boolean(patch.includeMoon) !== Boolean(previous.includeMoon))) {
      window.dispatchEvent(new Event(GEPHEM_DISPLAY_EVENT));
    }
  } catch { /* Display preferences are disposable when storage is disabled. */ }
}

export function graphicEphemerisPlanets(includeMoon: boolean | undefined): string[] {
  return includeMoon ? ['Moon', ...DEFAULT_PLANETS] : DEFAULT_PLANETS;
}

export const fold = (lon: number, base: number): number => (((Number(lon) % base) + base) % base);

export function natalLines(chartRoot: unknown): NatalPoint[] {
  const root = chartRoot && typeof chartRoot === 'object' ? (chartRoot as { chart?: unknown; objects?: unknown; angles?: unknown }) : {};
  const chart = (root.chart && typeof root.chart === 'object' ? root.chart : root) as { objects?: unknown; angles?: unknown };
  const points = new Map<string, NatalPoint>();
  const objects = Array.isArray(chart.objects) ? chart.objects : [];
  const angles = Array.isArray(chart.angles) ? chart.angles : [];
  for (const raw of [...objects, ...angles]) {
    if (!raw || typeof raw !== 'object') continue;
    const point = raw as { id?: unknown; lon?: unknown };
    const id = typeof point.id === 'string' ? point.id : '';
    const lon = Number(point.lon);
    if (NATAL_LINE_IDS.has(id) && Number.isFinite(lon) && !points.has(id)) {
      points.set(id, { id, lon });
    }
  }
  points.set('AriesPoint', { id: 'AriesPoint', lon: 0 });
  return [...points.values()];
}

export type GraphicEphemerisRange = { start: string; end: string; truncated: boolean };

export function graphicEphemerisDateJdn(value: unknown): number {
  const date = parseCivilInputDate(value);
  return date ? civilJdnOfYmd(date.year, date.month, date.day) : NaN;
}

export function graphicEphemerisCivilDate(jdn: number): string {
  const { year, month, day } = civilYmdOfJdn(jdn);
  return formatCivilDate(astroYear(year), month, day);
}

export function graphicEphemerisRange(startDate: unknown, endDate: unknown): GraphicEphemerisRange | null {
  const start = graphicEphemerisDateJdn(startDate);
  const end = graphicEphemerisDateJdn(endDate);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  const truncated = end - start > 366;
  return { start: graphicEphemerisCivilDate(start), end: graphicEphemerisCivilDate(truncated ? start + 366 : end), truncated };
}

type DailyPosition = { date: string; positions?: Record<string, { lon?: number | string | null }> };

// The v3.15 reference interpolates zero crossings of signed folded separation.
export function graphicEphemerisCrossings(rows: DailyPosition[], planets: string[], natal: NatalPoint[], base: number) {
  const crossings = [];
  const period = base > 0 ? base : 90;
  for (const planet of planets) {
    for (const target of natal) {
      let previous: { lon: number; distance: number } | undefined;
      for (const [index, row] of rows.entries()) {
        const position = row?.positions?.[planet]?.lon;
        const lon = position == null ? NaN : Number(position);
        if (!Number.isFinite(lon)) {
          previous = undefined;
          continue;
        }
        const wrapped = fold(lon - target.lon, period);
        const distance = wrapped > period / 2 ? wrapped - period : wrapped;
        if (previous && Math.abs(distance - previous.distance) <= period / 2 &&
            ((previous.distance < 0 && distance >= 0) || (previous.distance > 0 && distance <= 0))) {
          const frac = previous.distance / (previous.distance - distance);
          let movement = lon - previous.lon;
          if (movement > 180) movement -= 360;
          if (movement < -180) movement += 360;
          const longitude = previous.lon + movement * frac;
          const aspect = Math.round(fold(longitude - target.lon, 360) / period) * period % 360;
          crossings.push({ planet, natal: target.id, dayIndex: index - 1 + frac, fromDate: rows[index - 1]!.date, frac, aspect, retro: movement < 0 });
        }
        previous = { lon, distance };
      }
    }
  }
  return crossings.sort((a, b) => a.dayIndex - b.dayIndex);
}
