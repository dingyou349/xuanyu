import React from 'react';
import { HOUSE_BRANCH, RING1, TWELVE_SIGNS } from './qizhengConstants';
import { computeMoiraAspectPairs } from './qizhengAspects';
import type { QiZhengSelectedTarget } from './qizhengPlainGuide';
import {
  annularSectorPath,
  horizontalRingText,
  normDeg as norm,
  pairedRadialText,
  polarPoint as point,
  radialLineSvg as radialLine,
} from './qizhengWheelCaptions';
import type { QizhengChartData, QizhengDisplayConfig, QizhengParams, QizhengRecord, QizhengRootResult } from './qizhengTypes';
import {
  MOIRA_WHEEL_PALETTE,
  TWELVE_SIGNS_ALT,
  moiraThetaFromDegree,
  sectorTheta,
  type MoiraPlanetItem,
} from './qizhengMoiraWheelModel';

const { BLACK, GREEN, GOLD, MUTED_PLANET, MUTED_TEXT } = MOIRA_WHEEL_PALETTE;

export interface QiZhengMoiraCenterAndHousesProps {
  wheelId: string;
  showAspectsMode: boolean;
  r0: number;
  rs: (name: string, side: number) => number;
  contractHouseMap: Record<string, { name: string; number: string }>;
  lifeDegreeNum: number | null;
  westernCusps: number[] | null;
  birthPlanets: MoiraPlanetItem[];
  rawChart: QizhengChartData | QizhengRecord;
  rootValue: QizhengRootResult | QizhengRecord | null | undefined;
  params: QizhengParams | QizhengRecord | undefined;
  display: QizhengDisplayConfig;
  mansionSystem?: string | null;
  lifeXiuFull: string;
  lifeDegStr: string;
  lifeMasters: { lifeMaster: string; bodyMaster: string; degMaster: string };
  currentDashaPeriod: { palaceName: string; startAge: number; endAge: number; lord: string } | null;
  selectedTarget: QiZhengSelectedTarget | null;
  onSelectTarget?: (target: QiZhengSelectedTarget) => void;
  showTooltip: (text: string, e: React.MouseEvent | React.FocusEvent) => void;
  hideTooltip: () => void;
  tooltipHandlers: (text: string) => Record<string, unknown>;
}

