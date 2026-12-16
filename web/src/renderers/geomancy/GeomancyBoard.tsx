import { Button } from "@/components/ui/button";
import { FieldSelect, type FieldSelectOption } from "@/components/shared";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import { useEffect, useRef, useState } from "react";

import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { ResultShell } from "../result-shell/ResultShell";
import { CnyibuDualPersonaWrapper } from "../divination/CnyibuDualPersonaWrapper";
import { literal, object } from "../../utils/resultValue";
import { readGeomancyShield } from "../../platform/geomancy/shield";
import { planetaryResultMatches, readPlanetaryChart } from "../../platform/geomancy/planetary";
import { projectionResultMatches, readByTwelves, realProjectionFallsBack } from "../../platform/geomancy/projection";
import { hakataResultMatches, readHakata } from "../../platform/geomancy/hakata";
import { readSikidy, sikidyResultMatches } from "../../platform/geomancy/sikidy";
import { readIfa, ifaResultMatches } from "../../platform/geomancy/ifa";
import { GEOMANCY_SETTINGS_KEY, readGeomancyDisplayPreferences, writeGeomancyDisplayPreferences, type GeomancyDisplayPreferences } from "../../platform/geomancy/displayPreferences";
import {
  GEOMANCY_HISTORY_KEY, geomancyHistoryReplay, geomancyReplayMatches, geomancyReplayOptionsMatch, makeGeomancyHistoryEntry,
  readGeomancyHistory, writeGeomancyHistory, type GeomancyReplay,
} from "../../platform/geomancy/history";
import { buildManticVerbatimSnapshot, saveManticSnapshot } from "../../ai/original/mantic/index";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { GeoMancySettings, geomancyCanRecast, type GeoMancySettingsHandle } from "./GeomancySettings";
import { GeoMancyInfoPanel } from "./GeomancyInfoPanel";
import { GeoMancyHouseWheel } from "./GeomancyHouseWheel";
import { GeoMancyPlanetaryWheel } from "./GeomancyPlanetaryWheel";
import { GeoMancyHakata } from "./GeomancyHakata";
import { GeoMancySikidy } from "./GeomancySikidy";
import { GeoMancyIfa } from "./GeomancyIfa";
import { GeoMancyHouseLayouts, type GeoMancyHouseLayout } from "./GeomancyHouseLayouts";
import { GEO_PYRAMID_TRIAD_IDS, GeoMancyPyramid, type GeoMancyPyramidLine } from "./GeomancyPyramid";
import { GeoMancyFigureMarks } from "./GeomancyFigureMarks";
import { TenancyMark } from "./GeomancyReferenceDetails";
import { haptic } from "../../mobile/mobileHaptics";
import "./geomancy-shield.css";

/**
 * 地占（geomancy）结果面板。
 *
 * 护盾来自当前 reading.figures16；result.figures 是不随起盘变化的图形目录。
 */

const SLOTS = ["母一", "母二", "母三", "母四", "女一", "女二", "女三", "女四", "甥一", "甥二", "甥三", "甥四", "右见证", "左见证", "判官", "调和者"];
const GROUPS = ["四母", "四女", "四甥", "见证·判官"];
const TIME_BY_SLOT: Record<number, string> = { 12: "过去", 13: "未来", 14: "现在" };
const PLANETARY_DEFAULTS: Record<string, unknown> = { planetaryChart: false, planetaryChartZodiac: "classical", planetaryChartNodes: false, planetaryChartExtras: false };
type GeomancyView = "shield" | "pyramid" | "wheel" | "planetary" | "hakata" | "sikidy" | "ifa" | GeoMancyHouseLayout;
const VIEW_LABELS: Record<GeomancyView, string> = {
  shield: "护盾方盘", pyramid: "金字塔盘", wheel: "十二宫盘", square: "方形宫盘", north: "北印度式", medieval: "中世纪盘",
  planetary: "行星地占盘", sikidy: "异或表盘", hakata: "四片盘", ifa: "结构对照盘",
};
const STANDARD_VIEWS: GeomancyView[] = ["shield", "pyramid", "wheel", "square", "north", "medieval"];

