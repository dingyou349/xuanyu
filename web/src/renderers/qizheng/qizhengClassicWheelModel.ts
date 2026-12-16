import { moiraUsesEcliptic } from './qizhengAspects';
import { asFiniteNumber, asRecord } from './qizhengRecordHelpers';
import type { QizhengChartData, QizhengParams, QizhengRecord } from './qizhengTypes';

export const CLASSIC_W = 960;
export const CLASSIC_H = 960;
export const CLASSIC_MARGIN = 16;
export const CLASSIC_SU28_OFFSET = 110;

// 12 Signs in classical GuoLao order (戌=0 .. 亥=11)
export const SZ_SIGNS_HEADER = [
  { ci: '降娄', branch: '戌', sep: '|', color: 'var(--classic-elem-fire)', zi: '戌' },
  { ci: '大梁', branch: '酉', sep: '|', color: 'var(--classic-elem-earth)', zi: '酉' },
  { ci: '实沉', branch: '申', sep: '|', color: 'var(--classic-elem-wood)', zi: '申' },
  { ci: '鹑首', branch: '未', sep: '--', color: 'var(--classic-elem-water)', zi: '未' },
  { ci: '鹑火', branch: '午', sep: '--', color: 'var(--classic-elem-fire)', zi: '午' },
  { ci: '鹑尾', branch: '巳', sep: '--', color: 'var(--classic-elem-earth)', zi: '巳' },
  { ci: '寿星', branch: '辰', sep: '|', color: 'var(--classic-elem-wood)', zi: '辰' },
  { ci: '大火', branch: '卯', sep: '|', color: 'var(--classic-elem-water)', zi: '卯' },
  { ci: '析木', branch: '寅', sep: '|', color: 'var(--classic-elem-fire)', zi: '寅' },
  { ci: '星纪', branch: '丑', sep: '--', color: 'var(--classic-elem-earth)', zi: '丑' },
  { ci: '玄枵', branch: '子', sep: '--', color: 'var(--classic-elem-wood)', zi: '子' },
  { ci: '娵訾', branch: '亥', sep: '--', color: 'var(--classic-elem-water)', zi: '亥' },
] as const;

export const SU28_NAMES = [
  '角', '亢', '氐', '房', '心', '尾', '箕',
  '斗', '牛', '女', '虚', '危', '室', '壁',
  '奎', '娄', '胃', '昴', '毕', '觜', '参',
  '井', '鬼', '柳', '星', '张', '翼', '轸',
];

const SU28_COLORS = [
  'var(--classic-elem-wood)', 'var(--classic-elem-wood)', 'var(--classic-elem-water)', 'var(--classic-elem-water)', 'var(--classic-elem-water)', 'var(--classic-elem-fire)', 'var(--classic-elem-fire)',
  'var(--classic-elem-earth)', 'var(--classic-elem-earth)', 'var(--classic-elem-wood)', 'var(--classic-elem-wood)', 'var(--classic-elem-wood)', 'var(--classic-elem-water)', 'var(--classic-elem-water)',
  'var(--classic-elem-fire)', 'var(--classic-elem-fire)', 'var(--classic-elem-earth)', 'var(--classic-elem-earth)', 'var(--classic-elem-earth)', 'var(--classic-elem-wood)', 'var(--classic-elem-wood)',
  'var(--classic-elem-water)', 'var(--classic-elem-water)', 'var(--classic-elem-fire)', 'var(--classic-elem-fire)', 'var(--classic-elem-fire)', 'var(--classic-elem-earth)', 'var(--classic-elem-earth)',
];

export const PLANET_SYMBOLS: Record<string, string> = {
  Sun: '日', Moon: '月', Mars: '火', Venus: '金', Jupiter: '木', Saturn: '土', Mercury: '水',
  NorthNode: '罗', 'North Node': '罗', Rahu: '罗',
  SouthNode: '计', 'South Node': '计', Ketu: '计',
  PurpleClouds: '炁', 'Purple Clouds': '炁', ZiQi: '炁',
  DarkMoon: '孛', 'Dark Moon': '孛', YueBei: '孛',
  Uranus: '天', Neptune: '海', Pluto: '冥',
  Asc: '升', MC: '顶',
};

