import type { ZodiacSignId } from "../../components/shared/ZodiacIcon";
import { SOLAR_TERMS, type SolarTermDef } from "../../design/solarTerms";

export interface BranchPoint {
  branch: string;
  angleDeg: number;
  isCardinal: boolean;
  zodiacSign?: ZodiacSignId;
  cardinalTitle?: string;
  cardinalDetail?: string;
}

/**
 * 十二地支与二分二至坐标（12 点位为午/夏至/南，顺时针排布）：
 *   0° 午 · 巨蟹 夏至 (λ 90°)
 *  90° 酉 · 天秤 秋分 (λ 180°)
 * 180° 子 · 摩羯 冬至 (λ 270°)
 * 270° 卯 · 白羊 春分 (λ 0°)
 */
export const BRANCH_POINTS: readonly BranchPoint[] = [
  { branch: "午", angleDeg: 0, isCardinal: true, zodiacSign: "Cancer", cardinalTitle: "午位 · 夏至 · 巨蟹 90°", cardinalDetail: "日躔北陆 · 阳极生阴 · 南方火正" },
  { branch: "未", angleDeg: 30, isCardinal: false },
  { branch: "申", angleDeg: 60, isCardinal: false },
  { branch: "酉", angleDeg: 90, isCardinal: true, zodiacSign: "Libra", cardinalTitle: "酉位 · 秋分 · 天秤 180°", cardinalDetail: "昼夜均分 · 金气肃降 · 西方兑正" },
  { branch: "戌", angleDeg: 120, isCardinal: false },
  { branch: "亥", angleDeg: 150, isCardinal: false },
  { branch: "子", angleDeg: 180, isCardinal: true, zodiacSign: "Capricorn", cardinalTitle: "子位 · 冬至 · 摩羯 270°", cardinalDetail: "日躔南陆 · 一阳始复 · 北方水正" },
  { branch: "丑", angleDeg: 210, isCardinal: false },
  { branch: "寅", angleDeg: 240, isCardinal: false },
  { branch: "卯", angleDeg: 270, isCardinal: true, zodiacSign: "Aries", cardinalTitle: "卯位 · 春分 · 白羊 0°", cardinalDetail: "黄赤交点 · 万物条达 · 东方木正" },
  { branch: "辰", angleDeg: 300, isCardinal: false },
  { branch: "巳", angleDeg: 330, isCardinal: false },
];

export const DIAL_CX = 260;
export const DIAL_CY = 260;
const DEG2RAD = Math.PI / 180;
const PENTAD_ORDINAL_LABELS = ["初候", "二候", "三候"] as const;

export function polar(r: number, angleDeg: number): { x: number; y: number } {
  const rad = (angleDeg - 90) * DEG2RAD;
  return {
    x: DIAL_CX + r * Math.cos(rad),
    y: DIAL_CY + r * Math.sin(rad),
  };
}

export function fmt(n: number): string {
  return n.toFixed(2);
}

export function arcPath(r: number, startDeg: number, endDeg: number): string {
  const sweep = ((endDeg - startDeg) % 360 + 360) % 360;
  const large = sweep > 180 ? 1 : 0;
  const s = polar(r, startDeg);
  const e = polar(r, endDeg);
  return `M ${fmt(s.x)} ${fmt(s.y)} A ${fmt(r)} ${fmt(r)} 0 ${large} 1 ${fmt(e.x)} ${fmt(e.y)}`;
}

export function sectorPath(rInner: number, rOuter: number, startDeg: number, endDeg: number): string {
  const oStart = polar(rOuter, startDeg);
  const oEnd = polar(rOuter, endDeg);
  const iEnd = polar(rInner, endDeg);
  const iStart = polar(rInner, startDeg);
  return [
    `M ${fmt(oStart.x)} ${fmt(oStart.y)}`,
    `A ${fmt(rOuter)} ${fmt(rOuter)} 0 0 1 ${fmt(oEnd.x)} ${fmt(oEnd.y)}`,
    `L ${fmt(iEnd.x)} ${fmt(iEnd.y)}`,
    `A ${fmt(rInner)} ${fmt(rInner)} 0 0 0 ${fmt(iStart.x)} ${fmt(iStart.y)}`,
    "Z",
  ].join(" ");
}

export function termStartAngleDeg(index: number): number {
  return ((index - 9) * 15 + 360) % 360;
}

export function termEclipticDeg(index: number): number {
  return ((index - 3) * 15 + 360) % 360;
}

/** 将表盘内屏幕指针坐标换算为 12 点（夏至/午）起算的顺时针角度 [0, 360)。 */
export function dialAngleFromPoint(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRect, "left" | "top" | "width" | "height">,
): number {
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const deg = (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI + 90;
  return ((deg % 360) + 360) % 360;
}

/** 将表盘顺时针角度反解为对应节气、实时黄经与三候索引。 */
export function termFromDialAngle(angleDeg: number): {
  term: SolarTermDef;
  eclipticDeg: number;
  pentadIndex: 0 | 1 | 2;
  pentadLabel: string;
} {
  const norm = ((angleDeg % 360) + 360) % 360;
  const sectorIdx = Math.floor(norm / 15) % 24;
  const termIdx = (sectorIdx + 9) % 24;
  const withinTerm = (norm % 15) / 15;
  const pentadIndex = Math.min(2, Math.floor(withinTerm * 3)) as 0 | 1 | 2;
  return {
    term: SOLAR_TERMS[termIdx],
    eclipticDeg: (norm + 90) % 360,
    pentadIndex,
    pentadLabel: PENTAD_ORDINAL_LABELS[pentadIndex],
  };
}
