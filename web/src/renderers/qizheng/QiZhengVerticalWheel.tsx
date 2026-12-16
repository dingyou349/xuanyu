import React, { useCallback, useMemo } from 'react';
import { useWheelTooltip } from '../shared/useWheelTooltip';
import { QiZhengTooltip } from './QiZhengTooltip';
import { HOUSE_BRANCH } from './qizhengConstants';
import { resolveBranchShensha } from './qizhengMoiraTables';
import type { QiZhengSelectedTarget } from './qizhengPlainGuide';
import { asBodyList, asRecord } from './qizhengRecordHelpers';
import type { QizhengChartData, QizhengParams, QizhengRecord, QizhengRootResult } from './qizhengTypes';
import {
  VW_CX,
  VW_CY,
  VW_EARTHLY_BRANCHES,
  VW_FIVE_ELEMENTS,
  VW_R,
  VW_SIZE,
  aspectPairs,
  eclToChart,
  groupByMansion,
  vwNum,
  vwPolar,
  type VerticalWheelHouse,
  type VerticalWheelPeriod,
  type VerticalWheelPlanet,
} from './qizhengVerticalWheelModel';
import { QiZhengVerticalWheelPlanets, QiZhengVerticalWheelRings } from './QiZhengVerticalWheelRings';

export interface QiZhengVerticalWheelProps {
  pan?: QizhengRootResult | QizhengRecord | null;
  chart?: QizhengChartData | QizhengRecord | null;
  rootValue?: QizhengRootResult | QizhengRecord | null;
  params?: QizhengParams | QizhengRecord;
  selectedTarget?: QiZhengSelectedTarget | null;
  onSelectTarget?: (target: QiZhengSelectedTarget) => void;
}

