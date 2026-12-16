import type { KeyboardEvent, ReactNode } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { ToastNotice } from "../../components/shared";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import { buildMundanePlainModel } from "../auxiliary/auxPlainInsights";
import { AuxiliaryPlainDeck } from "../auxiliary/AuxiliaryPlainDeck";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import { toggleRelativeAspectLines } from "../relative/useRelativeWheelSettings";
import { writeWheelArt, type SharedWheelArt } from "../astroSettings/wheelArtStore";
import { AstroWheel } from "../astro/AstroWheel";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import electionStyles from "../shared/astro-event-workbench.module.css";
import { MUNDANE_RULESETS, MUNDANE_TYPES } from "../../platform/mundane/index";
import { MundaneCyclesPanel } from "./MundaneCyclesPanel";
import { noteStyle } from "./MundaneSharedBlocks";
import type { MundaneChartResult, MundaneRulesetItem, MundaneTab, MundaneTypeItem } from "./mundaneTypes";

export interface MundaneWorkbenchFrameProps {
  referenceLayout: boolean;
  parentVisible: boolean;
  active: boolean;
  calculationVisible: boolean;
  phone: boolean;
  type: string;
  rulesetKey: string;
  yearNow: number;
  value: MundaneChartResult | null;
  eventDate: string;
  eventTime: string;
  eventZone: string;
  eventBusy: boolean;
  eventError: string;
  missingSavedCustom: boolean;
  caseMessage: string;
  wheelSettings: Record<string, unknown>;
  wheelArt: SharedWheelArt;
  tabs: MundaneTab[];
  activeTab: string;
  settingsContent: ReactNode;
  bodyContent: ReactNode;
  onSetTab: (tab: string) => void;
  onClearCaseMessage: () => void;
  onChangeEventMoment: (next: { date: string; time: string }) => void;
  onEventError: (message: string) => void;
  onCastCycleEvent: (row: { year: number; month: number; day: number; hour: number }) => void;
}

