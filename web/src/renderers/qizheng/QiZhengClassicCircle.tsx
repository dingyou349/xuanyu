import React from 'react';
import { MOIRA_PLANET_DEFS } from './qizhengConstants';
import { guolaoLifeCoordinates } from './qizhengFullChart';
import { moiraDisplayCoordinate, moiraDisplayPosition, moiraUsesEcliptic } from './qizhengAspects';
import type { QiZhengSelectedTarget } from './qizhengPlainGuide';
import { asBodyList, asRecord } from './qizhengRecordHelpers';
import type { QizhengChartData, QizhengParams, QizhengRecord, QizhengRootResult } from './qizhengTypes';
import {
  CLASSIC_BRANCH_LORDS,
  CLASSIC_HOUSE_NAMES,
  PLANET_COLORS,
  PLANET_SYMBOLS,
  SZ_SIGNS_HEADER,
  angularDistance,
  circlePoint,
  classicCircleSectorPath,
  classicMansionBoundaries,
  classicSignBoundaries,
  type ClassicZiGodsData,
} from './qizhengClassicWheelModel';

export interface QiZhengClassicCircleProps {
  chart: QizhengChartData | QizhengRecord;
  params?: QizhengParams | QizhengRecord;
  rootValue?: QizhengRootResult | QizhengRecord | null;
  display?: { hiddenPlanets?: string[] };
  ziGodsData: ClassicZiGodsData;
  getHouseNum: (sign: number) => number | string;
  chartNameDisplay: string;
  coordSummary: string;
  lifeMasterDisplay: string;
  selectedTarget?: QiZhengSelectedTarget | null;
  onSelectTarget?: (target: QiZhengSelectedTarget) => void;
  showTooltip: (text: string, e: React.MouseEvent | React.FocusEvent) => void;
  hideTooltip: () => void;
}

