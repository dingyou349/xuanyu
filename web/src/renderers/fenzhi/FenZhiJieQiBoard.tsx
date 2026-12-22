import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { StudioWorkspaceShell } from "@/components/workbench";
import { Button } from "@/components/ui/button";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { useStudioPreferences } from "../../hooks/useStudioPreferences";
import { RESPONSIVE_QUERIES } from "../../design/breakpoints";
import { resolveSolarTerm } from "../../design/solarTerms";
import { requestQuickAsk } from "../../ai/quickAskBridge";
import type { Chart } from "../../types";
import { SOLAR_TERMS_24 } from "../../platform/jieqiYear";
import { GLOBAL_SETTINGS_EVENT } from "../../shell/globalSettings";
import { SpaceChart, type SpaceWorkbenchSlots } from "../../SpaceChart";
import type { SuZhanWorkbenchModel } from "../suzhan/SuZhanPanel";
import { useRelativeWheelSettings } from "../relative/useRelativeWheelSettings";
import { useDivinationClassical } from "../horary/useDivinationClassical";
import { FENZHI_YEAR_LIMIT, FenZhiSettings } from "./FenZhiSettings";
import {
  buildFenzhiTermAiPrompt,
  formatEraYearLabel,
  type FenzhiSeasonFilter,
} from "./fenzhiPlainCopy";
import {
  OVERVIEW,
  formatCompactGeoCoord,
  readDayRules,
  requestKey,
  sourceChartOptions,
  sourcePlace,
  type FenZhiChartView,
  type FenZhiView,
  type SourceParams,
} from "./fenzhiTypes";
import { useFenZhiData } from "./useFenZhiData";
import { FenZhiStageView } from "./FenZhiStageView";
import { FenZhiDeckBody, FenZhiDesktopCommandBar, FenZhiMobileOverlays } from "./FenZhiChrome";
import "@/styles/modules/fenzhi/fenzhi-studio.css";
import "@/styles/modules/fenzhi/fenzhi-ios27.css";