export function MundaneWorkbenchFrame(props: MundaneWorkbenchFrameProps) {
  const {
    referenceLayout, parentVisible, active, calculationVisible, phone, type, rulesetKey,
    yearNow, value, eventDate, eventTime, eventZone, eventBusy, eventError, missingSavedCustom,
    caseMessage, wheelSettings, wheelArt, tabs, activeTab, settingsContent, bodyContent,
  } = props;

  const stage = (
    <section className={`election-reference-wheel ${electionStyles.wheel}`} aria-label="世俗盘面" aria-busy={eventBusy}>
      <WorkbenchCanvas fit="square">
        {value ? (
          <AstroWheel
            showToolbar={false} showLegend={false} panZoomEnabled
            onToggleAspectLines={toggleRelativeAspectLines}
            chartData={{ result: value, params: value.params }}
            ariaLabel="世俗星盘"
            settings={{ ...wheelSettings, wheelStyle: wheelArt, referencePalette: true }}
            onCycleWheelStyle={writeWheelArt}
          />
        ) : <div className={`election-wheel-empty ${electionStyles.wheelEmpty}`} />}
      </WorkbenchCanvas>
      {phone && (
        <div className={`election-mobile-stage-controls ${electionStyles.mobileStageControls}`}>
          <p>世俗时间：{eventDate} {eventTime} · {eventZone}</p>
          <ShadcnButton disabled={eventBusy} onClick={() => {
            try { props.onChangeEventMoment(chartZoneCurrentCivil(new Date(), eventZone)); }
            catch (e) { props.onEventError(String(e)); }
          }} variant="outline" type="button">此刻起盘</ShadcnButton>
          {eventBusy && <p role="status">正在起盘…</p>}
          {missingSavedCustom && !eventError && <p role="alert">自定义岁差缺少参考历元或角度；请填写后重新起盘。</p>}
          {eventError && <p role="alert">{eventError}</p>}
        </div>
      )}
    </section>
  );

  const details = (
    <div aria-label={referenceLayout ? "世俗判读" : undefined} className={referenceLayout ? `election-reference-judgment ${electionStyles.judgment}` : undefined}>
      <Tabs className="mundane-detail-tabs gap-0" style={{ minWidth: 0, maxWidth: "100%" }} value={activeTab} onValueChange={next => { if (typeof next === "string") props.onSetTab(next); }}>
        <TabsList variant={tabs.length <= 5 ? "segmented" : "line"} shape="rounded" fill aria-label="世俗占星页签" className="my-2" onKeyDownCapture={(event: KeyboardEvent<HTMLDivElement>) => {
          const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
          const index = buttons.indexOf(event.target as HTMLButtonElement);
          if (index < 0) return;
          const last = buttons.length - 1;
          let next: number;
          switch (event.key) {
            case "ArrowRight": next = index === last ? 0 : index + 1; break;
            case "ArrowLeft": next = index === 0 ? last : index - 1; break;
            case "Home": next = 0; break;
            case "End": next = last; break;
            default: return;
          }
          event.preventDefault(); event.stopPropagation(); props.onSetTab(tabs[next].key); buttons[next].focus();
        }}>
          {tabs.map(t => <TabsTrigger key={t.key} value={t.key}>{t.label}</TabsTrigger>)}
        </TabsList>
        {tabs.filter(t => t.key !== activeTab).map(t => <TabsContent key={t.key} value={t.key} keepMounted />)}
        <TabsContent key="active" value={activeTab} className="mundane-body">
          {bodyContent}
          {referenceLayout && activeTab !== "cycletables" && (
            <MundaneCyclesPanel active={type === "cycles" && calculationVisible} activeTab={activeTab} rulesetKey={rulesetKey} onCast={props.onCastCycleEvent} />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );

  if (referenceLayout) {
    const typeLabel = (MUNDANE_TYPES as MundaneTypeItem[]).find(item => item.key === type)?.label || type;
    const rulesetObj = (MUNDANE_RULESETS as MundaneRulesetItem[]).find(item => item.key === rulesetKey);
    const rulesetLabel = rulesetObj?.short || rulesetObj?.label || rulesetKey;
    const mundanePlainModel = buildMundanePlainModel({ typeLabel, rulesetLabel, year: yearNow, hasChart: Boolean(value) });
    return (
      <TechniqueVisibility.Provider value={parentVisible && active}>
        <ToastNotice message={caseMessage} tone="success" onConsumed={props.onClearCaseMessage} />
        <DualPersonaStudioFrame
          studio="auxiliary" title="世俗盘" guideSummary={mundanePlainModel.guideLine}
          commandCenter={<span className="text-xs text-xy-text-secondary">{typeLabel} · {rulesetLabel}</span>}
          aiPrompt={mundanePlainModel.aiPrompts[0]?.prompt} testId="aux-mundane-studio"
          plainDeck={({ setViewMode }) => <AuxiliaryPlainDeck model={mundanePlainModel} onSwitchToPro={() => setViewMode("pro")} testId="aux-mundane-plain-deck" />}
        >
          <ResponsiveWorkbench desktopColumns="standard" desktopFill title="世俗" className={`mundane-panel election-reference-layout ${electionStyles.layout}`} workspaceLabel="世俗占星"
            overlayClassName={`election-mobile-overlay ${electionStyles.mobileOverlay}`} preserveStage settings={settingsContent} stage={stage} details={details} />
        </DualPersonaStudioFrame>
      </TechniqueVisibility.Provider>
    );
  }
  return (
    <section className="technique-sub-panel mundane-panel" aria-label="世俗占星">
      <ToastNotice message={caseMessage} tone="success" onConsumed={props.onClearCaseMessage} />
      <header style={{ marginBottom: 8 }}>
        <h3 style={{ fontSize: 15, margin: "0 0 4px" }}>世俗占星 · 技法</h3>
      </header>
      {!value && <div className="mundane-no-chart" style={{ ...noteStyle, marginBottom: 8 }}>
        尚未生成星盘，请先排盘查看判读。
      </div>}
      {settingsContent}{details}
    </section>
  );
}
