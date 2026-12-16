import { moiraUsesEcliptic } from './qizhengAspects';
import { asBodyList, asFiniteNumber, asRecord } from './qizhengRecordHelpers';
import type { QizhengChartData, QizhengParams, QizhengRecord } from './qizhengTypes';
import type { QizhengElectionPanData } from './useQizhengElectionPan';

const norm = (value: number) => ((value % 360) + 360) % 360;

/** 静盘宫头为黄经，赤仪按四轴真实赤经插值。 */
export function guolaoWesternCusps(
  electionData: QizhengElectionPanData | QizhengRecord | null | undefined,
  hsys: string,
  chart: QizhengChartData | QizhengRecord | null | undefined,
  params?: QizhengParams | QizhengRecord | null,
): number[] | null {
  const ed = asRecord(electionData);
  const pool = asRecord(ed?.staticHousesBySystem) ?? asRecord(ed?.housesBySystem);
  const raw = pool?.[hsys] ?? pool?.P ?? pool?.A;
  if (!Array.isArray(raw) || raw.length < 12) return null;
  const values = raw.slice(0, 12).map(asFiniteNumber);
  if (values.some((value): value is null => value === null)) return null;
  const cusps = values as number[];
  if (moiraUsesEcliptic(chart, params)) return cusps;
  const objects = asBodyList(asRecord(chart)?.objects);
  const axes = ['Asc', 'IC', 'Desc', 'MC'].map((id) => objects.find((object) => object.id === id));
  const lonVals = axes.map((axis) => asFiniteNumber(axis?.lon));
  const raVals = axes.map((axis) => asFiniteNumber(axis?.ra));
  if (lonVals.some((v) => v === null) || raVals.some((v) => v === null)) return cusps;
  const lon = (lonVals as number[]).map(norm);
  const ra = (raVals as number[]).map(norm);
  const near = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180) < 0.02;
  if (!near(cusps[0], lon[0]) || !near(cusps[9], lon[3])) {
    return cusps.map((cusp) => norm(cusp + ra[0] - cusps[0]));
  }
  return cusps.map((cusp, index) => {
    if (index % 3 === 0) return ra[index / 3];
    const quadrant = Math.floor(index / 3);
    const next = (quadrant + 1) % 4;
    const lonSpan = norm(lon[next] - lon[quadrant]) || 360;
    const raSpan = norm(ra[next] - ra[quadrant]) || 360;
    return norm(ra[quadrant] + (norm(cusp - lon[quadrant]) / lonSpan) * raSpan);
  });
}
