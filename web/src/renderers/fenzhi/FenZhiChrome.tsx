import { useRef, type ReactNode } from "react";
import { MapPin, SlidersHorizontal, Sparkles } from "lucide-react";
import { TechniqueQuickFunctions } from "@/components/workbench/TechniqueQuickFunctions";
import {
  StudioActionButton,
  StudioCommandBar,
  StudioModeSwitch,
} from "@/components/workbench";
import { Button } from "@/components/ui/button";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { InspectorTabStrip } from "@/components/workbench/InspectorTabStrip";
import { AppModal, FieldSelect } from "@/components/shared";
import type { StudioViewMode } from "../../hooks/useStudioPreferences";
import { AstroInfoDeck } from "../astro/AstroInfoDeck";
import type { AstroWheelSettings } from "../astro/astroTypes";
import type { SpaceWorkbenchSlots } from "../../SpaceChart";
import { SuZhanProInspector, type SuZhanWorkbenchModel } from "../suzhan/SuZhanPanel";
import type { FenZhiPlace } from "./FenZhiSettings";
import { EQUINOX_SOLSTICE_TERMS } from "./FenZhiTermCards";
import { FenZhiTermInspectorCard } from "./FenZhiTermInspectorCard";
import { FenZhiPlainIngressDeck } from "./FenZhiPlainIngressDeck";
import { FenZhiSuzhanPlainDeck } from "./FenZhiSuzhanPlainDeck";
import { FenZhiSpacePlainDeck } from "./FenZhiSpacePlainDeck";
import type { SolarTermItem } from "./fenZhiEngine";
import {
  CHART_VIEWS,
  OVERVIEW,
  VIEWS,
  type FenZhiChartView,
  type FenZhiSeasonalChart,
  type FenZhiView,
} from "./fenzhiTypes";

export interface FenZhiDeckBodyProps {
  phone: boolean;
  tabsId: string;
  view: FenZhiView;
  viewMode: StudioViewMode;
  isPro: boolean;
  selectedTerm: string;
  selectedRow?: SolarTermItem;
  termNames: readonly string[];
  yearLabel: string;
  place: FenZhiPlace;
  seasonalChart?: FenZhiSeasonalChart;
  seasonLoading: boolean;
  wheelSettings: AstroWheelSettings;
  suzhanModel: SuZhanWorkbenchModel | null;
  space?: SpaceWorkbenchSlots;
  onSelectTerm: (term: string) => void;
  onViewChange: (view: FenZhiView) => void;
  onViewModeChange: (mode: StudioViewMode) => void;
  onStepSelectedTerm: (delta: -1 | 1) => void;
  onOpenTermInView: (term: string, targetView?: FenZhiChartView) => void;
  onAskAi: (customPrompt?: string) => void;
  onCloseViewSheet: () => void;
}

