import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Table } from "@/components/ui/table";
import { CivilPlaceField, CivilTimeGroup, CivilTimeStepper } from "@/components/time/CivilTimeControls";
import { Button } from "@/components/ui/button";
import { useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import { useCompactViewport } from "../../pages/home/useCompactViewport";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import { CityPickerModal } from "../../components/CityPickerModal";
import { XQCheckbox, XQInput, XQModal, XQSelect, XQSideSection, XQTextArea, XQToastNotice } from "../../components/xq-ui";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { Input } from "../../components/ui/input";
import { archiveRepository } from "../../archive/repository";
import { isElectionCase } from "../../platform/election/electionCase";
import { pairSourceChart } from "../../ai/pairContext";
import { AstroWheel } from "../AstroWheel";
import { DivinationGlossary } from "../horary/DivinationGlossary";
import { DivinationTimeField } from "../horary/DivinationTimeField";
import { CustomAyanamsaFields, initialCustomAyanamsa } from "../horary/CustomAyanamsaFields";
import { isSiderealZodiacal, validateSiderealAyanamsa } from "../astroSettings/astroCustomAyanamsa";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { shiftAstroCivilTime, type AstroCivilStep } from "../astroSettings/astroCivilStep";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS } from "../astroSettings/astroOriginalSettingsOptions";
import { useRelativeWheelSettings, toggleRelativeAspectLines } from "../relative/useRelativeWheelSettings";
import { useWheelArt, writeWheelArt, writeRingStyle, WHEEL_ART_OPTIONS } from "../astroSettings/wheelArtStore";
import { CLASSICAL_GLOBALS_EVENT } from "../astroClassical/classicalChartGlobals.js";
import { stripDivinationClassical, useDivinationClassical } from "../horary/useDivinationClassical";
import { DIVINATION_JUDGE_EVENT } from "../../platform/horary/divinationJudgeGlobals.js";
import { judgeLayerOverrides } from "../../platform/horary/judgeLayerOverrides.js";
import { saveMiscSnapshot } from "../../ai/original/misc/save";
import {
  FACES, FIXED_STARS, LUNAR_MANSIONS, SIGN_EN, SIGN_ORDER, SIGNS, TOPIC_MASTER,
  CHALDEAN_TERMS_DAY, CHALDEAN_TERMS_NIGHT, DAY_RULERS, EGYPTIAN_DAYS, EGYPTIAN_TERMS,
  PTOLEMAIC_TERMS, TETRABIBLOS_TERMS, THEMA_MUNDI, THEMA_MUNDI_ASPECT_LESSONS, THEMA_MUNDI_NOTES,
  WEST_SCHOOLS, WEST_SCHOOL_ORDER, ELECTION_PARAM_SPEC, PLANETS,
  buildElectionSnapshot, runElection, essentialMatrix, accidentalTable,
  resolveElectionParams, judgeReturnFacts, buildScanRecommendation,
  normalizeDateText, normalizeTimeText, momentOfResult, momentKey, natalParamsOf,
  calculateElectionChartForMoment, fetchElectionReturnSet, fetchElectionPdHits,
  fetchElectionMundaneSet, runElectionScan,
} from "../../platform/election";
import type {
  ElectionGeo, MundaneSetResult, PdHit, ReturnSetResult, ScanResult,
} from "../../platform/election/electionNative";
import { buildFacts } from "../../renderers/astroClassical/chartFacts.js";
import { ELECTION_TOPIC_GROUPS, ELECTION_TOPICS, GRADE_DOT } from "../../platform/election/electionTopics.js";
import "./ElectionMobile.css";

/**
 * 择日盘（移动端面板）—— 原版 components/election/ElectionMain.js + ElectionJudgment.js 的移动端承接。
 *
 * 输入 → 真实结果：宿主 chart prop 作为本命盘；择日时刻/地点经 calculateChartNative（Tauri=Rust 原生，
 * 网页=同源本地 Rust 服务）真算，**绝不本地近似冒充**。
 * 判定全部来自逐字随包的原版引擎（runElection / essentialMatrix / accidentalTable / lotsEngine /
 * considerations / hardFlags / rulePacks / scoring / aspectsEngine …），金标见
 * tests/election-original-source-parity.test.ts。
 *
 * 可选字段缺失时按判据缺省处理。字段诊断随 AI 快照提供。
 *
 * 合参四段（本命过运/时主吉运期/回归盘与主限/时势合参）与逐时/14 日择优扫描：
 * - 本命盘 = 宿主 chart prop；择日盘 = 上方「择日日期/时刻/时区/经纬度」经 calculateChartNative 真算
 *   （未设独立择日时刻时沿用宿主盘，面板显式标注「同刻，不做自相对过运」）。
 * - 回归盘/主限/时势盘/扫描均为按需按钮触发的真实端点调用；失败显式「未取数」，绝不返回估算值。
 * - 详见 platform/election/electionNative.ts 与 adapters/*。
 */

export interface ElectionPanelProps {
  chart?: any;
  dateStr?: string;
  timeStr?: string;
  zone?: string;
  lon?: number;
  lat?: number;
  referenceLayout?: boolean;
  active?: boolean;
}

const SEV_CN: Record<string, string> = {
  critical: "严重·红线", high: "较重", medium: "中等", low: "轻微", info: "注记",
};
const VERD_CN: Record<string, string> = { good: "吉", neutral: "平", caution: "留意", bad: "凶" };
const VERD_COLOR: Record<string, string> = { good: "#2f9e6f", neutral: "#3b82f6", caution: "#d2a01f", bad: "#cf5b45" };
const GRADE_DESC: Record<string, string> = {
  excellent: "窗口内难得的好时刻。", good: "吉多于凶，可用。", fair: "吉凶参半，可再优化。",
  poor: "凶多于吉，建议换时刻。", disqualified: "命中硬伤，强烈建议另择时刻。",
};
const PTOLEMAIC = [0, 60, 90, 120, 180];
const STAR_CN: Record<string, string> = {
  sun: "太阳", moon: "月亮", mercury: "水星", venus: "金星", mars: "火星", jupiter: "木星", saturn: "土星",
};

const paneStyle = {
  padding: 14, borderRadius: 14, display: "grid", gap: 10,
  border: "1px solid var(--xq-separator,rgba(128,128,128,.22))",
  background: "var(--xq-secondary-system-background,rgba(80,80,110,.08))",
} as const;
const noteStyle = { fontSize: 12.5, lineHeight: 1.7, color: "var(--xq-secondary-label,rgba(100,100,110,.95))" } as const;
const cellStyle = { padding: "4px 6px", borderTop: "1px dashed rgba(148,163,184,.25)" } as const;
const labelStyle = { fontSize: 12, display: "grid", gap: 4 } as const;
const CONTROL_STYLE = { padding: "6px 8px", borderRadius: 8, border: "1px solid var(--xy-border-strong)", background: "transparent", color: "inherit" } as const;

/** Keep the reference layout while providing one keyboard stop and arrow navigation. */
function ElectionTabs({ value, onChange, items, label, noWrap = false, children }: {
  value: string;
  onChange: (next: string) => void;
  items: readonly (readonly [string, string])[];
  label: string;
  noWrap?: boolean;
  children: ReactNode;
}) {
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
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
    event.preventDefault();
    event.stopPropagation();
    onChange(items[next][0]);
    buttons[next].focus();
  };
  return <Tabs unstyled style={{ minWidth: 0, display: "grid", gap: 10 }} value={value} onValueChange={next => { if (typeof next === "string") onChange(next); }}>
    <TabsList unstyled aria-label={label} onKeyDownCapture={handleKeyDown}
      style={{ display: "flex", gap: 6, flexWrap: noWrap ? "nowrap" : "wrap", ...(noWrap ? { overflowX: "auto", minWidth: 0 } : {}) }}>
      {items.map(([key, title]) => <TabsTrigger unstyled key={key} value={key}
        style={noWrap ? { padding: "7px 8px", border: 0, borderBottom: value === key ? "2px solid var(--xy-accent)" : "2px solid transparent", borderRadius: 0, background: "transparent", color: value === key ? "var(--xy-accent)" : "inherit", boxShadow: "none", fontWeight: value === key ? 600 : 400 }
          : { ...CONTROL_STYLE, background: value === key ? "var(--xy-accent-soft)" : "transparent", fontWeight: value === key ? 600 : 400 }}>
        {title}
      </TabsTrigger>)}
    </TabsList>
    <TabsContent unstyled value={value} style={{ display: "grid", gap: 10, minWidth: 0 }}>{children}</TabsContent>
  </Tabs>;
}

/** 原版 ElectionReference.js 的行星时环（逐字：CHALDEAN_HOUR_RING + hourRuler；sha256 见 fixture meta.extracted）。 */
const CHALDEAN_HOUR_RING = ["saturn", "jupiter", "mars", "sun", "venus", "mercury", "moon"];
function hourRuler(weekday: number, hour1to24: number): string {
  const start = CHALDEAN_HOUR_RING.indexOf(DAY_RULERS[weekday] as string);
  return CHALDEAN_HOUR_RING[(start + hour1to24 - 1) % 7];
}

/** 从 props.chart 取 /chart Result 形对象：接受 {result:{chart}} 信封或裸 Result。 */
export function electionResultOf(chart: unknown): any | null {
  const c: any = chart;
  if (!c || typeof c !== "object") return null;
  const r = (c as any).result && typeof (c as any).result === "object" ? (c as any).result : c;
  const objects = r && r.chart && Array.isArray(r.chart.objects) ? r.chart.objects : null;
  return objects ? r : null;
}

/** 供解读提示哪些资料没有随盘提供。 */
export function missingElectionReadings(result: any | null): string[] {
  if (!result) return [];
  const chart = result.chart;
  const objects: any[] = Array.isArray(chart?.objects) ? chart.objects : [];
  const has = (key: string) => objects.some((object) => object?.[key] != null);
  const readings: Array<[label: string, present: boolean]> = [
    ["本质尊贵", has("selfDignity") || has("dignities")],
    ["游走", has("isPeregrining")],
    ["盘内空亡标记", has("isVOC")],
    ["星体地平位置", has("aboveHorizon")],
    ["时主与日主", Boolean(chart?.timerStar || chart?.dayerStar)],
    ["农历", Boolean(chart?.nongli)],
    ["映点、互容与围攻", Boolean(chart?.antiscias || result.mutuals || result.surround)],
  ];
  return readings.filter(([, present]) => !present).map(([label]) => label);
}

const textOf = (value: unknown): string => (value === undefined || value === null ? "" : String(value));

function noteColor(pol: string): string {
  return pol === "positive" ? "#2f9e6f" : pol === "negative" ? "#cf5b45" : "inherit";
}

function noteMark(pol: string): string {
  return pol === "positive" ? "▲" : pol === "negative" ? "▼" : "·";
}

function fmtLon(lon: number | null | undefined): string {
  if (lon === null || lon === undefined || !Number.isFinite(Number(lon))) return "未取数";
  const L = ((Number(lon) % 360) + 360) % 360;
  const idx = Math.floor(L / 30);
  const sg = SIGN_ORDER[idx];
  return `${SIGNS[sg] ? SIGNS[sg].cn : sg} ${(L % 30).toFixed(2)}°`;
}

const ELECTION_SETTINGS_KEY = "horosa.election.settings.v1";
function readElectionSettings() {
  try {
    const value = JSON.parse(localStorage.getItem(ELECTION_SETTINGS_KEY) || "{}");
    const school = WEST_SCHOOL_ORDER.includes(value.westSchool) ? value.westSchool : "modern_main";
    const house = ASTRO_FULL_HOUSE_SYSTEMS.some(item => item.value === value.hsys) ? value.hsys : 0;
    const zodiac = Number(value.zodiacal) === 1 ? 1 : 0;
    const ayanamsa = ASTRO_SIDEREAL_AYANAMSA_OPTIONS.some(item => item.value === value.siderealAyanamsa) ? value.siderealAyanamsa : "lahiri";
    const calibre: Record<string, unknown> = {};
    for (const spec of ELECTION_PARAM_SPEC) {
      if (spec.key === "querentGender") continue;
      const saved = value.electionParams?.[spec.key];
      const match = spec.options.find((item: any) => item.value === saved);
      if (match) calibre[spec.key] = match.value;
    }
    return { school, house, zodiac, ayanamsa, calibre };
  } catch { return { school: "modern_main", house: 0, zodiac: 0, ayanamsa: "lahiri", calibre: {} }; }
}
function saveElectionSettings(patch: Record<string, unknown>) {
  try { localStorage.setItem(ELECTION_SETTINGS_KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(ELECTION_SETTINGS_KEY) || "{}"), ...patch })); } catch { /* in-memory controls still work */ }
}

