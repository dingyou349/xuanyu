import { Table as SharedTable } from "@/components/ui/table";
import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
/**
 * AstroUnifiedProgressionPanel (恒星推运 / 回归推运统一面板)
 * 对接 Windows 星阙端 AstroVedicProgressions.js、AstroProgressions.js 与 AstroProgChart.js
 *
 * 特性：
 * 1. 顶栏：目标日期、时间、月长算法（朔望月/恒星月/历史引擎）、计算推运按钮、年龄天数回显
 * 2. 子页签：二次推运 (Secondary) / 三次推运 (Tertiary) / 小推运 (Minor)
 * 3. 左栏：左上角真实本命元数据覆盖 + 恒星/回归双圈星盘
 * 4. 右栏：
 *    - 推进位置表（9大核心点、推进位置 signlon、速度 lonspeed）
 *    - 与本命相位表（推运点、相位、本命点、误差 orb）
 */
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {civilInputDateToSlash} from "../platform/calendar/civilCalendar";
import { calculateChartNative } from '../platform/tauriBridge';
import { invokeAstroPredictiveNative } from './astroPredictiveNativeRpc';
import { buildVerifiedAstroRadix } from '../renderers/astroOriginalRadixParams';
import { ayanamsaParamOf } from '../renderers/astroSettings/astroCustomAyanamsa';
import { AstroReturnComparisonWheel } from './AstroReturnComparisonWheel';
import { useAstroChartDisplay } from './useAstroChartDisplay';
import { DISPLAY_ASPECTS, DISPLAY_OUTER_ASPECTS, showChartDegrees } from '../renderers/astroSettings/chartDisplayStore';
import {bodyMeaning,useAstroMeaningTooltip} from '../renderers/astro/AstroMeaningTooltip';
import {fmtDegree,fmtNum} from '../ai/original/astro/astroExtraFmt';
// @ts-expect-error reference glyph and label mapping
import {AstroMsg,AstroMsgCN,AstroTxtMsg} from '../renderers/astroClassical/astroText';
import {loadMinorVariant, progressionToday, saveMinorVariant} from './progressionSettings';
import {sourceSignature} from '../ai/sourceIdentity';
import {useProgressionSnapshot} from './useProgressionSnapshot';
import {hasCompleteProgressionResult} from './progressionResult';
import {loadDirectionCalculation} from './directionCalculationCache';
import {ProgressionSideControls} from './ProgressionSideControls';
import {PROGRESSION_EVENT_POINTS, progressionAspectLabel} from './progressionPresentation';
import {WorkbenchLayout} from '../components/workbench/WorkbenchLayout';


/** Both rings must use the full native chart with the same zodiac settings. */
function hasRealChartObjects(full: any): boolean {
  const raw = full?.result?.chart || full?.chart;
  return Array.isArray(raw?.objects) && raw.objects.length > 0;
}

async function loadRealChart(payload: any, sourceId: string | null | undefined, channel: string): Promise<any | null> {
  try {
    const request = {...payload, fullAstrology: true};
    const full = await loadDirectionCalculation(sourceId, channel,
      request, () => calculateChartNative<any>(request), {cacheable:hasRealChartObjects});
    return hasRealChartObjects(full) ? full : null;
  } catch {
    return null;
  }
}

export interface AstroUnifiedProgressionPanelProps {
  mode: 'sidereal' | 'tropical';
  chartParams?: any;
  chart?: any;
}

interface Position {
  id: string;
  lon: number;
  lat?: number;
  sign?: string;
  signlon?: number;
  speed?: number;
  lonspeed?: number;
  retrograde?: boolean;
}

interface Aspect {
  a: string;
  b: string;
  aspect: number;
  orb: number;
}

interface ProgMethod {
  method: string;
  label: string;
  jd: number;
  progressedDate: {
    date: string;
    time: string;
    timeFull?: string;
    datetime?: string;
  };
  positions: Position[];
  aspectsToNatal: Aspect[];
}

