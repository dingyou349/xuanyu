import {
  FULL_STELLAR,
  HALF_STELLAR,
  type PlanetDef,
} from './qizhengConstants';
import { COMPASS_STELLAR } from './electionCore';
import { MOIRA_COLORS, normDeg as norm } from './qizhengWheelCaptions';
import { asFiniteNumber, asRecord } from './qizhengRecordHelpers';
import type { QizhengBody, QizhengChartData, QizhengRecord } from './qizhengTypes';

export {
  STEM_BRANCHES,
  birthYearFrom,
  buildDashaRing,
  limitAnchor,
  limitAgeOffset,
  limitDegreeForAge,
  limitOffsetFromLife,
  limitSegments,
  limitYearForDegree,
  shortPalaceName,
  stemBranchForYear,
  type DashaCell,
  type DashaPeriodRing,
  type DashaRingModel,
} from './qizhengMoiraDashaRing';

export const MOIRA_WHEEL_R = 560;
export const MOIRA_WHEEL_VIEW = 1180;

export const RING_DRAW_TYPE = [1, 0, 0, 0, 1, -10, -10, 1, 1, 0, 0, 1, -10];
// 相位（aspects）六圆规格：只画 0.51/0.62/0.69/0.76/0.92/0.95 六条圆。
export const ASPECTS_CIRCLES = [2, 4, 5, 6, 7, 8];

export const DEFAULT_SLOTS: Record<string, [number, number]> = {
  anchor: [0, 0],
  branchStars: [0, 1],
  numbers: [1, 2],
  houseNames: [2, 3],
  nowPlanets: [3, 4],
  stellarTickUp: [4, 5],
  stellarNames: [5, 6],
  stellarTickDown: [6, 7],
  birthPlanets: [7, 8],
  godsInner: [8, 9],
  godsOuter: [9, 10],
};

export const ASPECTS_SLOTS: Record<string, [number, number]> = {
  anchor: [0, 1],
  birthPlanets: [1, 2],
  stellarTickUp: [2, 3],
  stellarNames: [3, 4],
  stellarTickDown: [3, 4],
  houseNames: [4, 5],
  branchStars: [5, 6],
  numbers: [6, 6],
  nowPlanets: [6, 6],
  godsInner: [6, 7],
  godsOuter: [7, 7],
};

export const MOIRA_WHEEL_PALETTE = {
  BLACK: MOIRA_COLORS.ink,
  GREEN: MOIRA_COLORS.green,
  BLUE: MOIRA_COLORS.blue,
  RED: MOIRA_COLORS.red,
  NOW_MARK: MOIRA_COLORS.nowMark,
  MAGENTA: 'var(--moira-magenta)',
  PALE: 'var(--moira-pale, rgba(181, 216, 199, 0.25))',
  MUTED_PLANET: 'var(--moira-muted-planet)',
  DIGNITY_GOLD: 'var(--moira-dignity-strong)',
  DIGNITY_WEAK_COLOR: 'var(--moira-dignity-weak)',
  GOLD: 'var(--moira-gold)',
  MUTED_TEXT: 'var(--moira-muted-text, rgba(148, 163, 184, 0.72))',
} as const;

const PLANET_LABEL_COLORS: Record<string, string> = {
  日: 'var(--moira-planet-sun)',
  月: 'var(--moira-planet-moon)',
  金: 'var(--moira-planet-venus)',
  木: 'var(--moira-planet-jupiter)',
  水: 'var(--moira-planet-mercury)',
  火: 'var(--moira-planet-mars)',
  土: 'var(--moira-planet-saturn)',
  计: 'var(--moira-planet-ketu)',
  罗: 'var(--moira-planet-rahu)',
  炁: 'var(--moira-planet-purple)',
  孛: 'var(--moira-planet-darkmoon)',
  天: 'var(--moira-planet-uranus)',
  海: 'var(--moira-planet-neptune)',
  冥: 'var(--moira-planet-pluto)',
  升: 'var(--moira-planet-asc)',
  顶: 'var(--moira-planet-mc)',
};

const GOD_CATEGORY_COLORS: Record<string, string> = {
  吉: 'var(--moira-god-good)',
  凶: 'var(--moira-god-bad)',
  中: 'var(--moira-god-neutral)',
};

