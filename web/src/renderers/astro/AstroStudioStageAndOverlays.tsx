import React from "react";
import type { Chart } from "../../types";
import type { ThemeId } from "../../theme";
import { ChartCompareBar } from "./ChartCompareBar";
import { ChartNotePanel } from "../../components/workbench/ChartNotePanel";
import { ChronometerScrubber } from "./ChronometerScrubber";
import { SlideDrawer } from "../../components/shared";
import { TermTooltip } from "../../components/shared/TermTooltip";
import { AstroWheel } from "./AstroWheel";
import {
  AstroChartSettings,
  AstroChartSettingsActions,
  type AstroChartSettingsMode,
  type OpenAstroChartSettings,
} from "../astroSettings/AstroChartSettings";
import type { AstroSettings } from "./AstroSettingsSidebar";
import { AstroMobilePlanetModal } from "./AstroMobilePlanetModal";
import { requestQuickAsk } from "../../ai/quickAskBridge";
import type { RelativeOrbSettings } from "../../platform/relative/relativeOrbSession";
import type { UserProfile } from "../../profile/profileManager";
import type { AstroWheelSettings } from "./astroTypes";
import { ASTRO_SCRUBBER_UNITS, SCRUBBER_MAX, SCRUBBER_MIN } from "./astroStudioHelpers";
import type { useAstroChronometer } from "./useAstroChronometer";
import { AstroStudioMobileChronometer } from "./AstroStudioSections";

export function AstroStudioStage({
  chart,
  theme,
  phone,
  isPro,
  viewMode,
  astroSettings,
  wheelOptions,
  wheelStageRef,
  selectedPlanetName,
  hoveredPlanetId,
  effectiveAspectPair,
  readingId,
  inspectableIds,
  showChronometer,
  calculating,
  canRecalculate,
  chronometer,
  onOpenChartSettings,
  onSelectAspectPair,
  onSelectObject,
  onStepReadingPlanet,
  onCloseReading,
  onSelectModalAspectPair,
  onOpenMulti,
  onOpenDirection,
  onEnableSimpleChronometer,
  onOpenAi,
}: {
  chart: Chart;
  theme: ThemeId;
  phone: boolean;
  isPro: boolean;
  viewMode: "plain" | "pro";
  astroSettings: AstroSettings;
  wheelOptions: AstroWheelSettings;
  wheelStageRef: React.RefObject<HTMLDivElement | null>;
  selectedPlanetName: string | null;
  hoveredPlanetId: string | null;
  effectiveAspectPair: [string, string] | null;
  readingId: string | null;
  inspectableIds: string[];
  showChronometer: boolean;
  calculating?: boolean;
  canRecalculate: boolean;
  chronometer: ReturnType<typeof useAstroChronometer>;
  onOpenChartSettings: OpenAstroChartSettings;
  onSelectAspectPair: (pair: [string, string] | null) => void;
  onSelectObject: (obj: { id?: string; name?: string }, trigger: HTMLElement | SVGElement) => boolean;
  onStepReadingPlanet: (delta: -1 | 1) => void;
  onCloseReading: () => void;
  onSelectModalAspectPair: (pair: [string, string]) => void;
  onOpenMulti?: (settings?: RelativeOrbSettings, secondaryProfile?: UserProfile | null) => void;
  onOpenDirection?: (technique?: string) => void;
  onEnableSimpleChronometer: () => void;
  onOpenAi?: () => void;
}) {
  const compareBarNode = (
    <ChartCompareBar
      technique="astrology"
      techniqueLabel="西洋占星"
      primaryLabel={chart.name || "本命星盘"}
      supportedModes={["single", "synastry", "transit"]}
      compactHideSingleExtras={phone}
      transitSummary={chronometer.scrubberLabel}
      onOpenSynastry={onOpenMulti ? (secondaryProfile) => onOpenMulti(astroSettings, secondaryProfile) : undefined}
      synastryActionLabel="进入双人合盘"
      onOpenTransit={() => {
        if (onOpenDirection) onOpenDirection(isPro ? undefined : "solarreturn");
        else onEnableSimpleChronometer();
      }}
      transitActionLabel={onOpenDirection ? "打开星运推运" : "开启游标校时"}
      onAskAi={({ mode, prompt }) => {
        if (mode === "single" && onOpenAi) {
          onOpenAi();
          return;
        }
        requestQuickAsk({ origin: "workbench", prompt });
      }}
    />
  );

  const termStripNode = !isPro ? (
    <div className="xy-studio-term-strip" role="note" aria-label="占星核心术语微注">
      <span className="xy-studio-term-strip-label">术语微注：</span>
      <TermTooltip term="上升点" domain="astro" mode={viewMode} />
      <span aria-hidden="true">·</span>
      <TermTooltip term="宫位" domain="astro" mode={viewMode} />
      <span aria-hidden="true">·</span>
      <TermTooltip term="相位" domain="astro" mode={viewMode} />
      <span aria-hidden="true">·</span>
      <TermTooltip term="容许度" domain="astro" mode={viewMode} />
    </div>
  ) : null;

  const wheelStageNode = (
    <div ref={wheelStageRef} className={phone ? "astro-mobile-stage" : "astro-wheel-stage-canvas"}>
      <AstroWheel
        chartData={chart}
        theme={theme}
        settings={wheelOptions}
        natalPresentation
        preserveInteractionKey={`${chart.kind}:${chart.name || ""}`}
        mobileCompact={phone}
        panZoomEnabled
        ariaLabel={phone ? "本命星盘" : undefined}
        toolbarActions={<AstroChartSettingsActions onOpen={onOpenChartSettings} />}
        selectedId={selectedPlanetName}
        hoveredId={phone ? undefined : hoveredPlanetId}
        highlightedAspectPair={effectiveAspectPair}
        onSelectAspectPair={onSelectAspectPair}
        onSelectObject={onSelectObject}
      />
    </div>
  );

  return (
    <div className="astro-wheel-stage-inner">
      {phone ? (
        <>
          {wheelStageNode}
          {compareBarNode}
          {termStripNode}
        </>
      ) : (
        <>
          {compareBarNode}
          {wheelStageNode}
          {termStripNode}
        </>
      )}

      {phone && (
        <AstroMobilePlanetModal
          key={readingId ? "open" : "closed"}
          open={Boolean(readingId)}
          planetId={readingId}
          chartData={chart}
          settings={astroSettings}
          inspectableIds={inspectableIds}
          onStepPlanet={onStepReadingPlanet}
          onSelectAspectPair={onSelectModalAspectPair}
          onClose={onCloseReading}
        />
      )}

      {!phone && showChronometer && (
        <div className="astro-wheel-instrument-dock" role="region" aria-label="星盘推演与时序控制">
          <ChronometerScrubber
            compact
            label={chronometer.scrubberLabel}
            subLabel={chronometer.scrubberSubLabel}
            deltaBadge={chronometer.scrubberDeltaBadge}
            units={ASTRO_SCRUBBER_UNITS}
            activeUnit={chronometer.scrubberUnit}
            onUnitChange={chronometer.handleScrubberUnitChange}
            onStep={chronometer.handleChronometerStep}
            value={chronometer.scrubOffset}
            min={SCRUBBER_MIN}
            max={SCRUBBER_MAX}
            onScrub={chronometer.handleChronometerScrub}
            onScrubEnd={chronometer.handleChronometerScrubEnd}
            onReset={chronometer.handleChronometerReset}
            onNow={chronometer.handleChronometerNow}
            onSaveToProfile={chronometer.handleSaveChronometerToProfile}
            savingToProfile={chronometer.savingToProfile}
            savedNotice={chronometer.savedNotice}
            isPlaying={chronometer.isPlaying}
            onTogglePlay={() => chronometer.setIsPlaying((prev) => !prev)}
            busy={Boolean(calculating)}
            isModified={chronometer.isMomentModified}
            className="astro-stage-chronometer"
          />
        </div>
      )}

      {phone && isPro && canRecalculate && chronometer.currentDate && chronometer.currentTime && (
        <AstroStudioMobileChronometer
          scrubberLabel={chronometer.scrubberLabel}
          scrubberSubLabel={chronometer.scrubberSubLabel}
          isMomentModified={chronometer.isMomentModified}
          scrubberUnit={chronometer.scrubberUnit}
          onUnitChange={chronometer.handleScrubberUnitChange}
          onStep={chronometer.handleChronometerStep}
          onReset={chronometer.handleChronometerReset}
        />
      )}
    </div>
  );
}