interface ProgResponse {
  ageDays: number;
  birthJD?: number;
  minorVariant?: string;
  orb?: number;
  zodiacal?: string;
  siderealAyanamsa?: string;
  ayanamsaValue?: number;
  natal?: Position[];
  methods: ProgMethod[];
}

export function AstroUnifiedProgressionPanel({
  mode,
  chartParams,
  chart,
}: AstroUnifiedProgressionPanelProps) {
  const display = useAstroChartDisplay();
  const [targetDate, setTargetDate] = useState(() => progressionToday(chartParams?.zone ?? chart?.params?.zone));
  const [targetTime, setTargetTime] = useState('12:00:00');
  const [minorVariant, setMinorVariant] = useState<string>(loadMinorVariant);
  const [activeMethod, setActiveMethod] = useState<'secondary' | 'tertiary' | 'minor'>('secondary');
  const meaning = useAstroMeaningTooltip();
  const {close:closeMeaning} = meaning;
  useEffect(() => { closeMeaning(); }, [chart, activeMethod, closeMeaning]);
  const symbol = (id: string) => {
    const glyph = AstroMsg[id] || (/^[A-Za-z0-9{}$]$/.test(id || '') ? id : '');
    const title = AstroTxtMsg[id] || AstroMsgCN[id] || id || '-';
    return <span className="progression-point" {...meaning.trigger<HTMLSpanElement>(bodyMeaning(id), AstroMsgCN[id] || title)}>
      {glyph && <span className="progression-point-glyph" style={{fontFamily:'ywastro'}} title={title}>{glyph}</span>} {title}
    </span>;
  };

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{key:string; sourceKey:string; data:ProgResponse} | null>(null);
  const requestSequence = useRef(0);

  // Cached progressed charts for the 3 sub-methods
  const [dirCharts, setDirCharts] = useState<Record<string, any>>({});
  const [failedChartKeys, setFailedChartKeys] = useState<Set<string>>(new Set());
  // 记录真实星历取盘失败的缓存键，避免无谓重算（不写入任何近似数据）
  const failedDirCharts = React.useRef<Set<string>>(new Set());
  const [siderealNatal, setSiderealNatal] = useState<{key:string; chart:any|null}|null>(null);
  const [natalRetry, setNatalRetry] = useState(0);

  const base = chart?.params || chart?.result?.params || {};
  const [birthDate, birthTime] = String(base.birth || '').trim().split(/[ T]/);
  const verified = useMemo(() => buildVerifiedAstroRadix(chart, chartParams), [chart, chartParams]);

  const queryParams = useMemo(() => {
    const lat = chartParams?.lat ?? base.lat ?? base.latitude;
    const lon = chartParams?.lon ?? base.lon ?? base.longitude;
    return {
      ...base,
      ...chartParams,
      date: civilInputDateToSlash(chartParams?.date || base.date || birthDate),
      time: String(chartParams?.time || base.time || birthTime || '12:00:00'),
      zone: String(chartParams?.zone || base.zone || '+08:00'),
      lat,
      lon,
      hsys: chartParams?.hsys ?? base.hsys ?? 1,
      zodiacal: mode === 'sidereal' ? 1 : (chartParams?.zodiacal ?? base.zodiacal ?? base.options?.zodiacal ?? 0),
      siderealAyanamsa: ayanamsaParamOf(chartParams) ?? ayanamsaParamOf(base) ?? 'lahiri',
    };
  }, [chart, chartParams, mode, base, birthDate, birthTime]);

  const valid =
    verified.hasBirth &&
    Boolean(queryParams.date) &&
    Boolean(queryParams.time) &&
    queryParams.lat !== undefined &&
    queryParams.lon !== undefined &&
    String(queryParams.lat).trim() !== '' &&
    String(queryParams.lon).trim() !== '';
  const sourceKey = JSON.stringify([mode, queryParams, sourceSignature(chart)]);
  const resultKey = JSON.stringify([sourceKey, targetDate, targetTime, minorVariant]);
  const sourceId = chart?.calculationId;
  const chartIdentity = JSON.stringify([sourceKey, sourceId ?? null]);
  // Keep a complete result while this chart recalculates, never across different charts.
  const data = result?.key === resultKey ? result.data : null;
  const shownData = valid && result?.sourceKey === sourceKey ? result.data : null;
  const snapshotParams = useMemo(() => ({...queryParams, targetDate, targetTime, minorVariant, orb:1.5}),
    [queryParams, targetDate, targetTime, minorVariant]);
  useProgressionSnapshot({module:mode === 'sidereal' ? 'vedicprog' : 'prog', chart,
    requestKey:resultKey, ready:valid, data, requestParams:snapshotParams,
    targetDate, targetTime, variant:minorVariant, method:activeMethod});

  // Main calculation runner
  const calculateProgressions = useCallback(async (bypass = false) => {
    if (!valid) { setLoading(false); setError(''); return; }
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError('');
    try {
      const request = {
        method: 'progressions',
        params: {
          ...queryParams,
          targetDate,
          targetTime,
          minorVariant,
          orb: 1.5,
        },
      };
      const res = await loadDirectionCalculation(sourceId, 'predictive:progressions', request,
        () => invokeAstroPredictiveNative<ProgResponse>('astro_predictive_native', request),
        {bypass, cacheable:hasCompleteProgressionResult});
      if (!hasCompleteProgressionResult(res)) throw new Error('推运结果不完整，请重试');
      if (sequence === requestSequence.current) setResult({key: resultKey, sourceKey, data: res});
    } catch (e) {
      if (sequence === requestSequence.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [valid, queryParams, targetDate, targetTime, minorVariant, resultKey, sourceKey, sourceId]);

  // Initial & automatic calculation when input parameters change
  useEffect(() => {
    calculateProgressions();
    return () => { requestSequence.current++; };
  }, [calculateProgressions]);

  // Ensure sidereal natal chart exists when mode === 'sidereal'
  useEffect(() => {
    if (mode !== 'sidereal' || !valid) {
      setSiderealNatal(null);
      return;
    }
    // The reference recomputes both circles in the selected sidereal system.
    let active = true;
    const req = {
      kind: 'astrology',
      name: '恒星本命盘',
      params: { ...queryParams, zodiacal: 1 },
    };
    loadRealChart(req, sourceId, `progression-full:unified:${mode}:natal`).then((res) => {
      if (active) setSiderealNatal({key:chartIdentity, chart:res});
    });
    return () => {
      active = false;
    };
  }, [mode, valid, queryParams, chartIdentity, natalRetry, sourceId]);

  // Fetch progressed chart for currently selected method
  const currentMethodData = useMemo(() => {
    return shownData?.methods?.find((m) => m.method === activeMethod) || shownData?.methods?.[0];
  }, [shownData, activeMethod]);
  const hasMethodData = Boolean(currentMethodData);
  const progressedDate = currentMethodData?.progressedDate?.date ?? '';
  const progressedTime = currentMethodData?.progressedDate?.timeFull || currentMethodData?.progressedDate?.time || '';
  const progressedLabel = currentMethodData?.label ?? '';

  useEffect(() => {
    if (!hasMethodData || !valid) return;
    const cacheKey = `${chartIdentity}|${activeMethod}|${progressedDate}|${progressedTime}|${mode}`;

    if (dirCharts[cacheKey]) return;

    let active = true;
    const req = {
      kind: 'astrology',
      name: `${mode === 'sidereal' ? '恒星制' : ''}${progressedLabel}推运盘`,
      params: {
        ...queryParams,
        date: civilInputDateToSlash(progressedDate),
        time: progressedTime,
        birth: `${civilInputDateToSlash(progressedDate)} ${progressedTime}`,
        zodiacal: queryParams.zodiacal,
      },
    };

    if (failedDirCharts.current.has(cacheKey)) return;

    loadRealChart(req, sourceId, `progression-full:unified:${mode}:${activeMethod}`).then((c) => {
      if (!active) return;
      if (!c) {
        // 真实星历不可用：记录失败并保持未取到状态，不用近似星位冒充
        failedDirCharts.current.add(cacheKey);
        setFailedChartKeys((previous) => new Set(previous).add(cacheKey));
        return;
      }
      setDirCharts((prev) => ({ ...prev, [cacheKey]: c }));
    });

    return () => {
      active = false;
    };
  }, [hasMethodData, progressedDate, progressedTime, progressedLabel, activeMethod, valid, queryParams, chartIdentity, mode, dirCharts, failedChartKeys, sourceId]);

  const activeCacheKey = currentMethodData
    ? `${chartIdentity}|${activeMethod}|${currentMethodData.progressedDate.date}|${currentMethodData.progressedDate.timeFull || currentMethodData.progressedDate.time}|${mode}`
    : '';
  const currentDirChart = dirCharts[activeCacheKey] || null;
  const effectiveNatalChart = mode === 'sidereal'
    ? siderealNatal?.key === chartIdentity ? siderealNatal.chart : null
    : chart;
  const [lastWheel, setLastWheel] = useState<{sourceKey:string; chart:any} | null>(null);
  useEffect(() => {
    if (currentDirChart && effectiveNatalChart) setLastWheel({sourceKey, chart:currentDirChart});
  }, [currentDirChart, effectiveNatalChart, sourceKey]);
  const previousWheel = valid && !currentDirChart && lastWheel?.sourceKey === sourceKey ? lastWheel.chart : null;
  const displayedDirChart = currentDirChart || previousWheel;

  // Preserve the order and missing values returned by the reference service.
  const eventPositionRows = useMemo(() => {
    if (!currentMethodData?.positions) return [];
    return currentMethodData.positions.filter(p => PROGRESSION_EVENT_POINTS.has(p.id)).map(p => ({
      id:p.id, signText:fmtDegree(p), speedText:fmtNum(p.lonspeed,4),
    }));
  }, [currentMethodData]);

  const retry = () => {
    if (mode === 'sidereal' && siderealNatal?.key === chartIdentity && !siderealNatal.chart) {
      setSiderealNatal(null);
      setNatalRetry(value => value + 1);
    }
    if (activeCacheKey && failedDirCharts.current.delete(activeCacheKey)) {
      setFailedChartKeys(previous => {
        const next = new Set(previous);
        next.delete(activeCacheKey);
        return next;
      });
    }
    calculateProgressions(true);
  };
  const title = mode === 'sidereal' ? '恒星推运' : '推运';
  const progressedWhen = currentMethodData?.progressedDate?.datetime || (currentMethodData
    ? `${currentMethodData.progressedDate.date} ${currentMethodData.progressedDate.time}` : '');

  return (
    <section aria-label={mode === 'sidereal' ? '恒星推运面板' : '次限推运面板'}
      aria-busy={loading} className="technique-sub-panel progression-panel">
      <WorkbenchLayout columns="chart-side" className="progression-content">
        <div className="progression-wheel" data-testid={displayedDirChart && effectiveNatalChart ? 'sidereal-native-wheel' : undefined}
          data-wheel-label={currentMethodData?.label}>
          {currentMethodData && displayedDirChart && effectiveNatalChart ? <><AstroReturnComparisonWheel
            natal={effectiveNatalChart} frameChart={effectiveNatalChart} returned={displayedDirChart}
            returnInside={false} insideLabel="推运" outsideLabel="本命" title="推运双盘"
            referenceGlyphs referenceLayout fillDesktopCanvas showDerivedPoints includeLots chartFlags={display.flags}
            visibleObjects={[...display.planets,...display.lots]}
            chartInfo={{params:{...queryParams,...(effectiveNatalChart?.result?.params||effectiveNatalChart?.params||{}),
              zodiacal:mode==='sidereal'?1:queryParams.zodiacal,
              ...(mode==='sidereal'?{name:undefined,pos:undefined,cityName:undefined}:{})},date:''}}
            showPointDegrees={showChartDegrees(display.flags)} showNatalAspects
            showAspectLines={display.flags.includes(DISPLAY_ASPECTS)} includeOuterAspects={display.flags.includes(DISPLAY_OUTER_ASPECTS)}
          />{previousWheel && (failedChartKeys.has(activeCacheKey)
            ? <p role="alert" className="progression-wheel-status">推运盘更新失败，显示上次结果。</p>
            : <p role="status" className="progression-wheel-status">推运盘更新中…</p>)}</> : mode === 'sidereal' && siderealNatal?.key === chartIdentity && !siderealNatal.chart
            ? <p role="alert">恒星本命盘计算失败，请检查服务连接。</p>
            : currentMethodData && failedChartKeys.has(activeCacheKey)
            ? <p role="alert">推运盘计算失败，请检查服务连接。</p>
            : valid && !error && <TechniqueSkeleton layout="wheel" scope="stage" label={title} action="计算" />}
        </div>
        <aside className="progression-side horosa-scrollbar" data-workbench-inspector="pane">
          <ProgressionSideControls title={title}
            description={mode==='sidereal' ? '恒星黄道推运：目标时刻按所选推运法折算，双盘使用同一恒星黄道。' : '回归黄道推运：二次推运一日行一年，三次推运一日行一月，小推运一月行一年。'}
            date={targetDate} time={targetTime} zone={queryParams.zone} method={activeMethod} minorVariant={minorVariant}
            ageDays={shownData?.ageDays} progressedTime={progressedWhen}
            onTime={(date,time)=>{setTargetDate(date);setTargetTime(time);}} onMethod={setActiveMethod}
            onMinor={value=>{saveMinorVariant(value);setMinorVariant(value);}} onConfirm={retry}/>
          {!valid && <p role="status" className="progression-status">{verified.reason || '缺少真实本命出生日期、时间、时区或经纬度，拒绝用默认值伪造推运。'}</p>}
          {shownData && (loading || (!data && !error)) && <p role="status" className="progression-result-updating">更新中…</p>}
          {shownData && !data && error && <p role="status" data-inspector-status="warning" className="progression-result-updating">更新失败，显示上次结果。</p>}
          {error && <p role="alert" className="progression-error">{error}</p>}
          {mode === 'sidereal' && shownData?.zodiacal === 'Sidereal' &&
            <p className="progression-ayanamsa" role="note">生效岁差 {shownData.siderealAyanamsa}：{Number(shownData.ayanamsaValue || 0).toFixed(5)}°（出生时刻值）</p>}
          {currentMethodData && <>
            <div className="progression-card">
              <div className="progression-card-title">推运位置 <small>七政与上升 / 天顶（与 AI 导出同）</small></div>
              <SharedTable density="compact" containerProps={{"className":"progression-table-scroll"}} aria-label={mode === 'sidereal' ? '恒星制推运位置' : '推运位置'}>
                <thead><tr><th>点</th><th>推运位置</th><th>速度</th></tr></thead>
                <tbody>{eventPositionRows.map((row,idx) => <tr key={`${row.id}-${idx}`}>
                  <td>{symbol(row.id)}</td><td>{row.signText}</td><td>{row.speedText}</td>
                </tr>)}</tbody>
              </SharedTable>
            </div>
            <div className="progression-card">
              <div className="progression-card-title">与本命相位</div>
              {(currentMethodData.aspectsToNatal || []).length ? <SharedTable density="compact" containerProps={{"className":"progression-table-scroll"}} aria-label={mode === 'sidereal' ? '恒星制推运对本命相位' : '与本命相位'}>
                <thead><tr><th>推运点</th><th>相位</th><th>本命点</th><th>误差</th></tr></thead>
                <tbody>{currentMethodData.aspectsToNatal.slice(0,120).map((asp,idx) =>
                  <tr key={`${asp.a}-${asp.b}-${asp.aspect}-${idx}`}>
                    <td>{symbol(asp.a)}</td><td>{progressionAspectLabel(asp.aspect)}</td><td>{symbol(asp.b)}</td><td>{fmtNum(asp.orb,3)}</td>
                  </tr>)}</tbody>
              </SharedTable> : <p className="progression-empty">无相位</p>}
            </div>
          </>}
        </aside>
      </WorkbenchLayout>
      {meaning.tooltip}
    </section>
  );
}

export function SecondaryProgressionPanel(props: { chartParams?: any; chart?: any }) {
  return <AstroUnifiedProgressionPanel {...props} mode="tropical" />;
}