export const PLANET_COLORS: Record<string, string> = {
  日: 'var(--classic-elem-fire)', 月: 'var(--classic-elem-water)', 火: 'var(--classic-elem-fire)',
  金: 'var(--classic-accent)', 木: 'var(--classic-elem-wood)', 土: 'var(--classic-elem-earth)', 水: 'var(--classic-elem-water)',
  罗: 'var(--classic-accent)', 计: 'var(--classic-text)', 炁: 'var(--classic-elem-wood)', 孛: 'var(--classic-elem-water)',
  天: 'var(--classic-elem-water)', 海: 'var(--classic-elem-water)', 冥: 'var(--classic-text)', 升: 'var(--classic-accent)', 顶: 'var(--classic-accent)',
};

export const CLASSIC_HOUSE_NAMES = ['命宫', '财帛', '兄弟', '田宅', '男女', '奴仆', '夫妻', '疾厄', '迁移', '官禄', '福德', '相貌'];

export const CLASSIC_BRANCH_LORDS: Record<string, string> = {
  子: '土星', 丑: '土星', 寅: '木星', 卯: '火星', 辰: '金星', 巳: '水星',
  午: '太阳', 未: '太阴', 申: '水星', 酉: '金星', 戌: '火星', 亥: '木星',
};

export type ClassicBoundary = { name: string; degree: number; index: number };
export type ClassicZiGodsData = Record<string, { taisui: string[]; all: string[] }>;

export interface ClassicMansionGeometry {
  name: string;
  color: string;
  points: string;
  textPos: { x: number; y: number };
  starAnchor: { x: number; y: number; dir: 'v' | 'h' };
}

export function splitDeg(deg: number): [number, number] {
  const minutes = Math.round(deg * 60);
  return [Math.floor(minutes / 60), minutes % 60];
}

export function normalizeDegree(value: unknown): number | null {
  const n = asFiniteNumber(value);
  if (n === null) return null;
  const remainder = n % 360;
  return remainder < 0 ? remainder + 360 : remainder;
}

export function formatClassicCoord(raw: unknown, pos: string, neg: string): string {
  if (raw === undefined || raw === null || raw === '') return '暂无数据';
  const n = Number(raw);
  if (Number.isFinite(n)) return `${Math.abs(n).toFixed(2)}°${n < 0 ? neg : pos}`;
  return String(raw);
}

/** 以服务返回的宫界作图。整宫数据可提供相同的十二星座分界；其他宫制不可替代。 */
export function classicSignBoundaries(
  chart: QizhengChartData | QizhengRecord | null | undefined,
  params: QizhengParams | QizhengRecord | null | undefined,
): ClassicBoundary[] {
  const c = asRecord(chart);
  const explicit = Array.isArray(c?.signsRA) ? c.signsRA : [];
  if (explicit.length === 12) {
    const signs = explicit.map((raw, index) => {
      const row = asRecord(raw);
      return { name: String(row?.id || row?.name || ''), degree: normalizeDegree(row?.ra), index };
    });
    if (signs.every((row): row is ClassicBoundary => row.degree !== null)) return signs;
  }
  const houses = Array.isArray(c?.houses) ? c.houses : [];
  if (houses.length !== 12 || !houses.every((raw) => {
    const house = asRecord(raw);
    const lon = normalizeDegree(house?.lon);
    return String(house?.hsys || '').toLowerCase() === 'whole sign'
      && lon !== null && Math.abs(Number(house?.lon) / 30 - Math.round(Number(house?.lon) / 30)) < 1e-7;
  })) return [];
  const ecliptic = moiraUsesEcliptic(chart, params);
  const boundaries = houses.map((raw) => {
    const house = asRecord(raw);
    return {
      name: String(house?.sign || ''),
      degree: normalizeDegree(ecliptic ? house?.lon : house?.ra),
      index: Math.round(Number(house?.lon) / 30) % 12,
    };
  });
  if (!boundaries.every((h): h is ClassicBoundary => h.degree !== null) || new Set(boundaries.map((h) => h.index)).size !== 12) return [];
  return boundaries.sort((a, b) => a.index - b.index);
}

