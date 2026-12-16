import { LIST_SIGNS } from '../../../renderers/astroClassical/astroConst.js';
import { fmtDegree } from './astroExtraFmt';

export interface EphemerisPositionRow {
  sign?: unknown;
  signlon?: unknown;
  lon?: unknown;
  toSign?: string;
}

/** 星历事件的页面和快照共用座度；入座以目标座为准，避免边界求根四舍五入跨座。 */
export function ephemerisPosition(row: EphemerisPositionRow | null | undefined): string {
  if (!row) return '-';
  if (row.sign) return fmtDegree(row);
  if (row.lon === null || row.lon === undefined || (typeof row.lon === 'string' && !row.lon.trim())) return '-';
  const longitude = Number(row.lon);
  if (!Number.isFinite(longitude)) return '-';
  const x = ((longitude % 360) + 360) % 360;
  let index = row.toSign ? LIST_SIGNS.indexOf(row.toSign) : -1;
  if (index < 0) index = Math.floor(x / 30) % 12;
  let degree = ((x - index * 30) % 360 + 360) % 360;
  if (degree >= 30) degree = degree > 345 ? 0 : 29.99;
  return fmtDegree({ sign: LIST_SIGNS[index], signlon: Math.min(degree, 29.99) });
}
