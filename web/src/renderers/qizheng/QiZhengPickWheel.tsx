import React, { useId, useMemo } from 'react';
import { QizhengWheelDialChrome } from './qizhengWheelDialDefs';
import { useWheelTooltip } from '../shared/useWheelTooltip';
import { QiZhengTooltip } from './QiZhengTooltip';
import { MOIRA_PLANET_DEFS, TWELVE_SIGNS } from './qizhengConstants';
import { applyDeclination } from './electionCore';
import type { QiZhengSelectedTarget } from './qizhengPlainGuide';
import {
  MOIRA_COLORS,
  annularSectorPath,
  inwardRingText,
  normDeg as norm,
  pairedRadialText,
  polarPoint as point,
  radialLineSvg,
} from './qizhengWheelCaptions';
import { resolveBranchShensha } from './qizhengMoiraTables';
import { guolaoWesternCusps } from './qizhengWesternHouses';
import { asFiniteNumber, asRecord } from './qizhengRecordHelpers';
import type {
  QizhengChartData,
  QizhengDisplayConfig,
  QizhengElectionConfig,
  QizhengParams,
  QizhengRecord,
  QizhengRootResult,
} from './qizhengTypes';
import type { QizhengElectionPanData } from './useQizhengElectionPan';
import {
  PICK_BRANCHES,
  PICK_BRANCH_LORDS,
  PICK_HOUSE_LABEL,
  PICK_HOUSE_NUMBERS,
  PICK_INNER_PAIR,
  PICK_WHEEL_R,
  PICK_WHEEL_VIEW,
  buildPickBirthPlanets,
  buildPickElectionPlanets,
  buildPickZuoShanGeometry,
  eclipticTheta,
  lifeSector,
  pickStellarRing,
  resolvePickLayout,
  staticTheta,
} from './qizhengPickWheelModel';
import { QiZhengPickOuterLayers } from './QiZhengPickOuterLayers';

export { pickStellarRing };

const { ink: BLACK, green: GREEN } = MOIRA_COLORS;

const radialLine = (theta: number, inner: number, outer: number, opt: { color?: string; width?: number; opacity?: number; dash?: string } = {}) =>
  radialLineSvg(theta, inner, outer, { width: 1.15, ...opt });

function arcUprightText(text: string, radius: number, centerTheta: number, opt: { size?: number; color?: string; weight?: number | string; spacing?: number } = {}) {
  const chars = String(text || '').split('');
  const n = chars.length;
  if (!n) return null;
  const size = opt.size || 19;
  const stepDeg = ((size * (opt.spacing || 1.15)) / Math.max(1, radius)) * (180 / Math.PI);
  const dir = Math.sin((centerTheta * Math.PI) / 180) > 0 ? -1 : 1;
  return chars.map((ch, k) => {
    const t = centerTheta + dir * (k - (n - 1) / 2) * stepDeg;
    const p = point(radius, t);
    return (
      <text key={`auc-${k}`} x={p.x} y={p.y} fill={opt.color || BLACK} fontSize={size} fontWeight={opt.weight || 400}
        textAnchor="middle" dominantBaseline="central" pointerEvents="none">
        {ch}
      </text>
    );
  });
}

export interface QiZhengPickWheelProps {
  rootValue?: QizhengRootResult | QizhengRecord | null;
  chart?: QizhengChartData | QizhengRecord | null;
  params?: QizhengParams | QizhengRecord;
  election?: QizhengElectionConfig;
  electionData?: QizhengElectionPanData | QizhengRecord | null;
  transitParams?: QizhengParams | QizhengRecord;
  birthGods?: Record<string, string[]>;
  display?: QizhengDisplayConfig;
  declination?: number;
  declinationOutOfRange?: boolean;
  selectedTarget?: QiZhengSelectedTarget | null;
  onSelectTarget?: (target: QiZhengSelectedTarget) => void;
  showCornerCaptions?: boolean;
}

