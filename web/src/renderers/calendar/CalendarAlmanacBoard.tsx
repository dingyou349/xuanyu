import { useCallback, useMemo, useRef, type ReactNode } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { AlmanacDayGods, AlmanacDayHours, AlmanacDaySummary } from "./AlmanacDayCard";
import { AlmanacDetailButton } from "./AlmanacDetailButton";
import { CalendarAlmanacToolbar } from "./CalendarAlmanacToolbar";
import { QimenYearGuaBlock } from "./CalendarQimenYearGua";
import {
  CalendarHuangliMonthPanel,
  CalendarMonthHeading,
  CalendarNongliView,
  CalendarYearBoardPanel,
} from "./CalendarSubViews";
import { TongshuSchoolPanels } from "./TongshuSchoolPanels";
import { buildCalendarPlainModel } from "./calendarPlainInsights";
import { dayInMonth } from "./calendarBoardHelpers";
import { useCalendarAlmanacState } from "./useCalendarAlmanacState";
import type {
  AlmanacDay,
  CalendarChartInput,
  TongshuSchoolNeeds,
} from "./calendarTypes";
import { ResultShell } from "../result-shell/ResultShell";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { StudioPlainInsightDeck } from "../../components/workbench/StudioPlainInsightDeck";
import { TechniqueRail, TechniqueRailLayout } from "../../components/workbench/TechniqueRail";
import { menuById, workbenchTabs } from "../../design/workbench";
import { WorkspaceChunk } from "../../components/WorkspaceChunk";
import { riziResultWorkspace } from "../../resultWorkspaceLoaders";
import { notFetched } from "../degradeCopy";
import {
  DEFAULT_TONGSHU_SETTINGS,
  getTongshuOptionsKey,
  schoolNeeds,
} from "../../platform/calendar/tongshuSchools.js";
import type { TongshuSettings } from "../../platform/calendar/tongshuSettings";
import "./calendar-p4.css";
import "./calendar-p4-hours.css";
import "./calendar-p4-rizi.css";
import "./calendar-p4-mobile.css";

const RiziDayPanel = riziResultWorkspace.Component;
const ALMANAC_TABS = workbenchTabs(menuById("calendar")).map(({ id, label }) => ({ value: id, label }));

