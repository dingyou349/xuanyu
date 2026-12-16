import React from 'react';
import { HOUSE_BRANCH, MOIRA_PLANET_DEFS } from './qizhengConstants';
import { radialLineSvg } from './qizhengWheelCaptions';
import type { QiZhengSelectedTarget } from './qizhengPlainGuide';
import {
  VW_BRANCH_LORD,
  VW_CX,
  VW_CY,
  VW_EARTHLY_BRANCHES,
  VW_ELEMENT_COLORS,
  VW_FIVE_ELEMENTS,
  VW_GROUP_COLORS,
  VW_MANSIONS,
  VW_R,
  VW_SIGN_SHORT,
  VW_SIGN_WESTERN_ABBR,
  eclToChart,
  mansionChartStart,
  mansionWidth,
  planetColor,
  planetLabel,
  textRotation,
  vwAnnularSectorPath,
  vwNorm,
  vwNum,
  vwPolar,
  type VerticalWheelHouse,
  type VerticalWheelPeriod,
  type VerticalWheelPlanet,
} from './qizhengVerticalWheelModel';

function sectorLabel(
  angle: number,
  radius: number,
  text: string,
  opt: { fill?: string; size?: number; weight?: number | string; family?: string; opacity?: number } = {},
) {
  const p = vwPolar(radius, angle);
  const rot = textRotation(angle);
  return (
    <text
      x={p.x}
      y={p.y}
      textAnchor="middle"
      dominantBaseline="central"
      fill={opt.fill || 'var(--qizheng-text, var(--xy-text))'}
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

const radialLine = (
  angle: number,
  inner: number,
  outer: number,
  opt: { stroke?: string; width?: number; opacity?: number } = {},
) =>
  radialLineSvg(
    angle,
    inner,
    outer,
    { stroke: 'var(--qizheng-division-line, var(--qizheng-chart-rule))', ...opt },
    VW_CX,
    VW_CY,
  );

export interface QiZhengVerticalWheelRingsProps {
  periods: VerticalWheelPeriod[];
  currentIndex: number;
  getBranchShensha: (branchIndex: number) => string[];
  planetGroups: Map<number, VerticalWheelPlanet[]>;
  branchToHouse: Map<number, VerticalWheelHouse>;
  mingBranch: number | null;
  selectedTarget?: QiZhengSelectedTarget | null;
  onSelectTarget?: (target: QiZhengSelectedTarget) => void;
  tooltipHandlers: (text: string, onClick?: () => void) => Record<string, unknown>;
}

export const QiZhengVerticalWheelRings: React.FC<QiZhengVerticalWheelRingsProps> = ({
  periods,
  currentIndex,
  getBranchShensha,
  planetGroups,
  branchToHouse,
  mingBranch,
  selectedTarget,
  onSelectTarget,
  tooltipHandlers,
}) => (
  <>
    {/* 1. 外层流年大限环 (Dasha Ring) */}
    <g className="qizheng-wheel-dasha-ring">
      {periods.map((period, idx) => {
        const branch = vwNum(period.branch, idx);
        const signIdx = (10 - branch + 12) % 12;
        const start = eclToChart((signIdx + 1) * 30);
        const end = start + 30;
        const isCurrent = idx === currentIndex;
        const mid = start + 15;
        const yr = String(period.start_year || period.startYear || '');
        return (
          <g key={`dasha-${idx}`} className={isCurrent ? 'qizheng-current-period' : undefined}>
            <path
              d={vwAnnularSectorPath(VW_R.dashaIn, VW_R.dashaOut, start, end)}
              fill={isCurrent ? 'var(--qizheng-current-sector, var(--qizheng-chart-current-period))' : 'var(--qizheng-ring-fill, var(--qizheng-chart-scale))'}
              stroke={isCurrent ? 'var(--qizheng-accent)' : 'var(--qizheng-ring-stroke, var(--qizheng-chart-rule))'}
              strokeWidth={isCurrent ? 1.7 : 0.9}
            />
            {sectorLabel(mid, (VW_R.dashaIn + VW_R.dashaOut) / 2, yr, {
              fill: isCurrent ? 'var(--qizheng-accent)' : 'var(--qizheng-text-muted)',
              size: 10,
              weight: 700,
              family: 'sans-serif',
            })}
          </g>
        );
      })}
    </g>

    {/* 2. 本命/流年神煞环 (Shensha Ring) */}
    <g className="qizheng-wheel-shensha-ring">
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
              d={vwAnnularSectorPath(VW_R.shenshaIn, VW_R.shenshaOut, start, end)}
              fill="var(--qizheng-ring-fill, var(--qizheng-chart-scale))"
              stroke="var(--qizheng-ring-stroke, var(--qizheng-chart-rule))"
              strokeWidth={0.85}
            />
            {rows.map((text, idx) => (
              <g key={`shensha-text-${idx}`}>
                {sectorLabel(mid, (VW_R.shenshaIn + VW_R.shenshaOut) / 2 + (idx - (rows.length - 1) / 2) * 12, text, {
                  fill: 'var(--qizheng-text-shensha)',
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
    <g className="qizheng-wheel-mansion-ring">
      {VW_MANSIONS.map((mansion, idx) => {
        const width = mansionWidth(idx);
        const start = mansionChartStart(idx);
        const end = start + width;
        const mid = start + width / 2;
        const color = VW_GROUP_COLORS[mansion.group] || 'var(--qizheng-ring-fill-alt)';
        const occupants = (planetGroups.get(idx) || []).map((pl) => VW_FIVE_ELEMENTS[pl.name] || pl.name);
        const isSelected = selectedTarget?.kind === 'mansion' && selectedTarget.name === mansion.name;
        return (
          <g
            key={`${mansion.name}-${idx}`}
            data-qizheng-interactive="true"
            className={isSelected ? 'is-selected' : undefined}
            {...tooltipHandlers(
              `${mansion.name}宿（${mansion.group}）\n五行：${mansion.element} · 禽兽：${mansion.animal}${occupants.length ? `\n所躔星曜：${occupants.join('、')}` : ''}`,
              () =>
                onSelectTarget?.({
                  kind: 'mansion',
                  name: mansion.name,
                  fullName: `${mansion.name}${mansion.element}${mansion.animal}宿`,
                  startLon: mansion.start,
                  span: width,
                  occupants,
                }),
            )}
          >
            <path
              d={vwAnnularSectorPath(VW_R.mansionIn, VW_R.mansionOut, start, end)}
              fill={color}
              stroke={isSelected ? 'var(--qizheng-spotlight-stroke)' : 'var(--qizheng-ring-stroke, var(--qizheng-chart-rule))'}
              strokeWidth={isSelected ? 2 : 0.9}
            />
            {isSelected && (
              <path
                d={vwAnnularSectorPath(VW_R.mansionIn, VW_R.mansionOut, start, end)}
                fill="var(--qizheng-spotlight-fill)"
                pointerEvents="none"
              />
            )}
            {sectorLabel(mid, 379, mansion.name, { fill: 'var(--qizheng-text)', size: 14, weight: 800 })}
            {sectorLabel(mid, 365, `${mansion.element}${mansion.animal}`, {
              fill: VW_ELEMENT_COLORS[mansion.element] || 'var(--qizheng-text)',
              size: 8.5,
              weight: 760,
            })}
            {radialLine(eclToChart(mansion.start), VW_R.mansionIn, VW_R.mansionOut, {
              stroke: 'var(--qizheng-division-line, var(--qizheng-chart-rule))',
              width: 0.9,
            })}
          </g>
        );
      })}
    </g>

    {/* 4. 十二黄道星座环 (Sign Ring) */}
    <g className="qizheng-wheel-sign-ring">
      {Array.from({ length: 12 }).map((_, i) => {
        const start = eclToChart((i + 1) * 30);
        const end = start + 30;
        const mid = start + 15;
        return (
          <g key={`sign-${i}`}>
            <path
              d={vwAnnularSectorPath(VW_R.signIn, VW_R.signOut, start, end)}
              fill="var(--qizheng-ring-fill-alt, var(--qizheng-chart-paper))"
              stroke="var(--qizheng-ring-stroke, var(--qizheng-chart-rule))"
              strokeWidth={0.85}
            />
            {sectorLabel(mid, 342, VW_SIGN_SHORT[i], { fill: 'var(--qizheng-text)', size: 13, weight: 820 })}
            {sectorLabel(mid, 328, VW_SIGN_WESTERN_ABBR[i], { fill: 'var(--qizheng-text-muted)', size: 9, weight: 700, family: 'sans-serif' })}
          </g>
        );
      })}
    </g>

    {/* 5. 十二后天人事宫位环 (Palace Ring) */}
    <g className="qizheng-wheel-palace-ring">
      {Array.from({ length: 12 }).map((_, i) => {
        const start = eclToChart((i + 1) * 30);
        const end = start + 30;
        const branchIndex = (10 - i + 12) % 12;
        const branchName = VW_EARTHLY_BRANCHES[branchIndex];
        const house: VerticalWheelHouse = branchToHouse.get(branchIndex) || {};
        const isMing = branchIndex === mingBranch;
        const mid = start + 15;
        const palace = `${house.name || HOUSE_BRANCH[i] || ''}`.replace(/[宮宫]/g, '');
        const houseFullName = house.name || `${palace}宫`;
        const isSelected = selectedTarget?.kind === 'palace' && selectedTarget.branch === branchName;
        const branchGodList = getBranchShensha(branchIndex);
        const tip = `${branchName}宫 · ${houseFullName}\n宫主：${VW_BRANCH_LORD[branchIndex] || '暂无数据'}${branchGodList.length ? `\n神煞：${branchGodList.slice(0, 6).join('、')}` : ''}`;
        return (
          <g
            key={`palace-${i}`}
            data-qizheng-interactive="true"
            className={isSelected ? 'is-selected' : undefined}
            {...tooltipHandlers(tip, () =>
              onSelectTarget?.({
                kind: 'palace',
                branch: branchName,
                houseName: houseFullName,
                houseNumber: house.index !== undefined ? String(Number(house.index) + 1) : undefined,
                branchLord: VW_BRANCH_LORD[branchIndex],
              }),
            )}
          >
            <path
              d={vwAnnularSectorPath(VW_R.palaceIn, VW_R.palaceOut, start, end)}
              fill={isSelected ? 'var(--qizheng-spotlight-fill)' : isMing ? 'var(--qizheng-current-sector, var(--qizheng-life-sector-fill))' : 'var(--qizheng-ring-fill-alt, var(--qizheng-chart-paper))'}
              stroke={isSelected ? 'var(--qizheng-spotlight-stroke)' : isMing ? 'var(--qizheng-accent)' : 'var(--qizheng-ring-stroke, var(--qizheng-chart-rule))'}
              strokeWidth={isSelected ? 2 : isMing ? 1.45 : 0.85}
            />
            {sectorLabel(mid, 309, palace, { fill: isMing ? 'var(--qizheng-accent)' : 'var(--qizheng-palace-text)', size: 12, weight: 820 })}
            {sectorLabel(mid, 294, `${branchName}·${VW_BRANCH_LORD[branchIndex] || ''}`, {
              fill: 'var(--qizheng-text-muted)',
              size: 8.5,
              weight: 700,
            })}
          </g>
        );
      })}
    </g>

    {/* 6. 周天度数刻度带 */}
    <g className="qizheng-wheel-degree-ticks">
      {Array.from({ length: 360 }).map((_, degree) => {
        if (degree % 5 !== 0) return null;
        const angle = eclToChart(degree);
        const major = degree % 10 === 0;
        return (
          <g key={`degree-${degree}`} data-qizheng-tick={major ? 'major' : 'mid'}>
            {radialLine(angle, major ? VW_R.degreeIn - 2 : VW_R.degreeIn, VW_R.degreeOut, {
              stroke: 'var(--qizheng-tick-stroke, var(--qizheng-chart-rule-strong))',
              width: major ? 1.05 : 0.75,
              opacity: major ? 0.9 : 0.6,
            })}
          </g>
        );
      })}
    </g>

    {/* 7. 贯穿十二宫的经线 */}
    <g className="qizheng-wheel-division-lines">
      {Array.from({ length: 12 }).map((_, i) => (
        <g key={`division-${i}`}>
          {radialLine(eclToChart(i * 30), VW_R.center, VW_R.dashaOut, {
            stroke: 'var(--qizheng-division-line, var(--qizheng-chart-rule))',
            width: 1.15,
          })}
        </g>
      ))}
    </g>
  </>
);

export interface QiZhengVerticalWheelPlanetsProps {
  planetGroups: Map<number, VerticalWheelPlanet[]>;
  selectedTarget?: QiZhengSelectedTarget | null;
  onSelectTarget?: (target: QiZhengSelectedTarget) => void;
  tooltipHandlers: (text: string, onClick?: () => void) => Record<string, unknown>;
}

export const QiZhengVerticalWheelPlanets: React.FC<QiZhengVerticalWheelPlanetsProps> = ({
  planetGroups,
  selectedTarget,
  onSelectTarget,
  tooltipHandlers,
}) => (
  <g className="qizheng-wheel-planets">
    {Array.from(planetGroups.entries()).map(([mansionIndex, list]) => {
      const width = mansionWidth(mansionIndex);
      const base = mansionChartStart(mansionIndex) + width / 2;
      const span = width * 0.72;
      return list.map((planet, idx) => {
        const lon = vwNorm(planet.longitude);
        const angle = list.length === 1 ? eclToChart(lon) : base - span / 2 + (span * idx) / Math.max(1, list.length - 1);
        const color = planetColor(planet.name);
        const dot = vwPolar(VW_R.planet, angle);
        const namePos = vwPolar(VW_R.planet - 19, angle);
        const degreePos = vwPolar(VW_R.planet + 16, angle);
        const rot = textRotation(angle);
        const shortLabel = VW_FIVE_ELEMENTS[planet.name] || planet.name;
        const def = MOIRA_PLANET_DEFS.find((d) => d.label === shortLabel || d.fullName === planet.name);
        const signIdx = Math.floor(lon / 30);
        const branch = VW_EARTHLY_BRANCHES[(10 - signIdx + 12) % 12] || null;
        const isSelected =
          selectedTarget?.kind === 'planet'
          && (selectedTarget.label === shortLabel || selectedTarget.fullName === planet.name || selectedTarget.id === (def?.id || planet.name));
        const tip = `${planet.name}\n黄经：${lon.toFixed(2)}°\n宫度：${planet.signDegree.toFixed(1)}°`
          + (planet.mansionText ? `\n宿度：${planet.mansionText}` : '')
          + (planet.status ? `\n状态：${planet.status}` : '');
        return (
          <g
            key={`planet-${planet.name}-${idx}`}
            data-qizheng-interactive="true"
            className={isSelected ? 'is-selected' : undefined}
            {...tooltipHandlers(tip, () =>
              onSelectTarget?.({
                kind: 'planet',
                id: def?.id || planet.name,
                label: shortLabel,
                fullName: def?.fullName || planet.name,
                isTransit: false,
                degree: lon,
                coordinate: '黄经',
                branch,
                mansion: planet.mansionText || (planet.mansionName ? `${planet.mansionName}宿` : null),
                motion: planet.status || (planet.retrograde ? '逆行' : '顺行'),
              }),
            )}
          >
            <circle cx={dot.x} cy={dot.y} r={16} fill="transparent" />
            {isSelected && (
              <circle cx={dot.x} cy={dot.y} r={13} fill="var(--qizheng-spotlight-fill)" stroke="var(--qizheng-spotlight-stroke)" strokeWidth={2} pointerEvents="none" />
            )}
            <circle cx={dot.x} cy={dot.y} r={isSelected ? 6.5 : 5.4} fill={color} stroke="var(--qizheng-bg-panel)" strokeWidth={1} pointerEvents="none" />
            <text
              className="qizheng-planet-name"
              x={namePos.x} y={namePos.y}
              textAnchor="middle" dominantBaseline="central"
              fill={color} fontSize={12} fontWeight={800} fontFamily="serif"
              transform={`rotate(${rot.toFixed(1)} ${namePos.x.toFixed(1)} ${namePos.y.toFixed(1)})`}
              pointerEvents="none"
            >
              {planetLabel(planet.name)}
              {planet.retrograde ? '℞' : ''}
            </text>
            <text
              className="qizheng-planet-degree"
              x={degreePos.x} y={degreePos.y}
              textAnchor="middle" dominantBaseline="central"
              fill={color} fontSize={10} fontWeight={700} fontFamily="sans-serif" opacity={0.94}
              transform={`rotate(${rot.toFixed(1)} ${degreePos.x.toFixed(1)} ${degreePos.y.toFixed(1)})`}
              pointerEvents="none"
            >
              {vwNum(planet.signDegree).toFixed(1)}°
            </text>
          </g>
        );
      });
    })}
  </g>
);