const QIZHENG_BRANCH_BASE: Record<string, number> = {
  戌: 0, 酉: 30, 申: 60, 未: 90, 午: 120, 巳: 150,
  辰: 180, 卯: 210, 寅: 240, 丑: 270, 子: 300, 亥: 330,
};

const STELLAR_NAME_ALIAS: Record<string, string> = {
  虛: '虚', 婁: '娄', 畢: '毕', 張: '张', 軫: '轸',
};

export const TWELVE_SIGNS_ALT = [
  '兑酉金', '坤申水', '坤未月', '离午日', '巽巳水', '巽辰金',
  '震卯火', '艮寅木', '艮丑土', '坎子土', '乾亥木', '乾戌火',
];

export interface MoiraFixedStar {
  name: string;
  label: string;
  ra: number;
  lon: number;
}

export interface MoiraPlanetItem extends PlanetDef {
  order: number;
  obj: QizhengBody;
  degree: number;
  labelDegree: number;
  coordinate: '黄经' | '赤经' | null;
  speed: number | null;
  retrograde: boolean;
  dignity?: string;
}

export function moiraThetaFromDegree(degree: number): number {
  return 30 - Number(degree || 0);
}

export function sectorTheta(index: number): number {
  return -15 - 30 * index;
}

export function cnDegree(n: number): string {
  const v = Math.max(0, Math.min(30, Math.floor(Number(n) || 0)));
  const d = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  if (v <= 10) return d[v];
  if (v < 20) return '十' + d[v - 10];
  if (v === 20) return '二十';
  if (v < 30) return '二十' + d[v - 20];
  return '三十';
}

export function dmsText(value: number): string {
  let val = Number(value);
  if (!Number.isFinite(val)) return '';
  val = ((val % 30) + 30) % 30;
  let deg = Math.floor(val);
  const minFloat = (val - deg) * 60;
  let min = Math.floor(minFloat);
  let sec = Math.round((minFloat - min) * 60);
  if (sec >= 60) { sec = 0; min += 1; }
  if (min >= 60) { min = 0; deg += 1; }
  return `${String(deg).padStart(2, '0')}°${String(min).padStart(2, '0')}′${String(sec).padStart(2, '0')}″`;
}

export function godTextSize(count: number): number {
  if (count > 22) return 11;
  if (count > 18) return 13;
  if (count > 14) return 15;
  if (count > 10) return 17;
  if (count > 6) return 19;
  return 21;
}

export function godColumnStep(count: number): { minStep: number; maxStep: number; arc: number } {
  if (count > 22) return { minStep: 0.9, maxStep: 1.25, arc: 27 };
  if (count > 18) return { minStep: 1.1, maxStep: 1.55, arc: 27 };
  if (count > 14) return { minStep: 1.35, maxStep: 1.9, arc: 27 };
  if (count > 10) return { minStep: 1.8, maxStep: 2.7, arc: 27 };
  return { minStep: 2.7, maxStep: 5.1, arc: 25 };
}

export function godColor(name: string, categoryMap: Record<string, string>): string {
  const category = categoryMap[`${name ?? ''}`.trim()];
  return GOD_CATEGORY_COLORS[category] || MOIRA_WHEEL_PALETTE.MUTED_TEXT;
}

export function planetDisplayColor(
  item: Pick<MoiraPlanetItem, 'label' | 'speed' | 'retrograde' | 'dignity'>,
): string {
  const base = PLANET_LABEL_COLORS[item.label] || MOIRA_WHEEL_PALETTE.GREEN;
  if (item.speed !== null && item.speed !== undefined && Number.isFinite(Number(item.speed))) {
    const speed = Number(item.speed);
    if (speed < -0.000001) return MOIRA_WHEEL_PALETTE.RED;
    if (Math.abs(speed) < 0.002) return MOIRA_WHEEL_PALETTE.MAGENTA;
  } else if (item.retrograde === true) {
    return MOIRA_WHEEL_PALETTE.RED;
  }
  const dignity = `${item.dignity ?? ''}`.trim();
  if (dignity) {
    if (['庙', '旺', '入垣', '得地', '入庙', '升殿'].indexOf(dignity) >= 0) return MOIRA_WHEEL_PALETTE.DIGNITY_GOLD;
    if (['陷', '失', '落', '失垣', '落陷'].indexOf(dignity) >= 0) return MOIRA_WHEEL_PALETTE.DIGNITY_WEAK_COLOR;
  }
  return base;
}

