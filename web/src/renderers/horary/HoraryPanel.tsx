import { useContext, useEffect, useId, useMemo, useState } from "react";
import { TabPanelGroup } from "../../components/shared";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import { buildHoraryPlainModel } from "../auxiliary/auxPlainInsights";
import { AuxiliaryPlainDeck } from "../auxiliary/AuxiliaryPlainDeck";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { runHorary } from "../../platform/horary/horaryEngine.js";
import { buildHorarySnapshot } from "../../platform/horary/horarySnapshot.js";
import { saveMiscSnapshot } from "../../ai/original/misc/save";
import { schoolOf, horaryJudgeOpts, effectiveHoraryParams, presetOf } from "../../platform/horary/horarySchools.js";
import { judgeLayerOverrides } from "../../platform/horary/judgeLayerOverrides.js";
import { sphericalMidpoint } from "../../platform/horary/horaryCore.js";
import { convertLatStrToDegree, convertLonStrToDegree } from "../../platform/horary/astroHelper.js";
import { horaryResultProblem } from "../../platform/horary/index";
import { writeHoraryOverride, writeHoraryPageSettings } from "../../platform/horary/horaryPageSettings";
import {
  HORARY_CATEGORY_LIST,
  HORARY_SCHOOL_MAP,
  HORARY_TEXT,
  horaryResultOf,
  readHoraryCaseState,
  type HoraryCaseState,
  type HoraryJudgment,
  type HoraryMidpointResult,
  type HoraryPanelProps,
  type HorarySchoolConfig,
} from "./horaryTypes";
import { HorarySettingsSections, type HoraryLayerFlags } from "./HorarySettingsSections";
import { HoraryJudgmentPrimary } from "./HoraryJudgmentSections";
import { HoraryJudgmentDetails } from "./HoraryDetailSections";

export type { HoraryCaseState, HoraryPanelProps };

const HORARY_VERDICT_DISCLAIMER = "卜卦只呈现证据与倾向，不替你下命定结论；势均力敌时建议另择时再问。";

const HORARY_VIEWS: ReadonlyArray<readonly [string, string]> = [
  ["grounding", "定盘"], ["verdict", "裁决"], ["sig", "征象"], ["perfection", "完成"],
  ["reception", "古典"], ["timing", "时空"], ["describe", "描述"],
];

