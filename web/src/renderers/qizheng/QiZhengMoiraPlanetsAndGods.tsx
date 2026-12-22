import React from 'react';
import { TWELVE_SIGNS, dignityBadgeChar } from './qizhengConstants';
import { computeMoiraAspectPairs } from './qizhengAspects';
import { guolaoShenShaTip } from './qizhengMoiraTables';
import type { QiZhengSelectedTarget } from './qizhengPlainGuide';
import {
  annularSectorPath,
  apparentSolarText,
  computationMethodCaption,
  cornerTextBlock,
  geoCaption,
  lunarText,
  normDeg as norm,
  polarPoint as point,
  radialLineSvg as radialLine,
  radialStackText,
  riseSetLines,
  su28ModeCaption,
} from './qizhengWheelCaptions';
import type { QizhengChartData, QizhengDisplayConfig, QizhengParams, QizhengRecord, QizhengRootResult } from './qizhengTypes';
import {
  MOIRA_WHEEL_PALETTE,
  MOIRA_WHEEL_VIEW,
  buildContractStars,
  dmsText,
  fullStellarByName,
  godColor,
  godColumnStep,
  godTextSize,
  moiraThetaFromDegree,
  planetDisplayColor,
  sectorTheta,
  stellarIndexForDegree,
  stemBranchForYear,
  type DashaRingModel,
  type MoiraFixedStar,
  type MoiraPlanetItem,
} from './qizhengMoiraWheelModel';
import { connectorLine, verticalText } from './qizhengMoiraWheelSvgHelpers';

const { BLACK, RED, NOW_MARK, DIGNITY_GOLD, MUTED_TEXT } = MOIRA_WHEEL_PALETTE;

export interface QiZhengMoiraPlanetsAndGodsProps {
  stars: MoiraFixedStar[];
  transitPlanets: MoiraPlanetItem[];
  birthPlanets: MoiraPlanetItem[];
  showAspectsMode: boolean;
  showTransitRing: boolean;
  showTransitGods: boolean;
  showBirthGods: boolean;
  birthGodInner: number;
  birthGodOuter: number;
  r: (idx: number) => number;
  rs: (name: string, side: number) => number;
  rawChart: QizhengChartData | QizhengRecord;
  root: QizhengRootResult | QizhengRecord;
  rootValue: QizhengRootResult | QizhengRecord | null | undefined;
  contractQz: QizhengRecord | null;
  contractMansionKeyPresent: boolean;
  contractMansionMissing: boolean;
  mansionSystem?: string | null;
  params?: QizhengParams | QizhengRecord;
  display: QizhengDisplayConfig;
  birthYear: number | null;
  transitYear: number;
  lifeDegreeNum: number | null;
  dashaRing: DashaRingModel | null;
  showGuolaoLimit: boolean;
  currentDashaPeriod: { palaceName: string; startAge: number; endAge: number; lord: string } | null;
  birthBranchGods: Record<string, string[]>;
  transitBranchGods: Record<string, string[]>;
  godCategoryMap: Record<string, string>;
  selectedTarget: QiZhengSelectedTarget | null;
  onSelectTarget?: (target: QiZhengSelectedTarget) => void;
  onPlanetClick?: (planet: MoiraPlanetItem) => void;
  showCornerCaptions: boolean;
  showTooltip: (text: string, e: React.MouseEvent | React.FocusEvent) => void;
  hideTooltip: () => void;
  tooltipHandlers: (text: string) => Record<string, unknown>;
}

