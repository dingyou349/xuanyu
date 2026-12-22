import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ResponsiveWorkbench } from "../components/workbench/ResponsiveWorkbench";
import { useCompactViewport } from "../hooks/useCompactViewport";
import { invokeAstroPredictiveNative } from "./astroPredictiveNativeRpc";
import { loadDirectionCalculation } from "./directionCalculationCache";
import { buildPdQueryBase, writeStorage } from "./directionPanelHelpers";
import { buildVerifiedAstroRadix } from "../renderers/astro/astroOriginalRadixParams";
import {
  AstroPrimaryEventTimeline,
  originalPrimaryBirthMs,
  originalPrimaryRowAge,
} from "./AstroPrimaryEventTimeline";
import type { PdEventRow, PdQueryParams } from "./primaryDirectionEngine";
import {
  primaryEventPdOptions,
  primaryNatalKey,
  PRIMARY_EVENT_CHANGED,
  clearPrimaryEvent,
  readPrimaryEvent,
  writePrimaryEvent,
} from "./primaryEventSelection";
import {
  originalPrimaryAxisYears,
  readOriginalPrimaryAxisOverride,
} from "./astroPrimaryTimelineLayout";
import { readOriginalPdSettings } from "./pdOriginalSettings";
import { readPdSession, writePdSession } from "./pdSettingsSession";
import { parsePdCustomTerms, readSavedPdCustomTerms } from "./pdOriginalCustomTerms";
import { PrimaryDateChartPanel } from "./AstroPrimaryDateChartPanel";
import { PD_SIGNIFICATOR_OPTIONS, PD_PROMISSOR_TYPE_OPTIONS } from "./directionConstants";
import { pdExtensionOptionInertReason } from "./pdExtensionOptions";
import {
  asOptionalRecord,
  asRecord,
  asString,
  type DirectionChartLike,
  type DirectionParamsLike,
} from "./directionTypes";
import {
  rowsFromSky,
  PrimarySkySphereView,
  SkyFrameInfo,
  SkyPointTable,
  SkyCircleTable,
  SkyPrimaryDirectionTable,
  SkyHorizonDome,
  type SkyResult,
} from "./PrimarySkyDetailsViews";

interface Props {
  chartParams?: DirectionParamsLike;
  chart?: DirectionChartLike;
}

function useSky({
  chart,
  chartParams,
  axisYearsOverride,
  settingsRevision = 0,
}: {
  chart?: DirectionChartLike;
  chartParams?: DirectionParamsLike;
  axisYearsOverride?: number | null;
  settingsRevision?: number;
}) {
  const { params, hasBirth } = useMemo(() => buildVerifiedAstroRadix(chart, asOptionalRecord(chartParams)), [chart, chartParams]);
  const pd = useMemo(() => readOriginalPdSettings(chart, chartParams), [chart, chartParams, settingsRevision]);
  const prepared = useMemo(() => {
    const session = readPdSession(params);
    const chartRec = asRecord(chart);
    const chartResParams = asRecord(asRecord(chartRec.result).params);
    const chartOwnParams = asRecord(chartRec.params);
    const cpRec = asRecord(chartParams);
    const source = {
      ...asRecord(cpRec.options),
      ...cpRec,
      ...asRecord(chartResParams.options),
      ...chartResParams,
      ...asRecord(chartOwnParams.options),
      ...chartOwnParams,
      ...session,
    };
    const q = buildPdQueryBase(params, { ...pd, pdYears: axisYearsOverride ?? pd.pdYears });
    if (Array.isArray(source.pdaspects)) {
      (q as PdQueryParams & { pdaspects: number[] }).pdaspects = source.pdaspects as number[];
    }
    try {
      if ((pd.pdTerms || pd.pdFramework === "bounds" || pd.pdtype === 2 || pd.pdtype === 3) && pd.termsVariant === 4) {
        const raw =
          session.customTermsDay !== undefined
            ? JSON.stringify({ day: session.customTermsDay, night: session.customTermsNight ?? null })
            : readSavedPdCustomTerms(chart, chartParams);
        const custom = parsePdCustomTerms(raw);
        q.customTermsDay = custom.day;
        q.customTermsNight = custom.night;
      }
      return { query: q, error: "" };
    } catch (e) {
      return { query: null, error: String(e instanceof Error ? e.message : e) };
    }
  }, [params, pd, axisYearsOverride, chart, chartParams]);

  const { query } = prepared;
  const sourceId = asString(asRecord(chart).calculationId) || undefined;
  const [sky, setSky] = useState<SkyResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSky(null);
    setError(prepared.error);
    if (!hasBirth || !query) {
      setBusy(false);
      return () => { cancelled = true; };
    }
    setBusy(true);
    const request = { method: "pd_sky_geometry", params: query };
    loadDirectionCalculation(sourceId, "predictive:pd_sky_geometry", request, async () => {
      const data = await invokeAstroPredictiveNative<SkyResult>("astro_predictive_native", request);
      if (!data?.frame || !data?.points || !data?.circles || !Array.isArray(data.rows)) {
        throw Error("主限天球原生响应缺少帧、点池、圈或事件表");
      }
      return data;
    })
      .then((data) => { if (!cancelled) setSky(data); })
      .catch((e) => { if (!cancelled) setError(String(e instanceof Error ? e.message : e)); })
      .finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; };
  }, [sourceId, query, prepared.error, hasBirth]);

  return { sky, error, busy, hasBirth, query, natalParams: params };
}

