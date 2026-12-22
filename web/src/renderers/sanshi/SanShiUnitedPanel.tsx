import "@/styles/modules/metaphysics/metaphysics.css";
import { TimePlaceControls } from "@/components/time/TimePlaceControls";
import { Button } from "@/components/ui/button";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { saveManticSnapshot } from "../../ai/original/mantic/index";
import { computeSanshiUnited, type SanshiComputeResult } from "../../platform/sanshi/compute";
import { buildSanshiWorkspaceText, sanshiCaseSourceKey, sanshiSnapshotMeta } from "../../platform/sanshiCase";
import { ResultFeedback } from "@/components/ui/feedback";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { StudioPlainInsightDeck } from "../../components/workbench/StudioPlainInsightDeck";
import { buildSanshiPlainModel } from "./sanshiPlainInsights";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { SanShiOptions } from "./SanShiOptions";
import { SanShiUnifiedBoard } from "./SanShiUnifiedBoard";
import { buildSanShiZiweiSihuaSnapshotLines } from "../../platform/sanshi/sanShiZiWeiSihuaSlice.js";
import { buildDaxianItems, buildLiunianItems } from "../ziwei/ziweiLuck";
import { SanshiReadingDeck } from "./SanshiOverviewDeck";
import { useSanshiSources } from "./useSanshiSources";
import { useSanshiWorkspaceState } from "./useSanshiWorkspaceState";
import {
  SANSHI_DEEP_TABS,
  SANSHI_PROMOTED_SECTIONS,
  pickSanshiPromotedSections,
  splitSanshiSections,
  type SanshiChartInput,
  type SanshiDeepTabKey,
  type SanshiPromotedKey,
} from "./sanshiTypes";
import "./sanshi-united-panel.css";
import "@/styles/modules/metaphysics/metaphysics-ios27.css";

export {
  SANSHI_DEEP_TABS,
  SANSHI_PROMOTED_SECTIONS,
  pickSanshiPromotedSections,
  splitSanshiSections,
  type SanshiDeepTabKey,
  type SanshiPromotedKey,
};

export interface SanShiUnitedPanelProps {
  /** 星历盘（objects/houses/isDiurnal）；缺则月将按中气过宫、外圈星曜显式标注 */
  chart?: SanshiChartInput;
  dateStr?: string;
  timeStr?: string;
  zone?: string;
  lon?: number | string;
  lat?: number | string;
  question?: string;
  onOptionsChange?(sourceChart: SanshiChartInput, options: Record<string, string | number | boolean>): void;
  onWorkspaceChange?(sourceChart: SanshiChartInput, params: Record<string, string | number>): void;
  onSnapshotChange?(sourceChart: SanshiChartInput, snapshot: string): void;
  onRecalculate?(params: Record<string, unknown>): void;
  calculating?: boolean;
  sidebarExtra?: ReactNode;
  zeriMode?: boolean;
}

const NO_DATA = "暂无数据";
const EMPTY_SANSHI_RESULT: SanshiComputeResult = {
  ok: false,
  engine: "sanshi-original-source",
  snapshot: "",
  unavailable: [],
  yuejiangSource: "none",
};

export function SanShiUnitedPanel(props: SanShiUnitedPanelProps) {
  return <SanShiWorkspace key={sanshiCaseSourceKey(props.chart)} {...props} />;
}

