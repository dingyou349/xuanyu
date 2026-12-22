import {
  Clock,
  NotebookPen,
  Sparkles,
} from "lucide-react";
import React from "react";
import type { Chart } from "../../types";
import {
  StudioActionButton,
  StudioCommandBar,
  StudioModeSwitch,
  StudioReadingDeck,
  StudioToggleChip,
  TechniqueQuickFunctions,
} from "../../components/workbench";
import { ChartNotePanel } from "../../components/workbench/ChartNotePanel";
import { TermTooltip } from "../../components/shared/TermTooltip";
import { AstroInfoDeck } from "./AstroInfoDeck";
import type { AstroSettings } from "./AstroSettingsSidebar";
import { AstroMobileDataDeck, type DeckTabId } from "./AstroMobileDataDeck";
import { AstroOriginalRelationsPanel } from "./AstroOriginalRelationsPanel";
import { AstroOriginalSurroundPanel } from "./AstroOriginalSurroundPanel";
import { AstroPlainDeck, type AstroPlainTab } from "./AstroPlainDeck";
import { AstroFocusedPlanetCard } from "./AstroFocusedPlanetCard";
import { requestQuickAsk } from "../../ai/quickAskBridge";
import type { RelativeOrbSettings } from "../../platform/relative/relativeOrbSession";
import type { UserProfile } from "../../profile/profileManager";
import {
  MOBILE_PRO_TABS,
  type MobileAstroView,
  type MobileProTab,
} from "./astroStudioHelpers";

export function AstroStudioCommandBar({
  chartName,
  zodiacLabel,
  hsysLabel,
  phone,
  viewMode,
  setViewMode,
  isPro,
  canRecalculate,
  showSimpleChronometer,
  onToggleSimpleChronometer,
  notesOpen,
  onOpenNotes,
  peekSummary,
  canPinSidebar,
  showPinnedLeft,
  togglePinnedSidebar,
  showMobileSettingsDrawer,
  onOpenSettings,
}: {
  chartName?: string;
  zodiacLabel: string;
  hsysLabel: string;
  phone: boolean;
  viewMode: "plain" | "pro";
  setViewMode: (next: "plain" | "pro") => void;
  isPro: boolean;
  canRecalculate: boolean;
  showSimpleChronometer: boolean;
  onToggleSimpleChronometer: () => void;
  notesOpen: boolean;
  onOpenNotes: () => void;
  peekSummary: string;
  canPinSidebar: boolean;
  showPinnedLeft: boolean;
  togglePinnedSidebar: () => void;
  showMobileSettingsDrawer: boolean;
  onOpenSettings: (trigger?: HTMLElement) => void;
}) {
  return (
    <StudioCommandBar
      className="astro-command-bar"
      ariaLabel="占星工作台控制带"
      left={
        <>
          <StudioModeSwitch
            ariaLabel="占星视图模式"
            value={viewMode}
            onChange={setViewMode}
            compact={phone}
            plainLabel="简明解读"
            proLabel="专业研盘"
            compactPlainLabel="简明"
            compactProLabel="专业"
          />
          {!phone && (
            <div className="astro-studio-meta-pill" title={`${chartName || "本命盘"} · ${zodiacLabel} · ${hsysLabel}`}>
              <strong className="astro-studio-meta-name">{chartName || "本命盘"}</strong>
              <span className="astro-studio-meta-sep" aria-hidden="true">·</span>
              <span>{zodiacLabel}</span>
              <span className="astro-studio-meta-sep" aria-hidden="true">·</span>
              <TermTooltip term="宫位" domain="astro" mode={viewMode}>
                {hsysLabel}
              </TermTooltip>
            </div>
          )}
        </>
      }
      center={
        !phone ? (
          <>
            {!isPro && canRecalculate && (
              <StudioToggleChip
                pressed={showSimpleChronometer}
                onToggle={onToggleSimpleChronometer}
                icon={<Clock size={13} aria-hidden="true" />}
                label="校时"
              />
            )}
            <StudioActionButton ariaHasPopup="dialog" ariaExpanded={notesOpen} onClick={onOpenNotes}>
              <NotebookPen size={13} aria-hidden="true" />
              <span>批注</span>
            </StudioActionButton>
          </>
        ) : undefined
      }
      quickFunctions={<TechniqueQuickFunctions variant="inline" kind="astrology" label="占星" />}
      actions={
        phone ? (
          <>
            <StudioActionButton
              ariaHasPopup="dialog"
              ariaExpanded={notesOpen}
              ariaLabel="命盘批注"
              onClick={onOpenNotes}
            >
              <NotebookPen size={13} aria-hidden="true" />
              <span>批注</span>
            </StudioActionButton>
            <StudioActionButton
              className="xy-studio-ai-handoff-btn"
              onClick={() =>
                requestQuickAsk({
                  origin: "workbench",
                  prompt: `请结合本命盘（${peekSummary}）为我做一次清晰的整体解读。`,
                })
              }
            >
              <Sparkles size={13} aria-hidden="true" />
              <span>问AI</span>
            </StudioActionButton>
          </>
        ) : undefined
      }
      sidebarControl={{
        canPin: canPinSidebar,
        pinned: showPinnedLeft,
        onTogglePin: togglePinnedSidebar,
        drawerOpen: showMobileSettingsDrawer,
        onOpenDrawer: (trigger) => onOpenSettings(trigger),
        settingsLabel: phone ? "参数" : "命盘参数",
        settingsAriaLabel: phone ? "参数" : "命盘参数",
        pinLabel: "固定参数栏",
        unpinLabel: "收起参数栏",
      }}
    />
  );
}