export function FenZhiDeckBody({
  phone,
  tabsId,
  view,
  viewMode,
  isPro,
  selectedTerm,
  selectedRow,
  termNames,
  yearLabel,
  place,
  seasonalChart,
  seasonLoading,
  wheelSettings,
  suzhanModel,
  space,
  onSelectTerm,
  onViewChange,
  onViewModeChange,
  onStepSelectedTerm,
  onOpenTermInView,
  onAskAi,
  onCloseViewSheet,
}: FenZhiDeckBodyProps) {
  return (
    <div className="fenzhi-inspector-inner">
      <InspectorSection title="节气与盘面" className="fenzhi-tabs-sidebar">
        <div className="grid grid-cols-4 gap-1" aria-label="二分二至" role="group">
          {EQUINOX_SOLSTICE_TERMS.map((term) => (
            <Button
              key={term}
              type="button"
              size="field"
              variant="outline"
              aria-pressed={selectedTerm === term && view !== OVERVIEW}
              onClick={() => onSelectTerm(term)}
            >
              {term}
            </Button>
          ))}
        </div>
        <FieldSelect
          label="选择节气"
          value={selectedTerm}
          onChange={onSelectTerm}
          options={termNames.map((term) => ({ value: term, label: term }))}
        />
        <InspectorTabStrip
          value={view}
          onValueChange={onViewChange}
          aria-label="分至与天象盘导航"
          items={VIEWS.map((value, index) => ({
            value,
            label: value === OVERVIEW ? "总览" : value,
            id: `${tabsId}-${index}`,
            controlsId: phone ? undefined : `${tabsId}-panel`,
          }))}
        />
        {phone && (
          <div className="fenzhi-mobile-sheet-nav-actions">
            <StudioModeSwitch
              value={viewMode}
              onChange={onViewModeChange}
              ariaLabel="抽屉内切换简明或专业解读"
              compact
              compactPlainLabel="简明"
              compactProLabel="专业"
            />
            <Button type="button" size="sm" onClick={onCloseViewSheet}>
              查看盘面
            </Button>
          </div>
        )}
      </InspectorSection>

      {view !== "3D盘" && view !== "宿盘" && (
        <FenZhiTermInspectorCard
          termName={selectedTerm}
          termRow={selectedRow}
          yearLabel={yearLabel}
          zoneLabel={`UTC${place.zone}`}
          activeView={view}
          onStepTerm={onStepSelectedTerm}
          onOpenView={onOpenTermInView}
          onAskAi={() => onAskAi()}
        />
      )}

      {view === "星盘" &&
        (isPro ? (
          seasonalChart ? (
            <AstroInfoDeck
              chartData={seasonalChart}
              settings={wheelSettings}
              persistNatalSnapshot={false}
              referenceTabsOnly
              hideEgyptTab
            />
          ) : null
        ) : (
          <FenZhiPlainIngressDeck
            activeView="星盘"
            selectedTerm={selectedTerm}
            termRow={selectedRow}
            seasonalChart={seasonalChart}
            seasonLoading={seasonLoading}
            yearLabel={yearLabel}
            placeName={place.name}
            onOpenView={onOpenTermInView}
            onSwitchPro={() => onViewModeChange("pro")}
            onAskPrompt={onAskAi}
          />
        ))}

      {view === OVERVIEW && !isPro && (
        <FenZhiPlainIngressDeck
          activeView={OVERVIEW}
          selectedTerm={selectedTerm}
          termRow={selectedRow}
          yearLabel={yearLabel}
          placeName={place.name}
          onOpenView={onOpenTermInView}
          onSwitchPro={() => onViewModeChange("pro")}
          onAskPrompt={onAskAi}
        />
      )}

      {view === "宿盘" &&
        suzhanModel &&
        (isPro ? (
          <SuZhanProInspector model={suzhanModel} />
        ) : (
          <FenZhiSuzhanPlainDeck
            selectedTerm={selectedTerm}
            termRow={selectedRow}
            yearLabel={yearLabel}
            placeName={place.name}
            slots={suzhanModel}
            onSwitchPro={() => onViewModeChange("pro")}
            onAskPrompt={onAskAi}
          />
        ))}

      {view === "3D盘" &&
        space &&
        (isPro ? (
          space.inspector
        ) : (
          <FenZhiSpacePlainDeck
            selectedTerm={selectedTerm}
            termRow={selectedRow}
            yearLabel={yearLabel}
            placeName={place.name}
            slots={space}
            onSwitchPro={() => onViewModeChange("pro")}
            onAskPrompt={onAskAi}
          />
        ))}
    </div>
  );
}

export interface FenZhiDesktopCommandBarProps {
  view: FenZhiView;
  viewMode: StudioViewMode;
  yearLabel: string;
  place: FenZhiPlace;
  placeDisplay: string;
  hasResult: boolean;
  canPinSidebar: boolean;
  pinnedSidebar: boolean;
  settingsOpen: boolean;
  onViewModeChange: (mode: StudioViewMode) => void;
  onViewChange: (view: FenZhiView) => void;
  onShiftYear: (delta: -1 | 1) => void;
  onReturnToCurrentYear: () => void;
  onAskAi: () => void;
  onTogglePin: () => void;
  onOpenSettings: (trigger: HTMLElement | null) => void;
}