export function canonicalStellarName(raw: unknown): string {
  const first = `${raw ?? ''}`.trim().slice(0, 1);
  return STELLAR_NAME_ALIAS[first] || first;
}

function parseMansionPosition(position: unknown): number | null {
  const text = `${position ?? ''}`;
  const match = /^(\d{1,2})([子丑寅卯辰巳午未申酉戌亥])[^\d]*?(\d{1,2})['′](\d{1,2})/.exec(text);
  if (!match) return null;
  const base = QIZHENG_BRANCH_BASE[match[2]];
  if (base === undefined) return null;
  return norm(base + Number(match[1]) + Number(match[3]) / 60 + Number(match[4]) / 3600);
}

export function fullStellarByName(name: string): string {
  const canonical = canonicalStellarName(name);
  const i = HALF_STELLAR.indexOf(canonical);
  return i >= 0 ? FULL_STELLAR[i] : canonical || '';
}

export function buildContractStars(mansions: unknown, systemLabel?: string | null): MoiraFixedStar[] {
  const list = Array.isArray(mansions) ? mansions : [];
  const usable = (raw: unknown): raw is QizhengRecord => {
    const item = asRecord(raw);
    return !!item && Array.isArray(item.boundaries) && item.boundaries.length > 0;
  };
  const explicitSelection = systemLabel !== undefined;
  const system = explicitSelection
    ? list.find((item): item is QizhengRecord => usable(item) && item.label === systemLabel)
    : list.find((item): item is QizhengRecord => usable(item) && item.label === '今制') || list.find(usable);
  if (!system || !Array.isArray(system.boundaries)) return [];
  const rows: MoiraFixedStar[] = [];
  for (const rawBoundary of system.boundaries) {
    const boundary = asRecord(rawBoundary);
    let ra = parseMansionPosition(boundary?.position ?? boundary?.positionText);
    if (ra === null) {
      const startLon = asFiniteNumber(boundary?.startLon);
      if (startLon !== null) ra = norm(startLon);
    }
    if (ra === null) continue;
    const name = canonicalStellarName(boundary?.name);
    if (!name) continue;
    rows.push({ name, label: fullStellarByName(name), ra, lon: ra });
  }
  rows.sort((a, b) => a.ra - b.ra);
  return rows;
}

export function buildFixedStars(
  chart: QizhengChartData | QizhengRecord | null | undefined,
  contractMansions?: unknown,
  strictContract = false,
  systemLabel?: string | null,
): MoiraFixedStar[] {
  const c = asRecord(chart);
  const src = c && Array.isArray(c.fixedStarSu28) && c.fixedStarSu28.length ? c.fixedStarSu28 : null;
  if (src) {
    return src.flatMap((rawItem, idx): MoiraFixedStar[] => {
      const item = asRecord(rawItem);
      const ra = asFiniteNumber(item?.ra);
      if (ra === null) return [];
      const lonRaw = asFiniteNumber(item?.lon);
      const rawName = String(item?.name || '');
      return [{
        name: canonicalStellarName(rawName) || HALF_STELLAR[idx] || '',
        label: fullStellarByName(rawName) || FULL_STELLAR[idx] || HALF_STELLAR[idx] || '',
        ra,
        lon: lonRaw ?? ra,
      }];
    });
  }
  const contractStars = buildContractStars(contractMansions, systemLabel);
  if (contractStars.length) return contractStars;
  if (strictContract) return [];
  return COMPASS_STELLAR.map(([name, ra], idx) => ({
    name,
    label: FULL_STELLAR[idx] || name,
    ra: Number(ra),
    lon: Number(ra),
  }));
}

export function stellarIndexForDegree(stars: MoiraFixedStar[], degree: number): number {
  const value = norm(degree);
  for (let i = 0; i < stars.length; i++) {
    const start = norm(stars[i].ra);
    const end = norm(stars[(i + 1) % stars.length].ra);
    if (start <= end) {
      if (value >= start && value < end) return i;
    } else if (value >= start || value < end) {
      return i;
    }
  }
  return -1;
}