export const QiZhengPickWheel: React.FC<QiZhengPickWheelProps> = ({
  rootValue, chart, params, election = {}, electionData = {}, transitParams,
  birthGods, display = {}, declination, declinationOutOfRange,
  selectedTarget, onSelectTarget, showCornerCaptions = true,
}) => {
  const wheelId = useId();
  const root = asRecord(rootValue);
  const rawChart = (asRecord(chart) ?? asRecord(root?.chart) ?? asRecord(asRecord(root?.qizheng)?.chart) ?? {}) as QizhengChartData;
  const activePick = resolvePickLayout(election);
  const r = (idx: number) => (activePick.ringPos[idx] !== undefined ? activePick.ringPos[idx] : 1) * PICK_WHEEL_R;
  const ps = (name: string, side: number) => {
    const pair = activePick.slots[name];
    return pair ? r(pair[side]) : 0;
  };

  const { hoverInfo, tooltipHandlers } = useWheelTooltip();

  const rot = election.alignNorth === false ? -(Number(declination) || 0) : 0;
  const electionTheta = (azCompass: number) => {
    const shown = applyDeclination(azCompass, election.ziZheng === 'magnetic' ? 'magnetic' : 'true', Number(declination) || 0);
    return 90 + norm(shown) + rot;
  };

  const stars = useMemo(() => pickStellarRing(rawChart, electionData), [rawChart, electionData]);
  const birthPlanets = useMemo(() => buildPickBirthPlanets(rawChart, params, display.hiddenPlanets), [rawChart, params, display.hiddenPlanets]);
  const electionPlanets = useMemo(() => buildPickElectionPlanets(electionData, election, display), [electionData, election, display]);
  const magneticUnavailable = (election.alignNorth === false || election.ziZheng === 'magnetic') && asFiniteNumber(declination) === null;
  const planets = magneticUnavailable ? [] : electionPlanets;

  const houseCusps = useMemo(() => guolaoWesternCusps(electionData, String(election.hsys || 'P'), rawChart, params),
    [electionData, election.hsys, rawChart, params]);
  const showWesternGrid = display.westernHouseGrid !== false && houseCusps !== null;
  const lifeIndex = lifeSector(rawChart, params, electionData);

  const branchGods = useMemo(
    () => birthGods ?? resolveBranchShensha(rawChart.shensha, root?.shensha, asRecord(electionData)?.shensha),
    [birthGods, rawChart, root, electionData],
  );
  const hasGods = Object.keys(branchGods).length > 0;

  const { zuoShan, tip, tail, wingA, wingB, markBars } = useMemo(
    () => buildPickZuoShanGeometry(election, declination, rot, activePick, r),
    [election, declination, rot, activePick],
  );

  const ascObj = birthPlanets.find((p) => p.id === 'Asc' || p.label === '升');
  const ascLon = ascObj ? Number(ascObj.lon) : null;

  return (
    <div className="xuanyu-guolao-moira-wheel xuanyu-guolao-moira-pick-wheel">
      <svg viewBox={`${-PICK_WHEEL_VIEW / 2} ${-PICK_WHEEL_VIEW / 2} ${PICK_WHEEL_VIEW} ${PICK_WHEEL_VIEW}`} role="img" aria-label="Moira天星择日盘">
        <QizhengWheelDialChrome idPrefix={wheelId} radius={PICK_WHEEL_R} />

        <g fill="none" pointerEvents="none" aria-hidden="true">
          <circle r={(r(3) + r(4)) / 2} strokeWidth={r(4) - r(3)} stroke="var(--qizheng-chart-natal, none)" />
          {planets.length > 0 && (
            <circle r={(ps('nowPlanets', 0) + ps('nowPlanets', 1)) / 2}
              strokeWidth={ps('nowPlanets', 1) - ps('nowPlanets', 0)} stroke="var(--qizheng-chart-transit, none)" />
          )}
        </g>

        {/* 1. 同心环 */}
        <g className="moira-rings" pointerEvents="none">
          {activePick.ringPos.map((pos, idx) => {
            const major = idx === 0 || idx === 11 || idx === activePick.ringPos.length - 1;
            return (
              <circle key={`pick-ring-${idx}`} cx={0} cy={0} r={pos * PICK_WHEEL_R}
                className={major ? 'moira-ring-major' : 'moira-ring-minor'}
                fill="none" stroke="var(--moira-line)" strokeWidth={major ? 1.35 : 1.15} />
            );
          })}
        </g>

        {/* 2. 扇区边线 */}
        <g className="moira-main-divider" pointerEvents="none">
          {Array.from({ length: 12 }).map((_, i) => (
            <g key={`pick-sector-line-${i}`}>
              {showWesternGrid ? (
                <>
                  {radialLine(staticTheta(i * 30), r(0), r(1), { color: BLACK, width: 1.15 })}
                  {radialLine(staticTheta(i * 30), r(2), r(3), { color: BLACK, width: 1.15 })}
                </>
              ) : radialLine(staticTheta(i * 30), r(0), r(3), { color: BLACK, width: 1.15 })}
            </g>
          ))}
        </g>

        {/* 3. 静态内盘核心 */}
        <g className="moira-pick-static-core">
          <circle cx={0} cy={0} r={r(0)} fill="var(--moira-center-disc, var(--qizheng-chart-center))" stroke={BLACK} strokeWidth={1.2} />
          {Array.from({ length: 12 }).map((_, i) => {
            const start = i * 30;
            const end = (i + 1) * 30;
            const midTheta = staticTheta(start + 15);
            const houseSlot = (i - (lifeIndex ?? 0) + 12) % 12;
            const houseLabel = PICK_HOUSE_LABEL[houseSlot];
            const houseNum = PICK_HOUSE_NUMBERS[houseSlot];
            const pairText = PICK_INNER_PAIR[i];
            const isSelected = selectedTarget?.kind === 'palace' && selectedTarget.branch === PICK_BRANCHES[i];
            return (
              <g key={`static-core-${i}`} data-pick-branch={PICK_BRANCHES[i]}>
                {lifeIndex === i && (
                  <path className="qizheng-life-sector"
                    d={annularSectorPath(r(2), r(3), staticTheta(start), staticTheta(end))}
                    fill="none" pointerEvents="none" aria-hidden="true" />
                )}
                {isSelected && (
                  <path d={annularSectorPath(r(0), r(3), staticTheta(start), staticTheta(end))}
                    fill="var(--qizheng-spotlight-fill)" stroke="var(--qizheng-spotlight-stroke)" strokeWidth={2} pointerEvents="none" />
                )}
                <path
                  className="moira-hover-zone"
                  style={{ cursor: 'pointer' }}
                  d={annularSectorPath(r(0), r(3), staticTheta(start), staticTheta(end))}
                  {...tooltipHandlers(
                    `${PICK_BRANCHES[i]}宫 · ${houseLabel} · 同经：${pairText}`,
                    () => onSelectTarget?.({
                      kind: 'palace',
                      branch: PICK_BRANCHES[i],
                      houseName: houseLabel,
                      houseNumber: houseNum,
                      branchLord: PICK_BRANCH_LORDS[PICK_BRANCHES[i]],
                    }),
                  )}
                />
                {pairedRadialText(pairText, midTheta, r(0), r(1), { size: 20, color: BLACK, weight: 600, outerFirst: false })}
                {display.westernHouseGrid !== false && !houseCusps && inwardRingText(houseNum, (r(1) + r(2)) / 2, midTheta, { size: 19, color: GREEN, weight: 700 })}
                {arcUprightText(houseLabel, (r(2) + r(3)) / 2, midTheta, { size: 19, color: GREEN, weight: 700 })}
              </g>
            );
          })}
          {showWesternGrid && houseCusps && (
            <g className="moira-pick-western-houses">
              {houseCusps.map((cur, index) => {
                let next = houseCusps[(index + 1) % 12];
                if (next <= cur) next += 360;
                const boundary = eclipticTheta(cur);
                const middle = eclipticTheta(cur + (next - cur) / 2);
                return (
                  <g key={`pick-house-${index}`} {...tooltipHandlers(`第 ${index + 1} 宫 · 宫宽 ${(next - cur).toFixed(1)}°`)}>
                    <path className="moira-hover-zone" d={annularSectorPath(r(1), r(2), eclipticTheta(next), boundary)} />
                    {radialLine(boundary, r(1), r(2), { color: BLACK, width: 1.15 })}
                    {radialLine(boundary, r(3), r(4), { color: BLACK, width: 1.15, dash: `${(r(4) - r(3)) / 17} ${(r(4) - r(3)) / 17}` })}
                    {inwardRingText(String(index + 1), (r(1) + r(2)) / 2, middle, { size: 19, color: GREEN, weight: 700 })}
                  </g>
                );
              })}
            </g>
          )}
        </g>

        {/* 4. 静盘星曜层 */}
        <g className="moira-pick-birth-planets">
          {birthPlanets.map((p, idx) => {
            const theta = eclipticTheta(p.lon);
            const radPlanet = (r(3) + r(4)) / 2;
            const pt = point(radPlanet, theta);
            const def = MOIRA_PLANET_DEFS.find((d) => d.id === p.id || d.label === p.label);
            const branch = TWELVE_SIGNS[Math.floor(norm(p.lon) / 30)] ?? null;
            const tipText = `${def?.fullName || p.label}（本命静盘）\n${p.coordinate}：${norm(p.lon).toFixed(2)}°`;
            const isSelected =
              selectedTarget?.kind === 'planet'
              && !selectedTarget.isElectionDynamic
              && (selectedTarget.id === p.id || selectedTarget.label === p.label);
            return (
              <g
                key={`birth-pl-${idx}`}
                style={{ cursor: 'pointer' }}
                {...tooltipHandlers(tipText, () =>
                  onSelectTarget?.({
                    kind: 'planet',
                    id: p.id,
                    label: p.label,
                    fullName: def?.fullName || p.label,
                    isTransit: false,
                    degree: norm(p.lon),
                    coordinate: p.coordinate ?? undefined,
                    branch,
                  }),
                )}
              >
                <circle className="moira-hover-zone" cx={pt.x} cy={pt.y} r={16} />
                {isSelected && (
                  <circle cx={pt.x} cy={pt.y} r={18} fill="var(--qizheng-spotlight-fill)" stroke="var(--qizheng-spotlight-stroke)" strokeWidth={2.2} pointerEvents="none" />
                )}
                {radialLine(theta, r(3), r(4), { color: BLACK, width: 1.05 })}
                <text x={pt.x} y={pt.y} fill={GREEN} fontSize={22} fontWeight={isSelected ? 800 : 600}
                  textAnchor="middle" dominantBaseline="central" pointerEvents="none">
                  {p.label}
                </text>
              </g>
            );
          })}
        </g>

        <QiZhengPickOuterLayers
          stars={stars}
          planets={planets}
          election={election}
          electionData={electionData ?? {}}
          transitParams={transitParams}
          display={display}
          branchGods={branchGods}
          hasGods={hasGods}
          declination={declination}
          declinationOutOfRange={declinationOutOfRange}
          magneticUnavailable={magneticUnavailable}
          rot={rot}
          ascLon={ascLon}
          zuoShan={zuoShan}
          tip={tip}
          tail={tail}
          wingA={wingA}
          wingB={wingB}
          markBars={markBars}
          r={r}
          ps={ps}
          electionTheta={electionTheta}
          selectedTarget={selectedTarget}
          onSelectTarget={onSelectTarget}
          showCornerCaptions={showCornerCaptions}
          tooltipHandlers={tooltipHandlers}
        />
      </svg>

      {hoverInfo && <QiZhengTooltip info={hoverInfo} />}
    </div>
  );
};