export function AstroStudioOverlays({
  chart,
  chartSettingsMode,
  onCloseChartSettings,
  chartSettingsTriggerRef,
  canRecalculate,
  classicalValues,
  onClassicalChange,
  orbs,
  orbScale,
  onOrbsApply,
  onTermsSaved,
  notesOpen,
  onCloseNotes,
}: {
  chart: Chart;
  chartSettingsMode: AstroChartSettingsMode | null;
  onCloseChartSettings: () => void;
  chartSettingsTriggerRef: React.RefObject<HTMLElement | null>;
  canRecalculate: boolean;
  classicalValues: Record<string, unknown>;
  onClassicalChange: (key: string, value: string | number) => void;
  orbs?: Record<string, number> | null;
  orbScale?: number | null;
  onOrbsApply: (patch: Record<string, unknown>) => void;
  onTermsSaved: (table: { day: unknown[]; night: unknown[] | null }) => void;
  notesOpen: boolean;
  onCloseNotes: () => void;
}) {
  return (
    <>
      <AstroChartSettings
        mode={chartSettingsMode}
        onClose={onCloseChartSettings}
        finalFocus={() =>
          chartSettingsTriggerRef.current?.isConnected ? chartSettingsTriggerRef.current : null
        }
        values={canRecalculate ? classicalValues : undefined}
        onClassicalChange={canRecalculate ? onClassicalChange : undefined}
        orbs={orbs}
        orbScale={orbScale}
        onOrbsApply={canRecalculate ? onOrbsApply : undefined}
        onTermsSaved={canRecalculate ? onTermsSaved : undefined}
      />
      <SlideDrawer open={notesOpen} onClose={onCloseNotes} title="命盘批注" aria-label="命盘批注">
        <ChartNotePanel chart={chart} mode="memo" />
      </SlideDrawer>
    </>
  );
}
