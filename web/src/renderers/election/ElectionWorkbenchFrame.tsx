import type { ReactNode } from "react";
import { ResultFeedback } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import { buildElectionPlainModel } from "../auxiliary/auxPlainInsights";
import { AuxiliaryPlainDeck } from "../auxiliary/AuxiliaryPlainDeck";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import { ToastNotice } from "../../components/shared";
import { AstroWheel } from "../astro/AstroWheel";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import { toggleRelativeAspectLines } from "../relative/useRelativeWheelSettings";
import { writeWheelArt, type SharedWheelArt } from "../astroSettings/wheelArtStore";
import { buildElectionSnapshot } from "../../platform/election";
import type { PdHit, ReturnSetResult } from "../../platform/election/electionNative";
import electionStyles from "../shared/astro-event-workbench.module.css";
import type { ElectionChartResult, ElectionJudgment } from "./electionTypes";

export interface ElectionWorkbenchFrameProps {
  referenceLayout: boolean;
  parentVisible: boolean;
  active: boolean;
  phone: boolean;
  result: ElectionChartResult | null;
  judgment: ElectionJudgment | null;
  schoolLabel: string;
  topicLabel: string;
  returns: ReturnSetResult | null;
  pdHits: PdHit[] | null;
  effectiveDate: string;
  effectiveTime: string;
  effectiveZone: string;
  fetchedStale: boolean;
  busy: boolean;
  missingSavedCustom: boolean;
  error: string;
  engineError: string;
  caseMessage: string;
  wheelSettings: Record<string, unknown>;
  wheelArt: SharedWheelArt;
  mobilePanel: "settings" | "details" | null;
  settingsContent: ReactNode;
  details: ReactNode;
  onClearCaseMessage: () => void;
  onChangeMoment: (next: { date: string; time: string }) => void;
  onError: (message: string) => void;
  onSetMobilePanel: (updater: (previous: "settings" | "details" | null) => "settings" | "details" | null) => void;
}

export function ElectionWorkbenchFrame(props: ElectionWorkbenchFrameProps) {
  const {
    referenceLayout, parentVisible, active, phone, result, judgment, schoolLabel, topicLabel,
    returns, pdHits, effectiveDate, effectiveTime, effectiveZone, fetchedStale, busy,
    missingSavedCustom, error, engineError, caseMessage, wheelSettings, wheelArt,
    mobilePanel, settingsContent, details,
  } = props;

  const stage = (
    <section className={`election-reference-wheel ${electionStyles.wheel}`} aria-label="择日盘面">
      <WorkbenchCanvas fit="square">
        {result ? (
          <AstroWheel
            showToolbar={false} showLegend={false} panZoomEnabled
            onToggleAspectLines={toggleRelativeAspectLines}
            chartData={{ result, params: result.params }}
            ariaLabel="择日星盘"
            settings={{ ...wheelSettings, wheelStyle: wheelArt, referencePalette: true }}
            onCycleWheelStyle={writeWheelArt}
          />
        ) : <div className={`election-wheel-empty ${electionStyles.wheelEmpty}`} />}
      </WorkbenchCanvas>
      {phone && (
        <div className={`election-mobile-stage-controls ${electionStyles.mobileStageControls}`}>
          <p>择日时间：{effectiveDate} {effectiveTime} · {effectiveZone}</p>
          <Button variant="default" onClick={() => {
            try { props.onChangeMoment(chartZoneCurrentCivil(new Date(), effectiveZone)); }
            catch (reason) { props.onError(reason instanceof Error ? reason.message : String(reason)); }
          }} type="button">此刻起盘</Button>
          {fetchedStale && <ResultFeedback status={<>输入已改；请重新起盘。</>} />}
          {busy && <ResultFeedback status={<>正在起盘…</>} />}
          {missingSavedCustom && !error && <ResultFeedback error={<>自定义岁差缺少参考历元或角度；请填写后重新起盘。</>} />}
          {error && <ResultFeedback error={<>{error}</>} />}
          {engineError && <ResultFeedback error={<>判定生成失败：{engineError}</>} />}
        </div>
      )}
    </section>
  );

  if (referenceLayout) {
    const elecPlainModel = buildElectionPlainModel({ judgment, schoolLabel, topicLabel });
    return (
      <TechniqueVisibility.Provider value={parentVisible && active}>
        <ToastNotice message={caseMessage} tone="success" onConsumed={props.onClearCaseMessage} />
        <DualPersonaStudioFrame
          studio="auxiliary" title="择日盘" guideSummary={elecPlainModel.guideLine} guideTone={elecPlainModel.tone}
          commandCenter={<span className="text-xs text-xy-text-secondary">{judgment?.westSchool?.cn || "西方择日"} · {judgment?.topic?.cn || topicLabel}</span>}
          getSummaryText={judgment ? () => buildElectionSnapshot(judgment, { returnSet: returns, pdHits }) : undefined}
          aiPrompt={elecPlainModel.aiPrompts[0]?.prompt} testId="aux-election-studio"
          plainDeck={({ setViewMode }) => <AuxiliaryPlainDeck model={elecPlainModel} onSwitchToPro={() => setViewMode("pro")} testId="aux-election-plain-deck" />}
        >
          <ResponsiveWorkbench
            desktopColumns="standard" desktopFill title="择日"
            className={`xuanyu-election-panel election-reference-layout ${electionStyles.layout}`}
            workspaceLabel="择日盘面板" overlayClassName={`election-mobile-overlay ${electionStyles.mobileOverlay}`}
            preserveStage settings={settingsContent} stage={stage} details={details}
            settingsOpen={mobilePanel === "settings"}
            onSettingsOpenChange={open => props.onSetMobilePanel(previous => open ? "settings" : previous === "settings" ? null : previous)}
            detailsOpen={mobilePanel === "details"}
            onDetailsOpenChange={open => props.onSetMobilePanel(previous => open ? "details" : previous === "details" ? null : previous)}
          />
        </DualPersonaStudioFrame>
      </TechniqueVisibility.Provider>
    );
  }
  return (
    <main className="xuanyu-election-panel" aria-label="择日盘面板" style={{ padding: 14, display: "grid", gap: 14, alignContent: "start" }}>
      <ToastNotice message={caseMessage} tone="success" onConsumed={props.onClearCaseMessage} />
      {settingsContent}{details}
    </main>
  );
}