export function classicMansionBoundaries(chart: QizhengChartData | QizhengRecord | null | undefined): ClassicBoundary[] {
  const c = asRecord(chart);
  const rows = Array.isArray(c?.fixedStarSu28) ? c.fixedStarSu28 : [];
  if (rows.length !== 28) return [];
  const boundaries = rows.map((raw, index) => {
    const row = asRecord(raw);
    return { name: String(row?.name || ''), degree: normalizeDegree(row?.ra), index };
  });
  if (
    !boundaries.every((row): row is ClassicBoundary => Boolean(row.name) && row.degree !== null)
    || new Set(boundaries.map((row) => row.name)).size !== 28
    || new Set(boundaries.map((row) => row.degree)).size !== 28
  ) return [];
  return boundaries.sort((a, b) => a.degree - b.degree);
}

export function circlePoint(radius: number, degree: number, origin: number): { x: number; y: number } {
  const angle = ((degree - origin) * Math.PI) / 180;
  return { x: 480 - radius * Math.sin(angle), y: 480 - radius * Math.cos(angle) };
}

export const angularDistance = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

export function classicCircleSectorPath(rIn: number, rOut: number, startDeg: number, spanDeg: number, origin: number): string {
  const endDeg = (startDeg + spanDeg) % 360;
  const oStart = circlePoint(rOut, startDeg, origin);
  const oEnd = circlePoint(rOut, endDeg, origin);
  const iEnd = circlePoint(rIn, endDeg, origin);
  const iStart = circlePoint(rIn, startDeg, origin);
  const large = spanDeg > 180 ? 1 : 0;
  return [
    `M ${oStart.x.toFixed(1)} ${oStart.y.toFixed(1)}`,
    `A ${rOut} ${rOut} 0 ${large} 0 ${oEnd.x.toFixed(1)} ${oEnd.y.toFixed(1)}`,
    `L ${iEnd.x.toFixed(1)} ${iEnd.y.toFixed(1)}`,
    `A ${rIn} ${rIn} 0 ${large} 1 ${iStart.x.toFixed(1)} ${iStart.y.toFixed(1)}`,
    'Z',
  ].join(' ');
}

