import React, { useCallback, useMemo } from 'react';
import { useWheelTooltip } from '../shared/useWheelTooltip';
import { QiZhengTooltip } from './QiZhengTooltip';
import { MOIRA_PLANET_DEFS } from './qizhengConstants';
import { deriveGuolaoMasters } from './qizhengMoiraTables';
import { guolaoLifeCoordinates } from './qizhengFullChart';
import { moiraDisplayCoordinate, moiraDisplayPosition, moiraUsesEcliptic } from './qizhengAspects';
import type { QiZhengSelectedTarget } from './qizhengPlainGuide';
import { asBodyList, asRecord } from './qizhengRecordHelpers';
import type { QizhengBody, QizhengChartData, QizhengParams, QizhengRecord, QizhengRootResult } from './qizhengTypes';
import {
  CLASSIC_BRANCH_LORDS,
  CLASSIC_H,
  CLASSIC_HOUSE_NAMES,
  CLASSIC_MARGIN,
  CLASSIC_SU28_OFFSET,
  CLASSIC_W,
  PLANET_COLORS,
  PLANET_SYMBOLS,
  SU28_NAMES,
  SZ_SIGNS_HEADER,
  buildClassicMansionGeometries,
  buildClassicSquareHousePolygons,
  classicMansionBoundaries,
  formatClassicCoord,
  splitDeg,
  type ClassicZiGodsData,
} from './qizhengClassicWheelModel';
import { QiZhengClassicCircle } from './QiZhengClassicCircle';

export interface QiZhengClassicWheelProps {
  chart?: QizhengChartData | QizhengRecord | null;
  rootValue?: QizhengRootResult | QizhengRecord | null;
  params?: QizhengParams | QizhengRecord;
  chartName?: string;
  display?: { hiddenPlanets?: string[] };
  selectedTarget?: QiZhengSelectedTarget | null;
  onSelectTarget?: (target: QiZhengSelectedTarget) => void;
}

function unwrapParam(val: unknown): unknown {
  const rec = asRecord(val);
  return rec && 'value' in rec ? rec.value : val;
}

