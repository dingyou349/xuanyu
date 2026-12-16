import { HALF_STELLAR } from './qizhengConstants';
import {
  COMPASS_STELLAR,
  PICK_LAYOUTS,
  applyDeclination,
  pickLayoutMode,
  quickWheelAz,
  resolveRingShifts,
} from './electionCore';
import { normDeg as norm } from './qizhengWheelCaptions';
import { moiraDisplayCoordinate, moiraDisplayPosition, moiraUsesEcliptic } from './qizhengAspects';
import { asBodyList, asFiniteNumber, asRecord } from './qizhengRecordHelpers';
import type { QizhengBody, QizhengChartData, QizhengDisplayConfig, QizhengElectionConfig, QizhengParams, QizhengRecord } from './qizhengTypes';
import type { QizhengElectionPanData, QizhengElectionPlanet } from './useQizhengElectionPan';

export const PICK_WHEEL_R = 560;
export const PICK_WHEEL_VIEW = 1180;

export const PICK_MOUNTAINS = ['子', '癸', '丑', '艮', '寅', '甲', '卯', '乙', '辰', '巽', '巳', '丙', '午', '丁', '未', '坤', '申', '庚', '酉', '辛', '戌', '乾', '亥', '壬'];
export const PICK_BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
export const PICK_INNER_PAIR = ['土子', '土丑', '木寅', '火卯', '金辰', '水巳', '日午', '月未', '水申', '金酉', '火戌', '木亥'];
export const PICK_HOUSE_LABEL = ['命宫', '相貌', '福德', '官禄', '迁移', '疾厄', '夫妻', '奴仆', '男女', '田宅', '兄弟', '财帛'];
export const PICK_HOUSE_NUMBERS = ['1', '12', '11', '10', '9', '8', '7', '6', '5', '4', '3', '2'];

export const PICK_BRANCH_LORDS: Record<string, string> = {
  子: '土星', 丑: '土星', 寅: '木星', 卯: '火星', 辰: '金星', 巳: '水星',
  午: '太阳', 未: '太阴', 申: '水星', 酉: '金星', 戌: '火星', 亥: '木星',
};

export const PICK_PLATE_LABELS: Record<string, string> = {
  tian: '天盘',
  di: '地盘',
  ren: '人盘',
};

const PICK_BIRTH_DEFS = [
  { id: 'Sun', label: '日' },
  { id: 'Moon', label: '月' },
  { id: 'Venus', label: '金' },
  { id: 'Jupiter', label: '木' },
  { id: 'Mercury', label: '水' },
  { id: 'Mars', label: '火' },
  { id: 'Saturn', label: '土' },
  { id: 'Ketu', label: '计' },
  { id: 'Rahu', label: '罗' },
  { id: 'PurpleClouds', label: '炁' },
  { id: 'DarkMoon', label: '孛' },
  { id: 'Uranus', label: '天' },
  { id: 'Neptune', label: '海' },
  { id: 'Pluto', label: '冥' },
  { id: 'Asc', label: '升' },
  { id: 'MC', label: '顶' },
];

export interface PickStellarItem {
  name: string;
  ra: number;
  lon: number;
}

export interface PickBirthPlanet extends QizhengBody {
  id: string;
  label: string;
  lon: number;
  coordinate: '黄经' | '赤经' | null;
}

export interface PickElectionPlanet extends QizhengElectionPlanet {
  dynAz: number;
  drawAz: number;
}

export function pickThetaFromDegree(degree: number): number {
  return 90 + Number(degree || 0);
}

const STATIC_ROT = -15;
export function staticTheta(degree: number): number {
  return pickThetaFromDegree(Number(degree || 0) + STATIC_ROT);
}

export function eclipticTheta(lon: number): number {
  return 45 - Number(lon || 0);
}

// 优先当前宿度制；缺宿表时使用择日端点的实时距星，最后才回退内置距星。
export function pickStellarRing(
  rawChart: QizhengChartData | QizhengRecord | null | undefined,
  electionData?: QizhengElectionPanData | QizhengRecord | null,
): PickStellarItem[] {
  const c = asRecord(rawChart);
  const src = c && Array.isArray(c.fixedStarSu28) ? c.fixedStarSu28 : null;
  if (src && src.length === 28) {
    const stars = src.map((raw, idx) => {
      const item = asRecord(raw);
      return {
        name: String(item?.name || HALF_STELLAR[idx] || ''),
        ra: Number(item?.ra),
        lon: Number(item?.lon ?? item?.ra),
      };
    });
    if (stars.every((star) => Number.isFinite(star.ra) && Number.isFinite(star.lon))) return stars;
  }
  const runtime = asRecord(electionData)?.stellarLon;
  if (Array.isArray(runtime) && runtime.length === 28) {
    const stars = runtime.map((raw, idx) => {
      const item = asRecord(raw);
      const lon = asFiniteNumber(item?.lon);
      return {
        name: String(item?.name || HALF_STELLAR[idx] || ''),
        ra: lon,
        lon,
      };
    });
    if (stars.every((star): star is PickStellarItem => star.ra !== null && star.lon !== null)) return stars;
  }
  return COMPASS_STELLAR.map(([name, ra]) => ({ name, ra: Number(ra), lon: Number(ra) }));
}