export function FenZhiDesktopCommandBar({
  view,
  viewMode,
  yearLabel,
  place,
  placeDisplay,
  hasResult,
  canPinSidebar,
  pinnedSidebar,
  settingsOpen,
  onViewModeChange,
  onViewChange,
  onShiftYear,
  onReturnToCurrentYear,
  onAskAi,
  onTogglePin,
  onOpenSettings,
}: FenZhiDesktopCommandBarProps) {
  return (
    <StudioCommandBar
      className="fenzhi-studio-command-bar"
      ariaLabel="分至工作台控制条"
      left={
        <>
          <StudioModeSwitch
            value={viewMode}
            onChange={onViewModeChange}
            ariaLabel="分至解读模式"
            plainLabel="简明节气"
            proLabel="专业分至"
          />

          <StudioActionButton
            onClick={(event) => {
              onOpenSettings(event.currentTarget);
            }}
            title={`当前时空：${yearLabel} · ${placeDisplay} · UTC${place.zone}`}
            ariaLabel={`当前时空：${yearLabel} ${place.name || "当前坐标"}，点击调整参数`}
            className="fenzhi-place-chip-btn"
          >
            <MapPin size={13} aria-hidden="true" />
            <span className="xy-telemetry-num">{yearLabel}</span>
            <small>{place.name || "当前坐标"}</small>
          </StudioActionButton>
        </>
      }
      quickFunctions={
        <TechniqueQuickFunctions
          kind="fenzhi"
          label="分至节气"
          variant="inline"
          hasResult={hasResult}
          actions={[
            { label: OVERVIEW, onClick: () => onViewChange(OVERVIEW), active: view === OVERVIEW },
            { label: "上一年", onClick: () => onShiftYear(-1) },
            { label: "回今年", onClick: onReturnToCurrentYear },
            { label: "下一年", onClick: () => onShiftYear(1) },
            ...CHART_VIEWS.map((item) => ({
              label: item,
              active: view === item,
              onClick: () => onViewChange(item),
            })),
          ]}
        />
      }
      actions={
        <StudioActionButton variant="anchor" onClick={onAskAi} ariaLabel="灵枢 AI 解读当前分至节气">
          <Sparkles size={13} aria-hidden="true" />
          <span>AI 解读</span>
        </StudioActionButton>
      }
      sidebarControl={{
        canPin: canPinSidebar,
        pinned: canPinSidebar && pinnedSidebar,
        onTogglePin,
        drawerOpen: settingsOpen,
        onOpenDrawer: (trigger) => onOpenSettings(trigger ?? null),
        settingsLabel: "参数",
        settingsAriaLabel: "打开分至时空与星盘参数",
        pinLabel: "固定参数栏",
        unpinLabel: "收起参数栏",
      }}
    />
  );
}

export interface FenZhiMobileOverlaysProps {
  view: FenZhiView;
  immersive: boolean;
  settingsOpen: boolean;
  viewOpen: boolean;
  settingsNode: ReactNode;
  deckNode: ReactNode;
  onSettingsOpenChange: (open: boolean) => void;
  onViewOpenChange: (open: boolean) => void;
  onAskAi: () => void;
}

export function FenZhiMobileOverlays({
  view,
  immersive,
  settingsOpen,
  viewOpen,
  settingsNode,
  deckNode,
  onSettingsOpenChange,
  onViewOpenChange,
  onAskAi,
}: FenZhiMobileOverlaysProps) {
  const mobileSettingsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const mobileViewTriggerRef = useRef<HTMLButtonElement | null>(null);
  const mobileDetailsLabel = view === "3D盘" || view === "宿盘" ? "视图与资料" : "视图";

  return (
    <>
      {!immersive && (
        <div className="xy-mobile-workbench-dock" role="toolbar" aria-label="分至移动端底部控制">
          <Button
            ref={mobileSettingsTriggerRef}
            type="button"
            size="sm"
            variant="outline"
            aria-expanded={settingsOpen}
            onClick={() => onSettingsOpenChange(true)}
          >
            <SlidersHorizontal size={14} aria-hidden="true" />
            <span>分至参数</span>
          </Button>

          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="xy-mobile-dock-ask-btn"
            onClick={onAskAi}
          >
            <Sparkles size={14} aria-hidden="true" />
            <span>问此盘</span>
          </Button>

          <Button
            ref={mobileViewTriggerRef}
            type="button"
            size="sm"
            variant="outline"
            aria-expanded={viewOpen}
            onClick={() => onViewOpenChange(true)}
          >
            <span>{`分至${mobileDetailsLabel}`}</span>
          </Button>
        </div>
      )}

      <AppModal
        phoneSheet
        title="分至参数"
        open={settingsOpen}
        onClose={() => onSettingsOpenChange(false)}
        finalFocus={() => mobileSettingsTriggerRef.current}
        className="xy-mobile-workbench-overlay fenzhi-mobile-sheet"
      >
        <div data-workbench-settings="sheet">{settingsNode}</div>
      </AppModal>

      <AppModal
        phoneSheet
        title={`分至${mobileDetailsLabel}`}
        open={viewOpen}
        onClose={() => onViewOpenChange(false)}
        finalFocus={() => mobileViewTriggerRef.current}
        className="xy-mobile-workbench-overlay fenzhi-mobile-sheet"
      >
        <div data-workbench-inspector="sheet" className="fenzhi-inspector">
          {deckNode}
        </div>
      </AppModal>
    </>
  );
}