export const QiZhengClassicWheel: React.FC<QiZhengClassicWheelProps> = ({
  chart,
  rootValue,
  params,
  chartName,
  display,
  selectedTarget,
  onSelectTarget,
}) => {
  const rootRec = asRecord(rootValue);
  const qzChart = (asRecord(chart) ?? asRecord(rootRec?.chart) ?? {}) as QizhengChartData;
  const pRec = asRecord(params);
  const { hoverInfo, showTooltip, hideTooltip } = useWheelTooltip();

  const W = CLASSIC_W;
  const H = CLASSIC_H;
  const MARGIN = CLASSIC_MARGIN;
  const realW = W - MARGIN * 2;
  const realH = H - MARGIN * 2;
  const su28Offset = CLASSIC_SU28_OFFSET;
  const su28OffsetY = CLASSIC_SU28_OFFSET;
  const su28X = MARGIN + su28Offset;
  const su28Y = MARGIN + su28OffsetY;
  const su28W = realW - su28Offset * 2;
  const su28H = realH - su28OffsetY * 2;
  const houseW = su28W / 3;
  const houseH = su28H / 3;

  const ascSignIndex = useMemo(() => {
    const mode = String(pRec?.guolaoLifeMode || 'asc');
    const raw = Array.isArray(qzChart.objects)
      ? guolaoLifeCoordinates(qzChart, params).longitude
      : mode === 'asc' ? qzChart.ascendant : qzChart.liming;
    if (raw === null || raw === undefined || raw === '' || !Number.isFinite(Number(raw))) return null;
    const lon = ((Number(raw) % 360) + 360) % 360;
    return Math.floor(lon / 30);
  }, [qzChart, params, pRec?.guolaoLifeMode]);

  const getHouseNum = useCallback((signIdx: number) => (
    ascSignIndex === null ? '—' : ((signIdx - ascSignIndex + 12) % 12) + 1
  ), [ascSignIndex]);

  const mansionBoundaries = useMemo(() => classicMansionBoundaries(qzChart), [qzChart]);
  const mansionPlanets = useMemo(() => {
    const map: Record<string, QizhengBody[]> = {};
    SU28_NAMES.forEach((n) => { map[n] = []; });
    const objs = asBodyList(qzChart.objects);
    objs.forEach((o) => {
      const label = o.id ? PLANET_SYMBOLS[o.id] : undefined;
      if (!label || display?.hiddenPlanets?.includes(label)) return;
      const selectedCoordinate = moiraUsesEcliptic(qzChart, params) ? '黄经' : '赤经';
      const position = moiraDisplayCoordinate(o, qzChart, params) === selectedCoordinate ? moiraDisplayPosition(o, qzChart, params) : null;
      const host = position && mansionBoundaries.length
        ? mansionBoundaries.reduce((best, boundary) =>
          ((position.degree - boundary.degree + 360) % 360) < ((position.degree - best.degree + 360) % 360) ? boundary : best)
        : null;
      const suName = host?.name || String(o.su28 || o.suName || '');
      if (map[suName]) map[suName].push(o);
    });
    return map;
  }, [qzChart, params, mansionBoundaries, display?.hiddenPlanets]);

  const nongli = asRecord(rootRec?.nongli) ?? asRecord(qzChart.nongli) ?? {};
  const bazi = asRecord(nongli.bazi) ?? {};
  const zone = String(unwrapParam(pRec?.zone) ?? '暂无数据');
  const lonRaw = unwrapParam(pRec?.lon) ?? pRec?.longitude;
  const latRaw = unwrapParam(pRec?.lat) ?? pRec?.latitude;
  const lon = formatClassicCoord(lonRaw, 'E', 'W');
  const lat = formatClassicCoord(latRaw, 'N', 'S');
  const name = String(chartName || unwrapParam(pRec?.name) || rootRec?.name || '暂无数据');
  const birthStr = typeof nongli.birth === 'string' ? nongli.birth : '';
  const solarDate = String(rootRec?.solarDate || birthStr.split(' ')[0] || pRec?.date || '暂无数据');
  const solarTime = String(rootRec?.solarTime || birthStr.split(' ')[1] || pRec?.time || '暂无数据');
  const leap = nongli.leap ? '闰' : '';
  const nongliTimeStr = typeof nongli.time === 'string' ? nongli.time.slice(1) : '';
  const nongliStr = nongli.year ? `${String(nongli.year)}年${leap}${String(nongli.month || '')}${String(nongli.day || '')}${nongliTimeStr}时` : '暂无数据';
  const yGz = asRecord(bazi.year)?.ganzi;
  const mGz = asRecord(bazi.month)?.ganzi;
  const dGz = asRecord(bazi.day)?.ganzi;
  const tGz = asRecord(bazi.time)?.ganzi;
  const baziStr = yGz ? `${String(yGz)},${String(mGz || '')},${String(dGz || '')},${String(tGz || '')}时` : '暂无数据';

  const derivedClassicMasters = useMemo(() => {
    const lifeZi = ascSignIndex !== null ? SZ_SIGNS_HEADER[ascSignIndex]?.branch : '';
    const yearStem = String(yGz || '').slice(0, 1);
    return deriveGuolaoMasters(
      lifeZi ? { zi: lifeZi } : null,
      null,
      String(qzChart.mingDuMansion || '').slice(0, 1),
      yearStem,
    );
  }, [ascSignIndex, yGz, qzChart.mingDuMansion]);

  const lifeMasterDisplay = String(qzChart.lifeMaster || derivedClassicMasters.lifeMaster || '暂无数据');
  const mingDuDegreeDisplay = (() => {
    const raw = qzChart.mingDuDegree;
    if (raw === undefined || raw === null || raw === '') return '';
    const n = Number(raw);
    return Number.isFinite(n) ? ` ${n.toFixed(2)}°` : ` ${String(raw)}°`;
  })();

  const ziGodsData = useMemo<ClassicZiGodsData>(() => {
    const raw = asRecord(asRecord(bazi.guolaoGods)?.ziGods) ?? {};
    const result: ClassicZiGodsData = {};
    SZ_SIGNS_HEADER.forEach((s) => {
      const branch = s.branch;
      const entry = asRecord(raw[branch]);
      if (entry) {
        const asStrs = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x ?? '')) : []);
        const taisui = asStrs(entry.taisuiGods);
        const all = [...asStrs(entry.goodGods), ...asStrs(entry.neutralGods), ...asStrs(entry.badGods)];
        result[branch] = { taisui, all };
      } else {
        result[branch] = { taisui: [], all: [] };
      }
    });
    return result;
  }, [bazi]);

  const hasRealGods = Object.values(ziGodsData).some((g) => g.taisui.length > 0 || g.all.length > 0);

  const formatMansionStar = useCallback((pnt: QizhengBody, suName: string) => {
    const label = (pnt.id ? PLANET_SYMBOLS[pnt.id] : undefined) || pnt.label || pnt.name || pnt.id || '';
    const selectedCoordinate = moiraUsesEcliptic(qzChart, params) ? '黄经' : '赤经';
    const position = moiraDisplayCoordinate(pnt, qzChart, params) === selectedCoordinate ? moiraDisplayPosition(pnt, qzChart, params) : null;
    const boundary = mansionBoundaries.find((item) => item.name === suName);
    const suDeg = position && boundary ? (position.degree - boundary.degree + 360) % 360 : null;
    const [deg, min] = suDeg === null ? [0, 0] : splitDeg(suDeg);
    const isRetrograde = (position?.speed !== null && position?.speed !== undefined && position.speed < 0) || Boolean(pnt.retrograde);
    return {
      label,
      text: suDeg === null ? `${label} 宿度暂无数据` : `${label} ${String(deg).padStart(2, '0')}°${suName}${String(min).padStart(2, '0')}'${isRetrograde ? ' 逆' : ''}`,
      color: PLANET_COLORS[label] || 'var(--classic-text, var(--xy-text))',
      pnt,
    };
  }, [qzChart, params, mansionBoundaries]);

  const mansionGeometries = useMemo(() => buildClassicMansionGeometries(su28X, su28Y, houseW, houseH), [su28X, su28Y, houseW, houseH]);
  const centerBox = useMemo(() => ({ x: su28X + houseW, y: su28Y + houseH, w: houseW, h: houseH }), [su28X, su28Y, houseW, houseH]);

  if (unwrapParam(pRec?.classicShape) === 'circle') {
    const coordSummary = lon === '暂无数据' && lat === '暂无数据' ? '经纬暂无数据' : `${lon} · ${lat}`;
    return (
      <>
        <QiZhengClassicCircle
          chart={qzChart} params={params} rootValue={rootValue} display={display} ziGodsData={ziGodsData}
          getHouseNum={getHouseNum} chartNameDisplay={name} coordSummary={coordSummary} lifeMasterDisplay={lifeMasterDisplay}
          selectedTarget={selectedTarget} onSelectTarget={onSelectTarget} showTooltip={showTooltip} hideTooltip={hideTooltip}
        />
        {hoverInfo && <QiZhengTooltip info={hoverInfo} />}
      </>
    );
  }

  const squareHousePolygons = buildClassicSquareHousePolygons(su28X, su28Y, su28W, su28H, houseW, houseH);
  const headerSpecs: Array<{ signIdx: number; x: number; y: number; vertical?: boolean }> = [
    { signIdx: 5, x: su28X + houseW / 2, y: MARGIN + 22 },
    { signIdx: 4, x: su28X + 1.5 * houseW, y: MARGIN + 22 },
    { signIdx: 3, x: su28X + 2.5 * houseW, y: MARGIN + 22 },
    { signIdx: 2, x: W - MARGIN - 18, y: su28Y + houseH / 2, vertical: true },
    { signIdx: 1, x: W - MARGIN - 18, y: su28Y + 1.5 * houseH, vertical: true },
    { signIdx: 0, x: W - MARGIN - 18, y: su28Y + 2.5 * houseH, vertical: true },
    { signIdx: 11, x: su28X + 2.5 * houseW, y: H - MARGIN - 12 },
    { signIdx: 10, x: su28X + 1.5 * houseW, y: H - MARGIN - 12 },
    { signIdx: 9, x: su28X + houseW / 2, y: H - MARGIN - 12 },
    { signIdx: 8, x: MARGIN + 18, y: su28Y + 2.5 * houseH, vertical: true },
    { signIdx: 7, x: MARGIN + 18, y: su28Y + 1.5 * houseH, vertical: true },
    { signIdx: 6, x: MARGIN + 18, y: su28Y + houseH / 2, vertical: true },
  ];
  const godSpecs: Array<{ branch: string; x1: number; y1: number; x2: number; y2: number; vertical?: boolean }> = [
    { branch: '巳', x1: su28X + 10, y1: MARGIN + 48, x2: su28X + 10, y2: MARGIN + 68 },
    { branch: '午', x1: su28X + houseW + 10, y1: MARGIN + 48, x2: su28X + houseW + 10, y2: MARGIN + 68 },
    { branch: '未', x1: su28X + 2 * houseW + 10, y1: MARGIN + 48, x2: su28X + 2 * houseW + 10, y2: MARGIN + 68 },
    { branch: '申', x1: W - su28Offset + 8, y1: su28Y + 28, x2: W - su28Offset + 28, y2: su28Y + 28, vertical: true },
    { branch: '酉', x1: W - su28Offset + 8, y1: su28Y + houseH + 28, x2: W - su28Offset + 28, y2: su28Y + houseH + 28, vertical: true },
    { branch: '戌', x1: W - su28Offset + 8, y1: su28Y + 2 * houseH + 28, x2: W - su28Offset + 28, y2: su28Y + 2 * houseH + 28, vertical: true },
    { branch: '亥', x1: su28X + 2 * houseW + 10, y1: H - su28OffsetY + 28, x2: su28X + 2 * houseW + 10, y2: H - su28OffsetY + 48 },
    { branch: '子', x1: su28X + houseW + 10, y1: H - su28OffsetY + 28, x2: su28X + houseW + 10, y2: H - su28OffsetY + 48 },
    { branch: '丑', x1: su28X + 10, y1: H - su28OffsetY + 28, x2: su28X + 10, y2: H - su28OffsetY + 48 },
    { branch: '寅', x1: MARGIN + 36, y1: su28Y + 2 * houseH + 28, x2: MARGIN + 56, y2: su28Y + 2 * houseH + 28, vertical: true },
    { branch: '卯', x1: MARGIN + 36, y1: su28Y + houseH + 28, x2: MARGIN + 56, y2: su28Y + houseH + 28, vertical: true },
    { branch: '辰', x1: MARGIN + 36, y1: su28Y + 28, x2: MARGIN + 56, y2: su28Y + 28, vertical: true },
  ];

  return (
    <div className="xuanyu-guolao-classic-wheel">
      <svg className="classic-square-board" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="果老星宗经典原盘方盘">
        <rect x={0} y={0} width={W} height={H} fill="var(--classic-board-bg, var(--theme-wheel-bg))" />

        {/* 1. 外围 12 宫格 */}
        <g className="classic-twelve-outer-houses" stroke="var(--classic-line, var(--theme-ring-stroke))" strokeWidth={1.2}>
          {squareHousePolygons.map(({ signIdx, points }) => {
            const info = SZ_SIGNS_HEADER[signIdx];
            const houseNum = getHouseNum(signIdx);
            const houseName = typeof houseNum === 'number' ? CLASSIC_HOUSE_NAMES[houseNum - 1] || `${info.branch}宫` : `${info.branch}宫`;
            const isLife = ascSignIndex === signIdx;
            const isSelected = selectedTarget?.kind === 'palace' && selectedTarget.branch === info.branch;
            const gods = ziGodsData[info.branch];
            const godSummary = gods ? [...gods.taisui, ...gods.all].map((g) => String(g || '').trim()).filter(Boolean).slice(0, 6).join('、') : '';
            const tip = `${info.ci} · ${info.branch}宫（第${houseNum}宫 ${houseName}）\n宫主：${CLASSIC_BRANCH_LORDS[info.branch] || '暂无数据'}${godSummary ? `\n神煞：${godSummary}` : ''}`;
            const cls = ['classic-palace-hit', isLife ? 'qizheng-life-sector' : '', isSelected ? 'is-selected' : ''].filter(Boolean).join(' ');
            return (
              <polygon
                key={`outer-house-${signIdx}`}
                className={cls}
                data-touch-tooltip-trigger="true"
                points={points}
                fill="var(--classic-cell-bg, var(--theme-panel-bg))"
                onMouseEnter={(e) => showTooltip(tip, e)}
                onMouseLeave={hideTooltip}
                onClick={(e) => {
                  e.stopPropagation();
                  if (onSelectTarget) hideTooltip();
                  else showTooltip(tip, e);
                  onSelectTarget?.({
                    kind: 'palace', branch: info.branch, houseName,
                    houseNumber: String(houseNum), branchLord: CLASSIC_BRANCH_LORDS[info.branch],
                  });
                }}
              />
            );
          })}
        </g>

        {/* 2. 12 宫标题条 */}
        <g className="classic-twelve-headers" pointerEvents="none">
          {headerSpecs.map(({ signIdx, x, y, vertical }) => {
            const info = SZ_SIGNS_HEADER[signIdx];
            return (
              <text
                key={`header-${signIdx}`}
                x={x} y={y}
                fill={info.color}
                fontSize={16}
                fontWeight={700}
                textAnchor="middle"
                style={vertical ? { writingMode: 'vertical-rl' } : undefined}
              >
                {info.ci} {info.sep} {info.branch} {getHouseNum(signIdx)}
              </text>
            );
          })}
        </g>

        {/* 3. 12 宫神煞条列 */}
        <g className="classic-twelve-gods" fontSize={11} fill="var(--classic-text-muted, var(--xy-text-secondary))" pointerEvents="none">
          {!hasRealGods && (
            <text x={W / 2} y={H - MARGIN - 22} textAnchor="middle" fontSize={12} fill="var(--classic-text-muted, var(--xy-text-muted))">
              神煞：暂无数据（当前盘面未附带分宫神煞）
            </text>
          )}
          {godSpecs.map(({ branch, x1, y1, x2, y2, vertical }) => (
            <React.Fragment key={`gods-${branch}`}>
              <text x={x1} y={y1} style={vertical ? { writingMode: 'vertical-rl' } : undefined}>
                {ziGodsData[branch]?.taisui.join(' ')}
              </text>
              <text x={x2} y={y2} style={vertical ? { writingMode: 'vertical-rl' } : undefined} opacity={0.85}>
                {ziGodsData[branch]?.all.slice(0, 4).join(' ')}
              </text>
            </React.Fragment>
          ))}
        </g>

        {/* 4. 二十八宿方格网 */}
        <g className="classic-su28-grid" stroke="var(--classic-line, var(--theme-ring-stroke))" strokeWidth={1}>
          {mansionGeometries.map((m) => {
            const stars = mansionPlanets[m.name] || [];
            const mansionSelected = selectedTarget?.kind === 'mansion' && selectedTarget.name === m.name;
            const starNames = stars.map((s) => (s.id ? PLANET_SYMBOLS[s.id] : undefined) || s.name || s.id || '').filter(Boolean);
            return (
              <g
                key={`mansion-${m.name}`}
                className={mansionSelected ? 'is-selected' : undefined}
                data-touch-tooltip-trigger="true"
                onMouseEnter={(e) => showTooltip(`${m.name}宿\n所躔星曜：${starNames.join('、') || '无'}`, e)}
                onClick={(e) => {
                  e.stopPropagation();
                  showTooltip(`${m.name}宿\n所躔星曜：${starNames.join('、') || '无'}`, e);
                  onSelectTarget?.({ kind: 'mansion', name: m.name, occupants: starNames });
                }}
                onMouseLeave={hideTooltip}
              >
                <polygon points={m.points} fill="transparent" />
                <text x={m.textPos.x} y={m.textPos.y} fill={m.color} fontSize={18} fontWeight={800}
                  dominantBaseline="central" textAnchor="middle" pointerEvents="none">
                  {m.name}
                </text>
                {stars.map((p, idx) => {
                  const item = formatMansionStar(p, m.name);
                  const offsetY = idx * (stars.length > 3 ? 11.5 : 14);
                  const sym = (p.id ? PLANET_SYMBOLS[p.id] : undefined) || p.name || p.id || '';
                  const def = MOIRA_PLANET_DEFS.find((d) => d.id === p.id || d.label === sym);
                  const pos = moiraDisplayPosition(p, qzChart, params);
                  const branch = pos ? SZ_SIGNS_HEADER[Math.floor((((pos.degree % 360) + 360) % 360) / 30)]?.branch ?? null : null;
                  const starSelected = selectedTarget?.kind === 'planet' && !selectedTarget.isTransit && (selectedTarget.id === p.id || selectedTarget.label === sym);
                  const starY = m.starAnchor.y + offsetY;
                  const fontSize = stars.length > 3 ? 9.5 : 11;
                  return (
                    <g
                      key={`star-${m.name}-${idx}`}
                      className={`classic-su28-star-hit${starSelected ? ' is-selected' : ''}`}
                      onMouseEnter={(e) => { e.stopPropagation(); showTooltip(`${def?.fullName || p.name || sym} · ${m.name}宿 ${item.text}`, e); }}
                      onClick={(e) => {
                        e.stopPropagation();
                        showTooltip(`${def?.fullName || p.name || sym} · ${m.name}宿 ${item.text}`, e);
                        onSelectTarget?.({
                          kind: 'planet', id: p.id || def?.id || sym, label: sym,
                          fullName: def?.fullName || p.name || sym, isTransit: false,
                          degree: pos?.degree ?? null,
                          coordinate: moiraUsesEcliptic(qzChart, params) ? '黄经' : '赤经',
                          branch, mansion: `${m.name}宿`,
                          speed: typeof p.speed === 'number' ? p.speed : null,
                        });
                      }}
                    >
                      <rect
                        x={m.starAnchor.x - 4} y={starY - fontSize * 0.65}
                        width={Math.max(46, item.text.length * (fontSize * 0.72) + 8)} height={fontSize * 1.3}
                        rx={3}
                        fill={starSelected ? 'var(--qizheng-spotlight-fill)' : 'transparent'}
                        stroke={starSelected ? 'var(--qizheng-spotlight-stroke)' : 'none'}
                        strokeWidth={starSelected ? 1.2 : 0}
                      />
                      <text className="classic-su28-star" data-id={p.id} x={m.starAnchor.x} y={starY}
                        fill={item.color} fontSize={fontSize} fontWeight={starSelected ? 800 : 600}
                        dominantBaseline="central" pointerEvents="none">
                        {item.text}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </g>

        {/* 5. 四角对角连线 */}
        <g className="classic-diagonal-lines" stroke="var(--classic-line, var(--theme-ring-stroke))" strokeWidth={1.2}>
          <line x1={MARGIN} y1={MARGIN} x2={centerBox.x} y2={centerBox.y} />
          <line x1={W - MARGIN} y1={MARGIN} x2={centerBox.x + centerBox.w} y2={centerBox.y} />
          <line x1={W - MARGIN} y1={H - MARGIN} x2={centerBox.x + centerBox.w} y2={centerBox.y + centerBox.h} />
          <line x1={MARGIN} y1={H - MARGIN} x2={centerBox.x} y2={centerBox.y + centerBox.h} />
        </g>

        {/* 6. 中心中宫九行信息卡 */}
        <g className="classic-center-hub" stroke="var(--classic-line, var(--theme-ring-stroke))">
          <rect x={centerBox.x} y={centerBox.y} width={centerBox.w} height={centerBox.h}
            fill="var(--classic-center-bg, var(--theme-center-disc))" strokeWidth={1.4} />
          <g fontSize={12} fill="var(--classic-text, var(--xy-text))" pointerEvents="none">
            <text x={centerBox.x + 14} y={centerBox.y + 24} fontWeight={700} fill="var(--classic-accent, var(--xy-accent))">经典 · 果老原盘</text>
            <text x={centerBox.x + 14} y={centerBox.y + 46}>时区：{zone}</text>
            <text x={centerBox.x + 14} y={centerBox.y + 66}>经度：{lon}</text>
            <text x={centerBox.x + 14} y={centerBox.y + 86}>纬度：{lat}</text>
            <text x={centerBox.x + 14} y={centerBox.y + 106}>真太阳日：{solarDate}</text>
            <text x={centerBox.x + 14} y={centerBox.y + 126}>真太阳时：{solarTime}</text>
            <text x={centerBox.x + 14} y={centerBox.y + 146}>农历: {nongliStr}</text>
            <text x={centerBox.x + 14} y={centerBox.y + 166} fontWeight={600} fill="var(--classic-elem-green, var(--horosa-bazi-wood))">四柱: {baziStr}</text>
            <text x={centerBox.x + 14} y={centerBox.y + 186}>姓名：{name}</text>
            <text x={centerBox.x + 14} y={centerBox.y + 208} fontSize={11} fill="var(--classic-text-muted, var(--xy-text-muted))">
              立命：{qzChart.mingDuMansion ? `${qzChart.mingDuMansion}${mingDuDegreeDisplay}` : '暂无数据'} · 命主 {lifeMasterDisplay}
            </text>
          </g>
        </g>
      </svg>

      {hoverInfo && <QiZhengTooltip info={hoverInfo} />}
    </div>
  );
};