export function buildClassicMansionGeometries(sx: number, sy: number, hw: number, hh: number): ClassicMansionGeometry[] {
  const mk = (
    idx: number,
    name: string,
    points: string,
    tx: number,
    ty: number,
    ax: number,
    ay: number,
    dir: 'v' | 'h',
  ): ClassicMansionGeometry => ({
    name,
    color: SU28_COLORS[idx],
    points,
    textPos: { x: tx, y: ty },
    starAnchor: { x: ax, y: ay, dir },
  });

  return [
    // Left side (0..6): 角 亢 氐 房 心 尾 箕
    mk(0, '角', `${sx},${sy} ${sx},${sy + hh / 2} ${sx + hw / 2},${sy + hh / 2}`, sx + 14, sy + 24, sx + 14, sy + 44, 'v'),
    mk(1, '亢', `${sx},${sy} ${sx},${sy + hh / 2} ${sx + hw},${sy + hh / 2} ${sx + hw / 2},${sy}`, sx + 34, sy + hh / 2 - 12, sx + 60, sy + 20, 'v'),
    mk(2, '氐', `${sx},${sy + hh} ${sx + hw},${sy + hh} ${sx + hw},${sy + hh + hh / 3} ${sx},${sy + hh + hh / 3}`, sx + 16, sy + hh + hh / 6, sx + 40, sy + hh + hh / 6, 'h'),
    mk(3, '房', `${sx},${sy + hh + hh / 3} ${sx + hw},${sy + hh + hh / 3} ${sx + hw},${sy + hh + 2 * hh / 3} ${sx},${sy + hh + 2 * hh / 3}`, sx + 16, sy + hh + hh / 2, sx + 40, sy + hh + hh / 2, 'h'),
    mk(4, '心', `${sx},${sy + hh + 2 * hh / 3} ${sx + hw},${sy + hh + 2 * hh / 3} ${sx + hw},${sy + 2 * hh} ${sx},${sy + 2 * hh}`, sx + 16, sy + hh + 5 * hh / 6, sx + 40, sy + hh + 5 * hh / 6, 'h'),
    mk(5, '尾', `${sx},${sy + 2 * hh} ${sx},${sy + 2 * hh + hh / 2} ${sx + hw / 2},${sy + 2 * hh + hh / 2} ${sx + hw},${sy + 2 * hh}`, sx + 24, sy + 2 * hh + 20, sx + 50, sy + 2 * hh + 20, 'v'),
    mk(6, '箕', `${sx},${sy + 2 * hh} ${sx},${sy + 2 * hh + hh / 2} ${sx + hw},${sy + 2 * hh}`, sx + 14, sy + 2 * hh + hh / 2 - 16, sx + 34, sy + 2 * hh + hh / 2 - 16, 'v'),
    // Bottom side (7..13): 斗 牛 女 虚 危 室 壁
    mk(7, '斗', `${sx},${sy + 3 * hh} ${sx + hw / 2},${sy + 3 * hh} ${sx + hw / 2},${sy + 2 * hh + hh / 2}`, sx + 16, sy + 3 * hh - 14, sx + 34, sy + 3 * hh - 14, 'h'),
    mk(8, '牛', `${sx + hw / 2},${sy + 2 * hh + hh / 2} ${sx + hw},${sy + 3 * hh} ${sx + hw},${sy + 2 * hh} ${sx + hw / 2},${sy + 2 * hh}`, sx + hw / 2 + 16, sy + 3 * hh - 24, sx + hw / 2 + 36, sy + 3 * hh - 24, 'v'),
    mk(9, '女', `${sx + hw},${sy + 2 * hh} ${sx + hw + hw / 3},${sy + 2 * hh} ${sx + hw + hw / 3},${sy + 3 * hh} ${sx + hw},${sy + 3 * hh}`, sx + hw + hw / 6, sy + 3 * hh - 18, sx + hw + hw / 6, sy + 2 * hh + 20, 'v'),
    mk(10, '虚', `${sx + hw + hw / 3},${sy + 2 * hh} ${sx + hw + 2 * hw / 3},${sy + 2 * hh} ${sx + hw + 2 * hw / 3},${sy + 3 * hh} ${sx + hw + hw / 3},${sy + 3 * hh}`, sx + hw + hw / 2, sy + 3 * hh - 18, sx + hw + hw / 2, sy + 2 * hh + 20, 'v'),
    mk(11, '危', `${sx + hw + 2 * hw / 3},${sy + 2 * hh} ${sx + 2 * hw},${sy + 2 * hh} ${sx + 2 * hw},${sy + 3 * hh} ${sx + hw + 2 * hw / 3},${sy + 3 * hh}`, sx + hw + 5 * hw / 6, sy + 3 * hh - 18, sx + hw + 5 * hw / 6, sy + 2 * hh + 20, 'v'),
    mk(12, '室', `${sx + 2 * hw},${sy + 2 * hh} ${sx + 2 * hw + hw / 2},${sy + 2 * hh + hh / 2} ${sx + 2 * hw},${sy + 3 * hh}`, sx + 2 * hw + 16, sy + 3 * hh - 24, sx + 2 * hw + 36, sy + 3 * hh - 24, 'v'),
    mk(13, '壁', `${sx + 2 * hw + hw / 2},${sy + 2 * hh + hh / 2} ${sx + 3 * hw},${sy + 3 * hh} ${sx + 2 * hw + hw / 2},${sy + 3 * hh}`, sx + 2 * hw + hw / 2 + 14, sy + 3 * hh - 16, sx + 2 * hw + hw / 2 + 34, sy + 3 * hh - 16, 'h'),
    // Right side (14..20): 奎 娄 胃 昴 毕 觜 参
    mk(14, '奎', `${sx + 3 * hw},${sy + 3 * hh} ${sx + 3 * hw},${sy + 2 * hh + hh / 2} ${sx + 2 * hw + hw / 2},${sy + 2 * hh + hh / 2}`, sx + 3 * hw - 24, sy + 3 * hh - 16, sx + 3 * hw - 44, sy + 3 * hh - 16, 'v'),
    mk(15, '娄', `${sx + 3 * hw},${sy + 2 * hh + hh / 2} ${sx + 3 * hw},${sy + 2 * hh} ${sx + 2 * hw},${sy + 2 * hh} ${sx + 2 * hw + hw / 2},${sy + 2 * hh + hh / 2}`, sx + 3 * hw - 24, sy + 2 * hh + 20, sx + 2 * hw + 20, sy + 2 * hh + 20, 'v'),
    mk(16, '胃', `${sx + 2 * hw},${sy + hh + 2 * hh / 3} ${sx + 3 * hw},${sy + hh + 2 * hh / 3} ${sx + 3 * hw},${sy + 2 * hh} ${sx + 2 * hw},${sy + 2 * hh}`, sx + 3 * hw - 24, sy + hh + 5 * hh / 6, sx + 2 * hw + 20, sy + hh + 5 * hh / 6, 'h'),
    mk(17, '昴', `${sx + 2 * hw},${sy + hh + hh / 3} ${sx + 3 * hw},${sy + hh + hh / 3} ${sx + 3 * hw},${sy + hh + 2 * hh / 3} ${sx + 2 * hw},${sy + hh + 2 * hh / 3}`, sx + 3 * hw - 24, sy + hh + hh / 2, sx + 2 * hw + 20, sy + hh + hh / 2, 'h'),
    mk(18, '毕', `${sx + 2 * hw},${sy + hh} ${sx + 3 * hw},${sy + hh} ${sx + 3 * hw},${sy + hh + hh / 3} ${sx + 2 * hw},${sy + hh + hh / 3}`, sx + 3 * hw - 24, sy + hh + hh / 6, sx + 2 * hw + 20, sy + hh + hh / 6, 'h'),
    mk(19, '觜', `${sx + 3 * hw},${sy + hh} ${sx + 3 * hw},${sy + hh / 2} ${sx + 2 * hw + hw / 2},${sy + hh / 2} ${sx + 2 * hw},${sy + hh}`, sx + 3 * hw - 24, sy + hh - 20, sx + 2 * hw + 20, sy + hh - 20, 'v'),
    mk(20, '参', `${sx + 3 * hw},${sy} ${sx + 3 * hw},${sy + hh / 2} ${sx + 2 * hw + hw / 2},${sy + hh / 2}`, sx + 3 * hw - 24, sy + 24, sx + 3 * hw - 44, sy + 44, 'v'),
    // Top side (21..27): 井 鬼 柳 星 张 翼 轸
    mk(21, '井', `${sx + 2 * hw + hw / 2},${sy} ${sx + 3 * hw},${sy} ${sx + 2 * hw + hw / 2},${sy + hh / 2}`, sx + 2 * hw + hw / 2 + 14, sy + 20, sx + 2 * hw + hw / 2 + 34, sy + 20, 'h'),
    mk(22, '鬼', `${sx + 2 * hw},${sy} ${sx + 2 * hw + hw / 2},${sy} ${sx + 2 * hw + hw / 2},${sy + hh / 2} ${sx + 2 * hw},${sy + hh}`, sx + 2 * hw + 16, sy + 24, sx + 2 * hw + 36, sy + 24, 'v'),
    mk(23, '柳', `${sx + hw + 2 * hw / 3},${sy} ${sx + 2 * hw},${sy} ${sx + 2 * hw},${sy + hh} ${sx + hw + 2 * hw / 3},${sy + hh}`, sx + hw + 5 * hw / 6, sy + 20, sx + hw + 5 * hw / 6, sy + 42, 'v'),
    mk(24, '星', `${sx + hw + hw / 3},${sy} ${sx + hw + 2 * hw / 3},${sy} ${sx + hw + 2 * hw / 3},${sy + hh} ${sx + hw + hw / 3},${sy + hh}`, sx + hw + hw / 2, sy + 20, sx + hw + hw / 2, sy + 42, 'v'),
    mk(25, '张', `${sx + hw},${sy} ${sx + hw + hw / 3},${sy} ${sx + hw + hw / 3},${sy + hh} ${sx + hw},${sy + hh}`, sx + hw + hw / 6, sy + 20, sx + hw + hw / 6, sy + 42, 'v'),
    mk(26, '翼', `${sx + hw / 2},${sy} ${sx + hw},${sy} ${sx + hw},${sy + hh} ${sx + hw / 2},${sy + hh / 2}`, sx + hw / 2 + 16, sy + 24, sx + hw / 2 + 36, sy + 24, 'v'),
    mk(27, '轸', `${sx},${sy} ${sx + hw / 2},${sy} ${sx + hw / 2},${sy + hh / 2}`, sx + 20, sy + 20, sx + 20, sy + 40, 'h'),
  ];
}

