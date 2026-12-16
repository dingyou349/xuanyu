import { useMediaQuery } from '@/hooks/useMediaQuery';
import { RESPONSIVE_QUERIES } from '@/design/breakpoints';
import React, { useId, useMemo } from 'react';
import { QizhengWheelDialChrome } from './qizhengWheelDialDefs';
import { useWheelTooltip } from '../shared/useWheelTooltip';
import { QiZhengTooltip } from './QiZhengTooltip';
import type { QiZhengRingDensity, QiZhengSelectedTarget } from './qizhengPlainGuide';
import { guolaoLifeCoordinates } from './qizhengFullChart';
import { guolaoYearBasis } from './guolaoYearBasis';
import { guolaoWesternCusps } from './qizhengWesternHouses';
import { computeRingPositions, ringCollapsed } from './qizhengWheelLayout';
import { resolveBranchShensha } from './qizhengMoiraTables';
import { normDeg as norm, radialLineSvg as radialLine } from './qizhengWheelCaptions';
import { asFiniteNumber, asRecord } from './qizhengRecordHelpers';
import type {
  QizhengChartData,
  QizhengDisplayConfig,
  QizhengParams,
  QizhengRecord,
  QizhengRootResult,
} from './qizhengTypes';
import type { QizhengElectionPanData } from './useQizhengElectionPan';
import {
  ASPECTS_CIRCLES,
  ASPECTS_SLOTS,
  DEFAULT_SLOTS,
  MOIRA_WHEEL_PALETTE,
  MOIRA_WHEEL_R,
  MOIRA_WHEEL_VIEW,
  RING_DRAW_TYPE,
  birthYearFrom,
  buildDashaRing,
  buildFixedStars,
  cnDegree,
  fullStellarByName,
  moiraThetaFromDegree,
  stellarIndexForDegree,
  type MoiraPlanetItem,
} from './qizhengMoiraWheelModel';
import {
  buildContractHouseMap,
  buildGodCategoryMap,
  buildMoiraLifeMasters,
  buildMoiraWheelBirthPlanets,
  buildMoiraWheelTransitPlanets,
  buildOrderedTransitGods,
  resolveCurrentDashaPeriod,
  resolveMoiraLifeDegree,
} from './qizhengMoiraWheelData';
import { renderDegreeMarkBand } from './qizhengMoiraWheelSvgHelpers';
import { QiZhengMoiraLegacyAgeLabels, QiZhengMoiraLimitRing } from './QiZhengMoiraLimitRing';
import { QiZhengMoiraCenterAndHouses } from './QiZhengMoiraCenterAndHouses';
import { QiZhengMoiraPlanetsAndGods } from './QiZhengMoiraPlanetsAndGods';

const { BLACK, RED, PALE } = MOIRA_WHEEL_PALETTE;

export interface QiZhengMoiraWheelProps {
  rootValue?: QizhengRootResult | QizhengRecord | null;
  chart?: QizhengChartData | QizhengRecord | null;
  params?: QizhengParams | QizhengRecord;
  transitParams?: QizhengParams | QizhengRecord;
  transitValue?: QizhengRootResult | QizhengRecord | null;
  birthGods?: Record<string, string[]>;
  transitGods?: Record<string, string[]>;
  electionData?: QizhengElectionPanData | QizhengRecord | null;
  mansionSystem?: string | null;
  display?: QizhengDisplayConfig & { limitChildBase?: number };
  onAgeClick?: (year: number) => void;
  onPlanetClick?: (planet: MoiraPlanetItem) => void;
  ringDensity?: QiZhengRingDensity;
  selectedTarget?: QiZhengSelectedTarget | null;
  onSelectTarget?: (target: QiZhengSelectedTarget) => void;
  showCornerCaptions?: boolean;
}

