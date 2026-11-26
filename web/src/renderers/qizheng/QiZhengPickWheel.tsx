import React, { useState, useMemo, useCallback } from 'react';
import { QiZhengTooltip } from './QiZhengTooltip';
import {
  TWELVE_SIGNS,
  HALF_STELLAR,
  FULL_STELLAR,
  MOIRA_PLANET_DEFS,
  dignityBadgeChar,
  hsysDisplayName,
} from './qizhengConstants';
import {
  SHAN_ORDER,
  PLATE_OFFSET,
  mountainPosition,
  quickWheelAz,
  applyDeclination,
  shanColor,
  resolveRingShifts,
  PICK_LAYOUTS,
  pickLayoutMode,
  COMPASS_STELLAR,
} from './electionCore';
import {
  cornerTextBlock,
  riseSetLines,
} from './qizhengWheelCaptions';
import { resolveBranchShensha } from './qizhengMoiraTables';
import { moiraDisplayCoordinate, moiraDisplayPosition, moiraUsesEcliptic } from './qizhengAspects';
import { guolaoWesternCusps } from './qizhengWesternHouses';

const R = 560;
const VIEW = 1180;

const MOIRA_BG = 'var(--moira-bg)';
const BLACK = 'var(--moira-ink)';
const GREEN = 'var(--moira-green)';
const RED = 'var(--moira-red)';
const BLUE = 'var(--moira-blue)';
const NOW_MARK = 'var(--moira-now-mark)';

const MOUNTAINS = ['子', '癸', '丑', '艮', '寅', '甲', '卯', '乙', '辰', '巽', '巳', '丙', '午', '丁', '未', '坤', '申', '庚', '酉', '辛', '戌', '乾', '亥', '壬'];
const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const INNER_PAIR = ['土子', '土丑', '木寅', '火卯', '金辰', '水巳', '日午', '月未', '水申', '金酉', '火戌', '木亥'];
const HOUSE_LABEL = ['命宫', '相貌', '福德', '官禄', '迁移', '疾厄', '夫妻', '奴仆', '男女', '田宅', '兄弟', '财帛'];
const HOUSE_NUMBERS = ['1', '12', '11', '10', '9', '8', '7', '6', '5', '4', '3', '2'];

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

