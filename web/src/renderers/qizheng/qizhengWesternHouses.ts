import { moiraUsesEcliptic } from './qizhengAspects';

const norm = (value: number) => ((value % 360) + 360) % 360;
const finite = (value: unknown): number | null => {
  if (value === undefined || value === null || value === '') return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
};

/** 静盘宫头为黄经，赤仪按四轴真实赤经插值。 */
export function guolaoWesternCusps(electionData: any, hsys: string, chart: any, params: any): number[] | null {
  const pool = electionData?.staticHousesBySystem || electionData?.housesBySystem;
  const raw = pool?.[hsys] || pool?.P || pool?.A;
  if (!Array.isArray(raw) || raw.length < 12) return null;
  const values = raw.slice(0, 12).map(finite);
  if (values.some((value: number | null) => value === null)) return null;
  const cusps = values as number[];
  if (moiraUsesEcliptic(chart, params)) return cusps;
  const objects = Array.isArray(chart?.objects) ? chart.objects : [];
  const axes = ['Asc', 'IC', 'Desc', 'MC'].map(id => objects.find((object: any) => object?.id === id));
  if (!axes.every((axis: any) => finite(axis?.lon) !== null && finite(axis?.ra) !== null)) return cusps;
  const lon = axes.map((axis: any) => norm(Number(axis.lon)));
  const ra = axes.map((axis: any) => norm(Number(axis.ra)));
  const near = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180) < 0.02;
  if (!near(cusps[0], lon[0]) || !near(cusps[9], lon[3])) {
    return cusps.map(cusp => norm(cusp + ra[0] - cusps[0]));
  }
  return cusps.map((cusp, index) => {
    if (index % 3 === 0) return ra[index / 3];
    const quadrant = Math.floor(index / 3);
    const next = (quadrant + 1) % 4;
    const lonSpan = norm(lon[next] - lon[quadrant]) || 360;
    const raSpan = norm(ra[next] - ra[quadrant]) || 360;
    return norm(ra[quadrant] + norm(cusp - lon[quadrant]) / lonSpan * raSpan);
  });
}