export const QiZhengVerticalWheel: React.FC<QiZhengVerticalWheelProps> = ({
  pan,
  chart,
  rootValue,
  params,
  selectedTarget,
  onSelectTarget,
}) => {
  const panRec = asRecord(pan);
  const rootRec = asRecord(rootValue);
  const qz = asRecord(panRec?.qizheng) ?? asRecord(rootRec?.qizheng) ?? panRec ?? {};
  const qzChart = asRecord(qz.chart);
  const rootChart = asRecord(chart) ?? qzChart ?? asRecord(rootRec?.chart) ?? {};
  const nongli = asRecord(qz.nongli) ?? asRecord(rootRec?.nongli) ?? asRecord(rootChart.nongli) ?? {};
  const bazi = asRecord(qz.bazi) ?? asRecord(nongli.bazi) ?? {};
  const dasha = asRecord(qz.dasha) ?? {};
  const paramsRec = asRecord(params);

  const { hoverInfo, tooltipHandlers } = useWheelTooltip();

  const houses = useMemo<VerticalWheelHouse[]>(() => {
    if (Array.isArray(qz.houses) && qz.houses.length) return qz.houses as VerticalWheelHouse[];
    return Array.from({ length: 12 }, (_, i) => ({
      branch: (10 - i + 12) % 12,
      branchName: VW_EARTHLY_BRANCHES[(10 - i + 12) % 12],
      name: HOUSE_BRANCH[i] || '本命',
    }));
  }, [qz.houses]);

  const mingBranchRaw = rootChart.mingGongBranch ?? qzChart?.mingGongBranch ?? rootChart.mingGongBranchName ?? qzChart?.mingGongBranchName;
  const mingBranch = Number.isFinite(Number(mingBranchRaw)) && mingBranchRaw !== '' && mingBranchRaw !== null && mingBranchRaw !== undefined
    ? Number(mingBranchRaw)
    : (VW_EARTHLY_BRANCHES.indexOf(`${mingBranchRaw ?? ''}`.slice(-1)) >= 0
      ? VW_EARTHLY_BRANCHES.indexOf(`${mingBranchRaw}`.slice(-1))
      : null);

  const branchToHouse = useMemo(() => {
    const map = new Map<number, VerticalWheelHouse>();
    houses.forEach((h) => map.set(vwNum(h.branch, -1), h));
    return map;
  }, [houses]);

  // 仅取盘面真实黄经（缺数据即空列表）
  const planets = useMemo<VerticalWheelPlanet[]>(() => {
    const raw = asBodyList(qz.planets ?? rootChart.objects);
    return raw
      .filter((p) => Number.isFinite(Number(p.longitude ?? p.lon ?? p.ra)))
      .map((p) => {
        const name = String(p.name || (p.id ? VW_FIVE_ELEMENTS[p.id] : '') || p.id || '');
        const lon = vwNum(p.longitude ?? p.lon ?? p.ra);
        const signDeg = p.signDegree !== undefined ? vwNum(p.signDegree) : (lon % 30);
        return { ...p, name, longitude: lon, signDegree: signDeg };
      });
  }, [qz.planets, rootChart.objects]);

  const planetGroups = useMemo(() => groupByMansion(planets), [planets]);

  const periods = useMemo<VerticalWheelPeriod[]>(() => (
    Array.isArray(dasha.periods) && dasha.periods.length ? (dasha.periods as VerticalWheelPeriod[]) : []
  ), [dasha.periods]);

  const currentIndex = vwNum(dasha.currentIndex, 0);
  const currentPeriod = asRecord(dasha.current) as VerticalWheelPeriod | null;

  const branchShensha = useMemo(
    () => resolveBranchShensha(qz.shensha, rootChart.shensha, rootRec?.shensha),
    [qz.shensha, rootChart, rootRec],
  );
  const getBranchShensha = useCallback(
    (branchIndex: number) => branchShensha[VW_EARTHLY_BRANCHES[branchIndex]] || [],
    [branchShensha],
  );

  const pillars = useMemo<string[]>(() => {
    const yearObj = asRecord(bazi.year);
    const monthObj = asRecord(bazi.month);
    const dayObj = asRecord(bazi.day);
    const timeObj = asRecord(bazi.time);
    const list = [
      bazi.year_pillar || bazi.yearPillar || yearObj?.ganzi,
      bazi.month_pillar || bazi.monthPillar || monthObj?.ganzi,
      bazi.day_pillar || bazi.dayPillar || dayObj?.ganzi,
      bazi.hour_pillar || bazi.hourPillar || timeObj?.ganzi,
    ].filter((v): v is string => typeof v === 'string' && v.length > 0);
    return list.length === 4 ? list : [];
  }, [bazi]);

  const aspects = useMemo(() => aspectPairs(planets), [planets]);

  const genderVal = panRec?.gender;
  const genderChar =
    genderVal === '女' || genderVal === 0 || genderVal === 'female'
      ? '坤'
      : (genderVal === '男' || genderVal === 1 || genderVal === 'male' ? '乾' : '');
  const timeText = panRec?.dateStr
    ? `${String(panRec.dateStr)} ${String(panRec.timeStr ?? '')}`.trim()
    : (paramsRec?.date ? `${String(paramsRec.date)} ${String(paramsRec.time ?? '')}`.trim() : '');
  const tzRaw = panRec?.timezone ?? paramsRec?.timezone ?? paramsRec?.zone ?? paramsRec?.tz;
  const tzIsNum = tzRaw !== undefined && tzRaw !== null && tzRaw !== '' && Number.isFinite(Number(tzRaw));
  const tzText = tzIsNum
    ? `UTC${Number(tzRaw) >= 0 ? `+${Number(tzRaw)}` : String(tzRaw)}`
    : (typeof tzRaw === 'string' && tzRaw.trim() ? `UTC${tzRaw.trim()}` : '');
  const mingBranchName = `${String(rootChart.mingGongBranchName || (mingBranch !== null ? VW_EARTHLY_BRANCHES[mingBranch] : '') || '')}`;
  const mingDuDegreeFmt =
    rootChart.mingDuDegree !== undefined && rootChart.mingDuDegree !== null && rootChart.mingDuDegree !== '' && Number.isFinite(Number(rootChart.mingDuDegree))
      ? `${Number(rootChart.mingDuDegree).toFixed(2)}°`
      : '（度数暂无数据）';
  const limingText = `${String(rootChart.limingText || rootChart.ascendantText || (rootChart.mingDuMansion
    ? `${String(rootChart.mingDuMansion)} ${mingDuDegreeFmt}`
    : ''))}`;
  const midheavenText = `${String(rootChart.midheavenText || '')}`;
  const periodText = currentPeriod
    ? `${currentPeriod.palace_name || currentPeriod.palaceName || '行限'} ${vwNum(currentPeriod.start_age, 0)}-${vwNum(currentPeriod.end_age, 0)}岁`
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
      className="qizheng-kin-wheel qizheng-vertical-wheel"
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <svg
        viewBox={`0 0 ${VW_SIZE} ${VW_SIZE}`}
        style={{
          height: '100%',
          maxHeight: '100%',
          width: 'auto',
          maxWidth: '100%',
          aspectRatio: '1 / 1',
          borderRadius: 14,
          display: 'block',
          boxSizing: 'border-box',
        }}
        role="img"
        aria-label="坚七政圆形天象盘"
      >
        <circle cx={VW_CX} cy={VW_CY} r={472} fill="var(--qizheng-dial-inner, var(--qizheng-bg-panel))" stroke="var(--qizheng-dial-bezel-stroke, var(--qizheng-ring-stroke))" strokeWidth="1.4" className="qizheng-wheel-bg" />

        <QiZhengVerticalWheelRings
          periods={periods}
          currentIndex={currentIndex}
          getBranchShensha={getBranchShensha}
          planetGroups={planetGroups}
          branchToHouse={branchToHouse}
          mingBranch={mingBranch}
          selectedTarget={selectedTarget}
          onSelectTarget={onSelectTarget}
          tooltipHandlers={tooltipHandlers}
        />

        {/* 8. 中心中宫圆盘 */}
        <circle cx={VW_CX} cy={VW_CY} r={VW_R.center} fill="var(--qizheng-center-disc, var(--qizheng-chart-center))" stroke="var(--qizheng-division-line, var(--qizheng-chart-rule))" strokeWidth={1.4} />

        {/* 9. 星曜相位连线网格 */}
        <g className="qizheng-wheel-aspects" pointerEvents="none">
          {aspects.map((aspect, idx) => {
            const p1 = vwPolar(VW_R.center + 6, eclToChart(aspect.a.longitude));
            const p2 = vwPolar(VW_R.center + 6, eclToChart(aspect.b.longitude));
            const selectedPlanetLabel = selectedTarget?.kind === 'planet' ? selectedTarget.label : null;
            const aLabel = VW_FIVE_ELEMENTS[aspect.a.name] || aspect.a.name;
            const bLabel = VW_FIVE_ELEMENTS[aspect.b.name] || aspect.b.name;
            const isHighlighted = selectedPlanetLabel && (aLabel === selectedPlanetLabel || bLabel === selectedPlanetLabel);
            const dimmed = selectedPlanetLabel && !isHighlighted;
            return (
              <line
                key={`aspect-${idx}`}
                x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}
                stroke={aspect.color}
                strokeWidth={isHighlighted ? 2.2 : 1.05}
                opacity={dimmed ? 0.14 : isHighlighted ? 0.95 : aspect.opacity}
              />
            );
          })}
        </g>

        {/* 10. 躔度星曜 */}
        <QiZhengVerticalWheelPlanets
          planetGroups={planetGroups}
          selectedTarget={selectedTarget}
          onSelectTarget={onSelectTarget}
          tooltipHandlers={tooltipHandlers}
        />

        {/* 11. 中心中宫题注卡片 */}
        <g className="qizheng-wheel-center-text" pointerEvents="none">
          <text x={VW_CX} y={VW_CY - 58} textAnchor="middle" fill="var(--qizheng-text)" fontSize={14} fontWeight={800} fontFamily="serif">坚七政</text>
          <text x={VW_CX} y={VW_CY - 38} textAnchor="middle" fill="var(--qizheng-accent)" fontSize={11} fontWeight={600} fontFamily="serif">坚七政 · 四兽周天盘</text>
          <text x={VW_CX} y={VW_CY - 18} textAnchor="middle" fill="var(--qizheng-text-muted)" fontSize={11} fontWeight={600}>{timeText || '盘面时刻：暂无数据'}</text>
          <text x={VW_CX} y={VW_CY + 4} textAnchor="middle" fill="var(--qizheng-accent)" fontSize={11} fontWeight={800} fontFamily="serif">
            命宫 {mingBranchName || '暂无数据'} · 立命 {limingText || '暂无数据'}
          </text>
          <text x={VW_CX} y={VW_CY + 24} textAnchor="middle" fill="var(--qizheng-palace-text)" fontSize={10} fontWeight={760} fontFamily="serif">
            {`${midheavenText ? `中天 ${midheavenText} · ` : ''}${periodText || '行限：暂无数据'}`}
          </text>
          <text x={VW_CX} y={VW_CY + 43} textAnchor="middle" fill="var(--qizheng-accent)" fontSize={10} fontWeight={700} fontFamily="serif">
            {tzText || '时区暂无数据'}
          </text>
          {missingNotes.length > 0 && (
            <text x={VW_CX} y={VW_CY + 62} textAnchor="middle" fill="var(--qizheng-text-shensha)" fontSize={10} fontWeight={700} fontFamily="serif">
              {`暂无数据：${missingNotes.join('、')}`}
            </text>
          )}
        </g>

        {/* 12. 左上角四柱干支与乾/坤 */}
        <g className="qizheng-wheel-pillars" pointerEvents="none">
          {pillars.map((pillar, idx) => {
            const x = 16 + idx * 34;
            return (
              <g key={`pillar-${idx}`}>
                <text x={x} y={22} fill="var(--qizheng-text)" fontSize={14} fontWeight={800} fontFamily="serif">{pillar.slice(0, 1)}</text>
                <text x={x} y={43} fill="var(--qizheng-palace-text)" fontSize={14} fontWeight={800} fontFamily="serif">{pillar.slice(1, 2)}</text>
              </g>
            );
          })}
          {genderChar ? (
            <text x={16 + pillars.length * 34} y={34} fill="var(--qizheng-accent)" fontSize={15} fontWeight={840} fontFamily="serif">{genderChar}</text>
          ) : null}
        </g>

        {/* 13. 下方两角题注 */}
        <g className="qizheng-wheel-corner-note" pointerEvents="none">
          <text x={16} y={896} fill="var(--qizheng-text)" fontSize={13} fontWeight={800} fontFamily="serif">七政四余</text>
          <text x={16} y={916} fill="var(--qizheng-text-muted)" fontSize={10} fontWeight={680} fontFamily="serif">十二宫 · 二十八宿 · 年限</text>
          <text x={812} y={906} fill="var(--qizheng-text-muted)" fontSize={10} fontWeight={680} fontFamily="serif">立命顺逆与年限</text>
          <text x={812} y={924} fill="var(--qizheng-accent)" fontSize={11} fontWeight={800} fontFamily="serif">
            {`${genderChar ? `${genderChar}命` : '性别暂无数据'} ${currentPeriod?.lord || '限主暂无数据'}`}
          </text>
        </g>
      </svg>

      {hoverInfo && <QiZhengTooltip info={hoverInfo} />}
    </div>
  );
};