export function FenZhiJieQiBoard({ result, source }: { result?: unknown; source?: Chart["params"] }) {
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const { viewMode, setViewMode, pinnedSidebar, togglePinnedSidebar, isWideDesktop } = useStudioPreferences("fenzhi");
  const isPro = viewMode === "pro";
  const canPinSidebar = !phone && (isPro || isWideDesktop);

  const tabsId = useId();
  const settingsTriggerRef = useRef<HTMLElement | null>(null);

  const currentYear = new Date().getFullYear();
  const currentRealTermName = useMemo(() => resolveSolarTerm()?.current.name ?? null, []);
  const sourceYear = Number(String(source?.date ?? "").match(/^-?\d+(?=[/-])/u)?.[0]) || currentYear;
  const seed = useMemo(() => ({ year: sourceYear, place: sourcePlace(source) }), [
    sourceYear,
    source?.date,
    source?.time,
    source?.latitude,
    source?.lat,
    source?.longitude,
    source?.lon,
    source?.zone,
    source?.cityName,
    source?.place,
  ]);
  const sourceParams = source as SourceParams | undefined;
  const incomingOptions = useMemo(() => sourceChartOptions(sourceParams), [sourceParams]);

  const [appliedSource, setAppliedSource] = useState(seed);
  const [appliedOptions, setAppliedOptions] = useState(incomingOptions);
  const [ad, setAd] = useState<"AD" | "BC">(seed.year < 0 ? "BC" : "AD");
  const [year, setYear] = useState(Math.abs(seed.year));
  const [yearDraft, setYearDraft] = useState(String(year));
  const [place, setPlace] = useState(seed.place);
  const [chartOptions, setChartOptions] = useState(incomingOptions);
  const [dayRules, setDayRules] = useState(readDayRules);
  const [seasonFilter, setSeasonFilter] = useState<FenzhiSeasonFilter>("all");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [suzhanModel, setSuzhanModel] = useState<SuZhanWorkbenchModel | null>(null);

  useEffect(() => {
    const update = () => setDayRules(readDayRules());
    window.addEventListener(GLOBAL_SETTINGS_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(GLOBAL_SETTINGS_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);

  // A different source moment or place reseeds the workspace; display-only changes keep the selected year and location.
  if (appliedSource !== seed) {
    setAppliedSource(seed);
    setAd(seed.year < 0 ? "BC" : "AD");
    setYear(Math.abs(seed.year));
    setYearDraft(String(Math.abs(seed.year)));
    setPlace(seed.place);
  }
  if (requestKey(appliedOptions) !== requestKey(incomingOptions)) {
    setAppliedOptions(incomingOptions);
    setChartOptions(incomingOptions);
  }

  const yearValue = (era: "AD" | "BC" = ad) => {
    const value = Number(yearDraft);
    return /^\d+$/.test(yearDraft) && Number.isInteger(value) && value >= 1 && value <= FENZHI_YEAR_LIMIT[era]
      ? value
      : Math.min(year, FENZHI_YEAR_LIMIT[era]);
  };
  const applyYear = (value: number) => {
    setAd(value < 0 ? "BC" : "AD");
    setYear(Math.abs(value));
    setYearDraft(String(Math.abs(value)));
  };
  const commitYear = (era: "AD" | "BC" = ad) => applyYear((era === "BC" ? -1 : 1) * yearValue(era));
  const signedYear = (ad === "BC" ? -1 : 1) * year;
  const yearLabel = formatEraYearLabel(ad, year);
  const shiftYear = (direction: -1 | 1) => {
    const next = (ad === "BC" ? -1 : 1) * yearValue() + direction || direction;
    if (next >= -FENZHI_YEAR_LIMIT.BC && next <= FENZHI_YEAR_LIMIT.AD) applyYear(next);
  };
  const returnToCurrentYear = () => applyYear(currentYear);

  const [view, setView] = useState<FenZhiView>(OVERVIEW);
  const [selectedTerm, setSelectedTerm] = useState("春分");
  const [viewOpen, setViewOpen] = useState(false);

  const focusTermOnly = useCallback((term: string) => {
    setSelectedTerm(term);
  }, []);

  const openTermInView = useCallback((term: string, targetView: FenZhiChartView = "星盘") => {
    setSelectedTerm(term);
    setView(targetView);
  }, []);

  const selectTerm = useCallback(
    (term: string) => {
      setSelectedTerm(term);
      if (view === OVERVIEW) setView("星盘");
    },
    [view],
  );

  const wheelSettings = useRelativeWheelSettings();
  const { values: classical, backendOverrides } = useDivinationClassical(sourceParams);

  const data = useFenZhiData({
    ad,
    year,
    signedYear,
    place,
    view,
    selectedTerm,
    chartOptions,
    dayRules,
    backendOverrides,
    sourceParams,
  });

  const stepSelectedTerm = useCallback(
    (delta: -1 | 1) => {
      const list = data.termNames.length ? data.termNames : SOLAR_TERMS_24;
      const idx = list.indexOf(selectedTerm);
      const nextIdx = idx < 0 ? 0 : (idx + delta + list.length) % list.length;
      setSelectedTerm(list[nextIdx]);
    },
    [data.termNames, selectedTerm],
  );

  const selectedRow = useMemo(
    () => data.termsList.find((term) => term.jieqi === selectedTerm),
    [data.termsList, selectedTerm],
  );
  const stamp =
    data.seasonalChart?.params?.date && data.seasonalChart?.params?.time
      ? `${data.seasonalChart.params.date} ${data.seasonalChart.params.time}`
      : selectedRow?.time;
  const coordSummary = `${formatCompactGeoCoord(place.longitude, "E", "W")} · ${formatCompactGeoCoord(place.latitude, "N", "S")}`;
  const placeDisplay = place.name ? `${place.name} · ${coordSummary}` : coordSummary;
  const isCurrentYear = ad === "AD" && year === currentYear;

  const triggerAskAi = useCallback(
    (customPrompt?: string) => {
      const prompt = customPrompt ?? buildFenzhiTermAiPrompt(selectedRow, selectedTerm, yearLabel, place.name || "当前坐标");
      requestQuickAsk({ origin: "workbench", prompt });
    },
    [selectedRow, selectedTerm, yearLabel, place.name],
  );

  const settingsNode = (
    <FenZhiSettings
      era={ad}
      draft={yearDraft}
      currentYear={currentYear}
      place={place}
      options={chartOptions}
      onEraChange={commitYear}
      onDraftChange={setYearDraft}
      onCommitYear={() => commitYear()}
      onShiftYear={shiftYear}
      onThisYear={returnToCurrentYear}
      onPlaceChange={setPlace}
      onOptionsChange={(patch) => setChartOptions((previous) => ({ ...previous, ...patch }))}
    />
  );

  const suzhanActive = view === "宿盘" && !data.seasonLoading && !data.seasonError;
  const yearTableButton = (
    <Button type="button" size="sm" variant="outline" onClick={() => setView(OVERVIEW)}>
      <ArrowLeft size={14} aria-hidden="true" />
      <span>年表</span>
    </Button>
  );

  const handleOpenSettingsFromBar = useCallback(
    (trigger: HTMLElement | null) => {
      settingsTriggerRef.current = trigger;
      if (canPinSidebar && pinnedSidebar && trigger?.classList.contains("fenzhi-place-chip-btn")) return;
      setSettingsOpen(true);
    },
    [canPinSidebar, pinnedSidebar],
  );

  const desktopCommandBar = !phone ? (
    <FenZhiDesktopCommandBar
      view={view}
      viewMode={viewMode}
      yearLabel={yearLabel}
      place={place}
      placeDisplay={placeDisplay}
      hasResult={view === OVERVIEW ? data.termsList.length > 0 : Boolean(data.seasonalChart)}
      canPinSidebar={canPinSidebar}
      pinnedSidebar={pinnedSidebar}
      settingsOpen={settingsOpen}
      onViewModeChange={setViewMode}
      onViewChange={setView}
      onShiftYear={shiftYear}
      onReturnToCurrentYear={returnToCurrentYear}
      onAskAi={() => triggerAskAi()}
      onTogglePin={togglePinnedSidebar}
      onOpenSettings={handleOpenSettingsFromBar}
    />
  ) : undefined;

  const renderDeckBody = (space?: SpaceWorkbenchSlots) => (
    <FenZhiDeckBody
      phone={phone}
      tabsId={tabsId}
      view={view}
      viewMode={viewMode}
      isPro={isPro}
      selectedTerm={selectedTerm}
      selectedRow={selectedRow}
      termNames={data.termNames}
      yearLabel={yearLabel}
      place={place}
      seasonalChart={data.seasonalChart}
      seasonLoading={data.seasonLoading}
      wheelSettings={wheelSettings}
      suzhanModel={suzhanModel}
      space={space}
      onSelectTerm={selectTerm}
      onViewChange={setView}
      onViewModeChange={setViewMode}
      onStepSelectedTerm={stepSelectedTerm}
      onOpenTermInView={openTermInView}
      onAskAi={triggerAskAi}
      onCloseViewSheet={() => setViewOpen(false)}
    />
  );

  const renderStudioWorkbench = (space?: SpaceWorkbenchSlots) => {
    const immersive = Boolean(space?.immersive);
    const desktopPinned = canPinSidebar && pinnedSidebar && !immersive;
    const showDesktopDeck = !phone && !immersive;

    return (
      <StudioWorkspaceShell
        dataTestId="fenzhi-studio-shell"
        dataMode={viewMode}
        className={`fenzhi-studio-shell xy-workbench fenzhi-workbench${space ? " space-chart" : ""}${immersive ? " is-immersive" : ""}`}
        bodyClassName="fenzhi-studio-body"
        stageClassName="fenzhi-studio-stage-col"
        deckClassName="fenzhi-studio-deck-col fenzhi-inspector"
        pinnedAriaLabel="分至固定参数栏"
        stageAriaLabel="分至节气与天象主舞台"
        deckAriaLabel="分至视图与资料"
        commandBar={immersive ? undefined : desktopCommandBar}
        settings={!phone ? settingsNode : undefined}
        pinnedSidebar={desktopPinned}
        settingsDrawerOpen={!phone && settingsOpen}
        onSettingsDrawerClose={() => setSettingsOpen(false)}
        settingsDrawerTitle="分至时空与星盘参数"
        settingsDrawerAriaLabel="分至参数"
        settingsDrawerPlacement="left"
        settingsDrawerWidth={340}
        settingsFinalFocus={() => settingsTriggerRef.current}
        stage={
          <FenZhiStageView
            phone={phone}
            tabsId={tabsId}
            view={view}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onViewChange={setView}
            selectedTerm={selectedTerm}
            selectedRow={selectedRow}
            activeTab={data.activeTab}
            yearLabel={yearLabel}
            isCurrentYear={isCurrentYear}
            currentRealTermName={currentRealTermName}
            place={place}
            placeDisplay={placeDisplay}
            stamp={stamp}
            seasonFilter={seasonFilter}
            onSeasonFilterChange={setSeasonFilter}
            termsList={data.termsList}
            yearLoading={data.yearLoading}
            yearError={data.yearError}
            onRetryYear={data.retryYear}
            seasonalChart={data.seasonalChart}
            seasonLoading={data.seasonLoading}
            seasonError={data.seasonError}
            ayanError={data.ayanError}
            onRetrySeason={data.retrySeason}
            wheelSettings={wheelSettings}
            classical={classical}
            suzhanActive={suzhanActive}
            suzhanBirth={data.suzhanBirth}
            mansionOptions={data.mansionOptions}
            doubingSu28={data.doubingSu28}
            chartOptions={chartOptions}
            customAyan={data.customAyan}
            dayRules={dayRules}
            onMansionOptionsChange={data.changeMansionOptions}
            onMansionSnapshotChange={data.readMansionSnapshot}
            onSuzhanModelChange={setSuzhanModel}
            sceneParams={data.sceneParams}
            sceneError={data.sceneError}
            mismatchedScene={data.mismatchedScene}
            onRetryScene={data.retryScene}
            space={space}
            yearTableButton={yearTableButton}
            result={result}
            onShiftYear={shiftYear}
            onFocusTermOnly={focusTermOnly}
            onOpenTermInView={openTermInView}
            onStepSelectedTerm={stepSelectedTerm}
            onAskAi={triggerAskAi}
            onOpenViewSheet={() => setViewOpen(true)}
          />
        }
        deck={showDesktopDeck ? renderDeckBody(space) : undefined}
        overlays={
          phone ? (
            <FenZhiMobileOverlays
              view={view}
              immersive={immersive}
              settingsOpen={settingsOpen}
              viewOpen={viewOpen}
              settingsNode={settingsNode}
              deckNode={renderDeckBody(space)}
              onSettingsOpenChange={setSettingsOpen}
              onViewOpenChange={setViewOpen}
              onAskAi={() => triggerAskAi()}
            />
          ) : null
        }
      />
    );
  };

  return (
    <section className="xuanyu-fenzhi-super-container fenzhi-studio-root">
      {data.spaceReady && data.spaceChart3D && data.seasonalChart ? (
        <SpaceChart
          result={data.spaceChart3D}
          params={{ ...data.seasonalChart.params, cityName: place.name }}
          details={data.seasonResult ? { status: "ready", result: data.seasonResult } : undefined}
          heading={data.activeTab}
          caption={stamp ? `${stamp} · UTC${place.zone}` : undefined}
          headerAction={yearTableButton}
          renderWorkbench={renderStudioWorkbench}
        />
      ) : (
        renderStudioWorkbench()
      )}
    </section>
  );
}
