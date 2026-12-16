import React from 'react';
import {
  childAgeLimitYears,
  childLimitBranch,
  flyLimitBranches,
  smallLimitBranch,
} from './qizhengMoiraTables';
import {
  annularSectorPath,
  normDeg as norm,
  polarPoint as point,
  radialLineSvg as radialLine,
  tangentRotate,
} from './qizhengWheelCaptions';
import {
  MOIRA_WHEEL_PALETTE,
  cnDegree,
  fullStellarByName,
  limitAgeOffset,
  limitAnchor,
  limitDegreeForAge,
  limitOffsetFromLife,
  limitYearForDegree,
  moiraThetaFromDegree,
  stellarIndexForDegree,
  stemBranchForYear,
  type DashaRingModel,
  type MoiraFixedStar,
} from './qizhengMoiraWheelModel';

const { BLACK, GREEN, BLUE, RED, GOLD, MUTED_TEXT } = MOIRA_WHEEL_PALETTE;

export interface QiZhengMoiraLegacyAgeLabelsProps {
  showGuolaoLimit: boolean;
  dashaRing: DashaRingModel | null;
  showAgeRing: boolean;
  lifeDegreeNum: number | null;
  lifeLongitude: number | null;
  compactView: boolean;
  limitBirthFrac: number;
  limitChildBase: number;
  birthYear: number | null;
  limitCurrentAge: number | null;
  stars: MoiraFixedStar[];
  r11: number;
  onAgeClick?: (year: number) => void;
  tooltipHandlers: (text: string) => Record<string, unknown>;
}

export const QiZhengMoiraLegacyAgeLabels: React.FC<QiZhengMoiraLegacyAgeLabelsProps> = ({
  showGuolaoLimit,
  dashaRing,
  showAgeRing,
  lifeDegreeNum,
  lifeLongitude,
  compactView,
  limitBirthFrac,
  limitChildBase,
  birthYear,
  limitCurrentAge,
  stars,
  r11,
  onAgeClick,
  tooltipHandlers,
}) => {
  if (!showGuolaoLimit || dashaRing || !showAgeRing || lifeDegreeNum === null) return null;
  return (
    <>
      {Array.from({ length: 120 }).map((_, aIdx) => {
        const age = aIdx + 1;
        if (compactView && age !== 1 && age % 5 !== 0) return null;
        const startOff = age === 1 ? 0 : limitAgeOffset(lifeDegreeNum, age, limitBirthFrac, limitChildBase);
        const endOff = limitAgeOffset(lifeDegreeNum, age + 1, limitBirthFrac, limitChildBase);
        if (endOff >= 359.9) return null;
        const degree = norm(limitAnchor(lifeDegreeNum) - (startOff + endOff) / 2);
        const theta = moiraThetaFromDegree(degree);
        const p = point(r11 - 6.5, theta);
        const currentYear = birthYear === null ? null : birthYear + age - 1;
        const limitDegree = limitDegreeForAge(lifeDegreeNum, age, limitBirthFrac, limitChildBase);
        const starIndex = stellarIndexForDegree(stars, limitDegree);
        const star = starIndex >= 0 ? stars[starIndex] : null;
        const limitText = star
          ? `${fullStellarByName(star.name)} ${cnDegree(norm(limitDegree - star.ra))}度`
          : `${limitDegree.toFixed(2)}°`;
        const ageTip = [
          currentYear === null ? `${age} 岁（年份暂无数据）` : `${age} 岁 · ${currentYear}年 ${stemBranchForYear(currentYear)}`,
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
              x={p.x} y={p.y} fill={GREEN} fontSize="14" fontWeight="600"
              textAnchor="middle" dominantBaseline="central"
              transform={`rotate(${tangentRotate(theta)} ${p.x} ${p.y})`}
              pointerEvents="none"
            >
              {age}
            </text>
          </g>
        );
      })}
    </>
  );
};

export interface QiZhengMoiraLimitRingProps {
  showAgeRing: boolean;
  showAspectsMode: boolean;
  compactView: boolean;
  inner: number;
  outer: number;
  stars: MoiraFixedStar[];
  dashaRing: DashaRingModel | null;
  showGuolaoLimit: boolean;
  lifeDegreeNum: number | null;
  limitBirthYear: number | null;
  limitBirthFrac: number;
  limitChildBase: number;
  limitCurrentAge: number | null;
  onAgeClick?: (year: number) => void;
  tooltipHandlers: (text: string) => Record<string, unknown>;
}

