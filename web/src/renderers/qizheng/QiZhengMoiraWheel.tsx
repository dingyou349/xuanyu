import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { QiZhengTooltip } from './QiZhengTooltip';
import { computeMoiraAspectPairs, findMoiraObject, moiraDisplayCoordinate, moiraDisplayPosition, moiraObjectPool } from './qizhengAspects';
import { guolaoLifeCoordinates } from './qizhengFullChart';
import { guolaoYearBasis } from './guolaoYearBasis';
import { guolaoWesternCusps } from './qizhengWesternHouses';
import {
  TWELVE_SIGNS,
  RING1,
  HOUSE_BRANCH,
  SIGN_NAMES,
  HALF_STELLAR,
  FULL_STELLAR,
  MOIRA_PLANET_DEFS,
  MOIRA_BIRTH_GOD_ORDER,
  MOIRA_TRANSIT_GOD_ORDER,
  SU28_MODE_LABEL,
  dignityBadgeChar,
  starMotionState,
  starDignityStatuses,
} from './qizhengConstants';
import { computeRingPositions, ringCollapsed } from './qizhengWheelLayout';
import {
  guolaoShenShaTip,
  longLifeMapForYear,
  mansionStartLon,
  resolveBranchShensha,
  smallLimitBranch,
  flyLimitBranches,
  childLimitBranch,
  childAgeLimitYears,
  childYearsSpan,
  deriveGuolaoMasters,
  LIMIT_SEQ,
} from './qizhengMoiraTables';
import { resolveRingShifts, COMPASS_STELLAR } from './electionCore';
import {
  cornerTextBlock,
  apparentSolarText,
  lunarText,
  riseSetLines,
  su28ModeCaption,
  computationMethodCaption,
  geoCaption,
} from './qizhengWheelCaptions';

const R = 560;
const VIEW = 1180;

const RING_POS = [0.10, 0.22, 0.28, 0.34, 0.43, 0.45, 0.51, 0.53, 0.62, 0.77, 0.92, 0.95, 1.0];
const RING_DRAW_TYPE = [1, 0, 0, 0, 1, -10, -10, 1, 1, 0, 0, 1, -10];
// 相位（aspects）六圆规格：只画 0.51/0.62/0.69/0.76/0.92/0.95 六条圆。
const ASPECTS_CIRCLES = [2, 4, 5, 6, 7, 8];