function norm(deg: number): number {
  let val = Number(deg) % 360;
  if (!Number.isFinite(val)) return 0;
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

function pickThetaFromDegree(degree: number): number {
  return 90 + Number(degree || 0);
}

// 优先当前宿度制；缺宿表时使用择日端点的实时距星，最后才回退内置距星。
export function pickStellarRing(rawChart: any, electionData?: any): { name: string; ra: number; lon: number }[] {
  const src = rawChart && Array.isArray(rawChart.fixedStarSu28) ? rawChart.fixedStarSu28 : null;
  if (src && src.length === 28) {
    const stars = src.map((item: any, idx: number) => ({
      name: item?.name || HALF_STELLAR[idx] || '',
      ra: Number(item?.ra),
      lon: Number(item?.lon ?? item?.ra),
    }));
    if (stars.every((star: { ra: number; lon: number }) => Number.isFinite(star.ra) && Number.isFinite(star.lon))) return stars;
  }
  const runtime = electionData?.stellarLon;
  if (Array.isArray(runtime) && runtime.length === 28) {
    const stars = runtime.map((item: any, idx: number) => ({
      name: item?.name || HALF_STELLAR[idx] || '',
      ra: numberOrNull(item?.lon), lon: numberOrNull(item?.lon),
    }));
    if (stars.every((star: { ra: number | null }) => star.ra !== null)) return stars as { name: string; ra: number; lon: number }[];
  }
  return COMPASS_STELLAR.map(([name, ra]) => ({ name, ra: Number(ra), lon: Number(ra) }));
}

const STATIC_ROT = -15;
function staticTheta(degree: number): number {
  return pickThetaFromDegree(Number(degree || 0) + STATIC_ROT);
}

function eclipticTheta(lon: number): number {
  return 45 - Number(lon || 0);
}

function numberOrNull(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

function lifeSector(chart: any, params: any, electionData: any): number | null {
  const longitude = numberOrNull(electionData?.lifeDeg);
  let anchor = longitude;
  if (longitude !== null && !moiraUsesEcliptic(chart, params)) {
    const l = norm(longitude) * Math.PI / 180;
    const obliquity = 23.4392911 * Math.PI / 180;
    anchor = norm(Math.atan2(Math.sin(l) * Math.cos(obliquity), Math.cos(l)) * 180 / Math.PI);
  }
  if (anchor === null) {
    const objects = Array.isArray(chart?.objects) ? chart.objects : [];
    const asc = objects.find((object: any) => object?.id === 'Asc');
    const life = params?.guolaoLifeMode && params.guolaoLifeMode !== 'asc'
      ? objects.find((object: any) => object?.id === 'LifeMasterDeg74') || asc : asc;
    anchor = moiraUsesEcliptic(chart, params)
      ? numberOrNull(life?.lon ?? life?.ra) : numberOrNull(life?.ra ?? life?.lon);
  }
  return anchor === null ? null : (10 - Math.floor(norm(anchor) / 30) + 12) % 12;
}

function tangentRotate(theta: number): number {
  let rotate = theta + 90;
  if (rotate > 90 || rotate < -90) {
    rotate += 180;
  }
  return rotate;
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
      strokeWidth={opt.width || 1.15}
      opacity={opt.opacity === undefined ? 1 : opt.opacity}
      strokeDasharray={opt.dash || undefined}
    />
  );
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

function inwardRingText(text: string, radius: number, theta: number, opt: { size?: number; color?: string; weight?: number | string } = {}) {
  const p = point(radius, theta);
  return (
    <text
      x={p.x}
      y={p.y}
      fill={opt.color || BLACK}
      fontSize={opt.size || 18}
      fontWeight={opt.weight || 600}
      textAnchor="middle"
      dominantBaseline="central"
      transform={`rotate(${theta + 90} ${p.x} ${p.y})`}
      pointerEvents="none"
    >
      {text}
    </text>
  );
}

function arcUprightText(text: string, radius: number, centerTheta: number, opt: { size?: number; color?: string; weight?: number | string; spacing?: number } = {}) {
  const chars = String(text || '').split('');
  const n = chars.length;
  if (!n) return null;
  const size = opt.size || 19;
  const stepDeg = (size * (opt.spacing || 1.15)) / Math.max(1, radius) * 180 / Math.PI;
  const dir = Math.sin(centerTheta * Math.PI / 180) > 0 ? -1 : 1;
  return chars.map((ch, k) => {
    const t = centerTheta + dir * (k - (n - 1) / 2) * stepDeg;
    const p = point(radius, t);
    return (
      <text
        key={`auc-${k}`}
        x={p.x}
        y={p.y}
        fill={opt.color || BLACK}
        fontSize={size}
        fontWeight={opt.weight || 400}
        textAnchor="middle"
        dominantBaseline="central"
        pointerEvents="none"
      >
        {ch}
      </text>
    );
  });
}

function pairedRadialText(text: string, theta: number, inner: number, outer: number, opt: { size?: number; color?: string; weight?: number | string } = {}) {
  const p1 = point(inner + (outer - inner) * 0.35, theta);
  const p2 = point(inner + (outer - inner) * 0.72, theta);
  const ch1 = text[0] || '';
  const ch2 = text[1] || '';
  return (
    <g pointerEvents="none">
      <text x={p1.x} y={p1.y} fill={opt.color || BLACK} fontSize={opt.size || 20} fontWeight={opt.weight || 600} textAnchor="middle" dominantBaseline="central">
        {ch1}
      </text>
      <text x={p2.x} y={p2.y} fill={opt.color || BLACK} fontSize={opt.size || 20} fontWeight={opt.weight || 600} textAnchor="middle" dominantBaseline="central">
        {ch2}
      </text>
    </g>
  );
}

function radialStackText(text: string, theta: number, inner: number, outer: number, opt: { size?: number; color?: string; weight?: number | string } = {}) {
  const chars = String(text || '').split('');
  const n = chars.length;
  if (!n) return null;
  const size = opt.size || 16;
  const step = (outer - inner) / Math.max(1, n);
  return chars.map((ch, idx) => {
    const p = point(inner + (idx + 0.5) * step, theta);
    return (
      <text
        key={`rst-${idx}`}
        x={p.x}
        y={p.y}
        fill={opt.color || BLACK}
        fontSize={size}
        fontWeight={opt.weight || 600}
        textAnchor="middle"
        dominantBaseline="central"
        pointerEvents="none"
      >
        {ch}
      </text>
    );
  });
}

export interface QiZhengPickWheelProps {
  rootValue?: any;
  chart?: any;
  params?: any;
  election?: any;
  electionData?: any;
  transitParams?: any;
  birthGods?: Record<string, string[]>;
  display?: Record<string, any>;
  declination?: number;
  declinationOutOfRange?: boolean;
}

export const QiZhengPickWheel: React.FC<QiZhengPickWheelProps> = ({
  rootValue,
  chart,
  params,
  election = {},
  electionData = {},
  transitParams,
  birthGods,
  display = {},
  declination,
  declinationOutOfRange,
}) => {
  const rawChart = chart || rootValue?.chart || rootValue?.qizheng?.chart || {};
  const activePick = PICK_LAYOUTS[pickLayoutMode(election)] || PICK_LAYOUTS.pick;
  const r = (idx: number) => (activePick.ringPos[idx] !== undefined ? activePick.ringPos[idx] : 1) * R;
  const ps = (name: string, side: number) => {
    const pair = activePick.slots[name];
    return pair ? r(pair[side]) : 0;
  };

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

  const rot = election.alignNorth === false ? -(Number(declination) || 0) : 0;
  const electionTheta = (azCompass: number) => {
    const shown = applyDeclination(azCompass, election.ziZheng === 'magnetic' ? 'magnetic' : 'true', Number(declination) || 0);
    return 90 + norm(shown) + rot;
  };

  const stars = useMemo(() => pickStellarRing(rawChart, electionData), [rawChart, electionData]);

  // Static core birth stars & planets
  const birthPlanets = useMemo(() => {
    const objs = Array.isArray(rawChart.objects) ? rawChart.objects : [];
    const hidden = new Set(display.hiddenPlanets || []);
    const sourceIds: Record<string, string> = {
      Ketu: 'South Node', Rahu: 'North Node', PurpleClouds: 'Purple Clouds', DarkMoon: 'Dark Moon',
    };
    return PICK_BIRTH_DEFS.flatMap(def => {
      if (hidden.has(def.label) || hidden.has(def.id) || hidden.has(sourceIds[def.id])) return [];
      const object = objs.find((o: any) => o && (o.id === def.id || (sourceIds[def.id] && o.id === sourceIds[def.id])
        || o.label === def.label || o.name === def.label));
      const position = moiraDisplayPosition(object, rawChart, params);
      return position ? [{ ...object, id: def.id, label: def.label, lon: position.degree,
        coordinate: moiraDisplayCoordinate(object, rawChart, params) }] : [];
    });
  }, [rawChart, params, display.hiddenPlanets]);

  // Election Planets: 地平模式用真实方位；黄道动盘按动盘宫头映射。
  const electionPlanets = useMemo(() => {
    const list = Array.isArray(electionData?.planets) && electionData.planets.length ? electionData.planets : [];
    const quick = election.dynMode === 'quick';
    const pool = electionData?.housesBySystem;
    const cusps = pool?.[election.hsys] || pool?.A;
    const usableCusps = Array.isArray(cusps) && cusps.length >= 12
      && cusps.slice(0, 12).every((cusp: unknown) => numberOrNull(cusp) !== null);
    const hidden = new Set(display.hiddenPlanets || []);
    const visible = list.map((p: any) => ({ ...p,
      dynAz: quick ? (usableCusps && numberOrNull(p.lonTropical) !== null
        ? quickWheelAz(p.lonTropical, cusps) : null) : numberOrNull(p.azimuth),
    })).filter((p: any) => p.dynAz !== null && Number.isFinite(p.dynAz) && !hidden.has(p.id) && !hidden.has(p.label));
    const shifted = resolveRingShifts(visible.map((p: any) => p.dynAz), 12.0);
    return visible.map((p: any, i: number) => ({
      ...p,
      drawAz: shifted[i],
    }));
  }, [electionData, election.dynMode, election.hsys, display.hiddenPlanets]);
  const magneticUnavailable = (election.alignNorth === false || election.ziZheng === 'magnetic') && numberOrNull(declination) === null;
  const planets = magneticUnavailable ? [] : electionPlanets;

  // 西占宫位格以静盘时刻为准，旧回包缺静盘套时才回退动盘套。
  const houseCusps = useMemo(() => guolaoWesternCusps(electionData, election.hsys, rawChart, params),
    [electionData, election.hsys, rawChart, params]);
  const showWesternGrid = display.westernHouseGrid !== false && houseCusps !== null;
  const lifeIndex = lifeSector(rawChart, params, electionData);

  // 神煞环真值：仅取真实分宫神煞；缺则整层不绘制
  const branchGods = useMemo(
    () => birthGods ?? resolveBranchShensha(rawChart?.shensha, rootValue?.shensha, electionData?.shensha),
    [birthGods, rawChart, rootValue, electionData]
  );
  const hasGods = Object.keys(branchGods).length > 0;

  // 24 Mountain Rings
  const wuxingMode = election.wuxing === 'combo' ? 'combo' : 'main';
  const plateOff = PLATE_OFFSET[election.plate] !== undefined ? PLATE_OFFSET[election.plate] : 0;
  const tickBase = ps('mountainTick', 0) || ps('mountain', 0);
  const tickTop = ps('mountainTick', 1) || ps('mountain', 0) + 14;
  const charInner = ps('mountain', 0);
  const charOuter = ps('mountain', 1);

  // ZuoShan Arrow：仅在有真实座山度数时绘制/标注
  const zuoShan = Number.isFinite(Number(election.zuoShanDeg)) ? Number(election.zuoShanDeg) : null;
  const zsTheta = electionTheta(zuoShan ?? 0);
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

  // Mark bands on r(10)~r(11) and r(5)~r(6)
  const markBars = useMemo(() => {
    return activePick.markBands.map(([a, b]: [number, number]) => {
      const lo = r(a);
      const hi = r(b);
      return {
        p1: { x: lo * ux, y: lo * uy },
        p2: { x: hi * ux, y: hi * uy },
        np1: { x: -lo * ux, y: -lo * uy },
        np2: { x: -hi * ux, y: -hi * uy },
      };
    });
  }, [activePick.markBands, r, ux, uy]);

  // Ascendant lon for red tick line
  const ascObj = birthPlanets.find((p: any) => p.id === 'Asc' || p.label === '升');
  const ascLon = ascObj ? Number(ascObj.lon) : null;

  return (
    <div
      className="horosa-guolao-moira-wheel horosa-guolao-moira-pick-wheel"
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <svg
        viewBox={`${-VIEW / 2} ${-VIEW / 2} ${VIEW} ${VIEW}`}
        role="img"
        aria-label="Moira天星择日盘"
        style={{
          height: '100%',
          maxHeight: '100%',
          width: 'auto',
          maxWidth: '100%',
          aspectRatio: '1 / 1',
          background: MOIRA_BG,
          display: 'block',
          boxSizing: 'border-box',
        }}
      >
        <rect x={-VIEW / 2} y={-VIEW / 2} width={VIEW} height={VIEW} fill={MOIRA_BG} />

        <g fill="none" pointerEvents="none" aria-hidden="true">
          <circle r={(r(3) + r(4)) / 2} strokeWidth={r(4) - r(3)} stroke="var(--qz-chart-natal, none)" />
          {planets.length > 0 && <circle r={(ps('nowPlanets', 0) + ps('nowPlanets', 1)) / 2}
            strokeWidth={ps('nowPlanets', 1) - ps('nowPlanets', 0)} stroke="var(--qz-chart-transit, none)" />}
        </g>

        {/* 1. 同心环 (Concentric Rings) */}
        <g className="moira-rings" pointerEvents="none">
          {activePick.ringPos.map((pos, idx) => {
            const major = idx === 0 || idx === 11 || idx === activePick.ringPos.length - 1;
            return (
              <circle
                key={`pick-ring-${idx}`}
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

        {/* 2. 扇区边线 (Sector Lines) */}
        <g className="moira-main-divider" pointerEvents="none">
          {Array.from({ length: 12 }).map((_, i) => (
            <g key={`pick-sector-line-${i}`}>
              {showWesternGrid ? <>
                {radialLine(staticTheta(i * 30), r(0), r(1), { color: BLACK, width: 1.15 })}
                {radialLine(staticTheta(i * 30), r(2), r(3), { color: BLACK, width: 1.15 })}
              </> : radialLine(staticTheta(i * 30), r(0), r(3), { color: BLACK, width: 1.15 })}
            </g>
          ))}
        </g>

        {/* 3. 静态内盘核心 (Static Core: 地支同经、宫号、人事宫) */}
        <g className="moira-pick-static-core">
          {/* 中宫白底盘 */}
          <circle cx={0} cy={0} r={r(0)} fill="var(--moira-center-disc, var(--theme-center-disc, MOIRA_BG))" stroke={BLACK} strokeWidth={1.2} />

          {/* 12 支扇区内容 */}
          {Array.from({ length: 12 }).map((_, i) => {
            const start = i * 30;
            const end = (i + 1) * 30;
            const midTheta = staticTheta(start + 15);
            const houseSlot = (i - (lifeIndex ?? 0) + 12) % 12;
            const houseLabel = HOUSE_LABEL[houseSlot];
            const houseNum = HOUSE_NUMBERS[houseSlot];
            const pairText = INNER_PAIR[i];

            return (
              <g key={`static-core-${i}`} data-pick-branch={BRANCHES[i]}>
                {lifeIndex === i && <path className="qz-life-sector"
                  d={annularSectorPath(r(2), r(3), staticTheta(start), staticTheta(end))}
                  fill="none" pointerEvents="none" aria-hidden="true" />}
                {/* 扇区 hover 区域 */}
                <path
                  className="moira-hover-zone"
                  d={annularSectorPath(r(0), r(3), staticTheta(start), staticTheta(end))}
                  {...tooltipHandlers(`${BRANCHES[i]}宫 · ${houseLabel} · 同经：${pairText}`)}
                />
                {/* 支内对字 (土子, 土丑...) */}
                {pairedRadialText(pairText, midTheta, r(0), r(1), { size: 20, color: BLACK, weight: 600 })}
                {/* 宫号 (绿色数字 1, 12, 11...) */}
                {display.westernHouseGrid !== false && !houseCusps && inwardRingText(houseNum, (r(1) + r(2)) / 2, midTheta, { size: 19, color: GREEN, weight: 700 })}
                {/* 人事宫名 (命宫, 相貌, 福德...) */}
                {arcUprightText(houseLabel, (r(2) + r(3)) / 2, midTheta, { size: 19, color: GREEN, weight: 700 })}
              </g>
            );
          })}
          {showWesternGrid && houseCusps && <g className="moira-pick-western-houses">
            {houseCusps.map((cur, index) => {
              let next = houseCusps[(index + 1) % 12];
              if (next <= cur) next += 360;
              const boundary = eclipticTheta(cur);
              const middle = eclipticTheta(cur + (next - cur) / 2);
              return <g key={`pick-house-${index}`} {...tooltipHandlers(`第 ${index + 1} 宫 · 宫宽 ${(next - cur).toFixed(1)}°`)}>
                <path className="moira-hover-zone" d={annularSectorPath(r(1), r(2), eclipticTheta(next), boundary)} />
                {radialLine(boundary, r(1), r(2), { color: BLACK, width: 1.15 })}
                {radialLine(boundary, r(3), r(4), { color: BLACK, width: 1.15,
                  dash: `${(r(4) - r(3)) / 17} ${(r(4) - r(3)) / 17}` })}
                {inwardRingText(String(index + 1), (r(1) + r(2)) / 2, middle, { size: 19, color: GREEN, weight: 700 })}
              </g>;
            })}
          </g>}
        </g>

        {/* 4. 静盘星曜层 (Birth Planets in r3~r4) */}
        <g className="moira-pick-birth-planets">
          {birthPlanets.map((p: any, idx: number) => {
            const theta = eclipticTheta(p.lon);
            const radPlanet = (r(3) + r(4)) / 2;
            const pt = point(radPlanet, theta);
            const tip = `${p.label}曜（本命静盘）\n${p.coordinate}：${norm(p.lon).toFixed(2)}°`;
            return (
              <g key={`birth-pl-${idx}`} {...tooltipHandlers(tip)}>
                <circle className="moira-hover-zone" cx={pt.x} cy={pt.y} r={16} />
                {radialLine(theta, r(3), r(4), { color: BLACK, width: 1.05 })}
                <text
                  x={pt.x}
                  y={pt.y}
                  fill={GREEN}
                  fontSize={22}
                  fontWeight={600}
                  textAnchor="middle"
                  dominantBaseline="central"
                  pointerEvents="none"
                >
                  {p.label}
                </text>
              </g>
            );
          })}
        </g>

        {/* 5. 二十八宿环与宿界刻度 (Stellar Ring in r4~r6) */}
        <g className="moira-stellar-layer">
          {stars.map((cur: any, idx: number) => {
            const nxt = stars[(idx + 1) % stars.length];
            let span = Number(nxt.ra) - Number(cur.ra);
            if (span <= 0) span += 360;
            const edgeTheta = eclipticTheta(cur.ra);
            const centerTheta = eclipticTheta(Number(cur.ra) + span / 2);
            const p = point((r(4) + r(6)) / 2, centerTheta);
            return (
              <g key={`pick-stellar-${idx}`} {...tooltipHandlers(`${cur.name}宿\n宿宽：${span.toFixed(2)}°`)}>
                <path
                  className="moira-hover-zone"
                  d={annularSectorPath(r(4), r(6), eclipticTheta(Number(cur.ra) + span), edgeTheta)}
                />
                {radialLine(edgeTheta, r(4), r(6), { color: RED, width: 1.15 })}
                <text
                  x={p.x}
                  y={p.y}
                  fill={BLACK}
                  fontSize={22}
                  fontWeight={600}
                  textAnchor="middle"
                  dominantBaseline="central"
                  pointerEvents="none"
                >
                  {cur.name}
                </text>
              </g>
            );
          })}
        </g>

        {/* 6. 二十四山环 (Mountain Rings) */}
        <g className="moira-pick-mountain-rings">
          {/* 360 度小刻度 */}
          {Array.from({ length: 360 }).map((_, d) => {
            const t = pickThetaFromDegree(d + rot);
            const isHouseLine = d % 30 === 15;
            const is5 = d % 5 === 0;
            const end = isHouseLine ? tickTop : (is5 ? tickBase + (tickTop - tickBase) * 0.62 : tickBase + (tickTop - tickBase) / 3);
            return (
              <g key={`pick-mtick-${d}`}>
                {radialLine(t, tickBase, end, { color: BLACK, width: 1.15 })}
              </g>
            );
          })}

          {/* 24 山名称及扇区分割 */}
          {Array.from({ length: 24 }).map((_, i) => {
            const center = i * 15 + plateOff;
            const theta = pickThetaFromDegree(center + rot);
            const edgeTheta = pickThetaFromDegree(center - 7.5 + rot);
            const shan = MOUNTAINS[i];
            const p = point((charInner + charOuter) / 2, theta);
            const color = shanColor(shan, wuxingMode);
            return (
              <g
                key={`mountain-${i}`}
                {...tooltipHandlers(`${shan}山 · 罗盘方位：${norm(center).toFixed(1)}°`)}
              >
                <path
                  className="moira-hover-zone"
                  d={annularSectorPath(charInner, charOuter, pickThetaFromDegree(center - 7.5 + rot), pickThetaFromDegree(center + 7.5 + rot))}
                />
                {radialLine(edgeTheta, charInner, charOuter, { color: BLACK, width: 1.15 })}
                <text
                  x={p.x}
                  y={p.y}
                  fill={color}
                  fontSize={23}
                  fontWeight={600}
                  textAnchor="middle"
                  dominantBaseline="central"
                  pointerEvents="none"
                >
                  {shan}
                </text>
              </g>
            );
          })}
        </g>

        {/* 7. 动盘星曜 (Election Planets: 地平上深蓝，地平下红) */}
        <g className="moira-pick-election-planets">
          {planets.map((pl: any) => {
            const trueTheta = electionTheta(pl.dynAz);
            const drawTheta = electionTheta(pl.drawAz);
            const radPlanet = (ps('nowPlanets', 0) + ps('nowPlanets', 1)) / 2;
            const p = point(radPlanet, drawTheta);
            const above = Number(pl.altitudeTrue) >= 0;
            const color = above ? 'var(--moira-ele-now)' : 'var(--moira-ele-below)';
            const altSign = above ? '+' : '−';
            const tipText = `${pl.label}\n方位角：${norm(pl.dynAz).toFixed(1)}°\n高度：${Number(pl.altitudeTrue).toFixed(1)}° (${above ? '地平以上' : '地平以下'})`;

            return (
              <g key={`ele-planet-${pl.id}`} {...tooltipHandlers(tipText)}>
                <circle className="moira-hover-zone" cx={p.x} cy={p.y} r={22} />
                <line
                  x1={point(ps('nowPlanets', 1), trueTheta).x}
                  y1={point(ps('nowPlanets', 1), trueTheta).y}
                  x2={point(radPlanet + 16, drawTheta).x}
                  y2={point(radPlanet + 16, drawTheta).y}
                  stroke={NOW_MARK}
                  strokeWidth={0.9}
                  opacity={0.85}
                  pointerEvents="none"
                />
                <text
                  x={p.x}
                  y={p.y}
                  fontSize={25}
                  fontWeight={700}
                  fill={color}
                  textAnchor="middle"
                  dominantBaseline="central"
                  pointerEvents="none"
                >
                  {pl.label}
                </text>
                <text x={p.x + 14} y={p.y - 10} fontSize={13} fill={color} pointerEvents="none">
                  {altSign}
                </text>
              </g>
            );
          })}
        </g>

        {/* 8. 神煞环 (Outer Gods in ps('gods', 0)~ps('gods', 1))：仅真实分宫神煞 */}
        <g className="moira-pick-god-layer">
          {hasGods && Array.from({ length: 12 }).map((_, i) => {
            const theta = staticTheta(i * 30 + 15);
            const names = (branchGods[BRANCHES[i]] || []).filter((g) => !display.hiddenGodsBirth?.includes(g));
            if (!names.length) return null;
            return (
              <g key={`pick-god-${i}`} {...tooltipHandlers(`神煞 · ${BRANCHES[i]}宫\n${names.join('，')}`)}>
                {radialStackText(names.slice(0, 8).join('·'), theta, ps('gods', 0) + 8, ps('gods', 1) - 8, {
                  size: 15,
                  color: GREEN,
                  weight: 600,
                })}
              </g>
            );
          })}
        </g>

        {/* 9. 最外圈周天方位刻度环 (Outer Degree Ticks 0..360) */}
        <g className="moira-pick-degree-ticks">
          {Array.from({ length: 360 }).map((_, d) => {
            const theta = pickThetaFromDegree(d);
            const major = d % 15 === 0;
            const mid = d % 5 === 0;
            const inner = major
              ? ps('degreeTick', 0)
              : mid
              ? ps('degreeTick', 0) + (ps('degreeTick', 1) - ps('degreeTick', 0)) / 3
              : ps('degreeTick', 0) + ((ps('degreeTick', 1) - ps('degreeTick', 0)) * 2) / 3;
            const p = point(ps('degreeTick', 1) + 16, theta);
            return (
              <g key={`deg-tick-${d}`} data-qz-tick={major ? 'major' : mid ? 'mid' : 'minor'}>
                {radialLine(theta, inner, ps('degreeTick', 1), { color: BLACK, width: 1.15 })}
                {major && (election.degreeDisplay !== 'zodiac' || d % 30 === 0) && (
                  <text
                    x={p.x}
                    y={p.y}
                    fill={BLACK}
                    fontSize={election.degreeDisplay === 'zodiac' ? 20 : d % 90 === 0 ? 18 : 14}
                    fontWeight={election.degreeDisplay === 'zodiac' ? 600 : d % 90 === 0 ? 700 : 400}
                    textAnchor="middle"
                    dominantBaseline="central"
                    transform={election.degreeDisplay === 'zodiac' ? undefined : `rotate(${tangentRotate(theta) + 180} ${p.x} ${p.y})`}
                    pointerEvents="none"
                  >
                    {election.degreeDisplay === 'zodiac' ? BRANCHES[d / 30] : d}
                  </text>
                )}
              </g>
            );
          })}
        </g>

        {/* 10. 上升红标 (Ascendant Red Tick) */}
        {ascLon !== null && (
          <g {...tooltipHandlers(`上升点：${norm(ascLon).toFixed(1)}°`)}>
            <circle className="moira-hover-zone" cx={point((r(10) + r(11)) / 2, eclipticTheta(ascLon)).x} cy={point((r(10) + r(11)) / 2, eclipticTheta(ascLon)).y} r={16} />
            {radialLine(eclipticTheta(ascLon), r(10), r(11), { color: RED, width: 2.2 })}
          </g>
        )}

        {/* 11. 座山指向箭头与双段 Mark 条 (ZuoShan Arrow & Double Mark Bars)：仅真实座山度数 */}
        {zuoShan !== null && !magneticUnavailable && (
          <g className="moira-election-zuoshan" {...tooltipHandlers(`座山：${zuoShan.toFixed(2)}° · 箭头指向山`)}>
            <circle className="moira-hover-zone" cx={tip.x} cy={tip.y} r={20} />
            <circle className="moira-hover-zone" cx={tail.x} cy={tail.y} r={20} />
            {/* 主轴红线 */}
            <line x1={tail.x} y1={tail.y} x2={tip.x} y2={tip.y} stroke={RED} strokeWidth={3.2} opacity={0.92} pointerEvents="none" />
            {/* 箭头两撇 */}
            <line x1={tip.x} y1={tip.y} x2={wingA.x} y2={wingA.y} stroke={RED} strokeWidth={3.2} pointerEvents="none" />
            <line x1={tip.x} y1={tip.y} x2={wingB.x} y2={wingB.y} stroke={RED} strokeWidth={3.2} pointerEvents="none" />
            {/* Mark 双段条 */}
            {markBars.map((b, idx) => (
              <g key={`zs-bar-${idx}`} pointerEvents="none">
                <line x1={b.p1.x} y1={b.p1.y} x2={b.p2.x} y2={b.p2.y} stroke={RED} strokeWidth={4.2} />
                <line x1={b.np1.x} y1={b.np1.y} x2={b.np2.x} y2={b.np2.y} stroke={RED} strokeWidth={4.2} />
              </g>
            ))}
          </g>
        )}

        {/* 12. 四角题注 (Four Corner Captions)：无真值的行不显示，缺块显式标注 */}
        <g className="moira-election-captions" opacity="0.96" pointerEvents="none">
          {cornerTextBlock({
            x: -(VIEW / 2 - 20),
            y: VIEW / 2 - 110,
            anchor: 'start',
            lines: [
              transitParams?.date ? `${transitParams.date} ${transitParams.time || ''}`.trim() : '盘面时刻：未取数',
              electionData?.trueSolarTime ? `真太阳时：${electionData.trueSolarTime}` : '',
              declination === undefined ? '' : `磁偏 ${declination.toFixed(2)}°（${election.adjNorth === false ? '手动' : 'WMM'}）${declinationOutOfRange ? ' · 超模型年限' : ''}`,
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
              '地心计算法',
              ...riseSetLines(electionData),
              `内盘：黄道静盘 ${{ sunrise: '日出立命', noon: '正午立命', sunset: '日落立命', custom: '自定立命' }[election.eleLifeMode as 'sunrise' | 'noon' | 'sunset' | 'custom'] || '日出立命'}`,
              election.dynMode === 'quick' ? `外盘：黄道动盘 · ${hsysDisplayName(election.hsys)}` : '外盘：地平动盘',
              numberOrNull(electionData?.sunAzimuthSpeedDegPerMin) !== null
                ? `太阳分速 ${Number(electionData.sunAzimuthSpeedDegPerMin).toFixed(2)}度/分` : '',
              zuoShan !== null ? `座山度数：${zuoShan.toFixed(2)}°` : '座山度数：未取数',
              magneticUnavailable ? '磁偏角未取数，暂不绘制动星' : planets.length ? '' : '择日动星：未取数',
              hasGods ? '' : '神煞：未取数',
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

export default QiZhengPickWheel;