export function buildClassicSquareHousePolygons(su28X: number, su28Y: number, su28W: number, su28H: number, houseW: number, houseH: number) {
  const M = CLASSIC_MARGIN;
  const W = CLASSIC_W;
  const H = CLASSIC_H;
  return [
    { signIdx: 5, points: `${M},${M} ${su28X + houseW},${M} ${su28X + houseW},${su28Y} ${su28X},${su28Y}` },
    { signIdx: 4, points: `${su28X + houseW},${M} ${su28X + 2 * houseW},${M} ${su28X + 2 * houseW},${su28Y} ${su28X + houseW},${su28Y}` },
    { signIdx: 3, points: `${su28X + 2 * houseW},${M} ${W - M},${M} ${su28X + su28W},${su28Y} ${su28X + 2 * houseW},${su28Y}` },
    { signIdx: 2, points: `${W - M},${M} ${W - M},${su28Y + houseH} ${su28X + su28W},${su28Y + houseH} ${su28X + su28W},${su28Y}` },
    { signIdx: 1, points: `${W - M},${su28Y + houseH} ${W - M},${su28Y + 2 * houseH} ${su28X + su28W},${su28Y + 2 * houseH} ${su28X + su28W},${su28Y + houseH}` },
    { signIdx: 0, points: `${W - M},${su28Y + 2 * houseH} ${W - M},${H - M} ${su28X + su28W},${su28Y + su28H} ${su28X + su28W},${su28Y + 2 * houseH}` },
    { signIdx: 11, points: `${su28X + 2 * houseW},${su28Y + su28H} ${su28X + su28W},${su28Y + su28H} ${W - M},${H - M} ${su28X + 2 * houseW},${H - M}` },
    { signIdx: 10, points: `${su28X + houseW},${su28Y + su28H} ${su28X + 2 * houseW},${su28Y + su28H} ${su28X + 2 * houseW},${H - M} ${su28X + houseW},${H - M}` },
    { signIdx: 9, points: `${su28X},${su28Y + su28H} ${su28X + houseW},${su28Y + su28H} ${su28X + houseW},${H - M} ${M},${H - M}` },
    { signIdx: 8, points: `${M},${su28Y + 2 * houseH} ${su28X},${su28Y + 2 * houseH} ${su28X},${su28Y + su28H} ${M},${H - M}` },
    { signIdx: 7, points: `${M},${su28Y + houseH} ${su28X},${su28Y + houseH} ${su28X},${su28Y + 2 * houseH} ${M},${su28Y + 2 * houseH}` },
    { signIdx: 6, points: `${M},${M} ${su28X},${su28Y} ${su28X},${su28Y + houseH} ${M},${su28Y + houseH}` },
  ];
}
