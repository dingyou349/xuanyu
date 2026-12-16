import { Table as SharedTable } from "@/components/ui/table";
import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { civilInputDateToSlash } from "../platform/calendar/civilCalendar";
import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { invokeAstroPredictiveNative } from './astroPredictiveNativeRpc';
import { loadDirectionCalculation } from './directionCalculationCache';
// [AI 挂载 task-20] 赤纬推运快照（components/astro/AstroJaynesProgressions.js 的正文组装本地实现；
// 取数层：request(/astroextra/jaynesprog) → 本面板原生 astro_predictive_native 回包直传）。
import {buildMinorSnapshotText, jaynesProgResultOf, saveMinorSnapshot} from "../ai/original/astro/minorSnapshotPersist";
import {sourceSignature} from "../ai/sourceIdentity";
import {useAsyncDirectionSnapshot} from "./useDirectionSnapshot";
import { getCelestialName } from './directionConstants';
// @ts-expect-error reference font glyph map
import { AstroMsg, AstroTxtMsg } from '../renderers/astroClassical/astroText';
import { AstroDeclinationLadder, DECLINATION_OBLIQUITY_DEG, type DeclinationLadderHighlight, type DeclinationPoint, type DeclinationParallelHit } from './AstroDeclinationLadder';
import {loadMinorVariant, progressionToday, saveMinorVariant} from './progressionSettings';
import {ProgressionSideControls} from './ProgressionSideControls';
import {DirectionTelemetryStrip} from './components/DirectionTelemetryStrip';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import { PlanetIcon } from '../components/shared/PlanetIcon';
import { asOptionalRecord, asRecord, asString, extractRawChart, type DirectionChartLike, type DirectionParamsLike } from './directionTypes';

export interface MethodResult {
  method: 'secondary' | 'tertiary' | 'minor';
  label: string;
  progressedDate: {
    date: string;
    time: string;
    timeFull?: string;
    datetime?: string;
    jd?: number;
  };
  declinations: DeclinationPoint[];
  parallels: DeclinationParallelHit[];
}

export interface DeclinationProgressionResult {
  target: {
    date: string;
    time: string;
    timeFull?: string;
    datetime?: string;
  };
  ageDays: number;
  natalDeclinations: DeclinationPoint[];
  methods: MethodResult[];
}

function completeDeclinationResult(value: DeclinationProgressionResult): boolean {
  return Array.isArray(value?.natalDeclinations) && value.natalDeclinations.length > 0 &&
    Array.isArray(value.methods) && ['secondary','tertiary','minor'].every(method =>
      value.methods.some(item => item.method === method && !!item.progressedDate &&
        Array.isArray(item.declinations) && item.declinations.length > 0 && Array.isArray(item.parallels)));
}

interface AstroDeclinationOriginalPanelProps {
  chart?: DirectionChartLike;
  chartParams?: DirectionParamsLike;
}

