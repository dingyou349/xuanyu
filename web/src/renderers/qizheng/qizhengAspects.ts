import { MOIRA_ASPECT_DEFS, MOIRA_DEFAULT_ASPECTS, MOIRA_PLANET_DEFS, type AspectDef, type PlanetDef } from './qizhengConstants';
import { asBodyList, asRecord } from './qizhengRecordHelpers';
import type { QizhengBody, QizhengChartData, QizhengParams, QizhengRecord, QizhengRootResult } from './qizhengTypes';

export interface MoiraAspectOptions {
  aspects?: string[];
  aspectOrbs?: Partial<Record<string, number | string>>;
  hiddenPlanets?: string[];
}
export interface MoiraAspectBody {
  id: string;
  label: string;
  fullName: string;
  degree: number;
  speed: number | null;
}
export interface MoiraAspectPair {
  a: MoiraAspectBody;
  b: MoiraAspectBody;
  aspect: AspectDef;
  target: number;
  orb: number;
  state: '精确' | '入相' | '离相' | '—';
}

type ChartLike = QizhengChartData | QizhengRecord | null | undefined;
type RootLike = QizhengRootResult | QizhengRecord | null | undefined;
type ParamsLike = QizhengParams | QizhengRecord | null | undefined;

function numberOrNull(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function moiraUsesEcliptic(chart: ChartLike, params?: ParamsLike): boolean {
  const c = asRecord(chart);
  const cp = asRecord(c?.params);
  const p = asRecord(params);
  if (c?.displayCoord === 'ecliptic') return true;
  if (c?.displayCoord === 'equatorial') return false;
  const mode = numberOrNull(cp?.doubingSu28 ?? p?.doubingSu28);
  return mode === 4 || numberOrNull(cp?.guolaoZhengSidereal ?? p?.guolaoZhengSidereal) === 1;
}

const SOURCE_IDS: Record<string, string> = {
  Ketu: 'South Node', Rahu: 'North Node', PurpleClouds: 'Purple Clouds', DarkMoon: 'Dark Moon',
};

/** 契约与上游西占盘使用不同的四余标识；盘面和相位共用同一查找。 */
export function findMoiraObject<T extends readonly unknown[]>(pool: T, def: PlanetDef): T[number] | undefined {
  return pool.find((entry) => {
    const o = asRecord(entry);
    return !!o && (
      o.id === def.id
      || (SOURCE_IDS[def.id] && o.id === SOURCE_IDS[def.id])
      || o.label === def.label
      || o.name === def.label
      || o.name === def.fullName
      || o.fullName === def.fullName
    );
  }) as T[number] | undefined;
}

/** 用盘面的同一坐标口径读取位置与日速，缺少该口径时兼容只有黄经的契约盘。 */
function moiraPositionWithCoordinate(
  object: QizhengBody | QizhengRecord | null | undefined,
  chart: ChartLike,
  params?: ParamsLike,
): { degree: number; speed: number | null; coordinate: '黄经' | '赤经' } | null {
  const o = asRecord(object);
  const lon = numberOrNull(o?.lon ?? o?.longitude ?? o?.degree);
  const ra = numberOrNull(o?.ra);
  const preferLon = moiraUsesEcliptic(chart, params);
  const useLon = preferLon ? lon !== null || ra === null : ra === null;
  const value = useLon ? (lon ?? ra) : (ra ?? lon);
  if (value === null) return null;
  const lonSpeed = numberOrNull(o?.lonspeed ?? o?.speed ?? o?.dailySpeed);
  const raSpeed = numberOrNull(o?.raspeed);
  // 上游合成点的赤经速度可能恒为 0；此时沿用可用的黄经速度。
  const speed = useLon
    ? lonSpeed
    : (raSpeed !== null && (raSpeed !== 0 || lonSpeed === null || lonSpeed === 0) ? raSpeed : lonSpeed);
  // 与参考端使用相同的取余顺序，避免给正常的正角度加 360 再取余
  // 带来浮点误差，改变等速星曜的入离相判断。
  const remainder = value % 360;
  return { degree: remainder < 0 ? remainder + 360 : remainder, speed, coordinate: useLon ? '黄经' : '赤经' };
}

export function moiraDisplayPosition(
  object: QizhengBody | QizhengRecord | null | undefined,
  chart: ChartLike,
  params?: ParamsLike,
): { degree: number; speed: number | null } | null {
  const position = moiraPositionWithCoordinate(object, chart, params);
  return position ? { degree: position.degree, speed: position.speed } : null;
}

/** 回退时提示实际采用的坐标，避免将赤经标成黄经。 */
export function moiraDisplayCoordinate(
  object: QizhengBody | QizhengRecord | null | undefined,
  chart: ChartLike,
  params?: ParamsLike,
): '黄经' | '赤经' | null {
  return moiraPositionWithCoordinate(object, chart, params)?.coordinate ?? null;
}

/** 同一星曜来源顺序供本命轮盘、相位表和快照使用。 */
export function moiraObjectPool(chart: ChartLike, root: RootLike): QizhengBody[] {
  const c = asRecord(chart);
  const cq = asRecord(c?.qizheng);
  const r = asRecord(root);
  const rq = asRecord(r?.qizheng);
  return [
    ...asBodyList(c?.objects),
    ...asBodyList(c?.planets),
    ...asBodyList(cq?.planets),
    ...asBodyList(rq?.planets),
    ...asBodyList(r?.planets),
  ];
}

function moiraAspectBodies(
  chart: ChartLike,
  root: RootLike,
  params: ParamsLike,
  display: MoiraAspectOptions,
): MoiraAspectBody[] {
  const pool = moiraObjectPool(chart, root);
  const hidden = new Set(display.hiddenPlanets || []);
  return MOIRA_PLANET_DEFS.flatMap((def: PlanetDef) => {
    if (hidden.has(def.label)) return [];
    const object = findMoiraObject(pool, def);
    const position = moiraDisplayPosition(object, chart, params);
    return position ? [{ id: def.id, label: def.label, fullName: def.fullName, ...position }] : [];
  });
}

/** 旧契约可能只提供一种坐标；与上游一样回退时，须向使用者说明口径。 */
export function moiraCoordinateNotice(
  chart: ChartLike,
  root: RootLike,
  params: ParamsLike,
  display: MoiraAspectOptions = {},
): string {
  const pool = moiraObjectPool(chart, root);
  const hidden = new Set(display.hiddenPlanets || []);
  const preferLon = moiraUsesEcliptic(chart, params);
  const available = MOIRA_PLANET_DEFS.filter((def) => {
    if (hidden.has(def.label)) return false;
    const object = findMoiraObject(pool, def);
    return !!object && (numberOrNull(object.lon ?? object.longitude ?? object.degree) !== null || numberOrNull(object.ra) !== null);
  });
  const fallback = available.filter((def) => {
    const object = findMoiraObject(pool, def);
    if (!object) return false;
    const lon = numberOrNull(object.lon ?? object.longitude ?? object.degree);
    const ra = numberOrNull(object.ra);
    return preferLon ? lon === null && ra !== null : ra === null && lon !== null;
  });
  if (!fallback.length) return '';
  const names = fallback.length === available.length ? '本盘星曜'
    : fallback.length <= 3 ? fallback.map((def) => def.fullName).join('、')
      : `部分星曜（${fallback.length}个）`;
  return preferLon
    ? `${names}缺少黄经，盘面与相位使用赤经回退；结果不代表完整黄仪计算。`
    : `${names}缺少赤经，盘面与相位使用黄经回退；结果不代表完整赤仪计算。`;
}

/** 盘面、列表和快照共享相位顺序、容许度、副角及入离相结果。 */
export function computeMoiraAspectPairs(
  chart: ChartLike,
  root: RootLike,
  params: ParamsLike,
  display: MoiraAspectOptions = {},
): MoiraAspectPair[] {
  const enabled = display.aspects ?? MOIRA_DEFAULT_ASPECTS;
  if (!enabled.length) return [];
  const bodies = moiraAspectBodies(chart, root, params, display);
  const gap = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  const out: MoiraAspectPair[] = [];
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i];
      const b = bodies[j];
      const separation = gap(a.degree, b.degree);
      for (const aspect of MOIRA_ASPECT_DEFS) {
        if (!enabled.includes(aspect.key)) continue;
        const configured = numberOrNull(display.aspectOrbs?.[aspect.key]);
        const allowed = configured ?? aspect.orb;
        const target = [aspect.angle, aspect.alt].find((angle) => angle !== undefined && Math.abs(separation - angle) <= allowed);
        if (target === undefined) continue;
        const orb = Math.abs(separation - target);
        let state: MoiraAspectPair['state'] = '—';
        if (a.speed !== null && b.speed !== null) {
          const next = Math.abs(gap(a.degree + a.speed * 0.01, b.degree + b.speed * 0.01) - target);
          state = orb < 1e-6 ? '精确' : (next < orb ? '入相' : '离相');
        }
        out.push({ a, b, aspect, target, orb, state });
        break;
      }
    }
  }
  return out;
}

