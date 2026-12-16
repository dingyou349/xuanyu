import "@/styles/modules/ziwei/ziwei-styles";
import React, { useContext, useMemo, useState } from "react";
import { SlideDrawer } from "../../components/shared";
import { StudioWorkspaceShell } from "../../components/workbench";
import { ChartNotePanel } from "../../components/workbench/ChartNotePanel";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { useStudioPreferences } from "../../hooks/useStudioPreferences";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import { presetOf } from "../../platform/zeri/ziweiPresets.js";
import type { Chart } from "../../types";
import { emptyLuckSel } from "./ziweiLuck";
import { ZiWeiMobilePalaceDrawer } from "./ZiWeiMobilePalaceDrawer";
import { ZiWeiPlainDeck, type ZiWeiPlainTab } from "./ZiWeiPlainDeck";
import {
  ZiWeiSettingsSidebar,
  type ZiWeiDisplayOptions,
  type ZiWeiSchoolOptions,
} from "./ZiWeiSettingsSidebar";
import { ZiWeiDualToggle, ZiWeiStudioCommandBar } from "./ZiWeiStudioCommandBar";
import { createDefaultDisplayOptions } from "./ziweiStudioHelpers";
import { ZiWeiStudioProDeck, type ZiWeiProTab } from "./ZiWeiStudioProDeck";
import { ZiWeiStudioStage } from "./ZiWeiStudioStage";
import { useZiWeiStudioEngine } from "./useZiWeiStudioEngine";
import { useZiWeiStudioInteractions } from "./useZiWeiStudioInteractions";
import type { ZiWeiChartParamsLike } from "./ziweiTypes";

export interface ZiWeiStudioProps {
  chart: Chart;
  result?: unknown;
  onRecalculate?(updatedParams?: ZiWeiChartParamsLike, updatedName?: string): void;
  showMobileDrawer?: boolean;
  setShowMobileDrawer?: (show: boolean) => void;
  /** Election charts own their time/place and use the same calculation as search. */
  zeriMode?: boolean;
  sidebarExtra?: React.ReactNode;
  onChooseLocation?: () => void;
  onNow?: () => void;
  onSchoolOptionsChange?: (patch: Partial<ZiWeiSchoolOptions>) => void;
}