export const QiZhengMoiraWheel: React.FC<QiZhengMoiraWheelProps> = ({
  rootValue, chart, params, transitParams, transitValue, birthGods, transitGods,
  electionData, mansionSystem, display = {}, onAgeClick, onPlanetClick,
  ringDensity = 'full', selectedTarget = null, onSelectTarget, showCornerCaptions = true,
}) => {
  const wheelId = useId();
  const root = asRecord(rootValue) ?? {};
  const contractQz = asRecord(root.qizheng);
  const rawChart = (asRecord(chart) ?? asRecord(root.chart) ?? asRecord(contractQz?.chart) ?? {}) as QizhengChartData;
  const pRec = asRecord(params);
  const tpRec = asRecord(transitParams);
  const tvRec = asRecord(transitValue);

  const { hoverInfo, showTooltip, hideTooltip, tooltipHandlers } = useWheelTooltip();
  const compactView = useMediaQuery(RESPONSIVE_QUERIES.qizhengDense, false, { widthFallback: true });

  const showAspectsMode = display.showAspects === true;
  const showBirthGods = ringDensity !== 'clean' && display.birthGods !== false;
  const showTransitRing = display.transitRing !== false;
  const showTransitGods = ringDensity === 'full' && showTransitRing;
  const showAgeRing = display.ageRing !== false;
  const limitChildBase = Number(pRec?.limitChildBase ?? display.limitChildBase) === 10 ? 10 : 9;
  const limitYearBoundary = String(pRec?.limitYearBoundary || display.limitYearBoundary || 'gregorian');

  const moiraMode = showAspectsMode ? 'aspects' : showTransitRing ? 'full' : 'half';
  const activeSlots = showAspectsMode ? ASPECTS_SLOTS : DEFAULT_SLOTS;
  const activeRingPos = useMemo(
    () =>
      computeRingPositions(
        { nowPlanets: showTransitRing, birthGods: showBirthGods, transitGods: showTransitGods, ageRing: showAgeRing },
        moiraMode,
      ),
    [showTransitRing, showBirthGods, showTransitGods, showAgeRing, moiraMode],
  );

  const r = (idx: number) => (activeRingPos[idx] !== undefined ? activeRingPos[idx] : 1) * MOIRA_WHEEL_R;
  const rs = (name: string, side: number) => r((activeSlots[name] || [0, 0])[side]);
  const birthGodInner = showAspectsMode ? rs('godsInner', 0) + 14 : r(showTransitGods ? 9 : 8);
  const birthGodOuter = rs('godsOuter', 1) - (showAspectsMode ? 12 : 0);

  const westernCusps = useMemo(() => {
    if (showAspectsMode || ringDensity === 'clean' || display.westernHouseGrid === false) return null;
    return guolaoWesternCusps(electionData, String(pRec?.hsys || 'P'), rawChart, params);
  }, [showAspectsMode, ringDensity, display.westernHouseGrid, electionData, pRec?.hsys, rawChart, params]);

  const contractHouseList = Array.isArray(contractQz?.houses) ? contractQz.houses : null;
  const isFullGuolao = root.guolaoSource === 'full-astrology';
  const birthBasis = useMemo(() => {
    if (Number(pRec?.ad) === -1 || String(pRec?.date || '').startsWith('-')) return null;
    return guolaoYearBasis(pRec || {}, rawChart, limitYearBoundary);
  }, [pRec?.ad, pRec?.date, pRec?.time, pRec?.zone, rawChart, limitYearBoundary]);
  const transitBasis = useMemo(
    () => guolaoYearBasis({ ...(tpRec ?? {}), zone: tpRec?.zone ?? pRec?.zone }, {}, limitYearBoundary),
    [tpRec?.date, tpRec?.time, tpRec?.zone, pRec?.zone, limitYearBoundary],
  );

  const stars = useMemo(
    () => buildFixedStars(rawChart, contractQz?.mansions, !!contractQz, mansionSystem),
    [rawChart, contractQz, mansionSystem],
  );
  const contractMansionKeyPresent = !!contractQz && Object.prototype.hasOwnProperty.call(contractQz, 'mansions');
  const contractMansionMissing = contractMansionKeyPresent && stars.length === 0;

  const lifeDegreeNum = useMemo(
    () => resolveMoiraLifeDegree(rawChart, root, contractQz, stars, params),
    [rawChart, root, contractQz, stars, params],
  );
  const lifeTheta = lifeDegreeNum === null ? null : moiraThetaFromDegree(lifeDegreeNum);
  const lifeLongitude = isFullGuolao ? guolaoLifeCoordinates(rawChart, params).longitude : lifeDegreeNum;
  const lifeStarsIdx = lifeDegreeNum === null ? -1 : stellarIndexForDegree(stars, lifeDegreeNum);
  const lifeXiuName = lifeStarsIdx >= 0 ? stars[lifeStarsIdx].name : '';
  const rootChartRec = asRecord(root.chart);
  const lifeXiuFull = contractMansionMissing
    ? ''
    : (lifeXiuName ? fullStellarByName(lifeXiuName) : '') ||
      String(rawChart.mingDuMansion || rootChartRec?.mingDuMansion || '');
  const lifeDegInto =
    lifeStarsIdx >= 0 && lifeDegreeNum !== null
      ? norm(lifeDegreeNum - norm(stars[lifeStarsIdx].ra))
      : contractMansionMissing
        ? null
        : asFiniteNumber(rawChart.mingDuDegree ?? rootChartRec?.mingDuDegree);
  const lifeDegStr = lifeDegInto === null ? '' : cnDegree(lifeDegInto) + '度';

  const birthYear = birthYearFrom(root, rawChart, params);
  const transitYear =
    (tpRec?.date ? birthYearFrom({ params: tpRec }, null, null) : birthYear) ?? new Date().getFullYear();

  const birthBranchGods = useMemo(
    () =>
      birthGods ??
      resolveBranchShensha(
        rawChart.shensha,
        root.shensha,
        asRecord(rawChart.qizheng)?.shensha,
        contractQz?.shensha,
        rawChart.nongli,
      ),
    [birthGods, rawChart, root, contractQz],
  );
  const transitBranchGods = useMemo(
    () => buildOrderedTransitGods(transitGods, tvRec, contractQz),
    [transitGods, tvRec, contractQz],
  );
  const godCategoryMap = useMemo(() => buildGodCategoryMap(contractQz), [contractQz]);
  const contractHouseMap = useMemo(
    () => buildContractHouseMap(contractHouseList, contractQz),
    [contractHouseList, contractQz],
  );
  const dashaRing = useMemo(
    () => (isFullGuolao ? null : buildDashaRing(contractQz?.dasha, contractHouseList, birthYear)),
    [contractQz, contractHouseList, birthYear, isFullGuolao],
  );

  const showGuolaoLimit =
    (!contractQz || isFullGuolao) && lifeDegreeNum !== null && (!isFullGuolao || birthBasis !== null);
  const limitBirthFrac = birthBasis?.frac ?? 0;
  const limitBirthYear = birthBasis?.year ?? birthYear;
  const limitCurrentAge =
    limitBirthYear === null ? null : (transitBasis?.year ?? transitYear) - limitBirthYear + 1;

  const currentDashaPeriod = useMemo(
    () =>
      resolveCurrentDashaPeriod(
        dashaRing,
        showGuolaoLimit,
        lifeDegreeNum,
        limitCurrentAge,
        limitBirthFrac,
        limitChildBase,
      ),
    [dashaRing, showGuolaoLimit, lifeDegreeNum, limitCurrentAge, limitBirthFrac, limitChildBase],
  );

  const lifeMasters = useMemo(
    () => buildMoiraLifeMasters(rawChart, contractQz, birthYear, lifeXiuName, contractHouseList),
    [rawChart, contractQz, birthYear, lifeXiuName, contractHouseList],
  );
  const birthPlanets = useMemo(
    () => buildMoiraWheelBirthPlanets(rawChart, rootValue, display.hiddenPlanets, contractQz, params),
    [rawChart, rootValue, display.hiddenPlanets, contractQz, params],
  );
  const transitPlanets = useMemo(
    () => buildMoiraWheelTransitPlanets(tvRec, contractQz, display.hiddenPlanets, rawChart, params),
    [tvRec, contractQz, display.hiddenPlanets, rawChart, params],
  );

  return (
    <div className="xuanyu-guolao-moira-wheel">
      <svg
        viewBox={`${-MOIRA_WHEEL_VIEW / 2} ${-MOIRA_WHEEL_VIEW / 2} ${MOIRA_WHEEL_VIEW} ${MOIRA_WHEEL_VIEW}`}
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
        <QizhengWheelDialChrome idPrefix={wheelId} radius={MOIRA_WHEEL_R} />

        <g fill="none" pointerEvents="none" aria-hidden="true">
          <circle
            r={(rs('stellarNames', 0) + rs('stellarNames', 1)) / 2}
            strokeWidth={rs('stellarNames', 1) - rs('stellarNames', 0)}
            stroke="var(--qizheng-chart-scale, none)"
          />
          <circle
            r={(rs('birthPlanets', 0) + rs('birthPlanets', 1)) / 2}
            strokeWidth={rs('birthPlanets', 1) - rs('birthPlanets', 0)}
            stroke="var(--qizheng-chart-natal, none)"
          />
          {showTransitRing && !showAspectsMode && transitPlanets.length > 0 && (
            <circle
              r={(rs('nowPlanets', 0) + rs('nowPlanets', 1)) / 2}
              strokeWidth={rs('nowPlanets', 1) - rs('nowPlanets', 0)}
              stroke="var(--qizheng-chart-transit, none)"
            />
          )}
          {showAgeRing && !showAspectsMode && (
            <circle r={(r(10) + r(11)) / 2} strokeWidth={r(11) - r(10)} stroke="var(--qizheng-chart-transit, none)" />
          )}
        </g>

        <g className="moira-pale-guides" pointerEvents="none">
          {Array.from({ length: 24 }).map((_, idx) => (
            <g key={`guide-${idx}`}>{radialLine(-15 * idx, r(8), r(10), { color: PALE, width: 0.55, opacity: 0.18 })}</g>
          ))}
        </g>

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
                r={pos * MOIRA_WHEEL_R}
                className={major ? 'moira-ring-major' : 'moira-ring-minor'}
                fill="none"
                stroke="var(--moira-line)"
                strokeWidth={major ? 1.35 : 1.15}
              />
            );
          })}
        </g>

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

        <g className="moira-degree-ticks">
          {showAspectsMode
            ? renderDegreeMarkBand(rs('stellarTickUp', 0), rs('stellarTickUp', 1), 'aspects-stellar-up', {
                mutedMajor: true,
                anchor: 'inner',
              })
            : [
                ...renderDegreeMarkBand(r(4), r(5), 'full-stellar-up', { mutedMajor: true, anchor: 'inner' }),
                ...renderDegreeMarkBand(r(6), r(7), 'full-stellar-down', { mutedMajor: true }),
              ]}
          <QiZhengMoiraLegacyAgeLabels
            showGuolaoLimit={showGuolaoLimit}
            dashaRing={dashaRing}
            showAgeRing={showAgeRing}
            lifeDegreeNum={lifeDegreeNum}
            lifeLongitude={lifeLongitude}
            compactView={compactView}
            limitBirthFrac={limitBirthFrac}
            limitChildBase={limitChildBase}
            birthYear={birthYear}
            limitCurrentAge={limitCurrentAge}
            stars={stars}
            r11={r(11)}
            onAgeClick={onAgeClick}
            tooltipHandlers={tooltipHandlers}
          />
          {lifeTheta !== null && (
            <g className="moira-life-degree-marker" pointerEvents="none">
              {rs('stellarTickUp', 1) - rs('stellarTickUp', 0) > 0.5 &&
                radialLine(lifeTheta, rs('stellarTickUp', 0), rs('stellarTickUp', 1), { color: RED, width: 4.5 })}
              {!showAspectsMode &&
                rs('stellarTickDown', 1) - rs('stellarTickDown', 0) > 0.5 &&
                radialLine(lifeTheta, rs('stellarTickDown', 0), rs('stellarTickDown', 1), { color: RED, width: 4.5 })}
              {radialLine(lifeTheta, r(10), r(11), { color: RED, width: 4.5 })}
            </g>
          )}
        </g>

        <QiZhengMoiraCenterAndHouses
          wheelId={wheelId}
          showAspectsMode={showAspectsMode}
          r0={r(0)}
          rs={rs}
          contractHouseMap={contractHouseMap}
          lifeDegreeNum={lifeDegreeNum}
          westernCusps={westernCusps}
          birthPlanets={birthPlanets}
          rawChart={rawChart}
          rootValue={rootValue}
          params={params}
          display={display}
          mansionSystem={mansionSystem}
          lifeXiuFull={lifeXiuFull}
          lifeDegStr={lifeDegStr}
          lifeMasters={lifeMasters}
          currentDashaPeriod={currentDashaPeriod}
          selectedTarget={selectedTarget}
          onSelectTarget={onSelectTarget}
          showTooltip={showTooltip}
          hideTooltip={hideTooltip}
          tooltipHandlers={tooltipHandlers}
        />

        <QiZhengMoiraPlanetsAndGods
          stars={stars}
          transitPlanets={transitPlanets}
          birthPlanets={birthPlanets}
          showAspectsMode={showAspectsMode}
          showTransitRing={showTransitRing}
          showTransitGods={showTransitGods}
          showBirthGods={showBirthGods}
          birthGodInner={birthGodInner}
          birthGodOuter={birthGodOuter}
          r={r}
          rs={rs}
          rawChart={rawChart}
          root={root}
          rootValue={rootValue}
          contractQz={contractQz}
          contractMansionKeyPresent={contractMansionKeyPresent}
          contractMansionMissing={contractMansionMissing}
          mansionSystem={mansionSystem}
          params={params}
          display={display}
          birthYear={birthYear}
          transitYear={transitYear}
          lifeDegreeNum={lifeDegreeNum}
          dashaRing={dashaRing}
          showGuolaoLimit={showGuolaoLimit}
          currentDashaPeriod={currentDashaPeriod}
          birthBranchGods={birthBranchGods}
          transitBranchGods={transitBranchGods}
          godCategoryMap={godCategoryMap}
          selectedTarget={selectedTarget}
          onSelectTarget={onSelectTarget}
          onPlanetClick={onPlanetClick}
          showCornerCaptions={showCornerCaptions}
          showTooltip={showTooltip}
          hideTooltip={hideTooltip}
          tooltipHandlers={tooltipHandlers}
        />

        <QiZhengMoiraLimitRing
          showAgeRing={showAgeRing}
          showAspectsMode={showAspectsMode}
          compactView={compactView}
          inner={r(10)}
          outer={r(11)}
          stars={stars}
          dashaRing={dashaRing}
          showGuolaoLimit={showGuolaoLimit}
          lifeDegreeNum={lifeDegreeNum}
          limitBirthYear={limitBirthYear}
          limitBirthFrac={limitBirthFrac}
          limitChildBase={limitChildBase}
          limitCurrentAge={limitCurrentAge}
          onAgeClick={onAgeClick}
          tooltipHandlers={tooltipHandlers}
        />
      </svg>

      {hoverInfo && <QiZhengTooltip info={hoverInfo} />}
    </div>
  );
};