export function AstroStudioDeckArea({
  chart,
  astroSettings,
  phone,
  isPro,
  readingId,
  inspectableIds,
  selectedPlanetName,
  selectedAspectPair,
  effectiveAspectPair,
  simpleTab,
  mobileProSection,
  detailsHeader,
  onStepReadingPlanet,
  onCloseReading,
  onOpenReading,
  onSelectPlanet,
  onTogglePlanet,
  onHoverPlanet,
  onSelectAspectPair,
  onHoverAspectPair,
  onSimpleTabChange,
  onSelectMobileView,
  onScrollToWheel,
  onOpenDirection,
  onOpenMulti,
  onOpenAi,
}: {
  chart: Chart;
  astroSettings: AstroSettings;
  phone: boolean;
  isPro: boolean;
  readingId: string | null;
  inspectableIds: string[];
  selectedPlanetName: string | null;
  selectedAspectPair: [string, string] | null;
  effectiveAspectPair: [string, string] | null;
  simpleTab: AstroPlainTab;
  mobileProSection: MobileProTab;
  detailsHeader?: React.ReactNode;
  onStepReadingPlanet: (delta: -1 | 1) => void;
  onCloseReading: () => void;
  onOpenReading: (id: string) => void;
  onSelectPlanet: (id: string) => void;
  onTogglePlanet: (id: string) => void;
  onHoverPlanet: (id: string | null) => void;
  onSelectAspectPair: (pair: [string, string] | null) => void;
  onHoverAspectPair: (pair: [string, string] | null) => void;
  onSimpleTabChange: (tab: AstroPlainTab) => void;
  onSelectMobileView: (view: MobileAstroView) => void;
  onScrollToWheel: () => void;
  onOpenDirection?: (technique?: string) => void;
  onOpenMulti?: (settings?: RelativeOrbSettings, secondaryProfile?: UserProfile | null) => void;
  onOpenAi?: () => void;
}) {
  if (!phone && readingId) {
    return (
      <AstroFocusedPlanetCard
        planetId={readingId}
        chartData={chart}
        settings={astroSettings}
        inspectableIds={inspectableIds}
        onStepPlanet={onStepReadingPlanet}
        onClose={onCloseReading}
      />
    );
  }

  if (!isPro) {
    return (
      <AstroPlainDeck
        chartData={chart}
        selectedPlanetId={selectedPlanetName}
        highlightedAspectPair={effectiveAspectPair}
        onSelectPlanetInspect={(id) => {
          onOpenReading(id);
          if (phone) onScrollToWheel();
        }}
        onSelectPlanet={onSelectPlanet}
        onHoverPlanet={phone ? undefined : onHoverPlanet}
        onSelectAspectPair={(pair) => {
          onSelectAspectPair(pair);
          if (phone && pair) onScrollToWheel();
        }}
        onHoverAspectPair={phone ? undefined : onHoverAspectPair}
        onOpenDirection={onOpenDirection}
        onOpenMulti={onOpenMulti ? () => onOpenMulti(astroSettings) : undefined}
        onOpenAi={onOpenAi}
        detailsHeader={detailsHeader}
        compact={phone}
        activeTab={simpleTab}
        onTabChange={onSimpleTabChange}
      />
    );
  }

  if (phone) {
    const isDataDeckTab =
      mobileProSection === "planets" ||
      mobileProSection === "aspects" ||
      mobileProSection === "houses" ||
      mobileProSection === "elements" ||
      mobileProSection === "classical";
    return (
      <div className="astro-mobile-editorial-body">
        <StudioReadingDeck<MobileProTab>
          tabs={MOBILE_PRO_TABS}
          activeTab={mobileProSection}
          onTabChange={(next) => onSelectMobileView(next)}
          tabsAriaLabel="专业研盘分类"
          className="astro-mobile-pro-flat-deck"
        >
          {isDataDeckTab && (
            <AstroMobileDataDeck
              chartData={chart}
              settings={astroSettings}
              controlledTab={mobileProSection as DeckTabId}
              hideInternalTabs
              activeAspectPair={effectiveAspectPair}
              onSelectAspectPair={(pair) => {
                onSelectAspectPair(pair);
                if (pair) onScrollToWheel();
              }}
            />
          )}
          {mobileProSection === "pc_classic" && (
            <AstroInfoDeck
              chartData={chart}
              settings={astroSettings}
              natalLayout
              singleRowTabs
              activePlanetId={selectedPlanetName}
              onSelectPlanet={onSelectPlanet}
              activeAspectPair={effectiveAspectPair}
              onSelectAspectPair={onSelectAspectPair}
            />
          )}
          {mobileProSection === "more" && (
            <div className="astro-mobile-more">
              {detailsHeader}
              <AstroOriginalRelationsPanel chart={chart} />
              <AstroOriginalSurroundPanel chart={chart} />
              <ChartNotePanel chart={chart} />
            </div>
          )}
        </StudioReadingDeck>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <AstroInfoDeck
        chartData={chart}
        settings={astroSettings}
        natalLayout
        singleRowTabs
        activePlanetId={selectedPlanetName}
        onSelectPlanet={onTogglePlanet}
        onHoverPlanet={onHoverPlanet}
        activeAspectPair={selectedAspectPair}
        onSelectAspectPair={onSelectAspectPair}
        onHoverAspectPair={onHoverAspectPair}
      />
    </div>
  );
}