export function AstroDeclinationOriginalPanel({
  chart,
  chartParams,
}: AstroDeclinationOriginalPanelProps) {
  const chartRec = asRecord(chart);
  const chartParamsRec = asRecord(chartParams);
  const calcId = asString(chartRec.calculationId) || undefined;
  const [targetDate, setTargetDate] = useState<string>(() => progressionToday(chartParamsRec.zone ?? asRecord(chartRec.params).zone));
  const [targetTime, setTargetTime] = useState<string>('12:00:00');
  const [minorVariant, setMinorVariant] = useState<string>(loadMinorVariant);
  const [activeMethod, setActiveMethod] = useState<'secondary' | 'tertiary' | 'minor'>('secondary');
  const orb = 1.0;
  // 越界星筛选（|赤纬| > 23°26′21″ 即 23.439°），与赤纬页一致
  const [filterOob, setFilterOob] = useState<boolean>(false);
  const [hoveredHighlight, setHoveredHighlight] = useState<DeclinationLadderHighlight | null>(null);
  const [pinnedHighlight, setPinnedHighlight] = useState<DeclinationLadderHighlight | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPinnedHighlight(null);
        setHoveredHighlight(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  const activeHighlight = hoveredHighlight ?? pinnedHighlight;
  const togglePinPoint = (pt: { side: 'natal' | 'prog'; id: string }) => {
    setPinnedHighlight((prev) =>
      prev?.point?.id === pt.id && prev?.point?.side === pt.side ? null : { point: pt }
    );
  };
  const togglePinPair = (pair: { a: string; b: string }) => {
    setPinnedHighlight((prev) =>
      prev?.pair?.a === pair.a && prev?.pair?.b === pair.b ? null : { pair }
    );
  };

  const [result, setResult] = useState<{key:string; sourceKey:string; data:DeclinationProgressionResult} | null>(null);
  const requestSequence = useRef(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const params = useMemo(() => {
    const cRec = asRecord(chart);
    const cpRec = asRecord(chartParams);
    const src = asOptionalRecord(cRec.params) ?? asOptionalRecord(asRecord(cRec.result).params) ?? {};
    const birth = asString(src.birth).split(/[ T]/);
    return {
      ...src,
      ...cpRec,
      date: civilInputDateToSlash(asString(cpRec.date || src.date || birth[0])),
      time: asString(cpRec.time || src.time || birth[1]) || '12:00:00',
      zone: asString(cpRec.zone || src.zone) || '+00:00',
      lat: cpRec.lat ?? cpRec.latitude ?? src.lat ?? src.latitude ?? '0n00',
      lon: cpRec.lon ?? cpRec.longitude ?? src.lon ?? src.longitude ?? '0e00',
    };
  }, [chart, chartParams]);

  const valid = Boolean(
    extractRawChart(chart) &&
      (params.date && params.time)
  );
  const sourceKey = JSON.stringify([params, sourceSignature(chart), calcId]);
  const resultKey = JSON.stringify([sourceKey, targetDate, targetTime, minorVariant, orb]);
  const data = result?.key === resultKey ? result.data : null;
  const shownData = valid && result?.sourceKey === sourceKey ? result.data : null;

  const executeCalculation = useCallback((bypass = false) => {
    if (!valid) { setLoading(false); setError(''); return; }
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError('');

    const request = {method: 'jaynesprog', params: {
      ...params, targetDate, targetTime, minorVariant, orb, allowBackward: true,
    }};
    loadDirectionCalculation(calcId, 'predictive:jaynesprog', request,
      () => invokeAstroPredictiveNative<DeclinationProgressionResult>('astro_predictive_native', request),
      {bypass, cacheable: completeDeclinationResult})
      .then((res) => {
        if (requestSequence.current === sequence) setResult({key:resultKey, sourceKey, data:res});
      })
      .catch((err) => {
        if (requestSequence.current === sequence) setError(String(err instanceof Error ? err.message : err));
      })
      .finally(() => {
        if (requestSequence.current === sequence) setLoading(false);
      });
  }, [params, valid, targetDate, targetTime, minorVariant, orb, resultKey, sourceKey, calcId]);
  // [AI 挂载 task-20] 真实原生回包 → 'jaynesprog' 快照（正文组装本地实现；空/失败不写、不覆盖旧值）。
  useAsyncDirectionSnapshot<DeclinationProgressionResult>({
    module: 'jaynesprog',
    chart,
    identity: resultKey,
    ready: valid,
    data,
    hasData: Boolean(jaynesProgResultOf(data)),
    isValid: (value): value is DeclinationProgressionResult => Boolean(jaynesProgResultOf(value)),
    saveFor: (value, sourceChart) => {
      const jr = jaynesProgResultOf(value);
      const opts = { targetDate, targetTime, minorVariant };
      const text = jr ? buildMinorSnapshotText('jaynesprog', sourceChart, opts, jr) : '';
      const saved = Boolean(jr && saveMinorSnapshot('jaynesprog', sourceChart, opts, jr));
      return { saved, text };
    },
    fetchFresh: () => {
      const request = { method: 'jaynesprog', params: { ...params, targetDate, targetTime, minorVariant, orb, allowBackward: true } };
      return loadDirectionCalculation(calcId, 'predictive:jaynesprog', request,
        () => invokeAstroPredictiveNative<DeclinationProgressionResult>('astro_predictive_native', request),
        { bypass: true, cacheable: completeDeclinationResult });
    },
    syncDeps: [data, chart, targetDate, targetTime, minorVariant],
    refreshDeps: [valid, resultKey, params, targetDate, targetTime, minorVariant, orb],
  });

  // 本命参数就绪时自动拉取首期数据
  useEffect(() => {
    executeCalculation();
    return () => { requestSequence.current++; };
  }, [executeCalculation]);

  const selectedMethod = shownData?.methods?.find((m) => m.method === activeMethod) || shownData?.methods?.[0];

  const progressedTimeFormatted = selectedMethod?.progressedDate
    ? selectedMethod.progressedDate.datetime ||
      `${selectedMethod.progressedDate.date} ${selectedMethod.progressedDate.timeFull || selectedMethod.progressedDate.time}`
    : '—';

  const symbol = (id: string) => <span className="progression-point" aria-label={getCelestialName(id)}>
    <PlanetIcon
      planet={id}
      size={15}
      title={AstroTxtMsg[id] || id}
      fallback={AstroMsg[id] ? <span className="progression-point-glyph" style={{fontFamily:'ywastro'}} title={AstroTxtMsg[id] || id}>{AstroMsg[id]}</span> : null}
    /> {AstroTxtMsg[id] || id || '-'}
  </span>;

  const graph = <div className="declination-graph">
          {shownData && selectedMethod ? <>
            <div className="declination-graph-hint">左右滑动查看完整赤纬图</div>
            <div className="declination-graph-scroll" role="region" aria-label="赤纬图" tabIndex={0}>
              <AstroDeclinationLadder natalDeclinations={shownData.natalDeclinations}
                progressedDeclinations={selectedMethod.declinations} parallels={selectedMethod.parallels} height="100%"
                highlight={activeHighlight}
                onPointHover={(point) => setHoveredHighlight(point ? { point } : null)}
                onPointSelect={togglePinPoint}
                onPairHover={(pair) => setHoveredHighlight(pair ? { pair } : null)}
                onPairSelect={togglePinPair} />
            </div>
          </> : valid && !error && <TechniqueSkeleton layout="wheel" scope="stage" label="赤纬推运" action="计算" />}
        </div>;
  const controls = <ProgressionSideControls title="赤纬推运"
            description="推运后看赤纬：推运星与本命星赤纬相同为平行，等值异侧为反平行。"
            date={targetDate} time={targetTime} zone={params.zone} method={activeMethod} minorVariant={minorVariant}
            ageDays={shownData?.ageDays} progressedTime={selectedMethod ? progressedTimeFormatted : ''}
            onTime={(date,time)=>{setTargetDate(date);setTargetTime(time);}} onMethod={setActiveMethod}
            onMinor={value=>{saveMinorVariant(value);setMinorVariant(value);}} onConfirm={()=>executeCalculation(true)}/>;
  const status = <>{!valid && <p role="status">缺少真实本命盘参数，不能计算赤纬推运。</p>}
          {shownData && (loading || (!data && !error)) && <p role="status" className="progression-result-updating">更新中…</p>}
          {shownData && !data && error && <p role="status" className="progression-result-updating">更新失败，显示上次结果。</p>}
          {error && <p role="alert" className="declination-error">{error}</p>}</>;
  const oobCount = selectedMethod
    ? selectedMethod.declinations.filter((d) => Math.abs(Number(d.decl)) > DECLINATION_OBLIQUITY_DEG).length
    : 0;
  const telemetryStrip = selectedMethod && (
    <DirectionTelemetryStrip
      ariaLabel="赤纬推运摘要"
      items={[
        { label: '赤纬点', value: `${selectedMethod.declinations.length} 项` },
        { label: '出界星', value: `${oobCount} 颗`, emphasis: oobCount > 0 },
        { label: '平行 / 反平行', value: `${selectedMethod.parallels.length} 组` },
      ]}
    />
  );
  const isRowPointHighlighted = (id: string) => {
    if (!activeHighlight) return false;
    if (activeHighlight.pair) return activeHighlight.pair.a === id;
    if (activeHighlight.point) {
      const { side, id: targetId } = activeHighlight.point;
      if (side === 'prog') return id === targetId;
      if (side === 'natal') {
        return selectedMethod?.parallels.some((p) => p.a === id && p.b === targetId) ?? false;
      }
      if (id === targetId) return true;
      return selectedMethod?.parallels.some((p) => p.a === id && p.b === targetId) ?? false;
    }
    return false;
  };
  const isRowPairHighlighted = (p: DeclinationParallelHit) => {
    if (!activeHighlight) return false;
    if (activeHighlight.pair) return activeHighlight.pair.a === p.a && activeHighlight.pair.b === p.b;
    if (activeHighlight.point) {
      const { side, id } = activeHighlight.point;
      return (side !== 'natal' && p.a === id) || (side !== 'prog' && p.b === id);
    }
    return false;
  };
  const tables = selectedMethod && <>
            <div className="declination-card">
              <div className="declination-card-title">
                <span>推运赤纬 <small>七政与上升 / 天顶（与 AI 导出同）</small></span>
                <label className="declination-oob-toggle"><Checkbox aria-label="仅看越界星" checked={filterOob} onCheckedChange={checked => setFilterOob(checked)} /> 仅看越界星 (OOB)</label>
              </div>
              <SharedTable stickyHeader density="compact" containerProps={{"className":"declination-table-scroll direction-long-table-scroll", "tabIndex":0}} aria-label="推运赤纬">
                <thead><tr><th>点</th><th>赤纬</th><th aria-label="南北" /></tr></thead>
                <tbody>{selectedMethod.declinations.filter(d => !filterOob || Math.abs(Number(d.decl)) > DECLINATION_OBLIQUITY_DEG).map(d => {
                  const isOob = Math.abs(Number(d.decl)) > DECLINATION_OBLIQUITY_DEG;
                  const highlighted = isRowPointHighlighted(d.id);
                  return (
                    <tr
                      key={d.id}
                      className={`is-interactive${highlighted ? ' is-highlighted' : ''}`}
                      onMouseEnter={() => setHoveredHighlight({ point: { side: 'prog', id: d.id } })}
                      onMouseLeave={() => setHoveredHighlight(null)}
                      onClick={() => togglePinPoint({ side: 'prog', id: d.id })}
                    >
                      <td>{symbol(d.id)}{isOob && <span className="declination-oob-badge">出界</span>}</td>
                      <td className="xy-telemetry-num">{d.decl.toFixed(2)}°</td>
                      <td>{d.decl >= 0 ? '北' : '南'}</td>
                    </tr>
                  );
                })}</tbody>
              </SharedTable>
            </div>
            <div className="declination-card">
              <div className="declination-card-title"><span>赤纬平行 / 反平行</span></div>
              {selectedMethod.parallels.length ? <SharedTable stickyHeader density="compact" containerProps={{"className":"declination-table-scroll direction-long-table-scroll", "tabIndex":0}} aria-label="赤纬平行与反平行">
                <thead><tr><th>推运点</th><th>类型</th><th>本命点</th><th>误差</th></tr></thead>
                <tbody>{selectedMethod.parallels.slice(0,120).map((p,idx) => {
                  const highlighted = isRowPairHighlighted(p);
                  return (
                    <tr
                      key={`${p.a}-${p.type}-${p.b}-${idx}`}
                      className={`is-interactive${highlighted ? ' is-highlighted' : ''}`}
                      onMouseEnter={() => setHoveredHighlight({ pair: { a: p.a, b: p.b } })}
                      onMouseLeave={() => setHoveredHighlight(null)}
                      onClick={() => togglePinPair({ a: p.a, b: p.b })}
                    >
                      <td>{symbol(p.a)}</td><td>{p.type === 'contraparallel' ? '反平行' : '平行'}</td>
                      <td>{symbol(p.b)}</td><td className="xy-telemetry-num">{p.orb.toFixed(3)}</td>
                    </tr>
                  );
                })}</tbody>
              </SharedTable> : <p className="progression-empty">无平行 / 反平行</p>}
            </div>
          </>;
  const stage = <div className="declination-mobile-stage">
    <header className="declination-mobile-summary"><h2>赤纬推运</h2>
      <span className="xy-telemetry-num">{({secondary:'二次推运',tertiary:'三次推运',minor:'小推运'} as const)[activeMethod]}{selectedMethod ? ` · ${progressedTimeFormatted}` : ''}</span>
    </header>
    {graph}{status}
  </div>;
  return <section aria-label="赤纬推运面板" aria-busy={loading} className="technique-sub-panel declination-panel">
    <ResponsiveWorkbench desktopColumns="chart-side" title="赤纬推运" className="declination-content" overlayClassName="declination-mobile-overlay"
      settings={<div className="declination-side">{controls}</div>}
      stage={stage} details={<div className="declination-side">{telemetryStrip}{tables}</div>} detailsLabel="结果" showDetails={Boolean(selectedMethod)}
      desktopContent={<>{graph}<aside className="declination-side xuanyu-scrollbar">{controls}{status}{telemetryStrip}{tables}</aside></>}/>
  </section>;
}
