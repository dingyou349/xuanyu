import { Table as SharedTable } from "@/components/ui/table";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useContext, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { XQSelect, XQSegmentedControl, XQSideSection, XQTabs } from "../../components/xq-ui";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import { useCompactViewport } from "../../pages/home/useCompactViewport";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import { Checkbox } from "../../components/ui/checkbox";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { runHorary } from "../../platform/horary/horaryEngine.js";
import { buildHorarySnapshot } from "../../platform/horary/horarySnapshot.js";
import { saveMiscSnapshot } from "../../ai/original/misc/save";
import {
  HORARY_SCHOOL_ORDER, HORARY_SCHOOLS, HORARY_PARAM_SPEC, schoolOf, horaryJudgeOpts,
  effectiveHoraryParams, overrideCount, presetOf,
} from "../../platform/horary/horarySchools.js";
import { judgeLayerOverrides } from "../../platform/horary/judgeLayerOverrides.js";
import { getQuestionGuide } from "../../platform/horary/questionGuide.js";
import { buildAntisciaTable } from "../../platform/horary/antisciaTable.js";
import { NATURAL_SIGNIFICATORS } from "../../platform/horary/naturalSignificators.js";
import { turnedHouseOf } from "../../platform/horary/significators.js";
import {
  HORARY_CATEGORIES, CAMP_OPTIONS, PANEL_GROUP_ORDER, PANEL_GROUP_OF, CHALDEAN_SEQ, ANG_CN, LEAN,
  HoraryGrounding, HoraryGroundingStateOf, sphericalMidpoint,
  cn, clsPlanetCnUI, plainState, classicalReception, dignCn, hasRefuse, pGlyph,
} from "../../platform/horary/horaryCore.js";
import { convertLatToStr, convertLonToStr, convertLatStrToDegree, convertLonStrToDegree } from "../../platform/horary/astroHelper.js";
import { horaryResultProblem } from "../../platform/horary/index";
import { writeHoraryOverride, writeHoraryPageSettings } from "../../platform/horary/horaryPageSettings";
import { CityPickerModal } from "../../components/CityPickerModal";

/**
 * 卜卦（西洋 Horary）移动端面板。
 *
 * 输入 = 星阙原版排盘结果（`/chart` 的 Result：chart.objects / chart.houses / isDiurnal / 后端接纳互容段…）；
 * 判定 = vendored 原版引擎 runHorary 逐字现算（金标 159 组见 tests/horary-original-source-parity.test.ts）；
 * 文案常量（19 条考量三态、总判档、宫主星/接纳/状态行、迦勒底时序）全部取自 horaryCore 逐字提取片断。
 *
 * 严禁造假：没有排盘结果 / 结果不完整时一律显式「未取数」，不画示例盘、不注册 AI 快照。
 */
export interface HoraryPanelProps {
  /** 星阙原版排盘结果（Result）或移动端包装 { chart: Result }；缺则显式未取数。 */
  chart?: any;
  dateStr?: string;
  timeStr?: string;
  zone?: string;
  initialSchool?: string;
  onSchoolChange?: (school: string) => void;
  referenceLayout?: boolean;
  timeLocationControls?: ReactNode;
  displayControls?: ReactNode;
  wheel?: ReactNode;
  mobileStageControls?: ReactNode;
  active?: boolean;
  globalRevision?: number;
  layerDisabled?: boolean;
  termRingEnabled?: boolean;
  initialCaseState?: unknown;
  onCaseStateChange?: (state: HoraryCaseState) => void;
  onApplyCamp?: (state: HoraryCaseState) => string | null;
}

export type HoraryCaseState = {
  horarySchool: string; questionCategory: string; horaryOverrides: Record<string, any>;
  questionText: string; castingCamp: string; sincerityConfirmed: boolean; confirmYouthMatch: boolean;
  isEventChart: boolean; turnP: number; turnT: number; querentLon: string; querentLat: string;
  querentDate: string; querentTime: string; querentZone: string; querentPlace: string; activeView: string;
  chartFocus: boolean; overlayPerfection: boolean; overlayAntiscia: boolean; overlayTerms: boolean; overlayStars: boolean;
};

function readHoraryCaseState(value: unknown, initialSchool?: string): HoraryCaseState {
  const raw = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
  const overrides: Record<string, any> = {};
  if (raw.horaryOverrides && typeof raw.horaryOverrides === "object" && !Array.isArray(raw.horaryOverrides)) {
    for (const spec of HORARY_PARAM_SPEC) {
      const entry = raw.horaryOverrides[spec.key];
      if (spec.type === "switch" ? typeof entry === "boolean" : spec.options?.some((option: any) => option.value === entry)) overrides[spec.key] = entry;
    }
  }
  const school = typeof raw.horarySchool === "string" && HORARY_SCHOOLS[raw.horarySchool] ? raw.horarySchool : initialSchool || "classical";
  const validHouse = (n: unknown, fallback: number) => Number.isInteger(n) && Number(n) >= 1 && Number(n) <= 12 ? Number(n) : fallback;
  return {
    horarySchool: school,
    questionCategory: HORARY_CATEGORIES.some((item: any) => item.value === raw.questionCategory) ? raw.questionCategory : "general",
    horaryOverrides: overrides,
    questionText: typeof raw.questionText === "string" ? raw.questionText.slice(0, 200) : "",
    castingCamp: CAMP_OPTIONS.some((item: any) => item.value === raw.castingCamp) ? raw.castingCamp : "astrologer",
    sincerityConfirmed: typeof raw.sincerityConfirmed === "boolean" ? raw.sincerityConfirmed : true,
    confirmYouthMatch: raw.confirmYouthMatch === true,
    isEventChart: raw.isEventChart === true,
    turnP: validHouse(raw.turnP, 3), turnT: validHouse(raw.turnT, 2),
    querentLon: typeof raw.querentLon === "string" ? raw.querentLon.slice(0, 80) : "",
    querentLat: typeof raw.querentLat === "string" ? raw.querentLat.slice(0, 80) : "",
    querentDate: typeof raw.querentDate === "string" ? raw.querentDate.slice(0, 40) : "",
    querentTime: typeof raw.querentTime === "string" ? raw.querentTime.slice(0, 40) : "",
    querentZone: typeof raw.querentZone === "string" ? raw.querentZone.slice(0, 40) : "",
    querentPlace: typeof raw.querentPlace === "string" ? raw.querentPlace.slice(0, 200) : "",
    activeView: ["grounding", "verdict", "sig", "perfection", "reception", "timing", "describe"].includes(raw.activeView) ? raw.activeView : "verdict",
    chartFocus: raw.chartFocus !== false, overlayPerfection: raw.overlayPerfection !== false,
    overlayAntiscia: raw.overlayAntiscia !== false, overlayTerms: raw.overlayTerms !== false, overlayStars: raw.overlayStars !== false,
  };
}

const TEXT = {
  section: { padding: 12, borderRadius: 12, border: "1px solid var(--xq-separator,rgba(128,128,128,.22))", background: "var(--xq-secondary-system-background,rgba(80,80,110,.08))", marginBottom: 10 } as const,
  head: { margin: "0 0 6px", fontSize: 14 } as const,
  note: { fontSize: 12, lineHeight: 1.6, color: "var(--xq-secondary-label,rgba(100,100,110,.95))" } as const,
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 8 } as const,
  field: { display: "grid", gap: 4, fontSize: 12.5 } as const,
  line: { fontSize: 12.5, lineHeight: 1.7, margin: "2px 0" } as const,
  pos: { color: "var(--xq-system-green)" } as const,
  neg: { color: "var(--xq-system-red)" } as const,
};

