import { annularSectorPath as sharedAnnularSectorPath, normDeg, polarPoint } from './qizhengWheelCaptions';
import type { QizhengBody } from './qizhengTypes';

export const VW_SIZE = 960;
export const VW_CX = VW_SIZE / 2;
export const VW_CY = VW_SIZE / 2;

export const VW_EARTHLY_BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
export const VW_SIGN_WESTERN_ABBR = ['Ari', 'Tau', 'Gem', 'Can', 'Leo', 'Vir', 'Lib', 'Sco', 'Sag', 'Cap', 'Aqu', 'Pis'];
export const VW_SIGN_SHORT = ['戌宫', '酉宫', '申宫', '未宫', '午宫', '巳宫', '辰宫', '卯宫', '寅宫', '丑宫', '子宫', '亥宫'];

export const VW_BRANCH_LORD: Record<number, string> = {
  0: '土星', 1: '土星', 2: '木星', 3: '木星', 4: '金星', 5: '水星',
  6: '太阳', 7: '太阴', 8: '水星', 9: '金星', 10: '火星', 11: '木星',
};

export const VW_FIVE_ELEMENTS: Record<string, string> = {
  太陽: '日', 太阳: '日', 日: '日', Sun: '日',
  太陰: '月', 太阴: '月', 月: '月', Moon: '月',
  水星: '水', 水: '水', Mercury: '水',
  金星: '金', 金: '金', Venus: '金',
  火星: '火', 火: '火', Mars: '火',
  木星: '木', 木: '木', Jupiter: '木',
  土星: '土', 土: '土', Saturn: '土',
  羅睺: '罗', 罗睺: '罗', 罗: '罗', Rahu: '罗', 'North Node': '罗',
  計都: '计', 计都: '计', 计: '计', Ketu: '计', 'South Node': '计',
  月孛: '孛', 孛: '孛', DarkMoon: '孛', 'Dark Moon': '孛',
  紫氣: '炁', 紫气: '炁', 炁: '炁', PurpleClouds: '炁', 'Purple Clouds': '炁',
};

export const VW_ELEMENT_COLORS: Record<string, string> = {
  木: 'var(--moira-green)',
  金: 'var(--moira-gold)',
  土: 'var(--moira-brown)',
  日: 'var(--moira-red)',
  月: 'var(--qizheng-text)',
  火: 'var(--moira-red)',
  水: 'var(--moira-blue)',
  罗: 'var(--moira-magenta)',
  计: 'var(--moira-brown)',
  孛: 'var(--moira-blue)',
  炁: 'var(--moira-magenta)',
};

export const VW_GROUP_COLORS: Record<string, string> = {
  东方青龙: 'var(--qizheng-group-dragon-bg)',
  北方玄武: 'var(--qizheng-group-turtle-bg)',
  西方白虎: 'var(--qizheng-group-tiger-bg)',
  南方朱雀: 'var(--qizheng-group-bird-bg)',
};

export const VW_MANSIONS = [
  { name: '角', element: '木', animal: '蛟', group: '东方青龙', start: 203.8375 },
  { name: '亢', element: '金', animal: '龙', group: '东方青龙', start: 214.4899 },
  { name: '氐', element: '土', animal: '貉', group: '东方青龙', start: 225.0216 },
  { name: '房', element: '日', animal: '兔', group: '东方青龙', start: 242.9360 },
  { name: '心', element: '月', animal: '狐', group: '东方青龙', start: 249.7584 },
  { name: '尾', element: '火', animal: '虎', group: '东方青龙', start: 256.1517 },
  { name: '箕', element: '水', animal: '豹', group: '东方青龙', start: 271.2576 },
  { name: '斗', element: '木', animal: '獬', group: '北方玄武', start: 280.1775 },
  { name: '牛', element: '金', animal: '牛', group: '北方玄武', start: 304.0435 },
  { name: '女', element: '土', animal: '蝠', group: '北方玄武', start: 311.7193 },
  { name: '虚', element: '日', animal: '鼠', group: '北方玄武', start: 323.3912 },
  { name: '危', element: '月', animal: '燕', group: '北方玄武', start: 333.3486 },
  { name: '室', element: '火', animal: '猪', group: '北方玄武', start: 353.4900 },
  { name: '壁', element: '水', animal: '貐', group: '北方玄武', start: 9.1522 },
  { name: '奎', element: '木', animal: '狼', group: '西方白虎', start: 22.3721 },
  { name: '娄', element: '金', animal: '狗', group: '西方白虎', start: 33.9661 },
  { name: '胃', element: '土', animal: '雉', group: '西方白虎', start: 46.9312 },
  { name: '昴', element: '日', animal: '鸡', group: '西方白虎', start: 59.4080 },
  { name: '毕', element: '月', animal: '乌', group: '西方白虎', start: 68.4612 },
  { name: '觜', element: '火', animal: '猴', group: '西方白虎', start: 83.7030 },
  { name: '参', element: '水', animal: '猿', group: '西方白虎', start: 84.6775 },
  { name: '井', element: '木', animal: '犴', group: '南方朱雀', start: 95.2980 },
  { name: '鬼', element: '金', animal: '羊', group: '南方朱雀', start: 125.7246 },
  { name: '柳', element: '土', animal: '獐', group: '南方朱雀', start: 130.3005 },
  { name: '星', element: '日', animal: '马', group: '南方朱雀', start: 147.2753 },
  { name: '张', element: '月', animal: '鹿', group: '南方朱雀', start: 155.6874 },
  { name: '翼', element: '火', animal: '蛇', group: '南方朱雀', start: 173.6856 },
  { name: '轸', element: '水', animal: '蚓', group: '南方朱雀', start: 190.7218 },
];

