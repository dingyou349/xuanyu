import "@/styles/modules/astro/astro-styles";
import { ArrowUp } from "lucide-react";
import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Chart } from "../../types";
import type { ChartRecalculateHandler } from "../../results/resultTypes";
import type { ThemeId } from "../../theme";
import { StudioModeSwitch, StudioWorkspaceShell } from "../../components/workbench";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { useStudioPreferences } from "../../hooks/useStudioPreferences";
import {
  DISPLAY_COLOR_WITH_SIGN,
  DISPLAY_HOUSE_DEGREES,
  DISPLAY_INNER_TICKS,
  DISPLAY_OUTER_ASPECTS,
  DISPLAY_OUTER_TICKS,
  DISPLAY_SIGN_RULERS,
  DISPLAY_TERMS,
  DISPLAY_TEXT_FORWARD,
  DISPLAY_TRIPLICITY,
} from "../astroSettings/chartDisplayStore";
import type { AstroChartSettingsMode, OpenAstroChartSettings } from "../astroSettings/AstroChartSettings";
import { CLASSICAL_PARAM_SPEC, specByKey } from "../astroClassical/classicalParamSpec.js";
import { useAstroChartDisplay } from "../../direction/useAstroChartDisplay";
import { formatHouseSystemName } from "./AstroInfoDeck";
import { AstroSettingsSidebar, type AstroSettings } from "./AstroSettingsSidebar";
import type { AstroPlainTab } from "./AstroPlainDeck";
import type { RelativeOrbSettings } from "../../platform/relative/relativeOrbSession";
import type { UserProfile } from "../../profile/profileManager";
import { asHouseSystemInput, asNullableRecord, asRecord } from "./astroTypes";
import {
  MOBILE_VIEW_SESSION_KEY,
  buildAstroPeekSummary,
  readSessionChoice,
  saveSessionChoice,
  type AstroShownPoint,
  type MobileAstroView,
  type MobileProTab,
  type NatalRequestParams,
} from "./astroStudioHelpers";
import { useAstroChronometer } from "./useAstroChronometer";
import { useAstroStudioFocus } from "./useAstroStudioFocus";
import { AstroStudioCommandBar, AstroStudioDeckArea } from "./AstroStudioSections";
import { AstroStudioOverlays, AstroStudioStage } from "./AstroStudioStageAndOverlays";

export type { MobileAstroView };

export interface AstroStudioProps {
  chart: Chart;
  theme?: ThemeId;
  astroSettings: AstroSettings;
  setAstroSettings: React.Dispatch<React.SetStateAction<AstroSettings>>;
  showMobileSettingsDrawer: boolean;
  setShowMobileSettingsDrawer: (show: boolean) => void;
  onRecalculate?: ChartRecalculateHandler;
  calculating?: boolean;
  onOpenMulti?: (settings?: RelativeOrbSettings, secondaryProfile?: UserProfile | null) => void;
  onOpenDirection?: (technique?: string) => void;
  onOpenAi?: () => void;
  astroWorkspaceDims: {
    panelHeight: number;
    wheelSize: number;
    wheelWidth: number;
  };
  shown: AstroShownPoint[];
  planetSymbols: Record<string, string>;
  names: Record<string, string>;
  detailsHeader?: React.ReactNode;
}