function HorarySideSection({ referenceLayout, title, label, storageKey, children }: {
  referenceLayout: boolean; title: string; label: string; storageKey: string; children: ReactNode;
}) {
  if (referenceLayout) return <XQSideSection title={title} storageKey={storageKey} role="region" aria-label={label}>{children}</XQSideSection>;
  return <section style={TEXT.section} aria-label={label}><h3 style={TEXT.head}>{title}</h3>{children}</section>;
}

const SEVEN = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"];
const ASPECT_CN: Record<number, string> = { 0: "合相", 60: "六合", 90: "四分(刑)", 120: "三合", 180: "对分(冲)" };

function resultOf(input: unknown): any | null {
  const boxed = input as any;
  if (!boxed || typeof boxed !== "object") return null;
  // calculate_chart / /api/v1/calculate 外壳 { kind, result: Result }。
  const candidate = boxed.result && typeof boxed.result === "object" ? boxed.result : boxed;
  if (candidate.chart && typeof candidate.chart === "object" && Array.isArray(candidate.chart.objects)) return candidate;   // 原版 Result
  if (candidate.chart && candidate.chart.chart && Array.isArray(candidate.chart.chart.objects)) return candidate.chart;     // 移动端包装
  return null;
}
function text(v: unknown): string {
  if (typeof v === "string" && v.length) return v;
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "未取数";
}
function num(v: unknown, digits = 1): string {
  return typeof v === "number" && Number.isFinite(v) ? v.toFixed(digits) : "未取数";
}