/** 圆盘保留真实星位标记；邻近星曜的文字错开并以引线连接。 */
export const QiZhengClassicCircle: React.FC<QiZhengClassicCircleProps> = ({
  chart, params, rootValue, display, ziGodsData, getHouseNum,
  chartNameDisplay, coordSummary, lifeMasterDisplay,
  selectedTarget, onSelectTarget, showTooltip, hideTooltip,
}) => {
  const mansions = classicMansionBoundaries(chart);
  const signs = classicSignBoundaries(chart, params);
  const origin = mansions.find((row) => row.name === '房')?.degree ?? 0;
  const objects = asBodyList(asRecord(chart)?.objects);
  const coordinate = moiraUsesEcliptic(chart, params) ? '黄经' : '赤经';
  const lifeId = String(asRecord(params)?.guolaoLifeMode || 'asc') === 'asc' ? 'Asc' : 'LifeMasterDeg74';
  const lifeObject = objects.find((object) => object.id === lifeId || (lifeId === 'Asc' && object.id === 'ASC'));
  const life = moiraDisplayCoordinate(lifeObject, chart, params) === coordinate ? guolaoLifeCoordinates(chart, params).display : null;

  const labelAngles: number[] = [];
  const planets = objects.flatMap((object) => {
    const label = object.id ? PLANET_SYMBOLS[object.id] : undefined;
    const position = moiraDisplayPosition(object, chart, params);
    if (!label || display?.hiddenPlanets?.includes(label) || !position || moiraDisplayCoordinate(object, chart, params) !== coordinate) return [];
    let labelDegree = position.degree;
    for (let n = 0; n < 80; n += 1) {
      const offset = n === 0 ? 0 : Math.ceil(n / 2) * 6 * (n % 2 ? 1 : -1);
      const candidate = (position.degree + offset + 360) % 360;
      if (labelAngles.every((other) => angularDistance(candidate, other) >= 5.5)) {
        labelDegree = candidate;
        break;
      }
    }
    labelAngles.push(labelDegree);
    return [{ object, label, position, labelDegree }];
  });

  const nongli = asRecord(asRecord(rootValue)?.nongli) ?? asRecord(asRecord(chart)?.nongli) ?? {};
  const bazi = asRecord(nongli.bazi) ?? {};
  const pillars = [bazi.year, bazi.month, bazi.day, bazi.time]
    .map((part) => asRecord(part)?.ganzi)
    .filter((v): v is string => typeof v === 'string' && v.length > 0)
    .join(' ');
  const pRec = asRecord(params);
  const dates = String(nongli.birth || [pRec?.date, pRec?.time].filter(Boolean).join(' ') || '暂无数据');
  const lineColor = 'var(--classic-line, var(--theme-ring-stroke))';
  const textColor = 'var(--classic-text, var(--xy-text))';
  const mutedColor = 'var(--classic-text-muted, var(--xy-text-secondary))';
  const accent = 'var(--classic-accent, var(--xy-accent))';

  return (
    <div className="xuanyu-guolao-classic-wheel">
      <svg className="classic-circle-board" viewBox="0 0 960 960" role="img" aria-label="果老星宗经典原盘圆盘">
        <circle cx={480} cy={480} r={472} fill="none" stroke="var(--qizheng-dial-bezel-stroke, var(--classic-line, var(--theme-ring-stroke)))" strokeWidth={1.1} pointerEvents="none" aria-hidden="true" />
        <circle cx={480} cy={480} r={462} fill="var(--classic-board-bg, var(--theme-wheel-bg))" stroke="var(--classic-outline, var(--classic-line, var(--theme-ring-stroke)))" strokeWidth={1.8} />
        <g fill="none" pointerEvents="none" aria-hidden="true">
          <circle cx={480} cy={480} r={246.5} strokeWidth={83} stroke="var(--qizheng-chart-natal, none)" />
          <circle cx={480} cy={480} r={352} strokeWidth={48} stroke="var(--qizheng-chart-scale, none)" />
        </g>
        {[428, 376, 328, 288, 205].map((radius) => (
          <circle key={radius} cx={480} cy={480} r={radius}
            fill={radius === 205 ? 'var(--classic-center-bg, var(--theme-center-disc))' : 'none'} stroke={lineColor} strokeWidth={1} />
        ))}
        <g className="classic-circle-signs">
          {signs.map((sign, index) => {
            const next = signs[(index + 1) % signs.length];
            const span = ((next.degree - sign.degree + 360) % 360) || 360;
            const start = circlePoint(376, sign.degree, origin);
            const end = circlePoint(462, sign.degree, origin);
            const label = circlePoint(444, (sign.degree + span / 2) % 360, origin);
            const godLabel = circlePoint(401, (sign.degree + span / 2) % 360, origin);
            const info = SZ_SIGNS_HEADER[sign.index];
            const gods = ziGodsData[info.branch];
            const godText = [...gods.taisui, ...gods.all].map((g) => String(g || '').trim()).filter(Boolean);
            const houseNumber = getHouseNum(sign.index);
            const houseName = typeof houseNumber === 'number' ? CLASSIC_HOUSE_NAMES[houseNumber - 1] || `${info.branch}宫` : `${info.branch}宫`;
            const isSelected = selectedTarget?.kind === 'palace' && selectedTarget.branch === info.branch;
            const arcStart = circlePoint(445, sign.degree, origin);
            const arcEnd = circlePoint(445, next.degree, origin);
            return (
              <g
                key={`sign-${sign.index}`}
                className={`classic-circle-sign${isSelected ? ' is-selected' : ''}`}
                data-start={sign.degree}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectTarget?.({
                    kind: 'palace', branch: info.branch, houseName,
                    houseNumber: String(houseNumber), branchLord: CLASSIC_BRANCH_LORDS[info.branch],
                  });
                }}
              >
                <path className="classic-circle-hit" d={classicCircleSectorPath(376, 462, sign.degree, span, origin)} fill="transparent" />
                {houseNumber === 1 && (
                  <path className="classic-life-arc"
                    d={`M ${arcStart.x} ${arcStart.y} A 445 445 0 ${span > 180 ? 1 : 0} 0 ${arcEnd.x} ${arcEnd.y}`}
                    fill="none" strokeWidth={28} pointerEvents="none" aria-hidden="true" />
                )}
                <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke={lineColor} pointerEvents="none" />
                <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="middle" fontSize={17} fontWeight={700} fill={info.color} pointerEvents="none">
                  {info.ci} · {info.branch} {houseNumber}
                </text>
                {godText.length > 0 && (
                  <g
                    tabIndex={0}
                    aria-label={`${info.branch}宫神煞：${godText.join('、')}`}
                    data-touch-tooltip-trigger="true"
                    onMouseEnter={(e) => showTooltip(`${info.branch}宫神煞：${godText.join('、')}`, e)}
                    onMouseLeave={hideTooltip}
                    onFocus={(e) => showTooltip(`${info.branch}宫神煞：${godText.join('、')}`, e)}
                    onBlur={hideTooltip}
                    onClick={(e) => {
                      e.stopPropagation();
                      showTooltip(`${info.branch}宫神煞：${godText.join('、')}`, e);
                      onSelectTarget?.({
                        kind: 'palace', branch: info.branch, houseName,
                        houseNumber: String(houseNumber), branchLord: CLASSIC_BRANCH_LORDS[info.branch],
                      });
                    }}
                  >
                    <title>{`${info.branch}宫神煞：${godText.join('、')}`}</title>
                    <text x={godLabel.x} y={godLabel.y} textAnchor="middle" dominantBaseline="middle" fontSize={12} fill={mutedColor}>
                      {godText.slice(0, 3).join(' ')}{godText.length > 3 ? ' …' : ''}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>
        <g className="classic-circle-mansions">
          {mansions.map((mansion, index) => {
            const next = mansions[(index + 1) % mansions.length];
            const span = ((next.degree - mansion.degree + 360) % 360) || 360;
            const start = circlePoint(288, mansion.degree, origin);
            const end = circlePoint(376, mansion.degree, origin);
            const text = circlePoint(352, (mansion.degree + span / 2) % 360, origin);
            const occupants = planets
              .filter(({ position }) => ((position.degree - mansion.degree + 360) % 360) < span)
              .map(({ label }) => label);
            const isSelected = selectedTarget?.kind === 'mansion' && selectedTarget.name === mansion.name;
            const tip = `${mansion.name}宿 · 起度 ${mansion.degree.toFixed(2)}° · 跨度 ${span.toFixed(2)}°${occupants.length ? `\n所躔星曜：${occupants.join('、')}` : ''}`;
            return (
              <g
                key={`su-${mansion.name}`}
                className={`classic-circle-mansion${isSelected ? ' is-selected' : ''}`}
                data-name={mansion.name}
                data-start={mansion.degree}
                data-touch-tooltip-trigger="true"
                onMouseEnter={(e) => showTooltip(tip, e)}
                onMouseLeave={hideTooltip}
                onClick={(e) => {
                  e.stopPropagation();
                  showTooltip(tip, e);
                  onSelectTarget?.({ kind: 'mansion', name: mansion.name, startLon: mansion.degree, span, occupants });
                }}
              >
                <path className="classic-circle-hit" d={classicCircleSectorPath(288, 376, mansion.degree, span, origin)} fill="transparent" />
                <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke={lineColor} pointerEvents="none" />
                <text x={text.x} y={text.y} textAnchor="middle" dominantBaseline="middle" fontSize={16} fontWeight={700} fill={textColor} pointerEvents="none">
                  {mansion.name}
                </text>
                <title>{tip}</title>
              </g>
            );
          })}
        </g>
        <g className="classic-circle-planets">
          {planets.map(({ object, label, position, labelDegree }, index) => {
            const actual = circlePoint(287, position.degree, origin);
            const labelPoint = circlePoint(258, labelDegree, origin);
            const def = MOIRA_PLANET_DEFS.find((d) => d.id === object.id || d.label === label);
            const host = mansions.length
              ? mansions.reduce((best, boundary) =>
                ((position.degree - boundary.degree + 360) % 360) < ((position.degree - best.degree + 360) % 360) ? boundary : best)
              : null;
            const hostText = host ? ` · ${host.name}宿 ${((position.degree - host.degree + 360) % 360).toFixed(2)}°` : ' · 宿界暂无数据';
            const branch = SZ_SIGNS_HEADER[Math.floor((((position.degree % 360) + 360) % 360) / 30)]?.branch ?? null;
            const tip = `${def?.fullName || object.name || label} · ${coordinate} ${position.degree.toFixed(2)}°${hostText}`;
            const isSelected = selectedTarget?.kind === 'planet' && !selectedTarget.isTransit && (selectedTarget.id === object.id || selectedTarget.label === label);
            return (
              <g
                key={`${object.id || label}-${index}`}
                className={`classic-circle-planet${isSelected ? ' is-selected' : ''}`}
                data-id={object.id}
                data-degree={position.degree}
                data-touch-tooltip-trigger="true"
                tabIndex={0}
                aria-label={tip}
                onMouseEnter={(e) => showTooltip(tip, e)}
                onMouseLeave={hideTooltip}
                onFocus={(e) => showTooltip(tip, e)}
                onBlur={hideTooltip}
                onClick={(e) => {
                  e.stopPropagation();
                  showTooltip(tip, e);
                  onSelectTarget?.({
                    kind: 'planet',
                    id: object.id || def?.id || label,
                    label,
                    fullName: def?.fullName || object.name || label,
                    isTransit: false,
                    degree: position.degree,
                    coordinate,
                    branch,
                    mansion: host ? `${host.name}${((position.degree - host.degree + 360) % 360).toFixed(2)}°` : null,
                    speed: typeof object.speed === 'number' ? object.speed : null,
                  });
                }}
              >
                <title>{tip}</title>
                <circle cx={labelPoint.x} cy={labelPoint.y} r={16} fill={isSelected ? 'var(--qizheng-spotlight-fill)' : 'transparent'}
                  stroke={isSelected ? 'var(--qizheng-spotlight-stroke)' : 'none'} strokeWidth={isSelected ? 2 : 0} />
                <line x1={actual.x} y1={actual.y} x2={labelPoint.x} y2={labelPoint.y} stroke={PLANET_COLORS[label] || accent} opacity={0.75} pointerEvents="none" />
                <circle cx={actual.x} cy={actual.y} r={3} fill={PLANET_COLORS[label] || accent} pointerEvents="none" />
                <text x={labelPoint.x} y={labelPoint.y} textAnchor="middle" dominantBaseline="middle" fontSize={17} fontWeight={700}
                  fill={PLANET_COLORS[label] || accent} pointerEvents="none">{label}</text>
              </g>
            );
          })}
        </g>
        {life !== null && (() => {
          const inner = circlePoint(205, life, origin);
          const outer = circlePoint(288, life, origin);
          return (
            <g className="classic-circle-life-marker" data-degree={life}>
              <title>{`命度 ${life.toFixed(2)}°`}</title>
              <line x1={inner.x} y1={inner.y} x2={outer.x} y2={outer.y} stroke={accent} strokeWidth={2} strokeDasharray="5 4" />
            </g>
          );
        })()}
        <g textAnchor="middle" fill={textColor} pointerEvents="none">
          <text x={480} y={390} fontSize={22} fontWeight={700} fill={accent}>经典 · 果老原盘</text>
          {chartNameDisplay !== '暂无数据' && <text x={480} y={418} fontSize={14} fontWeight={600}>{chartNameDisplay}</text>}
          <text x={480} y={444} fontSize={14}>{dates}</text>
          <text x={480} y={470} fontSize={14}>{pillars ? `四柱 ${pillars}` : '四柱暂无数据'}</text>
          <text x={480} y={496} fontSize={13} fill={mutedColor}>{coordSummary}</text>
          <text x={480} y={522} fontSize={14}>{life === null ? '命度暂无数据' : `命度 ${life.toFixed(2)}°`} · 命主 {lifeMasterDisplay}</text>
          <text x={480} y={548} fontSize={12} fill={mutedColor}>
            {!mansions.length ? '宿界暂无数据' : !signs.length ? '宫界暂无数据' : '二十八宿 · 十二宫'}
          </text>
          {!mansions.length && !signs.length && <text x={480} y={568} fontSize={12} fill={mutedColor}>宫界暂无数据</text>}
        </g>
      </svg>
    </div>
  );
};