export function CalendarAlmanacBoard({
  chart,
  initialView,
  zeriMode = false,
  selectedDate,
  onSelectionChange,
  onSelectView,
  actions,
}: {
  chart?: CalendarChartInput;
  initialView?: string;
  zeriMode?: boolean;
  selectedDate?: string;
  onSelectionChange?: (selection: { date: string; hour: number; day: AlmanacDay }) => void;
  onSelectView?: (view: string) => void;
  actions?: ReactNode;
}) {
  const nongliDetails = useRef<HTMLElement>(null);
  const huangliDetails = useRef<HTMLElement>(null);
  const huangliHours = useRef<HTMLElement>(null);
  const tongshuDetails = useRef<HTMLElement>(null);

  const getTongshuKey = useCallback(
    (settings: TongshuSettings, ymd: string) => getTongshuOptionsKey({ ...settings, date: ymd }),
    [],
  );

  const state = useCalendarAlmanacState({
    chart,
    initialView,
    zeriMode,
    selectedDate,
    onSelectionChange,
    onSelectView,
    getTongshuKey,
  });

  const {
    view,
    riziVisited,
    y,
    m,
    d,
    hour,
    ymd,
    day,
    yearDraft,
    setYearDraft,
    dateStep,
    setDateStep,
    setM,
    setD,
    setHour,
    settings,
    updateSettings,
    yearCategory,
    setYearCategory,
    yearCategories,
    includeBurial,
    setIncludeBurial,
    highlightEvent,
    setHighlightEvent,
    highlightMatchDates,
    setQimenHour,
    tongshu,
    donggongVerdict,
    donggongMonth,
    qimenRows,
    qimenActive,
    liexiuContext,
    monthRequest,
    referenceMonth,
    monthFailed,
    calendarMonth,
    nongliDay,
    nongliGua,
    huangliMonth,
    yearBoard,
    yearList,
    yearGua,
    availableDays,
    commitYear,
    selectDate,
    selectToday,
    stepMonthBy,
    changeView,
    selectSubtechnique,
    retryMonth,
  } = state;

  const showDayReadings = view === "huangli" || zeriMode;
  const selectedTab = view === "year" ? "huangli" : view;
  const tongshuNeeds = schoolNeeds(settings.school || DEFAULT_TONGSHU_SETTINGS.school) as TongshuSchoolNeeds;

  const monthSource = !referenceMonth && (
    <div className="calendar-p4-month-source">
      <span role="status">{monthFailed ? "离线历算 · 北京时间" : "正在更新历法…"}</span>
      {monthFailed && (
        <ShadcnButton type="button" size="xs" variant="ghost" aria-label="重试月历" onClick={retryMonth}>
          刷新
        </ShadcnButton>
      )}
    </div>
  );

  const renderMonthHeading = (headerActions?: ReactNode) => (
    <CalendarMonthHeading
      y={y}
      m={m}
      view={view}
      showContext={Boolean(referenceMonth)}
      zone={monthRequest.zone}
      lon={monthRequest.lon}
      onPrevMonth={() => stepMonthBy(-1)}
      onToday={selectToday}
      onNextMonth={() => stepMonthBy(1)}
      headerActions={headerActions}
    />
  );

  const toolbar = (
    <CalendarAlmanacToolbar
      view={view}
      zeriMode={zeriMode}
      y={y}
      m={m}
      d={d}
      hour={hour}
      ymd={ymd}
      yearDraft={yearDraft}
      availableDays={availableDays}
      dateStep={dateStep}
      settings={settings}
      tongshuNeeds={tongshuNeeds}
      yearCategory={yearCategory}
      yearCategories={yearCategories}
      includeBurial={includeBurial}
      actions={actions}
      onChangeView={changeView}
      onUpdateSettings={updateSettings}
      onYearDraftChange={setYearDraft}
      onCommitYear={commitYear}
      onResetYearDraft={() => setYearDraft(String(y))}
      onSelectMonth={(next) => { setM(next); setD((current) => dayInMonth(y, next, current)); }}
      onSelectDay={setD}
      onSelectHour={setHour}
      onDateStepChange={setDateStep}
      onSelectDate={selectDate}
      onSelectToday={selectToday}
      onYearCategoryChange={setYearCategory}
      onIncludeBurialChange={(next) => {
        setIncludeBurial(next);
        if (!next && yearCategory === "burial") setYearCategory("marriage");
      }}
    />
  );

  const monthPanel = view === "huangli" && (
    <CalendarHuangliMonthPanel
      y={y}
      m={m}
      ymd={ymd}
      zeriMode={zeriMode}
      huangliMonth={huangliMonth}
      highlightEvent={highlightEvent}
      highlightMatchDates={highlightMatchDates}
      monthHeading={renderMonthHeading(
        <ShadcnButton size="sm" onClick={() => changeView("year")} variant="outline" type="button">年度吉日榜</ShadcnButton>,
      )}
      monthSource={monthSource}
      huangliDetailsRef={huangliDetails}
      onPrevMonth={() => stepMonthBy(-1)}
      onToday={selectToday}
      onNextMonth={() => stepMonthBy(1)}
      onOpenYearBoard={() => changeView("year")}
      onHighlightEventChange={setHighlightEvent}
      onSelectDate={selectDate}
    />
  );

  const dayPanel = showDayReadings && (
    <AlmanacDaySummary day={day} hour={hour} ref={huangliDetails}><QimenYearGuaBlock info={yearGua} /></AlmanacDaySummary>
  );
  const dayGods = showDayReadings && <AlmanacDayGods day={day} />;
  const sidePanel = showDayReadings && (
    <AlmanacDayHours day={day} hour={hour} onSelectHour={setHour} ref={huangliHours}>{zeriMode && dayGods}</AlmanacDayHours>
  );
  const yearPanel = view === "year" && yearBoard && (
    <CalendarYearBoardPanel
      y={y}
      yearBoard={yearBoard}
      yearList={yearList}
      onPickDate={(dateStr) => { if (selectDate(dateStr)) changeView("huangli"); }}
    />
  );

  const calendarPlain = useMemo(
    () =>
      buildCalendarPlainModel({
        view,
        ymd,
        day,
        highlightEvent: view === "huangli" ? highlightEvent : "",
        highlightCount: view === "huangli" ? highlightMatchDates.size : 0,
        tongshuSchoolLabel: tongshu?.kind,
      }),
    [view, ymd, day, highlightEvent, highlightMatchDates.size, tongshu?.kind],
  );

  const shellContent = (
    <ResultShell
      kind="calendar"
      ariaLabel="老黄历与通书择日"
      style={{ marginTop: zeriMode ? 12 : 0, display: "flex", flexDirection: "column", gap: 10 }}
      title="农历 · 老黄历 · 通书择日"
      state={{ empty: !chart, emptyText: notFetched("日历与宜忌查询参数") }}
    >
      {zeriMode && (
        <ResponsiveWorkbench
          title="黄历择日"
          className="calendar-zeri-responsive"
          workspaceLabel="黄历月历工作区"
          overlayClassName="calendar-zeri-overlay"
          desktopStageFirst
          preserveStage
          settings={toolbar}
          stage={<div className="calendar-zeri-stage">{view === "huangli" ? monthPanel : yearPanel}</div>}
          details={<div className="calendar-zeri-details">{dayPanel}{sidePanel}</div>}
          detailsLabel="日课"
          showDetails={view === "huangli"}
        />
      )}

      {!zeriMode && (
        <Tabs unstyled className="calendar-p4-tabs-root" value={selectedTab} orientation="horizontal" onValueChange={selectSubtechnique}>
          <TechniqueRailLayout
            placement="top"
            navigation={
              <TechniqueRail
                layout={{ placement: "top", orientation: "horizontal", picker: false }}
                label="黄历视图"
                value={selectedTab}
                items={ALMANAC_TABS}
                onSelect={selectSubtechnique}
                onReselect={view === "year" ? selectSubtechnique : undefined}
                testId="technique-subtabs"
              />
            }
          >
            {view !== "rizi" && (
              <TabsContent value={selectedTab} className="calendar-p4-tab-content">
                {toolbar}
                {view === "nongli" && (
                  <CalendarNongliView
                    ymd={ymd}
                    calendarMonth={calendarMonth}
                    referenceMonthLoaded={Boolean(referenceMonth)}
                    nongliDay={nongliDay}
                    day={day}
                    nongliGua={nongliGua}
                    monthHeading={renderMonthHeading()}
                    monthSource={monthSource}
                    nongliDetailsRef={nongliDetails}
                    onSelectDate={selectDate}
                    onOpenHuangli={() => selectSubtechnique("huangli")}
                  />
                )}
                {view === "huangli" && day && (
                  <div className="calendar-reading-layout calendar-p4-workbench" aria-label="老黄历工作台">
                    {monthPanel}
                    <div className="calendar-day-reading">
                      {dayPanel}
                      {dayGods}
                      <AlmanacDetailButton target={huangliHours}>查看时辰吉凶</AlmanacDetailButton>
                    </div>
                    {sidePanel}
                  </div>
                )}
                {view === "tongshu" && tongshu && (
                  <TongshuSchoolPanels
                    y={y}
                    m={m}
                    ymd={ymd}
                    settings={settings}
                    tongshu={tongshu}
                    donggongVerdict={donggongVerdict}
                    donggongMonth={donggongMonth}
                    qimenRows={qimenRows}
                    qimenActive={qimenActive}
                    liexiuContext={liexiuContext}
                    tongshuDetailsRef={tongshuDetails}
                    onSelectDay={setD}
                    onSelectDate={selectDate}
                    onSelectQimenHour={setQimenHour}
                  />
                )}
                {yearPanel}
              </TabsContent>
            )}
            {riziVisited && (
              <TabsContent value="rizi" keepMounted className="calendar-p4-tab-content">
                {actions}
                <WorkspaceChunk label="日子馆" loadingVariant="text"><RiziDayPanel active={view === "rizi"} /></WorkspaceChunk>
              </TabsContent>
            )}
          </TechniqueRailLayout>
        </Tabs>
      )}
    </ResultShell>
  );

  if (zeriMode) return shellContent;

  return (
    <DualPersonaStudioFrame
      studio="calendar"
      title="黄历与通书"
      testId="calendar-dual-studio"
      guideSummary={calendarPlain.model.guideLine}
      commandCenter={<span className="text-xs text-xy-text-secondary">{calendarPlain.model.headline}</span>}
      getSummaryText={() => calendarPlain.summaryText}
      aiPrompt={calendarPlain.model.aiPrompts[0]?.prompt}
      plainDeck={({ setViewMode }) => (
        <StudioPlainInsightDeck
          model={calendarPlain.model}
          onSwitchToPro={() => setViewMode("pro")}
          testId="calendar-plain-deck"
        />
      )}
    >
      {shellContent}
    </DualPersonaStudioFrame>
  );
}