export function HoraryPanel({
  chart, dateStr, timeStr, zone, initialSchool, onSchoolChange,
  referenceLayout = false, timeLocationControls, displayControls, wheel,
  mobileStageControls, active = true, globalRevision = 0, layerDisabled = false,
  termRingEnabled = true, initialCaseState, onCaseStateChange, onApplyCamp,
}: HoraryPanelProps) {
  const controlId = useId();
  const phone = useCompactViewport("(max-width: 767px)");
  const parentVisible = useContext(TechniqueVisibility);
  const result = useMemo(() => horaryResultOf(chart), [chart]);
  const params = (result && result.params) || {};
  const fields = useMemo(() => ({ hsys: { value: params.hsys } }), [params.hsys]);

  const [seed] = useState(() => readHoraryCaseState(initialCaseState, initialSchool));
  const [schoolChoice, setSchoolChoice] = useState<string | null>(initialCaseState || initialSchool ? seed.horarySchool : null);
  const [category, setCategory] = useState(seed.questionCategory);
  const [overrides, setOverrides] = useState<Record<string, unknown>>(seed.horaryOverrides);
  const [questionText, setQuestionText] = useState(seed.questionText);
  const [castingCamp, setCastingCamp] = useState(seed.castingCamp);
  const [sincerityConfirmed, setSincerity] = useState(seed.sincerityConfirmed);
  const [confirmYouthMatch, setYouth] = useState(seed.confirmYouthMatch);
  const [isEventChart, setEventChart] = useState(seed.isEventChart);
  const [turnP, setTurnP] = useState(seed.turnP);
  const [turnT, setTurnT] = useState(seed.turnT);
  const [querentLon, setQuerentLon] = useState(seed.querentLon);
  const [querentLat, setQuerentLat] = useState(seed.querentLat);
  const [querentDate, setQuerentDate] = useState(seed.querentDate);
  const [querentTime, setQuerentTime] = useState(seed.querentTime);
  const [querentZone, setQuerentZone] = useState(seed.querentZone);
  const [querentPlace, setQuerentPlace] = useState(seed.querentPlace);
  const [querentPickerOpen, setQuerentPickerOpen] = useState(false);
  const [campError, setCampError] = useState("");
  const [activeView, setActiveView] = useState(seed.activeView);
  const [layers, setLayers] = useState<HoraryLayerFlags>(() => ({
    chartFocus: seed.chartFocus, overlayPerfection: seed.overlayPerfection,
    overlayAntiscia: seed.overlayAntiscia, overlayTerms: seed.overlayTerms, overlayStars: seed.overlayStars,
  }));

  const schoolId = schoolChoice && HORARY_SCHOOL_MAP[schoolChoice]
    ? schoolChoice
    : (result && params.hsys !== undefined ? (presetOf(fields) as string) : "classical");
  const school = schoolOf(schoolId) as HorarySchoolConfig;
  const effective = effectiveHoraryParams(schoolId, overrides) as Record<string, unknown>;

  useEffect(() => {
    onCaseStateChange?.({
      horarySchool: schoolId, questionCategory: category, horaryOverrides: overrides, questionText, castingCamp,
      sincerityConfirmed, confirmYouthMatch, isEventChart, turnP, turnT,
      querentLon, querentLat, querentDate, querentTime, querentZone, querentPlace, activeView, ...layers,
    });
  }, [
    onCaseStateChange, schoolId, category, overrides, questionText, castingCamp,
    sincerityConfirmed, confirmYouthMatch, isEventChart, turnP, turnT,
    querentLon, querentLat, querentDate, querentTime, querentZone, querentPlace, activeView, layers,
  ]);

  const problem = result ? horaryResultProblem(result) : "尚无排盘结果，请先起盘。";

  const opts = useMemo<Record<string, unknown>>(() => ({
    ...(horaryJudgeOpts(schoolId, overrides, judgeLayerOverrides()) as Record<string, unknown>),
    sincerityConfirmed, confirmYouthMatch, isEventChart,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [schoolId, overrides, sincerityConfirmed, confirmYouthMatch, isEventChart, globalRevision]);

  const judgment = useMemo<HoraryJudgment | null>(() => {
    if (!result || problem) return null;
    try {
      return runHorary(result, category, opts) as HoraryJudgment;
    } catch {
      return null;
    }
  }, [result, problem, category, opts]);

  useEffect(() => {
    if (!active || !judgment || !result) return undefined;
    const moduleText = buildHorarySnapshot(judgment, result, { questionText, castingCamp });
    if (moduleText) {
      saveMiscSnapshot("horary", moduleText, { tab: "judgment", category, castingCamp, builder: "buildHorarySnapshot" });
    }
    return registerAiSnapshot("horary.judgment", () => ({
      id: "horary.judgment",
      title: "卜卦判定",
      text: moduleText,
    }));
  }, [judgment, result, questionText, castingCamp, category, active]);

  const setParam = (key: string, value: unknown, presetValue: unknown) => {
    if (referenceLayout) writeHoraryOverride(key, value);
    setOverrides((prev) => {
      const next = { ...prev };
      if (value === presetValue) delete next[key];
      else next[key] = value;
      return next;
    });
  };

  const midpoint = useMemo<HoraryMidpointResult | null>(() => {
    if (castingCamp === "astrologer") return null;
    const chartLat = params.gpsLat !== undefined && params.gpsLat !== null ? Number(params.gpsLat) : convertLatStrToDegree(params.lat);
    const chartLon = params.gpsLon !== undefined && params.gpsLon !== null ? Number(params.gpsLon) : convertLonStrToDegree(params.lon);
    const qLat = querentLat.trim() === "" ? null : Number(querentLat);
    const qLon = querentLon.trim() === "" ? null : Number(querentLon);
    if (castingCamp === "querent") {
      if (qLat === null || qLon === null) return { kind: "querent", ok: false };
      return { kind: "querent", ok: true, lat: qLat, lng: qLon };
    }
    if (chartLat === null || chartLon === null || qLat === null || qLon === null) {
      return { kind: "midpoint", ok: false };
    }
    const m = sphericalMidpoint(chartLat, chartLon, qLat, qLon) as { lat: number; lng: number };
    return { kind: "midpoint", ok: true, lat: m.lat, lng: m.lng };
  }, [castingCamp, params.gpsLat, params.gpsLon, params.lat, params.lon, querentLat, querentLon]);

  const settingsNode = (
    <HorarySettingsSections
      controlId={controlId}
      referenceLayout={referenceLayout}
      dateStr={dateStr}
      timeStr={timeStr}
      zone={zone}
      schoolId={schoolId}
      school={school}
      category={category}
      overrides={overrides}
      opts={opts}
      effective={effective}
      questionText={questionText}
      castingCamp={castingCamp}
      sincerityConfirmed={sincerityConfirmed}
      confirmYouthMatch={confirmYouthMatch}
      isEventChart={isEventChart}
      layers={layers}
      layerDisabled={layerDisabled}
      termRingEnabled={termRingEnabled}
      querentDate={querentDate}
      querentTime={querentTime}
      querentZone={querentZone}
      querentLon={querentLon}
      querentLat={querentLat}
      querentPlace={querentPlace}
      querentPickerOpen={querentPickerOpen}
      campError={campError}
      midpoint={midpoint}
      onQuestionTextChange={setQuestionText}
      onSchoolSelect={(value) => {
        setSchoolChoice(value);
        setOverrides((previous) => Object.fromEntries(Object.entries(previous).filter(([key]) => key === "personScope" || key === "querentGender")));
        onSchoolChange?.(value);
      }}
      onCategoryChange={setCategory}
      onCastingCampChange={setCastingCamp}
      onParamChange={setParam}
      onResetOverrides={() => {
        setOverrides((previous) => Object.fromEntries(Object.entries(previous).filter(([key]) => key === "personScope" || key === "querentGender")));
        writeHoraryPageSettings({ horaryOverrides: {} });
        onSchoolChange?.(schoolId);
      }}
      onLayerChange={(key, value) => setLayers((previous) => ({ ...previous, [key]: value }))}
      onSincerityChange={setSincerity}
      onYouthChange={setYouth}
      onEventChartChange={setEventChart}
      onQuerentDateChange={setQuerentDate}
      onQuerentTimeChange={setQuerentTime}
      onQuerentZoneChange={setQuerentZone}
      onQuerentLonChange={setQuerentLon}
      onQuerentLatChange={setQuerentLat}
      onQuerentPlaceChange={setQuerentPlace}
      onQuerentPickerOpenChange={setQuerentPickerOpen}
      onApplyCampClick={() => setCampError(onApplyCamp?.({
        horarySchool: schoolId, questionCategory: category, horaryOverrides: overrides, questionText, castingCamp,
        sincerityConfirmed, confirmYouthMatch, isEventChart, turnP, turnT,
        querentLon, querentLat, querentDate, querentTime, querentZone, querentPlace, activeView, ...layers,
      }) || "")}
    />
  );

  const output = (
    <>
      {problem ? (
        <section style={HORARY_TEXT.section} role="status" aria-label="卜卦暂无数据">
          <h3 style={HORARY_TEXT.head}>暂无数据</h3>
          <p style={HORARY_TEXT.note}>{problem}</p>
        </section>
      ) : null}
      {judgment ? (
        <>
          <HoraryJudgmentPrimary
            j={judgment} opts={opts} school={school}
            turnP={turnP} turnT={turnT} setTurnP={setTurnP} setTurnT={setTurnT}
            activeView={referenceLayout ? activeView : undefined}
            category={category} referenceLayout={referenceLayout}
            questionText={questionText} castingCamp={castingCamp}
            disclaimer={HORARY_VERDICT_DISCLAIMER}
          />
          <HoraryJudgmentDetails
            j={judgment} opts={opts}
            activeView={referenceLayout ? activeView : undefined}
            referenceLayout={referenceLayout}
          />
        </>
      ) : null}
    </>
  );

  if (referenceLayout) {
    const settingsContent = (
      <aside data-workbench-settings="" className="horary-reference-settings" aria-label="卜卦设置栏">
        {timeLocationControls}
        {settingsNode}
        {displayControls}
      </aside>
    );
    const stage = (
      <section className="horary-reference-wheel" aria-label="卜卦盘面">
        <WorkbenchCanvas fit="square">{wheel}</WorkbenchCanvas>{phone && mobileStageControls}
      </section>
    );
    const details = (
      <section className="horary-reference-output" aria-label="卜卦判读栏">
        <TabPanelGroup className="horary-view-tabs" label="卜卦判读" activeKey={activeView} onChange={setActiveView}
          items={HORARY_VIEWS.map(([key, label]) => ({ key, label, children: output }))} />
      </section>
    );
    const catObj = HORARY_CATEGORY_LIST.find((item) => item.value === category);
    const horaryPlainModel = buildHoraryPlainModel({
      judgment,
      schoolLabel: school.cn,
      questionText,
      categoryLabel: catObj?.label || "综合能否成事",
    });
    return (
      <TechniqueVisibility.Provider value={parentVisible && active}>
        <DualPersonaStudioFrame
          studio="auxiliary"
          title="卜卦盘"
          guideSummary={horaryPlainModel.guideLine}
          guideTone={horaryPlainModel.tone}
          commandCenter={<span className="text-xs text-xy-text-secondary">{school.cn} · {catObj?.label || "综合"}</span>}
          getSummaryText={judgment ? () => buildHorarySnapshot(judgment, questionText, castingCamp, opts, school) : undefined}
          aiPrompt={horaryPlainModel.aiPrompts[0]?.prompt}
          testId="aux-horary-studio"
          plainDeck={({ setViewMode }) => (
            <AuxiliaryPlainDeck model={horaryPlainModel} onSwitchToPro={() => setViewMode("pro")} testId="aux-horary-plain-deck" />
          )}
        >
          <ResponsiveWorkbench desktopColumns="standard" desktopFill title="卜卦" className="horary-reference-layout" workspaceLabel="卜卦判定面板"
            overlayClassName="horary-mobile-overlay" preserveStage settings={settingsContent} stage={stage} details={details} />
        </DualPersonaStudioFrame>
      </TechniqueVisibility.Provider>
    );
  }

  return (
    <main className="xuanyu-kinastro-board" aria-label="卜卦判定面板" style={{ padding: 14, display: "grid", gap: 0, alignContent: "start" }}>
      {settingsNode}
      {output}
    </main>
  );
}