export function moiraAspectRows(pairs: MoiraAspectPair[]) {
  return pairs.map((pair) => ({
    key: `${pair.a.id}-${pair.b.id}-${pair.aspect.key}`,
    from: pair.a.fullName,
    to: pair.b.fullName,
    aspect: `${pair.aspect.key} ${pair.target}°`,
    state: pair.state,
    orb: `${Math.round(pair.orb * 1000) / 1000}°`,
    color: pair.aspect.color,
  }));
}

/** 保留契约快照其他段，用当前盘面同源相位替换旧相位段。 */
export function withMoiraAspectSnapshot(snapshot: string, rows: ReturnType<typeof moiraAspectRows>, notice = ''): string {
  const section = ['[相位]', ...(notice ? [notice] : []), ...(rows.length
    ? rows.map((row) => `· 相位：${row.from} ${row.aspect} ${row.to}（${row.state}，误差 ${row.orb}）`)
    : ['无可显示的相位'])];
  const lines = snapshot.trim().split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === '[相位]');
  if (start < 0) return [...lines, '', ...section].join('\n');
  let end = start + 1;
  while (end < lines.length && !/^\[[^\]]+\]\s*$/.test(lines[end].trim())) end++;
  return [...lines.slice(0, start), ...section, ...(end < lines.length ? ['', ...lines.slice(end)] : [])].join('\n');
}
