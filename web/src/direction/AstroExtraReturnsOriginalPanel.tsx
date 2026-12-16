import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import { Button as ShadcnButton } from "@/components/ui/button";
/**
 * 多重回归：页面查询选中的星体与次数；AI 快照固定取三体各五回。
 * 结果来自原生瑞士星历，换盘及迟到请求不能把旧结果写入新盘。
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { invokeAstroPredictiveNative } from "./astroPredictiveNativeRpc";
import { loadDirectionCalculation } from "./directionCalculationCache";
import { buildVerifiedAstroRadix } from "../renderers/astro/astroOriginalRadixParams";
import { ayanamsaParamOf, canonicalAyanamsa } from "../renderers/astroSettings/astroCustomAyanamsa";
import { buildMinorSnapshotText, saveMinorSnapshot } from "../ai/original/astro/minorSnapshotPersist";
import { useRefreshModuleSnapshot } from "./useDirectionSnapshot";
import { invalidateTechniqueSnapshot } from "../ai/techniqueSnapshots";
import { sourceSignature } from "../ai/sourceIdentity";
import { FieldSelect } from "../components/shared/FieldSelect";
import { ResponsiveWorkbench } from "../components/workbench/ResponsiveWorkbench";
import { asOptionalRecord, asRecord, asString, type DirectionChartLike, type DirectionParamsLike } from "./directionTypes";
// @ts-expect-error reference glyph map
import { AstroMsg } from "../renderers/astroClassical/astroText";

type Params = Record<string, unknown>;
interface Props {
  chart?: DirectionChartLike;
  chartParams?: DirectionParamsLike;
}

interface ReturnPass {
  pass: number;
  date: string;
  time: string;
  retrograde: boolean;
  jd: number;
}
interface ReturnItem {
  which: number;
  found?: boolean;
  date?: string;
  time?: string;
  jd?: number;
  passes?: ReturnPass[];
}
interface ReturnResult {
  body: string;
  natalLon: number;
  returns: ReturnItem[];
}

const BODIES = [
  { key: "Saturn", label: "土星返照", period: "约29.5 年", glyph: "Saturn" },
  { key: "Jupiter", label: "木星返照", period: "约11.9 年", glyph: "Jupiter" },
  { key: "Node", label: "月交返照", period: "约18.6 年", glyph: "North Node" },
  { key: "Sun", label: "太阳返照", period: "约1 年", glyph: "Sun" },
  { key: "Moon", label: "月亮返照", period: "约27.3 天", glyph: "Moon" },
  { key: "Mercury", label: "水星返照", period: "约1 年", glyph: "Mercury" },
  { key: "Venus", label: "金星返照", period: "约1 年", glyph: "Venus" },
  { key: "Mars", label: "火星返照", period: "约1.9 年", glyph: "Mars" },
  { key: "Uranus", label: "天王星返照", period: "约84 年", glyph: "Uranus" },
  { key: "Neptune", label: "海王星返照", period: "约165 年", glyph: "Neptune" },
  { key: "Pluto", label: "冥王星返照", period: "约248 年", glyph: "Pluto" },
] as const;

type BodyKey = (typeof BODIES)[number]["key"];
const SNAPSHOT_BODIES: BodyKey[] = ["Saturn", "Jupiter", "Node"];
const COUNT_OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10, 12];
function completeReturns(value: ReturnResult, body: BodyKey, count: number): boolean {
  return value?.body === body && Number.isFinite(value.natalLon) &&
    Array.isArray(value.returns) && value.returns.length === count &&
    value.returns.every((entry, index) => entry?.which === index + 1 &&
      (entry.found === false || (typeof entry.date === "string" && entry.date.length > 0)));
}

function useValidBirth({ chart, chartParams }: Props) {
  return useMemo(() => {
    // The native request accepts flat options, while saved charts may keep
    // them under params.options. An absent chart option has its normal
    // reference default; a caller cannot silently change that natal source.
    const flatten = (p: DirectionParamsLike): Params => {
      const rec = asRecord(p);
      return Object.fromEntries(
        [...Object.entries(asRecord(rec.options)), ...Object.entries(rec)]
          .filter(([, value]) => value !== undefined),
      );
    };
    const chartRec = asRecord(chart);
    const base = asOptionalRecord(chartRec.params) ?? asOptionalRecord(asRecord(chartRec.result).params) ?? {};
    const source = flatten(base);
    const original = buildVerifiedAstroRadix(chart, source);
    // A caller may use the old `ayanamsa` spelling even when the saved chart
    // uses the newer key. Resolve the caller's choice before merging so the
    // saved canonical key cannot mask a change to the natal calculation.
    const overrideAyanamsa = ayanamsaParamOf(asRecord(chartParams));
    const requested = buildVerifiedAstroRadix(chart, {
      ...source, ...flatten(chartParams),
      ...(overrideAyanamsa === undefined ? {} : { siderealAyanamsa: overrideAyanamsa }),
    });
    const node = (p: Params) => p.westNodeType === "true" || p.guolaoNodeType === "true";
    const sidereal = (p: Params) => String(p.zodiacal ?? "0").toLowerCase() === "sidereal" || String(p.zodiacal ?? "0") === "1";
    const ayanamsa = (p: Params) => canonicalAyanamsa(p.siderealAyanamsa || p.ayanamsa || "lahiri");
    const mismatch = node(original.params) !== node(requested.params)
      || sidereal(original.params) !== sidereal(requested.params)
      || (sidereal(original.params) && ayanamsa(original.params) !== ayanamsa(requested.params));
    return {
      params: requested.params,
      available: original.hasBirth && requested.hasBirth && !mismatch,
      reason: mismatch ? "本命月交点、黄道或岁差设置与已排星盘不一致，请先重新排盘更新本命盘。"
        : requested.reason?.includes("重新排盘") ? requested.reason : undefined,
    };
  }, [chart, chartParams]);
}

function NativeStatus({ available, reason }: { available: boolean; reason?: string }) {
  if (!available) {
    return (
      <p role="status" style={{ color: "var(--xy-text-muted)" }}>
        {reason || "需要真实本命星盘与出生时刻，不能使用系统默认出生日期生成星历。"}
      </p>
    );
  }
  return null;
}

export function AstroExtraReturnsOriginalPanel(props: Props) {
  const { params, available, reason } = useValidBirth(props);
  const calcId = asString(asRecord(props.chart).calculationId) || undefined;
  const snapshotChart = useMemo(() => {
    if (!props.chart) return props.chart;
    const chartRec = asRecord(props.chart);
    const chartResult = asRecord(chartRec.result);
    const resultParams = asRecord(chartResult.params);
    return {
      ...chartRec,
      params: { ...asRecord(chartRec.params), ...params },
      result: { ...chartResult, params: {
        ...resultParams, ...params,
        // The calculated natal chart carries the reference's degree/minute text.
        // Requests use the verified coordinates; exports describe the actual chart.
        lat: resultParams.lat ?? params.lat,
        lon: resultParams.lon ?? params.lon,
      } },
    };
  }, [props.chart, params]);
  const [body, setBody] = useState<BodyKey>("Saturn");
  const [count, setCount] = useState(5);
  const [retry, setRetry] = useState(0);
  const lastRetry = useRef(retry);
  const [group, setGroup] = useState<{
    key: string;
    byBody: Partial<Record<BodyKey, ReturnResult>>;
    selected?: ReturnResult;
    pending: boolean;
    settled: boolean;
    snapshotRevision: number;
  }>({ key: "", byBody: {}, pending: false, settled: false, snapshotRevision: 0 });
  const signature = sourceSignature(props.chart);
  const birthKey = available ? JSON.stringify([params, signature, calcId]) : "";
  const requestKey = JSON.stringify([birthKey, body, count, retry]);
  const cached = useRef<{ key: string; byBody: Partial<Record<BodyKey, ReturnResult>> }>({ key: "", byBody: {} });
  const snapshotRevision = useRef(0);
  const snapshotRefreshing = useRef(false);
  const currentBirth = useRef(birthKey);
  currentBirth.current = birthKey;
  const currentSnapshotChart = useRef(snapshotChart);
  currentSnapshotChart.current = snapshotChart;

  useEffect(() => { invalidateTechniqueSnapshot("extrareturns",signature); }, [birthKey]);

  useEffect(() => {
    let cancelled = false;
    const bypass = retry !== lastRetry.current;
    lastRetry.current = retry;
    if (cached.current.key !== birthKey) cached.current = { key: birthKey, byBody: {} };
    const next = { ...cached.current.byBody };
    const revision = snapshotRevision.current;
    const updateCache = () => {
      if (cached.current.key === birthKey && snapshotRevision.current === revision) cached.current.byBody = { ...next };
    };
    // The selected count can differ from the fixed five-return AI snapshot.
    if (count === 5 && SNAPSHOT_BODIES.includes(body)) delete next[body];
    setGroup({ key: requestKey, byBody: next, pending: available, settled: !available, snapshotRevision: revision });
    if (!available) return () => { cancelled = true; };
    (async () => {
      const fetchResult = async (key: BodyKey, requestedCount: number) => {
        try {
          const request = {method: "planetreturn", params: { ...params, body: key, count: requestedCount }};
          const result = await loadDirectionCalculation(calcId, `predictive:planetreturn:${key}`, request,
            () => invokeAstroPredictiveNative<ReturnResult>("astro_predictive_native", request),
            {bypass: bypass && key === body, cacheable: value => completeReturns(value, key, requestedCount)});
          return result && Array.isArray(result.returns) && result.returns.length ? result : undefined;
        } catch { return undefined; }
      };
      const selected = await fetchResult(body, count);
      if (cancelled) return;
      if (selected && count === 5 && SNAPSHOT_BODIES.includes(body)) next[body] = selected;
      updateCache();
      setGroup((previous) => previous.key === requestKey
        ? { ...previous, selected, byBody: { ...next }, pending: false }
        : previous);
      for (const key of SNAPSHOT_BODIES) {
        if (next[key] || (key === body && count === 5)) continue;
        const result = await fetchResult(key, 5);
        if (cancelled) return;
        if (result) next[key] = result;
        updateCache();
      }
      if (cancelled) return;
      setGroup((previous) => previous.key === requestKey
        ? { ...previous, byBody: next, pending: false, settled: true }
        : previous);
    })();
    return () => { cancelled = true; };
  }, [requestKey, available]);

  useEffect(() => {
    if (!available || group.key !== requestKey || !group.settled) return;
    if (snapshotRefreshing.current || group.snapshotRevision !== snapshotRevision.current) return;
    const record = saveMinorSnapshot("extrareturns", snapshotChart, {}, group.byBody, {sourceSignature: signature});
    if (!record) invalidateTechniqueSnapshot("extrareturns",signature);
  }, [available, requestKey, group, snapshotChart]);

  useRefreshModuleSnapshot("extrareturns", async (detail) => {
    if (!available) return;
    const token = ++snapshotRevision.current;
    snapshotRefreshing.current = true;
    invalidateTechniqueSnapshot("extrareturns", signature);
    const results: Partial<Record<BodyKey, ReturnResult>> = {};
    for (const key of SNAPSHOT_BODIES) {
      try {
        const request = { method: "planetreturn", params: { ...params, body: key, count: 5 } };
        const result = await loadDirectionCalculation(calcId, `predictive:planetreturn:${key}`, request,
          () => invokeAstroPredictiveNative<ReturnResult>("astro_predictive_native", request),
          { bypass: true, cacheable: (value) => completeReturns(value, key, 5) });
        if (currentBirth.current !== birthKey || snapshotRevision.current !== token) return;
        if (result && Array.isArray(result.returns) && result.returns.length > 0) results[key] = result;
      } catch { /* Match the reference: omit only the failed body. */ }
      if (currentBirth.current !== birthKey || snapshotRevision.current !== token) return;
    }
    cached.current = { key: birthKey, byBody: { ...results } };
    const text = buildMinorSnapshotText("extrareturns", currentSnapshotChart.current, {}, results);
    const record = saveMinorSnapshot("extrareturns", currentSnapshotChart.current, {}, results, { sourceSignature: signature });
    snapshotRefreshing.current = false;
    snapshotRevision.current++;
    if (record) detail.snapshotText = text;
  }, [available, birthKey]);
  useEffect(() => () => { snapshotRefreshing.current = false; snapshotRevision.current++; }, [available, birthKey]);

  const currentGroup = group.key === requestKey;
  const current = currentGroup ? group.selected : undefined;
  const meta = BODIES.find((x) => x.key === body) || BODIES[0];
  const rows = current?.returns || [];
  const zodiac = Number(params.zodiacal) === 1 || params.zodiacal === "sidereal" ? "恒星黄道" : "回归黄道";
  const node = params.westNodeType === "true" || params.guolaoNodeType === "true" ? "真交点" : "平交点";

  const description = <header className="extra-returns-header">
        <h3>多重回归 <small>行星回到本命黄经的时刻 · 人生周期标记</small></h3>
        <p>第 n 回 = 该星从出生起走满 n 圈、回到本命黄经那一次；逆行年份同一回会经过本命黄经三次，逐次列出。常用：土返≈29.5 年（成熟/责任/结构转折）、木返≈12 年（扩展/机遇）、月交返≈18.6 年（关系/方向循环）。</p>
      </header>;
  const selector = <div data-workbench-settings="" className="extra-returns-selector">
          <FieldSelect ariaLabel="多重回归星体" selectClassName="extra-returns-trigger" value={body}
            options={BODIES.map((b) => ({value:b.key,label:`${b.label}（≈${b.period.replace("约", "")}）`}))} onChange={setBody}/>
          <FieldSelect ariaLabel="多重回归返回次数" selectClassName="extra-returns-trigger" value={count}
            options={COUNT_OPTIONS.map((n) => ({value:n,label:`前 ${n} 回`}))} onChange={setCount}/>
      </div>;
  const results = <>
      <NativeStatus available={available} reason={reason} />
      {available && (!currentGroup || group.pending) && !current && <TechniqueSkeleton layout="table" scope="stage" label="返照时刻" action="计算" />}
      {current && <div aria-label="多重回归结果">
        <div className="extra-returns-list">
          {rows.map((x, idx) => {
            const passes = Array.isArray(x.passes) && x.passes.length > 1 ? x.passes : null;
            return <div key={x.which} className="extra-returns-item">
              <div className="extra-returns-main">
                <span className="extra-returns-glyph" aria-hidden="true"><span>{AstroMsg[meta.glyph] || meta.glyph}</span></span>
                <span className="extra-returns-index">第 {x.which} 回</span>
                <span className={`extra-returns-date${x.found === false ? " is-not-found" : ""}`}>{x.found === false ? "范围内未找到（星历范围外）" : x.date}{passes && <small>（共 {passes.length} 过 · 首过）</small>}</span>
                {x.found !== false && <span className="extra-returns-time">{x.time || ""}</span>}
              </div>
              {passes && passes.map((pp) => <div key={pp.pass} className="extra-returns-pass">
                <span>第 {pp.pass} 过{pp.retrograde ? "（逆）" : ""}</span><span>{pp.date}</span><span>{pp.time || ""}</span>
              </div>)}
            </div>;
          })}
          <div className="extra-returns-foot">本命黄经 {current.natalLon != null ? `${Number(current.natalLon).toFixed(2)}°` : ""}（{zodiac}{body === "Node" ? `，${node}` : ""}，与本盘设置一致）；时刻为当地时间，swisseph 精算到秒。</div>
        </div>
      </div>}
      {available && currentGroup && !group.pending && !current && <div className="extra-returns-empty">
        暂无返照数据（请确认本地服务运行且本命盘已排出）。
        <ShadcnButton unstyled type="button" onClick={() => setRetry((value) => value + 1)}>重试</ShadcnButton>
      </div>}
    </>;
  const stage = <><div className="extra-returns-mobile-summary" data-testid="extra-returns-mobile-summary">
    <h3>多重回归</h3><p>{meta.label} · 前 {count} 回</p>
   </div>{results}</>;
  return <ResponsiveWorkbench title="多重回归" workspaceLabel="多重回归瑞士星历"
    className="technique-sub-panel extra-returns-panel" overlayClassName="extra-returns-mobile-overlay"
    settings={<>{description}{selector}</>} stage={stage} details={null} showDetails={false}
    desktopContent={<>{description}{selector}{results}</>}/>;
}