export function GeoMancyBoard({ chart, result, onRecalculate, calculating = false }: {
  chart?: unknown; result: Record<string, unknown>; onRecalculate?: (params: Record<string, unknown>) => void; calculating?: boolean;
}) {
  const [centerView, setCenterView] = useState<GeomancyView>("shield");
  const phone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false);
  const fitHeight = useMediaQuery(RESPONSIVE_QUERIES.shellDesktop) && Boolean(onRecalculate);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [mobileCastError, setMobileCastError] = useState("");
  const [centerViewTouched, setCenterViewTouched] = useState(false);
  const [selectedShieldIndex, setSelectedShieldIndex] = useState<number | null>(null);
  const [tapPulseKey, setTapPulseKey] = useState(0);
  function selectView(view: GeomancyView) {
    haptic("selection");
    setCenterViewTouched(true);
    setCenterView(view);
  }
  const [pyramidLine, setPyramidLine] = useState<GeoMancyPyramidLine>("fire");
  const [pyramidSelected, setPyramidSelected] = useState<string | null>(null);
  const [pyramidJump, setPyramidJump] = useState(0);
  const pendingPyramidJump = useRef(false);
  const focusPyramidAfterDetails = useRef(false);
  const resultRef = useRef<HTMLDivElement>(null);
  const [pendingSourceResult, setPendingSourceResult] = useState<Record<string, unknown> | null>(null);
  const [sourceQueued, setSourceQueued] = useState(false);
  const [history, setHistory] = useState(readGeomancyHistory);
  const [displayPreferences, setDisplayPreferences] = useState(readGeomancyDisplayPreferences);
  const lastRecordedResult = useRef<Record<string, unknown> | null>(null);
  const pendingReplay = useRef<GeomancyReplay | null>(null);
  const pendingTurn = useRef<{ value: number | undefined } | null>(null);
  const pendingPlanetary = useRef<Record<string, unknown> | null>(null);
  const pendingProjection = useRef<{ value: unknown; ascSource: unknown; houseSystem: unknown } | null>(null);
  const settingsRef = useRef<GeoMancySettingsHandle>(null);
  const [replayRevision, setReplayRevision] = useState(0);
  const [replayStartRevision, setReplayStartRevision] = useState(0);
  const shield = readGeomancyShield(result);
  const reading = object(result.reading);
  const settings = object(reading.settings);
  const params = object(object(chart).params);
  const chartOptions = object(params.options);
  const planetaryEnabled = settings.planetary_chart === true;
  const planetary = readPlanetaryChart(reading);
  const hakata = readHakata(reading);
  const validHakata = hakataResultMatches(reading, chartOptions);
  const sikidy = readSikidy(reading);
  const validSikidy = sikidyResultMatches(reading, chartOptions);
  const ifaMode = chartOptions.tradition === "ifa" || reading.profileId === "ifa" || settings.chart_mode === "ifa"
    || reading.ifa != null || reading.structuralOnly === true;
  const ifa = readIfa(reading), validIfa = ifaResultMatches(reading, chartOptions);
  const unavailableView = (centerView === "planetary" && !planetaryEnabled) || (centerView === "hakata" && !hakata)
    || (centerView === "sikidy" && (!sikidy || !validSikidy)) || (centerView === "ifa" && !ifaMode);
  const visibleView = ifaMode && (!validIfa || !centerViewTouched) ? "ifa" : unavailableView ? "shield" : centerView;
  // An incomplete or stale structural response must not fall back to European interpretations.
  const infoResult = ifaMode && !validIfa
    ? { ...result, reading:{ ...reading, structuralOnly:true, ifa:{}, culturalNotice:undefined } } : result;
  const requestedTurn = object(params.options).turnTo;
  const derivedTurn = object(reading.derived).turn_to;
  const hasReplayLocation = [params.date, params.time, params.zone].every((value) => typeof value === "string" && value.trim())
    && typeof params.latitude === "number" && Number.isFinite(params.latitude) && Math.abs(params.latitude) <= 90
    && typeof params.longitude === "number" && Number.isFinite(params.longitude) && Math.abs(params.longitude) <= 180;

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === GEOMANCY_HISTORY_KEY || event.key === null) setHistory(readGeomancyHistory());
      if (event.key === GEOMANCY_SETTINGS_KEY || event.key === null) setDisplayPreferences(readGeomancyDisplayPreferences());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function updateDisplayPreferences(patch: Partial<GeomancyDisplayPreferences>) {
    setDisplayPreferences((current) => ({ ...current, ...patch }));
    writeGeomancyDisplayPreferences(patch);
  }

  useEffect(() => {
    if (sourceQueued || calculating || !pendingSourceResult || pendingSourceResult === result || !shield || !validHakata || !validSikidy || !validIfa) return;
    if (pendingPlanetary.current) {
      const actual = object(object(object(chart).params).options), expected = pendingPlanetary.current;
      if (!Object.keys(expected).every((key) => (actual[key] ?? PLANETARY_DEFAULTS[key]) === expected[key])
          || !planetaryResultMatches(reading, expected)) return;
      pendingPlanetary.current = null;
    }
    if (pendingProjection.current) {
      const actual = object(object(object(chart).params).options);
      if ((actual.houseProjection ?? undefined) !== pendingProjection.current.value
          || (actual.ascSource ?? undefined) !== pendingProjection.current.ascSource
          || (actual.houseSystem ?? undefined) !== pendingProjection.current.houseSystem
          || !projectionResultMatches(reading, actual)) return;
      pendingProjection.current = null;
    }
    if (pendingTurn.current) {
      const expected = pendingTurn.current.value;
      const actual = object(object(chart).params).options;
      const derived = object(reading.derived);
      if ((object(actual).turnTo ?? undefined) !== expected
          || (expected === undefined ? Object.keys(derived).length > 0 : derived.turn_to !== expected)) return;
      pendingTurn.current = null;
    }
    if (pendingReplay.current) {
      const entry = makeGeomancyHistoryEntry(chart, reading);
      if (!entry || !geomancyReplayMatches(pendingReplay.current, entry)) return;
      pendingReplay.current = null;
      setReplayRevision((revision) => revision + 1);
    }
    setPendingSourceResult(null);
  }, [chart, result, calculating, pendingSourceResult, sourceQueued, Boolean(shield), validHakata, validSikidy, validIfa]);

  useEffect(() => {
    if (!shield || calculating || pendingSourceResult || sourceQueued || lastRecordedResult.current === result) return;
    const entry = makeGeomancyHistoryEntry(chart, reading);
    if (!entry) return;
    lastRecordedResult.current = result;
    setHistory(writeGeomancyHistory(entry));
  }, [chart, result, calculating, pendingSourceResult, sourceQueued, Boolean(shield)]);

  function replayHistory(value: unknown) {
    if (!onRecalculate || calculating || sourceQueued || !hasReplayLocation) return;
    const replay = geomancyHistoryReplay(value).replay;
    if (!replay) return;
    pendingTurn.current = null;
    pendingPlanetary.current = null;
    pendingProjection.current = null;
    pendingReplay.current = replay;
    setPendingSourceResult(result);
    setReplayStartRevision((revision) => revision + 1);
    onRecalculate({ date:params.date, time:params.time, zone:params.zone,
      latitude:params.latitude, longitude:params.longitude, cityName:params.cityName || params.place || `${params.latitude}, ${params.longitude}`,
      options:replay.options });
  }

  useEffect(() => {
    if (calculating || pendingSourceResult || sourceQueued || !validHakata || !validSikidy || !validIfa || !planetaryResultMatches(reading, chartOptions) || !projectionResultMatches(reading, chartOptions)) {
      invalidateTechniqueSnapshot("geomancy");
      return;
    }
    const snapshot = buildManticVerbatimSnapshot("geomancy", result);
    if (!snapshot) {
      invalidateTechniqueSnapshot("geomancy");
      return;
    }
    saveManticSnapshot("geomancy", () => snapshot, ifaMode ? "结构对照盘" : "护盾方盘");
  }, [chart, result, calculating, pendingSourceResult, sourceQueued]);

  useEffect(() => {
    if (!planetaryEnabled && centerView === "planetary") setCenterView("shield");
  }, [planetaryEnabled, centerView]);

  useEffect(() => {
    if (!pendingPyramidJump.current || centerView !== "pyramid") return;
    pendingPyramidJump.current = false;
    const node = resultRef.current?.querySelector<SVGElement>(`[data-node="${pyramidSelected}"]`);
    node?.focus({ preventScroll: true });
    (node || resultRef.current)?.scrollIntoView?.({ block: "center", inline: "center", behavior: "auto" });
  }, [centerView, pyramidSelected, pyramidJump]);

  if (!shield) {
    return (
      <ResultShell kind="geomancy" as="main" rootClassName="xy-geomancy" ariaLabel="地占结果">
        <section className="result-block xy-result-block" data-testid="geomancy-degrade">
          <h3>地占护盾暂无数据</h3>
          <p role="status">当前起盘的护盾图形缺失或不完整，无法显示盘面。</p>
        </section>
      </ResultShell>
    );
  }
  const settingsPanel = onRecalculate ? <GeoMancySettings ref={settingsRef} chart={chart} reading={reading} calculating={calculating} replayRevision={replayRevision} replayStartRevision={replayStartRevision}
        showUnicodeGlyph={displayPreferences.showUnicodeGlyph} onShowUnicodeGlyphChange={(value) => updateDisplayPreferences({ showUnicodeGlyph: value })}
        onRecalculate={(nextParams) => {
          setMobileCastError("");
          if (pendingReplay.current && !geomancyReplayOptionsMatch(pendingReplay.current, object(nextParams).options)) pendingReplay.current = null;
          if (pendingTurn.current && (object(object(nextParams).options).turnTo ?? undefined) !== pendingTurn.current.value) pendingTurn.current = null;
          const next = object(object(nextParams).options);
          // Every new request replaces the previous projection intent, including
          // a retry that returns to the projection of the last successful chart.
          pendingProjection.current = { value: next.houseProjection ?? undefined, ascSource: next.ascSource ?? undefined, houseSystem: next.houseSystem ?? undefined };
          pendingPlanetary.current = planetaryResultMatches(reading, next) ? null
            : Object.fromEntries(Object.keys(PLANETARY_DEFAULTS).map((key) => [key, next[key] ?? PLANETARY_DEFAULTS[key]]));
          onRecalculate(nextParams);
        }}
        onSourceChange={() => setPendingSourceResult(result)} onSourceQueuedChange={setSourceQueued} /> : null;
  const views = [...STANDARD_VIEWS];
  if (planetaryEnabled) views.push("planetary");
  if (sikidy && validSikidy) views.push("sikidy");
  if (hakata && validHakata) views.push("hakata");
  if (ifaMode && validIfa) views.push("ifa");
  const viewOptions: FieldSelectOption<GeomancyView>[] = views.map(value => ({ value, label: VIEW_LABELS[value] }));
  const canSwitchView = !ifaMode || validIfa;
  const shieldCaption = `${shield.reconciler ? "十六" : "十五"}图形${shield.direction === "RTL" ? " · 自右向左" : ""}`;
  const stage = <div className="xy-geomancy-result" ref={resultRef}>
      <header className="xy-geomancy-stage-head">
        <h3>{visibleView === "shield" ? `护盾方盘 · ${shieldCaption}` : VIEW_LABELS[visibleView]}</h3>
        {typeof reading.question === "string" && reading.question.trim() && <p className="xy-geomancy-question">问题：{reading.question}</p>}
        {phone ? (canSwitchView || onRecalculate) && <div className="xy-geomancy-mobile-actions">
          {canSwitchView && <FieldSelect ariaLabel="地占盘式" value={visibleView} onChange={selectView} options={viewOptions} />}
          {onRecalculate && <Button disabled={calculating} onClick={() => {
            const err = settingsRef.current?.cast() || "";
            setMobileCastError(err);
            if (!err) haptic("medium");
          }} type="button">起盘</Button>}
        </div> : canSwitchView && <div className="xy-geomancy-view-switch" role="group" aria-label="地占盘式">
          {viewOptions.map(({ value, label }) => <Button key={value} size="sm" onClick={() => selectView(value)}
            aria-pressed={visibleView === value} variant={visibleView === value ? "default" : "ghost"} type="button">{label}</Button>)}
        </div>}
      </header>
      {mobileCastError && phone && <p role="alert" className="xy-geomancy-warning">{mobileCastError}</p>}
      {pendingSourceResult || sourceQueued ? <p role="status" className="xy-geomancy-warning">新的起盘尚未完成；当前显示上一盘结果，重新起盘后即可用于灵枢问策。</p>
        : calculating && <p role="status" className="xy-geomancy-warning">正在重算，当前显示上一次成功的盘面。</p>}
      {reading.profileId === "hakata" && !hakata && <p role="alert" className="xy-geomancy-warning">四片盘数据缺失或不完整，无法显示或记录。</p>}
      {(reading.profileId === "sikidy" || chartOptions.tradition === "sikidy" || reading.sikidy != null) && !validSikidy &&
        <p role="alert" className="xy-geomancy-warning">异或表盘数据缺失或不完整，或与当前请求不符，无法显示或记录。</p>}
      {ifaMode && !validIfa && <p role="alert" className="xy-geomancy-warning">结构对照数据缺失或不完整，或与当前请求不符，无法显示或记录。</p>}
      {settings.real_chart_requested === true && settings.real_chart_available === false &&
        <p role="alert" className="xy-geomancy-warning">星历不可用或所问时地不完整，已回落图形取法。</p>}
      {settings.real_chart_available === true && realProjectionFallsBack(reading) &&
        <p role="alert" className="xy-geomancy-warning">星体落宫计算不可用，落星已回落图形甲法。</p>}
      {settings.house_projection === "real_ephemeris" && settings.real_chart_available === true && !realProjectionFallsBack(reading) && object(reading.astroErection).asc_source !== "real_chart" &&
        <p className="xy-geomancy-projection-hint">真实落宫按所选时地的宫头计算；宫盘仍采用图形上升，两者取法不同。</p>}
      {ifaMode && validIfa && visibleView !== "ifa" && <div className="xy-geomancy-ifa-notice">
        <p>{ifa?.cultural_notice}</p><p>以下为独立地占参考盘，其图形及判读不作为结构对照占断。</p>
      </div>}
      {(visibleView === "shield" || visibleView === "pyramid") && (settings.house_projection === "astro_from_chart" || settings.house_projection === "astro_bytwelves" || settings.house_projection === "real_ephemeris") &&
        <p className="xy-geomancy-projection-hint">已选{settings.house_projection === "astro_from_chart" ? "占星定局甲" : settings.house_projection === "astro_bytwelves" ? "占星定局乙" : "真实星历落星"}：本式非十二宫盘，不呈现落星；切至宫位盘可见。</p>}
      {!ifaMode && reading.haltedOnFirstMother === true && <p role="status" className="xy-geomancy-warning">首母中止：依所选传本，此占应中止，以下结果仅供参考。</p>}
      <div className="xy-geomancy-canvas" data-geomancy-view={visibleView}>
        {visibleView === "ifa" ? (ifa && validIfa ? <GeoMancyIfa result={ifa} /> : null)
          : visibleView === "shield" ? <div className="xy-geomancy-shield" key={`shield-${String(reading.seed ?? "")}-${shield.figures[14]?.nameEn ?? ""}`}>
          {GROUPS.map((group, groupIndex) => (
            <div className="xy-geomancy-group" data-cascade-group={groupIndex} role="group" aria-label={group} key={group}>
              <h4>{group}</h4>
              <div className="xy-geomancy-row">
                {Array.from({ length: 4 }, (_, column) => {
                  const index = groupIndex * 4 + (shield.direction === "RTL" ? 3 - column : column);
                  const figure = shield.figures[index];
                  const slot = SLOTS[index];
                  const name = figure?.nameZh || figure?.nameEn || figure?.displayName || "";
                  const secondary = figure?.displayName || figure?.nameEn || "";
                  const tone = literal(object(figure).tone).toLowerCase();
                  const isSelected = selectedShieldIndex === index;
                  const tapCell = () => {
                    haptic("selection");
                    setSelectedShieldIndex((prev) => (prev === index ? null : index));
                    setTapPulseKey((k) => k + 1);
                  };
                  return (
                    <article
                      className={`xy-geomancy-cell${isSelected ? " is-selected" : ""}`}
                      aria-label={slot}
                      data-judge={index === 14 || undefined}
                      data-selected={isSelected || undefined}
                      data-tap-pulse={isSelected ? tapPulseKey : undefined}
                      data-figure-tone={tone === "good" || tone === "bad" ? tone : undefined}
                      tabIndex={0}
                      onClick={tapCell}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tapCell(); } }}
                      key={slot}
                    >
                      <div className="xy-geomancy-slot">
                        <span className="whitespace-nowrap">{slot}<TenancyMark entries={object(reading.technique).tenancy} position={index + 1} figureName={figure?.nameEn} /></span>
                        {TIME_BY_SLOT[index] && <small className="xy-geomancy-slot-time">{TIME_BY_SLOT[index]}</small>}
                      </div>
                      {figure ? (
                        <>
                          <GeoMancyFigureMarks name={name} dots={figure.dots} style={String(settings.mark_style || "dots")} />
                          <div className="xy-geomancy-figure-name">
                            <strong>{name}</strong>
                            {secondary && secondary !== name && <span className="xy-geomancy-secondary">{secondary}</span>}
                          </div>
                        </>
                      ) : <span className="xy-geomancy-secondary">不取调和者</span>}
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </div> : visibleView === "sikidy" ? (sikidy ? <GeoMancySikidy result={sikidy} /> : null)
          : visibleView === "hakata" ? (hakata ? <GeoMancyHakata result={hakata} /> : null)
          : visibleView === "pyramid" ? <GeoMancyPyramid reading={reading} requestedLine={pyramidLine} onLineChange={setPyramidLine} selected={pyramidSelected} onSelect={setPyramidSelected} />
          : visibleView !== "planetary" && settings.house_projection === "astro_bytwelves" && !readByTwelves(reading)
            ? <p role="status">定局乙落星数据缺失或不完整，无法显示宫盘。</p>
          : visibleView !== "planetary" && settings.house_projection === "real_ephemeris" && !projectionResultMatches(reading, {})
            ? <p role="status">真实星历落星数据缺失或不完整，无法显示宫盘。</p>
          : visibleView === "wheel" ? <GeoMancyHouseWheel reading={reading} /> : visibleView === "planetary" ? <GeoMancyPlanetaryWheel chart={planetary} rtl={shield.direction === "RTL"} />
            : <GeoMancyHouseLayouts reading={reading} layout={visibleView} fitHeight={fitHeight} />}
      </div>
      </div>;
  const details = <GeoMancyInfoPanel result={infoResult} history={history} historyBusy={calculating || sourceQueued} structuralCatalog={ifaMode && validIfa}
        showUnicodeGlyph={displayPreferences.showUnicodeGlyph} triangleSchool={displayPreferences.triangleSchool}
        onTriangleSchoolChange={(value) => updateDisplayPreferences({ triangleSchool: value })}
        turnTo={typeof requestedTurn === "number" ? requestedTurn
          : !onRecalculate && typeof derivedTurn === "number" ? derivedTurn : undefined}
        turnDisabled={!onRecalculate || !hasReplayLocation || !geomancyCanRecast(reading, object(params.options), calculating)}
        onTurnChange={onRecalculate ? (turn) => {
          if (!hasReplayLocation || !settingsRef.current || !geomancyCanRecast(reading, object(params.options), calculating)) return;
          pendingReplay.current = null;
          pendingTurn.current = { value: turn };
          setPendingSourceResult(result);
          settingsRef.current.recast({ turnTo: turn });
        } : undefined}
        historyReplayReason={!hasReplayLocation ? "当前盘的时间或地点不完整，暂不能回放" : undefined}
        onReplay={onRecalculate ? replayHistory : undefined} onSelectTriad={(index) => {
        const id = GEO_PYRAMID_TRIAD_IDS[index];
        if (id) {
          focusPyramidAfterDetails.current = phone;
          setDetailsOpen(false);
          pendingPyramidJump.current = true;
          setPyramidSelected(id);
          selectView("pyramid");
          setPyramidJump((revision) => revision + 1);
        }
      }} />;
  return <CnyibuDualPersonaWrapper kind="geomancy" title="西方地占术" result={infoResult || result}>
  <ResultShell kind="geomancy" as="main" rootClassName="xy-geomancy xy-workbench-frame" ariaLabel="地占结果">
    <TechniqueQuickFunctions kind="geomancy" label="地占" save hasResult={Boolean(shield || validHakata || validSikidy || validIfa) && !calculating && !sourceQueued}
      actions={[{ label: "起盘", desktopOnly: true, onClick: () => setMobileCastError(settingsRef.current?.cast() || ""), disabled: !onRecalculate || calculating }]} />
    <ResponsiveWorkbench desktopColumns={onRecalculate ? "standard" : undefined} desktopFill={Boolean(onRecalculate)} title="地占" className={`xy-geomancy-layout${onRecalculate ? "" : " is-readonly"}`}
      showSettings={Boolean(onRecalculate)} settings={settingsPanel} stage={stage} details={details}
      settingsOpen={settingsOpen} onSettingsOpenChange={(open) => { setSettingsOpen(open); if (open) setMobileCastError(""); }}
      detailsOpen={detailsOpen} onDetailsOpenChange={setDetailsOpen} detailsFinalFocus={() => {
        if (!focusPyramidAfterDetails.current) return null;
        focusPyramidAfterDetails.current = false;
        return false;
      }} />
  </ResultShell>
  </CnyibuDualPersonaWrapper>;
}
