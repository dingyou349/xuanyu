import "@/styles/modules/metaphysics/shusuan.css";
import "@/styles/modules/metaphysics/shusuan-codex.css";
import "@/styles/modules/metaphysics/shusuan-codex-views.css";
import "@/styles/modules/metaphysics/shusuan-ios27.css";
import "@/styles/modules/metaphysics/shusuan-editorial.css";
import { Compass } from "lucide-react";
import { useState } from "react";
import { writeShuSuanPageSettings } from "./shusuanPageSettings";
import {
  SCHOOL_NAV,
  TECHNIQUE_CONFIG,
  type ShuSuanBoardProps,
  type ShuSuanInfoTab,
  type ShuSuanSchool,
} from "./shusuanConstants";
import { ShuSuanOptionsPanel } from "./ShuSuanOptionsPanel";
import { ShuSuanSchoolBar } from "./ShuSuanSchoolBar";
import { ShuSuanBottomQuickDock } from "./ShuSuanBottomQuickDock";
import { ResultShell } from "../result-shell/ResultShell";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { StudioActionButton } from "../../components/workbench/StudioCommandBar";
import { ShuSuanPlainDeck } from "./ShuSuanPlainDeck";
import { ShuSuanBookmarksProvider } from "./shusuanBookmarks";
import { ShuSuanStageControlsContext } from "./ShuSuanKeCalibrationBar";
import { ShuSuanSchoolGuideModal } from "./ShuSuanSchoolGuideModal";
import { buildShuSuanSnapshotModels, formatShuSuanSummaryText } from "./shusuanBoardHelpers";
import { Tabs, TabsContent } from "../../components/ui/tabs";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { ShuSuanInspectorTarget } from "./ShuSuanInspector";
import { isShuSuanGanzhi } from "./shusuanLocalCalendar";
import { useShuSuanBoardState } from "./useShuSuanBoardState";
import { ShuSuanStageRouter } from "./ShuSuanStageRouter";
import { ShuSuanMotionStage } from "./ShuSuanMotionStage";

export type { ShuSuanSchool, ShuSuanInfoTab, ShuSuanBoardProps };
export { buildShuSuanSnapshotModels };

