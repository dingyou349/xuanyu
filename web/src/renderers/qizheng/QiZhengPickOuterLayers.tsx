import React from 'react';
import { MOIRA_PLANET_DEFS, hsysDisplayName } from './qizhengConstants';
import { PLATE_OFFSET, applyDeclination, mountainPosition, shanColor, shanElement } from './electionCore';
import type { QiZhengSelectedTarget } from './qizhengPlainGuide';
import {
  MOIRA_COLORS,
  annularSectorPath,
  cornerTextBlock,
  normDeg as norm,
  polarPoint as point,
  radialLineSvg,
  radialStackText,
  riseSetLines,
  uprightTangentRotate,
} from './qizhengWheelCaptions';
import { asFiniteNumber, asRecord } from './qizhengRecordHelpers';
import type { QizhengDisplayConfig, QizhengElectionConfig, QizhengParams, QizhengRecord } from './qizhengTypes';
import type { QizhengElectionPanData } from './useQizhengElectionPan';
import {
  PICK_BRANCHES,
  PICK_MOUNTAINS,
  PICK_PLATE_LABELS,
  PICK_WHEEL_VIEW,
  eclipticTheta,
  pickThetaFromDegree,
  staticTheta,
  type PickElectionPlanet,
  type PickStellarItem,
} from './qizhengPickWheelModel';

const { ink: BLACK, green: GREEN, red: RED, nowMark: NOW_MARK } = MOIRA_COLORS;

const radialLine = (theta: number, inner: number, outer: number, opt: { color?: string; width?: number; opacity?: number; dash?: string } = {}) =>
  radialLineSvg(theta, inner, outer, { width: 1.15, ...opt });

export interface QiZhengPickOuterLayersProps {
  stars: PickStellarItem[];
  planets: PickElectionPlanet[];
  election: QizhengElectionConfig;
  electionData: QizhengElectionPanData | QizhengRecord;
  transitParams?: QizhengParams | QizhengRecord;
  display: QizhengDisplayConfig;
  branchGods: Record<string, string[]>;
  hasGods: boolean;
  declination?: number;
  declinationOutOfRange?: boolean;
  magneticUnavailable: boolean;
  rot: number;
  ascLon: number | null;
  zuoShan: number | null;
  tip: { x: number; y: number };
  tail: { x: number; y: number };
  wingA: { x: number; y: number };
  wingB: { x: number; y: number };
  markBars: Array<{ p1: { x: number; y: number }; p2: { x: number; y: number }; np1: { x: number; y: number }; np2: { x: number; y: number } }>;
  r: (idx: number) => number;
  ps: (name: string, side: number) => number;
  electionTheta: (azCompass: number) => number;
  selectedTarget?: QiZhengSelectedTarget | null;
  onSelectTarget?: (target: QiZhengSelectedTarget) => void;
  showCornerCaptions: boolean;
  tooltipHandlers: (text: string, onClick?: () => void) => Record<string, unknown>;
}