export function HoraryPanel({ chart, dateStr, timeStr, zone, initialSchool, onSchoolChange, referenceLayout = false, timeLocationControls, displayControls, wheel, mobileStageControls, active = true, globalRevision = 0, layerDisabled = false, termRingEnabled = true, initialCaseState, onCaseStateChange, onApplyCamp }: HoraryPanelProps) {
  const controlId = useId();
  const phone = useCompactViewport("(max-width: 767px)");
  const parentVisible = useContext(TechniqueVisibility);
  const result = useMemo(() => resultOf(chart), [chart]);
  const params = (result && result.params) || {};
  const fields = useMemo(() => ({ hsys: { value: params.hsys } }), [params.hsys]);

  const [seed] = useState(() => readHoraryCaseState(initialCaseState, initialSchool));
  const [schoolChoice, setSchoolChoice] = useState<string | null>(initialCaseState || initialSchool ? seed.horarySchool : null);
  const [category, setCategory] = useState(seed.questionCategory);
  const [overrides, setOverrides] = useState<Record<string, any>>(seed.horaryOverrides);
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
  const [layers, setLayers] = useState(() => ({ chartFocus: seed.chartFocus, overlayPerfection: seed.overlayPerfection,
    overlayAntiscia: seed.overlayAntiscia, overlayTerms: seed.overlayTerms, overlayStars: seed.overlayStars }));

  const schoolId = schoolChoice && HORARY_SCHOOLS[schoolChoice]
    ? schoolChoice
    : (result && params.hsys !== undefined ? presetOf(fields) : "classical");
  const school = schoolOf(schoolId);
  const effective = effectiveHoraryParams(schoolId, overrides) as Record<string, any>;
  useEffect(() => {
    onCaseStateChange?.({ horarySchool: schoolId, questionCategory: category, horaryOverrides: overrides, questionText, castingCamp,
      sincerityConfirmed, confirmYouthMatch, isEventChart, turnP, turnT, querentLon, querentLat, querentDate, querentTime, querentZone, querentPlace, activeView, ...layers });
  }, [onCaseStateChange, schoolId, category, overrides, questionText, castingCamp, sincerityConfirmed, confirmYouthMatch, isEventChart, turnP, turnT, querentLon, querentLat, querentDate, querentTime, querentZone, querentPlace, activeView, layers]);
  const problem = result ? horaryResultProblem(result) : "尚无排盘结果，请先起盘。";

  const opts = useMemo(() => ({
    ...horaryJudgeOpts(schoolId, overrides, judgeLayerOverrides()),
    sincerityConfirmed, confirmYouthMatch, isEventChart,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [schoolId, overrides, sincerityConfirmed, confirmYouthMatch, isEventChart, globalRevision]);

  const judgment = useMemo(() => {
    if (!result || problem) return null;
    try {
      return runHorary(result, category, opts);
    } catch {
      return null;
    }
  }, [result, problem, category, opts]);

  useEffect(() => {
    if (!active || !judgment || !result) return undefined;
    // 持久化模块快照（原版 saveModuleAISnapshot('horary')）：真实判定才写；空内容不覆盖旧快照。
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

  const midpoint = useMemo(() => {
    if (castingCamp === "astrologer") return null;
    const chartLat = params.gpsLat !== undefined && params.gpsLat !== null ? Number(params.gpsLat) : convertLatStrToDegree(params.lat);
    const chartLon = params.gpsLon !== undefined && params.gpsLon !== null ? Number(params.gpsLon) : convertLonStrToDegree(params.lon);
    const qLat = querentLat.trim() === "" ? null : Number(querentLat);
    const qLon = querentLon.trim() === "" ? null : Number(querentLon);
    if (castingCamp === "querent") {
      if (qLat === null || qLon === null) return { kind: "querent", ok: false as const };
      return { kind: "querent", ok: true as const, lat: qLat, lng: qLon };
    }
    if (chartLat === null || chartLon === null || qLat === null || qLon === null) {
      return { kind: "midpoint", ok: false as const };
    }
    const m = sphericalMidpoint(chartLat, chartLon, qLat, qLon);
    return { kind: "midpoint", ok: true as const, lat: m.lat, lng: m.lng };
  }, [castingCamp, params.gpsLat, params.gpsLon, params.lat, params.lon, querentLat, querentLon]);

  const orderedParams = PANEL_GROUP_ORDER.flatMap((group: string) => HORARY_PARAM_SPEC.filter((p: any) =>
    p.scope === "horary" && (PANEL_GROUP_OF[p.key] || PANEL_GROUP_ORDER[0]) === group));
  const paramControl = (p: any, advanced: boolean) => {
    const label = advanced && (p.key === "personScope" || p.key === "querentGender") ? `判读参数：${p.label}` : p.label;
    const preset = school.backend?.[p.key] ?? school.judge?.[p.key] ?? p.default;
    if (p.type === "switch") return <label key={p.key} className={advanced && p.label.length >= 7 ? "horary-param-full" : undefined} style={TEXT.field}>
      <Checkbox aria-label={label} checked={!!(opts[p.key] ?? effective[p.key])}
        disabled={p.key === "refranationIncludeSignChange" && !opts.refranationAsDestruction}
        title={p.key === "refranationIncludeSignChange" && !opts.refranationAsDestruction ? "须先开「撤回作独立破坏」" : p.key === "includeOuter" && Number(effective.tradition) !== 0 ? "古典星集预设只影响盘面显示；判读是否计入三王星由本开关定" : undefined}
        onCheckedChange={value => setParam(p.key, value, preset)} />{p.label}{overrides[p.key] !== undefined && advanced ? " ·改" : ""}
    </label>;
    return <div key={p.key} className="horary-param-select" style={{ ...TEXT.field, minWidth: 0 }}>
      <label htmlFor={`${controlId}-param-${p.key}`}>{p.label}{overrides[p.key] !== undefined && advanced ? " ·改" : ""}</label>
      <XQSelect id={`${controlId}-param-${p.key}`} ariaLabel={label} value={String(opts[p.key] ?? effective[p.key])}
        options={(p.options || []).map((o: any) => ({ value: String(o.value), label: o.label }))} onChange={value => {
          const hit = (p.options || []).find((o: any) => String(o.value) === value);
          setParam(p.key, hit ? hit.value : value, preset);
        }} />
    </div>;
  };

  const settings = (<>
      <HorarySideSection referenceLayout={referenceLayout} title={referenceLayout ? "卜卦设置" : "卜卦（Horary）"} label="卜卦起卦信息" storageKey="horary.opts">
        <div className={referenceLayout ? "horary-reference-primary-fields" : undefined} style={referenceLayout ? { ...TEXT.grid, gridTemplateColumns: "repeat(2,minmax(0,1fr))" } : TEXT.grid}>
          <label style={TEXT.field}>所问之事（自由问句）
            {referenceLayout ? <ShadcnTextarea unstyled aria-label="所问之事" rows={2} maxLength={200} value={questionText} placeholder="用一句话写下所问之事" onChange={e => setQuestionText(e.target.value)} />
              : <ShadcnInput unstyled aria-label="所问之事" maxLength={200} value={questionText} placeholder="用一句话写下所问之事" onChange={e => setQuestionText(e.target.value)} />}
          </label>
          <div style={{ ...TEXT.field, minWidth: 0 }}><label htmlFor={`${controlId}-school`}>判读流派</label>
            <XQSelect id={`${controlId}-school`} ariaLabel="判读流派" value={schoolId} options={HORARY_SCHOOL_ORDER.map((id: string) => ({ value: id, label: HORARY_SCHOOLS[id].cn }))}
              onChange={value => { setSchoolChoice(value); setOverrides((previous) => Object.fromEntries(Object.entries(previous).filter(([key]) => key === "personScope" || key === "querentGender"))); onSchoolChange?.(value); }} />
          </div>
          <div style={{ ...TEXT.field, minWidth: 0 }}><label htmlFor={`${controlId}-category`}>问题类别</label>
            <XQSelect id={`${controlId}-category`} ariaLabel="问题类别" value={category} options={HORARY_CATEGORIES} onChange={setCategory} />
          </div>
          {referenceLayout && ["personScope", "querentGender"].map((key) => {
            const spec = HORARY_PARAM_SPEC.find((item: any) => item.key === key);
            return <div key={key} style={{ ...TEXT.field, minWidth: 0 }}><label htmlFor={`${controlId}-primary-${key}`}>{spec.label}</label>
              <XQSelect id={`${controlId}-primary-${key}`} ariaLabel={spec.label} value={String(overrides[key] ?? spec.default)}
                options={spec.options.map((option: any) => ({ value: String(option.value), label: option.label }))}
                onChange={value => setParam(key, value, spec.default)} />
            </div>;
          })}
          {referenceLayout ? <div className="horary-reference-camp"><span>起盘阵营</span>
            <XQSegmentedControl ariaLabel="起盘阵营" value={castingCamp} options={CAMP_OPTIONS} onChange={setCastingCamp} />
          </div> : <div style={{ ...TEXT.field, minWidth: 0 }}><label htmlFor={`${controlId}-camp`}>起盘阵营</label>
            <XQSelect id={`${controlId}-camp`} ariaLabel="起盘阵营" value={castingCamp} options={CAMP_OPTIONS} onChange={setCastingCamp} />
          </div>}
        </div>
        <p style={TEXT.line}>
          判读流派：<b>{school.cn}</b> · {school.desc}
          {overrideCount(overrides) > 0 ? `（已自定义 ${overrideCount(overrides)} 项）` : ""}
        </p>
        <p style={TEXT.line}>
          起卦时刻：{text(dateStr)} {timeStr ? timeStr : ""}　时区：{text(zone)}
        </p>
        <div className={referenceLayout ? "horary-reference-layer-fields" : undefined} style={TEXT.grid}>
          {referenceLayout && ([["chartFocus", "盘面聚焦征象宫"], ["overlayPerfection", "盘面完成法连线"], ["overlayAntiscia", "盘面映点标记"], ["overlayTerms", "界限环按界主着色"], ["overlayStars", "恒星命中轮缘标注"]] as const).map(([key, label]) =>
            <label key={key} style={TEXT.field}>{label}<Checkbox aria-label={label} checked={layers[key]}
              disabled={layerDisabled || (key === "overlayTerms" && !termRingEnabled)}
              title={layerDisabled ? "方形盘不画判读叠层，仅经典圆盘下生效" : key === "overlayTerms" && !termRingEnabled ? "需先在「设置 → 星盘设置」开启「界」显示环" : undefined}
              onCheckedChange={value => { setLayers(previous => ({ ...previous, [key]: value })); writeHoraryPageSettings({ [key]: value }); }} /></label>)}
          <label style={TEXT.field}>真诚自评
            <Checkbox aria-label="真诚自评" checked={sincerityConfirmed} onCheckedChange={setSincerity} />
          </label>
          <label style={TEXT.field}>体貌合上升
            <Checkbox aria-label="体貌合上升" checked={confirmYouthMatch} onCheckedChange={setYouth} />
          </label>
          <label style={TEXT.field}>事件盘（客观时刻）
            <Checkbox aria-label="事件盘" checked={isEventChart} onCheckedChange={setEventChart} />
          </label>
        </div>
        {castingCamp !== "astrologer" ? (
          <div style={{ marginTop: 8 }}>
            <div style={TEXT.grid}>
              {referenceLayout && <><label style={TEXT.field}>问卜者日期
                <ShadcnInput unstyled aria-label="问卜者日期" value={querentDate} placeholder="YYYY-MM-DD" onChange={(e) => setQuerentDate(e.target.value)} />
              </label><label style={TEXT.field}>问卜者时刻
                <ShadcnInput unstyled aria-label="问卜者时刻" value={querentTime} placeholder="HH:MM:SS" onChange={(e) => setQuerentTime(e.target.value)} />
              </label><label style={TEXT.field}>问卜者时区
                <ShadcnInput unstyled aria-label="问卜者时区" value={querentZone} placeholder={zone || "+08:00"} onChange={(e) => setQuerentZone(e.target.value)} />
              </label></>}
              <label style={TEXT.field}>问卜者经度（十进制）
                <ShadcnInput unstyled aria-label="问卜者经度" value={querentLon} placeholder="未取数" onChange={(e) => setQuerentLon(e.target.value)} />
              </label>
              <label style={TEXT.field}>问卜者纬度（十进制）
                <ShadcnInput unstyled aria-label="问卜者纬度" value={querentLat} placeholder="未取数" onChange={(e) => setQuerentLat(e.target.value)} />
              </label>
            </div>
            {referenceLayout && <><ShadcnButton unstyled type="button" onClick={() => setQuerentPickerOpen(true)}>选择问卜者地点</ShadcnButton>{querentPlace && <span>{querentPlace}</span>}
              <ShadcnButton unstyled type="button" onClick={() => setCampError(onApplyCamp?.({ horarySchool: schoolId, questionCategory: category, horaryOverrides: overrides, questionText, castingCamp, sincerityConfirmed, confirmYouthMatch, isEventChart, turnP, turnT, querentLon, querentLat, querentDate, querentTime, querentZone, querentPlace, activeView, ...layers }) || "")}>按阵营写入起盘时地</ShadcnButton>
              {campError && <p role="alert">{campError}</p>}
              <CityPickerModal staged isOpen={querentPickerOpen} resetOnReopen initialCityName={querentPlace || "问卜者地点"} initialLatitude={querentLat.trim() ? Number(querentLat) : undefined}
                initialLongitude={querentLon.trim() ? Number(querentLon) : undefined} initialZone={querentZone || zone}
                onCancel={() => setQuerentPickerOpen(false)} onConfirm={location => { setQuerentLat(String(location.latitude)); setQuerentLon(String(location.longitude)); setQuerentZone(location.zone || querentZone); setQuerentPlace(location.fullName || location.city || ""); setQuerentPickerOpen(false); }} />
            </>}
            <p style={TEXT.line} aria-label="时空中点">
              {midpoint && midpoint.ok
                ? `${midpoint.kind === "midpoint" ? "时空中点（两 GPS 点的大圆中点）" : "问卜者地点"}：${convertLonToStr(midpoint.lng)} · ${convertLatToStr(midpoint.lat)}（经度 ${num(midpoint.lng, 4)}°，纬度 ${num(midpoint.lat, 4)}°）`
                : `未取数：${midpoint && midpoint.kind === "midpoint" ? "算中点需要本盘经纬度" : "问卜者经纬度"}与问卜者经纬度（十进制）——缺则不臆造。`}
            </p>
          </div>
        ) : null}
      </HorarySideSection>

      <HorarySideSection referenceLayout={referenceLayout} title="判读参数（卜卦专属）" label="卜卦判读参数" storageKey="horary.advanced">
        {referenceLayout && <p style={TEXT.line}>当前：<b>{school.cn}</b>{overrideCount(overrides) > 0 ? ` ·（已自定义 ${overrideCount(overrides)} 项）` : ""}</p>}
        {referenceLayout && overrideCount(overrides) > 0 && <ShadcnButton unstyled type="button" onClick={() => {
          setOverrides(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => key === "personScope" || key === "querentGender")));
          writeHoraryPageSettings({ horaryOverrides: {} });
          onSchoolChange?.(schoolId);
        }}>恢复本档默认</ShadcnButton>}
        {referenceLayout ? <>
          <div className="horary-reference-param-selects">{orderedParams.filter((p: any) => p.type !== "switch").map((p: any) => paramControl(p, true))}</div>
          <div className="horary-reference-param-switches">{orderedParams.filter((p: any) => p.type === "switch")
            .sort((a: any, b: any) => Number(b.label.length >= 7) - Number(a.label.length >= 7)).map((p: any) => paramControl(p, true))}</div>
        </> : PANEL_GROUP_ORDER.map((group: string) => {
          const specs = orderedParams.filter((p: any) => (PANEL_GROUP_OF[p.key] || PANEL_GROUP_ORDER[0]) === group && p.key !== "personScope" && p.key !== "querentGender");
          if (!specs.length) return null;
          return <details key={group} open={group === "考量"} style={{ marginBottom: 6 }}>
            <summary style={{ fontSize: 12.5, cursor: "pointer" }}>{group}</summary>
            <div style={TEXT.grid}>{specs.map((p: any) => paramControl(p, false))}</div>
          </details>;
        })}
      </HorarySideSection>

  </>);

  const output = (<>
      {problem ? (
        <section style={TEXT.section} role="status" aria-label="卜卦未取数">
          <h3 style={TEXT.head}>未取数</h3>
          <p style={TEXT.note}>{problem}</p>
        </section>
      ) : null}

      {judgment ? <JudgmentView
        j={judgment} opts={opts} school={school} turnP={turnP} turnT={turnT}
        setTurnP={setTurnP} setTurnT={setTurnT}
        activeView={referenceLayout ? activeView : undefined} category={category} referenceLayout={referenceLayout}
        questionText={questionText} castingCamp={castingCamp}
      /> : null}
  </>);

  if (referenceLayout) {
    const views = [
      ["grounding", "定盘"], ["verdict", "裁决"], ["sig", "征象"], ["perfection", "完成"],
      ["reception", "古典"], ["timing", "时空"], ["describe", "描述"],
    ];
    const settingsContent = <aside data-workbench-settings="" className="horary-reference-settings" aria-label="卜卦设置栏">
        {timeLocationControls}
        {settings}
        {displayControls}
      </aside>;
    const stage = <section className="horary-reference-wheel" aria-label="卜卦盘面">
      <WorkbenchCanvas fit="square">{wheel}</WorkbenchCanvas>{phone && mobileStageControls}
    </section>;
    const details = <section className="horary-reference-output" aria-label="卜卦判读栏">
        <XQTabs className="horary-view-tabs" label="卜卦判读" activeKey={activeView} onChange={setActiveView}
          items={views.map(([key, label]) => ({ key, label, children: output }))} />
      </section>;
    return <TechniqueVisibility.Provider value={parentVisible && active}>
      <ResponsiveWorkbench desktopColumns="standard" desktopFill title="卜卦" className="horary-reference-layout" workspaceLabel="卜卦判定面板"
        overlayClassName="horary-mobile-overlay" preserveStage settings={settingsContent} stage={stage} details={details} />
    </TechniqueVisibility.Provider>;
  }
  return (
    <main className="horosa-kinastro-board" aria-label="卜卦判定面板" style={{ padding: 14, display: "grid", gap: 0, alignContent: "start" }}>
      {settings}
      {output}
    </main>
  );
}

function JudgmentView({ j, opts, school, turnP, turnT, setTurnP, setTurnT, activeView, category, referenceLayout, questionText, castingCamp }: any) {
  const sig = j.significators;
  const rad = j.radicality;
  const perf = j.perfection;
  const v = j.verdict;
  const facts = j.facts;
  const stateOf = HoraryGroundingStateOf.stateOfFactory();
  const cons = (rad.considerations && rad.considerations.items) || [];
  const overall = HoraryGrounding.overall(cons, opts);
  const lean = LEAN[v.leaning] || LEAN.even;
  const cls = classicalReception(j.facts ? j.facts.result : null);
  const guide = getQuestionGuide(category);
  const natural = (NATURAL_SIGNIFICATORS as Record<string, any>)[sig.natural];

  return (
    <>
      <section style={TEXT.section} className={referenceLayout ? "horary-verdict" : undefined} aria-label="卜卦裁决" hidden={!!activeView && activeView !== "verdict"}>
        <h3 style={TEXT.head}>裁决{`（`}{school.cn}{`）`}</h3>
        <p style={{ ...TEXT.line, fontSize: 15, fontWeight: 600 }}>
          {v.profile === "v2" ? `${v.bandCn}（置信度 ${v.confidence}/100）` : lean.word}
        </p>
        <p style={TEXT.note}>{v.profile === "v2" ? `全证词池五档判语（三值投影：${String(lean.word).replace("倾向：", "")}）${(v.guards || []).length ? " · 结构护栏生效" : ""}` : lean.sub}</p>
        <p style={TEXT.line}>证词天平：有利 <b>{v.posScore}</b>（{(v.positive || []).length} 条）／不利 <b>{v.negScore}</b>（{(v.negative || []).length} 条）</p>
        {(v.conditions || []).length ? (v.conditions || []).map((c: any, i: number) => (
          <p key={i} style={TEXT.line}>◈ 条件式结论：{c.text}</p>
        )) : null}
        {referenceLayout && <p style={TEXT.note}>判读流派：<b>{school.cn}</b> · {school.desc}</p>}
        {referenceLayout && guide && <div className="horary-verdict-group">
          <h4 style={TEXT.head}>断法要点 · {guide.title}</h4>
          <p style={TEXT.line}>{guide.focus}</p>
          <p style={{ ...TEXT.line, ...TEXT.pos }}>▲ 偏成之征：{guide.yes}</p>
          <p style={{ ...TEXT.line, ...TEXT.neg }}>▼ 偏阻之征：{guide.no}</p>
        </div>}
        {referenceLayout && j.topic && <div className="horary-verdict-group">
          <h4 style={TEXT.head}>专题深化 · {j.topic.title}</h4>
          {j.topic.lines.map((t: any, i: number) => <p key={i} style={{ ...TEXT.line, ...(t.polarity === "positive" ? TEXT.pos : (t.polarity === "negative" ? TEXT.neg : undefined)) }}>{t.polarity === "positive" ? "▲" : (t.polarity === "negative" ? "▼" : "·")} {t.text}</p>)}
        </div>}
        <div className={referenceLayout ? "horary-verdict-group" : undefined}>
          {referenceLayout && <h4 style={{ ...TEXT.head, ...TEXT.pos }}>有利证词（{(v.positive || []).length}）</h4>}
          {(v.positive || []).length ? v.positive.map((p: any, i: number) => <p key={i} style={{ ...TEXT.line, ...TEXT.pos }}>▲ {p.text}</p>) : referenceLayout && <p style={TEXT.line}>暂无明显有利证词。</p>}
        </div>
        <div className={referenceLayout ? "horary-verdict-group" : undefined}>
          {referenceLayout && <h4 style={{ ...TEXT.head, ...TEXT.neg }}>不利证词（{(v.negative || []).length}）</h4>}
          {(v.negative || []).length ? v.negative.map((n: any, i: number) => <p key={i} style={{ ...TEXT.line, ...TEXT.neg }}>▼ {n.text}</p>) : referenceLayout && <p style={TEXT.line}>暂无明显不利证词。</p>}
        </div>
        <h4 style={TEXT.head}>六类问法（Sibly Query）</h4>
        <p style={TEXT.line}>① 能否成事：{j.queries.canHappen.text}</p>
        <p style={TEXT.line}>② 事情好坏：{j.queries.goodEvil.text}</p>
        <p style={TEXT.line}>③ 消息真假：{j.queries.reportTrue.text}</p>
        <p style={TEXT.line}>④ 何处方位：{j.queries.where ? `${j.queries.where.dir}（${j.queries.where.terrain}），距离${j.queries.where.distance}` : "本问无方位指示。"}</p>
        <p style={TEXT.line}>⑤ 何时应期：{j.queries.when ? j.queries.when.text : "—"}</p>
        <p style={TEXT.line}>⑥ 结局如何：{j.queries.outcome ? j.queries.outcome.text : "—"}</p>
        <p style={TEXT.note}>卜卦只呈现证据与倾向，不替您下命定结论；势均力敌时建议另择时再问。</p>
      </section>

      <section style={TEXT.section} aria-label="卜卦定盘" hidden={!!activeView && activeView !== "grounding"}>
        {referenceLayout && questionText && <div className="horary-verdict-group">
          <h4 style={TEXT.head}>所问之事</h4>
          <p style={{ ...TEXT.line, fontStyle: "italic" }}>“{questionText}”</p>
          <p style={TEXT.note}>起盘阵营：{({ astrologer: "占星师中心（Ⅰ）", querent: "问卜者中心（Ⅱ）", midpoint: "时空中点（关系盘）" } as Record<string, string>)[castingCamp] || "占星师中心（Ⅰ）"}</p>
        </div>}
        <h3 style={TEXT.head}>定盘总判：{overall.word}</h3>
        <p style={TEXT.note}>{overall.sub}</p>
        <p style={TEXT.line}>
          正面确认 · 时主与命主一致：
          {rad.hourAgreement && rad.hourAgreement.available
            ? (rad.hourAgreement.agree ? rad.hourAgreement.hits.map((h: any) => h.text).join("；") : "时主与命主不合（同星/同三分/同性质皆不中）——按传统仅失一佐证，不因此弃盘。")
            : "时主/命主数据不全。"}
        </p>
        <h4 style={TEXT.head}>判前考量 {cons.length} 条（三态：⚠命中 / ◐已救济 / ✓未命中）</h4>
        <p style={TEXT.note}>硬度档：{(rad.considerations && rad.considerations.mode) || "warn"}——考量是「判前停下想想」，除极端情形外不禁判。</p>
        {cons.map((c: any) => {
          const st = stateOf(c);
          return (
            <p key={c.key} style={TEXT.line}>
              {st.icon} {c.idx}. {c.text_zh}{st.note}
              {c.hit && c.mitigable && !c.mitigated && (c.mitigatedBy || []).length ? `（可救济：${c.mitigatedBy.join("；")}）` : ""}
            </p>
          );
        })}
        {(rad.moleHints || []).length ? (
          <>
            <h4 style={TEXT.head}>痣记验证（身体印记比对）</h4>
            {rad.moleHints.map((m: any, i: number) => (
              <p key={i} style={TEXT.line}>
                ◦ {m.source}（{cn(m.sign)}）→ {Array.isArray(m.parts) ? m.parts.join("、") : m.parts}
                {m.side ? ` · ${m.side}` : ""}{m.frontBack ? ` · ${m.frontBack}` : ""}{m.updown ? ` · ${m.updown}` : ""}
              </p>
            ))}
          </>
        ) : null}
      </section>

      <section style={TEXT.section} aria-label="卜卦征象" hidden={!!activeView && activeView !== "sig"}>
        <h3 style={TEXT.head}>谁代表谁（征象星指派）</h3>
        <p style={TEXT.line}>问卜者本人 = 命宫主星 <span className="tag">{cn(sig.querentKey)}</span> ＋ 月亮</p>
        <p style={TEXT.line}>{sig.quesitedLabel || "所问之事"} = {sig.quesitedHouse ? `${sig.quesitedHouse}宫主 ` : ""}【{cn(sig.quesitedKey)}】</p>
        {sig.turned ? (
          <p style={TEXT.line}>⟳ 转宫：第 {sig.turned.personHouse} 宫人的第 {sig.turned.radicalHouse} 宫事 → 本盘第 {sig.turned.turnedHouse} 宫（引擎已自动转宫）</p>
        ) : null}
        {sig.natural ? <p style={TEXT.line}>自然征象星 = 【{cn(sig.natural)}】{sig.naturalPromoted ? "（已升 co-quesited）" : ""}</p> : null}
        {(sig.coSignificators || []).length ? (
          <p style={TEXT.line}>用事宫内驻星：{sig.coSignificators.map((k: string) => `【${cn(k)}】`).join("")}</p>
        ) : null}
        <p style={TEXT.line}>此刻「时主星」= 【{cn(j.hourRuler)}】</p>
        {j.hourAgreement ? <p style={TEXT.line}>{j.hourAgreement.agree ? "✓" : "·"} {j.hourAgreement.text}</p> : null}
        {j.almuten ? (
          <p style={TEXT.line}>
            Almuten（逐度总管）：命度 = {(j.almuten.asc && j.almuten.asc.winners.map(cn).join("/")) || "未取数"}
            {j.almuten.quesitedCusp ? `；事项宫头 = ${j.almuten.quesitedCusp.winners.map(cn).join("/")}` : ""}
          </p>
        ) : null}
        {j.moonPromotion && j.moonPromotion.promote ? (
          <p style={TEXT.line}>☽ 月亮升格条件命中：{j.moonPromotion.reasons.join("、")} → 判读时月亮可升为主象征。</p>
        ) : null}
        {sig.sharedRuler ? (
          <p style={TEXT.line}>同主一星：命主与事项主同为【{cn(sig.sharedRuler.planet)}】{sig.sharedRuler.note ? ` · ${sig.sharedRuler.note}` : ""}</p>
        ) : null}
        {natural && <div className={referenceLayout ? "horary-verdict-group" : undefined}>
          <h4 style={TEXT.head}>自然象征 · {natural.cn} {natural.glyph}</h4>
          <p style={TEXT.line}>人物：{natural.persons.join("、")}</p>
          <p style={TEXT.line}>事物：{natural.things.join("、")}</p>
          {natural.note && <p style={TEXT.note}>{natural.note}</p>}
        </div>}
        <h4 style={TEXT.head}>转宫（衍生宫速查）</h4>
        <p style={TEXT.note}>「P 宫人物的第 T 宫事务」→ 本盘第 ((P+T−2) mod 12)+1 宫。</p>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }} aria-label="转宫速查">
          <XQSelect ariaLabel="转宫人物宫" value={turnP} onChange={setTurnP}
            options={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(h => ({ value: h, label: `${h} 宫人物` }))} />
          <span>的</span>
          <XQSelect ariaLabel="转宫事项宫" value={turnT} onChange={setTurnT}
            options={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(h => ({ value: h, label: `第 ${h} 宫事` }))} />
          <span>= 本盘第 <b>{turnedHouseOf(turnP, turnT)}</b> 宫（宫主【{cn(((facts.houses || {})[turnedHouseOf(turnP, turnT)] || {}).ruler)}】）</span>
        </div>
        {(j.fixedStars || []).length ? (
          <>
            <h4 style={TEXT.head}>恒星会合（≤{opts.fixedStarOrbMode === "byMagnitude" ? "按星等轨·王者≤5°" : `${opts.fixedStarOrb || 2}°`}）</h4>
            {j.fixedStars.map((s: any, i: number) => (
              <p key={i} style={{ ...TEXT.line, ...(s.nature === "boost" ? TEXT.pos : TEXT.neg) }}>{s.nature === "boost" ? "★" : "⚠"} {s.point} 会合 {s.star}（{s.meaning}）</p>
            ))}
            {(() => {
              const rows: string[] = [];
              [[sig.querentKey, "命主"], [sig.quesitedKey, "事项"], ["moon", "月亮"]].forEach(([k, label]: any) => {
                const p = k && (facts.planets || {})[k];
                const hit = p && (j.backendStars || {})[p.chartId];
                if (hit && hit.length) rows.push(`${label}·${cn(k)}：${hit.map((s: any) => `${s.cn || s.star}（差${s.orb.toFixed(1)}°）`).join("、")}`);
              });
              return rows.length ? <p style={TEXT.note}>星历读数：{rows.join("；")}</p> : null;
            })()}
          </>
        ) : null}
        {(j.besiegement || []).length ? (
          <>
            <h4 style={TEXT.head}>围攻详断（十六式）</h4>
            {j.besiegement.map((b: any, i: number) => (
              <p key={i} style={{ ...TEXT.line, ...(b.nature === "凶" ? TEXT.neg : TEXT.pos) }}>
                {b.nature === "凶" ? "⚔" : "☗"} {clsPlanetCnUI(b.target)} {b.kind || "围攻"}（{b.nature || ""}{b.severe ? "·重" : ""}{b.targetRetro ? "·被围者逆行" : ""}）：
                {(b.besiegers || []).map((x: any) => `${clsPlanetCnUI(x.id)}（${ASPECT_CN[Math.abs(x.aspect)] || `${Math.abs(x.aspect)}°`} 差${typeof x.delta === "number" ? x.delta.toFixed(1) : "—"}°${x.retro ? "·逆" : ""}）`).join("＋")}
                {(b.defense || []).length ? `；协防：${b.defense.map((d: any) => `${clsPlanetCnUI(d.id)}（${ASPECT_CN[Math.abs(d.aspect)] || `${Math.abs(d.aspect)}°`}解${clsPlanetCnUI(d.against)}侧${d.strong ? "·有力" : ""}）`).join("、")}` : ""}
              </p>
            ))}
          </>
        ) : null}
        <h4 style={TEXT.head}>各征象星力量</h4>
        <p style={TEXT.note}>入庙旺=有力；落陷/游走/燃烧/逆行=无力或受损；角宫快而有力，果宫弱而拖延。</p>
        {Object.keys(j.conditions).map((k) => {
          const c = j.conditions[k];
          const role = k === sig.querentKey ? "（问卜者）" : (k === sig.quesitedKey ? `（${sig.quesitedLabel || "事项"}）` : (k === "moon" ? "（共同征象）" : ""));
          return (
            <div key={k} style={{ marginBottom: 6 }}>
              <p style={TEXT.line}>{cn(k)}<span style={{ opacity: 0.7 }}>{role}</span> 力量 {c.score > 0 ? "+" : ""}{c.score}</p>
              <p style={{ ...TEXT.note, opacity: 0.85 }}>{plainState(facts, k)}</p>
              {(c.findings || []).map((f: any, i: number) => (
                <p key={i} style={{ ...TEXT.line, ...(f.polarity === "positive" ? TEXT.pos : (f.polarity === "negative" ? TEXT.neg : undefined)) }}>
                  {f.polarity === "positive" ? "▲" : (f.polarity === "negative" ? "▼" : "·")} {f.text_zh}
                </p>
              ))}
            </div>
          );
        })}
      </section>

      <section style={TEXT.section} aria-label="卜卦完成" hidden={!!activeView && activeView !== "perfection"}>
        <h3 style={TEXT.head}>完成法（命中的完成 / 破坏）</h3>
        {perf ? perf.detail.map((d: string, i: number) => <p key={i} style={TEXT.line}>· {d}</p>)
          : <p style={TEXT.line}>征象星不全，无法判断完成法。</p>}
        <h4 style={TEXT.head}>月亮的故事（过去 → 未来）</h4>
        {(j.moonStory.separating || []).slice(0, 2).map((a: any, i: number) => (
          <p key={`s${i}`} style={TEXT.line}>↤ 月 刚离开 {cn(a.other)}（{ASPECT_CN[a.angle]}，已过 {a.orb.toFixed(1)}°）</p>
        ))}
        {(j.moonStory.applying || []).length
          ? j.moonStory.applying.slice(0, 3).map((a: any, i: number) => (
            <p key={`a${i}`} style={{ ...TEXT.line, ...(a.nature === "positive" ? TEXT.pos : (a.nature === "negative" ? TEXT.neg : undefined)) }}>↦ 月 接下来会 {cn(a.other)}（{ASPECT_CN[a.angle]}，还差 {a.orb.toFixed(1)}°）</p>
          ))
          : <p style={TEXT.line}>月亮接下来无主相位（空亡）。</p>}
        {(j.moonStory.immediate || []).length ? (
          <p style={TEXT.note}>最近的入相位：{j.moonStory.immediate.slice(0, 4).map((a: any) => `${cn(a.other)} ${ASPECT_CN[a.angle]} 差${a.orb.toFixed(1)}°`).join("；")}</p>
        ) : null}
        {j.moonFinal ? (
          <p style={TEXT.line}>◑ 本座终局相位：与 {cn(j.moonFinal.other)} 成{ASPECT_CN[j.moonFinal.angle]}（约 {j.moonFinal.tDays} 天后精确）→ 事之收尾{j.moonFinal.angle === 90 || j.moonFinal.angle === 180 ? "偏凶" : "偏吉"}。</p>
        ) : null}
        <h4 style={TEXT.head}>相位全览（七政之间）</h4>
        {(j.allAspects || []).length
          ? j.allAspects.map((a: any, i: number) => (
            <p key={i} style={{ ...TEXT.line, ...(a.nature === "positive" ? TEXT.pos : (a.nature === "negative" ? TEXT.neg : undefined)) }}>
              {a.applying ? "↦" : "↤"} {cn(a.a)} {ASPECT_CN[a.angle]} {cn(a.b)} · {a.applying ? "入相" : "出相"} · 差 {a.orb.toFixed(1)}°{a.exact ? " · 正相位！" : ""}
            </p>
          ))
          : <p style={TEXT.line}>七政之间暂无成相。</p>}
        <h4 style={TEXT.head}>完成度（三分法则）</h4>
        <p style={TEXT.line}>安全 {j.thirds.count}/{j.thirds.total} → {({ all: "三颗全安全 → 大致可圆满达成", "2/3": "两颗安全 → 约完成三分之二", "1/3": "一颗安全 → 约完成三分之一", none: "皆不安全 → 难成 / 易败坏" } as any)[j.thirds.fraction] || j.thirds.fraction}</p>
        {opts.antiscia !== false && <div className={referenceLayout ? "horary-verdict-group" : undefined}>
          <h4 style={TEXT.head}>映点 / 对映点全表</h4>
          <p style={TEXT.note}>映点代表隐藏联结，对映点代表对立；命中按当前容许度计算。</p>
          
            <SharedTable density="compact" containerProps={{"style":{ overflowX: "auto" }}} aria-label="映点与对映点" style={{width: "100%"}}>
              <thead><tr><th scope="col">星</th><th scope="col">映点</th><th scope="col">命中</th><th scope="col">对映点</th><th scope="col">命中</th></tr></thead>
              <tbody>{buildAntisciaTable(facts, opts.antisciaOrb).map((row: any) => <tr key={row.key}>
                <th scope="row">{row.cn}</th><td>{row.antiText}</td><td>{row.antiHits.join("、") || "—"}</td>
                <td>{row.contraText}</td><td>{row.contraHits.join("、") || "—"}</td>
              </tr>)}</tbody>
            </SharedTable>
          
        </div>}
      </section>

      <section style={TEXT.section} aria-label="卜卦古典" hidden={!!activeView && activeView !== "reception"}>
        <h3 style={TEXT.head}>古典 · 接纳与逐星尊贵</h3>
        <h4 style={TEXT.head}>接纳关系</h4>
        {cls.recNormal.length || cls.recAbnormal.length ? (
          <>
            {cls.recNormal.map((it: any, i: number) => (
              <p key={`rn${i}`} style={{ ...TEXT.line, ...TEXT.pos }}>✦ {pGlyph(it.beneficiary)} 被 {pGlyph(it.supplier)} 接纳（{dignCn(it.supplierRulerShip)}）{hasRefuse(it.supplierRulerShip) ? <span style={TEXT.neg}> · 拒绝</span> : null}</p>
            ))}
            {cls.recAbnormal.map((it: any, i: number) => (
              <p key={`ra${i}`} style={TEXT.line}>◦ {pGlyph(it.beneficiary)} 被 {pGlyph(it.supplier)} 接纳（{dignCn(it.supplierRulerShip)}）{hasRefuse(it.supplierRulerShip) ? <span style={TEXT.neg}> · 拒绝</span> : null}</p>
            ))}
          </>
        ) : <p style={TEXT.line}>七政之间暂无接纳关系。</p>}
        <h4 style={TEXT.head}>互容（Mutual Reception）</h4>
        {cls.mutNormal.length || cls.mutAbnormal.length ? (
          <>
            {cls.mutNormal.map((m: any, i: number) => (
              <p key={`mn${i}`} style={{ ...TEXT.line, ...TEXT.pos }}>⇄ {pGlyph((m.planetA || {}).id)}（{dignCn((m.planetA || {}).rulerShip)}） 与 {pGlyph((m.planetB || {}).id)}（{dignCn((m.planetB || {}).rulerShip)}） 互容</p>
            ))}
            {cls.mutAbnormal.map((m: any, i: number) => (
              <p key={`ma${i}`} style={TEXT.line}>⇄ {pGlyph((m.planetA || {}).id)}（{dignCn((m.planetA || {}).rulerShip)}） 与 {pGlyph((m.planetB || {}).id)}（{dignCn((m.planetB || {}).rulerShip)}） 互容</p>
            ))}
          </>
        ) : <p style={TEXT.line}>无互容。</p>}
        <h4 style={TEXT.head}>逐星必然尊贵明细</h4>
        <SharedTable density="compact" aria-label="逐星必然尊贵明细" style={{width: "100%"}}>
          <thead><tr style={{ opacity: 0.7, textAlign: "left" }}><th>星</th><th>落座</th><th>尊贵 token</th><th>计分</th></tr></thead>
          <tbody>
            {SEVEN.filter((k) => facts.planets[k]).map((k) => {
              const p = facts.planets[k];
              return (
                <tr key={k} >
                  <td>{cn(k)}</td>
                  <td>{cn(p.sign)} {p.signlon !== undefined ? `${p.signlon.toFixed(1)}°` : ""}</td>
                  <td>{(p.selfDignity || []).length ? dignCn(p.selfDignity) : (p.peregrine ? "游走（无尊贵）" : "—")}</td>
                  <td>{p.dignityScore > 0 ? "+" : ""}{p.dignityScore}</td>
                </tr>
              );
            })}
          </tbody>
        </SharedTable>
        <p style={TEXT.note}>本档三分制口径：{j.tripSystem === "dorothean" ? "三主制（含参与主，水象日主取金星）" : "简约制（水象三分主取火星）"}。</p>
        {opts.accidentalMode === "lilly" ? (
          <>
            <h4 style={TEXT.head}>偶然尊贵满分表（±38）</h4>
            {Object.keys(j.conditions).filter((k) => j.conditions[k].accidental).map((k) => {
              const a = j.conditions[k].accidental;
              return (
                <p key={k} style={TEXT.line}>
                  <b>{cn(k)}</b> 合计 {a.total > 0 ? "+" : ""}{a.total}：{a.items.map((it: any) => it.text_zh).join("；")}
                </p>
              );
            })}
          </>
        ) : null}
      </section>

      <section style={TEXT.section} aria-label="卜卦时空" hidden={!!activeView && activeView !== "timing"}>
        <h3 style={TEXT.head}>何时（应期）</h3>
        <p style={TEXT.line}>{j.timing ? j.timing.text : "无准确相位，应期不定（多半不成或需另择时）。"}</p>
        {j.timing && j.timing.variant ? (
          <p style={TEXT.note}>变体：{({ applied: "看被入相星", byHouse: "按宫（皆果→天/皆续→周/皆角→月）" } as any)[j.timing.variant] || j.timing.variant}（基准星 {cn(j.timing.baseKey)}）</p>
        ) : null}
        {(j.timing && j.timing.modifiers || []).length ? (j.timing.modifiers || []).map((m: string, i: number) => <p key={i} style={TEXT.line}>↺ {m}</p>) : null}
        {j.timing && j.timing.adjustedQuantity !== undefined ? <p style={TEXT.line}>修正后数目：约 <b>{j.timing.adjustedQuantity}</b> {j.timing.unit}（单位种类不变）</p> : null}
        {j.timing && j.timing.secondLaw ? <p style={TEXT.note}>{j.timing.secondLaw.text}</p> : null}
        <h4 style={TEXT.head}>何处（方位）</h4>
        <p style={TEXT.line}>{j.queries.where ? `${j.queries.where.dir}（${j.queries.where.terrain}），距离${j.queries.where.distance}` : "本问题无方位指示。"}</p>
        <h4 style={TEXT.head}>行星时（不等长时全表）</h4>
        <p style={TEXT.line}>日主星 = 【{cn(facts.meta.dayRuler)}】；当前时主星 = 【{cn(j.hourRuler)}】</p>
        {facts.meta.dayRuler ? (
          <SharedTable density="compact" aria-label="行星时序次表" style={{width: "100%"}}>
            <thead><tr style={{ opacity: 0.7, textAlign: "left" }}><th>时序</th>{Array.from({ length: 12 }, (_, i) => <th key={i}>{i + 1}</th>)}</tr></thead>
            <tbody>
              {[0, 12].map((base) => {
                const d0 = CHALDEAN_SEQ.indexOf(facts.meta.dayRuler);
                return (
                  <tr key={base} >
                    <td style={{ opacity: 0.7 }}>{base === 0 ? "昼(日出起)" : "夜(日落起)"}</td>
                    {Array.from({ length: 12 }, (_, i) => {
                      const ruler = CHALDEAN_SEQ[(d0 + base + i) % 7];
                      return <td key={i} style={{ fontWeight: ruler === j.hourRuler ? 700 : 400 }}>{String(cn(ruler)).replace("星", "")}</td>;
                    })}
                  </tr>
                );
              })}
            </tbody>
          </SharedTable>
        ) : null}
        {j.lots ? (
          <>
            <h4 style={TEXT.head}>阿拉伯点（{j.lots.extended ? "核心可靠集" : "福点 / 精神点"}）</h4>
            <p style={TEXT.note}>福点昼夜公式按流派取（{j.lots.convention}）。</p>
            <p style={TEXT.line}>福点：{j.lots.fortune.signCn}座 {j.lots.fortune.signlon.toFixed(1)}°{j.lots.fortune.dispCn ? `，定位星【${j.lots.fortune.dispCn}】` : ""}</p>
            <p style={TEXT.line}>精神点：{j.lots.spirit.signCn}座 {j.lots.spirit.signlon.toFixed(1)}°{j.lots.spirit.dispCn ? `，定位星【${j.lots.spirit.dispCn}】` : ""}</p>
            {(j.lots.extended || []).filter((l: any) => l.id !== "fortune" && l.id !== "spirit").length ? (
              <SharedTable density="compact" aria-label="阿拉伯点全集" style={{width: "100%"}}>
                <thead><tr style={{ opacity: 0.7, textAlign: "left" }}><th>点</th><th>位置</th><th>定位星</th><th>用途</th></tr></thead>
                <tbody>
                  {(j.lots.extended || []).filter((l: any) => l.id !== "fortune" && l.id !== "spirit").map((l: any) => (
                    <tr key={l.id} >
                      <td>{l.cn}</td>
                      <td>{l.signCn}座 {l.signlon.toFixed(1)}°</td>
                      <td>{l.dispCn || "—"}</td>
                      <td style={{ opacity: 0.75 }}>{l.use}</td>
                    </tr>
                  ))}
                </tbody>
              </SharedTable>
            ) : null}
          </>
        ) : null}
        <h4 style={TEXT.head}>各征象星角续果</h4>
        {SEVEN.filter((k) => facts.planets[k]).map((k) => (
          <p key={k} style={TEXT.line}>{cn(k)}：{ANG_CN[facts.planets[k].angularity] || "未取数"}（第 {facts.planets[k].house || "?"} 宫）</p>
        ))}
      </section>

      <section style={TEXT.section} aria-label="卜卦描述" hidden={!!activeView && activeView !== "describe"}>
        <h3 style={TEXT.head}>描述（征象星落座 · Sibly 84 条）</h3>
        {(j.describe || []).length
          ? j.describe.map((d: any, i: number) => (
            <p key={i} style={TEXT.line}><b>{d.role}：{d.title}</b>{d.temper ? `（性情${d.temper}）` : ""} — {d.body}</p>
          ))
          : <p style={TEXT.line}>本问题类别暂无人物/事物描述。</p>}
        {j.topic ? (
          <>
            <h4 style={TEXT.head}>专题深化 · {j.topic.title}</h4>
            {j.topic.lines.map((t: any, i: number) => (
              <p key={i} style={{ ...TEXT.line, ...(t.polarity === "positive" ? TEXT.pos : (t.polarity === "negative" ? TEXT.neg : undefined)) }}>
                {t.polarity === "positive" ? "▲" : (t.polarity === "negative" ? "▼" : "·")} {t.text}
              </p>
            ))}
          </>
        ) : null}
        {j.theft ? (
          <>
            <h4 style={TEXT.head}>盗窃 / 失物（11 步）</h4>
            <p style={TEXT.note}>失主＝命主＋月亮；盗贼＝7宫主【{cn(j.theft.thief)}】；赃物＝2宫主【{cn(j.theft.obj)}】；藏匿地＝4宫。</p>
            {j.theft.steps.map((s: any, i: number) => (
              <p key={i} style={{ ...TEXT.line, ...(s.polarity === "positive" ? TEXT.pos : (s.polarity === "negative" ? TEXT.neg : undefined)) }}>
                <b>{s.label}</b> {s.text}
              </p>
            ))}
          </>
        ) : null}
      </section>
    </>
  );
}

export default HoraryPanel;