export const QiZhengMoiraPlanetsAndGods: React.FC<QiZhengMoiraPlanetsAndGodsProps> = ({
  stars,
  transitPlanets,
  birthPlanets,
  showAspectsMode,
  showTransitRing,
  showTransitGods,
  showBirthGods,
  birthGodInner,
  birthGodOuter,
  r,
  rs,
  rawChart,
  root,
  rootValue,
  contractQz,
  contractMansionKeyPresent,
  contractMansionMissing,
  mansionSystem,
  params,
  display,
  birthYear,
  transitYear,
  lifeDegreeNum,
  dashaRing,
  showGuolaoLimit,
  currentDashaPeriod,
  birthBranchGods,
  transitBranchGods,
  godCategoryMap,
  selectedTarget,
  onSelectTarget,
  onPlanetClick,
  showCornerCaptions,
  showTooltip,
  hideTooltip,
  tooltipHandlers,
}) => {
  const godRings = [
    showTransitGods && !showAspectsMode ? {
      keyPrefix: 'transit-god', godPrefix: 'tgod', ringLabel: '流年神煞', prefix: '流年·',
      emptyText: '流年神煞暂无数据', inner: r(8), outer: r(9),
      godMap: transitBranchGods, hidden: display.hiddenGodsTransit, maxCount: 14,
    } : null,
    showBirthGods ? {
      keyPrefix: 'birth-god', godPrefix: 'bgod', ringLabel: '本命神煞', prefix: '本命·',
      emptyText: '本命神煞暂无数据', inner: birthGodInner, outer: birthGodOuter,
      godMap: birthBranchGods, hidden: display.hiddenGodsBirth, maxCount: 18,
    } : null,
  ].filter((ring): ring is NonNullable<typeof ring> => Boolean(ring));

  return (
    <>
      {/* 6. 二十八宿环 */}
      <g className="moira-stellar-layer">
        {!stars.length && !showAspectsMode && (() => {
          const p = point((rs('stellarNames', 0) + rs('stellarNames', 1)) / 2, 90);
          return (
            <text className="moira-missing-label" x={p.x} y={p.y} fill={MUTED_TEXT} fontSize="14"
              textAnchor="middle" dominantBaseline="central" transform={`rotate(180 ${p.x} ${p.y})`} pointerEvents="none">
              宿度暂无数据
            </text>
          );
        })()}
        {stars.map((cur, idx) => {
          const nxt = stars[(idx + 1) % stars.length];
          let span = Number(nxt.ra) - Number(cur.ra);
          if (span <= 0) span += 360;
          const edgeTheta = moiraThetaFromDegree(cur.ra);
          const centerTheta = moiraThetaFromDegree(Number(cur.ra) + span / 2);
          const p = point((rs('stellarNames', 0) + rs('stellarNames', 1)) / 2, centerTheta);
          const tip = `${cur.label || cur.name}宿\n黄经起点：${norm(cur.lon).toFixed(2)}°\n宿跨度：${span.toFixed(2)}°`;
          const isSelectedMansion = selectedTarget?.kind === 'mansion' && selectedTarget.name === (cur.name || cur.label);
          return (
            <g key={`stellar-${idx}`}>
              {isSelectedMansion && (
                <path className="qizheng-selected-mansion"
                  d={annularSectorPath(rs('stellarNames', 0), rs('stellarNames', 1), moiraThetaFromDegree(Number(cur.ra) + span), edgeTheta)}
                  pointerEvents="none" aria-hidden="true" />
              )}
              <path
                className="moira-hover-zone"
                d={annularSectorPath(rs('stellarNames', 0), rs('stellarNames', 1), moiraThetaFromDegree(Number(cur.ra) + span), edgeTheta)}
                {...tooltipHandlers(tip)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (onSelectTarget) hideTooltip();
                  else showTooltip(tip, e);
                  onSelectTarget?.({
                    kind: 'mansion',
                    name: cur.name || cur.label,
                    fullName: fullStellarByName(cur.name || cur.label),
                    startLon: norm(cur.lon),
                    span,
                  });
                }}
              />
              {radialLine(edgeTheta, rs('stellarNames', 0) + 1, rs('stellarNames', 1) - 1, { color: RED, width: 1.2 })}
              {verticalText(cur.name || cur.label, p.x, p.y, { size: 28, maxPerCol: 1, color: BLACK, weight: 700 })}
            </g>
          );
        })}
      </g>

      {/* 7. 行星带 */}
      <g className="moira-planet-layers">
        {showTransitRing && !showAspectsMode && transitPlanets.map((item, idx) => {
          const markTheta = moiraThetaFromDegree(item.degree);
          const labelTheta = moiraThetaFromDegree(item.labelDegree);
          const p = point((rs('nowPlanets', 0) + rs('nowPlanets', 1)) / 2, labelTheta);
          const tip = `${item.label} (流年)\n度数：${dmsText(item.degree % 30)}\n${item.coordinate}：${item.degree.toFixed(2)}°`;
          const isSelected = selectedTarget?.kind === 'planet' && selectedTarget.isTransit === true && selectedTarget.id === item.id;
          const zhi = TWELVE_SIGNS[(Math.floor(norm(item.degree) / 30) + 11) % 12] || null;
          return (
            <g key={`now-planet-${item.id}-${idx}`} data-qizheng-planet={item.id} data-qizheng-transit="true">
              {isSelected && <circle className="qizheng-planet-focus-ring" cx={p.x} cy={p.y} r={20} pointerEvents="none" />}
              <circle
                className="moira-hover-zone" cx={p.x} cy={p.y} r={20}
                {...tooltipHandlers(tip)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (onSelectTarget) hideTooltip();
                  else showTooltip(tip, e);
                  onPlanetClick?.(item);
                  onSelectTarget?.({
                    kind: 'planet', id: item.id, label: item.label, fullName: item.fullName || item.label,
                    isTransit: true, degree: item.degree, coordinate: item.coordinate ?? undefined,
                    branch: zhi, speed: item.speed ?? null, motion: item.retrograde ? '逆' : '顺',
                  });
                }}
              />
              {connectorLine(markTheta, labelTheta, rs('nowPlanets', 0), rs('nowPlanets', 1), 1, { color: NOW_MARK, width: 1.25 })}
              {verticalText(item.label, p.x, p.y, { size: 32, maxPerCol: 1, color: planetDisplayColor(item), weight: 700 })}
            </g>
          );
        })}
        {showTransitRing && !showAspectsMode && !transitPlanets.length && (() => {
          const p = point((rs('nowPlanets', 0) + rs('nowPlanets', 1)) / 2, 90);
          return (
            <text className="moira-missing-label" x={p.x} y={p.y} fill={MUTED_TEXT} fontSize="13"
              textAnchor="middle" dominantBaseline="central" transform={`rotate(180 ${p.x} ${p.y})`} pointerEvents="none">
              流年星曜暂无数据
            </text>
          );
        })()}

        {birthPlanets.map((item, idx) => {
          const markTheta = moiraThetaFromDegree(item.degree);
          const labelTheta = moiraThetaFromDegree(item.labelDegree);
          const p = point((rs('birthPlanets', 0) + rs('birthPlanets', 1)) / 2, labelTheta);
          const badge = dignityBadgeChar(item.dignity || '');
          const color = planetDisplayColor(item);
          const dignityTip = item.dignity || (contractQz ? '暂无数据' : '—');
          const tip = `${item.label} (本命)\n度数：${dmsText(item.degree % 30)}\n${item.coordinate}：${item.degree.toFixed(2)}°\n庙旺：${dignityTip}`;
          const isSelected = selectedTarget?.kind === 'planet' && !selectedTarget.isTransit && (selectedTarget.id === item.id || selectedTarget.label === item.label);
          const zhi = TWELVE_SIGNS[(Math.floor(norm(item.degree) / 30) + 11) % 12] || null;
          const sIdx = stellarIndexForDegree(stars, item.degree);
          const mansionStr = sIdx >= 0 ? `${stars[sIdx].name}宿 ${norm(item.degree - norm(stars[sIdx].ra)).toFixed(1)}°` : null;
          return (
            <g key={`birth-planet-${item.id}-${idx}`} data-qizheng-planet={item.id}>
              {isSelected && <circle className="qizheng-planet-focus-ring" cx={p.x} cy={p.y} r={22} pointerEvents="none" />}
              <circle
                className="moira-hover-zone" cx={p.x} cy={p.y} r={22}
                {...tooltipHandlers(tip)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (onSelectTarget) hideTooltip();
                  else showTooltip(tip, e);
                  onPlanetClick?.(item);
                  onSelectTarget?.({
                    kind: 'planet', id: item.id, label: item.label, fullName: item.fullName || item.label,
                    isTransit: false, degree: item.degree, coordinate: item.coordinate ?? undefined,
                    branch: zhi, mansion: mansionStr, dignity: item.dignity,
                    speed: item.speed ?? null, motion: item.retrograde ? '逆' : '顺',
                  });
                }}
              />
              {connectorLine(markTheta, labelTheta, rs('birthPlanets', 0), r(8), -1, { color: BLACK, width: 1.25 })}
              {verticalText(item.label, p.x, p.y, { size: 34, maxPerCol: 1, color, weight: 700 })}
              {badge && (
                <text x={p.x + 19} y={p.y - 16} fill={DIGNITY_GOLD} fontSize={14.5} fontWeight="800"
                  textAnchor="middle" dominantBaseline="central" pointerEvents="none">
                  {badge}
                </text>
              )}
            </g>
          );
        })}

        {!showAspectsMode && selectedTarget?.kind === 'planet' && !selectedTarget.isTransit && (() => {
          const pairs = computeMoiraAspectPairs(rawChart, rootValue, params, display).filter(
            (pair) => pair.a.label === selectedTarget.label || pair.b.label === selectedTarget.label,
          );
          if (!pairs.length) return null;
          const chordR = rs('birthPlanets', 0);
          return (
            <g className="qizheng-selected-aspect-spotlight" pointerEvents="none">
              {pairs.map((pair) => {
                const a = point(chordR, moiraThetaFromDegree(pair.a.degree));
                const b = point(chordR, moiraThetaFromDegree(pair.b.degree));
                return (
                  <line key={`spot-${pair.a.id}-${pair.b.id}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                    stroke={pair.aspect.color} strokeWidth="2.2" strokeDasharray={pair.aspect.dash || undefined} opacity="0.72" />
                );
              })}
            </g>
          );
        })()}
      </g>

      {/* 8. 本命神煞 & 流年神煞 */}
      <g className="moira-star-tables">
        {godRings.map((ring) => {
          if (!Object.keys(ring.godMap).length) {
            const p = point((ring.inner + ring.outer) / 2, 90);
            return (
              <text key={`${ring.keyPrefix}-empty`} className="moira-missing-label" x={p.x} y={p.y} fill={MUTED_TEXT}
                fontSize="13" textAnchor="middle" dominantBaseline="central" transform={`rotate(180 ${p.x} ${p.y})`} pointerEvents="none">
                {ring.emptyText}
              </text>
            );
          }
          return Array.from({ length: 12 }).map((_, i) => {
            const theta = sectorTheta(i);
            const gods = (ring.godMap[TWELVE_SIGNS[i]] || []).filter((g) => !ring.hidden?.includes(g)).slice(0, ring.maxCount);
            if (!gods.length) return null;
            const godSize = godTextSize(gods.length);
            const godSteps = godColumnStep(gods.length);
            const step = gods.length <= 1 ? 0 : Math.min(godSteps.maxStep, godSteps.arc / (gods.length - 1));
            const start = theta + (step * (gods.length - 1)) / 2;
            const half = step > 0 ? step / 2 : 3;
            return (
              <g key={`${ring.keyPrefix}-${i}`}>
                <path className="moira-hover-zone" d={annularSectorPath(ring.inner, ring.outer, -30 * (i + 1), -30 * i)}
                  {...tooltipHandlers(`${TWELVE_SIGNS[i]} · ${ring.ringLabel}\n${gods.join('，')}`)} />
                {gods.map((god, gIdx) => {
                  const gtheta = gods.length <= 1 ? theta : start - gIdx * step;
                  return (
                    <g key={`${ring.godPrefix}-${i}-${gIdx}`}>
                      <path className="moira-hover-zone" d={annularSectorPath(ring.inner, ring.outer, gtheta - half, gtheta + half)}
                        {...tooltipHandlers(`${ring.prefix}${guolaoShenShaTip(god)}`)} />
                      {radialStackText(god, gtheta, ring.inner, ring.outer, { size: godSize, color: godColor(god, godCategoryMap), weight: 600 })}
                    </g>
                  );
                })}
              </g>
            );
          });
        })}
      </g>

      {/* 10. 四角标注 */}
      {showCornerCaptions && (
        <g className="moira-side-text" opacity="0.96" pointerEvents="none">
          {cornerTextBlock({
            x: -(MOIRA_WHEEL_VIEW / 2 - 20),
            y: MOIRA_WHEEL_VIEW / 2 - 152,
            anchor: 'start',
            lines: [
              params?.date ? `${String(params.date)} ${String(params.time || '')}`.trim() : (birthYear !== null ? `${birthYear}年` : ''),
              apparentSolarText(root, rawChart) ? `真太阳时：${apparentSolarText(root, rawChart)}` : '',
              lunarText(root, rawChart) ? `阴历：${lunarText(root, rawChart)}` : '',
              geoCaption(params),
              `流年：${transitYear} ${stemBranchForYear(transitYear)}`,
              currentDashaPeriod
                ? `大限：${currentDashaPeriod.palaceName || '暂无数据'} ${currentDashaPeriod.startAge}–${currentDashaPeriod.endAge} 岁`
                : (dashaRing || showGuolaoLimit ? '' : '大限：暂无数据'),
              lifeDegreeNum === null ? '命度：暂无数据' : '',
              contractMansionMissing ? `命度宿：宿度暂无数据${mansionSystem ? `（缺${mansionSystem}宿界）` : ''}` : '',
              Object.keys(birthBranchGods).length ? '' : '本命神煞：暂无数据',
              showTransitGods && !Object.keys(transitBranchGods).length ? '流年神煞：暂无数据' : '',
            ],
            size: 19, gap: 24, color: BLACK,
          })}
          {cornerTextBlock({
            x: MOIRA_WHEEL_VIEW / 2 - 20,
            y: MOIRA_WHEEL_VIEW / 2 - 138,
            anchor: 'end',
            lines: [
              Array.isArray(rawChart.fixedStarSu28) && rawChart.fixedStarSu28.length === 28
                ? (su28ModeCaption(params, rawChart) ? `静盘：${su28ModeCaption(params, rawChart)}` : '静盘：盘面实测宿表')
                : (buildContractStars(contractQz?.mansions, mansionSystem).length
                  ? `静盘：${mansionSystem || '今制'}宿界`
                  : (contractMansionKeyPresent
                    ? `静盘：宿度暂无数据${mansionSystem ? `（缺${mansionSystem}宿界）` : ''}`
                    : '静盘：未取真实宿度')),
              dashaRing ? '大限：按大限表' : showGuolaoLimit ? '大限：古度限度法' : '大限：暂无数据',
              computationMethodCaption(),
              ...riseSetLines(root),
              '七政四余 · Moira 风',
            ],
            size: 19, gap: 24, color: BLACK,
          })}
        </g>
      )}
    </>
  );
};