export const QiZhengPickOuterLayers: React.FC<QiZhengPickOuterLayersProps> = ({
  stars,
  planets,
  election,
  electionData,
  transitParams,
  display,
  branchGods,
  hasGods,
  declination,
  declinationOutOfRange,
  magneticUnavailable,
  rot,
  ascLon,
  zuoShan,
  tip,
  tail,
  wingA,
  wingB,
  markBars,
  r,
  ps,
  electionTheta,
  selectedTarget,
  onSelectTarget,
  showCornerCaptions,
  tooltipHandlers,
}) => {
  const wuxingMode = election.wuxing === 'combo' ? 'combo' : 'main';
  const plateKey = String(election.plate || 'di');
  const plateOff = PLATE_OFFSET[plateKey] !== undefined ? PLATE_OFFSET[plateKey] : 0;
  const tickBase = ps('mountainTick', 0) || ps('mountain', 0);
  const tickTop = ps('mountainTick', 1) || ps('mountain', 0) + 14;
  const charInner = ps('mountain', 0);
  const charOuter = ps('mountain', 1);
  const ed = asRecord(electionData);
  const tp = asRecord(transitParams);

  const leftLines = [
    tp?.date ? `${String(tp.date)} ${String(tp.time || '')}`.trim() : '盘面时刻：暂无数据',
    ed?.trueSolarTime ? `真太阳时：${String(ed.trueSolarTime)}` : '',
    declination === undefined ? '' : `磁偏 ${declination.toFixed(2)}°（${election.adjNorth === false ? '手动' : 'WMM'}）${declinationOutOfRange ? ' · 超模型年限' : ''}`,
  ].filter(Boolean);

  const lifeLabels: Record<string, string> = { sunrise: '日出立命', noon: '正午立命', sunset: '日落立命', custom: '自定立命' };
  const sunSpeed = asFiniteNumber(ed?.sunAzimuthSpeedDegPerMin);
  const rightLines = [
    '地心计算法',
    ...riseSetLines(electionData),
    `内盘：黄道静盘 ${lifeLabels[String(election.eleLifeMode || 'sunrise')] || '日出立命'}`,
    election.dynMode === 'quick' ? `外盘：黄道动盘 · ${hsysDisplayName(String(election.hsys || 'P'))}` : '外盘：地平动盘',
    sunSpeed !== null ? `太阳分速 ${sunSpeed.toFixed(2)}度/分` : '',
    zuoShan !== null ? `座山度数：${zuoShan.toFixed(2)}°` : '座山度数：暂无数据',
    magneticUnavailable ? '磁偏角暂无数据，暂不绘制动星' : planets.length ? '' : '择日动星：暂无数据',
    hasGods ? '' : '神煞：暂无数据',
  ].filter(Boolean);

  const captionGap = 20;

  return (
    <>
      {/* 5. 二十八宿环与宿界刻度 (Stellar Ring in r4~r6) */}
      <g className="moira-stellar-layer">
        {stars.map((cur, idx) => {
          const nxt = stars[(idx + 1) % stars.length];
          let span = Number(nxt.ra) - Number(cur.ra);
          if (span <= 0) span += 360;
          const edgeTheta = eclipticTheta(cur.ra);
          const centerTheta = eclipticTheta(Number(cur.ra) + span / 2);
          const p = point((r(4) + r(6)) / 2, centerTheta);
          const isSelected = selectedTarget?.kind === 'mansion' && selectedTarget.name === cur.name;
          return (
            <g
              key={`pick-stellar-${idx}`}
              style={{ cursor: 'pointer' }}
              {...tooltipHandlers(`${cur.name}宿\n宿宽：${span.toFixed(2)}°`, () =>
                onSelectTarget?.({ kind: 'mansion', name: cur.name, startLon: Number(cur.ra), span }),
              )}
            >
              <path className="moira-hover-zone" d={annularSectorPath(r(4), r(6), eclipticTheta(Number(cur.ra) + span), edgeTheta)} />
              {isSelected && (
                <path
                  d={annularSectorPath(r(4), r(6), eclipticTheta(Number(cur.ra) + span), edgeTheta)}
                  fill="var(--qizheng-spotlight-fill)"
                  stroke="var(--qizheng-spotlight-stroke)"
                  strokeWidth={2}
                  pointerEvents="none"
                />
              )}
              {radialLine(edgeTheta, r(4), r(6), { color: RED, width: 1.15 })}
              <text x={p.x} y={p.y} fill={BLACK} fontSize={22} fontWeight={isSelected ? 800 : 600}
                textAnchor="middle" dominantBaseline="central" pointerEvents="none">
                {cur.name}
              </text>
            </g>
          );
        })}
      </g>

      {/* 6. 二十四山环 (Mountain Rings) */}
      <g className="moira-pick-mountain-rings">
        {Array.from({ length: 360 }).map((_, d) => {
          const t = pickThetaFromDegree(d + rot);
          const isHouseLine = d % 30 === 15;
          const is5 = d % 5 === 0;
          const end = isHouseLine ? tickTop : (is5 ? tickBase + (tickTop - tickBase) * 0.62 : tickBase + (tickTop - tickBase) / 3);
          return <g key={`pick-mtick-${d}`}>{radialLine(t, tickBase, end, { color: BLACK, width: 1.15 })}</g>;
        })}

        {Array.from({ length: 24 }).map((_, i) => {
          const center = i * 15 + plateOff;
          const theta = pickThetaFromDegree(center + rot);
          const edgeTheta = pickThetaFromDegree(center - 7.5 + rot);
          const shan = PICK_MOUNTAINS[i];
          const p = point((charInner + charOuter) / 2, theta);
          const color = shanColor(shan, wuxingMode);
          const plateLabel = PICK_PLATE_LABELS[plateKey] || '地盘';
          const elem = shanElement(shan, wuxingMode);
          const occupants = planets
            .filter((pl) => mountainPosition(
              applyDeclination(pl.dynAz, election.ziZheng === 'magnetic' ? 'magnetic' : 'true', Number(declination) || 0),
              plateKey,
            ).shan === shan)
            .map((pl) => pl.label || pl.id);
          const isSelected = selectedTarget?.kind === 'mountain' && selectedTarget.shan === shan;
          const sectorD = annularSectorPath(charInner, charOuter, pickThetaFromDegree(center - 7.5 + rot), pickThetaFromDegree(center + 7.5 + rot));
          return (
            <g
              key={`mountain-${i}`}
              style={{ cursor: 'pointer' }}
              {...tooltipHandlers(
                `${shan}山（${plateLabel} · 五行属${elem}）· 罗盘方位：${norm(center).toFixed(1)}°${occupants.length ? `\n入山动星：${occupants.join('、')}` : ''}`,
                () => onSelectTarget?.({ kind: 'mountain', shan, centerDeg: norm(center), plateLabel, element: elem, occupants }),
              )}
            >
              <path className="moira-hover-zone" d={sectorD} />
              {isSelected && (
                <path d={sectorD} fill="var(--qizheng-spotlight-fill)" stroke="var(--qizheng-spotlight-stroke)" strokeWidth={2} pointerEvents="none" />
              )}
              {radialLine(edgeTheta, charInner, charOuter, { color: BLACK, width: 1.15 })}
              <text x={p.x} y={p.y} fill={color} fontSize={23} fontWeight={isSelected ? 800 : 600}
                textAnchor="middle" dominantBaseline="central" pointerEvents="none">
                {shan}
              </text>
            </g>
          );
        })}
      </g>

      {/* 7. 动盘星曜 (Election Planets: 地平上深蓝，地平下红) */}
      <g className="moira-pick-election-planets">
        {planets.map((pl) => {
          const trueTheta = electionTheta(pl.dynAz);
          const drawTheta = electionTheta(pl.drawAz);
          const radPlanet = (ps('nowPlanets', 0) + ps('nowPlanets', 1)) / 2;
          const p = point(radPlanet, drawTheta);
          const above = Number(pl.altitudeTrue) >= 0;
          const color = above ? 'var(--moira-ele-now)' : 'var(--moira-ele-below)';
          const altSign = above ? '+' : '−';
          const adjustedAz = applyDeclination(
            pl.dynAz,
            election.ziZheng === 'magnetic' ? 'magnetic' : 'true',
            Number(declination) || 0,
          );
          const mtn = mountainPosition(adjustedAz, plateKey).text;
          const def = MOIRA_PLANET_DEFS.find((d) => d.id === pl.id || d.label === pl.label);
          const tipText = `${def?.fullName || pl.label}（动盘）\n落山向：${mtn}\n方位角：${norm(adjustedAz).toFixed(1)}°\n高度：${Number(pl.altitudeTrue).toFixed(1)}° (${above ? '地平以上' : '地平以下'})`;
          const isSelected =
            selectedTarget?.kind === 'planet'
            && selectedTarget.isElectionDynamic
            && (selectedTarget.id === pl.id || selectedTarget.label === pl.label);
          return (
            <g
              key={`ele-planet-${pl.id}`}
              style={{ cursor: 'pointer' }}
              {...tooltipHandlers(tipText, () =>
                onSelectTarget?.({
                  kind: 'planet',
                  id: pl.id,
                  label: pl.label || def?.label || pl.id,
                  fullName: def?.fullName || pl.label || pl.id,
                  isElectionDynamic: true,
                  azimuth: norm(adjustedAz),
                  altitude: Number.isFinite(Number(pl.altitudeTrue)) ? Number(pl.altitudeTrue) : null,
                  mountainText: mtn,
                  degree: asFiniteNumber(pl.lonTropical),
                  coordinate: '黄经',
                  motion: pl.retrograde === true ? '逆行' : pl.retrograde === false ? '顺行' : undefined,
                }),
              )}
            >
              <circle className="moira-hover-zone" cx={p.x} cy={p.y} r={22} />
              {isSelected && (
                <circle cx={p.x} cy={p.y} r={23} fill="var(--qizheng-spotlight-fill)" stroke="var(--qizheng-spotlight-stroke)" strokeWidth={2.5} pointerEvents="none" />
              )}
              <line
                x1={point(ps('nowPlanets', 1), trueTheta).x}
                y1={point(ps('nowPlanets', 1), trueTheta).y}
                x2={point(radPlanet + 16, drawTheta).x}
                y2={point(radPlanet + 16, drawTheta).y}
                stroke={NOW_MARK}
                strokeWidth={isSelected ? 1.8 : 0.9}
                opacity={isSelected ? 1 : 0.85}
                pointerEvents="none"
              />
              <text x={p.x} y={p.y} fontSize={25} fontWeight={isSelected ? 800 : 700} fill={color}
                textAnchor="middle" dominantBaseline="central" pointerEvents="none">
                {pl.label}
              </text>
              <text x={p.x + 14} y={p.y - 10} fontSize={13} fill={color} pointerEvents="none">
                {altSign}
              </text>
            </g>
          );
        })}
      </g>

      {/* 8. 神煞环 */}
      <g className="moira-pick-god-layer">
        {hasGods && Array.from({ length: 12 }).map((_, i) => {
          const theta = staticTheta(i * 30 + 15);
          const names = (branchGods[PICK_BRANCHES[i]] || []).filter((g) => !display.hiddenGodsBirth?.includes(g));
          if (!names.length) return null;
          return (
            <g key={`pick-god-${i}`} {...tooltipHandlers(`神煞 · ${PICK_BRANCHES[i]}宫\n${names.join('，')}`)}>
              {radialStackText(names.slice(0, 8).join('·'), theta, ps('gods', 0) + 8, ps('gods', 1) - 8, {
                size: 15, color: GREEN, weight: 600, fromInner: true,
              })}
            </g>
          );
        })}
      </g>

      {/* 9. 最外圈周天方位刻度环 */}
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
            <g key={`deg-tick-${d}`} data-qizheng-tick={major ? 'major' : mid ? 'mid' : 'minor'}>
              {radialLine(theta, inner, ps('degreeTick', 1), { color: BLACK, width: 1.15 })}
              {major && (election.degreeDisplay !== 'zodiac' || d % 30 === 0) && (
                <text
                  x={p.x} y={p.y} fill={BLACK}
                  fontSize={election.degreeDisplay === 'zodiac' ? 20 : d % 90 === 0 ? 18 : 14}
                  fontWeight={election.degreeDisplay === 'zodiac' ? 600 : d % 90 === 0 ? 700 : 400}
                  textAnchor="middle" dominantBaseline="central"
                  transform={election.degreeDisplay === 'zodiac' ? undefined : `rotate(${uprightTangentRotate(theta)} ${p.x} ${p.y})`}
                  pointerEvents="none"
                >
                  {election.degreeDisplay === 'zodiac' ? PICK_BRANCHES[d / 30] : d}
                </text>
              )}
            </g>
          );
        })}
      </g>

      {/* 10. 上升红标 */}
      {ascLon !== null && (
        <g {...tooltipHandlers(`上升点：${norm(ascLon).toFixed(1)}°`)}>
          <circle className="moira-hover-zone" cx={point((r(10) + r(11)) / 2, eclipticTheta(ascLon)).x} cy={point((r(10) + r(11)) / 2, eclipticTheta(ascLon)).y} r={16} />
          {radialLine(eclipticTheta(ascLon), r(10), r(11), { color: RED, width: 2.2 })}
        </g>
      )}

      {/* 11. 座山指向箭头与双段 Mark 条 */}
      {zuoShan !== null && !magneticUnavailable && (
        <g className="moira-election-zuoshan" {...tooltipHandlers(`座山：${zuoShan.toFixed(2)}° · 箭头指向山`)}>
          <circle className="moira-hover-zone" cx={tip.x} cy={tip.y} r={20} />
          <circle className="moira-hover-zone" cx={tail.x} cy={tail.y} r={20} />
          <line x1={tail.x} y1={tail.y} x2={tip.x} y2={tip.y} stroke={RED} strokeWidth={3.2} opacity={0.92} pointerEvents="none" />
          <line x1={tip.x} y1={tip.y} x2={wingA.x} y2={wingA.y} stroke={RED} strokeWidth={3.2} pointerEvents="none" />
          <line x1={tip.x} y1={tip.y} x2={wingB.x} y2={wingB.y} stroke={RED} strokeWidth={3.2} pointerEvents="none" />
          {markBars.map((b, idx) => (
            <g key={`zs-bar-${idx}`} pointerEvents="none">
              <line x1={b.p1.x} y1={b.p1.y} x2={b.p2.x} y2={b.p2.y} stroke={RED} strokeWidth={4.2} />
              <line x1={b.np1.x} y1={b.np1.y} x2={b.np2.x} y2={b.np2.y} stroke={RED} strokeWidth={4.2} />
            </g>
          ))}
        </g>
      )}

      {/* 12. 四角题注 */}
      {showCornerCaptions && (
        <g className="moira-election-captions" opacity="0.96" pointerEvents="none">
          {cornerTextBlock({
            x: -(PICK_WHEEL_VIEW / 2 - 20),
            y: PICK_WHEEL_VIEW / 2 - 16 - Math.max(0, leftLines.length - 1) * captionGap,
            anchor: 'start', lines: leftLines, size: 16, gap: captionGap, color: BLACK,
          })}
          {cornerTextBlock({
            x: PICK_WHEEL_VIEW / 2 - 20,
            y: PICK_WHEEL_VIEW / 2 - 16 - Math.max(0, rightLines.length - 1) * captionGap,
            anchor: 'end', lines: rightLines, size: 16, gap: captionGap, color: BLACK,
          })}
        </g>
      )}
    </>
  );
};