function ErrorState({ error, busy, hasBirth, hasResult, onRetry }: { error: string; busy: boolean; hasBirth: boolean; hasResult: boolean; onRetry: () => void }) {
  return (
    <>
      {!hasBirth && <p role="status">缺少本命真实出生数据，不能产生主限天球几何。</p>}
      {busy && (hasResult ? <p role="status">正在更新主限天球…</p> : <TechniqueSkeleton layout="sky" scope="stage" label="主限天球" action="计算" />)}
      {error && (
        <div role="alert">
          <p>{error}</p>
          <ShadcnButton unstyled type="button" aria-label="重试天球计算" disabled={busy} onClick={onRetry}>
            重试
          </ShadcnButton>
        </div>
      )}
    </>
  );
}

export function PrimaryDirChartPanel(props: Props) {
  return <PrimaryDateChartPanel {...props} />;
}

function SphereExtensions({ query, onChange }: { query: PdQueryParams; onChange: (patch: Record<string, string[]>) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open]);

  const groups = [
    { key: "pdSignificators" as const, title: "应星扩展", options: PD_SIGNIFICATOR_OPTIONS, selected: query.pdSignificators || [] },
    { key: "pdPromissorTypes" as const, title: "迫星扩展", options: PD_PROMISSOR_TYPE_OPTIONS, selected: query.pdPromissorTypes || [] },
  ];
  const count = groups.reduce((n, group) => n + group.selected.length, 0);

  return (
    <div data-workbench-settings="" className={`primary-sky-extensions${open ? " is-open" : ""}`} ref={root}>
      <ShadcnButton
        unstyled type="button" className={`pd-btn primary-sky-ext-trigger${count ? " has-badge" : ""}`}
        aria-label={`天球扩展${count ? ` ${count}项` : ""}`} aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        扩展{count ? `·${count}` : ""}
      </ShadcnButton>
      {open && (
        <div className="primary-sky-extensions-panel" role="group" aria-label="主限天球应星与迫星扩展">
          <div className="primary-sky-extensions-title">
            <strong>主限扩展</strong>
            <ShadcnButton unstyled type="button" aria-label="关闭天球扩展" onClick={() => setOpen(false)}>关闭</ShadcnButton>
          </div>
          {groups.map((group) => (
            <section key={group.key}>
              <div className="primary-sky-extensions-heading">
                <strong>{group.title}</strong>
                <span>
                  <ShadcnButton
                    unstyled type="button" aria-label={`${group.title}全选`}
                    onClick={() =>
                      onChange({
                        [group.key]: group.options
                          .filter((o) => !pdExtensionOptionInertReason(query.pdtype ?? 0, query.pdProjection || "ptolemy", group.key, o.value) || group.selected.includes(o.value))
                          .map((o) => o.value),
                      })
                    }
                  >
                    全选
                  </ShadcnButton>
                  <ShadcnButton unstyled type="button" aria-label={`${group.title}清空`} onClick={() => onChange({ [group.key]: [] })}>
                    清空
                  </ShadcnButton>
                </span>
              </div>
              {group.options.map((option) => (
                <label key={option.value} title={pdExtensionOptionInertReason(query.pdtype ?? 0, query.pdProjection || "ptolemy", group.key, option.value)}>
                  <Checkbox
                    aria-label={option.label}
                    checked={group.selected.includes(option.value)}
                    disabled={Boolean(pdExtensionOptionInertReason(query.pdtype ?? 0, query.pdProjection || "ptolemy", group.key, option.value)) && !group.selected.includes(option.value)}
                    onCheckedChange={(checked) =>
                      onChange({
                        [group.key]: checked
                          ? [...group.selected, option.value]
                          : group.selected.filter((value) => value !== option.value),
                      })
                    }
                  />
                  {option.label}
                </label>
              ))}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export function PrimaryDirSpherePanel(props: Props) {
  const [axisYearsOverride, setAxisYearsOverride] = useState<number | null>(readOriginalPrimaryAxisOverride);
  const [settingsRevision, setSettingsRevision] = useState(0);
  const { sky, error, busy, hasBirth, query, natalParams } = useSky({ ...props, axisYearsOverride, settingsRevision });
  const phone = useCompactViewport("(max-width: 767px)");
  const [controlHost, setControlHost] = useState<HTMLElement | null>(null);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [showBelow, setShowBelow] = useState(false);
  const timelineRows = useMemo(() => (sky && query ? rowsFromSky(sky, query) : []), [sky, query]);
  const [selectedRow, setSelectedRow] = useState<PdEventRow | null>(null);
  const [autoPlayToken, setAutoPlayToken] = useState(0);

  useEffect(() => {
    if (!query) { setSelectedRow(null); return; }
    const sync = () => {
      const selected = readPrimaryEvent(natalParams);
      setSelectedRow(() => {
        if (!selected) return null;
        const row = timelineRows.find(
          (item) =>
            item.degree === selected.degree && item.date === selected.date &&
            item.promittorId === selected.promittorId && item.significatorId === selected.significatorId &&
            item.category === (selected.category || "Z"),
        );
        const settingsMatch =
          selected.frame === (query.pdFrame || "alcabitius") &&
          selected.projection === (query.pdProjection || "ptolemy") &&
          selected.timeKey === (query.pdTimeKey || "Ptolemy") &&
          JSON.stringify(primaryEventPdOptions(selected.pdOptions)) === JSON.stringify(primaryEventPdOptions(query));
        return settingsMatch ? row || null : null;
      });
    };
    sync();
    window.addEventListener(PRIMARY_EVENT_CHANGED, sync);
    return () => window.removeEventListener(PRIMARY_EVENT_CHANGED, sync);
  }, [query, natalParams, timelineRows]);

  const chooseEvent = (row: PdEventRow, autoPlay = false) => {
    if (!query || !Number.isFinite(row.degree) || !row.date) return;
    writePrimaryEvent({
      degree: row.degree, date: row.date, promittorId: row.promittorId, significatorId: row.significatorId,
      natalKey: primaryNatalKey(natalParams), frame: query.pdFrame || "alcabitius",
      projection: query.pdProjection || "ptolemy", timeKey: query.pdTimeKey || "Ptolemy",
      category: row.category, pdOptions: primaryEventPdOptions(query),
    });
    setSelectedRow(row);
    setAutoPlayToken(autoPlay ? (token) => token + 1 : 0);
  };

  const pickSource = (id: string) => {
    const candidates = timelineRows.filter((row) => row.promittorId === id || row.significatorId === id);
    if (!candidates.length || !query) return false;
    const birth = originalPrimaryBirthMs(query);
    const age = selectedRow ? originalPrimaryRowAge(selectedRow, birth) : null;
    const chosen =
      age === null
        ? candidates[0]
        : candidates.reduce((best, row) =>
            Math.abs(originalPrimaryRowAge(row, birth) - age) < Math.abs(originalPrimaryRowAge(best, birth) - age) ? row : best,
          );
    chooseEvent(chosen, true);
    return true;
  };

  const effectiveYears =
    query?.pdYears ??
    originalPrimaryAxisYears(axisYearsOverride, Number(readOriginalPdSettings(props.chart, props.chartParams).pdYears));
  const status = <ErrorState error={error} busy={busy} hasBirth={hasBirth} hasResult={Boolean(sky)} onRetry={() => setSettingsRevision((r) => r + 1)} />;
  const extensions = hasBirth && query && (
    <SphereExtensions
      query={query}
      onChange={(patch) => {
        writePdSession(natalParams, { ...readPdSession(natalParams), ...patch });
        clearPrimaryEvent();
        setSelectedRow(null);
        setAutoPlayToken(0);
        setSettingsRevision((revision) => revision + 1);
      }}
    />
  );
  const note = sky && query && ["release", "bounds"].includes(query.pdFramework || "") && (
    <p role="note" aria-label="主限天球事件来源说明">天球时间轴显示相位主限事件。释放和界行事件可到「主限法」查看。</p>
  );
  const sphere = sky && query && (
    <PrimarySkySphereView
      sky={sky} query={query} chart={props.chart} selectedRow={selectedRow}
      autoPlayToken={autoPlayToken} onPickSource={pickSource}
      controlsInPortal={phone} controlsTarget={controlHost}
    />
  );
  const timeline = sky && query && (
    <div>
      <AstroPrimaryEventTimeline
        rows={timelineRows} selectedSeq={selectedRow?.seq} params={query} axisYears={effectiveYears}
        baseYears={Number(readOriginalPdSettings(props.chart, props.chartParams).pdYears) || 100}
        axisYearsOverride={axisYearsOverride}
        onAxisYearsChange={(next) => {
          setAxisYearsOverride(next);
          writeStorage("horosa.pdsphere.axisYears", next === null ? "" : String(next));
        }}
        disabled={busy || Boolean(error)}
        onSelect={(row, autoPlay) => {
          chooseEvent(row, Boolean(autoPlay));
          if (phone && autoPlay) setTimelineOpen(false);
        }}
      />
      <details className="primary-sky-details">
        <summary>地平投影与星体坐标</summary>
        <SkyFrameInfo sky={sky} />
        <label>
          <Checkbox aria-label="显示地平线下星体" checked={showBelow} onCheckedChange={(checked) => setShowBelow(checked)} />
          显示地平线下星体
        </label>
        <SkyHorizonDome sky={sky} showBelow={showBelow} />
        <SkyPointTable sky={sky} />
        <SkyCircleTable sky={sky} />
        <SkyPrimaryDirectionTable sky={sky} />
      </details>
    </div>
  );

  return (
    <ResponsiveWorkbench
      loadingSkeleton={{ layout: "sky" }}
      initialLoading={hasBirth && Boolean(query) && !sky && !error}
      title="主限天球"
      workspaceLabel="原生主限天球本命地平投影"
      className="technique-sub-panel direction-primary-sphere"
      overlayClassName="primary-sphere-mobile-overlay"
      settings={<>{extensions}<div ref={setControlHost} /></>}
      stage={<>{status}{note}{sphere}</>}
      details={timeline}
      detailsLabel="时间轴"
      showSettings={Boolean(sky && query)}
      showDetails={Boolean(sky && query)}
      detailsOpen={timelineOpen}
      onDetailsOpenChange={setTimelineOpen}
      desktopContent={<>{status}{extensions}{note}{sphere}{timeline}</>}
    />
  );
}