export const QiZhengMoiraLimitRing: React.FC<QiZhengMoiraLimitRingProps> = ({
  showAgeRing,
  showAspectsMode,
  compactView,
  inner,
  outer,
  stars,
  dashaRing,
  showGuolaoLimit,
  lifeDegreeNum,
  limitBirthYear,
  limitBirthFrac,
  limitChildBase,
  limitCurrentAge,
  onAgeClick,
  tooltipHandlers,
}) => {
  if (!showAgeRing || outer - inner < 2) return null;
  const band = outer - inner;
  const ageLineInner = inner + band * 0.4;
  const nodes: React.ReactNode[] = [];

  stars.forEach((star, idx) => {
    const theta = moiraThetaFromDegree(star.ra);
    nodes.push(
      <g key={`limit-xiu-${idx}`}>
        {radialLine(theta, inner, outer, { color: RED, width: 1, opacity: 0.86 })}
      </g>,
    );
  });

  if (dashaRing) {
    const ageLabelStep = compactView ? Math.max(1, Math.ceil(dashaRing.ageCells / 48)) : 1;
    dashaRing.periods.forEach((period) => {
      const periodTheta = -30 * period.sector;
      nodes.push(
        <g key={`dasha-boundary-${period.index}`}>
          {radialLine(periodTheta, inner, outer, { color: BLACK, width: 1.7 })}
        </g>,
      );

      period.cells.forEach((cell, cellIdx) => {
        if (cellIdx > 0) {
          nodes.push(
            <g key={`dasha-cell-line-${period.index}-${cell.age}`}>
              {radialLine(cell.thetaStart, ageLineInner, outer, {
                color: BLACK, width: cell.age % 10 === 0 ? 1.7 : 1.05, opacity: 0.92,
              })}
            </g>,
          );
        }
        if (ageLabelStep > 1 && cell.age % ageLabelStep !== 0 && cell.age !== dashaRing.currentAge) return;
        const midTheta = (cell.thetaStart + cell.thetaEnd) / 2;
        const arcLen = Math.abs(((cell.thetaEnd - cell.thetaStart) * Math.PI) / 180) * (outer - 6.5);
        if (arcLen < 5.2) return;
        const p = point(outer - 6.5, midTheta);
        const size = Math.max(7, Math.min(14, arcLen * 0.72));
        const ageShift = dashaRing.periods[0].startAge === 0 ? 1 : 0;
        const tipLines = [
          `${cell.age} 岁${cell.year !== null ? ` · ${cell.year} 年 ${stemBranchForYear(cell.year)}` : ' · 年份暂无数据'}`,
          `${period.palaceName || '大限'} · ${period.startAge + ageShift}–${period.endAge + ageShift} 岁`,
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
              x={p.x} y={p.y}
              fill={dashaRing.currentAge === cell.age ? BLUE : GREEN}
              fontSize={size}
              fontWeight={dashaRing.currentAge === cell.age ? 700 : 600}
              textAnchor="middle" dominantBaseline="central"
              transform={`rotate(${tangentRotate(midTheta)} ${p.x} ${p.y})`}
              pointerEvents="none"
            >
              {cell.age}
            </text>
          </g>,
        );
      });

      if (period.startYear !== null) {
        const pYear = point(outer + 16, periodTheta);
        const active = dashaRing.currentIndex === period.index;
        nodes.push(
          <g
            key={`dasha-year-${period.index}`}
            {...tooltipHandlers(
              `宫界年份：${period.startYear} 年\n${period.palaceName || '大限'} · ${period.startAge}–${period.endAge} 岁${period.lord ? ` · 限主 ${period.lord}` : ''}`,
            )}
          >
            <text
              x={pYear.x} y={pYear.y} fill={active ? GOLD : BLACK} fontSize="20" fontWeight={active ? 700 : 500}
              textAnchor="middle" dominantBaseline="central"
              transform={`rotate(${tangentRotate(periodTheta)} ${pYear.x} ${pYear.y})`}
              pointerEvents="none"
            >
              {period.startYear}
            </text>
          </g>,
        );
      }
    });

    const cur = dashaRing.currentCell;
    if (cur && !showAspectsMode) {
      const midP = point((inner + outer) / 2, (cur.thetaStart + cur.thetaEnd) / 2);
      nodes.push(
        <g
          key="dasha-current-age"
          {...tooltipHandlers(`流年 ${cur.age} 岁${cur.year !== null ? ` · ${cur.year} 年 ${stemBranchForYear(cur.year)}` : ''}`)}
        >
          <circle className="moira-hover-zone" cx={midP.x} cy={midP.y} r={12} />
          <path className="moira-current-age-arc" d={annularSectorPath(inner + 1, inner + 3, cur.thetaStart, cur.thetaEnd)} fill={BLUE} stroke="none" />
        </g>,
      );
    }
  } else if (showGuolaoLimit && lifeDegreeNum !== null) {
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
              x={pYear.x} y={pYear.y} fill={BLACK} fontSize="20" fontWeight={500}
              textAnchor="middle" dominantBaseline="central"
              transform={`rotate(${tangentRotate(theta)} ${pYear.x} ${pYear.y})`}
              pointerEvents="none"
            >
              {year}
            </text>
          </g>,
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
            color: BLACK, width: age % 10 === 0 || age === 1 ? 1.7 : 1.1, opacity: 0.92,
          })}
        </g>,
      );
    }
    if (limitCurrentAge !== null && limitCurrentAge >= 1 && limitCurrentAge <= 130 && !showAspectsMode) {
      const curAge = limitCurrentAge;
      const startDeg = curAge === 1 ? limitAnchor(lifeDegreeNum) : limitDegreeForAge(lifeDegreeNum, curAge, limitBirthFrac, limitChildBase);
      const endDeg = limitDegreeForAge(lifeDegreeNum, curAge + 1, limitBirthFrac, limitChildBase);
      const thStart = moiraThetaFromDegree(startDeg);
      const thEndRaw = moiraThetaFromDegree(endDeg);
      const thEnd = thStart + ((((thEndRaw - thStart) % 360) + 540) % 360 - 180);
      nodes.push(
        <g key="legacy-current-age" {...tooltipHandlers(`流年 ${curAge} 岁`)}>
          <path className="moira-current-age-arc" d={annularSectorPath(inner + 1, inner + 3, thStart, thEnd)} fill={BLUE} stroke="none" />
        </g>,
      );
    }
  } else {
    const p = point((inner + outer) / 2, 90);
    nodes.push(
      <text
        key="limit-missing" x={p.x} y={p.y} fill={MUTED_TEXT} fontSize="15" fontWeight="500"
        textAnchor="middle" dominantBaseline="central" transform={`rotate(180 ${p.x} ${p.y})`} pointerEvents="none"
      >
        大限暂无数据
      </text>,
    );
  }

  return <g className="moira-limit-layer">{nodes}</g>;
};
