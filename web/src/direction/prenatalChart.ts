import { calculateChartNative } from '../platform/tauriBridge';
import { classicalBackendOverridesFromPlain } from '../renderers/astroClassical/classicalChartGlobals.js';
import { asOptionalRecord, asRecord, type AstroChartBody, type DirectionChartData, type UnknownRecord } from './directionTypes';

type Params = Record<string, unknown>;
type SyzygyTime = { date: string; time: string };

// The reference forwards natal classical options, but omits its life-degree
// mode for the independently calculated prenatal chart.
function prenatalChartParams(params: Params, syzygy: SyzygyTime) {
  const p: UnknownRecord = { ...asRecord(params.options),
    ...Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined)) };
  return { date: syzygy.date, time: syzygy.time, ad: p.ad || 1, zone: p.zone, lat: p.lat, lon: p.lon,
    hsys: p.hsys ?? 0, zodiacal: p.zodiacal ?? 0, siderealAyanamsa: p.siderealAyanamsa ?? '',
    ...(p.siderealAyanamsa === 'user' ? { userAyanT0: p.userAyanT0, userAyanDeg: p.userAyanDeg } : {}),
    tradition: false, predictive: false, orbs: p.orbs, orbScale: p.orbScale,
    ...(p.termsVariant ? { termsVariant: p.termsVariant } : {}),
    ...(p.geminiBoundEmended ? { geminiBoundEmended: 1 } : {}),
    ...(p.westNodeType && p.westNodeType !== 'mean' ? { westNodeType: p.westNodeType } : {}),
    ...(p.sectBuffer && p.sectBuffer !== 'geo' ? { sectBuffer: p.sectBuffer } : {}),
    ...(p.leoBoundFirst === 1 || p.leoBoundFirst === '1' ? { leoBoundFirst: 1 } : {}),
    ...(p.triplicity && p.triplicity !== 'Dorothean' ? { triplicity: p.triplicity } : {}),
    ...(p.lotReversal === 0 || p.lotReversal === '0' ? { lotReversal: 0 } : {}),
    ...classicalBackendOverridesFromPlain(p) };
}
export function calculatePrenatalChart(params: Params, syzygy: SyzygyTime): Promise<DirectionChartData> {
  return calculateChartNative<DirectionChartData>({ kind: 'astrology', name: '产前朔望', fullAstrology: true,
    chartDefaults: 'derived', preserveCoordinates: true, params: prenatalChartParams(params, syzygy) });
}
export function rawPrenatalChart(result: unknown): AstroChartBody | undefined {
  const rec = asOptionalRecord(result);
  const res = asOptionalRecord(rec?.result);
  const payload = asOptionalRecord(res?.Result) || res || asOptionalRecord(rec?.Result) || rec;
  return asOptionalRecord(payload?.chart) as AstroChartBody | undefined;
}