/** Parse coordinates accepted by the native chart service without turning invalid input into zero. */
function coordinateValue(raw: unknown, axis: "lat" | "lon"): number | null {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const match = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(text);
  let value: number;
  if (match) {
    if (!(axis === "lat" ? /[ns]/i : /[ew]/i).test(match[2]) || Number(match[3]) >= 60 || Number(match[4] || 0) >= 60) return null;
    value = (Number(match[1]) + Number(match[3]) / 60 + Number(match[4] || 0) / 3600) * (/[sw]/i.test(match[2]) ? -1 : 1);
  } else {
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
    value = Number(text);
  }
  return Number.isFinite(value) && Math.abs(value) <= (axis === "lat" ? 90 : 180) ? value : null;
}

function readCaseSeed(chart: any) {
  if (!isElectionCase(chart) || !electionResultOf(chart)) return null;
  const params = chart.params || {};
  const date = normalizeDateText(textOf(params.date));
  const time = normalizeTimeText(textOf(params.time));
  if (!momentKey(date, time)) return null;
  const extra = chart.settings?.extra && typeof chart.settings.extra === "object" ? chart.settings.extra : {};
  const calibre: Record<string, unknown> = {};
  for (const spec of ELECTION_PARAM_SPEC) {
    const match = spec.options.find((item: any) => item.value === extra.electionParams?.[spec.key]);
    if (match) calibre[spec.key] = match.value;
  }
  const result = electionResultOf(chart);
  return { date, time, extra, calibre, result: { ...result, params: { ...stripDivinationClassical(result.params), ...params } }, params };
}