export function ShuSuanBoard(props: ShuSuanBoardProps) {
  const { chart, variant, hideSchoolBar = false, hideMobileSchoolBar = false, calculating = false } = props;
  const phone = useCompactViewport("(max-width: 767px)");
  const routedSubtabs = Boolean(hideSchoolBar || variant);
  const hideSchoolNav = routedSubtabs || (phone && hideMobileSchoolBar);
  const [quickDetailsOpen, setQuickDetailsOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [inspectorTarget] = useState<HTMLElement | null>(() =>
    typeof document === "undefined" ? null : document.createElement("div"),
  );

  const state = useShuSuanBoardState(props);
  const {
    params, sourceOptions, activeSchool, renderedSchool, isSwitchingSchool, transitionDir, activeTab, setActiveTab,
    dateStr, setDateStr, timeStr, setTimeStr, zone, gender, setGender,
    handleSelectSchool, beijiSettings, setBeijiSettings, nanjiSettings, setNanjiSettings, nanjiError,
    chunziSettings, setChunziSettings, chunziError, ke, setKe, useKey, setUseKey,
    pillarOverride, setPillarOverride, overridePillars, setOverridePillars, pillarOverrideError,
    tiebanMethod, setTiebanMethod, tiebanMainSettings, setTiebanMainSettings, tiebanError,
    tiebanSchool, setTiebanSchool, tiebanKeSystem, setTiebanKeSystem, tiebanTwinFen, setTiebanTwinFen,
    tiebanGuofang, setTiebanGuofang, tiebanPillars, tiebanPillarSourceLabel, tiebanFrameworkOptions, tiebanFrameworkSnapshot,
    fendjingManual, setFendjingManual, fendjingYearStem, setFendjingYearStem, fendjingHourStem, setFendjingHourStem,
    canpingMethod, setCanpingMethod, canpingDayun, setCanpingDayun,
    heluoZiShu, setHeluoZiShu, heluoSettings, setHeluoSettings, setHeluoAdvanced, publishHeluoOptions,
    zhengchuanSchool, handleSelectZhengchuanSchool, zhengchuanAskGz, setZhengchuanAskGz,
    zhengchuanFatherAge, setZhengchuanFatherAge, zhengchuanMotherAge, setZhengchuanMotherAge,
    zhengchuanYuan, setZhengchuanYuan, liuqinHour, setLiuqinHour, liuqinEnv, setLiuqinEnv,
    xinyiSettings, setXinyiSettings, dadingSettings, setDadingSettings,
    nativeCanping, sameResultBirth, localCalendar, nativeDisplayPillars, nativeDisplayComplete,
    verifiedSchool, submitCalculation, refresh, refreshOption, changeMoment,
    hasInspector, stageControls, reportLiveSummary, displayPillars, shusuanPlainModel, quickDockTabs,
  } = state;

  const bookmarkScopeKey = `${dateStr}|${timeStr}|${gender}|${activeSchool}|${activeSchool === "zhengchuan" ? zhengchuanSchool : ""}`;

  const quickDock = (
    <ShuSuanBottomQuickDock
      activeSchool={activeSchool}
      activeTab={activeTab}
      setActiveTab={(tab) => { setActiveTab(tab); if (hasInspector) setQuickDetailsOpen(true); }}
      onExecute={submitCalculation}
      tabsOverride={quickDockTabs}
    />
  );

  return (
    <ShuSuanBookmarksProvider scopeKey={bookmarkScopeKey}>
      <ShuSuanStageControlsContext.Provider value={stageControls}>
        <Tabs
          unstyled
          className="shusuan-technique-tabs"
          value={activeSchool}
          orientation="horizontal"
          onValueChange={(value) => { if (typeof value === "string") handleSelectSchool(value as ShuSuanSchool); }}
        >
          <ResultShell
            kind={chart.kind || activeSchool}
            rootClassName="shusuan-page-root xuanyu-huangji-page xuanyu-kinastro-redesign xuanyu-kinastro-module-shusuan"
            tools={false}
          >
            <DualPersonaStudioFrame
              studio="shusuan"
              title={TECHNIQUE_CONFIG[activeSchool]?.techniqueLabel || "数算"}
              testId="shusuan-dual-studio"
              allowProSettingsToggle
              defaultDesktopSettingsOpen={false}
              guideSummary={shusuanPlainModel.guideLine}
              extraActions={
                <StudioActionButton
                  variant="default"
                  title="打开数算九派图谱导览"
                  ariaLabel="数算九派导览"
                  onClick={() => setGuideOpen(true)}
                >
                  <Compass size={13} aria-hidden="true" />
                  <span>{phone ? "导览" : "九派导览"}</span>
                </StudioActionButton>
              }
              commandCenter={
                phone ? undefined : (
                  <span className="xy-telemetry-num text-xs text-xy-text-secondary">
                    {SCHOOL_NAV.find((s) => s.id === activeSchool)?.label || activeSchool}
                    {displayPillars ? ` · ${displayPillars.year} ${displayPillars.month} ${displayPillars.day} ${displayPillars.hour}` : ""}
                  </span>
                )
              }
              subHeader={
                !hideSchoolNav || activeSchool === "zhengchuan" ? (
                  <ShuSuanSchoolBar
                    activeSchool={activeSchool}
                    onSelectSchool={handleSelectSchool}
                    zhengchuanSchool={zhengchuanSchool}
                    onSelectZhengchuanSchool={handleSelectZhengchuanSchool}
                    compact={phone}
                    hideSchoolNav={hideSchoolNav}
                  />
                ) : undefined
              }
              getSummaryText={() =>
                formatShuSuanSummaryText({
                  techniqueLabel: TECHNIQUE_CONFIG[activeSchool]?.techniqueLabel || activeSchool,
                  dateStr,
                  timeStr,
                  gender,
                  displayPillars,
                  headline: shusuanPlainModel.headline,
                  metrics: shusuanPlainModel.metrics,
                })
              }
              aiPrompt={shusuanPlainModel.aiPrompts[0]?.prompt}
              plainDeck={({ setViewMode }) => (
                <ShuSuanPlainDeck
                  stageKey={`${renderedSchool}:${renderedSchool === "zhengchuan" ? zhengchuanSchool : ""}`}
                  direction={transitionDir}
                  isSwitching={isSwitchingSchool}
                  model={shusuanPlainModel}
                  schoolLabel={TECHNIQUE_CONFIG[renderedSchool]?.techniqueLabel || "数算"}
                  onSwitchToPro={() => setViewMode("pro")}
                />
              )}
            >
              {({ viewMode }) => (
                <ShuSuanInspectorTarget.Provider value={phone ? inspectorTarget : null}>
                  {quickDock}
                  <ResponsiveWorkbench
                    desktopColumns="standard"
                    desktopFill
                    title="数算"
                    className="xuanyu-kinastro-grid"
                    preserveStage
                    detailsOpen={quickDetailsOpen}
                    onDetailsOpenChange={setQuickDetailsOpen}
                    overlayClassName="shusuan-mobile-overlay"
                    showDetails={hasInspector}
                    settings={
                      <ShuSuanOptionsPanel
                        activeSchool={activeSchool}
                        calculating={calculating}
                        zone={zone}
                        dateStr={dateStr}
                        setDateStr={setDateStr}
                        timeStr={timeStr}
                        setTimeStr={setTimeStr}
                        onMomentChange={changeMoment}
                        gender={gender}
                        setGender={refreshOption(setGender)}
                        ke={ke}
                        setKe={refreshOption(setKe)}
                        useKey={useKey}
                        setUseKey={(value) => { setUseKey(value); writeShuSuanPageSettings({ useKey: value }); refresh(); }}
                        pillarOverride={pillarOverride}
                        pillarOverrideError={pillarOverrideError}
                        setPillarOverride={(value) => {
                          setPillarOverride(value);
                          if (Object.values(overridePillars).some(isShuSuanGanzhi)) refresh();
                        }}
                        overridePillars={overridePillars}
                        setOverridePillars={(action) => {
                          const next = typeof action === "function" ? action(overridePillars) : action;
                          setOverridePillars(next);
                          for (const key of ["year", "month", "day", "hour"] as const) {
                            if (next[key] === overridePillars[key]) continue;
                            if (isShuSuanGanzhi(next[key].trim()) || (!next[key].trim() && `${key}Gz` in sourceOptions)) refresh();
                          }
                        }}
                        tiebanMainSettings={tiebanMainSettings}
                        setTiebanMainSettings={(action) => {
                          const next = typeof action === "function" ? action(tiebanMainSettings) : action;
                          setTiebanMainSettings(next);
                          writeShuSuanPageSettings({ tiebanDayunSteps: Number(next.dayunSteps) });
                          refresh();
                        }}
                        tiebanError={tiebanError}
                        tiebanMethod={tiebanMethod}
                        setTiebanMethod={(value) => {
                          setTiebanMethod(value);
                          writeShuSuanPageSettings({ tiebanMethod: value === "算盘打数" ? "suanpan" : "kunji" });
                          refresh();
                        }}
                        tiebanSchool={tiebanSchool}
                        setTiebanSchool={(value) => {
                          setTiebanSchool(value);
                          writeShuSuanPageSettings({ tiebanSchool: value.includes("北") ? "north" : "south" });
                          refresh();
                        }}
                        tiebanKeSystem={tiebanKeSystem}
                        setTiebanKeSystem={(value) => {
                          setTiebanKeSystem(value);
                          writeShuSuanPageSettings({ tiebanKeSystem: ({ "清八刻": "qing8", "明百刻": "ming100", "十二刻斗宫": "dou12" } as Record<string, string>)[value] });
                        }}
                        tiebanTwinFen={tiebanTwinFen}
                        setTiebanTwinFen={setTiebanTwinFen}
                        tiebanGuofang={tiebanGuofang}
                        setTiebanGuofang={setTiebanGuofang}
                        fendjingManual={fendjingManual}
                        setFendjingManual={refreshOption(setFendjingManual)}
                        fendjingYearStem={fendjingYearStem}
                        setFendjingYearStem={refreshOption(setFendjingYearStem)}
                        fendjingHourStem={fendjingHourStem}
                        setFendjingHourStem={refreshOption(setFendjingHourStem)}
                        canpingMethod={canpingMethod}
                        setCanpingMethod={(next) => { setCanpingMethod(next); writeShuSuanPageSettings({ canpingMethod: next }); refresh(); }}
                        canpingDayun={canpingDayun}
                        setCanpingDayun={(next) => { setCanpingDayun(next); writeShuSuanPageSettings({ canpingDayun: next }); refresh(); }}
                        heluoZiShu={heluoZiShu}
                        setHeluoZiShu={setHeluoZiShu}
                        heluoSettings={heluoSettings}
                        setHeluoSettings={setHeluoSettings}
                        zhengchuanSchool={zhengchuanSchool}
                        setZhengchuanSchool={handleSelectZhengchuanSchool}
                        zhengchuanAskGz={zhengchuanAskGz}
                        setZhengchuanAskGz={setZhengchuanAskGz}
                        zhengchuanFatherAge={zhengchuanFatherAge}
                        setZhengchuanFatherAge={setZhengchuanFatherAge}
                        zhengchuanMotherAge={zhengchuanMotherAge}
                        setZhengchuanMotherAge={setZhengchuanMotherAge}
                        zhengchuanYuan={zhengchuanYuan}
                        setZhengchuanYuan={setZhengchuanYuan}
                        liuqinHour={liuqinHour}
                        setLiuqinHour={setLiuqinHour}
                        liuqinEnv={liuqinEnv}
                        setLiuqinEnv={setLiuqinEnv}
                        birthHourBranch={localCalendar.complete ? localCalendar.pillars.hour[1] : ""}
                        xinyiSettings={xinyiSettings}
                        setXinyiSettings={setXinyiSettings}
                        dadingSettings={dadingSettings}
                        setDadingSettings={setDadingSettings}
                        nanjiSettings={nanjiSettings}
                        setNanjiSettings={refreshOption(setNanjiSettings)}
                        nanjiError={nanjiError}
                        chunziSettings={chunziSettings}
                        setChunziSettings={(action) => {
                          const next = typeof action === "function" ? action(chunziSettings) : action;
                          setChunziSettings(next);
                          writeShuSuanPageSettings({ chunziResultLimit: next.chunziResultLimit });
                          refresh();
                        }}
                        chunziError={chunziError}
                        beijiSettings={beijiSettings}
                        setBeijiSettings={refreshOption(setBeijiSettings)}
                        onExecute={submitCalculation}
                      />
                    }
                    stage={
                      <TabsContent
                        unstyled
                        keepMounted
                        value={activeSchool}
                        className="shusuan-school-panel"
                        role={phone ? "region" : "tabpanel"}
                        aria-label={TECHNIQUE_CONFIG[activeSchool]?.techniqueLabel}
                      >
                        <ShuSuanMotionStage
                          stageKey={`${renderedSchool}:${renderedSchool === "zhengchuan" ? zhengchuanSchool : ""}`}
                          direction={transitionDir}
                          isSwitchingSchool={isSwitchingSchool}
                          isRecalculating={Boolean(calculating || isSwitchingSchool)}
                          switchingLabel={`正在切换至${TECHNIQUE_CONFIG[activeSchool]?.techniqueLabel || "数算"}`}
                          showInspectorColumn={Boolean(!phone && viewMode === "pro" && hasInspector)}
                        >
                          <ShuSuanStageRouter
                            chart={chart}
                            params={params}
                            sourceOptions={sourceOptions}
                            activeSchool={renderedSchool}
                            activeTab={activeTab}
                            setActiveTab={setActiveTab}
                            viewMode={viewMode}
                            dateStr={dateStr}
                            timeStr={timeStr}
                            zone={zone}
                            gender={gender}
                            sameResultBirth={sameResultBirth}
                            localCalendar={localCalendar}
                            nativeDisplayPillars={nativeDisplayPillars}
                            nativeDisplayComplete={nativeDisplayComplete}
                            nativeCanping={nativeCanping}
                            verifiedSchool={verifiedSchool}
                            heluoZiShu={heluoZiShu}
                            heluoSettings={heluoSettings}
                            setHeluoSettings={setHeluoSettings}
                            onHeluoAdvancedChange={(next) => { setHeluoAdvanced(next); publishHeluoOptions(heluoZiShu, heluoSettings, next); }}
                            zhengchuanSchool={zhengchuanSchool}
                            zhengchuanAskGz={zhengchuanAskGz}
                            zhengchuanFatherAge={zhengchuanFatherAge}
                            zhengchuanMotherAge={zhengchuanMotherAge}
                            zhengchuanYuan={zhengchuanYuan}
                            liuqinHour={liuqinHour}
                            liuqinEnv={liuqinEnv}
                            dadingSettings={dadingSettings}
                            xinyiSettings={xinyiSettings}
                            tiebanPillars={tiebanPillars}
                            tiebanPillarSourceLabel={tiebanPillarSourceLabel}
                            tiebanFrameworkOptions={tiebanFrameworkOptions}
                            tiebanTwinFen={tiebanTwinFen}
                            tiebanGuofang={tiebanGuofang}
                            tiebanKeSystem={tiebanKeSystem}
                            tiebanFrameworkSnapshot={tiebanFrameworkSnapshot}
                            onLiveSummary={reportLiveSummary}
                          />
                        </ShuSuanMotionStage>
                      </TabsContent>
                    }
                    details={
                      phone ? (
                        <div
                          ref={(node) => {
                            if (node && inspectorTarget && inspectorTarget.parentNode !== node) node.appendChild(inspectorTarget);
                          }}
                        />
                      ) : null
                    }
                  />
                </ShuSuanInspectorTarget.Provider>
              )}
            </DualPersonaStudioFrame>
            <ShuSuanSchoolGuideModal
              open={guideOpen}
              onClose={() => setGuideOpen(false)}
              activeSchool={activeSchool}
              zhengchuanSchool={zhengchuanSchool}
              onSelectSchool={handleSelectSchool}
              onSelectZhengchuanSchool={handleSelectZhengchuanSchool}
            />
          </ResultShell>
        </Tabs>
      </ShuSuanStageControlsContext.Provider>
    </ShuSuanBookmarksProvider>
  );
}
