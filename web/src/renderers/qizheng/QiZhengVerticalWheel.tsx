import React, { useState, useMemo, useCallback } from 'react';
import { QiZhengTooltip } from './QiZhengTooltip';
import {
  TWELVE_SIGNS,
  HOUSE_BRANCH,
  HALF_STELLAR,
} from './qizhengConstants';
import { resolveBranchShensha } from './qizhengMoiraTables';

const SIZE = 960;
const CX = SIZE / 2;
const CY = SIZE / 2;

const EARTHLY_BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const SIGN_WESTERN_ABBR = ['Ari', 'Tau', 'Gem', 'Can', 'Leo', 'Vir', 'Lib', 'Sco', 'Sag', 'Cap', 'Aqu', 'Pis'];
const SIGN_SHORT = ['戌宫', '酉宫', '申宫', '未宫', '午宫', '巳宫', '辰宫', '卯宫', '寅宫', '丑宫', '子宫', '亥宫'];

const BRANCH_LORD: Record<number, string> = {
  0: '土星',
  1: '土星',
  2: '木星',
  3: '木星',
  4: '金星',
  5: '水星',
  6: '太阳',
  7: '太阴',
  8: '水星',
  9: '金星',
  10: '火星',
  11: '木星',
};

const FIVE_ELEMENTS: Record<string, string> = {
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

const ELEMENT_COLORS: Record<string, string> = {
  木: 'var(--moira-green)',
  金: 'var(--moira-gold)',
  土: 'var(--moira-brown)',
  日: 'var(--moira-red)',
  月: 'var(--qz-text)',
  火: 'var(--moira-red)',
  水: 'var(--moira-blue)',
  罗: 'var(--moira-magenta)',
  计: 'var(--moira-brown)',
  孛: 'var(--moira-blue)',
  炁: 'var(--moira-magenta)',
};

const GROUP_COLORS: Record<string, string> = {
  东方青龙: 'var(--qz-group-dragon-bg)',
  北方玄武: 'var(--qz-group-turtle-bg)',
  西方白虎: 'var(--qz-group-tiger-bg)',
  南方朱雀: 'var(--qz-group-bird-bg)',
};

const MANSIONS = [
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

const R = {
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

function num(val: any, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function norm(deg: number): number {
  let val = num(deg, 0) % 360;
  if (val < 0) val += 360;
  return val;
}

function eclToChart(deg: number): number {
  return norm(45 - num(deg, 0));
}

function polar(radius: number, angleDeg: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: CX + radius * Math.cos(rad),
    y: CY + radius * Math.sin(rad),
  };
}

function annularSectorPath(inner: number, outer: number, start: number, end: number): string {
  const span = Math.abs(end - start);
  const large = span > 180 ? 1 : 0;
  const a = polar(outer, start);
  const b = polar(outer, end);
  const c = polar(inner, end);
  const d = polar(inner, start);
  return [
    `M ${a.x.toFixed(1)} ${a.y.toFixed(1)}`,
    `A ${outer} ${outer} 0 ${large} 1 ${b.x.toFixed(1)} ${b.y.toFixed(1)}`,
    `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`,
    `A ${inner} ${inner} 0 ${large} 0 ${d.x.toFixed(1)} ${d.y.toFixed(1)}`,
    'Z',
  ].join(' ');
}

function textRotation(angle: number): number {
  let rot = (angle + 90) % 360;
  if (rot > 90 && rot < 270) {
    rot = (rot + 180) % 360;
  }
  return rot;
}

function mansionWidth(index: number): number {
  const start = MANSIONS[index].start;
  const end = MANSIONS[(index + 1) % MANSIONS.length].start;
  return norm(end - start);
}

function mansionChartStart(index: number): number {
  return eclToChart(MANSIONS[(index + 1) % MANSIONS.length].start);
}

function mansionIndexForLon(lon: number): number {
  const val = norm(lon);
  for (let i = 0; i < MANSIONS.length; i++) {
    const start = norm(MANSIONS[i].start);
    const end = norm(MANSIONS[(i + 1) % MANSIONS.length].start);
    if (start < end) {
      if (val >= start && val < end) return i;
    } else if (val >= start || val < end) {
      return i;
    }
  }
  return 0;
}

function planetColor(name: string): string {
  return ELEMENT_COLORS[FIVE_ELEMENTS[name]] || 'var(--qz-text)';
}

function planetLabel(name: string): string {
  const elem = FIVE_ELEMENTS[name];
  return elem ? `${elem}·${name}` : name;
}

function groupByMansion(planets: any[]): Map<number, any[]> {
  const map = new Map<number, any[]>();
  planets.forEach((p) => {
    const lon = num(p.longitude ?? p.lon ?? p.ra, NaN);
    if (!Number.isFinite(lon)) return;
    const idx = mansionIndexForLon(lon);
    if (!map.has(idx)) map.set(idx, []);
    map.get(idx)!.push(p);
  });
  return map;
}

function aspectPairs(planets: any[]): { a: any; b: any; color: string; opacity: number }[] {
  const aspects = [
    { name: '合', angle: 0, orb: 8, color: 'var(--qz-aspect-conjunction, #ffe166)' },
    { name: '冲', angle: 180, orb: 8, color: 'var(--qz-aspect-opposition, #ff4c70)' },
    { name: '刑', angle: 90, orb: 6, color: 'var(--qz-aspect-square, #ffb15a)' },
    { name: '三合', angle: 120, orb: 6, color: 'var(--qz-aspect-trine, #62ef7b)' },
    { name: '六合', angle: 60, orb: 4, color: 'var(--qz-aspect-sextile, #8eaaff)' },
  ];
  const list = planets || [];
  const result: { a: any; b: any; color: string; opacity: number }[] = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = norm(num(list[i].longitude ?? list[i].lon ?? list[i].ra));
      const b = norm(num(list[j].longitude ?? list[j].lon ?? list[j].ra));
      const diff = Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
      const found = aspects.find((item) => Math.abs(diff - item.angle) <= item.orb);
      if (found) {
        result.push({
          a: list[i],
          b: list[j],
          color: found.color,
          opacity: Math.abs(diff - found.angle) > 4 ? 0.42 : 0.65,
        });
      }
    }
  }
  return result;
}

function sectorLabel(
  angle: number,
  radius: number,
  text: string,
  opt: { fill?: string; size?: number; weight?: number | string; family?: string; opacity?: number } = {}
) {
  const p = polar(radius, angle);
  const rot = textRotation(angle);
  return (
    <text
      x={p.x}
      y={p.y}
      textAnchor="middle"
      dominantBaseline="central"
      fill={opt.fill || '#fff4e6'}
      fontSize={opt.size || 10}
      fontWeight={opt.weight || 600}
      fontFamily={opt.family || 'serif'}
      opacity={opt.opacity === undefined ? 1 : opt.opacity}
      transform={`rotate(${rot.toFixed(1)} ${p.x.toFixed(1)} ${p.y.toFixed(1)})`}
      pointerEvents="none"
    >
      {text}
    </text>
  );
}

function radialLine(
  angle: number,
  inner: number,
  outer: number,
  opt: { stroke?: string; width?: number; opacity?: number } = {}
) {
  const a = polar(inner, angle);
  const b = polar(outer, angle);
  return (
    <line
      x1={a.x}
      y1={a.y}
      x2={b.x}
      y2={b.y}
      stroke={opt.stroke || 'rgba(225, 221, 236, 0.58)'}
      strokeWidth={opt.width || 1}
      opacity={opt.opacity === undefined ? 1 : opt.opacity}
    />
  );
}

export interface QiZhengVerticalWheelProps {
  pan?: any;
  chart?: any;
  rootValue?: any;
  params?: any;
}

export const QiZhengVerticalWheel: React.FC<QiZhengVerticalWheelProps> = ({ pan, chart, rootValue, params }) => {
  const qz = pan?.qizheng || rootValue?.qizheng || pan || {};
  const rootChart = chart || qz.chart || rootValue?.chart || {};
  const nongli = qz.nongli || rootValue?.nongli || rootChart?.nongli || {};
  const bazi = qz.bazi || nongli?.bazi || {};
  const dasha = qz.dasha || {};

  const [hoverInfo, setHoverInfo] = useState<{ x: number; y: number; text: string } | null>(null);

  const showTooltip = useCallback((text: string, e: React.MouseEvent) => {
    if (typeof window === 'undefined') return;
    setHoverInfo({
      x: e.clientX,
      y: e.clientY,
      text,
    });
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

  // Houses & Ming palace
  const houses = useMemo(() => {
    if (Array.isArray(qz.houses) && qz.houses.length) return qz.houses;
    return Array.from({ length: 12 }, (_, i) => ({
      branch: (10 - i + 12) % 12,
      branchName: EARTHLY_BRANCHES[(10 - i + 12) % 12],
      name: HOUSE_BRANCH[i] || '本命',
    }));
  }, [qz.houses]);

  const mingBranchRaw = rootChart.mingGongBranch ?? qz.chart?.mingGongBranch ?? rootChart.mingGongBranchName ?? qz.chart?.mingGongBranchName;
  const mingBranch = Number.isFinite(Number(mingBranchRaw))
    ? Number(mingBranchRaw)
    : (EARTHLY_BRANCHES.indexOf(`${mingBranchRaw ?? ''}`.slice(-1)) >= 0 ? EARTHLY_BRANCHES.indexOf(`${mingBranchRaw}`.slice(-1)) : null);
  const branchToHouse = useMemo(() => {
    const map = new Map<number, any>();
    houses.forEach((h: any) => map.set(num(h.branch, -1), h));
    return map;
  }, [houses]);

  // Planet list：仅取盘面真实黄经（缺数据即空列表 + 显式未取数，绝不使用夹具十一星）
  const planets = useMemo(() => {
    const raw = qz.planets || rootChart.objects || [];
    return (Array.isArray(raw) ? raw : [])
      .filter((p: any) => p && Number.isFinite(Number(p.longitude ?? p.lon ?? p.ra)))
      .map((p: any) => {
        const name = p.name || FIVE_ELEMENTS[p.id] || p.id;
        const lon = num(p.longitude ?? p.lon ?? p.ra);
        const signDeg = p.signDegree !== undefined ? num(p.signDegree) : (lon % 30);
        return {
          ...p,
          name,
          longitude: lon,
          signDegree: signDeg,
        };
      });
  }, [qz.planets, rootChart.objects]);

  const planetGroups = useMemo(() => groupByMansion(planets), [planets]);

  // Dasha periods：仅取真实大限；缺数据即空（不编造 baseYear+固定限年表的 12 大限）
  const periods = useMemo(() => {
    if (Array.isArray(dasha.periods) && dasha.periods.length) return dasha.periods;
    return [];
  }, [dasha.periods]);

  const currentIndex = num(dasha.currentIndex, 0);
  const currentPeriod = dasha.current || null;

  // 分宫神煞：仅真实数据（qz.shensha.branchMap 等）；缺则整环不绘字，绝不使用固定分支神煞
  const branchShensha = useMemo(
    () => resolveBranchShensha(qz?.shensha, rootChart?.shensha, rootValue?.shensha),
    [qz?.shensha, rootChart, rootValue]
  );
  const getBranchShensha = useCallback(
    (branchIndex: number) => branchShensha[EARTHLY_BRANCHES[branchIndex]] || [],
    [branchShensha]
  );

  // 四柱：仅真实四柱干支；缺则不显示，绝不使用夹具四柱
  const pillars = useMemo(() => {
    const list = [
      bazi.year_pillar || bazi.yearPillar || bazi.year?.ganzi,
      bazi.month_pillar || bazi.monthPillar || bazi.month?.ganzi,
      bazi.day_pillar || bazi.dayPillar || bazi.day?.ganzi,
      bazi.hour_pillar || bazi.hourPillar || bazi.time?.ganzi,
    ].filter(Boolean);
    return list.length === 4 ? list : [];
  }, [bazi]);

  const aspects = useMemo(() => aspectPairs(planets), [planets]);

  // 中心题注真值（缺项显式列出，不做静默省略）
  const genderChar =
    pan?.gender === '女' || pan?.gender === 0 || pan?.gender === 'female'
      ? '坤'
      : (pan?.gender === '男' || pan?.gender === 1 || pan?.gender === 'male' ? '乾' : '');
  const timeText = pan?.dateStr
    ? `${pan.dateStr} ${pan.timeStr ?? ''}`.trim()
    : (params?.date ? `${params.date} ${params.time ?? ''}`.trim() : '');
  const tzRaw = pan?.timezone ?? params?.timezone ?? params?.zone ?? params?.tz;
  const tzIsNum = tzRaw !== undefined && tzRaw !== null && tzRaw !== '' && Number.isFinite(Number(tzRaw));
  const tzText = tzIsNum
    ? `UTC${Number(tzRaw) >= 0 ? `+${Number(tzRaw)}` : tzRaw}`
    : (typeof tzRaw === 'string' && tzRaw.trim() ? `UTC${tzRaw.trim()}` : '');
  const mingBranchName = `${rootChart.mingGongBranchName || (mingBranch !== null ? EARTHLY_BRANCHES[mingBranch] : '') || ''}`;
  const limingText = `${rootChart.limingText || rootChart.ascendantText || (rootChart.mingDuMansion
    ? `${rootChart.mingDuMansion} ${rootChart.mingDuDegree !== undefined ? `${rootChart.mingDuDegree}°` : '（度数未取数）'}`
    : '')}`;
  const midheavenText = `${rootChart.midheavenText || ''}`;
  const periodText = currentPeriod
    ? `${currentPeriod.palace_name || currentPeriod.palaceName || '行限'} ${num(currentPeriod.start_age, 0)}-${num(currentPeriod.end_age, 0)}岁`
    : '';
  const missingNotes: string[] = [];
  if (!planets.length) missingNotes.push('星曜黄经');
  if (!pillars.length) missingNotes.push('四柱干支');
  if (!periods.length) missingNotes.push('大限');
  if (!Object.keys(branchShensha).length) missingNotes.push('分宫神煞');
  if (!timeText) missingNotes.push('盘面时刻');
  if (!tzText) missingNotes.push('时区');
  if (!mingBranchName) missingNotes.push('命宫');
  if (!limingText) missingNotes.push('立命');
  if (!midheavenText) missingNotes.push('中天');
  if (!periodText) missingNotes.push('行限');
  if (!genderChar) missingNotes.push('性别');

  return (
    <div
      className="horosa-qizheng-kin-wheel horosa-qizheng-vertical-wheel"
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--qz-bg)',
      }}
    >
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        style={{
          height: '100%',
          maxHeight: '100%',
          width: 'auto',
          maxWidth: '100%',
          aspectRatio: '1 / 1',
          borderRadius: 14,
          background: 'var(--qz-bg-panel)',
          display: 'block',
          boxSizing: 'border-box',
        }}
        role="img"
        aria-label="坚七政圆形天象盘"
      >
        {/* 背景矩形 */}
        <rect width={SIZE} height={SIZE} rx="14" fill="var(--qz-bg-panel)" className="qz-wheel-bg" />

        {/* 1. 外层流年大限环 (Dasha Ring) */}
        <g className="qz-wheel-dasha-ring">
          {periods.map((period: any, idx: number) => {
            const branch = num(period.branch, idx);
            const signIdx = (10 - branch + 12) % 12;
            const start = eclToChart((signIdx + 1) * 30);
            const end = start + 30;
            const isCurrent = idx === currentIndex;
            const mid = start + 15;
            const yr = period.start_year || period.startYear || '';
            return (
              <g key={`dasha-${idx}`} className={isCurrent ? 'qz-current-period' : undefined}>
                <path
                  d={annularSectorPath(R.dashaIn, R.dashaOut, start, end)}
                  fill={isCurrent ? 'var(--qz-current-sector, rgba(80, 66, 30, 0.78))' : 'var(--qz-ring-fill, rgba(22, 22, 38, 0.92))'}
                  stroke={isCurrent ? 'var(--qz-accent)' : 'var(--qz-ring-stroke, rgba(210, 206, 222, 0.4))'}
                  strokeWidth={isCurrent ? 1.7 : 0.9}
                />
                {sectorLabel(mid, (R.dashaIn + R.dashaOut) / 2, yr, {
                  fill: isCurrent ? 'var(--qz-accent)' : 'var(--qz-text-muted)',
                  size: 10,
                  weight: 700,
                  family: 'sans-serif',
                })}
              </g>
            );
          })}
        </g>

        {/* 2. 本命/流年神煞环 (Shensha Ring) */}
        <g className="qz-wheel-shensha-ring">
          {Array.from({ length: 12 }).map((_, i) => {
            const start = eclToChart((i + 1) * 30);
            const end = start + 30;
            const branchIndex = (10 - i + 12) % 12;
            const names = getBranchShensha(branchIndex).slice(0, 6);
            const rows = [names.slice(0, 3).join(' '), names.slice(3, 6).join(' ')].filter(Boolean);
            const mid = start + 15;
            return (
              <g key={`shensha-${i}`}>
                <path
                  d={annularSectorPath(R.shenshaIn, R.shenshaOut, start, end)}
                  fill="var(--qz-ring-fill, rgba(22, 22, 38, 0.92))"
                  stroke="var(--qz-ring-stroke, rgba(210, 206, 222, 0.4))"
                  strokeWidth={0.85}
                />
                {rows.map((text, idx) => (
                  <g key={`shensha-text-${idx}`}>
                    {sectorLabel(mid, (R.shenshaIn + R.shenshaOut) / 2 + (idx - (rows.length - 1) / 2) * 12, text, {
                      fill: 'var(--qz-text-shensha)',
                      size: 7.5,
                      weight: 700,
                    })}
                  </g>
                ))}
              </g>
            );
          })}
        </g>

        {/* 3. 二十八宿四象彩带环 (Mansion Ring) */}
        <g className="qz-wheel-mansion-ring">
          {MANSIONS.map((mansion, idx) => {
            const width = mansionWidth(idx);
            const start = mansionChartStart(idx);
            const end = start + width;
            const mid = start + width / 2;
            const color = GROUP_COLORS[mansion.group] || 'var(--qz-ring-fill-alt)';
            return (
              <g
                key={`${mansion.name}-${idx}`}
                {...tooltipHandlers(`${mansion.name}宿（${mansion.group}）\n五行：${mansion.element} · 禽兽：${mansion.animal}`)}
              >
                <path
                  d={annularSectorPath(R.mansionIn, R.mansionOut, start, end)}
                  fill={color}
                  stroke="var(--qz-ring-stroke, rgba(225, 221, 236, 0.58))"
                  strokeWidth={0.9}
                />
                {sectorLabel(mid, 379, mansion.name, { fill: 'var(--qz-text)', size: 14, weight: 800 })}
                {sectorLabel(mid, 365, `${mansion.element}${mansion.animal}`, {
                  fill: ELEMENT_COLORS[mansion.element] || 'var(--qz-text)',
                  size: 8.5,
                  weight: 760,
                })}
                {radialLine(eclToChart(mansion.start), R.mansionIn, R.mansionOut, {
                  stroke: 'var(--qz-division-line, rgba(255, 249, 236, 0.72))',
                  width: 0.9,
                })}
              </g>
            );
          })}
        </g>

        {/* 4. 十二黄道星座环 (Sign Ring) */}
        <g className="qz-wheel-sign-ring">
          {Array.from({ length: 12 }).map((_, i) => {
            const start = eclToChart((i + 1) * 30);
            const end = start + 30;
            const mid = start + 15;
            return (
              <g key={`sign-${i}`}>
                <path
                  d={annularSectorPath(R.signIn, R.signOut, start, end)}
                  fill="var(--qz-ring-fill-alt, rgba(28, 28, 52, 0.86))"
                  stroke="var(--qz-ring-stroke, rgba(210, 206, 222, 0.4))"
                  strokeWidth={0.85}
                />
                {sectorLabel(mid, 342, SIGN_SHORT[i], { fill: 'var(--qz-text)', size: 13, weight: 820 })}
                {sectorLabel(mid, 328, SIGN_WESTERN_ABBR[i], { fill: 'var(--qz-text-muted)', size: 9, weight: 700, family: 'sans-serif' })}
              </g>
            );
          })}
        </g>

        {/* 5. 十二后天人事宫位环 (Palace Ring) */}
        <g className="qz-wheel-palace-ring">
          {Array.from({ length: 12 }).map((_, i) => {
            const start = eclToChart((i + 1) * 30);
            const end = start + 30;
            const branchIndex = (10 - i + 12) % 12;
            const house = branchToHouse.get(branchIndex) || {};
            const isMing = branchIndex === mingBranch;
            const mid = start + 15;
            const palace = `${house.name || HOUSE_BRANCH[i] || ''}`.replace(/[宮宫]/g, '');
            return (
              <g key={`palace-${i}`}>
                <path
                  d={annularSectorPath(R.palaceIn, R.palaceOut, start, end)}
                  fill={isMing ? 'var(--qz-current-sector, rgba(80, 66, 30, 0.78))' : 'var(--qz-ring-fill-alt, rgba(28, 28, 52, 0.86))'}
                  stroke={isMing ? 'var(--qz-accent)' : 'var(--qz-ring-stroke, rgba(210, 206, 222, 0.4))'}
                  strokeWidth={isMing ? 1.45 : 0.85}
                />
                {sectorLabel(mid, 309, palace, { fill: isMing ? 'var(--qz-accent)' : 'var(--qz-palace-text)', size: 12, weight: 820 })}
                {sectorLabel(mid, 294, `${EARTHLY_BRANCHES[branchIndex]}·${BRANCH_LORD[branchIndex] || ''}`, {
                  fill: 'var(--qz-text-muted)',
                  size: 8.5,
                  weight: 700,
                })}
              </g>
            );
          })}
        </g>

        {/* 6. 周天度数刻度带 (Degree Ticks) */}
        <g className="qz-wheel-degree-ticks">
          {Array.from({ length: 360 }).map((_, degree) => {
            if (degree % 5 !== 0) return null;
            const angle = eclToChart(degree);
            const major = degree % 10 === 0;
            return (
              <g key={`degree-${degree}`} data-qz-tick={major ? 'major' : 'mid'}>
                {radialLine(angle, major ? R.degreeIn - 2 : R.degreeIn, R.degreeOut, {
                  stroke: major ? 'var(--qz-tick-stroke, rgba(255, 249, 236, 0.72))' : 'var(--qz-tick-stroke, rgba(225, 221, 236, 0.58))',
                  width: major ? 1.05 : 0.75,
                })}
              </g>
            );
          })}
        </g>

        {/* 7. 贯穿十二宫的经线 (Division Lines) */}
        <g className="qz-wheel-division-lines">
          {Array.from({ length: 12 }).map((_, i) => (
            <g key={`division-${i}`}>
              {radialLine(eclToChart(i * 30), R.center, R.dashaOut, {
                stroke: 'var(--qz-division-line, rgba(250, 244, 232, 0.54))',
                width: 1.15,
              })}
            </g>
          ))}
        </g>

        {/* 8. 中心中宫圆盘 (Center Disc) */}
        <circle cx={CX} cy={CY} r={R.center} fill="var(--qz-center-disc, rgba(46, 46, 70, 0.95))" stroke="var(--qz-division-line, rgba(255, 249, 236, 0.72))" strokeWidth={1.4} />

        {/* 9. 星曜相位连线网格 (Aspect Pairs) */}
        <g className="qz-wheel-aspects" pointerEvents="none">
          {aspects.map((aspect, idx) => {
            const a1 = eclToChart(aspect.a.longitude);
            const a2 = eclToChart(aspect.b.longitude);
            const p1 = polar(R.center + 6, a1);
            const p2 = polar(R.center + 6, a2);
            return (
              <line
                key={`aspect-${idx}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={aspect.color}
                strokeWidth={1.05}
                opacity={aspect.opacity}
              />
            );
          })}
        </g>

        {/* 10. 躔度星曜徽章与图标 (Planets on radius 240) */}
        <g className="qz-wheel-planets">
          {Array.from(planetGroups.entries()).map(([mansionIndex, list]) => {
            const width = mansionWidth(mansionIndex);
            const base = mansionChartStart(mansionIndex) + width / 2;
            const span = width * 0.72;
            return list.map((planet, idx) => {
              const lon = norm(planet.longitude);
              const angle = list.length === 1 ? eclToChart(lon) : base - span / 2 + (span * idx) / Math.max(1, list.length - 1);
              const color = planetColor(planet.name);
              const dot = polar(R.planet, angle);
              const namePos = polar(R.planet - 19, angle);
              const degreePos = polar(R.planet + 16, angle);
              const rot = textRotation(angle);
              const tip = `${planet.name}\n黄经：${lon.toFixed(2)}°\n宫度：${planet.signDegree.toFixed(1)}°`
                + (planet.mansionText ? `\n宿度：${planet.mansionText}` : '')
                + (planet.status ? `\n状态：${planet.status}` : '');

              return (
                <g key={`planet-${planet.name}-${idx}`} {...tooltipHandlers(tip)}>
                  <circle cx={dot.x} cy={dot.y} r={5.4} fill={color} stroke="var(--qz-bg-panel)" strokeWidth={1} />
                  <text
                    className="qz-planet-name"
                    x={namePos.x}
                    y={namePos.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={color}
                    fontSize={12}
                    fontWeight={800}
                    fontFamily="serif"
                    transform={`rotate(${rot.toFixed(1)} ${namePos.x.toFixed(1)} ${namePos.y.toFixed(1)})`}
                  >
                    {planetLabel(planet.name)}
                    {planet.retrograde ? '℞' : ''}
                  </text>
                  <text
                    className="qz-planet-degree"
                    x={degreePos.x}
                    y={degreePos.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={color}
                    fontSize={10}
                    fontWeight={700}
                    fontFamily="sans-serif"
                    opacity={0.94}
                    transform={`rotate(${rot.toFixed(1)} ${degreePos.x.toFixed(1)} ${degreePos.y.toFixed(1)})`}
                  >
                    {num(planet.signDegree).toFixed(1)}°
                  </text>
                </g>
              );
            });
          })}
        </g>

        {/* 11. 中心中宫题注卡片 (Center Information Card) */}
        <g className="qz-wheel-center-text" pointerEvents="none">
          <text x={CX} y={CY - 58} textAnchor="middle" fill="var(--qz-text)" fontSize={14} fontWeight={800} fontFamily="serif">
            坚七政
          </text>
          <text x={CX} y={CY - 38} textAnchor="middle" fill="var(--qz-accent, rgba(255, 211, 78, 0.7))" fontSize={11} fontWeight={600} fontFamily="serif">
            坚七政 · 四兽周天盘
          </text>
          <text x={CX} y={CY - 18} textAnchor="middle" fill="var(--qz-text-muted)" fontSize={11} fontWeight={600}>
            {timeText || '盘面时刻：未取数'}
          </text>
          <text x={CX} y={CY + 4} textAnchor="middle" fill="var(--qz-accent)" fontSize={11} fontWeight={800} fontFamily="serif">
            命宫 {mingBranchName || '未取数'} · 立命 {limingText || '未取数'}
          </text>
          <text x={CX} y={CY + 24} textAnchor="middle" fill="var(--qz-palace-text)" fontSize={10} fontWeight={760} fontFamily="serif">
            {`${midheavenText ? `中天 ${midheavenText} · ` : ''}${periodText || '行限：未取数'}`}
          </text>
          <text x={CX} y={CY + 43} textAnchor="middle" fill="var(--qz-accent)" fontSize={10} fontWeight={700} fontFamily="serif">
            {tzText || '时区未取数'}
          </text>
          {missingNotes.length > 0 && (
            <text x={CX} y={CY + 62} textAnchor="middle" fill="var(--qz-text-shensha)" fontSize={10} fontWeight={700} fontFamily="serif">
              {`未取数：${missingNotes.join('、')}`}
            </text>
          )}
        </g>

        {/* 12. 左上角四柱干支与乾/坤 (Pillars & Gua)：仅真实数据 */}
        <g className="qz-wheel-pillars" pointerEvents="none">
          {pillars.map((pillar: string, idx: number) => {
            const x = 16 + idx * 34;
            return (
              <g key={`pillar-${idx}`}>
                <text x={x} y={22} fill="var(--qz-text)" fontSize={14} fontWeight={800} fontFamily="serif">
                  {pillar.slice(0, 1)}
                </text>
                <text x={x} y={43} fill="var(--qz-palace-text)" fontSize={14} fontWeight={800} fontFamily="serif">
                  {pillar.slice(1, 2)}
                </text>
              </g>
            );
          })}
          {genderChar ? (
            <text x={16 + pillars.length * 34} y={34} fill="var(--qz-accent)" fontSize={15} fontWeight={840} fontFamily="serif">
              {genderChar}
            </text>
          ) : null}
        </g>

        {/* 13. 下方两角题注 (Corner Notes) */}
        <g className="qz-wheel-corner-note" pointerEvents="none">
          <text x={16} y={896} fill="var(--qz-text)" fontSize={13} fontWeight={800} fontFamily="serif">
            七政四余
          </text>
          <text x={16} y={916} fill="var(--qz-text-muted)" fontSize={10} fontWeight={680} fontFamily="serif">
            十二宫 · 二十八宿 · 年限
          </text>
          <text x={812} y={906} fill="var(--qz-text-muted)" fontSize={10} fontWeight={680} fontFamily="serif">
            立命顺逆与年限
          </text>
          <text x={812} y={924} fill="var(--qz-accent)" fontSize={11} fontWeight={800} fontFamily="serif">
            {`${genderChar ? `${genderChar}命` : '性别未取数'} ${currentPeriod?.lord || '限主未取数'}`}
          </text>
        </g>
      </svg>

      {/* 悬浮窗 Portal */}
      {hoverInfo && <QiZhengTooltip info={hoverInfo} />}
    </div>
  );
};

export default QiZhengVerticalWheel;