export function ElectionPanel({ chart, dateStr, timeStr, zone, lon, lat, referenceLayout = false, active = true }: ElectionPanelProps) {
  const controlsId = useId();
  const phone = useCompactViewport("(max-width: 767px)");
  const parentVisible = useContext(TechniqueVisibility);
  const [mobilePanel, setMobilePanel] = useState<"settings" | "details" | null>(null);
  const [caseSeed] = useState(() => referenceLayout ? readCaseSeed(chart) : null);
  const classical = useDivinationClassical(caseSeed?.params ?? chart?.params);
  const [savedSettings] = useState(readElectionSettings);
  const [initialNow] = useState(() => {
    if (!referenceLayout) return { date: "", time: "" };
    if (caseSeed) return { date: caseSeed.date, time: caseSeed.time };
    try { return chartZoneCurrentCivil(new Date(), String(zone || chart?.params?.zone || "")); }
    catch { return { date: "", time: "" }; }
  });
  const wheelSettings = useRelativeWheelSettings();
  const wheelArt = useWheelArt();
  const [houseSystem, setHouseSystem] = useState(referenceLayout ? (caseSeed && ASTRO_FULL_HOUSE_SYSTEMS.some(item => item.value === caseSeed.params.hsys) ? caseSeed.params.hsys : savedSettings.house) : 0);
  const [zodiacal, setZodiacal] = useState(referenceLayout ? (caseSeed ? isSiderealZodiacal(caseSeed.params.zodiacal) ? 1 : 0 : savedSettings.zodiac) : 0);
  const [ayanamsa, setAyanamsa] = useState(referenceLayout ? (caseSeed && ASTRO_SIDEREAL_AYANAMSA_OPTIONS.some(item => item.value === caseSeed.params.siderealAyanamsa) ? caseSeed.params.siderealAyanamsa : savedSettings.ayanamsa) : "lahiri");
  const [customAyanamsa, setCustomAyanamsa] = useState(() => initialCustomAyanamsa(caseSeed?.params ?? chart?.params, Boolean(caseSeed)));
  const [step, setStep] = useState<AstroCivilStep>("4m");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [caseOpen, setCaseOpen] = useState(false);
  const [caseName, setCaseName] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);
  const [caseMessage, setCaseMessage] = useState("");
  const [caseError, setCaseError] = useState("");
  const [cityName, setCityName] = useState(() => textOf(chart?.params?.cityName || chart?.params?.place));
  const [natalPickerOpen, setNatalPickerOpen] = useState(false);
  const [natalOptions, setNatalOptions] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedNatal, setSelectedNatal] = useState<{ name: string; result: any; params: Record<string, any> } | null>(null);
  const [natalLoading, setNatalLoading] = useState(false);
  const [natalError, setNatalError] = useState("");
  const natalSequence = useRef(0);
  const chartSequence = useRef(0);
  const [globalRevision, setGlobalRevision] = useState(0);
  useEffect(() => {
    let mounted = true;
    const changed = (event: Event) => {
      const update = () => { if (mounted) setGlobalRevision(value => value + 1); };
      if ((event as CustomEvent).detail?.key === "*") queueMicrotask(update); else update();
    };
    window.addEventListener(CLASSICAL_GLOBALS_EVENT, changed);
    window.addEventListener(DIVINATION_JUDGE_EVENT, changed);
    return () => { mounted = false; window.removeEventListener(CLASSICAL_GLOBALS_EVENT, changed); window.removeEventListener(DIVINATION_JUDGE_EVENT, changed); };
  }, []);
  const [topicId, setTopicId] = useState<string>(() => ELECTION_TOPICS.some((item: any) => item.value === caseSeed?.extra.topicId) ? caseSeed!.extra.topicId : "marriage");
  const [westSchool, setWestSchool] = useState<string>(referenceLayout ? (caseSeed && WEST_SCHOOL_ORDER.includes(caseSeed.extra.westSchool) ? caseSeed.extra.westSchool : savedSettings.school) : "modern_main");
  const [calibre, setCalibre] = useState<Record<string, unknown>>(referenceLayout ? (caseSeed ? caseSeed.calibre : savedSettings.calibre) : {});
  const [tradeSide, setTradeSide] = useState<string>(() => ["buy", "sell"].includes(caseSeed?.extra.tradeSide) ? caseSeed!.extra.tradeSide : "");
  const [talismanStar, setTalismanStar] = useState<string>(() => STAR_CN[caseSeed?.extra.talismanStar] ? caseSeed!.extra.talismanStar : "");
  const [surgeryPart, setSurgeryPart] = useState<string>(() => SIGN_ORDER.includes(caseSeed?.extra.surgeryPart) ? caseSeed!.extra.surgeryPart : "");
  const [surgeryPartOpposite, setSurgeryPartOpposite] = useState<boolean>(() => caseSeed?.extra.surgeryPartOpposite === true);
  const [crisisDate, setCrisisDate] = useState<string>(() => /^\d{4}-\d{2}-\d{2}$/.test(caseSeed?.extra.crisisDate || "") ? caseSeed!.extra.crisisDate : "");
  const [crisisMoonLon, setCrisisMoonLon] = useState<number | null>(null);
  const [crisisLoading, setCrisisLoading] = useState<boolean>(false);
  const [tab, setTab] = useState<string>("overall");
  const [refTab, setRefTab] = useState<string>("thema");
  const [refOpen, setRefOpen] = useState<boolean>(false);
  const [fetched, setFetched] = useState<any | null>(() => caseSeed?.result || null);
  const [fetchedMoment, setFetchedMoment] = useState<string>(() => caseSeed ? momentKey(caseSeed.date, caseSeed.time) || "" : "");
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  // 择日时刻/地点（默认可来自宿主 props；用户可改后重排，宿主 chart 仍作本命盘）。
  const [elecDate, setElecDate] = useState<string>(initialNow.date);
  const [elecTime, setElecTime] = useState<string>(initialNow.time);
  const [elecZone, setElecZone] = useState<string>("");
  const [elecLon, setElecLon] = useState<string>("");
  const [elecLat, setElecLat] = useState<string>("");

  // 合参按需取数状态（全部真实端点；null = 尚未拉取，[]/空 = 已拉取但无命中）。
  const [returns, setReturns] = useState<ReturnSetResult | null>(null);
  const [returnsBusy, setReturnsBusy] = useState<boolean>(false);
  const [returnsError, setReturnsError] = useState<string>("");
  const [pdHits, setPdHits] = useState<PdHit[] | null>(null);
  const [pdBusy, setPdBusy] = useState<boolean>(false);
  const [pdError, setPdError] = useState<string>("");
  const [mundaneData, setMundaneData] = useState<MundaneSetResult | null>(null);
  const [mundaneBusy, setMundaneBusy] = useState<boolean>(false);
  const [mundaneError, setMundaneError] = useState<string>("");
  const [scanState, setScanState] = useState<{
    busy: boolean; mode: "hours" | "days"; done: number; total: number;
    result: ScanResult | null; error: string;
  }>({ busy: false, mode: "hours", done: 0, total: 0, result: null, error: "" });
  const scanCancelRef = useRef<boolean>(false);
  const scanSequence = useRef(0);
  const reqSeq = useRef({ returns: 0, pd: 0, mundane: 0 });

  const propResult = useMemo(() => electionResultOf(chart), [chart]);
  const hostParams = useMemo(() => {
    const raw: any = chart;
    return { ...((raw && raw.params) || {}), ...((propResult && propResult.params) || {}) };
  }, [chart, propResult]);

  const defaultBirth = useMemo(() => {
    const birth = String(hostParams.birth || "").trim().split(/[ T]/);
    return {
      date: normalizeDateText(textOf(dateStr) || textOf(hostParams.date) || textOf(birth[0])),
      time: normalizeTimeText(textOf(timeStr) || textOf(hostParams.time) || textOf(birth[1])),
    };
  }, [dateStr, hostParams, timeStr]);

  const effectiveDate = referenceLayout ? elecDate : elecDate || defaultBirth.date;
  const effectiveTime = referenceLayout ? elecTime : elecTime || defaultBirth.time || "12:00:00";
  const effectiveZone = elecZone || textOf(zone) || textOf(hostParams.zone);
  const effectiveLon = elecLon || (lon !== undefined && lon !== null ? String(lon) : textOf(hostParams.lon ?? hostParams.longitude ?? hostParams.gpsLon));
  const effectiveLat = elecLat || (lat !== undefined && lat !== null ? String(lat) : textOf(hostParams.lat ?? hostParams.latitude ?? hostParams.gpsLat));
  const school: any = WEST_SCHOOLS[westSchool] || WEST_SCHOOLS.modern_main;

  const geo = useMemo<ElectionGeo>(() => ({
    zone: effectiveZone,
    lat: effectiveLat,
    lon: effectiveLon,
    gpsLat: referenceLayout ? effectiveLat : hostParams.gpsLat ?? effectiveLat,
    gpsLon: referenceLayout ? effectiveLon : hostParams.gpsLon ?? effectiveLon,
    hsys: referenceLayout ? houseSystem : school.hsys ?? 0,
    zodiacal: referenceLayout ? zodiacal : 0,
    siderealAyanamsa: referenceLayout ? (zodiacal ? ayanamsa : "") : textOf(hostParams.siderealAyanamsa),
    tradition: 1,
    ...customAyanamsa,
    ...(referenceLayout ? { backendOverrides: classical.backendOverrides } : {}),
  }), [effectiveZone, effectiveLat, effectiveLon, hostParams.gpsLat, hostParams.gpsLon, hostParams.siderealAyanamsa, school.hsys, referenceLayout, houseSystem, zodiacal, ayanamsa, customAyanamsa, classical.backendOverrides]);
  const overridesKey = JSON.stringify(geo.backendOverrides || {});
  const [fetchedOverridesKey, setFetchedOverridesKey] = useState(overridesKey);
  const observedOverridesKey = useRef(overridesKey);

  const hasGeo = /^[+-]\d{2}:\d{2}$/.test(effectiveZone.trim())
    && String(effectiveLat).trim() !== "" && String(effectiveLon).trim() !== "";
  const effectiveMoment = momentKey(effectiveDate, effectiveTime);

  // 宿主 chart = 本命盘；fetched = 另有择日时刻时真实重排的事盘。
  const natalResult = referenceLayout ? selectedNatal?.result || null : propResult;
  const result = referenceLayout ? (fetchedOverridesKey === overridesKey ? fetched : null) : fetched || propResult;
  const activeMoment = fetchedMoment || effectiveMoment || momentOfResult(result) || "";
  const fetchedStale = Boolean(fetched && (!effectiveMoment || effectiveMoment !== fetchedMoment));
  const natalMoment = momentOfResult(natalResult);
  const judgedMoment = momentOfResult(result);
  const natalZone = textOf(natalResult && natalResult.params && natalResult.params.zone);
  const judgedZone = textOf(result && result.params && result.params.zone);
  const sameAsNatal = !referenceLayout && Boolean(
    natalMoment && judgedMoment && natalMoment === judgedMoment
    && (!natalZone || !judgedZone || natalZone === judgedZone),
  );
  const natalFacts = useMemo(() => (natalResult ? buildFacts(natalResult) : null), [natalResult]);
  const natalParams = useMemo(() => natalParamsOf(natalResult, {
    ...(referenceLayout ? selectedNatal?.params || {} : hostParams),
    ...(!referenceLayout && hasGeo ? { zone: effectiveZone, lat: effectiveLat, lon: effectiveLon } : {}),
  }), [natalResult, hostParams, hasGeo, effectiveZone, effectiveLat, effectiveLon, referenceLayout, selectedNatal]);

  // ── 按择日时刻真实排盘（calculateChartNative 双通道；失败如实上报，不本地近似）──
  const loadChartAtMoment = useCallback(async (targetMoment: string, overrideGeo?: ElectionGeo) => {
    const token = ++chartSequence.current;
    setError("");
    const [datePart, timePart] = String(targetMoment || "").trim().split(/[ T]/);
    const key = momentKey(datePart, timePart);
    const requestGeo = overrideGeo || geo;
    if (!key) { setBusy(false); setError("请输入有效的择日日期和时刻。"); return; }
    if (!/^[+-]\d{2}:\d{2}$/.test(String(requestGeo.zone).trim()) || String(requestGeo.lat).trim() === "" || String(requestGeo.lon).trim() === "") {
      setBusy(false); setError("请选择有效的时区和经纬度。"); return;
    }
    setBusy(true);
    try {
      const r = await calculateElectionChartForMoment(datePart, timePart, requestGeo, "择日盘");
      if (token !== chartSequence.current) return;
      setFetched(r); setFetchedMoment(key);
      setFetchedOverridesKey(JSON.stringify(requestGeo.backendOverrides || {}));
    } catch (reason) {
      if (token !== chartSequence.current) return;
      setError(reason instanceof Error ? reason.message : String(reason));
      setFetched(null); setFetchedMoment("");
    } finally { if (token === chartSequence.current) setBusy(false); }
  }, [geo]);

  // Entering this page casts an independent event chart at the selected location's current time.
  useEffect(() => {
    if (referenceLayout && !caseSeed && !fetched) void loadChartAtMoment(momentKey(effectiveDate, effectiveTime) || "");
    else if (referenceLayout) setBusy(false);
    return () => { chartSequence.current += 1; natalSequence.current += 1; };
    // Fast Refresh re-runs effects while retaining state; never replace an existing chart with the initial time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global chart settings affect the event chart itself, not only the judgment.
  // Recast when their backend payload changes; keep a restored case intact on entry.
  useEffect(() => {
    if (observedOverridesKey.current === overridesKey) return;
    observedOverridesKey.current = overridesKey;
    if (referenceLayout && effectiveMoment) void loadChartAtMoment(effectiveMoment);
  }, [effectiveMoment, loadChartAtMoment, overridesKey, referenceLayout]);

  const changeMoment = useCallback((next: { date: string; time: string }) => {
    setElecDate(next.date); setElecTime(next.time);
    void loadChartAtMoment(`${next.date} ${next.time}`);
  }, [loadChartAtMoment]);
  const shiftMoment = (direction: 1 | -1) => {
    try { changeMoment(shiftAstroCivilTime(effectiveDate, effectiveTime, step, direction)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };
  const openNatalPicker = async () => {
    setNatalPickerOpen(true); setNatalError("");
    try {
      const rows = await archiveRepository.listLocal({ recordType: "chart" });
      setNatalOptions(rows.filter(row => row.recordType === "chart" && row.chart).map(row => ({ id: row.id, name: row.name || "未命名" })));
    } catch (reason) { setNatalError(reason instanceof Error ? reason.message : String(reason)); }
  };
  const selectNatal = async (id: string) => {
    const token = ++natalSequence.current;
    setNatalLoading(true); setNatalError("");
    try {
      let source: any = chart;
      if (id !== "current") {
        const record = await archiveRepository.getLocal(id);
        if (!record || record.recordType !== "chart" || !record.chart) throw new Error("找不到完整命盘");
        source = pairSourceChart({ ...record.chart, name: record.name });
      }
      const natalInput = natalParamsOf(electionResultOf(source), source?.params || {});
      if (!natalInput) throw new Error("命盘缺少出生时间、时区或经纬度");
      const natalGeo: ElectionGeo = { ...geo, zone: String(natalInput.zone), lat: natalInput.lat, lon: natalInput.lon,
        gpsLat: natalInput.gpsLat ?? natalInput.lat, gpsLon: natalInput.gpsLon ?? natalInput.lon };
      const result = await calculateElectionChartForMoment(natalInput.date, natalInput.time, natalGeo, "择日·本命盘");
      if (token !== natalSequence.current) return;
      setSelectedNatal({ name: source?.name || "本命", result, params: natalInput });
      setNatalPickerOpen(false);
    } catch (reason) { if (token === natalSequence.current) setNatalError(reason instanceof Error ? reason.message : String(reason)); }
    finally { if (token === natalSequence.current) setNatalLoading(false); }
  };

  const fetchChartNow = useCallback(() => {
    if (!effectiveMoment) {
      setError("请填写有效的择日日期和时刻后再排盘。");
      return Promise.resolve();
    }
    return loadChartAtMoment(effectiveMoment);
  }, [effectiveMoment, loadChartAtMoment]);

  // ── 危象日基准（原版 fetchCrisisBase）：取病始日期正午之月黄经（真排盘；失败则危象段不显示，绝不用假值）──
  useEffect(() => {
    let cancelled = false;
    setCrisisMoonLon(null);
    if (!crisisDate || !/^\d{4}-\d{2}-\d{2}$/.test(crisisDate)) { setCrisisLoading(false); return undefined; }
    if (!hasGeo) { setCrisisLoading(false); return undefined; }
    setCrisisLoading(true);
    calculateElectionChartForMoment(crisisDate, "12:00:00", geo, "择日盘·病始")
      .then((r: any) => {
        if (cancelled) return;
        const moon = r && r.chart && Array.isArray(r.chart.objects) ? r.chart.objects.find((o: any) => o.id === "Moon") : null;
        setCrisisMoonLon(moon && Number.isFinite(Number(moon.lon)) ? Number(moon.lon) : null);
      })
      .catch(() => { if (!cancelled) setCrisisMoonLon(null); })
      .finally(() => { if (!cancelled) setCrisisLoading(false); });
    return () => { cancelled = true; };
  }, [crisisDate, geo, hasGeo]);

  const opts = useMemo(() => ({
    ...(referenceLayout ? judgeLayerOverrides() : {}),
    westSchool,
    surgeryPart: surgeryPart || null,
    surgeryPartOpposite,
    electionParams: Object.keys(calibre).length ? calibre : null,
    tradeSide: tradeSide || "",
    talismanStar: talismanStar || null,
    crisisBase: crisisDate && crisisMoonLon !== null ? { date: crisisDate, moonLon: crisisMoonLon } : null,
  }), [westSchool, surgeryPart, surgeryPartOpposite, calibre, tradeSide, talismanStar, crisisDate, crisisMoonLon, referenceLayout, globalRevision]);

  // ── 合参按需取数：回归盘/主限/时势盘（真实端点；失败显式）──
  const fetchReturnsNow = useCallback(async () => {
    setReturnsError("");
    if (!natalResult) { setReturnsError("请先选择要合参的本命盘。"); return; }
    if (!natalParams) { setReturnsError("未取数：本命缺完整出生日期/时刻/时区/经纬度。"); return; }
    if (!activeMoment) { setReturnsError("未取数：缺择日时刻。"); return; }
    if (!hasGeo) { setReturnsError("未取数：缺择日真实时区/经纬度。"); return; }
    const token = ++reqSeq.current.returns;
    setReturnsBusy(true);
    try {
      const rs = await fetchElectionReturnSet(natalResult, activeMoment, geo);
      if (token !== reqSeq.current.returns) return;
      setReturns(rs);
    } catch (reason) {
      if (token !== reqSeq.current.returns) return;
      setReturns(null);
      setReturnsError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      if (token === reqSeq.current.returns) setReturnsBusy(false);
    }
  }, [natalResult, natalParams, activeMoment, hasGeo, geo]);

  const fetchPdNow = useCallback(async () => {
    setPdError("");
    if (!natalParams) { setPdError("未取数：本命缺完整出生日期/时刻/时区/经纬度。"); return; }
    if (!activeMoment) { setPdError("未取数：缺择日日期。"); return; }
    const token = ++reqSeq.current.pd;
    setPdBusy(true);
    try {
      const eff = resolveElectionParams(westSchool, {}, Object.keys(calibre).length ? calibre : null);
      let pdParams = natalParams;
      if (referenceLayout) {
        // As in the reference fetchPdHits, keep the selected birth data but use
        // the current event-chart frame, even if it changed after selection.
        const { userAyanT0: _oldT0, userAyanDeg: _oldDeg, ...birthParams } = natalParams;
        const custom = validateSiderealAyanamsa(geo.zodiacal, geo.siderealAyanamsa, geo.userAyanT0, geo.userAyanDeg);
        pdParams = { ...birthParams, hsys: geo.hsys, zodiacal: geo.zodiacal, siderealAyanamsa: geo.siderealAyanamsa, ...custom };
      }
      const hits = await fetchElectionPdHits(pdParams, activeMoment.slice(0, 10), { pdTimeKey: eff.pdTimeKey });
      if (token !== reqSeq.current.pd) return;
      setPdHits(hits);
    } catch (reason) {
      if (token !== reqSeq.current.pd) return;
      setPdHits(null);
      setPdError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      if (token === reqSeq.current.pd) setPdBusy(false);
    }
  }, [natalParams, activeMoment, westSchool, calibre, referenceLayout, geo]);

  const fetchMundaneNow = useCallback(async () => {
    setMundaneError("");
    if (!activeMoment) { setMundaneError("未取数：先设择日日期/时刻。"); return; }
    if (!hasGeo) { setMundaneError("未取数：时势合参需要真实时区/经纬度。"); return; }
    const token = ++reqSeq.current.mundane;
    setMundaneBusy(true);
    try {
      const data = await fetchElectionMundaneSet(activeMoment.slice(0, 10), geo);
      if (token !== reqSeq.current.mundane) return;
      setMundaneData(data);
    } catch (reason) {
      if (token !== reqSeq.current.mundane) return;
      setMundaneData(null);
      setMundaneError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      if (token === reqSeq.current.mundane) setMundaneBusy(false);
    }
  }, [activeMoment, hasGeo, geo]);

  const runScanNow = useCallback(async (mode: "hours" | "days") => {
    if (!effectiveMoment) {
      setScanState((prev) => ({ ...prev, error: "未取数：先设择日日期/时刻。", result: null }));
      return;
    }
    if (!hasGeo) {
      setScanState((prev) => ({ ...prev, error: "未取数：择优扫描需要真实时区/经纬度。", result: null }));
      return;
    }
    const token = ++scanSequence.current;
    scanCancelRef.current = false;
    setScanState({ busy: true, mode, done: 0, total: 0, result: null, error: "" });
    try {
      const scanResult = await runElectionScan({
        mode, baseMoment: effectiveMoment, geo, topicId,
        runOpts: opts, concurrency: 3,
        isCancelled: () => scanCancelRef.current || token !== scanSequence.current,
        onProgress: ({ done, total }) => {
          if (token === scanSequence.current) setScanState((prev) => ({ ...prev, done, total }));
        },
      });
      if (token !== scanSequence.current) return;
      setScanState((prev) => ({ ...prev, busy: false, result: scanResult, done: scanResult.done, total: scanResult.total }));
    } catch (reason) {
      if (token !== scanSequence.current) return;
      setScanState((prev) => ({ ...prev, busy: false, error: reason instanceof Error ? reason.message : String(reason) }));
    }
  }, [effectiveMoment, hasGeo, geo, topicId, opts]);

  const applyScanCandidate = useCallback((momentStr: string) => {
    const [datePart, timePart] = String(momentStr || "").trim().split(/[ T]/);
    setElecDate(normalizeDateText(datePart));
    setElecTime(normalizeTimeText(timePart));
    void loadChartAtMoment(momentStr);
  }, [loadChartAtMoment]);

  // 输入/本命/地点变化后，旧合参结果必须失效（避免把上一时刻的回归盘/时势盘当成本次）。
  const integrationKey = JSON.stringify([natalResult ? natalParams : null, activeMoment, effectiveMoment, geo, westSchool]);
  const selectedPdTimeKey = resolveElectionParams(westSchool, {}, calibre).pdTimeKey;
  useEffect(() => {
    reqSeq.current.returns += 1;
    reqSeq.current.pd += 1;
    reqSeq.current.mundane += 1;
    setReturns(null); setReturnsError(""); setReturnsBusy(false);
    setPdHits(null); setPdError(""); setPdBusy(false);
    setMundaneData(null); setMundaneError(""); setMundaneBusy(false);
  }, [integrationKey]);

  // Scans use the input moment, location and judgment settings captured at start.
  // Any change invalidates both completed results and in-flight progress/results.
  const scanKey = JSON.stringify([effectiveMoment, geo, topicId, opts]);
  useEffect(() => {
    scanSequence.current += 1;
    scanCancelRef.current = true;
    setScanState((prev) => ({ ...prev, busy: false, done: 0, total: 0, result: null, error: "" }));
  }, [scanKey]);

  // A pending or completed primary-direction lookup belongs to its time key.
  useEffect(() => {
    reqSeq.current.pd += 1;
    setPdHits(null); setPdError(""); setPdBusy(false);
  }, [selectedPdTimeKey]);

  useEffect(() => () => {
    scanSequence.current += 1;
    scanCancelRef.current = true;
    reqSeq.current.returns += 1;
    reqSeq.current.pd += 1;
    reqSeq.current.mundane += 1;
  }, []);

  const judgement = useMemo(() => {
    if (!result) return null;
    try {
      // 旧面板的宿主盘同刻时不自动合参；参考布局中用户明确选择的本命始终参与。
      return runElection(result, topicId, sameAsNatal ? null : natalFacts, mundaneData?.set || null, opts) as any;
    } catch (e) {
      // 引擎异常不得静默：返回 null 并由下方 error 位显式呈现。
      return { __error: e instanceof Error ? e.message : String(e) };
    }
  }, [result, topicId, opts, natalFacts, sameAsNatal, mundaneData]);

  const j: any = judgement && !judgement.__error ? judgement : null;
  const engineError: string = judgement && judgement.__error ? judgement.__error : "";

  // ── AI 快照（election.judgment）：只在拿到真实判定时注册 ──
  useEffect(() => {
    if (!j || !active) return undefined;
    const missing = missingElectionReadings(result);
    const snapshotExtra = { returnSet: returns, pdHits };
    // 持久化模块快照（原版 saveModuleAISnapshot('election')）：真实判定才写；空内容不覆盖旧快照。
    const moduleText = buildElectionSnapshot(j, snapshotExtra);
    if (moduleText) {
      saveMiscSnapshot("election", moduleText, { tab: "judgment", topic: j.topic?.cn, builder: "buildElectionSnapshot" });
    }
    return registerAiSnapshot("election.judgment", () => {
      const text = buildElectionSnapshot(j, snapshotExtra);
      if (!text) return null;
      const lines = [text];
      if (missing.length) {
        lines.push("", `[判读说明]\n本盘未附${missing.join("、")}等资料，相关判读可能不完整。`);
      }
      return { id: "election.judgment", title: `择日盘判定（${j.topic.cn}）`, text: lines.join("\n") };
    });
  }, [j, result, returns, pdHits, active]);

  const missingSavedCustom = Boolean(caseSeed && isSiderealZodiacal(caseSeed.params.zodiacal)
    && caseSeed.params.siderealAyanamsa === "user" && !customAyanamsa);
  const canSaveCase = Boolean(result && j && !busy && !missingSavedCustom && !fetchedStale && effectiveMoment && hasGeo
    && (!referenceLayout || fetchedOverridesKey === overridesKey)
    && coordinateValue(effectiveLat, "lat") !== null && coordinateValue(effectiveLon, "lon") !== null);
  const saveCase = async () => {
    if (!canSaveCase || caseBusy) return;
    const name = caseName.trim();
    if (!name || [...name].length > 80) { setCaseError("事件名称须为 1 至 80 个字符。"); return; }
    const latitude = coordinateValue(effectiveLat, "lat");
    const longitude = coordinateValue(effectiveLon, "lon");
    if (latitude === null || longitude === null) { setCaseError("地点经纬度无效。"); return; }
    setCaseBusy(true); setCaseError(""); setCaseMessage("");
    try {
      const eventChart = {
        kind: "germany", name, coreVersion: "election-v1", calculatedAt: new Date().toISOString(),
        params: { ...stripDivinationClassical(result.params), ...classical.caseValues, date: effectiveDate, time: effectiveTime, zone: effectiveZone,
          latitude, longitude, hsys: houseSystem, zodiacal, siderealAyanamsa: zodiacal ? ayanamsa : "",
          ...(zodiacal === 1 && ayanamsa === "user" && customAyanamsa ? customAyanamsa : {}),
          gender: "unknown", ...(cityName ? { cityName } : {}) },
        result: { ...result, params: { ...stripDivinationClassical(result.params), ...classical.caseValues,
          date: effectiveDate, time: effectiveTime, zone: effectiveZone, latitude, longitude,
          hsys: houseSystem, zodiacal, siderealAyanamsa: zodiacal ? ayanamsa : "" } },
      };
      const snapshot = buildElectionSnapshot(j, { returnSet: returns, pdHits }) || "";
      await archiveRepository.saveLocal(eventChart, { recordType: "case", name, notes: caseNotes,
        settings: { schema: "divination-election-v1", module: "election", extra: {
          topicId, westSchool, electionParams: calibre, tradeSide, talismanStar, surgeryPart,
          surgeryPartOpposite, crisisDate,
        }, aiSnapshot: snapshot } });
      setCaseOpen(false); setCaseMessage("事件盘已保存到本地档案。");
    } catch (reason) { setCaseError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setCaseBusy(false); }
  };

  const topic = TOPIC_MASTER[topicId] || TOPIC_MASTER.marriage;

  const natalNotes: any[] = j && j.natal && j.natal.available && Array.isArray(j.natal.notes) ? j.natal.notes : [];
  const transitNotes = natalNotes.filter((n) => n.kind !== "timelord");
  const timelordNotes = natalNotes.filter((n) => n.kind === "timelord");
  const returnNotes: any[] = returns
    ? [
      ...(returns.solar ? (judgeReturnFacts("日返", returns.solar) as any[]) : []),
      ...(returns.lunar ? (judgeReturnFacts("月返", returns.lunar) as any[]) : []),
    ]
    : [];

  const settingsContent = referenceLayout ? <section data-workbench-settings="" className="election-reference-settings" aria-label="择日设置">
        <h2>择日设置</h2>
        <XQSideSection title="时间与地点" collapsible={false}>
          <CivilTimeGroup zone={effectiveZone} stepper={<CivilTimeStepper step={step} onStepChange={setStep} onShift={shiftMoment}
            onNow={() => { try { changeMoment(chartZoneCurrentCivil(new Date(),effectiveZone)); } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } }}
            onApply={() => { void fetchChartNow(); }} />}>
            <DivinationTimeField label="择日" value={{ date: effectiveDate, time: effectiveTime, zone: effectiveZone }} step={step} onStepChange={setStep} onShift={shiftMoment}
              onNow={() => { try { changeMoment(chartZoneCurrentCivil(new Date(), effectiveZone)); } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } }}
              onCommit={next => { setElecDate(next.date); setElecTime(next.time); setElecZone(next.zone); void loadChartAtMoment(`${next.date} ${next.time}`, { ...geo, zone: next.zone }); }} />
          </CivilTimeGroup>
          <CivilPlaceField cityName={cityName} longitude={effectiveLon} latitude={effectiveLat}
            aria-label="选择地点" onClick={() => setPickerOpen(true)} />
        </XQSideSection>
        <XQSideSection title="择日设置" storageKey="election.options">
          <div style={labelStyle}>西方流派<XQSelect ariaLabel="择日西方流派" value={westSchool} options={WEST_SCHOOL_ORDER.map(id => ({ value: id, label: WEST_SCHOOLS[id].cn }))} onChange={id => {
            setWestSchool(id);
            const nextHouse = WEST_SCHOOLS[id]?.hsys;
            saveElectionSettings(nextHouse == null ? { westSchool: id } : { westSchool: id, hsys: nextHouse });
            if (nextHouse != null && nextHouse !== houseSystem) { setHouseSystem(nextHouse); if (effectiveMoment) void loadChartAtMoment(effectiveMoment, { ...geo, hsys: nextHouse }); }
          }} /></div>
          <XQSideSection title="流派口径" storageKey="election.calibre" role="region" aria-label="流派口径">
            <div className="election-calibre-grid">{ELECTION_PARAM_SPEC.map((spec: any) => <div style={labelStyle} key={spec.key}>{spec.label}
              <XQSelect ariaLabel={spec.label} value={String(calibre[spec.key] ?? "")} options={[{ value: "", label: "随流派" }, ...spec.options.map((item: any) => ({ value: String(item.value), label: item.label }))]} onChange={value => {
                const next = { ...calibre }; const choice = spec.options.find((item: any) => String(item.value) === value);
                if (choice) next[spec.key] = choice.value; else delete next[spec.key];
                setCalibre(next);
                const persisted = { ...next }; delete persisted.querentGender;
                saveElectionSettings({ electionParams: persisted });
              }} />
            </div>)}</div>
            {Object.keys(calibre).length > 0 && <Button size="sm" onClick={() => { setCalibre({}); saveElectionSettings({ electionParams: {} }); }} variant="outline" type="button">全部恢复「随流派」</Button>}
          </XQSideSection>
          <div style={labelStyle}>用事类型<XQSelect ariaLabel="择日用事类型" value={topicId} onChange={setTopicId} groups={ELECTION_TOPIC_GROUPS.map((group: any) => ({
            header: group.label,
            options: group.values.map((value: string) => ELECTION_TOPICS.find((item: any) => item.value === value)).filter(Boolean),
          }))} /></div>
          {topicId === "trade" && <div style={labelStyle}>买卖方向<XQSelect ariaLabel="择日买卖方向" value={tradeSide} onChange={setTradeSide} options={[{ value: "", label: "不指定" }, { value: "sell", label: "售出" }, { value: "buy", label: "购入" }]} /></div>}
          {topicId === "talisman" && <div style={labelStyle}>护符主星<XQSelect ariaLabel="择日护符主星" value={talismanStar} onChange={setTalismanStar} options={[{ value: "", label: "未指定" }, ...Object.entries(STAR_CN).map(([value, label]) => ({ value, label }))]} /></div>}
          {topicId === "surgery" && <><div style={labelStyle}>手术部位<XQSelect ariaLabel="择日手术部位" value={surgeryPart} onChange={setSurgeryPart} options={[{ value: "", label: "未指定" }, ...SIGN_ORDER.map((sg: string) => ({ value: sg, label: `${SIGNS[sg].cn} · ${(SIGNS[sg].body_parts || []).join("/")}` }))]} /></div><XQCheckbox checked={surgeryPartOpposite} onChange={setSurgeryPartOpposite} label="部位禁忌延及对宫" /></>}
          {(topicId === "surgery" || topicId === "medication") && <label style={labelStyle}>病始日期<Input unstyled type="date" aria-label="择日病始日期" value={crisisDate} onChange={e => setCrisisDate(e.target.value)} />{crisisLoading && "取病始月位…"}</label>}
          <div className="election-reference-row"><Button size="sm" disabled={scanState.busy || !hasGeo || !effectiveMoment || !j} onClick={() => { void runScanNow("hours"); if (phone) setMobilePanel("details"); }} variant="outline" type="button">本日逐时择优</Button><Button size="sm" disabled={scanState.busy || !hasGeo || !effectiveMoment || !j} onClick={() => { void runScanNow("days"); if (phone) setMobilePanel("details"); }} variant="outline" type="button">未来14日</Button></div>
          <div className="election-reference-row"><span>本命合参（可选）</span>{selectedNatal ? <><span>{selectedNatal.name}</span><Button size="sm" onClick={() => { natalSequence.current++; setSelectedNatal(null); }} variant="outline" type="button">清除本命</Button></> : <Button size="sm" onClick={() => void openNatalPicker()} variant="outline" type="button">选本命盘</Button>}</div>
          <div className="election-reference-row"><span>时势合参（可选）</span><Button size="sm" disabled={mundaneBusy || !hasGeo || !effectiveMoment} onClick={() => void fetchMundaneNow()} variant="outline" type="button">{mundaneBusy ? "取数中…" : mundaneData ? "重拉时势盘" : "拉时势盘"}</Button></div>
          {mundaneError && <ResultFeedback  error={<>{mundaneError}</>} />}
          <Button size="sm" onClick={() => { setRefOpen(value => !value); if (phone && !refOpen) setMobilePanel("details"); }} variant="outline" type="button">{refOpen ? "收起表格速查" : "表格速查"}</Button>
        </XQSideSection>
        <XQSideSection title="盘面参数" storageKey="election.display">
          <div style={labelStyle}>黄道<XQSelect ariaLabel="择日黄道" value={zodiacal ? `sidereal:${ayanamsa}` : "tropical"} onChange={value => {
            const nextZodiac = value === "tropical" ? 0 : 1;
            const nextAyanamsa = nextZodiac ? value.slice(9) : ayanamsa;
            setZodiacal(nextZodiac); setAyanamsa(nextAyanamsa);
            saveElectionSettings({ zodiacal: nextZodiac, siderealAyanamsa: nextAyanamsa });
            if (effectiveMoment) void loadChartAtMoment(effectiveMoment, { ...geo, zodiacal: nextZodiac, siderealAyanamsa: nextZodiac ? nextAyanamsa : "" });
          }} options={[{ value: "tropical", label: "回归黄道" }, ...ASTRO_SIDEREAL_AYANAMSA_OPTIONS.map(item => ({ value: `sidereal:${item.value}`, label: `恒星黄道 · ${item.label}` }))]} /></div>
          <div style={labelStyle}>宫制<XQSelect ariaLabel="择日宫制" value={houseSystem} onChange={next => { setHouseSystem(next); saveElectionSettings({ hsys: next }); if (effectiveMoment) void loadChartAtMoment(effectiveMoment, { ...geo, hsys: next }); }} options={ASTRO_FULL_HOUSE_SYSTEMS.map(item => ({ value: item.value, label: item.label }))} /></div>
          <div style={labelStyle}>外环样式<XQSelect ariaLabel="择日外环样式" value={wheelSettings.ringStyle} disabled={wheelArt !== "classic"} onChange={writeRingStyle} options={[{ value: "current", label: "清简" }, { value: "original", label: "经典" }]} /></div>
          <div style={labelStyle}>盘面美术<XQSelect ariaLabel="择日盘面美术" value={wheelArt} onChange={writeWheelArt} options={WHEEL_ART_OPTIONS.map(item => ({ value: item.value, label: item.label }))} /></div>
          {zodiacal === 1 && ayanamsa === "user" && <CustomAyanamsaFields label="择日" value={customAyanamsa} onApply={next => { setCustomAyanamsa(next); if (effectiveMoment) void loadChartAtMoment(effectiveMoment, { ...geo, ...next }); }} />}
          <Button size="sm" onClick={() => void fetchChartNow()} variant="outline" type="button">重算星盘</Button>
          <Button size="sm" onClick={() => setGlossaryOpen(true)} variant="outline" type="button">术语速查</Button>
          <Button size="sm" disabled={!canSaveCase} onClick={() => { setCaseName(`择日 ${effectiveDate} ${effectiveTime}`); setCaseNotes(""); setCaseError(""); setCaseMessage(""); setCaseOpen(true); }} variant="outline" type="button">存为事件盘</Button>

        </XQSideSection>
        {fetchedStale && <ResultFeedback  status={<>输入已改；点击确定以重新起盘。</>} />}
        {busy && <ResultFeedback  status={<>正在起盘…</>} />}
        {missingSavedCustom && !error && <ResultFeedback  error={<>自定义岁差缺少参考历元或角度；请填写后重新起盘。</>} />}
        {error && <ResultFeedback  error={<>{error}</>} />}
        {engineError && <ResultFeedback  error={<>判定生成失败：{engineError}</>} />}
        {glossaryOpen && <DivinationGlossary onClose={() => setGlossaryOpen(false)} />}
        <CityPickerModal staged isOpen={pickerOpen} resetOnReopen applySelectedZone timeZoneDate={effectiveDate} initialCityName={cityName || "当前地点"} initialLatitude={Number.isFinite(Number(effectiveLat)) ? Number(effectiveLat) : undefined} initialLongitude={Number.isFinite(Number(effectiveLon)) ? Number(effectiveLon) : undefined} initialZone={effectiveZone} onCancel={() => setPickerOpen(false)} onConfirm={location => {
          const nextZone = location.zone || effectiveZone, nextLat = String(location.latitude), nextLon = String(location.longitude);
          setElecZone(nextZone); setElecLat(nextLat); setElecLon(nextLon); setCityName(location.fullName || location.city || ""); setPickerOpen(false);
          if (effectiveMoment) void loadChartAtMoment(effectiveMoment, { ...geo, zone: nextZone, lat: nextLat, lon: nextLon, gpsLat: nextLat, gpsLon: nextLon });
        }} />
        <XQModal open={caseOpen} title="存为事件盘" width={420} closable={!caseBusy} onClose={() => { if (!caseBusy) setCaseOpen(false); }} footer={<>
          <Button disabled={caseBusy} onClick={() => setCaseOpen(false)} variant="outline" type="button">取消</Button>
          <Button variant="default" loading={caseBusy} disabled={!canSaveCase} onClick={() => void saveCase()} type="button">保存事件盘</Button>
        </>}>
          <div className="election-modal-content">
            <div style={labelStyle}><label htmlFor={`${controlsId}-case-name`}>事件名称</label><XQInput id={`${controlsId}-case-name`} aria-label="事件名称" maxLength={80} value={caseName} onChange={e => setCaseName(e.target.value)} /></div>
            <div style={labelStyle}><label htmlFor={`${controlsId}-case-notes`}>备注</label><XQTextArea id={`${controlsId}-case-notes`} aria-label="备注" maxLength={20000} value={caseNotes} onChange={e => setCaseNotes(e.target.value)} /></div>
            <p>{effectiveDate} {effectiveTime} · {cityName || `${effectiveLon} / ${effectiveLat}`} · {effectiveZone}</p>
            {caseError && <ResultFeedback  error={<>{caseError}</>} />}
          </div>
        </XQModal>
        <XQModal open={natalPickerOpen} title="选择本命盘" width={420} onClose={() => { natalSequence.current++; setNatalLoading(false); setNatalPickerOpen(false); }} footer={<Button onClick={() => { natalSequence.current++; setNatalLoading(false); setNatalPickerOpen(false); }} variant="outline" type="button">取消</Button>}>
          <div className="election-modal-content">
            {propResult && !caseSeed && <Button disabled={natalLoading} onClick={() => void selectNatal("current")} variant="outline" type="button">当前命盘 · {chart?.name || "本命"}</Button>}
            {natalOptions.map(item => <Button disabled={natalLoading} key={item.id} onClick={() => void selectNatal(item.id)} variant="outline" type="button">{item.name}</Button>)}
            {!propResult && !natalOptions.length && <p>命盘库暂无可用命盘。</p>}
            {natalError && <ResultFeedback  error={<>{natalError}</>} />}
          </div>
        </XQModal>
      </section> : <section style={paneStyle} aria-label="择日输入">
        <h2 style={{ margin: 0, fontSize: 17 }}>择日盘</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10 }}>
          <div style={labelStyle}><label htmlFor={`${controlsId}-topic`}>用事类型（26 类）</label>
            <XQSelect id={`${controlsId}-topic`} ariaLabel="择日用事类型" value={topicId} onChange={setTopicId} groups={ELECTION_TOPIC_GROUPS.map((group: any) => ({
              header: group.label,
              options: group.values.map((value: string) => ELECTION_TOPICS.find((item: any) => item.value === value)).filter(Boolean),
            }))} />
          </div>
          <div style={labelStyle}><label htmlFor={`${controlsId}-school`}>西方流派</label>
            <XQSelect id={`${controlsId}-school`} ariaLabel="择日西方流派" value={westSchool} onChange={setWestSchool}
              options={WEST_SCHOOL_ORDER.map((id) => ({ value: id, label: WEST_SCHOOLS[id].cn }))} />
          </div>
          <div style={labelStyle}><label htmlFor={`${controlsId}-orb`}>容许度档</label>
            <XQSelect id={`${controlsId}-orb`} ariaLabel="择日容许度档" value={String(calibre.orbProfile || "")}
              onChange={(value) => setCalibre({ ...calibre, orbProfile: value || undefined })}
              options={[{ value: "", label: "随流派" }, ...(ELECTION_PARAM_SPEC.find((p: any) => p.key === "orbProfile")?.options || []).map((o: any) => ({ value: String(o.value), label: o.label }))]} />
          </div>
          <div style={labelStyle}><label htmlFor={`${controlsId}-voc`}>空亡口径</label>
            <XQSelect id={`${controlsId}-voc`} ariaLabel="择日空亡口径" value={String(calibre.vocMode || "")}
              onChange={(value) => setCalibre({ ...calibre, vocMode: value || undefined })}
              options={[{ value: "", label: "随流派" }, ...(ELECTION_PARAM_SPEC.find((p: any) => p.key === "vocMode")?.options || []).map((o: any) => ({ value: String(o.value), label: o.label }))]} />
          </div>
          <div style={labelStyle}><label htmlFor={`${controlsId}-bodies`}>用星集</label>
            <XQSelect id={`${controlsId}-bodies`} ariaLabel="择日用星集" value={String(calibre.bodySet || "")}
              onChange={(value) => setCalibre({ ...calibre, bodySet: value || undefined })}
              options={[{ value: "", label: "随流派" }, ...(ELECTION_PARAM_SPEC.find((p: any) => p.key === "bodySet")?.options || []).map((o: any) => ({ value: String(o.value), label: o.label }))]} />
          </div>
          {topicId === "trade" ? (
            <div style={labelStyle}><label htmlFor={`${controlsId}-trade`}>买卖方向（1宫=行事者）</label>
              <XQSelect id={`${controlsId}-trade`} ariaLabel="择日买卖方向" value={tradeSide} onChange={setTradeSide} options={[
                { value: "", label: "不指定（通用判据）" },
                { value: "sell", label: "售出——强己方（1宫主）" },
                { value: "buy", label: "购入——强货主方（7宫主）" },
              ]} />
            </div>
          ) : null}
          {topicId === "talisman" ? (
            <div style={labelStyle}><label htmlFor={`${controlsId}-talisman`}>护符主星</label>
              <XQSelect id={`${controlsId}-talisman`} ariaLabel="择日护符主星" value={talismanStar} onChange={setTalismanStar} options={[
                { value: "", label: "未指定（该判据跳过）" },
                ...["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"].map((k) => ({ value: k, label: STAR_CN[k] })),
              ]} />
            </div>
          ) : null}
          {topicId === "surgery" ? (
            <>
              <div style={labelStyle}><label htmlFor={`${controlsId}-surgery`}>手术部位（星座主管）</label>
                <XQSelect id={`${controlsId}-surgery`} ariaLabel="择日手术部位" value={surgeryPart} onChange={setSurgeryPart} options={[
                  { value: "", label: "未指定（该判据跳过）" },
                  ...SIGN_ORDER.map((sg: string) => ({ value: sg, label: `${SIGNS[sg].cn} · ${(SIGNS[sg].body_parts || []).join("/")}` })),
                ]} />
              </div>
              <XQCheckbox checked={surgeryPartOpposite} onChange={setSurgeryPartOpposite} label="部位禁忌延及对宫" />
            </>
          ) : null}
          {topicId === "surgery" || topicId === "medication" ? (
            <>
              <label style={labelStyle}>病始日期（危象日参照，可选）
                <Input unstyled type="date" aria-label="择日病始日期" style={CONTROL_STYLE} value={crisisDate} onChange={(e) => setCrisisDate(e.target.value)} />
              </label>
              {crisisDate ? (
                <span style={{ ...noteStyle, alignSelf: "end" }}>
                  {crisisLoading ? "取病始时刻月位…" : crisisMoonLon !== null ? `病始月位已取（${crisisMoonLon.toFixed(2)}°）` : "未取数：病始月位（该日正午排盘失败），危象日参照不显示"}
                </span>
              ) : null}
            </>
          ) : null}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 10 }}>
          <label style={labelStyle}>择日日期
            <Input unstyled type="date" aria-label="择日日期" style={CONTROL_STYLE} value={effectiveDate}
              onChange={(e) => setElecDate(e.target.value)} />
          </label>
          <label style={labelStyle}>择日时刻
            <Input unstyled type="time" step={1} aria-label="择日时刻" style={CONTROL_STYLE} value={effectiveTime}
              onChange={(e) => setElecTime(e.target.value)} />
          </label>
          <label style={labelStyle}>时区（±HH:MM）
            <Input unstyled type="text" aria-label="择日时区" style={CONTROL_STYLE} value={effectiveZone}
              onChange={(e) => setElecZone(e.target.value)} placeholder="+08:00" />
          </label>
          <label style={labelStyle}>经度
            <Input unstyled type="text" aria-label="择日经度" style={CONTROL_STYLE} value={effectiveLon}
              onChange={(e) => setElecLon(e.target.value)} placeholder="116.4 或 116e24" />
          </label>
          <label style={labelStyle}>纬度
            <Input unstyled type="text" aria-label="择日纬度" style={CONTROL_STYLE} value={effectiveLat}
              onChange={(e) => setElecLat(e.target.value)} placeholder="39.9 或 39n54" />
          </label>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Button size="sm" disabled={busy} onClick={() => { void fetchChartNow(); }} variant="outline" type="button">
            {busy ? "排盘中…" : fetched ? "按择日时刻重排并判定" : "按择日时刻排盘并判定"}
          </Button>
          <Button size="sm" onClick={() => setRefOpen((v) => !v)} variant="outline" type="button">{refOpen ? "收起表格速查" : "表格速查（界/面/行星时/28宿/恒星/凶日）"}</Button>
        </div>
        {!hasGeo ? <p style={noteStyle}>请填写择日时区（±HH:MM）和经纬度，以便合参或扫描。</p> : null}
        {fetchedStale ? (
          <p style={{ ...noteStyle, color: "var(--xq-system-orange)" }}>
            ○ 输入已改：当前判定仍是 {fetchedMoment} 的盘；请点「按择日时刻重排并判定」。
          </p>
        ) : null}
        {!result && !busy ? (
          <p role="status" aria-label="择日盘取数状态" style={noteStyle}>
            未取数：{effectiveMoment ? "请点击「按择日时刻排盘并判定」。" : "请填写择日日期和时刻。"}
          </p>
        ) : null}
        {error ? <p role="alert" style={{ ...noteStyle, color: "var(--xq-system-red)" }}>{error}</p> : null}
        {engineError ? <p role="alert" style={{ ...noteStyle, color: "var(--xq-system-red)" }}>判定生成失败：{engineError}</p> : null}
      </section>;
  const stage = <section className="election-reference-wheel" aria-label="择日盘面">
    <WorkbenchCanvas fit="square">
      {result ? <AstroWheel showToolbar={false} showLegend={false} onToggleAspectLines={toggleRelativeAspectLines} chartData={{ result, params: result.params }} ariaLabel="择日星盘" settings={{ ...wheelSettings, wheelStyle: wheelArt, referencePalette: true }} onCycleWheelStyle={writeWheelArt} /> : <div className="election-wheel-empty" />}
    </WorkbenchCanvas>
    {phone && <div className="election-mobile-stage-controls">
      <p>择日时间：{effectiveDate} {effectiveTime} · {effectiveZone}</p>
      <Button variant="default" onClick={() => { try { changeMoment(chartZoneCurrentCivil(new Date(), effectiveZone)); } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } }} type="button">此刻起盘</Button>
      {fetchedStale && <ResultFeedback  status={<>输入已改；请重新起盘。</>} />}
      {busy && <ResultFeedback  status={<>正在起盘…</>} />}
      {missingSavedCustom && !error && <ResultFeedback  error={<>自定义岁差缺少参考历元或角度；请填写后重新起盘。</>} />}
      {error && <ResultFeedback  error={<>{error}</>} />}
      {engineError && <ResultFeedback  error={<>判定生成失败：{engineError}</>} />}
    </div>}
  </section>;
  const details = <div className={referenceLayout ? "election-reference-judgment" : undefined} aria-label={referenceLayout ? "择日判读" : undefined}>
      {refOpen ? <>
        {phone && referenceLayout && <Button className="election-mobile-close-reference" onClick={() => setRefOpen(false)} variant="outline" type="button">关闭表格速查</Button>}
        <ReferenceTables tab={refTab} setTab={setRefTab} compact={phone && referenceLayout} />
      </> : null}

      {j ? (
        <>

          <ElectionTabs value={tab} onChange={setTab} label="择日判定页签" noWrap={referenceLayout}
            items={[["overall", "总评"], ["flags", "红线"], ["sections", "分项"], ["dignity", "尊贵强弱"], ["lots", "阿拉伯点"], ["considerations", "择前考量"], ["timing", "应期"], ["heshen", "合参"], ["advice", "建议"]]}>

          {(!referenceLayout || tab === "overall") && (
          <section style={paneStyle} aria-label="择日盘判定">
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span style={{ fontSize: 26, fontWeight: 700, color: GRADE_DOT[j.overall.gradeCn] || "#888" }}>{j.overall.score}<small style={{ fontSize: 12 }}> /100</small></span>
              <span style={{ padding: "2px 10px", borderRadius: 999, background: GRADE_DOT[j.overall.gradeCn] || "#888", color: "#fff", fontSize: 12 }}>{j.overall.gradeCn}</span>
              <span style={noteStyle}>{GRADE_DESC[j.overall.grade] || ""}</span>
            </div>
            <div style={{ fontSize: 13 }}>{j.overall.headline}</div>
            <div style={noteStyle}>{j.overall.no_perfect_chart_note}</div>
            <div style={noteStyle}>起盘时刻：{j.castMoment}</div>
          </section>

          )}

          {tab === "overall" ? (
            <section style={paneStyle} aria-label="择日总评">
              <div style={{ display: "grid", gap: 6 }}>
                {j.sections.map((s: any) => (
                  <div key={s.key} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5 }}>
                    <span style={{ width: 110 }}>{s.title}</span>
                    <span style={{ flex: 1, height: 6, borderRadius: 3, background: "rgba(148,163,184,.22)", overflow: "hidden" }}>
                      <i style={{ display: "block", width: `${s.score}%`, height: "100%", background: VERD_COLOR[s.verdict] || "#3b82f6" }} />
                    </span>
                    <span style={{ width: 28, textAlign: "right" }}>{s.score}</span>
                  </div>
                ))}
              </div>
              <div style={noteStyle}>加权得分 {j.base}，红线扣分 {j.penalty}，总评 {j.overall.score}。触发本事项的严重红线时，判为不宜。</div>
            </section>
          ) : null}

          {tab === "flags" ? (
            <section style={paneStyle} aria-label="择日红线">
              {j.hard_flags.length === 0
                ? <div style={{ fontSize: 13 }}>✓ 未命中任何红线，无明显硬伤。</div>
                : j.hard_flags.map((f: any, i: number) => (
                  <div key={i} style={{ fontSize: 12.5 }}>
                    <span style={{ padding: "1px 8px", borderRadius: 999, background: "rgba(148,163,184,.25)", marginRight: 6 }}>{SEV_CN[f.severity] || f.severity}</span>
                    {f.message}
                  </div>
                ))}
            </section>
          ) : null}

          {tab === "sections" ? (
            <section style={paneStyle} aria-label="择日分项">
              {j.sections.map((s: any) => (
                <div key={s.key} style={{ display: "grid", gap: 3 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>
                    {s.title} <span style={{ color: VERD_COLOR[s.verdict] || "#3b82f6", fontWeight: 400 }}>{VERD_CN[s.verdict] || s.verdict}</span>
                    <span style={{ opacity: 0.6, fontWeight: 400 }}> {s.score}/100</span>
                  </div>
                  {(s.findings || []).length
                    ? s.findings.map((f: any, i: number) => (
                      <div key={i} style={{ fontSize: 12.5, color: f.polarity === "positive" ? "#2f9e6f" : f.polarity === "negative" ? "#cf5b45" : "inherit" }}>
                        {f.polarity === "positive" ? "▲" : f.polarity === "negative" ? "▼" : "·"} {String(f.text_zh || f.message || "").replace("光线/体,后端判定", "光线或本体")}
                      </div>
                    ))
                    : <div style={noteStyle}>无特别证词，状态平平。</div>}
                </div>
              ))}
              <div style={{ display: "grid", gap: 4, marginTop: 6 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>用事专属条件（{j.topic.cn}）满足 {j.topicPack.passed}/{j.topicPack.total}</div>
                {j.topicPack.items.map((it: any, i: number) => (
                  <div key={i} style={{ fontSize: 12.5, color: it.pass ? "#2f9e6f" : "#cf5b45" }}>
                    {it.pass ? "✓" : "✗"} <b>{it.kind === "avoid" ? "忌" : "宜"}</b>：{it.label}
                  </div>
                ))}
                {j.topicPack.notes ? <div style={noteStyle}>{j.topicPack.notes}</div> : null}
              </div>
            </section>
          ) : null}

          {tab === "dignity" ? (
            <section style={paneStyle} aria-label="择日尊贵强弱">
              <DignityTable j={j} />
            </section>
          ) : null}

          {tab === "lots" ? (
            <section style={paneStyle} aria-label="择日阿拉伯点">
              <div style={noteStyle}>各点以「上升＋X−Y」计算，折算为 0° 至 360° 的黄经。夜生按各点规则决定是否交换 X、Y。精神点是福点关于上升点的镜像。</div>
              <div style={{ overflowX: "auto" }}>
                <Table density="compact" stickyHeader stickyFirstColumn containerProps={{role:"region",tabIndex:0,"aria-label":"择日资料表，可滚动"}} style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
                  <thead><tr style={{ opacity: 0.65, textAlign: "left" }}>
                    <th style={cellStyle}>点</th><th style={cellStyle}>位置</th><th style={cellStyle}>宫</th><th style={cellStyle}>定位星</th><th style={cellStyle}>司掌</th>
                  </tr></thead>
                  <tbody>
                    {j.facts.lots.hermetic.concat(j.facts.lots.topical).map((r: any) => (
                      <tr key={r.id} style={{ fontWeight: (j.facts.topicLotIds || []).indexOf(r.id) >= 0 ? 600 : 400 }}>
                        <td style={cellStyle}>{r.cn}{(j.facts.topicLotIds || []).indexOf(r.id) >= 0 ? "（本用事）" : ""}</td>
                        <td style={cellStyle}>{r.signCn} {r.signlon}°</td>
                        <td style={cellStyle}>{r.house ? `${r.house} 宫` : "—"}</td>
                        <td style={cellStyle}>{r.dispositorCn}</td>
                        <td style={cellStyle}><span style={{ opacity: 0.75 }}>{r.use}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            </section>
          ) : null}

          {tab === "considerations" ? (
            <section style={paneStyle} aria-label="择日择前考量">
              <div style={{ fontSize: 13 }}>本盘可判性：<b>{j.considerations.verdictCn}</b>（命中 {j.considerations.hitCount} 条）</div>
              {j.considerations.astrologer7th.length ? (
                <div style={{ fontSize: 12.5, color: "#cf5b45" }}>第 7 宫＝占星师：{j.considerations.astrologer7th.map((x: any) => x.title).join("；")}——判读可靠性受扰（提示，不计入择吉分）。</div>
              ) : null}
              {[["判断前的考量（1647 印本十条）", j.considerations.lilly], ["月之十损（1653 复原本）", j.considerations.ramesey], ["考量书要点（13 世纪）", j.considerations.bonatti]].map(([title, rows]: any) => (
                <div key={title} style={{ display: "grid", gap: 3 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{title}</div>
                  {rows.map((it: any, i: number) => (
                    <details key={it.key + i}>
                      <summary style={{ fontSize: 12.5, cursor: "pointer", color: it.severity === "info" ? "inherit" : it.hit ? "#cf5b45" : "#2f9e6f" }}>
                        {it.severity === "info" ? "·" : it.hit ? "✗" : "✓"} {it.title}{it.detail ? `（${it.detail}）` : ""}
                      </summary>
                      <div style={noteStyle}>{it.meaning}{!it.hit && it.severity !== "info" ? "（本盘未命中）" : ""}</div>
                    </details>
                  ))}
                </div>
              ))}
            </section>
          ) : null}

          {tab === "timing" ? (
            <section style={paneStyle} aria-label="择日应期">
              <div style={{ fontSize: 13, fontWeight: 600 }}>月亮入相位（应期：约 1°≈1 时间单位）</div>
              {j.timing.length
                ? j.timing.map((t: any, i: number) => (
                  <div key={i} style={{ fontSize: 12.5 }}>· 月亮 → {t.otherCn} {t.angle}°（尚差 {t.orb != null ? Number(t.orb).toFixed(1) : "—"}°）</div>
                ))
                : <div style={noteStyle}>月亮无紧密入相位（或已空亡）。</div>}
              {j.crisis ? <div style={{ fontSize: 12.5 }}>{j.crisis.text}</div> : null}
              <div style={noteStyle}>把择日盘当事件本命盘：宫内星＝初期，宫主星＝后期；多个相位在同一时段成正相位 → 该期影响显著。</div>
            </section>
          ) : null}

          {tab === "heshen" ? (
            <section style={paneStyle} aria-label="择日合参">
              <div style={noteStyle}>
                合参结合本命过运、时主吉运期、回归盘与主限，以及时势盘。
              </div>

              <div style={{ ...paneStyle, gap: 6 }} aria-label="合参一·本命过运">
                <div style={{ fontSize: 13, fontWeight: 600 }}>一 · 本命过运（择日盘行星 → 本命敏感点）</div>
                {sameAsNatal ? (
                  <div style={{ ...noteStyle, color: "var(--xq-system-orange)" }}>
                    ○ 本命与择日同刻（{judgedMoment}）：不做自相对过运算。请在上方设另一个择日时刻并重排。
                  </div>
                ) : !natalResult ? (
                  <div style={{ ...noteStyle, color: "var(--xq-system-orange)" }}>请选择要合参的本命盘。</div>
                ) : !j.natal || !j.natal.available ? (
                  <div style={{ ...noteStyle, color: "var(--xq-system-orange)" }}>未能生成本命合参，请核对本命盘与择日盘。</div>
                ) : transitNotes.length ? (
                  transitNotes.map((n, i) => (
                    <div key={`n${i}`} style={{ fontSize: 12.5, color: noteColor(n.pol) }}>
                      {noteMark(n.pol)} {n.text}
                    </div>
                  ))
                ) : (
                  <div style={noteStyle}>未见明显过运合参要点。</div>
                )}
              </div>

              <div style={{ ...paneStyle, gap: 6 }} aria-label="合参二·时主吉运期">
                <div style={{ fontSize: 13, fontWeight: 600 }}>二 · 时主吉运期（年/月/日限 · 法达大运子运 · ZR L1/L2）</div>
                {sameAsNatal ? (
                  <div style={{ ...noteStyle, color: "var(--xq-system-orange)" }}>○ 本命与择日同刻：时主段不适用。</div>
                ) : !natalResult ? (
                  <div style={{ ...noteStyle, color: "var(--xq-system-orange)" }}>○ 请先选择本命盘。</div>
                ) : !j.natal || !j.natal.available ? (
                  <div style={{ ...noteStyle, color: "var(--xq-system-orange)" }}>○ 未取数：时主段未解（缺本命出生数据）。</div>
                ) : timelordNotes.length ? (
                  timelordNotes.map((n, i) => (
                    <div key={`t${i}`} style={{ fontSize: 12.5, color: noteColor(n.pol) }}>
                      {noteMark(n.pol)} {n.text}
                    </div>
                  ))
                ) : (
                  <div style={noteStyle}>本命出生数据不足，时主段未解。</div>
                )}
                <div style={noteStyle}>法达夜序与 ZR 释放点可在下方「流派口径」切换。</div>
              </div>

              <div style={{ ...paneStyle, gap: 8 }} aria-label="合参三·回归盘与主限">
                <div style={{ fontSize: 13, fontWeight: 600 }}>三 · 回归盘与主限（按需拉取）</div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <Button size="sm" disabled={returnsBusy || !natalResult || !natalParams || !activeMoment || !hasGeo} onClick={() => { void fetchReturnsNow(); }} variant="outline" type="button">
                    {returnsBusy ? "求日/月返中…" : returns ? "重拉日/月返盘" : "拉日/月返盘"}
                  </Button>
                  <Button size="sm" disabled={pdBusy || !natalParams || !activeMoment} onClick={() => { void fetchPdNow(); }} variant="outline" type="button">
                    {pdBusy ? "求主限命中…" : pdHits ? "重拉主限命中" : "拉主限命中"}
                  </Button>
                </div>
                {!natalResult || !natalParams ? (
                  <div style={{ ...noteStyle, color: "var(--xq-system-orange)" }}>
                    ○ 未取数：{!natalResult ? "请先选择本命盘" : "请补齐本命出生日期、时刻、时区和经纬度"}
                  </div>
                ) : !hasGeo ? (
                  <div style={{ ...noteStyle, color: "var(--xq-system-orange)" }}>○ 未取数：缺择日真实时区/经纬度。</div>
                ) : null}
                {returnsError ? <p role="alert" style={{ ...noteStyle, color: "var(--xq-system-red)" }}>{returnsError}</p> : null}
                {returns ? (
                  returnNotes.length ? returnNotes.map((n, i) => (
                    <div key={`r${i}`} style={{ fontSize: 12.5, color: noteColor(n.pol) }}>
                      {noteMark(n.pol)} {n.text}
                    </div>
                  )) : <div style={noteStyle}>回归盘已取数，但未见明显利钝要点。</div>
                ) : (
                  <div style={noteStyle}>尚未拉取：日返 365.25 日、月返 27.3 恒星月（还度），按择日时刻回推最近一次精确回归。</div>
                )}
                {pdError ? <p role="alert" style={{ ...noteStyle, color: "var(--xq-system-red)" }}>{pdError}</p> : null}
                {pdHits ? (
                  pdHits.length ? (
                    <div style={{ display: "grid", gap: 3 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 600 }}>择日日期前后主限命中（±240 日内最近 {pdHits.length} 条）</div>
                      {pdHits.map((h, i) => (
                        <div key={`pd${i}`} style={{ fontSize: 12, fontFamily: "ui-monospace,monospace" }}>
                          · {h.date}（{h.deltaDays >= 0 ? "+" : ""}{h.deltaDays} 日）：{h.significator} ← {h.promissor}{h.method ? `（${h.method}）` : ""}
                        </div>
                      ))}
                    </div>
                  ) : <div style={noteStyle}>择日前后 240 日内无主限命中。</div>
                ) : (
                  <div style={noteStyle}>查询使用「流派口径」中的时间钥匙。</div>
                )}
              </div>

              <div style={{ ...paneStyle, gap: 8 }} aria-label="合参四·时势合参">
                <div style={{ fontSize: 13, fontWeight: 600 }}>四 · 时势合参（入宫/朔望/食盘）</div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <Button size="sm" disabled={mundaneBusy || !activeMoment || !hasGeo} onClick={() => { void fetchMundaneNow(); }} variant="outline" type="button">
                    {mundaneBusy ? "拉时势盘中…" : mundaneData ? "重拉时势盘" : "拉时势盘合参"}
                  </Button>
                </div>
                {mundaneError ? <p role="alert" style={{ ...noteStyle, color: "var(--xq-system-red)" }}>{mundaneError}</p> : null}
                {mundaneData ? (
                  <>
                    {j.mundane && j.mundane.available ? (
                      j.mundane.notes.length ? j.mundane.notes.map((n: any, i: number) => (
                        <div key={`m${i}`} style={{ fontSize: 12.5, color: noteColor(n.pol) }}>
                          {noteMark(n.pol)} {n.text}
                        </div>
                      )) : <div style={noteStyle}>未见明显时势合参要点。</div>
                    ) : <div style={noteStyle}>时势盘已取数，但无可用事件盘参与合参。</div>}
                    {mundaneData.missing.length ? (
                      <div style={{ ...noteStyle, color: "var(--xq-system-orange)" }}>
                        ○ 未取数：{mundaneData.missing.join("；")}
                      </div>
                    ) : null}
                    <div style={{ ...noteStyle, opacity: 0.8 }}>
                      事件时刻：新月 {mundaneData.events.newMoon || "—"} · 满月 {mundaneData.events.fullMoon || "—"} ·
                      食 {mundaneData.events.eclipse || "—"} · 春分 {mundaneData.events.ingress || "—"}
                    </div>
                  </>
                ) : (
                  <div style={noteStyle}>尚未拉取：近 45 日新月/满月、近 220 日日/月食与当年春分入宫盘，均为真实星历 + 逐事件排盘。</div>
                )}
              </div>
            </section>
          ) : null}

          {tab === "advice" ? (
            <section style={paneStyle} aria-label="择日建议">
              {j.recommendations.map((r: string, i: number) => <div key={i} style={{ fontSize: 12.5 }}>· {r}</div>)}
            </section>
          ) : null}

          </ElectionTabs>

          {(!referenceLayout || scanState.busy || scanState.result || scanState.error) && <section style={paneStyle} aria-label="择日择优扫描">
            <h3 style={{ margin: 0, fontSize: 14 }}>择优扫描</h3>
            <div style={noteStyle}>比较本日 6:00–22:00 的整点时刻，或未来 14 天的同一时刻。</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Button size="sm" aria-label="本日逐时择优" disabled={scanState.busy || !effectiveMoment || !hasGeo} onClick={() => { void runScanNow("hours"); }} variant="outline" type="button">
                {scanState.busy && scanState.mode === "hours" ? "扫描中…" : "本日逐时择优（6:00–22:00）"}
              </Button>
              <Button size="sm" aria-label="未来14日择优" disabled={scanState.busy || !effectiveMoment || !hasGeo} onClick={() => { void runScanNow("days"); }} variant="outline" type="button">
                {scanState.busy && scanState.mode === "days" ? "扫描中…" : "未来 14 日择优"}
              </Button>
              {scanState.busy ? (
                <Button size="sm" aria-label="取消择优扫描" onClick={() => { scanCancelRef.current = true; }} variant="outline" type="button">取消</Button>
              ) : null}
            </div>
            {!effectiveMoment || !hasGeo ? (
              <div style={{ ...noteStyle, color: "var(--xq-system-orange)" }}>
                ○ 未取数：扫描需要择日日期/时刻与真实时区/经纬度。
              </div>
            ) : null}
            {scanState.busy ? (
              <div role="status" aria-label="择优扫描进度">已排盘 {scanState.done}/{scanState.total || "…"} 个候选…</div>
            ) : null}
            {scanState.error ? <p role="alert" style={{ ...noteStyle, color: "var(--xq-system-red)" }}>{scanState.error}</p> : null}
            {scanState.result ? (
              <div style={{ display: "grid", gap: 6 }}>
                <div style={{ fontSize: 12.5 }}>
                  {buildScanRecommendation(scanState.result.rows)}
                  {scanState.result.cancelled ? ` 已取消：完成 ${scanState.result.done}/${scanState.result.total} 个候选。` : ""}
                  {scanState.result.errors.length ? ` 失败 ${scanState.result.errors.length} 个候选（见下）。` : ""}
                </div>
                {scanState.result.rows.length ? (
                  <div style={{ overflowX: "auto" }}>
                    <Table density="compact" stickyHeader stickyFirstColumn containerProps={{role:"region",tabIndex:0,"aria-label":"择日资料表，可滚动"}} style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
                      <thead>
                        <tr style={{ opacity: 0.65, textAlign: "left" }}>
                          <th style={cellStyle}>#</th><th style={cellStyle}>时刻</th><th style={cellStyle}>分</th>
                          <th style={cellStyle}>等级</th><th style={cellStyle}>严重/较重</th><th style={cellStyle}>操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {scanState.result.rows.map((row, i) => (
                          <tr key={`${row.moment}-${row.idx}`}>
                            <td style={cellStyle}>{i + 1}</td>
                            <td style={cellStyle}>{row.label}</td>
                            <td style={{ ...cellStyle, fontWeight: 600 }}>{row.score}</td>
                            <td style={cellStyle}>{row.grade}</td>
                            <td style={cellStyle}>{row.crit}/{row.high}</td>
                            <td style={cellStyle}>
                              <Button size="sm" aria-label={`用此刻 ${row.moment}`} onClick={() => applyScanCandidate(row.moment)} variant="outline" type="button">用此刻</Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  </div>
                ) : <div style={noteStyle}>窗口内无成功候选（不生成示意分数）。</div>}
                {scanState.result.errors.length ? (
                  <div style={{ display: "grid", gap: 2 }}>
                    {scanState.result.errors.map((e, i) => (
                      <div key={`${e.moment}-${i}`} style={{ ...noteStyle, color: "var(--xq-system-orange)" }}>
                        ○ {e.label}：未取数（{e.message}）
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>}

          {!referenceLayout && <section style={paneStyle} aria-label="择日流派口径">
            <h3 style={{ margin: 0, fontSize: 14 }}>流派口径（{j.westSchool.cn}）</h3>
            {j.calibre.summary.map((s: string, i: number) => <div key={i} style={noteStyle}>· {s}</div>)}
            <div style={noteStyle}>用事：{j.topic.cn}（{j.topic.topic_id || topic.topic_id}）；起盘象征：{j.castMoment}</div>
          </section>}
        </>
      ) : null}
      </div>;
  if (referenceLayout) return <TechniqueVisibility.Provider value={parentVisible && active}>
    <XQToastNotice message={caseMessage} tone="success" onConsumed={() => setCaseMessage("")} />
    <ResponsiveWorkbench desktopColumns="standard" desktopFill title="择日" className="horosa-election-panel election-reference-layout" workspaceLabel="择日盘面板"
      overlayClassName="election-mobile-overlay" preserveStage settings={settingsContent} stage={stage} details={details}
      settingsOpen={mobilePanel === "settings"} onSettingsOpenChange={open => setMobilePanel(previous => open ? "settings" : previous === "settings" ? null : previous)}
      detailsOpen={mobilePanel === "details"} onDetailsOpenChange={open => setMobilePanel(previous => open ? "details" : previous === "details" ? null : previous)} />
  </TechniqueVisibility.Provider>;
  return <main className="horosa-election-panel" aria-label="择日盘面板" style={{ padding: 14, display: "grid", gap: 14, alignContent: "start" }}>
    <XQToastNotice message={caseMessage} tone="success" onConsumed={() => setCaseMessage("")} />
    {settingsContent}{details}
  </main>;
}

/** 五重本质尊贵矩阵 + 偶然满分表（与右栏「尊贵强弱」页同源,数据来自 dignityReport 逐字引擎）。 */
function DignityTable({ j }: { j: any }) {
  const ess = useMemo(() => essentialMatrix(j.facts, j.calibre.eff), [j]);
  const acc = useMemo(() => accidentalTable(j.facts, j.calibre.eff), [j]);
  const dot = (v: unknown) => (v ? "●" : "");
  return (
    <>
      <div style={{ overflowX: "auto" }}>
        <Table density="compact" stickyHeader stickyFirstColumn containerProps={{role:"region",tabIndex:0,"aria-label":"择日资料表，可滚动"}} style={{ width: "100%", fontSize: 12, borderCollapse: "collapse", textAlign: "center" }}>
          <thead><tr style={{ opacity: 0.65 }}>
            <th style={{ textAlign: "left", ...cellStyle }}>星</th><th style={cellStyle}>落座</th><th style={cellStyle}>庙</th><th style={cellStyle}>旺</th>
            <th style={cellStyle}>三分</th><th style={cellStyle}>界</th><th style={cellStyle}>面</th><th style={cellStyle}>陷</th><th style={cellStyle}>弱</th><th style={cellStyle}>外来</th><th style={cellStyle}>小计</th>
          </tr></thead>
          <tbody>
            {ess.map((r: any) => (
              <tr key={r.key}>
                <td style={{ textAlign: "left", ...cellStyle }}>{r.cn}</td>
                <td style={cellStyle}>{r.signCn} {r.signlon !== undefined ? `${Math.floor(r.signlon)}°` : ""}</td>
                <td style={cellStyle}>{dot(r.domicile)}</td><td style={cellStyle}>{dot(r.exaltation)}</td>
                <td style={cellStyle}>{r.triplicity ? "●" : r.triplicityPart ? "共" : ""}</td>
                <td style={cellStyle}>{dot(r.term)}</td><td style={cellStyle}>{dot(r.face)}</td>
                <td style={cellStyle}>{dot(r.detriment)}</td><td style={cellStyle}>{dot(r.fall)}</td><td style={cellStyle}>{dot(r.peregrine)}</td>
                <td style={{ ...cellStyle, fontWeight: 600 }}>{r.score > 0 ? "+" : ""}{r.score}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
      <div style={{ display: "grid", gap: 2 }}>
        {acc.map((r: any) => (
          <details key={r.key}>
            <summary style={{ fontSize: 12.5, cursor: "pointer" }}>
              <b>{r.cn}</b> 偶然合计 <span style={{ fontWeight: 700, color: r.total > 0 ? "#2f9e6f" : r.total < 0 ? "#cf5b45" : "inherit" }}>{r.total > 0 ? "+" : ""}{r.total}</span>
            </summary>
            {(r.items || []).map((it: any, i: number) => (
              <div key={i} style={{ fontSize: 11.5, color: it.score > 0 ? "#2f9e6f" : "#cf5b45" }}>{it.text_zh}</div>
            ))}
          </details>
        ))}
      </div>
    </>
  );
}

/** 表格速查（原版 ElectionReference.js 七页:世界盘/三系界表/36面/行星时/28宿/Behenian/埃及凶日）。 */
function ReferenceTables({ tab, setTab, compact = false }: { tab: string; setTab: (t: string) => void; compact?: boolean }) {
  const short = (k: string) => ({ sun: "日", moon: "月", mercury: "水", venus: "金", mars: "火", jupiter: "木", saturn: "土" })[k] || k;
  const cellB = { padding: "3px 5px", borderTop: "1px dashed rgba(148,163,184,.2)" } as const;
  const tableStyle = { width: "100%", fontSize: 12, borderCollapse: "collapse", textAlign: "center" } as const;
  const tabs = [["thema", "世界盘"], ["terms", "三系界表"], ["faces", "36 面"], ["hours", "行星时"], ["mansions", "28 宿"], ["behenian", "Behenian 15"], ["egyptian", "埃及凶日"]] as const;
  return (
    <section style={paneStyle} aria-label="择日表格速查">
      <ElectionTabs value={tab} onChange={setTab} label="择日表格速查页签" noWrap={compact} items={tabs}>
      {tab === "thema" ? (
        <div style={{ overflowX: "auto" }}>
          <Table density="compact" stickyHeader stickyFirstColumn containerProps={{role:"region",tabIndex:0,"aria-label":"择日资料表，可滚动"}} style={tableStyle}>
            <thead><tr style={{ opacity: 0.65 }}><th style={cellB}>位</th><th style={cellB}>座</th><th style={cellB}>星</th><th style={cellB}>说明</th></tr></thead>
            <tbody>{THEMA_MUNDI.map((r: any) => (
              <tr key={r.pos}><td style={cellB}>{r.pos}</td><td style={cellB}>{r.signCn} 15°</td><td style={{ ...cellB, fontWeight: 600 }}>{r.cn}</td><td style={{ ...cellB, textAlign: "left" }}>{r.note}</td></tr>
            ))}</tbody>
          </Table>
          <div style={{ marginTop: 6 }}>{THEMA_MUNDI_ASPECT_LESSONS.map((t: string, i: number) => <div key={i} style={noteStyle}>· {t}</div>)}</div>
          {THEMA_MUNDI_NOTES.map((t: string, i: number) => <div key={`n${i}`} style={noteStyle}>{t}</div>)}
        </div>
      ) : null}
      {tab === "terms" ? (
        <div style={{ overflowX: "auto" }}>
          {[["埃及界（实务主流）", EGYPTIAN_TERMS], ["托勒密界·经典传本", PTOLEMAIC_TERMS], ["托勒密界·校勘本", TETRABIBLOS_TERMS]].map(([title, table]: any) => (
            <div key={title}>
              <div style={{ fontSize: 12.5, fontWeight: 600 }}>{title}</div>
              <Table density="compact" stickyHeader stickyFirstColumn containerProps={{role:"region",tabIndex:0,"aria-label":"择日资料表，可滚动"}} style={tableStyle}>
                <thead><tr style={{ opacity: 0.65 }}><th style={cellB}>座</th>{[1, 2, 3, 4, 5].map((i) => <th key={i} style={cellB}>界{i}</th>)}</tr></thead>
                <tbody>{SIGN_ORDER.map((sg: string) => (
                  <tr key={sg}><td style={{ ...cellB, fontWeight: 600 }}>{SIGNS[sg].cn}</td>
                    {(table[sg] || []).map((seg: any, i: number) => <td key={i} style={cellB}>{short(seg[0])} {seg[1]}–{seg[2]}</td>)}
                  </tr>
                ))}</tbody>
              </Table>
              <div style={{ height: 8 }} />
            </div>
          ))}
          {[["迦勒底界（重构·昼）", CHALDEAN_TERMS_DAY], ["迦勒底界（重构·夜=土水互换）", CHALDEAN_TERMS_NIGHT]].map(([title, table]: any) => (
            <div key={title}>
              <div style={{ fontSize: 12.5, fontWeight: 600 }}>{title}</div>
              <Table density="compact" stickyHeader stickyFirstColumn containerProps={{role:"region",tabIndex:0,"aria-label":"择日资料表，可滚动"}} style={tableStyle}>
                <thead><tr style={{ opacity: 0.65 }}><th style={cellB}>座</th><th style={cellB}>0–8</th><th style={cellB}>8–15</th><th style={cellB}>15–21</th><th style={cellB}>21–26</th><th style={cellB}>26–30</th></tr></thead>
                <tbody>{SIGN_ORDER.map((sg: string, i: number) => (
                  <tr key={sg}><td style={{ ...cellB, fontWeight: 600 }}>{SIGNS[sg].cn}</td>
                    {(table[SIGN_EN[i]] || []).map((seg: any, k: number) => <td key={k} style={cellB}>{short(String(seg[0]).toLowerCase())}</td>)}
                  </tr>
                ))}</tbody>
              </Table>
              <div style={{ height: 8 }} />
            </div>
          ))}
          <div style={noteStyle}>迦勒底界无传世古表，为「口述规则＋三分逻辑」之忠实重构；界不跨座连续。</div>
        </div>
      ) : null}
      {tab === "faces" ? (
        <Table density="compact" stickyHeader stickyFirstColumn containerProps={{role:"region",tabIndex:0,"aria-label":"择日资料表，可滚动"}} style={tableStyle}>
          <thead><tr style={{ opacity: 0.65 }}><th style={cellB}>座</th><th style={cellB}>0–10°</th><th style={cellB}>10–20°</th><th style={cellB}>20–30°</th></tr></thead>
          <tbody>{SIGN_ORDER.map((sg: string) => (
            <tr key={sg}><td style={{ ...cellB, fontWeight: 600 }}>{SIGNS[sg].cn}</td>
              {(FACES[sg] || []).map((p: string, i: number) => <td key={i} style={cellB}>{PLANETS[p] ? PLANETS[p].cn : p}</td>)}
            </tr>
          ))}</tbody>
        </Table>
      ) : null}
      {tab === "hours" ? (
        <div style={{ overflowX: "auto" }}>
          <Table density="compact" stickyHeader stickyFirstColumn containerProps={{role:"region",tabIndex:0,"aria-label":"择日资料表，可滚动"}} style={tableStyle}>
            <thead><tr style={{ opacity: 0.65 }}><th style={cellB}>时</th>{["周日", "周一", "周二", "周三", "周四", "周五", "周六"].map((d) => <th key={d} style={cellB}>{d}</th>)}</tr></thead>
            <tbody>
              {Array.from({ length: 24 }, (_, h) => h + 1).map((h) => (
                <tr key={h} style={h === 1 || h === 13 ? { fontWeight: 700 } : undefined}>
                  <td style={cellB}>{h}{h === 1 ? " " : h === 13 ? " ☾" : ""}</td>
                  {[0, 1, 2, 3, 4, 5, 6].map((wd) => <td key={wd} style={cellB}>{short(hourRuler(wd, h))}</td>)}
                </tr>
              ))}
            </tbody>
          </Table>
          <div style={noteStyle}>第 1 时始于日出、第 13 时始于日落；昼夜各 12 等分为不等时。任一日第 1 时＝值日星，逐时循迦勒底序。</div>
        </div>
      ) : null}
      {tab === "mansions" ? (
        <div style={{ overflowX: "auto" }}>
          <Table density="compact" stickyHeader stickyFirstColumn containerProps={{role:"region",tabIndex:0,"aria-label":"择日资料表，可滚动"}} style={{ ...tableStyle, textAlign: "left" }}>
            <thead><tr style={{ opacity: 0.65 }}><th style={cellB}>#</th><th style={cellB}>名</th><th style={cellB}>性质</th><th style={cellB}>用途</th></tr></thead>
            <tbody>{LUNAR_MANSIONS.map((m: any) => (
              <tr key={m.n} style={m.good === false ? { opacity: 0.75 } : undefined}>
                <td style={cellB}>{m.n}</td><td style={cellB}>{m.name}（{m.alt}）</td><td style={cellB}>{m.nature}</td><td style={cellB}>{m.use}</td>
              </tr>
            ))}</tbody>
          </Table>
        </div>
      ) : null}
      {tab === "behenian" ? (
        <div style={{ overflowX: "auto" }}>
          <Table density="compact" stickyHeader stickyFirstColumn containerProps={{role:"region",tabIndex:0,"aria-label":"择日资料表，可滚动"}} style={{ ...tableStyle, textAlign: "left" }}>
            <thead><tr style={{ opacity: 0.65 }}><th style={cellB}>星</th><th style={cellB}>宝石</th><th style={cellB}>草药</th><th style={cellB}>护符用途</th></tr></thead>
            <tbody>{FIXED_STARS.filter((s: any) => s.behenian).map((s: any) => (
              <tr key={s.name_en}>
                <td style={{ ...cellB, fontWeight: 600 }}>{s.name_cn}{s.royal ? `（四王者·${s.royal.watcher}）` : ""}</td>
                <td style={cellB}>{s.behenian.gem || "待核"}</td><td style={cellB}>{s.behenian.herb || "待核"}</td><td style={cellB}>{s.behenian.use}</td>
              </tr>
            ))}</tbody>
          </Table>
        </div>
      ) : null}
      {tab === "egyptian" ? (
        <div style={{ overflowX: "auto" }}>
          <Table density="compact" stickyHeader stickyFirstColumn containerProps={{role:"region",tabIndex:0,"aria-label":"择日资料表，可滚动"}} style={tableStyle}>
            <thead><tr style={{ opacity: 0.65 }}><th style={cellB}>月</th><th style={cellB}>凶日</th></tr></thead>
            <tbody>{Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <tr key={m}><td style={cellB}>{m} 月</td><td style={cellB}>{(EGYPTIAN_DAYS[m] || []).join("、") || "—"}</td></tr>
            ))}</tbody>
          </Table>
          <div style={noteStyle}>中世纪历书固定年历日（与天象无关），忌开新事、尤忌医疗放血；仅作低权重提醒。</div>
        </div>
      ) : null}
      </ElectionTabs>
    </section>
  );
}

export default ElectionPanel;