export const VW_R = {
  dashaOut: 468,
  dashaIn: 435,
  shenshaOut: 435,
  shenshaIn: 395,
  mansionOut: 395,
  mansionIn: 355,
  signOut: 355,
  signIn: 320,
  palaceOut: 320,
  palaceIn: 285,
  degreeOut: 285,
  degreeIn: 275,
  planet: 240,
  center: 130,
};

export interface VerticalWheelPlanet extends QizhengBody {
  name: string;
  longitude: number;
  signDegree: number;
}

export interface VerticalWheelHouse {
  branch?: number | string;
  branchName?: string;
  name?: string;
  index?: number;
  [key: string]: unknown;
}

export interface VerticalWheelPeriod {
  branch?: number | string;
  start_year?: number | string;
  startYear?: number | string;
  palace_name?: string;
  palaceName?: string;
  start_age?: number | string;
  end_age?: number | string;
  lord?: string;
  [key: string]: unknown;
}

export interface VerticalWheelAspectPair {
  a: VerticalWheelPlanet;
  b: VerticalWheelPlanet;
  color: string;
  opacity: number;
}

export function vwNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export const vwNorm = (deg: number): number => normDeg(vwNum(deg, 0));

export function eclToChart(deg: number): number {
  return vwNorm(45 - vwNum(deg, 0));
}

export const vwPolar = (radius: number, angleDeg: number) => polarPoint(radius, angleDeg, VW_CX, VW_CY);
export const vwAnnularSectorPath = (inner: number, outer: number, start: number, end: number) =>
  sharedAnnularSectorPath(inner, outer, start, end, VW_CX, VW_CY);

export function textRotation(angle: number): number {
  let rot = (angle + 90) % 360;
  if (rot > 90 && rot < 270) {
    rot = (rot + 180) % 360;
  }
  return rot;
}

export function mansionWidth(index: number): number {
  const start = VW_MANSIONS[index].start;
  const end = VW_MANSIONS[(index + 1) % VW_MANSIONS.length].start;
  return vwNorm(end - start);
}

export function mansionChartStart(index: number): number {
  return eclToChart(VW_MANSIONS[(index + 1) % VW_MANSIONS.length].start);
}

export function mansionIndexForLon(lon: number): number {
  const val = vwNorm(lon);
  for (let i = 0; i < VW_MANSIONS.length; i++) {
    const start = vwNorm(VW_MANSIONS[i].start);
    const end = vwNorm(VW_MANSIONS[(i + 1) % VW_MANSIONS.length].start);
    if (start < end) {
      if (val >= start && val < end) return i;
    } else if (val >= start || val < end) {
      return i;
    }
  }
  return 0;
}

export function planetColor(name: string): string {
  return VW_ELEMENT_COLORS[VW_FIVE_ELEMENTS[name]] || 'var(--qizheng-text)';
}

export function planetLabel(name: string): string {
  const elem = VW_FIVE_ELEMENTS[name];
  return elem ? `${elem}·${name}` : name;
}

export function groupByMansion(planets: VerticalWheelPlanet[]): Map<number, VerticalWheelPlanet[]> {
  const map = new Map<number, VerticalWheelPlanet[]>();
  planets.forEach((p) => {
    const lon = vwNum(p.longitude ?? p.lon ?? p.ra, NaN);
    if (!Number.isFinite(lon)) return;
    const idx = mansionIndexForLon(lon);
    if (!map.has(idx)) map.set(idx, []);
    map.get(idx)!.push(p);
  });
  return map;
}

export function aspectPairs(planets: VerticalWheelPlanet[]): VerticalWheelAspectPair[] {
  const aspects = [
    { name: '合', angle: 0, orb: 8, color: 'var(--qizheng-aspect-conjunction, var(--moira-gold))' },
    { name: '冲', angle: 180, orb: 8, color: 'var(--qizheng-aspect-opposition, var(--moira-red))' },
    { name: '刑', angle: 90, orb: 6, color: 'var(--qizheng-aspect-square, var(--moira-brown))' },
    { name: '三合', angle: 120, orb: 6, color: 'var(--qizheng-aspect-trine, var(--moira-green))' },
    { name: '六合', angle: 60, orb: 4, color: 'var(--qizheng-aspect-sextile, var(--moira-blue))' },
  ];
  const result: VerticalWheelAspectPair[] = [];
  for (let i = 0; i < planets.length; i++) {
    for (let j = i + 1; j < planets.length; j++) {
      const a = vwNorm(vwNum(planets[i].longitude ?? planets[i].lon ?? planets[i].ra));
      const b = vwNorm(vwNum(planets[j].longitude ?? planets[j].lon ?? planets[j].ra));
      const diff = Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
      const found = aspects.find((item) => Math.abs(diff - item.angle) <= item.orb);
      if (found) {
        result.push({
          a: planets[i],
          b: planets[j],
          color: found.color,
          opacity: Math.abs(diff - found.angle) > 4 ? 0.42 : 0.65,
        });
      }
    }
  }
  return result;
}
