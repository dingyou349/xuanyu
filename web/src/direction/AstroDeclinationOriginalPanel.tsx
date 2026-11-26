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
import {invalidateTechniqueSnapshot} from "../ai/techniqueSnapshots";
import {sourceSignature} from "../ai/sourceIdentity";
import { getCelestialName } from './directionConstants';
// @ts-expect-error reference font glyph map
import { AstroMsg, AstroTxtMsg } from '../renderers/astroClassical/astroText';
import { AstroDeclinationLadder, type DeclinationPoint, type DeclinationParallelHit } from './AstroDeclinationLadder';
import {loadMinorVariant, progressionToday, saveMinorVariant} from './progressionSettings';
import {ProgressionSideControls} from './ProgressionSideControls';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';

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
  chart?: any;
  chartParams?: any;
}

export function AstroDeclinationOriginalPanel({
  chart,
  chartParams,
}: AstroDeclinationOriginalPanelProps) {
  const [targetDate, setTargetDate] = useState<string>(() => progressionToday(chartParams?.zone ?? chart?.params?.zone));
  const [targetTime, setTargetTime] = useState<string>('12:00:00');
  const [minorVariant, setMinorVariant] = useState<string>(loadMinorVariant);
  const [activeMethod, setActiveMethod] = useState<'secondary' | 'tertiary' | 'minor'>('secondary');
  const orb = 1.0;
  // 越界星筛选（|赤纬| > 23°26′21″ 即 23.439°），与赤纬页一致
  const [filterOob, setFilterOob] = useState<boolean>(false);

  const [result, setResult] = useState<{key:string; sourceKey:string; data:DeclinationProgressionResult} | null>(null);
  const requestSequence = useRef(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const params = useMemo(() => {
    const src = chart?.params || chart?.result?.params || {};
    const birth = String(src.birth || '').split(/[ T]/);
    return {
      ...src,
      ...chartParams,
      date: civilInputDateToSlash(chartParams?.date || src.date || birth[0]),
      time: chartParams?.time || src.time || birth[1] || '12:00:00',
      zone: chartParams?.zone || src.zone || '+00:00',
      lat: chartParams?.lat || chartParams?.latitude || src.lat || src.latitude || '0n00',
      lon: chartParams?.lon || chartParams?.longitude || src.lon || src.longitude || '0e00',
    };
  }, [chart, chartParams]);

  const valid = Boolean(
    (chart?.result?.chart || chart?.chart) &&
      (params.date && params.time)
  );
  const sourceKey = JSON.stringify([params, sourceSignature(chart), chart?.calculationId]);
  const resultKey = JSON.stringify([sourceKey, targetDate, targetTime, minorVariant, orb]);
  const data = result?.key === resultKey ? result.data : null;
  const shownData = valid && result?.sourceKey === sourceKey ? result.data : null;
  const currentKey = useRef(resultKey);
  const currentChart = useRef(chart);
  const snapshotRevision = useRef(0);
  const snapshotRefreshing = useRef(false);
  currentKey.current = resultKey;
  currentChart.current = chart;

  const executeCalculation = useCallback((bypass = false) => {
    if (!valid) { setLoading(false); setError(''); return; }
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError('');

    const request = {method: 'jaynesprog', params: {
      ...params, targetDate, targetTime, minorVariant, orb, allowBackward: true,
    }};
    loadDirectionCalculation(chart?.calculationId, 'predictive:jaynesprog', request,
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
  }, [params, valid, targetDate, targetTime, minorVariant, orb, resultKey, sourceKey, chart?.calculationId]);
  // [AI 挂载 task-20] 真实原生回包 → 'jaynesprog' 快照（正文组装本地实现；空/失败不写、不覆盖旧值）。
  useEffect(() => {
    if (snapshotRefreshing.current) return;
    const jr = jaynesProgResultOf(data);
    if (!jr) { invalidateTechniqueSnapshot('jaynesprog',sourceSignature(chart)); return; }
    if (!saveMinorSnapshot('jaynesprog', chart, {targetDate, targetTime, minorVariant}, jr)) invalidateTechniqueSnapshot('jaynesprog',sourceSignature(chart));
  }, [data, chart, targetDate, targetTime, minorVariant]);

  useEffect(() => {
    let disposed = false;
    let activeToken = 0;
    const refresh = async (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.module !== 'jaynesprog' || !valid) return;
      const token = ++snapshotRevision.current;
      activeToken = token;
      snapshotRefreshing.current = true;
      invalidateTechniqueSnapshot('jaynesprog',sourceSignature(chart));
      try {
        const request = {method: 'jaynesprog', params: {...params, targetDate, targetTime, minorVariant, orb, allowBackward:true}};
        const response = await loadDirectionCalculation(chart?.calculationId, 'predictive:jaynesprog', request,
          () => invokeAstroPredictiveNative<DeclinationProgressionResult>('astro_predictive_native', request),
          {bypass: true, cacheable: completeDeclinationResult});
        if (disposed || currentKey.current !== resultKey || snapshotRevision.current !== token) return;
        const jr = jaynesProgResultOf(response);
        const opts = {targetDate, targetTime, minorVariant};
        const text = jr ? buildMinorSnapshotText('jaynesprog', currentChart.current, opts, jr) : '';
        const saved = jr && saveMinorSnapshot('jaynesprog', currentChart.current, opts, jr);
        if (saved) detail.snapshotText = text;
      } catch {
        // Failed refresh leaves the previous snapshot invalidated.
      } finally {
        if (!disposed && snapshotRevision.current === token) snapshotRefreshing.current = false;
      }
    };
    window.addEventListener('horosa:refresh-module-snapshot', refresh);
    return () => {
      disposed = true;
      window.removeEventListener('horosa:refresh-module-snapshot', refresh);
      if (activeToken && snapshotRevision.current === activeToken) {
        snapshotRevision.current++;
        snapshotRefreshing.current = false;
      }
    };
  }, [valid, resultKey, params, targetDate, targetTime, minorVariant, orb]);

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
    {AstroMsg[id] && <span className="progression-point-glyph" style={{fontFamily:'ywastro'}} title={AstroTxtMsg[id] || id}>{AstroMsg[id]}</span>} {AstroTxtMsg[id] || id || '-'}
  </span>;

  const graph = <div className="declination-graph">
          {shownData && selectedMethod ? <>
            <div className="declination-graph-hint">左右滑动查看完整赤纬图</div>
            <div className="declination-graph-scroll" role="region" aria-label="赤纬图" tabIndex={0}>
              <AstroDeclinationLadder natalDeclinations={shownData.natalDeclinations}
                progressedDeclinations={selectedMethod.declinations} parallels={selectedMethod.parallels} height="100%" />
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
  const tables = selectedMethod && <>
            <div className="declination-card">
              <div className="declination-card-title">推运赤纬 <small>七政与上升 / 天顶（与 AI 导出同）</small></div>
              <SharedTable density="compact" containerProps={{"className":"declination-table-scroll"}} aria-label="推运赤纬">
                <thead><tr><th>点</th><th>赤纬</th><th aria-label="南北" /></tr></thead>
                <tbody>{selectedMethod.declinations.filter(d => !filterOob || Math.abs(Number(d.decl)) > 23.439).map(d =>
                  <tr key={d.id}><td>{symbol(d.id)}</td><td>{d.decl.toFixed(2)}°</td><td>{d.decl >= 0 ? '北' : '南'}</td></tr>)}</tbody>
              </SharedTable>
            </div>
            <div className="declination-card">
              <div className="declination-card-title">赤纬平行 / 反平行</div>
              {selectedMethod.parallels.length ? <SharedTable density="compact" containerProps={{"className":"declination-table-scroll"}} aria-label="赤纬平行与反平行">
                <thead><tr><th>推运点</th><th>类型</th><th>本命点</th><th>误差</th></tr></thead>
                <tbody>{selectedMethod.parallels.slice(0,120).map((p,idx) => <tr key={idx}>
                  <td>{symbol(p.a)}</td><td>{p.type === 'contraparallel' ? '反平行' : '平行'}</td>
                  <td>{symbol(p.b)}</td><td>{p.orb.toFixed(3)}</td>
                </tr>)}</tbody>
              </SharedTable> : <p className="progression-empty">无平行 / 反平行</p>}
            </div>
            <details className="declination-extra-filter"><summary>其他显示选项</summary>
              <label><Checkbox aria-label="仅看越界星" checked={filterOob} onCheckedChange={checked => setFilterOob(checked)} /> 仅看越界星 (OOB)</label>
            </details>
          </>;
  const stage = <div className="declination-mobile-stage">
    <header className="declination-mobile-summary"><h2>赤纬推运</h2>
      <span>{({secondary:'二次推运',tertiary:'三次推运',minor:'小推运'} as const)[activeMethod]}{selectedMethod ? ` · ${progressedTimeFormatted}` : ''}</span>
    </header>
    {graph}{status}
  </div>;
  return <section aria-label="赤纬推运面板" aria-busy={loading} className="technique-sub-panel declination-panel">
    <ResponsiveWorkbench desktopColumns="chart-side" title="赤纬推运" className="declination-content" overlayClassName="declination-mobile-overlay"
      settings={<div className="declination-side">{controls}</div>}
      stage={stage} details={<div className="declination-side">{tables}</div>} detailsLabel="结果" showDetails={Boolean(selectedMethod)}
      desktopContent={<>{graph}<aside className="declination-side horosa-scrollbar">{controls}{status}{tables}</aside></>}/>
  </section>;
}
