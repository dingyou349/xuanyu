import { Button } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
/**
 * 汉堡/宇宙生物学「图形星历」(Graphic Ephemeris) + 「太阳弧生命图」(Lebensdiagramm)。
 * X=时间或年龄、Y=黄经折叠到盘基(90°/45°/22.5°)；曲线数值仅来自真实星历与折叠算法。
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as AstroConst from "../astroClassical/astroConst.js";
import { fetchGraphicEphemerisDailyPositions } from "../../platform/germany/graphicEphemerisRequest";
import {
  DEFAULT_PLANETS, fold, graphicEphemerisPlanets, graphicEphemerisRange,
  isGraphicEphemerisBase, natalLines, persistGephemDisp, readGraphicEphemerisDisplay,
  type GephemDisp, type NatalPoint,
} from "../../platform/germany/graphicEphemeris";
import { FieldSelect, SwitchField } from "../../components/shared";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import { AuxiliaryPlainDeck } from "../auxiliary/AuxiliaryPlainDeck";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import "./uranian-graphic-ephemeris.css";
import { isRecord } from "./uranianDialModel";
import {
  buildEphemerisPlainModel, computeLifeView, computeTransitView, fieldsToBase,
  GEPHEM_PLANET_TOKEN, GEPHEM_PLANET_TONE, GEPHEM_RATE_KEYS, GEPHEM_SOFT,
  hostParamsToRequestBase, paramsReady, planetName, themeToneOf, todayInputValue, toneOf,
  type DailyEphemerisRow, type GephemGeometry, type GephemLabel, type GephemRateKey,
  type GephemSeries, type LifeHit, type LifeView, type LifeViewArgs, type TransitView,
  type TransitViewArgs,
} from "./uranianGraphicEphemerisModel";
import { UranianLifeEphemerisSvg, UranianTransitEphemerisSvg } from "./UranianGraphicEphemerisSvg";

export {
  DEFAULT_PLANETS, fold, natalLines, persistGephemDisp,
  GEPHEM_PLANET_TONE, planetName, GEPHEM_PLANET_TOKEN, themeToneOf, toneOf,
  GEPHEM_SOFT, GEPHEM_RATE_KEYS, fieldsToBase, paramsReady, computeTransitView, computeLifeView,
};
export type {
  NatalPoint, GephemRateKey, GephemGeometry, GephemSeries, GephemLabel,
  TransitViewArgs, TransitView, LifeViewArgs, LifeHit, LifeView,
};

export interface UranianGraphicEphemerisProps {
  chart?: unknown;
  hostParams?: Record<string, unknown>;
  height?: number;
  active?: boolean;
  desktopFill?: boolean;
}

interface TipState { x: number; y: number; id: string; kind: string; color: string; }

export function UranianGraphicEphemeris({ chart, hostParams, height, active = true, desktopFill = false }: UranianGraphicEphemerisProps): React.ReactElement {
  const disp = useMemo(readGraphicEphemerisDisplay, []);
  const [base, setBase] = useState<number>(() => (isGraphicEphemerisBase(disp.base) ? disp.base : 90));
  const [mode, setMode] = useState<"transit" | "life">(disp.mode === "life" ? "life" : "transit");
  const [lifeFocus, setLifeFocus] = useState<string>(disp.lifeFocus || (AstroConst.SUN as string));
  const [lifeRate, setLifeRate] = useState<GephemRateKey>(() =>
    (GEPHEM_RATE_KEYS.includes(disp.lifeRate as GephemRateKey) ? (disp.lifeRate as GephemRateKey) : "naibod"));
  const [includeMoon, setIncludeMoon] = useState<boolean>(!!disp.includeMoon);
  const [start, setStart] = useState<string>(() => todayInputValue(0));
  const [end, setEnd] = useState<string>(() => todayInputValue(364));
  const [rows, setRows] = useState<DailyEphemerisRow[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [tip, setTip] = useState<TipState | null>(null);
  const [vw, setVw] = useState<number>(() => (typeof window !== "undefined" ? window.innerWidth || 1200 : 1200));
  const [vh, setVh] = useState<number>(() => (typeof window !== "undefined" ? window.innerHeight || 900 : 900));
  const [cw, setCw] = useState(0);
  const [canvasHeight, setCanvasHeight] = useState(0);
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const chartAreaRef = useRef<HTMLDivElement | null>(null);
  const tipHostRef = useRef<HTMLDivElement | null>(null);

  const saveDisp = useCallback((patch: GephemDisp) => {
    if (patch.base !== undefined) setBase(patch.base);
    if (patch.mode !== undefined) setMode(patch.mode === "life" ? "life" : "transit");
    if (patch.lifeFocus !== undefined) setLifeFocus(patch.lifeFocus);
    if (patch.lifeRate !== undefined) setLifeRate(patch.lifeRate as GephemRateKey);
    if (patch.includeMoon !== undefined) setIncludeMoon(!!patch.includeMoon);
    persistGephemDisp(patch);
  }, []);

  useEffect(() => {
    const onEphemBase = (e: Event) => {
      const detail = (e as CustomEvent<{ base?: unknown }>).detail;
      const b = detail ? detail.base : null;
      if (isGraphicEphemerisBase(b)) saveDisp({ base: b });
    };
    window.addEventListener("xuanyu-uranian-ephembase", onEphemBase);
    return () => window.removeEventListener("xuanyu-uranian-ephembase", onEphemBase);
  }, [saveDisp]);

  const measure = useCallback(() => {
    const el = chartAreaRef.current || wrapRef.current;
    if (!el) return;
    const w = el.clientWidth - (el === wrapRef.current ? 16 : 0);
    if (w > 0) setCw((prev) => (Math.abs(w - prev) > 2 ? w : prev));
    const h = chartAreaRef.current?.parentElement?.clientHeight || 0;
    if (h > 0) setCanvasHeight((prev) => (Math.abs(h - prev) > 2 ? h : prev));
  }, []);

  const onResize = useCallback(() => {
    if (typeof window === "undefined") return;
    setVw(window.innerWidth || 1200);
    setVh(window.innerHeight || 900);
    measure();
  }, [measure]);

  useEffect(() => {
    measure();
    window.addEventListener("resize", onResize);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    const target = chartAreaRef.current || wrapRef.current;
    if (target) observer?.observe(target);
    if (chartAreaRef.current?.parentElement) observer?.observe(chartAreaRef.current.parentElement);
    return () => { observer?.disconnect(); window.removeEventListener("resize", onResize); };
  }, [measure, onResize, phone, desktopFill]);
  useEffect(() => { if (active) measure(); }, [active, measure]);

  const planetSet = useMemo(() => graphicEphemerisPlanets(includeMoon), [includeMoon]);
  const reqBase = useMemo(() => {
    const chartRecord = isRecord(chart) ? chart : null;
    return hostParamsToRequestBase(hostParams || (chartRecord && (chartRecord.params || chartRecord.chartParams)) || null);
  }, [chart, hostParams]);
  const reqKey = useMemo(() => JSON.stringify({
    base: reqBase,
    startDate: start ? start.replace(/-/g, "/") : start,
    endDate: end ? end.replace(/-/g, "/") : end,
    planets: planetSet,
  }), [reqBase, start, end, planetSet]);

  useEffect(() => {
    if (!active) return;
    if (!paramsReady(reqBase)) { setNote("请先完善出生信息后查看图形星历"); setRows(null); return; }
    const range = graphicEphemerisRange(start, end);
    if (!range) { setLoading(false); setNote("请选择有效的图形星历起止日期"); setRows(null); return; }
    const payload: Record<string, unknown> = {
      ...reqBase,
      startDate: range.start.replace(/(?!^)-/g, "/"), endDate: range.end.replace(/(?!^)-/g, "/"),
      startTime: "00:00:00", endTime: "00:00:00",
      planets: planetSet, includeTransits: false,
    };
    Object.keys(payload).forEach((k) => { if (payload[k] === undefined) delete payload[k]; });
    let cancelled = false;
    setLoading(true); setNote(null); setRows(null);
    fetchGraphicEphemerisDailyPositions(payload)
      .then((daily) => {
        if (cancelled) return;
        setRows(daily as DailyEphemerisRow[]);
        setLoading(false);
        setNote(daily.length ? null : "该区间无星历数据");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setRows(null);
        setLoading(false);
        const msg = err instanceof Error ? err.message : (isRecord(err) && err.message ? String(err.message) : String(err || "星历获取失败"));
        setNote(msg);
      });
    return () => { cancelled = true; };
  }, [active, reqKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const nat = useMemo(() => natalLines(chart), [chart]);
  const isLife = mode === "life";

  const showTip = useCallback((e: React.MouseEvent, id: string, kind: string) => {
    const host = tipHostRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    setTip({ x: e.clientX - rect.left + host.scrollLeft + 14, y: e.clientY - rect.top + host.scrollTop + 14, id, kind, color: themeToneOf(id) });
  }, []);
  const hideTip = useCallback(() => setTip((t) => (t ? null : t)), []);

  const W = Math.max(680, Math.round(cw || ((vw || 1280) - 220)));
  const naturalH = Math.max(340, Math.round(Math.min((height || 720) - 66, (vh || 900) - 286)));
  const H = desktopFill && !phone && vw >= 1024 && canvasHeight > 0
    ? Math.min(naturalH, Math.max(240, canvasHeight - 64)) : naturalH;
  const mL = 46, mR = 84, mT = 14, mB = 30;
  const soft = "var(--xy-text-secondary)";
  const geom: GephemGeometry = { W, H, mL, mR, mT, mB };

  const transitView = useMemo(
    () => (isLife ? null : computeTransitView({ ...geom, rows: rows || [], planets: planetSet, base, nat })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isLife, W, H, rows, planetSet, base, nat],
  );
  const lifeView = useMemo(
    () => (isLife && nat.length ? computeLifeView({ ...geom, nat, base, lifeRate, lifeFocus }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isLife, W, H, nat, base, lifeRate, lifeFocus],
  );

  const modeControls = <div className="uranian-gephem-button-group">
    {([["transit", "行运星历"], ["life", "太阳弧生命图"]] as const).map(([m, label]) => (
      <Button key={m} size="sm" className="uranian-gephem-toggle" onClick={() => saveDisp({ mode: m })} aria-pressed={mode === m} variant={mode === m ? "default" : "outline"} type="button">{label}</Button>
    ))}
  </div>;
  const parameterControls = <>
    {!isLife ? (
      <span className="uranian-gephem-date-range">
        <ShadcnInput unstyled type="date" value={start} aria-label="起始日期" className="uranian-gephem-field"
          onChange={(e) => { if (e.target.value) setStart(e.target.value); }} />
        <span aria-hidden="true">→</span>
        <ShadcnInput unstyled type="date" value={end} aria-label="结束日期" className="uranian-gephem-field"
          onChange={(e) => { if (e.target.value) setEnd(e.target.value); }} />
      </span>
    ) : null}
    <div className="uranian-gephem-button-group">
      {([[90, "90° (H4)"], [45, "45° (H8)"], [22.5, "22.5° (H16)"]] as const).map(([b, label]) => (
        <Button key={label} size="sm" className="uranian-gephem-toggle" onClick={() => saveDisp({ base: b })} data-gephem-base={b} aria-pressed={base === b} variant={base === b ? "default" : "outline"} type="button">{label}</Button>
      ))}
    </div>
    {!isLife ? (
      <SwitchField className="uranian-gephem-moon" size="sm" label="含月亮" checked={includeMoon}
        onChange={(value) => saveDisp({ includeMoon: value })} />
    ) : null}
    {isLife ? (
      <div className="uranian-gephem-life-controls">
        <span>聚焦因子</span>
        <FieldSelect value={lifeFocus} ariaLabel="聚焦因子" className="uranian-gephem-focus"
          onChange={(value) => saveDisp({ lifeFocus: value })}
          options={nat.map((p) => ({ value: p.id, label: planetName(p.id) }))} />
        <span className="uranian-gephem-button-group">
          {([["naibod", "均日弧"], ["cardan", "59′12″"], ["oneDeg", "1°/年"]] as const).map(([r, label]) => (
            <Button key={r} size="sm" className="uranian-gephem-toggle" onClick={() => saveDisp({ lifeRate: r })} aria-pressed={lifeRate === r} variant={lifeRate === r ? "default" : "outline"} type="button">{label}</Button>
          ))}
        </span>
      </div>
    ) : (
      <span className="uranian-gephem-explanation">行运行星折叠到盘基,与本命水平线相交≈应期(最长约 366 天/次)</span>
    )}
  </>;
  const standardControls = <div data-workbench-settings="" className="uranian-gephem-controls">{modeControls}{parameterControls}</div>;

  const tipNode = tip ? (
    <div className="uranian-gephem-tooltip" style={{
      position: "absolute", left: tip.x, top: tip.y, pointerEvents: "none", zIndex: 6,
      background: "var(--xy-surface, var(--xy-surface-raised))", color: "var(--xy-text)",
      border: "1px solid var(--xy-border, rgba(148,163,184,0.4))", borderRadius: 6, padding: "3px 9px",
      fontSize: 13, whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 6, boxShadow: "0 2px 10px rgba(0,0,0,0.18)",
    }}>
      <span style={{ width: 9, height: 9, borderRadius: "50%", background: tip.color, display: "inline-block", flex: "0 0 auto" }} />
      <span>{planetName(tip.id)}（{tip.kind}）</span>
    </div>
  ) : null;

  const plot = <>
    {isLife ? (
      !nat.length ? (
        <div className="uranian-gephem-notice">请先完善出生信息（本命盘就绪后即可查看生命图）</div>
      ) : lifeView ? (
        <>
          {cw > 0 && cw < W ? <div className="uranian-gephem-scroll-hint">左右滑动查看完整图表</div> : null}
          <div ref={tipHostRef} className="uranian-gephem-plot" role="region" aria-label="太阳弧生命图，可水平滚动" tabIndex={0}>
            <UranianLifeEphemerisSvg geom={geom} base={base} nat={nat} lifeView={lifeView} showTip={showTip} hideTip={hideTip} />
            {tipNode}
          </div>
          <div style={{ color: soft, fontSize: 11, marginTop: 6 }}>
            斜线=太阳弧推进因子（同速率平行线族，加粗=聚焦因子）；虚线=本命参考；金点=聚焦因子推进线与本命线交叉，即该行星图完成之岁（悬停读数）。速率与折叠盘基可调，纯几何推算不取星历。
          </div>
        </>
      ) : null
    ) : note ? (
      <div className="uranian-gephem-notice">{note}</div>
    ) : (
      <>
        {cw > 0 && cw < W ? <div className="uranian-gephem-scroll-hint">左右滑动查看完整图表</div> : null}
        <div ref={tipHostRef} className="uranian-gephem-plot" role="region" aria-label="行运星历图，可水平滚动" tabIndex={0}>
          {loading && !rows ? <div style={{ color: soft, fontSize: 12, marginBottom: 6 }}>推算中…</div> : null}
          <UranianTransitEphemerisSvg geom={geom} base={base} nat={nat} transitView={transitView!} showTip={showTip} hideTip={hideTip} />
          {tipNode}
        </div>
        <div style={{ color: soft, fontSize: 11, marginTop: 6 }}>
          实线=行运行星(折叠盘基)；虚线=本命参考。右侧内列=本命字形、外列=行运字形(均自动避让,按行星配色)。悬停线或字形显星名。折叠位相交即该硬相位(0/90/180/270)触发期。月亮默认不画(过快)。
        </div>
      </>
    )}
  </>;
  const canvas = <WorkbenchCanvas fit="flow" className="uranian-gephem-canvas"><div ref={chartAreaRef} className="uranian-gephem-content">{plot}</div></WorkbenchCanvas>;
  const ephPlainModel = useMemo(
    () => buildEphemerisPlainModel(mode, base, lifeView?.hits?.length ?? 0, transitView?.series?.length ?? 0),
    [mode, base, lifeView?.hits?.length, transitView?.series?.length],
  );

  return <div ref={wrapRef} className="xuanyu-uranian-gephem" style={wrapStyle}>
    <DualPersonaStudioFrame
      studio="auxiliary"
      title="图形星历"
      guideSummary={ephPlainModel.guideLine}
      commandCenter={<span className="xy-telemetry-num text-xs text-xy-text-secondary">{mode === "life" ? "太阳弧终生" : "行运星历"} · {base}°折叠</span>}
      aiPrompt={ephPlainModel.aiPrompts[0]?.prompt}
      testId="aux-ephemeris-studio"
      plainDeck={({ setViewMode }) => (
        <AuxiliaryPlainDeck model={ephPlainModel} onSwitchToPro={() => setViewMode("pro")} testId="aux-ephemeris-plain-deck" />
      )}
    >
      <ResponsiveWorkbench title="图形星历" className="uranian-gephem-workbench" active={active} showDetails={false}
        desktopFill={desktopFill} desktopColumns={desktopFill ? "chart-side" : undefined}
        settings={<div className="uranian-gephem-controls uranian-gephem-mobile-settings">{parameterControls}</div>}
        stage={<><div className="uranian-gephem-mobile-mode">{modeControls}</div>{canvas}</>}
        details={null} desktopContent={desktopFill ? <>{canvas}<aside data-workbench-settings="" className="uranian-gephem-inspector">{standardControls}</aside></> : <>{standardControls}{plot}</>} />
    </DualPersonaStudioFrame>
  </div>;
}

const wrapStyle = { padding: "4px 8px" } as React.CSSProperties;