export const QiZhengMoiraCenterAndHouses: React.FC<QiZhengMoiraCenterAndHousesProps> = ({
  wheelId,
  showAspectsMode,
  r0,
  rs,
  contractHouseMap,
  lifeDegreeNum,
  westernCusps,
  birthPlanets,
  rawChart,
  rootValue,
  params,
  display,
  mansionSystem,
  lifeXiuFull,
  lifeDegStr,
  lifeMasters,
  currentDashaPeriod,
  selectedTarget,
  onSelectTarget,
  showTooltip,
  hideTooltip,
  tooltipHandlers,
}) => {
  const renderAspects = () => {
    if (!showAspectsMode) return null;
    if (display.aspects && !display.aspects.length) return null;

    const R0 = rs('anchor', 0);
    const anchorR = (rs('anchor', 0) + rs('anchor', 1)) / 2;
    const dots = birthPlanets.map((it) => {
      const p = point(anchorR, moiraThetaFromDegree(it.degree));
      return <circle key={`asp-dot-${it.id}`} cx={p.x} cy={p.y} r="4.6" fill={BLACK} />;
    });
    const pairs = computeMoiraAspectPairs(rawChart, rootValue, params, display);
    const focusPlanetLabel = selectedTarget?.kind === 'planet' && !selectedTarget.isTransit ? selectedTarget.label : null;
    const lines = pairs.map((pair) => {
      const a = point(R0, moiraThetaFromDegree(pair.a.degree));
      const b = point(R0, moiraThetaFromDegree(pair.b.degree));
      const isFocused = Boolean(focusPlanetLabel && (pair.a.label === focusPlanetLabel || pair.b.label === focusPlanetLabel));
      return (
        <line
          key={`asp-${pair.a.id}-${pair.b.id}`}
          x1={a.x} y1={a.y} x2={b.x} y2={b.y}
          stroke={pair.aspect.color}
          strokeWidth={isFocused ? '2.4' : '1.25'}
          strokeDasharray={pair.aspect.dash || undefined}
          opacity={focusPlanetLabel ? (isFocused ? '0.96' : '0.16') : '0.85'}
        />
      );
    });
    return (
      <g className="moira-aspect-layer">
        {lines}
        {dots}
      </g>
    );
  };

  return (
    <g className="moira-static-twelve">
      {Array.from({ length: 12 }).map((_, i) => {
        const theta = sectorTheta(i);
        const pNumber = point((rs('numbers', 0) + rs('numbers', 1)) / 2, theta);
        const houseNameRadius = (rs('houseNames', 0) + rs('houseNames', 1)) / 2;
        const contractHouse = contractHouseMap[TWELVE_SIGNS[i]];
        const signIndex = lifeDegreeNum === null ? null : Math.floor(norm(lifeDegreeNum) / 30);
        const lifeSector = signIndex === null ? null : ((signIndex - 1) % 12 + 12) % 12;
        const houseIndex = lifeSector === null ? null : (i - lifeSector + 12) % 12;
        const houseName = contractHouse ? contractHouse.name : (houseIndex === null ? '' : HOUSE_BRANCH[houseIndex] || '');
        const houseNumber = contractHouse ? contractHouse.number : (houseIndex === null ? '' : `${houseIndex + 1}`);
        const tip = `${TWELVE_SIGNS[i]}宫 · ${houseName || '宫名暂无数据'}\n地支主曜：${RING1[i]}`;
        const isSelectedPalace = selectedTarget?.kind === 'palace' && selectedTarget.branch === TWELVE_SIGNS[i];

        return (
          <g key={`static-${i}`}>
            {/^命[宫宮]$/.test(houseName) && (
              <path className="qizheng-life-sector"
                d={annularSectorPath(rs('houseNames', 0), rs('houseNames', 1), -30 * (i + 1), -30 * i)}
                fill="none" pointerEvents="none" aria-hidden="true" />
            )}
            {isSelectedPalace && (
              <path
                className="qizheng-selected-sector"
                d={annularSectorPath(
                  Math.min(rs('branchStars', 0), rs('houseNames', 0)),
                  Math.max(rs('branchStars', 1), rs('houseNames', 1)),
                  -30 * (i + 1), -30 * i,
                )}
                pointerEvents="none" aria-hidden="true"
              />
            )}
            <path
              className="moira-hover-zone"
              d={annularSectorPath(
                Math.min(rs('branchStars', 0), rs('houseNames', 0)),
                Math.max(rs('branchStars', 1), rs('houseNames', 1)),
                -30 * (i + 1), -30 * i,
              )}
              {...tooltipHandlers(tip)}
              onClick={(e) => {
                e.stopPropagation();
                if (onSelectTarget) hideTooltip();
                else showTooltip(tip, e);
                onSelectTarget?.({
                  kind: 'palace',
                  branch: TWELVE_SIGNS[i],
                  houseName: houseName || `${TWELVE_SIGNS[i]}宫`,
                  houseNumber,
                  branchLord: RING1[i],
                });
              }}
            />
            {showAspectsMode
              ? horizontalRingText(TWELVE_SIGNS_ALT[i], (rs('branchStars', 0) + rs('branchStars', 1)) / 2, theta, { size: 24, color: BLACK, weight: 700, upright: true })
              : pairedRadialText(RING1[i], theta, rs('branchStars', 0), rs('branchStars', 1), { size: 27, primaryColor: MUTED_PLANET, secondaryColor: BLACK, weight: 700 })}
            {horizontalRingText(houseName, houseNameRadius, theta, { size: 25, color: GREEN, weight: 800 })}
            {!showAspectsMode && !westernCusps && (
              <text
                x={pNumber.x} y={pNumber.y} fill={GREEN} fontSize="23" fontWeight="700"
                textAnchor="middle" dominantBaseline="central"
                transform={`rotate(${theta + 90} ${pNumber.x} ${pNumber.y})`}
                pointerEvents="none"
              >
                {houseNumber}
              </text>
            )}
          </g>
        );
      })}

      {westernCusps && (
        <g className="moira-western-house-grid">
          {westernCusps.map((current, index) => {
            let next = westernCusps[(index + 1) % 12];
            if (next <= current) next += 360;
            const boundary = moiraThetaFromDegree(current);
            const middle = moiraThetaFromDegree(current + (next - current) / 2);
            const position = point((rs('numbers', 0) + rs('numbers', 1)) / 2, middle);
            return (
              <g
                key={`western-house-${index}`}
                {...tooltipHandlers(`第 ${index + 1} 宫\n${norm(current).toFixed(2)}° ～ ${norm(next).toFixed(2)}°\n宫宽 ${(next - current).toFixed(1)}°`)}
              >
                <path className="moira-hover-zone" d={annularSectorPath(rs('numbers', 0), rs('numbers', 1), moiraThetaFromDegree(next), boundary)} />
                {radialLine(boundary, rs('numbers', 0), rs('numbers', 1), { color: BLACK, width: 1.35 })}
                {['nowPlanets', 'birthPlanets'].map((bandName) => {
                  const inner = rs(bandName, 0);
                  const outer = rs(bandName, 1);
                  const width = outer - inner;
                  return width > 2
                    ? <g key={bandName}>{radialLine(boundary, inner, outer, { color: BLACK, width: 0.8, dash: `${width / 17} ${width / 17}` })}</g>
                    : null;
                })}
                <text
                  x={position.x} y={position.y} fill={GREEN} fontSize="22" fontWeight="700"
                  textAnchor="middle" dominantBaseline="central"
                  transform={`rotate(${middle + 90} ${position.x} ${position.y})`}
                  pointerEvents="none"
                >
                  {index + 1}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* 中心立命中宫与相位几何网 */}
      <circle r={r0} fill={`url(#${wheelId}-hub-glow)`} stroke="var(--qizheng-dial-rim-stroke, var(--qizheng-chart-rule-strong))" strokeWidth="1.45" pointerEvents="none" />
      {renderAspects()}
      {!showAspectsMode && (
        <g
          className="moira-center"
          {...tooltipHandlers(
            [
              lifeXiuFull
                ? `立命度：${lifeXiuFull} ${lifeDegStr || '（度数暂无数据）'}`
                : (lifeDegreeNum === null
                  ? '立命度：暂无数据（缺少命度数据）'
                  : `立命度：宿度暂无数据（缺${mansionSystem ?? '所选宿度制'}宿界；盘面坐标 ${lifeDegreeNum.toFixed(2)}°）`),
              `命主：${lifeMasters.lifeMaster || '暂无数据'} · 身主：${lifeMasters.bodyMaster || '暂无数据'} · 度主：${lifeMasters.degMaster || '暂无数据'}`,
              currentDashaPeriod
                ? `当前大限：${currentDashaPeriod.palaceName || '暂无数据'} · ${currentDashaPeriod.startAge}–${currentDashaPeriod.endAge} 岁${currentDashaPeriod.lord ? ` · 限主 ${currentDashaPeriod.lord}` : ''}`
                : '当前大限：暂无数据',
            ].join('\n'),
          )}
        >
          <circle className="moira-hover-zone" cx={0} cy={8} r={58} />
          <text className="moira-center-sign" x="0" y="-29" fill={GOLD} fontSize="24" fontWeight="800" textAnchor="middle" pointerEvents="none">
            {lifeXiuFull || '暂无数据'}
          </text>
          <text className="moira-center-degree" x="0" y="-6" fill={GOLD} fontSize="20" fontWeight="700" textAnchor="middle" pointerEvents="none">
            {lifeDegStr || '度数暂无数据'}
          </text>
          <text className="moira-center-life" x="0" y="14" fill={GOLD} fontSize="16" fontWeight="700" textAnchor="middle" pointerEvents="none">
            立命
          </text>
          <text className="moira-center-masters" x="0" y="31" fill={BLACK} fontSize="10.8" fontWeight="700" letterSpacing="-0.02em" textAnchor="middle" pointerEvents="none">
            命 {lifeMasters.lifeMaster || '暂无数据'} · 身 {lifeMasters.bodyMaster || '暂无数据'} · 度 {lifeMasters.degMaster || '暂无数据'}
          </text>
          <text className="moira-center-limit" x="0" y="45" fill={MUTED_TEXT} fontSize="11.5" fontWeight="600" textAnchor="middle" pointerEvents="none">
            {currentDashaPeriod ? `限 ${currentDashaPeriod.palaceName || '暂无数据'}` : '限 暂无数据'}
          </text>
        </g>
      )}
    </g>
  );
};