export function AstroStudio({
  chart,
  theme = "ink",
  astroSettings,
  setAstroSettings,
  showMobileSettingsDrawer,
  setShowMobileSettingsDrawer,
  onRecalculate,
  calculating,
  onOpenMulti,
  onOpenDirection,
  onOpenAi,
  astroWorkspaceDims,
  shown,
  detailsHeader,
}: AstroStudioProps) {
  const phone = useCompactViewport("(max-width: 767px)");
  const isVisible = useContext(TechniqueVisibility);
  const { viewMode, setViewMode, pinnedSidebar, togglePinnedSidebar, isWideDesktop } =
    useStudioPreferences("astro");
  const isPro = viewMode === "pro";

  const [simpleTab, setSimpleTab] = useState<AstroPlainTab>("overview");
  const [showSimpleChronometer, setShowSimpleChronometer] = useState(false);
  const [hideProMobileChrono, setHideProMobileChrono] = useState(false);
  const [liveTransitActive, setLiveTransitActive] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);

  const focus = useAstroStudioFocus({ chart, shown, phone, isPro, setSimpleTab });

  const [chartSettingsMode, setChartSettingsMode] = useState<AstroChartSettingsMode | null>(null);
  const chartSettingsTrigger = useRef<HTMLElement | null>(null);
  const openChartSettings: OpenAstroChartSettings = (mode, trigger) => {
    chartSettingsTrigger.current = trigger;
    setChartSettingsMode(mode);
  };
  const [pendingClassical, setPendingClassical] = useState<{ chart: Chart; params: NatalRequestParams } | null>(null);
  useEffect(() => {
    if (!calculating) setPendingClassical(null);
  }, [calculating]);

  const params: NatalRequestParams = pendingClassical?.chart === chart ? pendingClassical.params : chart.params;
  const plain: Record<string, unknown> = { ...params.options, ...params };
  const classicalValues: Record<string, unknown> = Object.fromEntries(
    CLASSICAL_PARAM_SPEC.filter((spec) => spec.send !== "never").map((spec) => {
      const value = plain[spec.backendKey ?? spec.key] ?? plain[spec.key] ?? spec.default;
      return [spec.key, spec.defaultAliases?.includes(value) ? spec.default : value];
    }),
  );
  classicalValues.customTermsDay = plain.customTermsDay;
  classicalValues.customTermsNight = plain.customTermsNight;

  function applyClassical(patch: Record<string, unknown>) {
    if (!onRecalculate) return;
    const next: NatalRequestParams = { ...params, ...patch, options: { ...params.options, ...patch } };
    setPendingClassical({ chart, params: next });
    onRecalculate(next as Record<string, unknown>);
  }

  function changeClassical(key: string, value: string | number) {
    const spec = specByKey(key);
    if (spec?.send !== "nonDefault") return;
    const backendKey = spec.backendKey || key;
    const patch: Record<string, unknown> = { [backendKey]: value };
    if (backendKey !== key && plain[key] !== undefined) patch[key] = undefined;
    applyClassical(patch);
  }

  const { flags, aspects } = useAstroChartDisplay();
  const classicRing = astroSettings.ringStyle === "original" || astroSettings.ringStyle === "double";
  const colorWithSign = flags.includes(DISPLAY_COLOR_WITH_SIGN);
  const wheelOptions = {
    ...astroSettings,
    showBounds: astroSettings.showBounds && flags.includes(DISPLAY_TERMS),
    showCuspDegrees: astroSettings.showHouses && flags.includes(DISPLAY_HOUSE_DEGREES),
    outerDegreeTicks: flags.includes(DISPLAY_OUTER_TICKS),
    innerDegreeTicks: astroSettings.showPlanets && flags.includes(DISPLAY_INNER_TICKS),
    boundsColorWithSign: colorWithSign,
    referencePointStyle: { colorWithSign, textForward: flags.includes(DISPLAY_TEXT_FORWARD) },
    zodiacBandRulers: classicRing && flags.includes(DISPLAY_SIGN_RULERS),
    zodiacBandTriplicity: classicRing && flags.includes(DISPLAY_TRIPLICITY),
    aspectSelection: { enabled: aspects, includeOuter: flags.includes(DISPLAY_OUTER_ASPECTS) },
  };

  const [mobileAstroView, setMobileAstroView] = useState<MobileAstroView>(() =>
    readSessionChoice(
      MOBILE_VIEW_SESSION_KEY,
      ["wheel_deck", "data_focus", "planets", "aspects", "houses", "elements", "classical", "pc_classic", "more"],
      "planets",
    ),
  );
  const selectMobileView = (value: MobileAstroView) => {
    setMobileAstroView(value);
    saveSessionChoice(MOBILE_VIEW_SESSION_KEY, value);
  };
  const mobileProSection: MobileProTab =
    mobileAstroView === "wheel_deck" || mobileAstroView === "data_focus" ? "planets" : mobileAstroView;

  const chronometer = useAstroChronometer({
    chart,
    params,
    astroSettings,
    calculating,
    isVisible,
    onRecalculate,
  });

  const settingsTrigger = useRef<HTMLElement | undefined>(undefined);
  const openSettings = (trigger?: HTMLElement) => {
    settingsTrigger.current = trigger;
    setShowMobileSettingsDrawer(true);
  };
  const restoreSettingsFocus = () => {
    const trigger = settingsTrigger.current;
    settingsTrigger.current = undefined;
    return trigger?.isConnected ? trigger : null;
  };

  const rawChart = asRecord(asRecord(chart.result).chart);
  const hsysLabel = formatHouseSystemName(asHouseSystemInput(rawChart.hsys ?? params.hsys ?? astroSettings.hsys ?? 1));
  const zodiacCode = params.zodiacal ?? rawChart.zodiacal ?? astroSettings.zodiacal ?? 0;
  const zodiacLabel = String(zodiacCode) === "1" ? "恒星黄道" : "回归黄道";
  const canPinSidebar = !phone && (isPro || isWideDesktop);
  const showPinnedLeft = canPinSidebar && pinnedSidebar;
  const showChronometer = Boolean(
    onRecalculate && chronometer.currentDate && chronometer.currentTime && (isPro || showSimpleChronometer),
  );
  const mobileChronoOpen = Boolean(
    onRecalculate && chronometer.currentDate && chronometer.currentTime && (isPro ? !hideProMobileChrono : showSimpleChronometer),
  );
  const toggleMobileChronometer = () => {
    if (isPro) setHideProMobileChrono((prev) => !prev);
    else setShowSimpleChronometer((prev) => !prev);
  };

  const peekSummary = useMemo(
    () => buildAstroPeekSummary(rawChart, shown, chart.name || "本命星盘"),
    [rawChart, shown, chart.name],
  );

  const paramsOrbs = (asNullableRecord(plain.orbs) ?? asNullableRecord(params.options?.orbs)) as
    | Record<string, number>
    | null;
  const rawOrbScale = plain.orbScale ?? params.options?.orbScale;
  const paramsOrbScale = typeof rawOrbScale === "number" ? rawOrbScale : null;

  return (
    <div
      className={`astro-studio-root astro-mode-${viewMode}${phone ? " astro-mobile-workbench astro-mobile-stream-root" : ""}`}
      style={
        !phone
          ? ({
              "--dynamic-panel-height": `${Math.max(astroWorkspaceDims.panelHeight, 620)}px`,
              "--dynamic-wheel-size": `${astroWorkspaceDims.wheelSize}px`,
              "--dynamic-wheel-width": `${astroWorkspaceDims.wheelWidth}px`,
            } as React.CSSProperties)
          : undefined
      }
    >
      <StudioWorkspaceShell
        className="astro-studio-shell"
        dataMode={viewMode}
        commandBar={
          <AstroStudioCommandBar
            chartName={chart.name}
            zodiacLabel={zodiacLabel}
            hsysLabel={hsysLabel}
            phone={phone}
            viewMode={viewMode}
            setViewMode={setViewMode}
            isPro={isPro}
            canRecalculate={Boolean(onRecalculate && chronometer.currentDate && chronometer.currentTime)}
            showSimpleChronometer={showSimpleChronometer}
            onToggleSimpleChronometer={() => setShowSimpleChronometer((v) => !v)}
            notesOpen={notesOpen}
            onOpenNotes={() => setNotesOpen(true)}
            peekSummary={peekSummary}
            canPinSidebar={canPinSidebar}
            showPinnedLeft={showPinnedLeft}
            togglePinnedSidebar={togglePinnedSidebar}
            showMobileSettingsDrawer={showMobileSettingsDrawer}
            onOpenSettings={openSettings}
          />
        }
        masthead={
          phone && focus.wheelOutOfView ? (
            <div className="astro-mobile-sticky-mini" role="region" aria-label="吸顶迷你星标条">
              <button
                type="button"
                className="astro-mobile-sticky-summary"
                onClick={focus.scrollToWheel}
                aria-label="回到星盘顶部"
              >
                <ArrowUp size={15} aria-hidden="true" />
                <span>{peekSummary}</span>
              </button>
              <StudioModeSwitch
                ariaLabel="吸顶视图模式"
                value={viewMode}
                onChange={setViewMode}
                compact
                compactPlainLabel="简明"
                compactProLabel="专业"
              />
            </div>
          ) : undefined
        }
        pinnedSidebar={showPinnedLeft}
        pinnedAriaLabel="固定命盘参数栏"
        settingsDrawerOpen={showMobileSettingsDrawer}
        onSettingsDrawerClose={() => setShowMobileSettingsDrawer(false)}
        settingsDrawerTitle="命盘参数设置"
        settingsDrawerAriaLabel="命盘参数设置抽屉"
        settingsDrawerWidth={phone ? "min(360px, 100vw)" : "min(340px, 92vw)"}
        settingsDrawerClassName={phone ? "xy-workbench-side astro-mobile-overlay" : "xy-workbench-side astro-settings-drawer"}
        settingsFinalFocus={restoreSettingsFocus}
        settings={
          <AstroSettingsSidebar
            chartData={chart}
            onRecalculate={(updatedParams, updatedName) => {
              onRecalculate?.(updatedParams, updatedName);
            }}
            settings={astroSettings}
            onUpdateSettings={(next) => {
              if (next.mode === "multi" && onOpenMulti) {
                setShowMobileSettingsDrawer(false);
                onOpenMulti(next);
                return;
              }
              setAstroSettings(next);
            }}
            isDrawerMode={!showPinnedLeft}
            compactSections={false}
            onCloseDrawer={() => setShowMobileSettingsDrawer(false)}
            onOpenChartSettings={openChartSettings}
          />
        }
        stageAriaLabel="星盘主舞台"
        stageClassName="astro-wheel-stage"
        stage={
          <AstroStudioStage
            chart={chart}
            theme={theme}
            phone={phone}
            isPro={isPro}
            viewMode={viewMode}
            astroSettings={astroSettings}
            wheelOptions={wheelOptions}
            wheelStageRef={focus.wheelStageRef}
            selectedPlanetName={focus.selectedPlanetName}
            hoveredPlanetId={focus.hoveredPlanetId}
            effectiveAspectPair={focus.effectiveAspectPair}
            readingId={focus.readingId}
            inspectableIds={focus.inspectableIds}
            showChronometer={showChronometer}
            mobileChronoOpen={mobileChronoOpen}
            onToggleMobileChronometer={toggleMobileChronometer}
            liveTransitActive={liveTransitActive}
            onToggleLiveTransit={() => setLiveTransitActive((prev) => !prev)}
            calculating={calculating}
            canRecalculate={Boolean(onRecalculate)}
            chronometer={chronometer}
            onOpenChartSettings={openChartSettings}
            onSelectAspectPair={(pair) => {
              focus.setSelectedPlanetName(null);
              focus.setSelectedAspectPair(pair);
            }}
            onSelectObject={(obj, trigger) => {
              const id = obj?.id || obj?.name;
              if (!id) return false;
              if (focus.openReading(id, trigger)) return true;
              focus.setSelectedPlanetName((prev) => (prev === id ? null : id));
              return false;
            }}
            onSelectReadingPlanetId={(id) => focus.openReading(id)}
            onStepReadingPlanet={focus.stepReadingPlanet}
            onCloseReading={focus.closeReading}
            onSelectModalAspectPair={(pair) => {
              focus.setReading(null);
              focus.setSelectedPlanetName(null);
              focus.setSelectedAspectPair(pair);
              focus.scrollToWheel();
            }}
            onOpenMulti={onOpenMulti}
            onOpenDirection={onOpenDirection}
            onEnableSimpleChronometer={() => setShowSimpleChronometer(true)}
            onOpenAi={onOpenAi}
          />
        }
        deckAriaLabel="命盘判读舱"
        deckClassName="astro-info-stage"
        deck={
          <AstroStudioDeckArea
            chart={chart}
            astroSettings={astroSettings}
            phone={phone}
            isPro={isPro}
            readingId={focus.readingId}
            inspectableIds={focus.inspectableIds}
            selectedPlanetName={focus.selectedPlanetName}
            selectedAspectPair={focus.selectedAspectPair}
            effectiveAspectPair={focus.effectiveAspectPair}
            simpleTab={simpleTab}
            mobileProSection={mobileProSection}
            detailsHeader={detailsHeader}
            onStepReadingPlanet={focus.stepReadingPlanet}
            onCloseReading={focus.closeReading}
            onOpenReading={(id) => focus.openReading(id)}
            onSelectPlanet={(id) => {
              focus.setSelectedAspectPair(null);
              focus.setSelectedPlanetName(id);
            }}
            onTogglePlanet={(id) => {
              focus.setSelectedAspectPair(null);
              focus.setSelectedPlanetName((prev) => (prev === id ? null : id));
            }}
            onHoverPlanet={focus.setHoveredPlanetId}
            onSelectAspectPair={(pair) => {
              focus.setSelectedPlanetName(null);
              focus.setSelectedAspectPair(pair);
            }}
            onHoverAspectPair={focus.setHoveredAspectPair}
            onSimpleTabChange={setSimpleTab}
            onSelectMobileView={selectMobileView}
            onScrollToWheel={focus.scrollToWheel}
            onOpenDirection={onOpenDirection}
            onOpenMulti={onOpenMulti}
            onOpenAi={onOpenAi}
          />
        }
        overlays={
          <AstroStudioOverlays
            chart={chart}
            chartSettingsMode={chartSettingsMode}
            onCloseChartSettings={() => setChartSettingsMode(null)}
            chartSettingsTriggerRef={chartSettingsTrigger}
            canRecalculate={Boolean(onRecalculate)}
            classicalValues={classicalValues}
            onClassicalChange={changeClassical}
            orbs={astroSettings.orbs === undefined ? paramsOrbs : astroSettings.orbs}
            orbScale={astroSettings.orbScale === undefined ? paramsOrbScale : astroSettings.orbScale}
            onOrbsApply={(patch) => {
              setAstroSettings((prev) => ({ ...prev, ...patch }));
              applyClassical(patch);
            }}
            onTermsSaved={(table) =>
              applyClassical({
                termsVariant: 4,
                customTermsDay: table.day,
                customTermsNight: table.night,
              })
            }
            notesOpen={notesOpen}
            onCloseNotes={() => setNotesOpen(false)}
          />
        }
      />
    </div>
  );
}