export const ZiWeiStudio: React.FC<ZiWeiStudioProps> = ({
  chart,
  result,
  onRecalculate,
  showMobileDrawer: propShowDrawer,
  setShowMobileDrawer: propSetShowDrawer,
  zeriMode = false,
  sidebarExtra,
  onChooseLocation,
  onNow,
  onSchoolOptionsChange,
}) => {
  const [internalShowDrawer, setInternalShowDrawer] = useState<boolean>(false);
  const showMobileDrawer = propShowDrawer ?? internalShowDrawer;
  const setShowMobileDrawer = propSetShowDrawer ?? setInternalShowDrawer;
  const phone = useCompactViewport("(max-width: 767px)");
  const isVisible = useContext(TechniqueVisibility);

  const {
    viewMode,
    setViewMode,
    pinnedSidebar: pinSettings,
    togglePinnedSidebar: togglePinSettings,
    isWideDesktop,
  } = useStudioPreferences("ziwei", {
    forcePro: zeriMode,
    forcePinnedSidebar: zeriMode,
  });

  const [mobileBoardView, setMobileBoardView] = useState<"grid" | "cards">("grid");
  const [plainTab, setPlainTab] = useState<ZiWeiPlainTab>("portrait");
  const [rightTab, setRightTab] = useState<ZiWeiProTab>("info");
  const [lastQuickPreset, setLastQuickPreset] = useState<string>("sanhe");
  const [notesOpen, setNotesOpen] = useState(false);
  const [displayOptions, setDisplayOptions] = useState<ZiWeiDisplayOptions>(() =>
    createDefaultDisplayOptions(zeriMode),
  );

  const engine = useZiWeiStudioEngine({ chart, result, zeriMode, onSchoolOptionsChange });
  const ui = useZiWeiStudioInteractions({
    chart,
    phone,
    isVisible,
    viewMode,
    setPlainTab,
    setRightTab,
    onRecalculate,
    activeChart: engine.activeChart,
    normalizedHouses: engine.normalizedHouses,
    houseByZi: engine.houseByZi,
    displayHouses: engine.displayHouses,
    displayHouseByZi: engine.displayHouseByZi,
    activeSiHuaMap: engine.activeSiHuaMap,
    schoolOptions: engine.schoolOptions,
    overlayExtras: engine.extraRead.extras,
  });

  const currentSchoolPreset = useMemo(
    () => presetOf(engine.schoolOptions.sihuaSchool, engine.schoolOptions, lastQuickPreset) as string,
    [engine.schoolOptions, lastQuickPreset],
  );
  const canPinSidebar = !phone && (viewMode === "pro" || isWideDesktop);
  const isPinnedLeft = !phone && (zeriMode || (canPinSidebar && pinSettings));

  const dualToggleNode = engine.dualAlt ? (
    <ZiWeiDualToggle
      dualView={engine.dualView}
      onChange={engine.setDualView}
      onResetLuck={() => ui.setLuckSel(emptyLuckSel())}
    />
  ) : null;

  const mobileMasthead =
    phone || ui.luckNotice ? (
      <>
        {phone && (
          <div className="ziwei-mobile-substrip">
            <span className="ziwei-command-ju xy-studio-meta-pill">{engine.shortGenderJu}</span>
            {dualToggleNode}
            <button type="button" className="ziwei-mobile-note-btn" onClick={() => setNotesOpen(true)}>
              笔记
            </button>
          </div>
        )}
        {ui.luckNotice ? (
          <p className="ziwei-luck-notice" role="status">
            {ui.luckNotice}
          </p>
        ) : null}
      </>
    ) : null;

  return (
    <div
      className={`ziwei-container xuanyu-ziwei-page ziwei-studio-root ${
        viewMode === "plain" ? "is-plain-mode" : "is-pro-mode"
      } ${isPinnedLeft ? "has-pinned-left" : ""}`}
      data-ziwei-engine={engine.localEngineActive ? "local-ts" : "backend"}
      data-ziwei-mode={viewMode}
    >
      <StudioWorkspaceShell
        className="ziwei-workspace-shell"
        bodyClassName="ziwei-studio-body"
        stageClassName="ziwei-board-stage"
        deckClassName="ziwei-reading-deck"
        dataMode={viewMode}
        commandBar={
          <ZiWeiStudioCommandBar
            phone={phone}
            chartName={chart?.name}
            shortGenderJu={engine.shortGenderJu}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            dualToggleNode={dualToggleNode}
            chartType={engine.schoolOptions.chartType}
            currentSchoolPreset={currentSchoolPreset}
            onUpdateSchoolOptions={engine.updateSchoolOptions}
            onPickQuickPreset={setLastQuickPreset}
            notesOpen={notesOpen}
            onOpenNotes={() => setNotesOpen(true)}
            mobileBoardView={mobileBoardView}
            onMobileBoardViewChange={setMobileBoardView}
            canPinSidebar={canPinSidebar}
            zeriMode={zeriMode}
            isPinnedLeft={isPinnedLeft}
            onTogglePin={togglePinSettings}
            showMobileDrawer={showMobileDrawer}
            onOpenDrawer={() => setShowMobileDrawer(true)}
          />
        }
        masthead={mobileMasthead}
        stage={
          <ZiWeiStudioStage
            phone={phone}
            viewMode={viewMode}
            zeriMode={zeriMode}
            quanshuHai={engine.activeChart.quanshuHai}
            boardFrameRef={ui.boardFrameRef}
            mobileBoardView={mobileBoardView}
            chartWithDisplayHouses={engine.chartWithDisplayHouses}
            displayHouseByZi={engine.displayHouseByZi}
            displayCurrentHouse={ui.displayCurrentHouse}
            normalizedHouseCount={engine.normalizedHouses.length}
            selectedZi={ui.selectedZi}
            onSelectZi={ui.handleSelectZi}
            selectedLimitIdx={ui.selectedLimitIdx}
            sangheDuiGong={ui.sangheDuiGong}
            centerPos={ui.centerPos}
            duiPos={ui.duiPos}
            san1Pos={ui.san1Pos}
            san2Pos={ui.san2Pos}
            birthYearGan={engine.birthYearGan}
            getStarHuaBadges={engine.getStarHuaBadges}
            luckMingIdx={ui.luckMingIdx}
            activeLuckLabels={ui.activeLuckLabels}
            activeLuckSihua={ui.activeLuckSihua}
            displayOptions={displayOptions}
            activeSiHuaMap={engine.activeSiHuaMap}
            chartType={engine.engineOptions.chartType}
            getDayHuaBadge={engine.getDayHuaBadge}
            resolveStarLight={engine.resolveStarLight}
            overlayState={ui.overlayState}
            onSelectStar={ui.handleSelectStar}
            onOpenMobilePalaceDetail={() => ui.setMobilePalaceDetailOpen(true)}
            luckSel={ui.luckSel}
            onLuckChange={(next) => {
              ui.setLuckSel(next);
              ui.setLuckNotice("");
            }}
            onAlignToday={ui.alignLuckToToday}
            onOpenFullLuck={() => {
              if (viewMode === "plain") setViewMode("pro");
              setRightTab("luck");
            }}
          />
        }
        deck={
          viewMode === "plain" ? (
            <ZiWeiPlainDeck
              chartData={engine.chartWithDisplayHouses}
              houseByZi={engine.displayHouseByZi}
              selectedZi={ui.selectedZi}
              onSelectZi={ui.handleSelectZi}
              sangheDuiGong={ui.sangheDuiGong}
              birthYearGan={engine.birthYearGan}
              sihuaTable={engine.activeSiHuaMap}
              patterns={engine.detectedPatternsList}
              luckSel={ui.luckSel}
              onAlignToday={ui.alignLuckToToday}
              onOpenProLuck={() => {
                setViewMode("pro");
                setRightTab("luck");
              }}
              selectedStar={ui.selectedStar}
              onSelectStar={ui.setSelectedStar}
              activeTab={plainTab}
              onTabChange={setPlainTab}
              onAskAi={ui.handleAskAiPrompt}
              houseNameByZi={ui.overlayState.houseNameByZi}
              backendHouseSummary={engine.backendHouseSummary}
            />
          ) : (
            <ZiWeiStudioProDeck
              rightTab={rightTab}
              onRightTabChange={setRightTab}
              chartName={chart?.name}
              chartWithDisplayHouses={engine.chartWithDisplayHouses}
              displayCurrentHouse={ui.displayCurrentHouse}
              displayHouseByZi={engine.displayHouseByZi}
              limitsList={engine.limitsList}
              selectedLimitIdx={ui.selectedLimitIdx}
              onSelectLimit={(limitIdx, ziIdx) => {
                ui.setSelectedLimitIdx(limitIdx);
                ui.setSelectedZi(ziIdx);
              }}
              onResetLimit={() => ui.setSelectedLimitIdx(null)}
              sangheDuiGong={ui.sangheDuiGong}
              onSelectZiDirect={ui.setSelectedZi}
              onSelectZi={ui.handleSelectZi}
              getStarHuaBadges={engine.getStarHuaBadges}
              activeSiHuaMap={engine.activeSiHuaMap}
              sihuaSchool={engine.schoolOptions.sihuaSchool}
              birthYearGan={engine.birthYearGan}
              luckSel={ui.luckSel}
              onLuckChange={ui.setLuckSel}
              onHighlightHouse={(hIdx) => ui.handleSelectZi(ui.houseIndexToZi(hIdx))}
              selectedHouseIndex={ui.selectedHouseIndex}
              overlayExtras={engine.extraRead.extras}
              onAlignToday={ui.alignLuckToToday}
              detectedPatternsList={engine.detectedPatternsList}
              selectedStar={ui.selectedStar}
              onSelectStar={ui.setSelectedStar}
              onAskAi={ui.handleAskAiPrompt}
            />
          )
        }
        settings={
          <ZiWeiSettingsSidebar
            chartParams={chart?.params}
            chartName={chart?.name}
            displayOptions={displayOptions}
            onUpdateDisplayOptions={(patch) => setDisplayOptions((prev) => ({ ...prev, ...patch }))}
            schoolOptions={engine.schoolOptions}
            onUpdateSchoolOptions={engine.updateSchoolOptions}
            onRecalculate={onRecalculate}
            zeriMode={zeriMode}
            sidebarExtra={sidebarExtra}
            onChooseLocation={onChooseLocation}
            onNow={onNow}
            localEngineActive={engine.localEngineActive}
            localEngineError={engine.localEngineError}
            schoolOptionsNotice={engine.schoolOptionsNotice}
            customSihuaTable={engine.sihuaCustomState.table}
            customSihuaNotice={engine.customSihuaNotice}
            onSaveCustomSihua={engine.handleSaveCustomSihua}
            customBrightnessTable={engine.brightnessCustomState.table}
            customBrightnessNotice={engine.customBrightnessNotice}
            chartStars={engine.chartStarsForCustom}
            onSaveCustomBrightness={engine.handleSaveCustomBrightness}
            viewMode={viewMode}
            onSwitchToPro={() => setViewMode("pro")}
            isDrawerMode={!isPinnedLeft}
            onCloseDrawer={!isPinnedLeft ? () => setShowMobileDrawer(false) : undefined}
          />
        }
        pinnedSidebar={isPinnedLeft}
        pinnedAriaLabel="紫微固定参数栏"
        stageAriaLabel="紫微盘面"
        deckAriaLabel="紫微判读舱"
        settingsDrawerOpen={showMobileDrawer}
        onSettingsDrawerClose={() => setShowMobileDrawer(false)}
        settingsDrawerTitle={viewMode === "pro" ? "紫微设置" : "常用设置"}
        settingsDrawerAriaLabel="紫微参数设置抽屉"
        settingsDrawerClassName="xy-workbench-side ziwei-settings-drawer"
        overlays={
          <>
            <SlideDrawer open={notesOpen} onClose={() => setNotesOpen(false)} title="命盘批注" aria-label="命盘批注">
              <ChartNotePanel chart={chart} mode="memo" />
            </SlideDrawer>
            <ZiWeiMobilePalaceDrawer
              open={phone && mobileBoardView === "grid" && ui.mobilePalaceDetailOpen}
              onClose={() => ui.setMobilePalaceDetailOpen(false)}
              currentHouse={ui.displayCurrentHouse}
              selectedZi={ui.selectedZi}
              onSelectZi={ui.handleSelectZi}
              houseByZi={engine.displayHouseByZi}
              sangheDuiGong={ui.sangheDuiGong}
              getStarHuaBadges={engine.getStarHuaBadges}
              onSelectStar={ui.handleSelectStar}
              onAskAi={ui.handleAskAiPrompt}
              viewMode={viewMode}
            />
          </>
        }
      />
    </div>
  );
};