const DEFAULT_SLOTS: Record<string, [number, number]> = {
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

const ASPECTS_SLOTS: Record<string, [number, number]> = {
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

const MOIRA_BG = 'var(--moira-bg)';
const BLACK = 'var(--moira-ink)';
const GREEN = 'var(--moira-green)';
const BLUE = 'var(--moira-blue)';
const RED = 'var(--moira-red)';
const MAGENTA = 'var(--moira-magenta)';
const NOW_MARK = 'var(--moira-now-mark)';
const PALE = 'var(--moira-pale, rgba(181, 216, 199, 0.25))';
const MUTED_PLANET = 'var(--moira-muted-planet)';
const DIGNITY_GOLD = 'var(--moira-dignity-strong)';
const DIGNITY_WEAK_COLOR = 'var(--moira-dignity-weak)';
const GOLD = 'var(--moira-gold)';
const VERMILION = 'var(--moira-vermillion)';
const MUTED_TEXT = 'var(--moira-muted-text, rgba(148, 163, 184, 0.72))';

// 星曜传统色（仅显示层着色，不改变任何数值）：日赤、月青、金白、木青、水黑(蓝)、火赤、土黄；
// 四余沿用原版观感（罗赤、计赤、炁紫、孛蓝）。顺逆留/庙旺仍按真实 speed/dignity 覆写。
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

// 契约宿界 position 文本（如「03寅木20'33」）里的地支→黄经基度。
// 七政镜像：戌=0、酉=30、申=60…（与后端 SIGN_IDX_TO_BRANCH 一致，不能用子=0 的普通地支表）。
const QIZHENG_BRANCH_BASE: Record<string, number> = {
  戌: 0, 酉: 30, 申: 60, 未: 90, 午: 120, 巳: 150,
  辰: 180, 卯: 210, 寅: 240, 丑: 270, 子: 300, 亥: 330,
};
const STELLAR_NAME_ALIAS: Record<string, string> = {
  虛: '虚', 婁: '娄', 畢: '毕', 張: '张', 軫: '轸',
};

const TWELVE_SIGNS_ALT = ['兑酉金', '坤申水', '坤未月', '离午日', '巽巳水', '巽辰金', '震卯火', '艮寅木', '艮丑土', '坎子土', '乾亥木', '乾戌火'];
const STEM_BRANCHES = [
  '甲子', '乙丑', '丙寅', '丁卯', '戊辰', '己巳', '庚午', '辛未', '壬申', '癸酉',
  '甲戌', '乙亥', '丙子', '丁丑', '戊寅', '己卯', '庚辰', '辛巳', '壬午', '癸未',
  '甲申', '乙酉', '丙戌', '丁亥', '戊子', '己丑', '庚寅', '辛卯', '壬辰', '癸巳',
  '甲午', '乙未', '丙申', '丁酉', '戊戌', '己亥', '庚子', '辛丑', '壬寅', '癸卯',
  '甲辰', '乙巳', '丙午', '丁未', '戊申', '己酉', '庚戌', '辛亥', '壬子', '癸丑',
  '甲寅', '乙卯', '丙辰', '丁巳', '戊午', '己未', '庚申', '辛酉', '壬戌', '癸亥'
];

function norm(deg: number): number {
  let val = Number(deg);
  if (!Number.isFinite(val)) return 0;
  val %= 360;
  if (val < 0) val += 360;
  return val;
}

function point(radius: number, thetaDeg: number): { x: number; y: number } {
  const rad = (thetaDeg * Math.PI) / 180;
  return {
    x: radius * Math.cos(rad),
    y: radius * Math.sin(rad),
  };
}

function moiraThetaFromDegree(degree: number): number {
  return 30 - Number(degree || 0);
}

function sectorTheta(index: number): number {
  return -15 - 30 * index;
}

function tangentRotate(theta: number): number {
  let rotate = theta + 90;
  if (rotate > 90 || rotate < -90) {
    rotate += 180;
  }
  return rotate;
}

function annularSectorPath(inner: number, outer: number, startTheta: number, endTheta: number): string {
  const startOuter = point(outer, startTheta);
  const endOuter = point(outer, endTheta);
  const endInner = point(inner, endTheta);
  const startInner = point(inner, startTheta);
  const span = Math.abs(endTheta - startTheta);
  const largeArc = span > 180 ? 1 : 0;
  const sweep = endTheta > startTheta ? 1 : 0;
  const innerSweep = sweep ? 0 : 1;
  return [
    `M ${startOuter.x.toFixed(1)} ${startOuter.y.toFixed(1)}`,
    `A ${outer} ${outer} 0 ${largeArc} ${sweep} ${endOuter.x.toFixed(1)} ${endOuter.y.toFixed(1)}`,
    `L ${endInner.x.toFixed(1)} ${endInner.y.toFixed(1)}`,
    `A ${inner} ${inner} 0 ${largeArc} ${innerSweep} ${startInner.x.toFixed(1)} ${startInner.y.toFixed(1)}`,
    'Z',
  ].join(' ');
}

function radialLine(theta: number, inner: number, outer: number, opt: { color?: string; width?: number; opacity?: number; dash?: string } = {}) {
  const a = point(inner, theta);
  const b = point(outer, theta);
  return (
    <line
      x1={a.x}
      y1={a.y}
      x2={b.x}
      y2={b.y}
      stroke={opt.color || BLACK}
      strokeWidth={opt.width || 1}
      opacity={opt.opacity === undefined ? 1 : opt.opacity}
      strokeDasharray={opt.dash || undefined}
    />
  );
}

function connectorLine(markTheta: number, labelTheta: number, inner: number, outer: number, dir: number, opt: { color?: string; width?: number; length?: number } = {}) {
  const band = Math.max(1, outer - inner);
  const length = Math.max(7, Math.min(14, opt.length || band * 0.22));
  const startRadius = dir >= 0 ? outer : inner;
  const endRadius = dir >= 0 ? outer - length : inner + length;
  const a = point(startRadius, markTheta);
  const b = point(endRadius, labelTheta);
  return (
    <line
      x1={a.x}
      y1={a.y}
      x2={b.x}
      y2={b.y}
      stroke={opt.color || BLACK}
      strokeWidth={opt.width || 1}
    />
  );
}

function cnDegree(n: number): string {
  const v = Math.max(0, Math.min(30, Math.floor(Number(n) || 0)));
  const d = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  if (v <= 10) return d[v];
  if (v < 20) return '十' + d[v - 10];
  if (v === 20) return '二十';
  if (v < 30) return '二十' + d[v - 20];
  return '三十';
}

function dmsText(value: number): string {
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

function cleanText(text: any): string {
  return `${text || ''}`.replace(/\s+/g, '');
}

function formatGodName(name: any): string {
  let val = cleanText(name);
  if (!val) return '';
  val = val.split(/[\/／]/)[0];
  const aliases: Record<string, string> = {
    天乙贵人: '天贵',
    玉堂贵人: '玉贵',
  };
  return aliases[val] || val;
}

function splitColumns(text: string, maxPerCol: number): string[] {
  const raw = cleanText(text);
  if (!raw) return [];
  if (raw.indexOf('|') >= 0) {
    return raw.split('|').filter(Boolean);
  }
  const cols: string[] = [];
  for (let i = 0; i < raw.length; i += maxPerCol) {
    cols.push(raw.slice(i, i + maxPerCol));
  }
  return cols;
}

function verticalText(text: string, x: number, y: number, opt: { size?: number; gap?: number; maxPerCol?: number; colGap?: number; color?: string; weight?: number | string; opacity?: number } = {}) {
  const size = opt.size || 22;
  const gap = opt.gap || size * 1.02;
  const maxPerCol = opt.maxPerCol || 5;
  const cols = splitColumns(text, maxPerCol);
  const colGap = opt.colGap || size * 0.92;
  const fill = opt.color || BLACK;
  const weight = opt.weight || 400;
  const opacity = opt.opacity === undefined ? 1 : opt.opacity;
  const nodes: React.ReactNode[] = [];
  cols.forEach((col, colIdx) => {
    const chars = Array.from(col);
    const startY = y - (chars.length - 1) * gap / 2;
    const colX = x + (cols.length - 1) * colGap / 2 - colIdx * colGap;
    chars.forEach((ch, i) => {
      nodes.push(
        <text
          key={`${text}-${colIdx}-${i}-${x}-${y}`}
          x={colX}
          y={startY + i * gap}
          fontSize={size}
          fontWeight={weight}
          textAnchor="middle"
          dominantBaseline="central"
          opacity={opacity}
          fill={fill}
          pointerEvents="none"
        >
          {ch}
        </text>
      );
    });
  });
  return nodes;
}

function horizontalRingText(text: string, radius: number, theta: number, opt: { color?: string; size?: number; weight?: number | string; upright?: boolean } = {}) {
  const p = point(radius, theta);
  const rotate = tangentRotate(theta);
  return (
    <text
      x={p.x}
      y={p.y}
      fill={opt.color || BLACK}
      fontSize={opt.size || 22}
      fontWeight={opt.weight || 400}
      textAnchor="middle"
      dominantBaseline="central"
      transform={opt.upright ? undefined : `rotate(${rotate} ${p.x} ${p.y})`}
      pointerEvents="none"
    >
      {text}
    </text>
  );
}

function pairedRadialText(text: string, theta: number, inner: number, outer: number, opt: { size?: number; primaryColor?: string; secondaryColor?: string; color?: string; weight?: number | string } = {}) {
  const chars = Array.from(cleanText(text));
  if (!chars.length) return null;
  const band = Math.max(1, outer - inner);
  const branch = chars.slice(1).join('');
  const items = [
    { key: 'outer', value: chars[0], radius: inner + band * 0.68 },
    { key: 'inner', value: branch || chars[1] || '', radius: inner + band * 0.34 },
  ].filter((item) => item.value);
  return (
    <g className="moira-paired-radial-text" pointerEvents="none">
      {items.map((item) => {
        const p = point(item.radius, theta);
        return (
          <text
            key={`${text}-${item.key}-${theta}`}
            x={p.x}
            y={p.y}
            fill={item.key === 'outer' ? (opt.primaryColor || opt.color || BLACK) : (opt.secondaryColor || opt.color || BLACK)}
            fontSize={opt.size || 22}
            fontWeight={opt.weight || 600}
            textAnchor="middle"
            dominantBaseline="central"
            pointerEvents="none"
          >
            {item.value}
          </text>
        );
      })}
    </g>
  );
}

function radialStackText(text: string, theta: number, inner: number, outer: number, opt: { size?: number; step?: number; color?: string; weight?: number | string; opacity?: number } = {}) {
  const chars = Array.from(cleanText(text));
  if (!chars.length) return [];
  const size = opt.size || 24;
  const step = opt.step || size * 1.04;
  const usableOuter = outer - size * 0.5;
  const usableInner = inner + size * 0.5;
  const stackHeight = (chars.length - 1) * step;
  const start = Math.min(usableOuter, (usableInner + usableOuter + stackHeight) / 2);
  const fill = opt.color || GREEN;
  const weight = opt.weight || 600;
  const opacity = opt.opacity === undefined ? 1 : opt.opacity;
  return chars.map((ch, idx) => {
    const p = point(start - idx * step, theta);
    return (
      <text
        key={`${text}-${theta}-${idx}`}
        x={p.x}
        y={p.y}
        fill={fill}
        fontSize={size}
        fontWeight={weight}
        textAnchor="middle"
        dominantBaseline="central"
        opacity={opacity}
        pointerEvents="none"
      >
        {ch}
      </text>
    );
  });
}

function godTextSize(count: number): number {
  if (count > 22) return 11;
  if (count > 18) return 13;
  if (count > 14) return 15;
  if (count > 10) return 17;
  if (count > 6) return 19;
  return 21;
}

function godColumnStep(count: number): { minStep: number; maxStep: number; arc: number } {
  if (count > 22) return { minStep: 0.9, maxStep: 1.25, arc: 27 };
  if (count > 18) return { minStep: 1.1, maxStep: 1.55, arc: 27 };
  if (count > 14) return { minStep: 1.35, maxStep: 1.9, arc: 27 };
  if (count > 10) return { minStep: 1.8, maxStep: 2.7, arc: 27 };
  return { minStep: 2.7, maxStep: 5.1, arc: 25 };
}

function godColor(name: string, categoryMap: Record<string, string>): string {
  const category = categoryMap[`${name ?? ''}`.trim()];
  return GOD_CATEGORY_COLORS[category] || MUTED_TEXT;
}

function planetDisplayColor(item: any): string {
  const base = PLANET_LABEL_COLORS[item?.label] || GREEN;
  const rawSpeed = item?.speed;
  if (rawSpeed !== null && rawSpeed !== undefined && Number.isFinite(Number(rawSpeed))) {
    const speed = Number(rawSpeed);
    if (speed < -0.000001) return RED;
    if (Math.abs(speed) < 0.002) return MAGENTA;
  } else if (item?.retrograde === true) {
    // 契约只给顺逆布尔时，逆行仍按原版红字显示；顺行回传统色。
    return RED;
  }
  const dignity = `${item?.dignity ?? ''}`.trim();
  if (dignity) {
    if (['庙', '旺', '入垣', '得地', '入庙', '升殿'].indexOf(dignity) >= 0) return DIGNITY_GOLD;
    if (['陷', '失', '落', '失垣', '落陷'].indexOf(dignity) >= 0) return DIGNITY_WEAK_COLOR;
  }
  return base;
}

function canonicalStellarName(raw: any): string {
  const first = `${raw ?? ''}`.trim().slice(0, 1);
  return STELLAR_NAME_ALIAS[first] || first;
}

/** 解析契约宿界 position（如「03寅木20'33」）为黄经度。 */
function parseMansionPosition(position: any): number | null {
  const text = `${position ?? ''}`;
  const match = /^(\d{1,2})([子丑寅卯辰巳午未申酉戌亥])[^\d]*?(\d{1,2})['′](\d{1,2})/.exec(text);
  if (!match) return null;
  const base = QIZHENG_BRANCH_BASE[match[2]];
  if (base === undefined) return null;
  return norm(base + Number(match[1]) + Number(match[3]) / 60 + Number(match[4]) / 3600);
}

/**
 * 契约 `qizheng.mansions` → 28 宿距星表。
 *
 * `systemLabel` 为 `undefined` 时（旧调用方未指定宿度制）沿用契约首/今制真值；
 * 显式传入 label（含 `null`）时**只**按该 label 精确匹配，缺该系统立即返回空数组，
 * 由调用方显示「宿度未取数」——绝不固定回退今制冒充其它宿度制。
 */
function buildContractStars(mansions: any, systemLabel?: string | null): any[] {
  const list = Array.isArray(mansions) ? mansions : [];
  const usable = (item: any) => item && Array.isArray(item.boundaries) && item.boundaries.length;
  const explicitSelection = systemLabel !== undefined;
  const system = explicitSelection
    ? list.find((item: any) => usable(item) && item.label === systemLabel)
    : (list.find((item: any) => usable(item) && item.label === '今制') || list.find(usable));
  if (!system) return [];
  const rows = system.boundaries.map((boundary: any) => {
    // 契约 qizheng_kin 用 `position`；qizheng/natal 的宿系统用 positionText/startLon，
    // 两者都是真实宿界字段，按优先级解析，均缺则丢弃该宿。
    let ra = parseMansionPosition(boundary?.position ?? boundary?.positionText);
    if (ra === null) {
      const startLon = Number(boundary?.startLon);
      if (Number.isFinite(startLon)) ra = norm(startLon);
    }
    if (ra === null) return null;
    const name = canonicalStellarName(boundary?.name);
    if (!name) return null;
    return {
      name,
      label: fullStellarByName(name),
      ra,
      lon: ra,
    };
  }).filter(Boolean) as any[];
  // stellarIndexForDegree 依赖按黄经升序；契约宿界表是「角→亢→…」固定序，必须重排。
  rows.sort((a, b) => a.ra - b.ra);
  return rows;
}

function fullStellarByName(name: string): string {
  const canonical = canonicalStellarName(name);
  const i = HALF_STELLAR.indexOf(canonical);
  return i >= 0 ? FULL_STELLAR[i] : (canonical || '');
}

function starHostByName(name: string): string {
  const full = fullStellarByName(name);
  return full.length > 1 ? full.slice(1) : '';
}

function buildFixedStars(
  chart: any,
  contractMansions?: any,
  strictContract = false,
  systemLabel?: string | null
) {
  const src = chart && chart.fixedStarSu28 && chart.fixedStarSu28.length ? chart.fixedStarSu28 : null;
  if (src) {
    return src.map((item: any, idx: number) => {
      const ra = Number(item.ra);
      const lonRaw = Number(item.lon);
      return {
        name: canonicalStellarName(item.name) || HALF_STELLAR[idx] || '',
        label: fullStellarByName(item.name) || FULL_STELLAR[idx] || HALF_STELLAR[idx] || '',
        ra,
        lon: Number.isFinite(lonRaw) ? lonRaw : ra,
      };
    }).filter((item: any) => Number.isFinite(item.ra));
  }
  const contractStars = buildContractStars(contractMansions, systemLabel);
  if (contractStars.length) return contractStars;
  // 契约盘缺 mansions（或所选宿度制无对应契约系统）：宁缺勿造，宿环留空并由 UI 显示未取数。
  if (strictContract) return [];
  return COMPASS_STELLAR.map(([name, ra], idx) => ({
    name,
    label: FULL_STELLAR[idx] || name,
    ra: Number(ra),
    lon: Number(ra),
  }));
}

function stellarIndexForDegree(stars: any[], degree: number): number {
  const value = norm(degree);
  let found = -1;
  for (let i = 0; i < stars.length; i++) {
    const start = norm(stars[i].ra);
    const end = norm(stars[(i + 1) % stars.length].ra);
    if (start <= end) {
      if (value >= start && value < end) {
        found = i;
        break;
      }
    } else if (value >= start || value < end) {
      found = i;
      break;
    }
  }
  return found;
}

function limitAnchor(life: number): number {
  return norm(Math.floor(norm(Number(life || 0)) / 30) * 30 + 30);
}

function limitSegments(life: number, childBase = 9): number[] {
  return [childYearsSpan(life, childBase)].concat(LIMIT_SEQ.slice(1));
}

function limitAgeOffset(life: number, age: number, birthFrac = 0, childBase = 9): number {
  const segments = limitSegments(life, childBase);
  let rest = Number(age || 1) - 1 - (Number(birthFrac) || 0);
  let offset = 0;
  for (let i = 0; i < segments.length; i++) {
    const span = Math.max(0.1, segments[i]);
    if (rest < span) {
      return offset + 30 * rest / span;
    }
    offset += 30;
    rest -= span;
  }
  return offset;
}

function limitDegreeForAge(life: number, age: number, birthFrac = 0, childBase = 9): number {
  return norm(limitAnchor(life) - limitAgeOffset(life, age, birthFrac, childBase));
}

function limitAgeAtOffset(life: number, offset: number, birthFrac = 0, childBase = 9): number {
  const segments = limitSegments(life, childBase);
  let rest = Math.max(0, Number(offset || 0));
  let years = 0;
  for (let i = 0; i < segments.length; i++) {
    const span = Math.max(0.1, segments[i]);
    if (rest <= 30) {
      years += (rest / 30) * span;
      break;
    }
    years += span;
    rest -= 30;
  }
  return 1 + years + (Number(birthFrac) || 0);
}

function limitOffsetFromLife(life: number, degree: number): number {
  return norm(limitAnchor(life) - Number(degree || 0));
}

function limitYearForDegree(birthYear: number, life: number, degree: number, birthFrac = 0, childBase = 9): number {
  return birthYear + Math.floor(limitAgeAtOffset(life, limitOffsetFromLife(life, degree), birthFrac, childBase) - 1);
}

// 盘面宫名沿用星阙原版短名（财帛/兄弟/田宅…；命宫保两字），完整名保留在提示中。
function shortPalaceName(name: any): string {
  const value = `${name ?? ''}`.trim();
  return value.length > 2 && value.endsWith('宫') ? value.slice(0, -1) : value;
}

function stemBranchForYear(year: number): string {
  const idx = ((Number(year) - 1984) % 60 + 60) % 60;
  return STEM_BRANCHES[idx] || '';
}

function birthYearFrom(root: any, chart: any, fields: any): number | null {
  const raw = (root && root.params && root.params.date) || (root && root.dateStr) || (fields && fields.date) || '';
  const match = `${raw}`.match(/-?\d{3,4}/);
  if (match) return parseInt(match[0], 10);
  const bazi = (root && root.nongli && root.nongli.bazi) || (chart && chart.nongli && chart.nongli.bazi);
  if (bazi && bazi.year && bazi.year.year) return Number(bazi.year.year);
  return null; // 缺真实生年：不折 2000，由 UI 显示未取数
}

// ---------------------------------------------------------------------------
// 契约大限环模型（只消费 qizheng.dasha.periods / qizheng.houses 的真值）
// ---------------------------------------------------------------------------
interface DashaCell {
  age: number;
  year: number | null;
  thetaStart: number;
  thetaEnd: number;
}

interface DashaPeriodRing {
  index: number;
  sector: number;
  startAge: number;
  endAge: number;
  years: number;
  startYear: number | null;
  endYear: number | null;
  palaceName: string;
  branchName: string;
  lord: string;
  cells: DashaCell[];
}

interface DashaRingModel {
  periods: DashaPeriodRing[];
  cells: DashaCell[];
  currentAge: number | null;
  currentIndex: number;
  currentCell: DashaCell | null;
  ageCells: number;
}

interface NormalizedDashaPeriod {
  period: any;
  order: number;
  palaceIndex: number;
  branchName: string;
  startAge: number;
  endAge: number;
  years: number;
  startYear: number | null;
  endYear: number | null;
}

function buildDashaRing(dasha: any, houses: any, birthYear: number | null): DashaRingModel | null {
  const rawPeriods = Array.isArray(dasha?.periods) ? dasha.periods : [];
  if (!rawPeriods.length) return null;

  const mappedPeriods: NormalizedDashaPeriod[] = rawPeriods.map((period: any, order: number): NormalizedDashaPeriod => {
    const palaceIndex = Number.isFinite(Number(period?.palace_index)) ? Number(period.palace_index) : order;
    const branchName = `${period?.branch_name ?? ''}`.trim();
    const startAge = Number(period?.start_age);
    const endAge = Number(period?.end_age);
    const yearsRaw = Number(period?.years);
    const years = Number.isFinite(yearsRaw) && yearsRaw > 0
      ? Math.round(yearsRaw)
      : (Number.isFinite(startAge) && Number.isFinite(endAge) ? Math.round(endAge - startAge + 1) : 0);
    return {
      period,
      order,
      palaceIndex,
      branchName,
      startAge,
      endAge,
      years,
      startYear: Number.isFinite(Number(period?.start_year)) ? Number(period.start_year) : null,
      endYear: Number.isFinite(Number(period?.end_year)) ? Number(period.end_year) : null,
    };
  });
  const normalized = mappedPeriods
    .filter((item) => item.years > 0 && Number.isFinite(item.startAge))
    .sort((a, b) => a.palaceIndex - b.palaceIndex || a.order - b.order);

  if (!normalized.length) return null;

  // 契约 start_age 首段为 0（出生当年），盘面岁数按虚岁 1 起；若后端给 1 起则原样使用。
  const ageBaseOffset = normalized[0].startAge === 0 ? 1 : 0;
  const houseMap: Record<string, string> = {};
  if (Array.isArray(houses)) {
    houses.forEach((house: any) => {
      const branch = `${house?.branchName ?? ''}`.trim();
      const name = shortPalaceName(house?.name);
      if (branch && name) houseMap[branch] = name;
    });
  }

  const periods: DashaPeriodRing[] = normalized.map((item, idx) => {
    const branchName = item.branchName;
    const sectorByBranch = TWELVE_SIGNS.indexOf(branchName);
    const sector = sectorByBranch >= 0 ? sectorByBranch : ((11 + idx) % 12);
    const cells: DashaCell[] = Array.from({ length: item.years }, (_, cellIdx) => {
      const fracStart = cellIdx / item.years;
      const fracEnd = (cellIdx + 1) / item.years;
      const age = item.startAge + cellIdx + ageBaseOffset;
      const year = item.startYear !== null
        ? item.startYear + cellIdx
        : (birthYear !== null ? birthYear + age - 1 : null);
      return {
        age,
        year,
        thetaStart: -30 * sector - 30 * fracStart,
        thetaEnd: -30 * sector - 30 * fracEnd,
      };
    });
    return {
      index: item.palaceIndex,
      sector,
      startAge: item.startAge,
      endAge: item.endAge,
      years: item.years,
      startYear: item.startYear,
      endYear: item.endYear,
      palaceName: houseMap[branchName] || shortPalaceName(item.period?.palace_name),
      branchName,
      lord: `${item.period?.lord ?? ''}`.trim(),
      cells,
    };
  });

  const cells = periods.flatMap((period) => period.cells);
  const currentIndexRaw = Number(dasha?.currentIndex);
  const currentIndex = Number.isFinite(currentIndexRaw) && currentIndexRaw >= 0
    ? Math.min(periods.length - 1, Math.round(currentIndexRaw))
    : -1;
  const currentAgeRaw = Number(dasha?.currentAge);
  const currentAge = Number.isFinite(currentAgeRaw) ? currentAgeRaw + ageBaseOffset : null;
  const currentCell = currentAge !== null ? (cells.find((cell) => cell.age === currentAge) || null) : null;

  return {
    periods,
    cells,
    currentAge,
    currentIndex,
    currentCell,
    ageCells: cells.length,
  };
}

export interface QiZhengMoiraWheelProps {
  rootValue?: any;
  chart?: any;
  params?: any;
  transitParams?: any;
  transitValue?: any;
  birthGods?: Record<string, string[]>;
  transitGods?: Record<string, string[]>;
  electionData?: any;
  /**
   * 宿度制对应契约系统 label：`'今制'` / `'古制'`；`null` 表示所选档位在
   * 契约 qizheng.mansions 中无对应系统（显式未取数）；`undefined` 为旧调用方
   * 未传（沿用契约今制/首套真值）。
   */
  mansionSystem?: string | null;
  display?: {
    dignity?: boolean;
    showAspects?: boolean;
    aspects?: string[];
    hiddenPlanets?: string[];
    hiddenGodsBirth?: string[];
    hiddenGodsTransit?: string[];
    ageRing?: boolean;
    limitChildBase?: number;
    [key: string]: any;
  };
  onAgeClick?: (year: number) => void;
  onPlanetClick?: (planet: any) => void;
}

export const QiZhengMoiraWheel: React.FC<QiZhengMoiraWheelProps> = ({
  rootValue,
  chart,
  params,
  transitParams,
  transitValue,
  birthGods,
  transitGods,
  electionData,
  mansionSystem,
  display = {},
  onAgeClick,
}) => {
  const rawChart = chart || rootValue?.chart || rootValue?.qizheng?.chart || {};
  const root = rootValue || {};

  // Tooltip Portal state
  const [hoverInfo, setHoverInfo] = useState<{
    x: number;
    y: number;
    text: string;
  } | null>(null);
  // 小屏（手机）逐岁数字按原版折叠策略抽稀；文字本身仍保持切向旋转/向心。
  const compactView=useMediaQuery(RESPONSIVE_QUERIES.qizhengDense,false,{widthFallback:true});

  const showTooltip = useCallback((text: string, e: React.MouseEvent) => {
    if (typeof window === 'undefined') return;
    const x = e.clientX, y = e.clientY;
    setHoverInfo({ x, y, text });
  }, []);

  const hideTooltip = useCallback(() => {
    setHoverInfo(null);
  }, []);

  const tooltipHandlers = useCallback(
    (text: string) => ({
      onMouseEnter: (e: React.MouseEvent) => showTooltip(text, e),
      onMouseMove: (e: React.MouseEvent) => showTooltip(text, e),
      onMouseLeave: hideTooltip,
    }),
    [showTooltip, hideTooltip]
  );

  // Dynamic Rings calculation matching PC
  const showAspectsMode = display.showAspects === true;
  const showBirthGods = display.birthGods !== false;
  const showTransitGods = display.transitRing !== false;
  const showAgeRing = display.ageRing !== false;
  const limitChildBase = Number(params?.limitChildBase ?? display.limitChildBase) === 10 ? 10 : 9;
  const limitYearBoundary = params?.limitYearBoundary || display.limitYearBoundary || 'gregorian';

  const moiraMode = showAspectsMode ? 'aspects' : (showTransitGods ? 'full' : 'half');
  const activeSlots = showAspectsMode ? ASPECTS_SLOTS : DEFAULT_SLOTS;
  const activeRingPos = useMemo(() => {
    return computeRingPositions({
      birthGods: showBirthGods,
      transitGods: showTransitGods,
      ageRing: showAgeRing,
    }, moiraMode);
  }, [showBirthGods, showTransitGods, showAgeRing, moiraMode]);

  const r = (idx: number) => (activeRingPos[idx] !== undefined ? activeRingPos[idx] : 1) * R;
  const rs = (name: string, side: number) => {
    const pair = activeSlots[name] || [0, 0];
    return r(pair[side]);
  };
  // 相位盘只有一条神煞带，铺在八卦支曜与大限岁数之间。
  const birthGodInner = showAspectsMode ? rs('godsInner', 0) + 14 : r(showTransitGods ? 9 : 8);
  const birthGodOuter = rs('godsOuter', 1) - (showAspectsMode ? 12 : 0);
  const westernCusps = useMemo(() => {
    if (showAspectsMode || display.westernHouseGrid === false) return null;
    return guolaoWesternCusps(electionData, String(params?.hsys || 'P'), rawChart, params);
  }, [showAspectsMode, display.westernHouseGrid, electionData, params?.hsys, rawChart, params]);

  // 契约全段（存在时优先；缺段一律留空，不补算）
  const contractQz = rootValue?.qizheng && typeof rootValue.qizheng === 'object' ? rootValue.qizheng : null;
  const contractHouseList = Array.isArray(contractQz?.houses) ? contractQz.houses : null;
  const isFullGuolao = rootValue?.guolaoSource === 'full-astrology';
  const birthBasis = useMemo(() => {
    if (Number(params?.ad) === -1 || String(params?.date || '').startsWith('-')) return null;
    return guolaoYearBasis(params || {}, rawChart, limitYearBoundary);
  }, [params?.ad, params?.date, params?.time, params?.zone, rawChart?.nongli, limitYearBoundary]);
  const transitBasis = useMemo(() => guolaoYearBasis({ ...transitParams, zone: transitParams?.zone ?? params?.zone }, {}, limitYearBoundary),
    [transitParams?.date, transitParams?.time, transitParams?.zone, params?.zone, limitYearBoundary]);

  // Fixed stars & life calculations（严禁造假：命度缺真值即 null，不折 36.5）
  // 宿环/命度按所选宿度制精确取 qizheng.mansions 的今制/古制；缺该系统则空表。
  const stars = useMemo(
    () => buildFixedStars(rawChart, contractQz?.mansions, !!contractQz, mansionSystem),
    [rawChart, contractQz, mansionSystem]
  );
  // 只有契约盘**显式带 mansions 段**时才按所选 label 严格判定缺失：
  // 旧 native/qizheng 视图可能没有 mansions，但 chart.mingDuMansion 仍是真实值，
  // 此时允许回退；契约段存在但缺所选系统（或无可用宿界）则必须显示未取数。
  const contractMansionKeyPresent = !!contractQz
    && Object.prototype.hasOwnProperty.call(contractQz, 'mansions');
  const contractMansionMissing = contractMansionKeyPresent && stars.length === 0;
  const lifeDegreeNum = useMemo(() => {
    if (rootValue?.guolaoSource === 'full-astrology') return guolaoLifeCoordinates(rawChart, params).display;
    const objs = rawChart.objects || rootValue?.chart?.objects || [];
    const obj = objs.find((o: any) => o.id === 'LifeMasterDeg74' || o.id === 'Asc' || o.label === '升' || o.name === '命度上升');
    const fromObj = obj ? Number(obj.lon ?? obj.ra ?? obj.longitude) : NaN;
    if (Number.isFinite(fromObj)) return norm(fromObj);
    // 契约为 果老命度（liming）；ascendant 是西占上升，仅在无 liming 时兜底。
    const direct = rawChart.liming ?? rawChart.ascendant ?? rawChart.ascendantDeg ?? rawChart.lifeLongitude ??
      rawChart.chart?.liming ?? rawChart.chart?.ascendant ?? rootValue?.liming ?? rootValue?.chart?.liming ??
      rootValue?.qizheng?.chart?.liming ?? rootValue?.chart?.ascendant ?? rootValue?.qizheng?.chart?.ascendant;
    if (direct !== undefined && direct !== null && Number.isFinite(Number(direct))) {
      return norm(Number(direct));
    }
    const mansion = rawChart.mingDuMansion ?? rootValue?.chart?.mingDuMansion;
    const deg = rawChart.mingDuDegree ?? rootValue?.chart?.mingDuDegree;
    if (mansion) {
      const start = mansionStartLon(mansion, stars.map((s: any) => [s.name, Number(s.ra)] as [string, number]));
      if (start !== null) {
        return norm(start + (deg !== undefined && Number.isFinite(Number(deg)) ? Number(deg) : 0));
      }
    }
    return null; // 缺真实命度：中心题注显示未取数，不画命度标线
  }, [rawChart, rootValue, stars, params]);
  const lifeTheta = lifeDegreeNum === null ? null : moiraThetaFromDegree(lifeDegreeNum);
  const lifeLongitude = isFullGuolao ? guolaoLifeCoordinates(rawChart, params).longitude : lifeDegreeNum;

  const lifeStarsIdx = lifeDegreeNum === null ? -1 : stellarIndexForDegree(stars, lifeDegreeNum);
  const lifeXiuName = lifeStarsIdx >= 0 ? stars[lifeStarsIdx].name : '';
  // 宿名以所选宿度制的真实宿界表反查为准；只有契约宿度制缺失时才回退后端
  // mingDuMansion，且该回退仅限旧盘（契约盘缺系统必须显示未取数，不能拿今制冒充）。
  const lifeXiuFull = contractMansionMissing
    ? ''
    : ((lifeXiuName ? fullStellarByName(lifeXiuName) : '')
      || rawChart.mingDuMansion || rootValue?.chart?.mingDuMansion || '');
  const lifeDegInto = lifeStarsIdx >= 0 && lifeDegreeNum !== null
    ? norm(lifeDegreeNum - norm(stars[lifeStarsIdx].ra))
    : (contractMansionMissing
      ? null
      : (rawChart.mingDuDegree !== undefined
        ? Number(rawChart.mingDuDegree)
        : (rootValue?.chart?.mingDuDegree !== undefined ? Number(rootValue.chart.mingDuDegree) : null)));
  const lifeDegStr = lifeDegInto === null || !Number.isFinite(Number(lifeDegInto)) ? '' : cnDegree(Number(lifeDegInto)) + '度';

  const birthYear = birthYearFrom(root, rawChart, params);
  const transitYear = (transitParams?.date ? birthYearFrom({ params: transitParams }, null, null) : birthYear) ?? new Date().getFullYear();

  // 分宫神煞真值（缺则神煞环不绘字，不输出固定清单）
  const birthBranchGods = useMemo(
    () => birthGods ?? resolveBranchShensha(rawChart?.shensha, rootValue?.shensha, rawChart?.qizheng?.shensha, contractQz?.shensha, rawChart?.nongli),
    [birthGods, rawChart, rootValue, contractQz]
  );
  const transitBranchGods = useMemo(() => {
    const raw = transitGods ?? resolveBranchShensha(
      transitValue?.shensha,
      transitValue?.chart?.shensha,
      // 原版流年神煞取自流年西方盘 nongli.bazi.guolaoGods.ziGods；
      // 契约 transit 为空时由本地同参流年盘补齐（真实历法数据，不是固定清单）。
      transitValue?.chart?.nongli,
      transitValue?.nongli,
      rootValue?.qizheng?.transitShensha,
      contractQz?.transit?.shensha,
    );
    const rank = new Map(MOIRA_TRANSIT_GOD_ORDER.map((name, idx) => [name, idx]));
    const ordered: Record<string, string[]> = {};
    Object.keys(raw).forEach((zi) => {
      ordered[zi] = raw[zi].slice().sort((a, b) => {
        const ra = rank.has(a) ? (rank.get(a) as number) : 999;
        const rb = rank.has(b) ? (rank.get(b) as number) : 999;
        return ra - rb || a.localeCompare(b, 'zh-Hans-CN');
      });
    });
    return ordered;
  }, [transitGods, transitValue, rootValue, contractQz]);

  // 神煞吉/凶/中着色：取契约 items 的 category（真实字段），缺省按中性色。
  const godCategoryMap = useMemo(() => {
    const map: Record<string, string> = {};
    const items = Array.isArray(contractQz?.shensha?.items) ? contractQz.shensha.items : [];
    items.forEach((item: any) => {
      const name = `${item?.name ?? ''}`.trim();
      const category = `${item?.category ?? ''}`.trim();
      if (name && category) map[name] = category;
    });
    return map;
  }, [contractQz]);

  // 十二宫名/序号：契约 houses 或 dasha.periods 的 branchName 为真值；缺契约才回退命度推宫。
  const contractHouseMap = useMemo(() => {
    const map: Record<string, { name: string; number: string }> = {};
    (contractHouseList || []).forEach((house: any, idx: number) => {
      const branch = `${house?.branchName ?? ''}`.trim();
      const name = shortPalaceName(house?.name);
      if (!branch || !name) return;
      const index = Number.isFinite(Number(house?.index)) ? Number(house.index) : idx;
      map[branch] = { name, number: `${index + 1}` };
    });
    const periods = Array.isArray(contractQz?.dasha?.periods) ? contractQz.dasha.periods : [];
    periods.forEach((period: any, idx: number) => {
      const branch = `${period?.branch_name ?? ''}`.trim();
      const name = `${period?.palace_name ?? ''}`.trim();
      if (!branch || !name || map[branch]) return;
      const index = Number.isFinite(Number(period?.palace_index)) ? Number(period.palace_index) : idx;
      map[branch] = { name, number: `${index + 1}` };
    });
    return map;
  }, [contractHouseList, contractQz]);

  // 坚七政使用契约大限，完整果老盘使用真实命度与出生时刻计算百六大限。
  const dashaRing = useMemo(
    () => isFullGuolao ? null : buildDashaRing(contractQz?.dasha, contractHouseList, birthYear),
    [contractQz, contractHouseList, birthYear, isFullGuolao]
  );
  const showGuolaoLimit = (!contractQz || isFullGuolao) && lifeDegreeNum !== null && (!isFullGuolao || birthBasis !== null);
  const limitBirthFrac = birthBasis?.frac ?? 0;
  const limitBirthYear = birthBasis?.year ?? birthYear;
  const limitCurrentAge = limitBirthYear === null ? null : (transitBasis?.year ?? transitYear) - limitBirthYear + 1;
  const currentDashaPeriod = useMemo(() => {
    if (!dashaRing) {
      if (!showGuolaoLimit || lifeDegreeNum === null || limitCurrentAge === null || limitCurrentAge < 1) return null;
      const offset = limitCurrentAge === 1 ? 0 : limitAgeOffset(lifeDegreeNum, limitCurrentAge, limitBirthFrac, limitChildBase);
      if (offset >= 360) return null;
      const index = Math.min(11, Math.floor(Math.max(0, offset) / 30));
      const spans = limitSegments(lifeDegreeNum, limitChildBase);
      const firstAge = 1 + limitBirthFrac + spans.slice(0, index).reduce((sum, years) => sum + years, 0);
      return { palaceName: HOUSE_BRANCH[index], startAge: Math.round(firstAge), endAge: Math.round(firstAge + spans[index]) - 1, lord: '' };
    }
    if (dashaRing.currentIndex >= 0) {
      return dashaRing.periods.find((period) => period.index === dashaRing.currentIndex)
        || dashaRing.periods[dashaRing.currentIndex]
        || null;
    }
    return dashaRing.currentCell
      ? dashaRing.periods.find((period) => period.cells.indexOf(dashaRing.currentCell as DashaCell) >= 0) || null
      : null;
  }, [dashaRing, showGuolaoLimit, lifeDegreeNum, limitCurrentAge, limitBirthFrac, limitChildBase]);

  // 命主/身主/度主：契约字段优先，缺则用原版真表按真实命宫/宿名派生。
  const lifeMasters = useMemo(() => {
    const baziYear = `${contractQz?.bazi?.year_pillar ?? ''}`.trim();
    const yearStem = baziYear ? baziYear.slice(0, 1) : (birthYear !== null ? STEM_BRANCHES[((birthYear - 1984) % 60 + 60) % 60]?.slice(0, 1) : '');
    const lifePalace = `${rawChart?.mingGongBranchName ?? ''}`.trim()
      || (contractHouseList?.[0]?.branchName ? `${contractHouseList[0].branchName}`.trim() : '');
    const bodyPalace = `${rawChart?.bodyGongBranchName ?? rawChart?.shenGongBranchName ?? ''}`.trim();
    const derived = deriveGuolaoMasters(
      lifePalace ? { zi: lifePalace } : null,
      bodyPalace ? { zi: bodyPalace } : null,
      lifeXiuName,
      yearStem,
    );
    return {
      lifeMaster: `${rawChart?.lifeMaster ?? contractQz?.chart?.lifeMaster ?? derived.lifeMaster ?? ''}`.trim(),
      bodyMaster: `${rawChart?.bodyMaster ?? contractQz?.chart?.bodyMaster ?? derived.bodyMaster ?? ''}`.trim(),
      degMaster: `${rawChart?.degMaster ?? contractQz?.chart?.degMaster ?? derived.degMaster ?? ''}`.trim(),
    };
  }, [rawChart, contractQz, birthYear, lifeXiuName, contractHouseList]);

  // Robust planet extraction across objects, planets, and qizheng.planets
  const extractBodies = useCallback((targetChart: any) => {
    const directObjs = targetChart?.objects || [];
    const planetsList = targetChart?.planets || targetChart?.qizheng?.planets || rootValue?.qizheng?.planets || [];
    return [...directObjs, ...planetsList];
  }, [rootValue]);

  // Planets data
  const birthPlanets = useMemo(() => {
    const pool = moiraObjectPool(rawChart, rootValue);
    const hidden = new Set(display.hiddenPlanets || []);
    const items = MOIRA_PLANET_DEFS.map((def, order) => {
      if (hidden.has(def.label)) return null;
      const found = findMoiraObject(pool, def);
      if (!found) return null;
      const position = moiraDisplayPosition(found, rawChart, params);
      if (!position) return null;
      const { degree, speed } = position;
      // 庙旺：契约模式只认契约字段；旧盘才用本仓庙旺真表按落宫派生。
      const rawLongitude = found?.lon ?? found?.longitude;
      const longitude = rawLongitude !== undefined && rawLongitude !== null && rawLongitude !== '' && Number.isFinite(Number(rawLongitude))
        ? norm(Number(rawLongitude)) : null;
      const zhi = longitude === null ? '' : (TWELVE_SIGNS[(Math.floor(longitude / 30) + 11) % 12] || '');
      const dignity = found?.dignity || (contractQz ? '' : (zhi ? starDignityStatuses(def.label, zhi)[0] : '')) || '';
      return {
        ...def,
        order,
        obj: found,
        degree,
        coordinate: moiraDisplayCoordinate(found, rawChart, params),
        speed,
        retrograde: found?.retrograde === true || `${found?.status ?? found?.motion ?? ''}`.includes('逆'),
        dignity,
      };
    }).filter(Boolean) as any[];

    const shifted = resolveRingShifts(items.map((it) => it.degree), 9.5);
    return items.map((it, idx) => ({
      ...it,
      labelDegree: shifted[idx],
    }));
  }, [rawChart, rootValue, display.hiddenPlanets, contractQz, params]);

  // 流年星曜只认真实流年盘；缺段不拿本命盘冒充流年（严禁造假）。
  const transitPlanets = useMemo(() => {
    const tChart = transitValue?.chart || null;
    const contractTransitPlanets = Array.isArray(contractQz?.transit?.planets) ? contractQz.transit.planets : null;
    const pool = tChart ? extractBodies(tChart) : (contractTransitPlanets || []);
    if (!pool.length) return [];
    const hidden = new Set(display.hiddenPlanets || []);
    const items = MOIRA_PLANET_DEFS.map((def, order) => {
      if (hidden.has(def.label)) return null;
      const found = findMoiraObject(pool, def);
      if (!found) return null;
      const position = moiraDisplayPosition(found, tChart || rawChart, params);
      if (!position) return null;
      const { degree, speed } = position;
      return {
        ...def,
        order,
        obj: found,
        degree,
        speed,
        coordinate: moiraDisplayCoordinate(found, tChart || rawChart, params),
        retrograde: found?.retrograde === true || `${found?.status ?? found?.motion ?? ''}`.includes('逆'),
      };
    }).filter(Boolean) as any[];

    const shifted = resolveRingShifts(items.map((it) => it.degree), 9.5);
    return items.map((it, idx) => ({
      ...it,
      labelDegree: shifted[idx],
    }));
  }, [transitValue, contractQz, extractBodies, display.hiddenPlanets, rawChart, params]);

  // Central geometric Aspect Web (3方4正与吉凶交角几何网络)
  const renderAspects = () => {
    if (!showAspectsMode) return null;
    if (display.aspects && !display.aspects.length) return null;

    const items = birthPlanets.map((it) => ({
      id: it.id,
      label: it.label,
      deg: it.degree,
    }));

    const R0 = rs('anchor', 0);
    const anchorR = (rs('anchor', 0) + rs('anchor', 1)) / 2;
    const dots: React.ReactNode[] = [];
    const lines: React.ReactNode[] = [];

    items.forEach((it) => {
      const p = point(anchorR, moiraThetaFromDegree(it.deg));
      dots.push(<circle key={`asp-dot-${it.id}`} cx={p.x} cy={p.y} r="4.6" fill={BLACK} />);
    });

    const pairs = computeMoiraAspectPairs(rawChart, rootValue, params, display);
    for (const pair of pairs) {
      const a = point(R0, moiraThetaFromDegree(pair.a.degree));
      const b = point(R0, moiraThetaFromDegree(pair.b.degree));
      lines.push(
        <line
          key={`asp-${pair.a.id}-${pair.b.id}`}
          x1={a.x}
          y1={a.y}
          x2={b.x}
          y2={b.y}
          stroke={pair.aspect.color}
          strokeWidth="1.25"
          strokeDasharray={pair.aspect.dash || undefined}
          opacity="0.85"
        />
      );
    }
    return (
      <g className="moira-aspect-layer">
        {lines}
        {dots}
      </g>
    );
  };

  // Degree mark ticks renderer
  const renderDegreeMarkBand = (inner: number, outer: number, keyPrefix: string, opt: { mutedMajor?: boolean; anchor?: 'inner' | 'outer' } = {}) => {
    const nodes: React.ReactNode[] = [];
    const delta = (outer - inner) / 3;
    for (let degree = 0; degree < 360; degree++) {
      const theta = moiraThetaFromDegree(degree);
      const major = degree % 30 === 0;
      const mid = degree % 5 === 0;
      const anchorInner = opt.anchor === 'inner';
      const start = anchorInner ? inner : (major ? inner : (mid ? inner + delta : inner + 2 * delta));
      const end = anchorInner ? (major ? outer : (mid ? inner + 2 * delta : inner + delta)) : outer;
      const color = opt.mutedMajor ? BLACK : (major ? RED : BLACK);
      nodes.push(
        <g key={`${keyPrefix}-${degree}`} data-qz-tick={major ? 'major' : mid ? 'mid' : 'minor'}>
          {radialLine(theta, start, end, {
            color,
            width: color === RED ? 1.4 : 1.35,
            opacity: 1,
          })}
        </g>
      );
    }
    return nodes;
  };

  // 大限年环：契约 dasha.periods 优先（逐岁分割 + 宫界年份 + 当前岁弧）；
  // 旧盘才用原版 LIMIT_SEQ 真表；两者皆缺时只留空带并显式「大限未取数」。
  const renderLimitRing = () => {
    if (!showAgeRing) return null;
    const inner = r(10);
    const outer = r(11);
    if (outer - inner < 2) return null;
    const band = outer - inner;
    const ageLineInner = inner + band * 0.4;
    const nodes: React.ReactNode[] = [];

    // 28 宿界红线（真实宿界表；缺表则无）
    stars.forEach((star: any, idx: number) => {
      const theta = moiraThetaFromDegree(star.ra);
      nodes.push(
        <g key={`limit-xiu-${idx}`}>
          {radialLine(theta, inner, outer, { color: RED, width: 1, opacity: 0.86 })}
        </g>
      );
    });

    if (dashaRing) {
      const ageLabelStep = compactView ? Math.max(1, Math.ceil(dashaRing.ageCells / 48)) : 1;
      dashaRing.periods.forEach((period) => {
        const periodTheta = -30 * period.sector;
        // 宫界分割线（12 大限宫界）
        nodes.push(
          <g key={`dasha-boundary-${period.index}`}>
            {radialLine(periodTheta, inner, outer, { color: BLACK, width: 1.7 })}
          </g>
        );

        period.cells.forEach((cell, cellIdx) => {
          if (cellIdx > 0) {
            nodes.push(
              <g key={`dasha-cell-line-${period.index}-${cell.age}`}>
                {radialLine(cell.thetaStart, ageLineInner, outer, {
                  color: BLACK,
                  width: cell.age % 10 === 0 ? 1.7 : 1.05,
                  opacity: 0.92,
                })}
              </g>
            );
          }
          if (ageLabelStep > 1 && cell.age % ageLabelStep !== 0 && cell.age !== dashaRing.currentAge) return;
          const midTheta = (cell.thetaStart + cell.thetaEnd) / 2;
          const arcLen = Math.abs((cell.thetaEnd - cell.thetaStart) * Math.PI / 180) * (outer - 6.5);
          if (arcLen < 5.2) return;
          const p = point(outer - 6.5, midTheta);
          const size = Math.max(7, Math.min(14, arcLen * 0.72));
          const tipLines = [
            `${cell.age} 岁${cell.year !== null ? ` · ${cell.year} 年 ${stemBranchForYear(cell.year)}` : ' · 年份未取数'}`,
            `${period.palaceName || '大限'} · ${period.startAge + (dashaRing.periods[0].startAge === 0 ? 1 : 0)}–${period.endAge + (dashaRing.periods[0].startAge === 0 ? 1 : 0)} 岁`,
            period.lord ? `限主：${period.lord}` : '',
            period.branchName ? `宫支：${period.branchName}` : '',
          ].filter(Boolean);
          nodes.push(
            <g
              key={`dasha-age-${period.index}-${cell.age}`}
              {...tooltipHandlers(tipLines.join('\n'))}
              onClick={() => cell.year !== null && onAgeClick && onAgeClick(cell.year)}
              style={{ cursor: cell.year !== null && onAgeClick ? 'pointer' : 'default' }}
            >
              <circle className="moira-hover-zone" cx={p.x} cy={p.y} r={Math.max(3.4, arcLen / 2)} />
              <text
                className={dashaRing.currentAge === cell.age ? 'moira-current-age-label' : undefined}
                x={p.x}
                y={p.y}
                fill={dashaRing.currentAge === cell.age ? BLUE : GREEN}
                fontSize={size}
                fontWeight={dashaRing.currentAge === cell.age ? 700 : 600}
                textAnchor="middle"
                dominantBaseline="central"
                transform={`rotate(${midTheta + 90} ${p.x} ${p.y})`}
                pointerEvents="none"
              >
                {cell.age}
              </text>
            </g>
          );
        });

        if (period.startYear !== null) {
          const pYear = point(outer + 16, periodTheta);
          const active = dashaRing.currentIndex === period.index;
          nodes.push(
            <g
              key={`dasha-year-${period.index}`}
              {...tooltipHandlers(
                `宫界年份：${period.startYear} 年\n${period.palaceName || '大限'} · ${period.startAge}–${period.endAge} 岁${period.lord ? ` · 限主 ${period.lord}` : ''}`
              )}
            >
              <text
                x={pYear.x}
                y={pYear.y}
                fill={active ? GOLD : BLACK}
                fontSize="20"
                fontWeight={active ? 700 : 500}
                textAnchor="middle"
                dominantBaseline="central"
                transform={`rotate(${periodTheta + 90} ${pYear.x} ${pYear.y})`}
                pointerEvents="none"
              >
                {period.startYear}
              </text>
            </g>
          );
        }
      });

      // 当前岁：岁数带内缘蓝色薄弧（真实 currentAge）
      const cur = dashaRing.currentCell;
      if (cur && !showAspectsMode) {
        nodes.push(
          <g
            key="dasha-current-age"
            {...tooltipHandlers(
              `流年 ${cur.age} 岁${cur.year !== null ? ` · ${cur.year} 年 ${stemBranchForYear(cur.year)}` : ''}`
            )}
          >
            <circle
              className="moira-hover-zone"
              cx={point((inner + outer) / 2, (cur.thetaStart + cur.thetaEnd) / 2).x}
              cy={point((inner + outer) / 2, (cur.thetaStart + cur.thetaEnd) / 2).y}
              r={12}
            />
            <path
              className="moira-current-age-arc"
              d={annularSectorPath(inner + 1, inner + 3, cur.thetaStart, cur.thetaEnd)}
              fill={BLUE}
              stroke="none"
            />
          </g>
        );
      }
    } else if (showGuolaoLimit && lifeDegreeNum !== null) {
      // 果老百六大限以真实命度、出生时刻及所选年界逐宫推算。
      if (limitBirthYear !== null) {
        for (let sign = 0; sign < 12; sign++) {
          const degree = sign * 30;
          const offset = limitOffsetFromLife(lifeDegreeNum, degree);
          if (offset > 357) continue;
          const year = limitYearForDegree(limitBirthYear, lifeDegreeNum, degree, limitBirthFrac, limitChildBase);
          const theta = moiraThetaFromDegree(degree);
          const pYear = point(outer + 16, theta);
          nodes.push(
            <g key={`legacy-year-${sign}`} {...tooltipHandlers(`宫界年份：${year} 岁次入宫`)}>
              <text
                x={pYear.x}
                y={pYear.y}
                fill={BLACK}
                fontSize="20"
                fontWeight={500}
                textAnchor="middle"
                dominantBaseline="central"
                transform={`rotate(${theta + 90} ${pYear.x} ${pYear.y})`}
                pointerEvents="none"
              >
                {year}
              </text>
            </g>
          );
        }
      }
      for (let age = 1; age <= 130; age++) {
        const startOff = age === 1 ? 0 : limitAgeOffset(lifeDegreeNum, age, limitBirthFrac, limitChildBase);
        if (startOff >= 359.9) break;
        const theta = moiraThetaFromDegree(norm(limitAnchor(lifeDegreeNum) - startOff));
        nodes.push(
          <g key={`legacy-age-line-${age}`}>
            {radialLine(theta, age === 1 ? inner : ageLineInner, outer, {
              color: BLACK,
              width: age % 10 === 0 || age === 1 ? 1.7 : 1.1,
              opacity: 0.92,
            })}
          </g>
        );
      }
      if (limitCurrentAge !== null) {
        const curAge = limitCurrentAge;
        if (curAge >= 1 && curAge <= 130 && !showAspectsMode) {
          const startDeg = curAge === 1
            ? limitAnchor(lifeDegreeNum)
            : limitDegreeForAge(lifeDegreeNum, curAge, limitBirthFrac, limitChildBase);
          const endDeg = limitDegreeForAge(lifeDegreeNum, curAge + 1, limitBirthFrac, limitChildBase);
          const thStart = moiraThetaFromDegree(startDeg);
          const thEndRaw = moiraThetaFromDegree(endDeg);
          const thEnd = thStart + ((((thEndRaw - thStart) % 360) + 540) % 360 - 180);
          nodes.push(
            <g key="legacy-current-age" {...tooltipHandlers(`流年 ${curAge} 岁`)}>
              <path
                className="moira-current-age-arc"
                d={annularSectorPath(inner + 1, inner + 3, thStart, thEnd)}
                fill={BLUE}
                stroke="none"
              />
            </g>
          );
        }
      }
    } else {
      const p = point((inner + outer) / 2, 90);
      nodes.push(
        <text
          key="limit-missing"
          x={p.x}
          y={p.y}
          fill={MUTED_TEXT}
          fontSize="15"
          fontWeight="500"
          textAnchor="middle"
          dominantBaseline="central"
          transform={`rotate(180 ${p.x} ${p.y})`}
          pointerEvents="none"
        >
          大限未取数
        </text>
      );
    }

    return <g className="moira-limit-layer">{nodes}</g>;
  };

  return (
    <div className="horosa-guolao-moira-wheel">
      <svg
        viewBox={`${-VIEW / 2} ${-VIEW / 2} ${VIEW} ${VIEW}`}
        role="img"
        aria-label="Moira风格七政星盘"
        style={{
          height: '100%',
          maxHeight: '100%',
          width: 'auto',
          maxWidth: '100%',
          aspectRatio: '1 / 1',
          display: 'block',
          boxSizing: 'border-box',
        }}
      >
        <rect x={-VIEW / 2} y={-VIEW / 2} width={VIEW} height={VIEW} fill={MOIRA_BG} />

        <g fill="none" pointerEvents="none" aria-hidden="true">
          <circle r={(rs('stellarNames', 0) + rs('stellarNames', 1)) / 2}
            strokeWidth={rs('stellarNames', 1) - rs('stellarNames', 0)} stroke="var(--qz-chart-scale, none)" />
          <circle r={(rs('birthPlanets', 0) + rs('birthPlanets', 1)) / 2}
            strokeWidth={rs('birthPlanets', 1) - rs('birthPlanets', 0)} stroke="var(--qz-chart-natal, none)" />
          {showTransitGods && !showAspectsMode && transitPlanets.length > 0 && <circle r={(rs('nowPlanets', 0) + rs('nowPlanets', 1)) / 2}
            strokeWidth={rs('nowPlanets', 1) - rs('nowPlanets', 0)} stroke="var(--qz-chart-transit, none)" />}
          {showAgeRing && !showAspectsMode && <circle r={(r(10) + r(11)) / 2}
            strokeWidth={r(11) - r(10)} stroke="var(--qz-chart-transit, none)" />}
        </g>

        {/* 1. 24 射线导引虚线 */}
        <g className="moira-pale-guides" pointerEvents="none">
          {Array.from({ length: 24 }).map((_, idx) => (
            <g key={`guide-${idx}`}>
              {radialLine(-15 * idx, r(8), r(10), { color: PALE, width: 0.55, opacity: 0.18 })}
            </g>
          ))}
        </g>

        {/* 2. 同心圆环 (13 层边界) */}
        <g className="moira-rings" pointerEvents="none">
          {activeRingPos.map((pos, idx) => {
            if (showAspectsMode) {
              if (ASPECTS_CIRCLES.indexOf(idx) < 0) return null;
            } else if (RING_DRAW_TYPE[idx] <= -10 || ringCollapsed(activeRingPos, idx)) {
              return null;
            }
            const major = RING_DRAW_TYPE[idx] === 1 || idx === 0 || idx === 11 || (idx === 12 && pos >= 0.999);
            return (
              <circle
                key={`ring-${idx}`}
                cx={0}
                cy={0}
                r={pos * R}
                className={major ? 'moira-ring-major' : 'moira-ring-minor'}
                fill="none"
                stroke="var(--moira-line)"
                strokeWidth={major ? 1.35 : 1.15}
              />
            );
          })}
        </g>

        {/* 3. 十二宫辐射分割线 */}
        <g className="moira-sector-lines" pointerEvents="none">
          {showAspectsMode
            ? [5, 6, 7].map((ringIdx) => (
                <g key={`aspects-sector-${ringIdx}`}>
                  {Array.from({ length: 12 }).map((__, i) => (
                    <g key={`sector-${ringIdx}-${i}`}>
                      {radialLine(-30 * i, r(ringIdx - 1), r(ringIdx), { color: BLACK, width: 1.35 })}
                    </g>
                  ))}
                </g>
              ))
            : activeRingPos.map((_, ringIdx) => {
                if (ringIdx === 0 || ringCollapsed(activeRingPos, ringIdx)) return null;
                const drawType = RING_DRAW_TYPE[ringIdx];
                if (drawType <= 0 && drawType > -10 && !(westernCusps && ringIdx === activeSlots.numbers[1])) {
                  return Array.from({ length: 12 }).map((__, i) => (
                    <g key={`sector-${ringIdx}-${i}`}>
                      {radialLine(-30 * i, r(ringIdx - 1), r(ringIdx), { color: BLACK, width: 1.35 })}
                    </g>
                  ));
                }
                return null;
              })}
        </g>

        {/* 4. 刻度带与限度带 */}
        <g className="moira-degree-ticks">
          {showAspectsMode
            ? renderDegreeMarkBand(rs('stellarTickUp', 0), rs('stellarTickUp', 1), 'aspects-stellar-up', { mutedMajor: true, anchor: 'inner' })
            : [
                ...renderDegreeMarkBand(r(4), r(5), 'full-stellar-up', { mutedMajor: true, anchor: 'inner' }),
                ...renderDegreeMarkBand(r(6), r(7), 'full-stellar-down', { mutedMajor: true }),
              ]}

          {/* 旧盘岁数刻度环 (1..120岁)：契约大限存在时由 moira-limit-layer 统一绘制 */}
          {showGuolaoLimit &&
            !dashaRing &&
            showAgeRing &&
            lifeDegreeNum !== null &&
            Array.from({ length: 120 }).map((_, aIdx) => {
              const age = aIdx + 1;
              if (compactView && age !== 1 && age % 5 !== 0) return null;
              const startOff = age === 1 ? 0 : limitAgeOffset(lifeDegreeNum, age, limitBirthFrac, limitChildBase);
              const endOff = limitAgeOffset(lifeDegreeNum, age + 1, limitBirthFrac, limitChildBase);
              if (endOff >= 359.9) return null;
              const degree = norm(limitAnchor(lifeDegreeNum) - (startOff + endOff) / 2);
              const theta = moiraThetaFromDegree(degree);
              const p = point(r(11) - 6.5, theta);
              const currentYear = birthYear === null ? null : birthYear + age - 1;
              const limitDegree = limitDegreeForAge(lifeDegreeNum, age, limitBirthFrac, limitChildBase);
              const starIndex = stellarIndexForDegree(stars, limitDegree);
              const star = starIndex >= 0 ? stars[starIndex] : null;
              const limitText = star
                ? `${fullStellarByName(star.name)} ${cnDegree(norm(limitDegree - star.ra))}度`
                : `${limitDegree.toFixed(2)}°`;
              const ageTip = [
                currentYear === null ? `${age} 岁（年份未取数：缺真实生年）` : `${age} 岁 · ${currentYear}年 ${stemBranchForYear(currentYear)}`,
                `限度 ${limitText}`,
              ];
              if (lifeLongitude !== null) {
                const lifeSign = Math.floor(norm(lifeLongitude) / 30) * 30;
                const childLimit = childAgeLimitYears(lifeLongitude, limitChildBase);
                const fly = flyLimitBranches(lifeSign, age - 1, childLimit);
                const flyText = fly.halfYear ? `${fly.branches.join('')}各半年` : fly.branches[0];
                ageTip.push([
                  `小限 ${smallLimitBranch(lifeSign, age)}`,
                  flyText ? `飞限 ${flyText}` : '',
                  age <= childLimit ? `童限 ${childLimitBranch(lifeSign, age)}` : '',
                ].filter(Boolean).join(' · '));
              }
              return (
                <g
                  key={`limit-age-${age}`}
                  {...tooltipHandlers(ageTip.join('\n'))}
                  onClick={() => currentYear !== null && onAgeClick && onAgeClick(currentYear)}
                  style={{ cursor: currentYear !== null && onAgeClick ? 'pointer' : 'default' }}
                >
                  <circle className="moira-hover-zone" cx={p.x} cy={p.y} r={9} />
                  <text
                    className={age === limitCurrentAge ? 'moira-current-age-label' : undefined}
                    x={p.x}
                    y={p.y}
                    fill={GREEN}
                    fontSize="14"
                    fontWeight="600"
                    textAnchor="middle"
                    dominantBaseline="central"
                    transform={`rotate(${theta + 90} ${p.x} ${p.y})`}
                    pointerEvents="none"
                  >
                    {age}
                  </text>
                </g>
              );
            })}

          {/* 命度粗红线标记（命度未取数时不绘制） */}
          {lifeTheta !== null && (
            <g className="moira-life-degree-marker" pointerEvents="none">
              {rs('stellarTickUp', 1) - rs('stellarTickUp', 0) > 0.5 &&
                radialLine(lifeTheta, rs('stellarTickUp', 0), rs('stellarTickUp', 1), { color: RED, width: 4.5 })}
              {!showAspectsMode && rs('stellarTickDown', 1) - rs('stellarTickDown', 0) > 0.5 &&
                radialLine(lifeTheta, rs('stellarTickDown', 0), rs('stellarTickDown', 1), { color: RED, width: 4.5 })}
              {radialLine(lifeTheta, r(10), r(11), { color: RED, width: 4.5 })}
            </g>
          )}
        </g>

        {/* 5. 静态十二宫与地支主星带 */}
        <g className="moira-static-twelve">
          {Array.from({ length: 12 }).map((_, i) => {
            const theta = sectorTheta(i);
            const pNumber = point((rs('numbers', 0) + rs('numbers', 1)) / 2, theta);
            const houseNameRadius = (rs('houseNames', 0) + rs('houseNames', 1)) / 2;
            // 契约 houses / dasha.periods 直接给出「支→宫名/序号」；缺契约才按命度推宫。
            const contractHouse = contractHouseMap[TWELVE_SIGNS[i]];
            const signIndex = lifeDegreeNum === null ? null : Math.floor(norm(lifeDegreeNum) / 30);
            const lifeSector = signIndex === null ? null : ((signIndex - 1) % 12 + 12) % 12;
            const houseIndex = lifeSector === null ? null : (i - lifeSector + 12) % 12;
            const houseName = contractHouse
              ? contractHouse.name
              : (houseIndex === null ? '' : HOUSE_BRANCH[houseIndex] || '');
            const houseNumber = contractHouse
              ? contractHouse.number
              : (houseIndex === null ? '' : `${houseIndex + 1}`);
            const tip = `${TWELVE_SIGNS[i]}宫 · ${houseName || '宫名未取数'}\n地支主曜：${RING1[i]}`;

            return (
              <g key={`static-${i}`}>
                {/^命[宫宮]$/.test(houseName) && <path className="qz-life-sector"
                  d={annularSectorPath(rs('houseNames', 0), rs('houseNames', 1), -30 * (i + 1), -30 * i)}
                  fill="none" pointerEvents="none" aria-hidden="true" />}
                <path
                  className="moira-hover-zone"
                  d={annularSectorPath(
                    Math.min(rs('branchStars', 0), rs('houseNames', 0)),
                    Math.max(rs('branchStars', 1), rs('houseNames', 1)),
                    -30 * (i + 1),
                    -30 * i
                  )}
                  {...tooltipHandlers(tip)}
                />
                {showAspectsMode
                  ? horizontalRingText(TWELVE_SIGNS_ALT[i], (rs('branchStars', 0) + rs('branchStars', 1)) / 2, theta, { size: 20, color: BLACK, weight: 600, upright: true })
                  : pairedRadialText(RING1[i], theta, rs('branchStars', 0), rs('branchStars', 1), { size: 22, primaryColor: MUTED_PLANET, secondaryColor: BLACK, weight: 600 })}

                {horizontalRingText(houseName, houseNameRadius, theta, { size: 20, color: GREEN, weight: 700 })}
                {!showAspectsMode && !westernCusps && <text
                  x={pNumber.x}
                  y={pNumber.y}
                  fill={GREEN}
                  fontSize="20"
                  fontWeight="600"
                  textAnchor="middle"
                  dominantBaseline="central"
                  transform={`rotate(${theta + 90} ${pNumber.x} ${pNumber.y})`}
                  pointerEvents="none"
                >
                  {houseNumber}
                </text>}
              </g>
            );
          })}

          {westernCusps && <g className="moira-western-house-grid">
            {westernCusps.map((current, index) => {
              let next = westernCusps[(index + 1) % 12];
              if (next <= current) next += 360;
              const boundary = moiraThetaFromDegree(current);
              const middle = moiraThetaFromDegree(current + (next - current) / 2);
              const position = point((rs('numbers', 0) + rs('numbers', 1)) / 2, middle);
              const bands = ['nowPlanets', 'birthPlanets'];
              return <g key={`western-house-${index}`}
                {...tooltipHandlers(`第 ${index + 1} 宫\n${norm(current).toFixed(2)}° ～ ${norm(next).toFixed(2)}°\n宫宽 ${(next - current).toFixed(1)}°`)}>
                <path className="moira-hover-zone"
                  d={annularSectorPath(rs('numbers', 0), rs('numbers', 1), moiraThetaFromDegree(next), boundary)} />
                {radialLine(boundary, rs('numbers', 0), rs('numbers', 1), { color: BLACK, width: 1.35 })}
                {bands.map(name => {
                  const inner = rs(name, 0), outer = rs(name, 1), width = outer - inner;
                  return width > 2 ? <g key={name}>{radialLine(boundary, inner, outer,
                    { color: BLACK, width: 0.8, dash: `${width / 17} ${width / 17}` })}</g> : null;
                })}
                <text x={position.x} y={position.y} fill={GREEN} fontSize="19" fontWeight="700"
                  textAnchor="middle" dominantBaseline="central"
                  transform={`rotate(${middle + 90} ${position.x} ${position.y})`} pointerEvents="none">{index + 1}</text>
              </g>;
            })}
          </g>}

          {/* 中心立命中宫与相位几何网 */}
          <circle r={r(0)} fill="var(--qz-chart-center, var(--moira-bg))" stroke={BLACK} strokeWidth="1.35" pointerEvents="none" />
          {renderAspects()}
          {!showAspectsMode && (
            <g
              className="moira-center"
              {...tooltipHandlers(
                [
                  lifeXiuFull
                    ? `立命度：${lifeXiuFull} ${lifeDegStr || '（度数未取数）'}`
                    : (lifeDegreeNum === null
                      ? '立命度：未取数（缺真实命度数据）'
                      : `立命度：宿度未取数（缺${mansionSystem ?? '所选宿度制'}宿界；盘面坐标 ${lifeDegreeNum.toFixed(2)}°）`),
                  `命主：${lifeMasters.lifeMaster || '未取数'} · 身主：${lifeMasters.bodyMaster || '未取数'} · 度主：${lifeMasters.degMaster || '未取数'}`,
                  currentDashaPeriod
                    ? `当前大限：${currentDashaPeriod.palaceName || '未取数'} · ${currentDashaPeriod.startAge}–${currentDashaPeriod.endAge} 岁${currentDashaPeriod.lord ? ` · 限主 ${currentDashaPeriod.lord}` : ''}`
                    : '当前大限：未取数',
                ].join('\n')
              )}
            >
              <circle className="moira-hover-zone" cx={0} cy={8} r={54} />
              <text className="moira-center-sign" x="0" y="-27" fill={GOLD} fontSize="24" fontWeight="700" textAnchor="middle" pointerEvents="none">
                {lifeXiuFull || '未取数'}
              </text>
              <text className="moira-center-degree" x="0" y="-2" fill={GOLD} fontSize="21" fontWeight="700" textAnchor="middle" pointerEvents="none">
                {lifeDegStr || '度数未取数'}
              </text>
              <text className="moira-center-life" x="0" y="23" fill={GOLD} fontSize="19" fontWeight="700" textAnchor="middle" pointerEvents="none">
                立命
              </text>
              <text className="moira-center-masters" x="0" y="42" fill={MUTED_TEXT} fontSize="9.5" fontWeight="600" textAnchor="middle" pointerEvents="none">
                命 {lifeMasters.lifeMaster || '未取数'} · 身 {lifeMasters.bodyMaster || '未取数'} · 度 {lifeMasters.degMaster || '未取数'}
              </text>
              <text className="moira-center-limit" x="0" y="52" fill={MUTED_TEXT} fontSize="9" fontWeight="600" textAnchor="middle" pointerEvents="none">
                {currentDashaPeriod ? `限 ${currentDashaPeriod.palaceName || '未取数'}` : '限 未取数'}
              </text>
            </g>
          )}
        </g>

        {/* 6. 二十八宿环 (Stellar Ring) */}
        <g className="moira-stellar-layer">
          {!stars.length && !showAspectsMode && (() => {
            const p = point((rs('stellarNames', 0) + rs('stellarNames', 1)) / 2, 90);
            return (
              <text className="moira-missing-label" x={p.x} y={p.y} fill={MUTED_TEXT} fontSize="14" textAnchor="middle" dominantBaseline="central" transform={`rotate(180 ${p.x} ${p.y})`} pointerEvents="none">
                宿度未取数
              </text>
            );
          })()}
          {stars.map((cur: any, idx: number) => {
            const nxt = stars[(idx + 1) % stars.length];
            let span = Number(nxt.ra) - Number(cur.ra);
            if (span <= 0) span += 360;
            const edgeTheta = moiraThetaFromDegree(cur.ra);
            const centerTheta = moiraThetaFromDegree(Number(cur.ra) + span / 2);
            const p = point((rs('stellarNames', 0) + rs('stellarNames', 1)) / 2, centerTheta);
            const tip = `${cur.label || cur.name}宿\n黄经起点：${norm(cur.lon).toFixed(2)}°\n宿跨度：${span.toFixed(2)}°`;
            return (
              <g key={`stellar-${idx}`}>
                <path
                  className="moira-hover-zone"
                  d={annularSectorPath(rs('stellarNames', 0), rs('stellarNames', 1), moiraThetaFromDegree(Number(cur.ra) + span), edgeTheta)}
                  {...tooltipHandlers(tip)}
                />
                {radialLine(edgeTheta, rs('stellarNames', 0) + 1, rs('stellarNames', 1) - 1, { color: RED, width: 1 })}
                {verticalText(cur.name || cur.label, p.x, p.y, {
                  size: 23,
                  maxPerCol: 1,
                  color: BLACK,
                  weight: 600,
                })}
              </g>
            );
          })}
        </g>

        {/* 7. 行星带 (Planet Layers: Transit & Birth) */}
        <g className="moira-planet-layers">
          {/* 流年行星带 (Slot 3..4: nowPlanets)：只认真实流年盘 */}
          {showTransitGods && !showAspectsMode && transitPlanets.map((item, idx) => {
            const markTheta = moiraThetaFromDegree(item.degree);
            const labelTheta = moiraThetaFromDegree(item.labelDegree);
            const p = point((rs('nowPlanets', 0) + rs('nowPlanets', 1)) / 2, labelTheta);
            const tip = `${item.label} (流年)\n度数：${dmsText(item.degree % 30)}\n${item.coordinate}：${item.degree.toFixed(2)}°`;
            return (
              <g key={`now-planet-${item.id}-${idx}`}>
                <circle className="moira-hover-zone" cx={p.x} cy={p.y} r={20} {...tooltipHandlers(tip)} />
                {connectorLine(markTheta, labelTheta, rs('nowPlanets', 0), rs('nowPlanets', 1), 1, { color: NOW_MARK, width: 1.05 })}
                {verticalText(item.label, p.x, p.y, { size: 26, maxPerCol: 1, color: planetDisplayColor(item), weight: 600 })}
              </g>
            );
          })}
          {showTransitGods && !showAspectsMode && !transitPlanets.length && (() => {
            const p = point((rs('nowPlanets', 0) + rs('nowPlanets', 1)) / 2, 90);
            return (
              <text className="moira-missing-label" x={p.x} y={p.y} fill={MUTED_TEXT} fontSize="13" textAnchor="middle" dominantBaseline="central" transform={`rotate(180 ${p.x} ${p.y})`} pointerEvents="none">
                流年星曜未取数
              </text>
            );
          })()}

          {/* 本命行星带 (Slot 7..8: birthPlanets) */}
          {birthPlanets.map((item, idx) => {
            const markTheta = moiraThetaFromDegree(item.degree);
            const labelTheta = moiraThetaFromDegree(item.labelDegree);
            const p = point((rs('birthPlanets', 0) + rs('birthPlanets', 1)) / 2, labelTheta);
            const badge = dignityBadgeChar(item.dignity);
            const color = planetDisplayColor(item);
            const tip = `${item.label} (本命)\n度数：${dmsText(item.degree % 30)}\n${item.coordinate}：${item.degree.toFixed(2)}°\n庙旺：${item.dignity || '未取数'}`;
            return (
              <g key={`birth-planet-${item.id}-${idx}`}>
                <circle className="moira-hover-zone" cx={p.x} cy={p.y} r={22} {...tooltipHandlers(tip)} />
                {connectorLine(markTheta, labelTheta, rs('birthPlanets', 0), r(8), -1, { color: BLACK, width: 1.05 })}
                {verticalText(item.label, p.x, p.y, { size: 27, maxPerCol: 1, color, weight: 600 })}
                {badge && (
                  <text
                    x={p.x + 16}
                    y={p.y - 14}
                    fill={DIGNITY_GOLD}
                    fontSize={12}
                    fontWeight="700"
                    textAnchor="middle"
                    dominantBaseline="central"
                    pointerEvents="none"
                  >
                    {badge}
                  </text>
                )}
              </g>
            );
          })}
        </g>

        {/* 8. 本命神煞 & 流年神煞 (Star Tables) */}
        <g className="moira-star-tables">
          {/* 流年神煞 (slot 8..9: godsInner)：只认真实分宫神煞 */}
          {showTransitGods && !showAspectsMode && !Object.keys(transitBranchGods).length && (() => {
            const p = point((r(8) + r(9)) / 2, 90);
            return (
              <text className="moira-missing-label" x={p.x} y={p.y} fill={MUTED_TEXT} fontSize="13" textAnchor="middle" dominantBaseline="central" transform={`rotate(180 ${p.x} ${p.y})`} pointerEvents="none">
                流年神煞未取数
              </text>
            );
          })()}
          {showTransitGods && !showAspectsMode && Array.from({ length: 12 }).map((_, i) => {
            const theta = sectorTheta(i);
            const gods = (transitBranchGods[TWELVE_SIGNS[i]] || []).filter((g) => !display.hiddenGodsTransit?.includes(g)).slice(0, 14);
            if (!gods.length) return null;
            const godSize = godTextSize(gods.length);
            const godSteps = godColumnStep(gods.length);
            const rawStep = gods.length <= 1 ? 0 : godSteps.arc / (gods.length - 1);
            const step = gods.length <= 1 ? 0 : Math.min(godSteps.maxStep, rawStep);
            const start = theta + step * (gods.length - 1) / 2;
            const half = step > 0 ? step / 2 : 3;
            return (
              <g key={`transit-god-${i}`}>
                <path
                  className="moira-hover-zone"
                  d={annularSectorPath(r(8), r(9), -30 * (i + 1), -30 * i)}
                  {...tooltipHandlers(`${TWELVE_SIGNS[i]} · 流年神煞\n${gods.join('，')}`)}
                />
                {gods.map((god, gIdx) => {
                  const gtheta = gods.length <= 1 ? theta : start - gIdx * step;
                  return (
                    <g key={`tgod-${i}-${gIdx}`}>
                      <path
                        className="moira-hover-zone"
                        d={annularSectorPath(r(8), r(9), gtheta - half, gtheta + half)}
                        {...tooltipHandlers(`流年·${guolaoShenShaTip(god)}`)}
                      />
                      {radialStackText(god, gtheta, r(8), r(9), {
                        size: godSize,
                        color: godColor(god, godCategoryMap),
                        weight: 600,
                      })}
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* 本命神煞：完整盘外带与相位盘单带共用真实分宫神煞。 */}
          {showBirthGods && !Object.keys(birthBranchGods).length && (() => {
            const p = point((birthGodInner + birthGodOuter) / 2, 90);
            return (
              <text className="moira-missing-label" x={p.x} y={p.y} fill={MUTED_TEXT} fontSize="13" textAnchor="middle" dominantBaseline="central" transform={`rotate(180 ${p.x} ${p.y})`} pointerEvents="none">
                本命神煞未取数
              </text>
            );
          })()}
          {showBirthGods && Array.from({ length: 12 }).map((_, i) => {
            const theta = sectorTheta(i);
            const gods = (birthBranchGods[TWELVE_SIGNS[i]] || []).filter((g) => !display.hiddenGodsBirth?.includes(g)).slice(0, 18);
            if (!gods.length) return null;
            const godSize = godTextSize(gods.length);
            const godSteps = godColumnStep(gods.length);
            const rawStep = gods.length <= 1 ? 0 : godSteps.arc / (gods.length - 1);
            const step = gods.length <= 1 ? 0 : Math.min(godSteps.maxStep, rawStep);
            const start = theta + step * (gods.length - 1) / 2;
            const half = step > 0 ? step / 2 : 3;
            return (
              <g key={`birth-god-${i}`}>
                <path
                  className="moira-hover-zone"
                  d={annularSectorPath(birthGodInner, birthGodOuter, -30 * (i + 1), -30 * i)}
                  {...tooltipHandlers(`${TWELVE_SIGNS[i]} · 本命神煞\n${gods.join('，')}`)}
                />
                {gods.map((god, gIdx) => {
                  const gtheta = gods.length <= 1 ? theta : start - gIdx * step;
                  return (
                    <g key={`bgod-${i}-${gIdx}`}>
                      <path
                        className="moira-hover-zone"
                        d={annularSectorPath(birthGodInner, birthGodOuter, gtheta - half, gtheta + half)}
                        {...tooltipHandlers(`本命·${guolaoShenShaTip(god)}`)}
                      />
                      {radialStackText(god, gtheta, birthGodInner, birthGodOuter, {
                        size: godSize,
                        color: godColor(god, godCategoryMap),
                        weight: 600,
                      })}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </g>

        {/* 9. 大限年环：逐岁分割 / 28宿界 / 宫界年份 / 当前岁弧 */}
        {renderLimitRing()}

        {/* 10. 四角标注 (Side Text Captions) */}
        <g className="moira-side-text" opacity="0.96" pointerEvents="none">
          {cornerTextBlock({
            x: -(VIEW / 2 - 20),
            y: VIEW / 2 - 152,
            anchor: 'start',
            lines: [
              params?.date ? `${params.date} ${params.time || ''}`.trim() : (birthYear !== null ? `${birthYear}年` : ''),
              apparentSolarText(root, rawChart) ? `真太阳时：${apparentSolarText(root, rawChart)}` : '',
              lunarText(root, rawChart) ? `阴历：${lunarText(root, rawChart)}` : '',
              geoCaption(params),
              `流年：${transitYear} ${stemBranchForYear(transitYear)}`,
              currentDashaPeriod
                ? `大限：${currentDashaPeriod.palaceName || '未取数'} ${currentDashaPeriod.startAge}–${currentDashaPeriod.endAge} 岁`
                : (dashaRing || showGuolaoLimit ? '' : '大限：未取数'),
              lifeDegreeNum === null ? '命度：未取数' : '',
              contractMansionMissing
                ? `命度宿：宿度未取数${mansionSystem ? `（缺${mansionSystem}宿界）` : ''}`
                : '',
              Object.keys(birthBranchGods).length ? '' : '本命神煞：未取数',
              showTransitGods && !Object.keys(transitBranchGods).length ? '流年神煞：未取数' : '',
            ],
            size: 17,
            gap: 22,
            color: BLACK,
          })}
          {cornerTextBlock({
            x: VIEW / 2 - 20,
            y: VIEW / 2 - 130,
            anchor: 'end',
            lines: [
              Array.isArray(rawChart?.fixedStarSu28) && rawChart.fixedStarSu28.length === 28
                ? (su28ModeCaption(params, rawChart) ? `静盘：${su28ModeCaption(params, rawChart)}` : '静盘：盘面实测宿表')
                : (buildContractStars(contractQz?.mansions, mansionSystem).length
                  ? `静盘：${mansionSystem || '今制'}宿界`
                  : (contractMansionKeyPresent
                    ? `静盘：宿度未取数${mansionSystem ? `（缺${mansionSystem}宿界）` : ''}`
                    : '静盘：未取真实宿度')),
              dashaRing ? '大限：按大限表' : showGuolaoLimit ? '大限：古度限度法' : '大限：未取数',
              computationMethodCaption(),
              ...riseSetLines(root),
              '七政四余 · Moira 风',
            ],
            size: 17,
            gap: 22,
            color: BLACK,
          })}
        </g>
      </svg>

      {/* 悬浮窗 Portal */}
      {hoverInfo && <QiZhengTooltip info={hoverInfo} />}
    </div>
  );
};

export default QiZhengMoiraWheel;
