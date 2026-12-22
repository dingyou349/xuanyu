import "@/styles/modules/bazi/bazi-styles";
import React, { useState, useMemo, useEffect, useRef, useCallback, useContext } from "react";
import { writeStringStorage } from "../shared/rendererStorage";
import { StudioWorkspaceShell } from "../../components/workbench";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import {
  studioPreferenceStorageKey,
  useStudioBooleanPreference,
  useStudioPreferences,
} from "../../hooks/useStudioPreferences";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { BaZiLuckFlowPanel } from "./BaZiLuckFlowPanel";
import { baziStyleOnSchoolChange, type BaZiChartStyle } from "./baziSchoolStyleOriginal";
import { saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { buildBaziSnapshotTextGuarded } from "../../ai/original/eastern";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import { scheduleDeferredSideEffect } from "../../platform/deferredIdleWork";
import { BaZiSettingsSidebar, type BaZiOpt } from "./BaZiSettingsSidebar";
import { loadSavedBaZiOpt, saveBaZiOpt } from "./settings/baziSettingsConstants";
import { projectTechniqueText } from "../../techniques/client";
import { techniqueSnapshotMeta } from "../../techniques/chartAdapter";
import {
  asBaZiParams,
  asBaZiResult,
  isRecord,
  type BaZiFourColumns,
  type BaZiParamsInput,
  type BaZiResultInput,
  type UnknownRecord,
} from "./baziTypes";
import { useBaZiStudioTimeline } from "./studio/useBaZiStudioTimeline";
import {
  BaZiMobileLuckStrip,
  BaZiMobileMasthead,
  BaZiMobileStickyMini,
  BaZiProTogglesStrip,
  BaZiStudioCommandBar,
  BaZiTermStrip,
  SCHOOL_DISPLAY_NAME,
} from "./studio/BaZiStudioChrome";
import {
  BaZiStudioBoardSlot,
  BaZiStudioInspectorDeck,
  deriveBaZiElementHints,
  deriveBaZiStudioMeta,
} from "./studio/BaZiStudioBoardSlot";

export interface BaZiStudioProps {
  techniqueResult?: import("../../techniques/protocol").TechniqueResult;
  baziResult: BaZiResultInput;
  columns?: BaZiFourColumns | UnknownRecord | null;
  chartName?: string;
  chartParams?: BaZiParamsInput;
  baziChartStyle: "fine" | "simple" | "ancient";
  setBaziChartStyle: (style: "fine" | "simple" | "ancient") => void;
  baziOpt?: BaZiOpt;
  setBaziOpt?: React.Dispatch<React.SetStateAction<BaZiOpt>> | ((opt: BaZiOpt) => void);
  showMobileSettingsDrawer?: boolean;
  setShowMobileSettingsDrawer?: (show: boolean) => void;
  onRecalculate?: (updatedParams: UnknownRecord, updatedName?: string) => void;
  sidebarExtra?: React.ReactNode;
  onChooseLocation?: () => void;
  detailsHeader?: React.ReactNode;
}

const EXPAND_FINE_FLOW_KEY = studioPreferenceStorageKey("bazi", "expandFineFlow");
const EXPAND_FINE_FLOW_LEGACY = ["xuanyu.bazi.expandFineFlow"] as const;

export function BaZiStudio({
  baziResult,
  techniqueResult,
  chartName,
  chartParams,
  baziChartStyle,
  setBaziChartStyle,
  baziOpt: propBaziOpt,
  setBaziOpt: propSetBaziOpt,
  showMobileSettingsDrawer: propShowDrawer,
  setShowMobileSettingsDrawer: propSetShowDrawer,
  onRecalculate,
  sidebarExtra,
  onChooseLocation,
  detailsHeader,
}: BaZiStudioProps) {
  const baziData = asBaZiResult(baziResult);
  const paramsData = asBaZiParams(chartParams);

  const [internalBaziOpt, setInternalBaziOpt] = useState<BaZiOpt>(() => loadSavedBaZiOpt());
  const [internalShowDrawer, setInternalShowDrawer] = useState<boolean>(false);

  const baziOpt = propBaziOpt ?? internalBaziOpt;
  const setBaziOpt = propSetBaziOpt ?? setInternalBaziOpt;
  const showMobileSettingsDrawer = propShowDrawer ?? internalShowDrawer;
  const setShowMobileSettingsDrawer = propSetShowDrawer ?? setInternalShowDrawer;

  const phone = useCompactViewport("(max-width: 767px)");
  const isVisible = useContext(TechniqueVisibility);
  const {
    viewMode,
    setViewMode,
    pinnedSidebar,
    togglePinnedSidebar,
    isWideDesktop,
  } = useStudioPreferences("bazi");
  const [expandFineFlow, setExpandFineFlow] = useStudioBooleanPreference(
    EXPAND_FINE_FLOW_KEY,
    false,
    EXPAND_FINE_FLOW_LEGACY,
  );
  const [mobileIncludeFlowCols, setMobileIncludeFlowCols] = useState(false);
  const isPro = viewMode === "pro";
  const isLegacy = baziOpt.uiMode === "legacy";

  const boardStageRef = useRef<HTMLDivElement>(null);
  const [boardOutOfView, setBoardOutOfView] = useState(false);

  useEffect(() => {
    if (!phone) {
      setBoardOutOfView(false);
      return;
    }
    const node = boardStageRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setBoardOutOfView(!entry.isIntersecting);
      },
      { threshold: 0.1 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [phone]);

  const scrollToTopBoard = () => {
    boardStageRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const {
    safeLuckIdx,
    selectedYearIdx,
    setSelectedYearIdx,
    selectLuckIndex,
    flowSelection,
    setFlowSelection,
    activeLuck,
    activeYear,
    isTimelineModified,
    handleStepYear,
    handleResetToCurrent,
    resolvedLuckTarget,
    resolvedYearTarget,
  } = useBaZiStudioTimeline({ baziResult, baziOpt, boardStageRef });

  const userStyleTouched = useRef(false);
  const autoStyleFrom = useRef<BaZiChartStyle | null>(null);
  const updateOriginalSchool = useCallback(
    (next: BaZiOpt) => {
      const choice = baziStyleOnSchoolChange(baziOpt, next, {
        currentStyle: baziChartStyle,
        restoreStyle: autoStyleFrom.current,
        userStyleTouched: userStyleTouched.current,
      });
      autoStyleFrom.current = choice.restoreStyle;
      if (choice.style !== baziChartStyle) setBaziChartStyle(choice.style);
      setBaziOpt(next);
    },
    [baziOpt, baziChartStyle, setBaziChartStyle, setBaziOpt],
  );

  const chooseChartStyle = useCallback(
    (style: BaZiChartStyle) => {
      userStyleTouched.current = true;
      setBaziChartStyle(style);
      writeStringStorage("baziChartStyle", style);
    },
    [setBaziChartStyle],
  );

  const persistBaziOpt = useCallback(
    (next: BaZiOpt) => {
      setBaziOpt(next);
      saveBaZiOpt(next);
    },
    [setBaziOpt],
  );

  const chooseOriginalSchool = useCallback(
    (school: NonNullable<BaZiOpt["school"]>) => {
      const next: BaZiOpt = { ...baziOpt, school, showSchoolMarks: school !== "zonghe" ? true : baziOpt.showSchoolMarks };
      updateOriginalSchool(next);
      saveBaZiOpt(next);
    },
    [baziOpt, updateOriginalSchool],
  );

  useEffect(() => {
    return scheduleDeferredSideEffect(() => {
      try {
        const scope = `${paramsData.techniqueScope || "bazi"}`;
        const text = techniqueResult
          ? projectTechniqueText(techniqueResult)
          : buildBaziSnapshotTextGuarded(isRecord(chartParams) ? chartParams : {}, { bazi: baziResult });
        if (!text) return;
        saveTechniqueSnapshot(scope, text, {
          tab: "bazi",
          scope,
          chartStyle: baziChartStyle,
          source: techniqueResult ? "horosa-skill" : "ai/original/eastern/baziSnapshot",
          ...(techniqueResult ? techniqueSnapshotMeta(techniqueResult) : {}),
        });
      } catch {
        /* snapshot errors never affect chart rendering */
      }
    });
  }, [baziResult, chartParams, paramsData.techniqueScope, baziChartStyle, techniqueResult]);

  const { xiElements, jiElements } = useMemo(
    () => deriveBaZiElementHints(baziData, baziOpt.school),
    [baziData, baziOpt.school],
  );

  const {
    genderLabel,
    metaPieces,
    metaLine,
    dayMasterStem,
    dayMasterBranch,
    activeLuckText,
    activeYearText,
    peekSummary,
  } = useMemo(
    () => deriveBaZiStudioMeta({ baziData, paramsData, chartName, activeLuck, activeYear, ageStyle: baziOpt.ageStyle }),
    [baziData, paramsData, chartName, activeLuck, activeYear, baziOpt.ageStyle],
  );

  const activeSchoolLabel = SCHOOL_DISPLAY_NAME[baziOpt.school || "zonghe"] || "综合总论";
  const canPinSidebar = !phone && !isLegacy && (isPro || isWideDesktop);
  const showPinnedLeft = canPinSidebar && pinnedSidebar;

  const handleAskAi = useCallback(() => {
    dispatchOracleAsk({
      label: `八字解读 · ${peekSummary}`,
      prompt: `请结合我的八字命盘（${peekSummary}）为我做一次清晰的整体解读。`,
      technique: "bazi",
      anchor: peekSummary,
    });
  }, [peekSummary]);

  useEffect(() => {
    if (!isVisible) return;
    const onRecalcEvent = () => {
      if (isTimelineModified) {
        handleResetToCurrent();
      } else {
        onRecalculate?.(isRecord(chartParams) ? chartParams : {}, chartName);
      }
    };
    window.addEventListener("xuanyu:recalculate-chart", onRecalcEvent);
    return () => window.removeEventListener("xuanyu:recalculate-chart", onRecalcEvent);
  }, [isVisible, isTimelineModified, handleResetToCurrent, onRecalculate, chartParams, chartName]);

  const effectiveStyle: BaZiChartStyle = isPro ? baziChartStyle : "fine";
  const boardNode = (
    <BaZiStudioBoardSlot
      boardStageRef={boardStageRef}
      isLegacy={isLegacy}
      viewMode={viewMode}
      effectiveStyle={effectiveStyle}
      baziResult={baziResult}
      chartName={chartName}
      chartParams={chartParams}
      baziOpt={baziOpt}
      phone={phone}
      mobileIncludeFlowCols={mobileIncludeFlowCols}
      flowSelection={flowSelection}
      resolvedLuckTarget={resolvedLuckTarget}
      resolvedYearTarget={resolvedYearTarget}
    />
  );

  const termStripNode = !isPro && !isLegacy ? <BaZiTermStrip viewMode={viewMode} /> : null;
  const proTogglesStrip = isPro && !isLegacy ? (
    <BaZiProTogglesStrip effectiveStyle={effectiveStyle} baziOpt={baziOpt} persistBaziOpt={persistBaziOpt} />
  ) : null;
  const mobileLuckStrip =
    phone && !isLegacy && effectiveStyle === "fine" && (activeLuckText || activeYearText) ? (
      <BaZiMobileLuckStrip
        activeLuckText={activeLuckText}
        activeYearText={activeYearText}
        mobileIncludeFlowCols={mobileIncludeFlowCols}
        onToggleFlowCols={() => setMobileIncludeFlowCols((prev) => !prev)}
      />
    ) : null;

  return (
    <div
      className={`bazi-studio-root bazi-studio bazi-mode-${viewMode}${phone ? " bazi-mobile-stream-root" : ""}`}
      data-bazi-layout={phone ? "mobile-stream" : showPinnedLeft ? "pro-three-column" : "modern-two-column"}
    >
      {phone && boardOutOfView && (
        <BaZiMobileStickyMini
          peekSummary={peekSummary}
          scrollToTopBoard={scrollToTopBoard}
          viewMode={viewMode}
          setViewMode={setViewMode}
        />
      )}
      <StudioWorkspaceShell
        className="bazi-studio-shell"
        dataMode={viewMode}
        commandBar={
          <BaZiStudioCommandBar
            viewMode={viewMode}
            setViewMode={setViewMode}
            phone={phone}
            isPro={isPro}
            isLegacy={isLegacy}
            metaLine={metaLine}
            genderLabel={genderLabel}
            dayMasterStem={dayMasterStem}
            dayMasterBranch={dayMasterBranch}
            metaPieces={metaPieces}
            baziChartStyle={baziChartStyle}
            chooseChartStyle={chooseChartStyle}
            baziOpt={baziOpt}
            activeSchoolLabel={activeSchoolLabel}
            chooseOriginalSchool={chooseOriginalSchool}
            handleAskAi={handleAskAi}
            canPinSidebar={canPinSidebar}
            showPinnedLeft={showPinnedLeft}
            togglePinnedSidebar={togglePinnedSidebar}
            showMobileSettingsDrawer={showMobileSettingsDrawer}
            onOpenSettingsDrawer={() => setShowMobileSettingsDrawer(true)}
          />
        }
        masthead={
          phone ? (
            <BaZiMobileMasthead
              metaLine={metaLine}
              isPro={isPro}
              isLegacy={isLegacy}
              baziChartStyle={baziChartStyle}
              chooseChartStyle={chooseChartStyle}
              baziOpt={baziOpt}
              chooseOriginalSchool={chooseOriginalSchool}
            />
          ) : undefined
        }
        pinnedSidebar={showPinnedLeft}
        pinnedAriaLabel="固定八字参数栏"
        settingsDrawerOpen={showMobileSettingsDrawer}
        onSettingsDrawerClose={() => setShowMobileSettingsDrawer(false)}
        settingsDrawerTitle="八字参数"
        settingsDrawerAriaLabel="八字参数设置抽屉"
        settingsDrawerWidth={phone ? "min(360px, 94vw)" : "min(360px, 92vw)"}
        settingsDrawerClassName="xy-workbench-side bazi-settings-drawer"
        settings={
          <BaZiSettingsSidebar
            chartData={{ params: chartParams, name: chartName }}
            baziOpt={baziOpt}
            onUpdateBaziOpt={updateOriginalSchool}
            onRecalculate={(updatedParams, updatedName) => {
              onRecalculate?.(updatedParams, updatedName);
              if (phone || !showPinnedLeft) setShowMobileSettingsDrawer(false);
            }}
            isDrawerMode={!showPinnedLeft}
            chartStyle={baziChartStyle}
            extra={sidebarExtra}
            onChooseLocation={onChooseLocation}
          />
        }
        stageAriaLabel="四柱盘面与行运流年"
        stageClassName="bazi-main-stage"
        stage={
          <div className="bazi-main-stage-inner" id="bazi-zone-chart">
            {phone ? (
              <>
                {mobileLuckStrip}
                {proTogglesStrip}
                {boardNode}
                {termStripNode}
              </>
            ) : (
              <>
                {termStripNode}
                {proTogglesStrip}
                {boardNode}
              </>
            )}
            {!isLegacy && (
              <div className="bazi-flow-card" id="bazi-zone-luck" role="region" aria-label="大运与流年流月流日流时选择">
                <BaZiLuckFlowPanel
                  baziResult={baziResult}
                  selectedLuckIdx={safeLuckIdx}
                  onSelectLuckIdx={selectLuckIndex}
                  selectedYearIdx={selectedYearIdx}
                  onSelectYearIdx={setSelectedYearIdx}
                  onSelectionChange={setFlowSelection}
                  showXiaoyun={baziOpt.showXiaoyun}
                  ageStyle={baziOpt.ageStyle}
                  fineFlowCollapsible
                  fineFlowExpanded={expandFineFlow}
                  onToggleFineFlow={() => setExpandFineFlow(!expandFineFlow)}
                  onStepYear={handleStepYear}
                  onResetToCurrent={handleResetToCurrent}
                  isTimelineModified={isTimelineModified}
                  xiElements={xiElements}
                  jiElements={jiElements}
                />
              </div>
            )}
          </div>
        }
        deckAriaLabel="八字判读与研学舱"
        deckClassName="bazi-inspector-stage"
        deck={
          <BaZiStudioInspectorDeck
            detailsHeader={detailsHeader}
            isLegacy={isLegacy}
            isPro={isPro}
            phone={phone}
            baziResult={baziResult}
            chartName={chartName}
            chartParams={chartParams}
            baziOpt={baziOpt}
            activeLuck={activeLuck}
            activeYear={activeYear}
            flowSelection={flowSelection}
          />
        }
      />
    </div>
  );
}