export function lifeSector(
  chart: QizhengChartData | QizhengRecord | null | undefined,
  params: QizhengParams | QizhengRecord | null | undefined,
  electionData: QizhengElectionPanData | QizhengRecord | null | undefined,
): number | null {
  const longitude = asFiniteNumber(asRecord(electionData)?.lifeDeg);
  let anchor = longitude;
  if (longitude !== null && !moiraUsesEcliptic(chart, params)) {
    const l = (norm(longitude) * Math.PI) / 180;
    const obliquity = (23.4392911 * Math.PI) / 180;
    anchor = norm((Math.atan2(Math.sin(l) * Math.cos(obliquity), Math.cos(l)) * 180) / Math.PI);
  }
  if (anchor === null) {
    const objects = asBodyList(asRecord(chart)?.objects);
    const asc = objects.find((object) => object.id === 'Asc');
    const lifeMode = asRecord(params)?.guolaoLifeMode;
    const life = lifeMode && lifeMode !== 'asc'
      ? objects.find((object) => object.id === 'LifeMasterDeg74') || asc : asc;
    anchor = moiraUsesEcliptic(chart, params)
      ? asFiniteNumber(life?.lon ?? life?.ra) : asFiniteNumber(life?.ra ?? life?.lon);
  }
  return anchor === null ? null : (10 - Math.floor(norm(anchor) / 30) + 12) % 12;
}

export function buildPickBirthPlanets(
  rawChart: QizhengChartData | QizhengRecord,
  params: QizhengParams | QizhengRecord | undefined,
  hiddenPlanets: string[] | undefined,
): PickBirthPlanet[] {
  const objs = asBodyList(asRecord(rawChart)?.objects);
  const hidden = new Set(hiddenPlanets || []);
  const sourceIds: Record<string, string> = {
    Ketu: 'South Node', Rahu: 'North Node', PurpleClouds: 'Purple Clouds', DarkMoon: 'Dark Moon',
  };
  return PICK_BIRTH_DEFS.flatMap((def) => {
    if (hidden.has(def.label) || hidden.has(def.id) || hidden.has(sourceIds[def.id])) return [];
    const object = objs.find((o) => (
      o.id === def.id
      || (sourceIds[def.id] && o.id === sourceIds[def.id])
      || o.label === def.label
      || o.name === def.label
    ));
    const position = moiraDisplayPosition(object, rawChart, params);
    return position ? [{
      ...(object ?? {}),
      id: def.id,
      label: def.label,
      lon: position.degree,
      coordinate: moiraDisplayCoordinate(object, rawChart, params),
    }] : [];
  });
}

export function buildPickElectionPlanets(
  electionData: QizhengElectionPanData | QizhengRecord | null | undefined,
  election: QizhengElectionConfig,
  display: QizhengDisplayConfig,
): PickElectionPlanet[] {
  const ed = asRecord(electionData);
  const rawList = Array.isArray(ed?.planets) ? (ed.planets as QizhengElectionPlanet[]) : [];
  const quick = election.dynMode === 'quick';
  const pool = asRecord(ed?.housesBySystem);
  const cuspsRaw = (election.hsys ? pool?.[election.hsys] : undefined) ?? pool?.A;
  const usableCusps = Array.isArray(cuspsRaw) && cuspsRaw.length >= 12
    && cuspsRaw.slice(0, 12).every((cusp) => asFiniteNumber(cusp) !== null);
  const numericCusps = usableCusps ? (cuspsRaw as unknown[]).slice(0, 12).map((c) => Number(c)) : [];
  const hidden = new Set(display.hiddenPlanets || []);
  const visible = rawList
    .map((p) => ({
      ...p,
      dynAz: quick
        ? (usableCusps && asFiniteNumber(p.lonTropical) !== null
          ? quickWheelAz(Number(p.lonTropical), numericCusps)
          : null)
        : asFiniteNumber(p.azimuth),
    }))
    .filter((p): p is QizhengElectionPlanet & { dynAz: number } => (
      p.dynAz !== null && Number.isFinite(p.dynAz) && !hidden.has(p.id) && !hidden.has(p.label)
    ));
  const shifted = resolveRingShifts(visible.map((p) => p.dynAz), 12.0);
  return visible.map((p, i) => ({
    ...p,
    drawAz: shifted[i],
  }));
}

export function buildPickZuoShanGeometry(
  election: QizhengElectionConfig,
  declination: number | undefined,
  rot: number,
  activePick: (typeof PICK_LAYOUTS)[string],
  r: (idx: number) => number,
) {
  const zuoShan = asFiniteNumber(election.zuoShanDeg);
  const shown = applyDeclination(zuoShan ?? 0, election.ziZheng === 'magnetic' ? 'magnetic' : 'true', Number(declination) || 0);
  const zsTheta = 90 + norm(shown) + rot;
  const dist = r(0) - 1;
  const rad = ((zsTheta + 180) * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  const tip = { x: dist * ux, y: dist * uy };
  const tail = { x: -dist * ux, y: -dist * uy };
  const len = dist / 4;
  const back = { x: (dist - len) * ux, y: (dist - len) * uy };
  const perp = { x: -uy, y: ux };
  const wingA = { x: back.x + perp.x * len * 0.55, y: back.y + perp.y * len * 0.55 };
  const wingB = { x: back.x - perp.x * len * 0.55, y: back.y - perp.y * len * 0.55 };
  const markBars = activePick.markBands.map(([a, b]: [number, number]) => {
    const lo = r(a);
    const hi = r(b);
    return {
      p1: { x: lo * ux, y: lo * uy },
      p2: { x: hi * ux, y: hi * uy },
      np1: { x: -lo * ux, y: -lo * uy },
      np2: { x: -hi * ux, y: -hi * uy },
    };
  });
  return { zuoShan, tip, tail, wingA, wingB, markBars };
}

export function resolvePickLayout(election: QizhengElectionConfig) {
  return PICK_LAYOUTS[pickLayoutMode(election)] || PICK_LAYOUTS.pick;
}