function SanShiWorkspace({
  chart,
  dateStr,
  timeStr,
  zone,
  lon,
  lat,
  question,
  onOptionsChange,
  onWorkspaceChange,
  onSnapshotChange,
  onRecalculate,
  calculating = false,
  sidebarExtra,
  zeriMode = false,
}: SanShiUnitedPanelProps) {
  const tabId = useId();
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const [zoomed, setZoomed] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const deck = useRef<HTMLElement>(null);

  const state = useSanshiWorkspaceState({
    chart,
    dateStr,
    timeStr,
    zone,
    lon,
    lat,
    question,
    onOptionsChange,
    onWorkspaceChange,
    onRecalculate,
  });

  useEffect(() => {
    const element = deck.current;
    if (element) (element.closest(".xy-overlay-body") ?? element).scrollTop = 0;
  }, [state.deepTab, state.palace]);

  const sources = useSanshiSources({
    chart: state.sourceChart,
    frozen: state.frozen,
    frozenActive: state.frozenActive,
    damagedFrozen: state.damagedFrozen,
    moment: state.moment,
    place: state.place,
    sex: state.sex,
    timeAlg: state.timeAlg,
    paiPanType: state.paiPanType,
    school: state.school,
    qijuMethod: state.qijuMethod,
    taiyiStyle: state.taiyiStyle,
    taiyiAccum: state.taiyiAccum,
    taiyiTimeBasis: state.taiyiTimeBasis,
    boundary: state.boundary,
    extras: state.extras,
    effectiveOptions: state.effectiveOptions,
    readingKey: state.readingKey,
    retryCount,
  });

  const baseComputed = useMemo<SanshiComputeResult>(
    () =>
      state.damagedFrozen
        ? { ...EMPTY_SANSHI_RESULT, error: "已存三式盘面与参数不一致，请检查原档案。" }
        : state.frozenActive
          ? state.frozen!.computed
          : state.sourceChanged || sources.pendingSources
            ? EMPTY_SANSHI_RESULT
            : computeSanshiUnited({
                date: state.moment.date,
                time: state.moment.time,
                zone: state.moment.zone,
                lon: state.place.lon,
                lat: state.place.lat,
                gender: state.sourceChart?.kind === "sanshi" ? (state.sex === 0 ? "female" : "male") : undefined,
                options: state.effectiveOptions,
                chart: sources.currentAstro,
                qimenCalendar: sources.qimenCalendar,
                taiyiBackendPan: sources.currentTaiyi,
                taiyiUnavailable: sources.currentTaiyiUnavailable,
                preferBackendTaiyi: state.sourceChart?.kind === "sanshi",
                ziweiBackendChart: sources.needsLiveSources && sources.validCastPlace ? sources.currentZiwei ?? null : undefined,
                outerCoord: state.extras.outerCoord === "equatorial" ? "equatorial" : "ecliptic",
              }),
    [
      state.moment,
      state.place,
      state.sex,
      state.effectiveOptions,
      state.extras.outerCoord,
      state.frozenActive,
      state.damagedFrozen,
      state.frozen,
      state.sourceChanged,
      state.sourceChart?.kind,
      sources.currentAstro,
      sources.currentTaiyi,
      sources.currentTaiyiUnavailable,
      sources.currentZiwei,
      sources.qimenCalendar,
      sources.pendingSources,
      sources.needsLiveSources,
      sources.validCastPlace,
    ],
  );

  const computed = useMemo(() => {
    const sihua = baseComputed.ziweiSihua;
    if (!sihua || !baseComputed.snapshot.includes("\n【紫微四化】\n")) return baseComputed;
    const daxian = buildDaxianItems(sihua.chart);
    const daxianIdx = Math.max(0, Math.min(state.sihuaSelection.daxianIdx, daxian.length - 1));
    const liunian = buildLiunianItems(sihua.chart, daxian[daxianIdx] ?? null);
    const liunianIdx = Math.max(0, Math.min(state.sihuaSelection.liunianIdx, liunian.length - 1));
    if (daxianIdx === sihua.daxianIdx && liunianIdx === sihua.liunianIdx) return baseComputed;
    const body = buildSanShiZiweiSihuaSnapshotLines(sihua.chart, daxianIdx, liunianIdx).join("\n");
    const snapshot = baseComputed.snapshot.replace(/(?<=\n【紫微四化】\n)[\s\S]+?(?=\n\n【|$)/, () => body);
    return { ...baseComputed, snapshot, ziweiSihua: { ...sihua, daxianIdx, liunianIdx } };
  }, [baseComputed, state.sihuaSelection.daxianIdx, state.sihuaSelection.liunianIdx]);

  const snapshotReady = Boolean(
    computed.ok &&
      computed.snapshot &&
      !computed.unavailable.length &&
      !state.sourceChanged &&
      !calculating &&
      !sources.pendingSources &&
      !sources.sourceError,
  );
  const readyToSave = snapshotReady && !computed.taiyiUnavailable;

  const sections = useMemo(() => splitSanshiSections(computed.snapshot), [computed.snapshot]);
  const sanshiPlainModel = useMemo(
    () =>
      buildSanshiPlainModel({
        computed,
        sections,
        questionText: state.questionText,
        zeriMode,
        calculating,
      }),
    [computed, sections, state.questionText, zeriMode, calculating],
  );

  useEffect(() => {
    if (state.sourceChanged || !computed.snapshot || (sources.needsLiveSources && !snapshotReady)) {
      invalidateTechniqueSnapshot("sanshiunited");
      onSnapshotChange?.(chart, "");
      return;
    }
    const text = buildSanshiWorkspaceText(computed, state.readingState);
    saveManticSnapshot(
      "sanshiunited",
      () => text,
      "合参",
      state.sourceChart?.kind === "sanshi" && readyToSave ? sanshiSnapshotMeta(chart, state.readingState, computed) : undefined,
    );
    onSnapshotChange?.(chart, computed.snapshot);
    return registerAiSnapshot("sanshi.united", () => ({
      id: "sanshi.united",
      title: "三式合一（奇门·太乙·六壬）合参",
      text,
    }));
  }, [
    computed,
    state.questionText,
    state.moment,
    state.place,
    state.options,
    state.taiyiTimeBasis,
    state.sourceChanged,
    state.sourceChart?.kind,
    sources.needsLiveSources,
    snapshotReady,
    readyToSave,
    chart,
    onSnapshotChange,
  ]);

  const timeControls = (
    <div className="grid min-w-0 gap-2">
      <TimePlaceControls
        label="三式"
        value={{ ...state.moment, latitude: state.place.lat, longitude: state.place.lon, cityName: state.place.cityName }}
        onChange={state.changeTimePlace}
      />
      <ResultFeedback compact error={state.timeError} />
    </div>
  );

  if (state.sourceChanged) {
    return (
      <section aria-label="三式合一">
        <p role="status">正在载入当前盘…</p>
      </section>
    );
  }
  if (!state.moment.date || !state.moment.time) {
    return (
      <section className="technique-sub-panel flex flex-col gap-2.5" aria-label="三式合一">
        {timeControls}
        <ResultFeedback compact empty={`${NO_DATA}：三式合一需要「起局时刻」。请选择公历日期和时刻后起盘。`} />
      </section>
    );
  }

  return (
    <section className="sanshi-shell" aria-label="三式合一">
      <DualPersonaStudioFrame
        studio="sanshi"
        title={zeriMode ? "三式择日" : "三式合一"}
        testId="sanshi-dual-studio"
        guideSummary={sanshiPlainModel.guideLine}
        commandCenter={
          <span className="xy-telemetry-num text-xs text-xy-text-secondary">
            {state.moment.date} {state.moment.time} · {state.place.cityName || "当前坐标"}
          </span>
        }
        getSummaryText={() => computed.snapshot || undefined}
        aiPrompt={sanshiPlainModel.aiPrompts[0]?.prompt}
        plainDeck={({ setViewMode }) => (
          <StudioPlainInsightDeck
            model={sanshiPlainModel}
            onSwitchToPro={() => setViewMode("pro")}
            testId="sanshi-plain-deck"
          />
        )}
      >
        <TechniqueQuickFunctions
          kind="sanshi"
          label="三式合一"
          save
          hasResult={readyToSave}
          actions={[
            { label: "起盘", onClick: () => state.plot(), disabled: !onRecalculate || calculating },
            { label: "此刻起盘", onClick: state.plotNow, disabled: !onRecalculate || calculating },
          ]}
        />
        <ResponsiveWorkbench
          desktopColumns="standard"
          desktopFill
          title={zeriMode ? "三式择日" : "三式合一"}
          className="technique-sub-panel sanshi-workspace"
          overlayClassName="sanshi-mobile-overlay"
          settings={
            <aside
              data-workbench-settings={phone ? "sheet" : ""}
              className="sanshi-workspace-rail"
              data-testid="sanshi-rail"
              aria-label="三式设置"
            >
              {!phone && <SectionHeader title="三式设置" titleAs="h3" className="sanshi-settings-header" />}
              {sidebarExtra}
              {timeControls}
              <SanShiOptions
                sex={state.sex}
                setSex={state.setSex}
                paiPanType={state.paiPanType}
                setPaiPanType={state.handlePaiPanTypeChange}
                school={state.school}
                setSchool={state.setSchool}
                qijuMethod={state.qijuMethod}
                setQijuMethod={state.handleQijuMethodChange}
                shuziReportNumber={state.shuziReportNumber}
                setShuziReportNumber={state.setShuziReportNumber}
                taiyiStyle={state.taiyiStyle}
                setTaiyiStyle={state.setTaiyiStyle}
                taiyiAccum={state.taiyiAccum}
                setTaiyiAccum={state.setTaiyiAccum}
                timeAlg={state.timeAlg}
                setTimeAlg={state.setTimeAlg}
                taiyiTimeBasis={state.taiyiTimeBasis}
                setTaiyiTimeBasis={state.setTaiyiTimeBasis}
                after23NewDay={state.boundary.after23NewDay}
                setAfter23NewDay={state.setAfter23NewDay}
                lateZiHourUseNextDay={state.boundary.lateZiHourUseNextDay}
                setLateZiHourUseNextDay={state.setLateZiHourUseNextDay}
                chartCategory={state.chartCategory}
                setChartCategory={state.setChartCategory}
                faRelatedPeople={state.faRelatedPeople}
                setFaRelatedPeople={state.setFaRelatedPeople}
                guireng={state.guireng}
                setGuireng={state.setGuireng}
                yueJiangMethod={state.yueJiangMethod}
                setYueJiangMethod={state.setYueJiangMethod}
                fenZhouYe={state.fenZhouYe}
                setFenZhouYe={state.setFenZhouYe}
                extra={state.extras}
                setExtra={state.setExtra}
                question={state.questionText}
                setQuestion={state.setQuestionAndNotify}
                zeriMode={zeriMode}
              />
            </aside>
          }
          stage={
            <main className="sanshi-workspace-stage" data-testid="sanshi-stage" aria-busy={sources.pendingSources || undefined}>
              <ResultFeedback
                compact
                className="w-full"
                loading={!sources.sourceError && sources.pendingSources}
                loadingText="正在计算当前三式盘…"
                status={!sources.sourceError && !sources.pendingSources ? computed.taiyiUnavailable : undefined}
                error={sources.sourceError || (!computed.ok && !computed.snapshot ? computed.error : undefined)}
                empty={
                  !sources.sourceError &&
                  !sources.pendingSources &&
                  computed.unavailable.length > 0 &&
                  `${NO_DATA}：${computed.unavailable.join("；")}`
                }
                action={
                  sources.sourceError && sources.validCastPlace ? (
                    <Button type="button" size="sm" variant="outline" onClick={() => setRetryCount((count) => count + 1)}>
                      重试排盘
                    </Button>
                  ) : undefined
                }
              />
              {phone && (
                <div className="sanshi-stage-actions">
                  <Button size="sm" aria-pressed={zoomed} onClick={() => setZoomed((value) => !value)} variant="outline" type="button">
                    {zoomed ? "适合屏幕" : "放大盘面"}
                  </Button>
                </div>
              )}
              <div className={`sanshi-chart-viewport ${phone && zoomed ? "is-zoomed" : ""}`}>
                {sources.pendingSources ? (
                  <div className="sanshi-unified-board rounded-(--xy-radius-md) bg-xy-surface-sunken" aria-hidden="true" />
                ) : (
                  <SanShiUnifiedBoard
                    moment={state.moment}
                    nongli={computed.nongli}
                    liureng={computed.liureng}
                    dunjia={computed.dunjia}
                    lrLayout={computed.lrLayout}
                    keData={computed.keData}
                    sanChuan={computed.sanChuan}
                    outerData={computed.outerData}
                    showWeakSolid={state.extras.showWeakSolid !== false}
                    zoomed={phone && zoomed}
                  />
                )}
              </div>
            </main>
          }
          details={
            <SanshiReadingDeck
              deckRef={deck}
              phone={phone}
              tabId={tabId}
              deepTab={state.deepTab}
              palace={state.palace}
              sections={sections}
              computed={computed}
              timeAlg={state.timeAlg}
              after23NewDay={state.boundary.after23NewDay}
              pendingSources={sources.pendingSources}
              sourceError={sources.sourceError}
              lastTabByGroup={state.lastTabByGroup}
              onSelectDeepTab={state.selectDeepTab}
              onSelectPalace={state.setPalace}
              onSelectSihua={state.selectSihua}
            />
          }
        />
      </DualPersonaStudioFrame>
    </section>
  );
}
