import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { Table as SharedTable } from "@/components/ui/table";
import { CivilPlaceField, CivilTimeGroup, CivilTimeStepper } from "@/components/time/CivilTimeControls";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveMiscSnapshot } from "../../ai/original/misc/save";
import { CityPickerModal } from "../../components/CityPickerModal";
import { XQInput, XQModal, XQSelect, XQSideSection, XQTextArea, XQToastNotice } from "../../components/xq-ui";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import { Input } from "../../components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { archiveRepository } from "../../archive/repository";
import { isMundaneCase } from "../../platform/mundane/mundaneCase";
import { MUNDANE_PAGE_SETTINGS } from "../../platform/mundane/mundanePageSettings";
import { calculateElectionChartForMoment, momentKey, normalizeDateText, normalizeTimeText } from "../../platform/election";
import type { ElectionGeo } from "../../platform/election/electionNative";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { shiftAstroCivilTime, type AstroCivilStep } from "../astroSettings/astroCivilStep";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS } from "../astroSettings/astroOriginalSettingsOptions";
import { useRelativeWheelSettings, toggleRelativeAspectLines } from "../relative/useRelativeWheelSettings";
import { useWheelArt, writeWheelArt, writeRingStyle, WHEEL_ART_OPTIONS } from "../astroSettings/wheelArtStore";
import { AstroWheel } from "../AstroWheel";
import { DivinationGlossary } from "../horary/DivinationGlossary";
import { DivinationTimeField } from "../horary/DivinationTimeField";
import { CustomAyanamsaFields, initialCustomAyanamsa } from "../horary/CustomAyanamsaFields";
import { isSiderealZodiacal } from "../astroSettings/astroCustomAyanamsa";
import { useCompactViewport } from "../../pages/home/useCompactViewport";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import { MundaneCyclesPanel } from "./MundaneCyclesPanel";
import {MundaneCycleTables} from './MundaneCycleTables';
import {buildMundaneCycleRequest,mundaneCycleRequestKey} from '../../platform/mundane/mundaneCycleData';
import {buildMundaneCycleText} from '../../platform/mundane/mundaneCycleText';
import {mundaneCycleSettingsStore,normalizeMundaneCycleSettings,readMundaneCycleYears,subscribeMundaneCycleYears,type MundaneCyclePreferences,type MundaneCycleYears} from '../../platform/mundane/mundaneCycleSettings';
import {loadMundaneCycle} from '../../platform/mundane/mundaneCycleStore';
import {buildMundaneCaseBody,mundaneCycleSourceKey} from '../../ai/mundaneMountComputation';
import {useCalculationVisible,useNativeTable} from '../shared/useNativeTable';
import {invalidateTechniqueSnapshot} from '../../ai/techniqueSnapshots';
import {sourceSignature} from '../../ai/sourceIdentity';
import "../election/ElectionMobile.css";
import { formatCivilDate, parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { stripDivinationClassical, useDivinationClassical } from "../horary/useDivinationClassical";
import {
  AGE_CLAIMS, AGE_CLAIMS_RANGE, AGE_BOUNDARY_METHODS, AGE_SEQUENCE_NOTE, ANGULARITY_ORBS, ARGHA_RULES,
  BARBAULT_SETS, CHOROGRAPHY_DISCLAIMER, COMET_OMEN, CONJUNCTION_LAYERS, ECLIPSE_COLOR_NOTE,
  ECLIPSE_COLOR_OMEN, ECLIPSE_VEDIC_RULES, ELEMENT_CN, GARBHA_CONST, GARBHA_OMENS, GREAT_CONJ_TABLE,
  GREAT_YEAR_CONST, INGRESSES, KP_NOTES, KURMA_DISCLAIMER, KURMA_MODERN,
  MUNDANE_CAPITALS, MUNDANE_HORARY_KINDS, MUNDANE_HOUSE_MEANINGS, MundaneBackendUnavailableError,
  MUNDANE_INGRESS_RULE_CN, MUNDANE_MAIN_PLANET_CN, MUNDANE_ORB_SCHEME_CN, MUNDANE_RULESETS,
  MUNDANE_TYPES, NAKSHATRA_27, NAK_KEYPOINTS, NAVANAYAKA_NOTES, OMEN_STRUCTURE_NOTE, PARALLEL_TRIADS,
  PATTERN_MUNDANE, PLANET_CN, PLANET_CN_V, PLANET_GLYPH, QUADRANT_NATIONS, SAPTA_NADI_COLS,
  SAPTA_NADI_READING, SAROS_LIFECYCLE, SAROS_READING_STEPS, SAROS_TABLE_TODO, SEASON_INGRESS_CN,
  SIGN_KEYS, SIGN_ORDER, SIGNS, SOLUNAR_TYPES, SOLUNAR_WEIGHTS, TIDAL_NOTE, TRANSIT_RULES,
  WEATHER_OMENS, buildMundaneStarPoints, buildSaptaNadi, clampYear, computeAngularity,
  computeConjunctionEras, computeCurrentAge, computeNavanayaka, currentYear, describeChorography,
  describeEclipse, describeEclipseAfflictions, describeIngressSkeleton, describeMundaneChart,
  describeMundaneSyzygy, describeMundaneVictor, describeMundaneWeather, describeQuadrantNations,
  describeSarosFamily, describeSolunar, describeSpecialAxes, describeWarQuestion, describeWeatherQuestion,
  describePriceQuestion, fetchMundaneEvents, fetchPreciseJieqiSeed, garbhaDeliveryDate,
  ingressDurationMonths, ingressGovernance, isDormantChart, kpSubLordAt, mundaneConjunctionIndicator,
  mundaneDistribution, mundaneFactsOf, mundaneFirdaria, mundaneFixedStarHits, mundanePatternMeaning,
  mundaneProfection, munthaSign, nativeRequest, rulerDeathSignature, rulesetConfig, vimshottariFromMoon,
  yearLabel, ymd, chartParamsForAnalysis, ServerRoot, allRegions, regionCandidates, saveUserRegion,
} from "../../platform/mundane/index";

/**
 * 世俗占星（mundane）移动端面板 —— 原版 components/mundane/MundaneMain.js 的移动端呈现层。
 *
 * 铁律执行：
 * - 一切判读值来自 `src/platform/mundane/` 的**原版逐字随包**引擎（金标见
 *   tests/fixtures/mundane-original-source-oracle.json），面板不写死任何判词或数值；
 * - 缺参数（chart / year）一律显式「未取数」，绝不补造；
 * - 原版需本地计算服务的端点（星历事件 / 精确节气 / 木土大合 / Barbault / 食时长 /
 *   太阳返照 / 次限 / 重定位 / 入境求根）经薄适配层转译到本仓 Rust 端点；
 *   非原生环境或未登记端点一律显式「需后端」，不做本地近似冒充。
 */
export interface MundanePanelProps {
  /** 后端 Result 形星盘（也接受 { result: Result } 包装）；缺省即显式未取数。 */
  chart?: any;
  /** 年份（入宫 / 扫描 / 大合相 / 推运目标年）：缺省取当前年。 */
  year?: number;
  /** 时区串（如 '+08:00'）。 */
  zone?: string;
  /** 经度（数值）。 */
  lon?: number;
  /** 纬度（数值）。 */
  lat?: number;
  referenceLayout?: boolean;
  active?: boolean;
}

function coordinateValue(raw: unknown, axis: "lat" | "lon"): number | null {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const match = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(text);
  let result: number;
  if (match) {
    const marker = match[2].toLowerCase(), minute = Number(match[3]), second = Number(match[4] || 0);
    if (!(axis === "lat" ? /[ns]/ : /[ew]/).test(marker) || minute >= 60 || second >= 60) return null;
    result = (Number(match[1]) + minute / 60 + second / 3600) * (marker === "s" || marker === "w" ? -1 : 1);
  } else {
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
    result = Number(text);
  }
  return Number.isFinite(result) && Math.abs(result) <= (axis === "lat" ? 90 : 180) ? result : null;
}

const GOLD = "var(--horosa-gold)";
const MUTED = "var(--horosa-muted)";
const BORDER = "var(--horosa-border, rgba(120,120,120,0.28))";
const DANGER = "var(--horosa-danger)";

const titleStyle: CSSProperties = { fontSize: 13, fontWeight: 700, marginBottom: 6 };
const noteStyle: CSSProperties = { fontSize: 11.5, color: MUTED, lineHeight: 1.6 };
const rowStyle: CSSProperties = { fontSize: 12.5, lineHeight: 1.75 };
const btnStyle: CSSProperties = {
  fontSize: 12, padding: "3px 10px", borderRadius: 8, cursor: "pointer",
  border: `1px solid ${BORDER}`, background: "transparent", color: "inherit",
};
const inputStyle: CSSProperties = {
  fontSize: 12.5, padding: "3px 6px", borderRadius: 6, border: `1px solid ${BORDER}`,
  background: "transparent", color: "inherit",
};

const BE_HINT = "本地计算服务暂未返回结果，请稍后重试。";

function Missing({ what }: { what: string }) {
  return <div className="mundane-missing" style={{ ...noteStyle, padding: "2px 0" }}>未取数：{what}</div>;
}

function Block({ title, extra, children }: { title: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <SharedCard as="section" size="sm" className={`${INFO_CARD} mundane-block mb-2.5 gap-1.5`}>
      <SectionHeader title={title} action={extra} />
      {children}
    </SharedCard>
  );
}

/** 从 props.chart 规整出原版 Result 形对象；只搬运，不补造字段。 */
function mundaneValueOf(chart: any): any {
  if (!chart || typeof chart !== "object") return null;
  const inner = chart.result;
  if (inner && typeof inner === "object" && inner.chart) return inner;
  if (chart.chart) return chart;
  return null;
}

function readMundaneCaseSeed(chart: any) {
  if (!isMundaneCase(chart)) return null;
  const result = mundaneValueOf(chart), params = chart?.params || {};
  const date = normalizeDateText(String(params.date || "")), time = normalizeTimeText(String(params.time || ""));
  const zone = String(params.zone || ""), lat = String(params.lat ?? params.latitude ?? ""), lon = String(params.lon ?? params.longitude ?? "");
  if (!result || !momentKey(date, time) || !/^[+-]\d{2}:\d{2}$/.test(zone) || coordinateValue(lat, "lat") === null || coordinateValue(lon, "lon") === null) return null;
  const extra = chart.settings?.extra && typeof chart.settings.extra === "object" && !Array.isArray(chart.settings.extra) ? chart.settings.extra : {};
  return { result: { ...result, params: { ...stripDivinationClassical(result.params), ...params } }, params, date, time, zone, lat, lon, extra };
}

// Identify the calculation frame independently of any fields omitted by the service response.
function mundaneFrameKey(geo: Pick<ElectionGeo, "hsys" | "zodiacal" | "siderealAyanamsa" | "tradition" | "userAyanT0" | "userAyanDeg" | "backendOverrides">): string {
  const zodiacal = geo.zodiacal ?? 0;
  const ayanamsa = zodiacal === 1 ? geo.siderealAyanamsa || "" : "";
  return JSON.stringify([geo.hsys ?? 0, zodiacal, ayanamsa, geo.tradition ?? 1,
    ayanamsa === "user" ? geo.userAyanT0 ?? null : null, ayanamsa === "user" ? geo.userAyanDeg ?? null : null, geo.backendOverrides || {}]);
}

const caseYear = (value: unknown, fallback: number) => Number.isInteger(value) && Number(value) >= -3000 && Number(value) <= 3000 ? Number(value) : fallback;

type Tab = { key: string; label: string };

function tabListOf(type: string): Tab[] {
  if (type === "cycles") {
    return [{ key: "cycles", label: "木土纪元" }, { key: "barbault", label: "Barbault" }, { key: "greatyear", label: "大年时代" },{key:'cycletables',label:'周期表'}];
  }
  if (type === "solunar") {
    return [{ key: "overview", label: "概览" }, { key: "angularity", label: "角化" }, { key: "judge", label: "判读" }, { key: "stars", label: "恒星" }];
  }
  if (type === "vedicmundane") {
    return [
      { key: "overview", label: "年度盘" }, { key: "navanayaka", label: "九主" }, { key: "dasha", label: "大运" },
      { key: "kp", label: "KP" }, { key: "weather", label: "天气农业" }, { key: "transit", label: "过境分野" },
    ];
  }
  if (type === "mundanehorary") {
    return [{ key: "question", label: "问判" }, { key: "judge", label: "判读" }, { key: "stars", label: "恒星" }];
  }
  const tabs: Tab[] = [{ key: "overview", label: "概览" }, { key: "judge", label: "判读" }, { key: "stars", label: "恒星" }];
  if (type === "ingress" || type === "region") tabs.push({ key: "choro", label: "分野" });
  if (type === "region") tabs.push({ key: "prog", label: "推运" });
  return tabs;
}

const signCnOf = (key: string) => ((SIGNS as any)[key] || {}).cn || key;
const glyphOf = (key: string) => (PLANET_GLYPH as any)[key] || "";
const pcn = (key: string) => (PLANET_CN as any)[String(key || "").toLowerCase()] || key;
const pcnV = (key: string) => (PLANET_CN_V as any)[String(key || "").toLowerCase()] || key;

/** 上升座 → 年主星（与原版组件 ascRuler 同源：同一 buildFacts + SIGNS 口径）。 */
function ascendingRulerOf(result: any): any {
  try {
    const facts = mundaneFactsOf(result);
    if (!facts || !facts.meta) return null;
    const key = facts.meta.ascSign
      || (facts.meta.ascLon != null ? SIGN_KEYS[Math.floor((((facts.meta.ascLon % 360) + 360) % 360) / 30)] : null);
    const sign = key ? (SIGNS as any)[key] : null;
    if (!sign) return null;
    return {
      signKey: key, signCn: sign.cn, modality: sign.modality,
      rulerKey: sign.domicile, rulerCn: (MUNDANE_MAIN_PLANET_CN as any)[sign.domicile] || sign.domicile,
    };
  } catch {
    return null;
  }
}

/** 后端任务的统一状态：任何失败都落到 err（面板据此显式提示，绝不用本地近似顶替）。 */
function useBackendTask<T>() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [data, setData] = useState<T | null>(null);
  const sequence = useRef(0);
  const run = useCallback(async (job: (isCurrent: () => boolean) => Promise<T>) => {
    const token = ++sequence.current;
    setBusy(true); setErr(""); setData(null);
    try {
      const next = await job(() => token === sequence.current);
      if (token === sequence.current) setData(next);
    } catch (error: any) {
      if (token === sequence.current) {
        setData(null);
        setErr(error instanceof MundaneBackendUnavailableError ? BE_HINT : String((error && error.message) || error));
      }
    } finally {
      if (token === sequence.current) setBusy(false);
    }
  }, []);
  const invalidate = useCallback(() => { sequence.current++; setBusy(false); setData(null); setErr(""); }, []);
  useEffect(() => () => { sequence.current++; }, []);
  return { busy, err, data, run, invalidate };
}

export function MundanePanel(props: MundanePanelProps) {
  const { chart, year, zone, lon, lat, referenceLayout = false, active = true } = props;
  const phone = useCompactViewport("(max-width: 767px)");
  const parentVisible = useContext(TechniqueVisibility);
  const calculationVisible=useCalculationVisible(active);
  const cycleSettingsKey=useSyncExternalStore(mundaneCycleSettingsStore.subscribe,mundaneCycleSettingsStore.serialized,mundaneCycleSettingsStore.serialized);
  const [caseSeed] = useState(() => referenceLayout ? readMundaneCaseSeed(chart) : null);
  const [caseCycleSettings,setCaseCycleSettings]=useState<MundaneCyclePreferences|null>(()=>caseSeed?.extra.cycleSettings?normalizeMundaneCycleSettings(caseSeed.extra.cycleSettings):null);
  const cycleSettings=useMemo(()=>caseCycleSettings??JSON.parse(cycleSettingsKey),[caseCycleSettings,cycleSettingsKey]);
  const [caseCycleYears,setCaseCycleYears]=useState<Record<string,MundaneCycleYears>|null>(()=>{
    if(!caseSeed?.extra.cycleSettings)return null;
    try{return {[mundaneCycleSourceKey(caseSeed.params)]:caseSeed.extra.cycleYears??{}};}catch{return {};}
  });
  const classical = useDivinationClassical(caseSeed?.params ?? chart?.params);
  const [savedSettings] = useState(() => referenceLayout && !caseSeed ? MUNDANE_PAGE_SETTINGS.load() : MUNDANE_PAGE_SETTINGS.defaults());
  const [initialNow] = useState(() => {
    if (!referenceLayout) return { date: "", time: "" };
    if (caseSeed) return { date: caseSeed.date, time: caseSeed.time };
    try { return chartZoneCurrentCivil(new Date(), String(zone || chart?.params?.zone || "")); }
    catch { return { date: "", time: "" }; }
  });
  const [eventDate, setEventDate] = useState(initialNow.date);
  const [eventTime, setEventTime] = useState(initialNow.time);
  const [eventZone, setEventZone] = useState(() => caseSeed?.zone ?? String(zone ?? chart?.params?.zone ?? ""));
  const [eventLat, setEventLat] = useState(() => caseSeed?.lat ?? String(lat ?? chart?.params?.latitude ?? chart?.params?.lat ?? ""));
  const [eventLon, setEventLon] = useState(() => caseSeed?.lon ?? String(lon ?? chart?.params?.longitude ?? chart?.params?.lon ?? ""));
  const [eventGpsLat, setEventGpsLat] = useState<number | null>(() => coordinateValue(caseSeed?.params?.gpsLat ?? caseSeed?.lat ?? chart?.params?.gpsLat ?? lat ?? chart?.params?.latitude ?? chart?.params?.lat, "lat"));
  const [eventGpsLon, setEventGpsLon] = useState<number | null>(() => coordinateValue(caseSeed?.params?.gpsLon ?? caseSeed?.lon ?? chart?.params?.gpsLon ?? lon ?? chart?.params?.longitude ?? chart?.params?.lon, "lon"));
  const [cityName, setCityName] = useState(() => String(chart?.params?.cityName || chart?.params?.place || ""));
  const [eventResult, setEventResult] = useState<any | null>(() => caseSeed?.result || null);
  const [eventBusy, setEventBusy] = useState(false);
  const [eventError, setEventError] = useState("");
  const [eventYear, setEventYear] = useState(() => caseYear(caseSeed?.extra.eventYear, clampYear(Number(initialNow.date.slice(0, 4)) || currentYear(), currentYear())));
  const [solunarYear, setSolunarYear] = useState(() => caseYear(caseSeed?.extra.solunarYear, eventYear));
  const [vedicYear, setVedicYear] = useState(() => caseYear(caseSeed?.extra.vedicYear, eventYear));
  const [ingressTerm, setIngressTerm] = useState(() => INGRESSES.some((item: any) => item.term === caseSeed?.extra.ingressTerm) ? caseSeed!.extra.ingressTerm : "春分");
  const [ingressMoment, setIngressMoment] = useState(() => typeof caseSeed?.extra.ingressMoment === "string" && caseSeed.extra.ingressMoment.replace("T", " ").replace(/\//g, "-") === `${caseSeed.date} ${caseSeed.time}` ? caseSeed.extra.ingressMoment : "");
  const [houseSystem, setHouseSystem] = useState(() => ASTRO_FULL_HOUSE_SYSTEMS.some(item => item.value === caseSeed?.params.hsys) ? caseSeed!.params.hsys : savedSettings.hsys);
  const [zodiacal, setZodiacal] = useState(() => caseSeed ? isSiderealZodiacal(caseSeed.params.zodiacal) ? 1 : 0 : savedSettings.zodiacal);
  const [ayanamsa, setAyanamsa] = useState(() => ASTRO_SIDEREAL_AYANAMSA_OPTIONS.some(item => item.value === caseSeed?.params.siderealAyanamsa) ? caseSeed!.params.siderealAyanamsa : savedSettings.siderealAyanamsa || "lahiri");
  const [customAyanamsa, setCustomAyanamsa] = useState(() => initialCustomAyanamsa(caseSeed?.params ?? chart?.params, Boolean(caseSeed)));
  const [tradition, setTradition] = useState(() => caseSeed?.params.tradition === 0 ? 0 : 1);
  const tropicalBackup = useRef<{ hsys: number; ayanamsa: string; tradition: number } | null>(null);
  const [step, setStep] = useState<AstroCivilStep>("4m");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [caseOpen, setCaseOpen] = useState(false);
  const [caseName, setCaseName] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);
  const [caseError, setCaseError] = useState("");
  const [caseMessage, setCaseMessage] = useState("");
  const eventSequence = useRef(0);
  const loadedEvent = useRef<{ moment: string; zone: string; lat: string; lon: string; frame: string } | null>(caseSeed ? {
    moment: momentKey(caseSeed.date, caseSeed.time)!, zone: caseSeed.zone, lat: caseSeed.lat, lon: caseSeed.lon,
    frame: mundaneFrameKey({ hsys: houseSystem, zodiacal, siderealAyanamsa: ayanamsa, tradition, ...customAyanamsa, backendOverrides: classical.backendOverrides }),
  } : null);
  const wheelSettings = useRelativeWheelSettings();
  const wheelArt = useWheelArt();
  const value = useMemo(() => {
    if (!referenceLayout) return mundaneValueOf(chart);
    const frame = mundaneFrameKey({ hsys: houseSystem, zodiacal, siderealAyanamsa: ayanamsa, tradition, ...customAyanamsa, backendOverrides: classical.backendOverrides });
    return loadedEvent.current?.frame === frame ? eventResult : null;
  }, [chart, eventResult, referenceLayout, houseSystem, zodiacal, ayanamsa, tradition, customAyanamsa, classical.backendOverrides]);
  const zoneUse = referenceLayout ? eventZone : zone || (value && value.params && value.params.zone) || "+08:00";
  const facts = useMemo(() => {
    if (!value) return null;
    try { return mundaneFactsOf(value); } catch { return null; }
  }, [value]);

  const [type, setType] = useState(() => MUNDANE_TYPES.some((item: any) => item.key === caseSeed?.extra.type) ? caseSeed!.extra.type : "ingress");
  const yearNow = useMemo(() => clampYear(referenceLayout ? (type === "solunar" ? solunarYear : type === "vedicmundane" ? vedicYear : eventYear) : year != null ? year : currentYear(), currentYear()), [year, referenceLayout, eventYear, solunarYear, vedicYear, type]);
  const [tab, setTab] = useState(() => typeof caseSeed?.extra.tab === "string" ? caseSeed.extra.tab : "overview");
  const tabs = useMemo(() => tabListOf(type), [type]);
  const activeTab = tabs.some((t) => t.key === tab) ? tab : tabs[0].key;

  const [rulesetKey, setRulesetKey] = useState(() => MUNDANE_RULESETS.some((item: any) => item.key === caseSeed?.extra.rulesetKey) ? caseSeed!.extra.rulesetKey : savedSettings.mundaneRuleset);
  const cfg = useMemo(() => rulesetConfig(rulesetKey), [rulesetKey]);
  const [orbScheme, setOrbScheme] = useState(() => ["auto", "moiety", "by_aspect"].includes(caseSeed?.extra.orbScheme) ? caseSeed!.extra.orbScheme : savedSettings.mundaneOrbScheme);
  const [ingressRule, setIngressRule] = useState(() => ["auto", "quarterly", "aries_annual", "capricorn_year"].includes(caseSeed?.extra.ingressRule) ? caseSeed!.extra.ingressRule : savedSettings.mundaneIngressRule);
  const [solunarTypeKey, setSolunarTypeKey] = useState(() => SOLUNAR_TYPES.some((item: any) => item.key === caseSeed?.extra.solunarTypeKey) ? caseSeed!.extra.solunarTypeKey : "capsolar");
  const [solunarWeights, setSolunarWeights] = useState(() => Object.keys(SOLUNAR_WEIGHTS).includes(caseSeed?.extra.solunarWeights) ? caseSeed!.extra.solunarWeights : savedSettings.solunarWeights);
  const [solunarOrb, setSolunarOrb] = useState(() => ANGULARITY_ORBS.some((item: any) => item.orb === caseSeed?.extra.solunarOrb) ? caseSeed!.extra.solunarOrb : savedSettings.solunarOrb);
  const [vedicYearLen, setVedicYearLen] = useState(() => [360, 365.2425].includes(caseSeed?.extra.vedicYearLen) ? caseSeed!.extra.vedicYearLen : savedSettings.vedicDashaYearLen);
  const [mhKind, setMhKind] = useState(() => MUNDANE_HORARY_KINDS.some((item: any) => item.key === caseSeed?.extra.mhKind) ? caseSeed!.extra.mhKind : "war");
  const [foundingYear, setFoundingYear] = useState<number | null>(() => Number.isInteger(caseSeed?.extra.foundingYear) ? caseYear(caseSeed!.extra.foundingYear, eventYear) : null);
  const [regionTargetYear, setRegionTargetYear] = useState(() => caseYear(caseSeed?.extra.regionTargetYear, eventYear));
  const [regions, setRegions] = useState<Record<string, any>>(() => {
    const list = allRegions(), key = caseSeed?.extra.regionKey, rec = caseSeed?.extra.regionRecord;
    if (typeof key === "string" && key && !list[key] && rec && typeof rec === "object") list[key] = rec;
    return list;
  });
  const [regionKey, setRegionKey] = useState(() => typeof caseSeed?.extra.regionKey === "string" ? caseSeed.extra.regionKey : "");
  const [regionCandidate, setRegionCandidate] = useState(() => typeof caseSeed?.extra.regionCandidate === "string" ? caseSeed.extra.regionCandidate : "");
  const [regionAddOpen, setRegionAddOpen] = useState(false);
  const [regionName, setRegionName] = useState("");
  const [regionError, setRegionError] = useState("");
  const [rectYearPick, setRectYearPick] = useState(currentYear());
  const [rectYears, setRectYears] = useState<number[]>([]);
  const [relocCity, setRelocCity] = useState("");
  const [garbhaDate, setGarbhaDate] = useState(() => typeof caseSeed?.extra.garbhaDate === "string" ? caseSeed.extra.garbhaDate : "");
  const [selectedMoment, setSelectedMoment] = useState(() => typeof caseSeed?.extra.selectedMoment === "string" ? caseSeed.extra.selectedMoment : "");
  const [sarosFirstDate, setSarosFirstDate] = useState(() => typeof caseSeed?.extra.sarosFirstDate === "string" && parseCivilInputDate(caseSeed.extra.sarosFirstDate) ? caseSeed.extra.sarosFirstDate : "");
  const [sarosError, setSarosError] = useState("");

  const scan = useBackendTask<any[]>();
  const seasonal = useBackendTask<Record<string, any>>();
  const eclipseDetail = useBackendTask<any>();
  const greatConj = useBackendTask<any[]>();
  const barbault = useBackendTask<any>();
  const ingressRoot = useBackendTask<{ moment: string }>();
  const navanayaka = useBackendTask<any>();
  const solarReturn = useBackendTask<any>();
  const secondary = useBackendTask<any>();
  const relocated = useBackendTask<any>();
  const rectification = useBackendTask<Array<{ year: number; asc: number; hits: string[] }>>();
  const patterns = useBackendTask<any>();
  const patternsChartRef = useRef<any>(null);

  useEffect(() => {
    if (referenceLayout) { patternsChartRef.current = null; patterns.invalidate(); }
  }, [referenceLayout, value, patterns.invalidate]);

  useEffect(() => {
    rectification.invalidate();
    relocated.invalidate();
    setRelocCity("");
  }, [type, value, eventDate, eventTime, eventZone, eventLat, eventLon, houseSystem, zodiacal, ayanamsa, rectYears, rectification.invalidate, relocated.invalidate]);

  const previousType = useRef(type);
  useEffect(() => {
    if (previousType.current !== type) {
      previousType.current = type; setSelectedMoment(""); eclipseDetail.invalidate();
    }
  }, [type, eclipseDetail.invalidate]);

  const geo = useMemo(() => ({
    zone: zoneUse,
    lon: referenceLayout ? eventLon : (value && value.params && value.params.lon) ?? (lon != null ? lon : null),
    lat: referenceLayout ? eventLat : (value && value.params && value.params.lat) ?? (lat != null ? lat : null),
    gpsLon: referenceLayout ? eventGpsLon ?? undefined : (value && value.params && value.params.gpsLon != null) ? value.params.gpsLon : (lon != null ? lon : 0),
    gpsLat: referenceLayout ? eventGpsLat ?? undefined : (value && value.params && value.params.gpsLat != null) ? value.params.gpsLat : (lat != null ? lat : 0),
    ...(referenceLayout ? { hsys: houseSystem, zodiacal, siderealAyanamsa: zodiacal ? ayanamsa : "", ...customAyanamsa, tradition, backendOverrides: classical.backendOverrides } : {}),
  }), [value, zoneUse, lon, lat, referenceLayout, eventLon, eventLat, eventGpsLon, eventGpsLat, houseSystem, zodiacal, ayanamsa, customAyanamsa, tradition, classical.backendOverrides]);
  const overridesKey = JSON.stringify(classical.backendOverrides);
  const observedOverridesKey = useRef(overridesKey);
  const needsGeo = geo.lon == null || geo.lat == null || String(geo.lon).trim() === "" || String(geo.lat).trim() === "";

  const loadEventMoment = useCallback(async (moment: string, nextGeo: ElectionGeo = geo as ElectionGeo, existingToken?: number, syncInput = false): Promise<boolean> => {
    if (referenceLayout) { patternsChartRef.current = null; patterns.invalidate(); eclipseDetail.invalidate(); }
    if (existingToken === undefined) ingressRoot.invalidate();
    const token = existingToken ?? ++eventSequence.current;
    const [rawDate, rawTime] = String(moment || "").trim().split(/[ T]/);
    const date = normalizeDateText(rawDate || ""), time = normalizeTimeText(rawTime || "");
    if (!momentKey(date, time) || !/^[+-]\d{2}:\d{2}$/.test(String(nextGeo.zone || "")) || !String(nextGeo.lat ?? "").trim() || !String(nextGeo.lon ?? "").trim()) {
      if (token === eventSequence.current) { setEventBusy(false); setEventError("请选择有效的时刻、时区和经纬度。"); }
      return false;
    }
    if (referenceLayout) setSelectedMoment((previous: string) => {
      const [previousDate, previousTime] = previous.split(/[ T]/);
      return momentKey(previousDate || "", previousTime || "") === momentKey(date, time) ? previous : "";
    });
    setEventBusy(true); setEventError("");
    try {
      const result = await calculateElectionChartForMoment(date, time, nextGeo, "世俗盘");
      if (token !== eventSequence.current) return false;
      loadedEvent.current = { moment: momentKey(date, time)!, zone: String(nextGeo.zone), lat: String(nextGeo.lat), lon: String(nextGeo.lon), frame: mundaneFrameKey(nextGeo) };
      setEventResult(result); setIngressMoment("");
      if (syncInput) { setEventDate(date); setEventTime(time); }
      return true;
    } catch (reason) {
      if (token === eventSequence.current) { loadedEvent.current = null; setEventResult(null); setEventError(reason instanceof Error ? reason.message : String(reason)); }
      return false;
    } finally { if (token === eventSequence.current) setEventBusy(false); }
  }, [geo, ingressRoot.invalidate, patterns.invalidate, eclipseDetail.invalidate, referenceLayout]);
  useEffect(() => {
    if (referenceLayout && !eventResult) void loadEventMoment(`${eventDate} ${eventTime}`);
    else if (referenceLayout) setEventBusy(false);
    return () => { eventSequence.current++; };
    // Fast Refresh re-runs effects while retaining state; never replace an existing chart with the initial time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (observedOverridesKey.current === overridesKey) return;
    observedOverridesKey.current = overridesKey;
    if (!referenceLayout) return;
    // Derived rows must not survive a change of the calculation frame.
    scan.invalidate(); seasonal.invalidate(); eclipseDetail.invalidate(); ingressRoot.invalidate();
    greatConj.invalidate(); barbault.invalidate(); navanayaka.invalidate(); solarReturn.invalidate();
    secondary.invalidate(); relocated.invalidate(); rectification.invalidate(); patterns.invalidate();
    patternsChartRef.current = null; setSelectedMoment(""); setIngressMoment("");
    setEventResult(null);
    void loadEventMoment(`${eventDate} ${eventTime}`);
  }, [overridesKey, referenceLayout, eventDate, eventTime, loadEventMoment,
    scan.invalidate, seasonal.invalidate, eclipseDetail.invalidate, ingressRoot.invalidate, greatConj.invalidate,
    barbault.invalidate, navanayaka.invalidate, solarReturn.invalidate, secondary.invalidate, relocated.invalidate,
    rectification.invalidate, patterns.invalidate]);
  useEffect(() => { scan.invalidate(); seasonal.invalidate(); }, [type, yearNow, geo.zone, geo.lat, geo.lon, overridesKey, scan.invalidate, seasonal.invalidate]);
  const cancelPendingEvent = () => { eventSequence.current++; ingressRoot.invalidate(); setEventBusy(false); setIngressMoment(""); };
  const changeEventMoment = (next: { date: string; time: string }) => {
    setEventDate(next.date); setEventTime(next.time); void loadEventMoment(`${next.date} ${next.time}`);
  };
  const castIngress = async () => {
    const token = ++eventSequence.current;
    const term = ingressTerm;
    const backup = zodiacal === 1 ? tropicalBackup.current : null;
    const nextGeo = backup ? { ...geo, zodiacal: 0, siderealAyanamsa: "", hsys: backup.hsys, tradition: backup.tradition } : geo;
    ingressRoot.invalidate(); patternsChartRef.current = null; patterns.invalidate(); setEventBusy(true); setEventError("");
    try {
      const seed = await fetchPreciseJieqiSeed({ year: yearNow, zone: geo.zone, lat: "23n26", gpsLat: 23.43, lon: geo.lon, gpsLon: geo.gpsLon, timeAlg: 0, jieqis: [term] });
      if (token !== eventSequence.current) return;
      const moment = seed?.[term]?.time;
      if (!moment) throw new Error("未取到入宫时刻。");
      if (await loadEventMoment(moment, nextGeo as ElectionGeo, token, true)) {
        if (backup) { setZodiacal(0); setHouseSystem(backup.hsys); setAyanamsa(backup.ayanamsa); setTradition(backup.tradition); }
        setIngressMoment(moment);
      }
    } catch (reason) {
      if (token === eventSequence.current) { setEventBusy(false); setEventError(reason instanceof Error ? reason.message : String(reason)); }
    }
  };

  const applyRegion = (key: string, candidateKey?: string) => {
    const rec = regions[key];
    if (!rec) return;
    const candidates = regionCandidates(key) || [];
    const candidate = candidates.find((item: any) => item.key === candidateKey) || candidates[0];
    const selectedTime = candidate?.time || rec.time || "12:00:00";
    const nextGeo = { ...geo, zone: rec.zone, lat: rec.lat, lon: rec.lon, gpsLat: rec.gpsLat, gpsLon: rec.gpsLon } as ElectionGeo;
    setRegionKey(key); setRegionCandidate(candidate?.key || ""); setRegionError("");
    setFoundingYear(null); solarReturn.invalidate(); secondary.invalidate();
    setEventZone(String(rec.zone)); setEventLat(String(rec.lat)); setEventLon(String(rec.lon));
    setEventGpsLat(coordinateValue(rec.gpsLat ?? rec.lat, "lat")); setEventGpsLon(coordinateValue(rec.gpsLon ?? rec.lon, "lon")); setCityName(String(rec.cn || ""));
    void loadEventMoment(`${rec.date} ${selectedTime}`, nextGeo, undefined, true).then(ok => {
      if (ok) { const year = Number(String(rec.date).match(/^-?\d+/)?.[0]); setFoundingYear(Number.isFinite(year) && year !== 0 ? year : null); }
    });
  };
  const castCycleEvent = (row: { year: number; month: number; day: number; hour: number }) => {
    const hours = Math.floor(row.hour), minutes = Math.floor((row.hour - hours) * 60);
    const seconds = Math.max(0, Math.min(59, Math.floor(((row.hour - hours) * 60 - minutes) * 60)));
    const time = [hours, minutes, seconds].map(n => String(n).padStart(2, "0")).join(":");
    const moment = `${formatCivilDate(row.year, row.month, row.day)} ${time}`;
    const nextGeo = { ...geo, zone: "+00:00" } as ElectionGeo;
    setEventZone("+00:00"); setType("region"); setTab("judge"); setRegionKey(""); setRegionCandidate("");
    setFoundingYear(row.year); setRegionTargetYear(currentYear());
    void loadEventMoment(moment, nextGeo, undefined, true);
  };
  const applyCapital = (name: string) => {
    const capital = MUNDANE_CAPITALS.find((item: any) => item.cn === name);
    if (!capital) return;
    const nextGeo = { ...geo, lat: capital.lat, lon: capital.lon, gpsLat: capital.gpsLat, gpsLon: capital.gpsLon } as ElectionGeo;
    setEventLat(capital.lat); setEventLon(capital.lon); setEventGpsLat(capital.gpsLat); setEventGpsLon(capital.gpsLon); setCityName(capital.cn);
    if (!regionName.trim()) setRegionName(capital.cn);
    void loadEventMoment(`${eventDate} ${eventTime}`, nextGeo);
  };
  const saveCurrentRegion = () => {
    const name = regionName.trim();
    if (!name || [...name].length > 80) { setRegionError("请填写 1 至 80 字的地区或事件名称。"); return; }
    const loaded = loadedEvent.current, date = normalizeDateText(eventDate), time = normalizeTimeText(eventTime);
    const latValue = coordinateValue(eventLat, "lat"), lonValue = coordinateValue(eventLon, "lon");
    if (!currentEventMatchesInput() || !loaded || loaded.moment !== momentKey(date, time) || loaded.zone !== eventZone || loaded.lat !== eventLat || loaded.lon !== eventLon || latValue === null || lonValue === null) {
      setRegionError("请先按当前时间和地点起盘，再保存地区盘。"); return;
    }
    const baseKey = `user_${name}_${date}`.replace(/\s+/g, "");
    let key = baseKey, i = 2;
    const current = allRegions();
    while (current[key]) key = `${baseKey}_${i++}`;
    const rec = { cn: name, date, time, zone: eventZone, lon: eventLon, lat: eventLat, gpsLon: eventGpsLon ?? lonValue, gpsLat: eventGpsLat ?? latValue, note: "用户自定义" };
    saveUserRegion(key, rec);
    const persisted = allRegions();
    if (JSON.stringify(persisted[key]) !== JSON.stringify(rec)) { setRegionError("保存失败，请检查浏览器存储空间或权限。"); return; }
    setRegions(persisted); setRegionKey(key); setRegionCandidate(""); setRegionError(""); setRegionName(""); setRegionAddOpen(false);
    const year = Number(date.match(/^-?\d+/)?.[0]); setFoundingYear(Number.isFinite(year) && year !== 0 ? year : null);
    solarReturn.invalidate(); secondary.invalidate();
  };

  // 保留旧版面板的自动分析；参考布局由用户在判读页主动触发。
  const patternsKeyRef = useRef<string>("");
  useEffect(() => {
    if (referenceLayout || activeTab !== "judge" || !value) return;
    const params = chartParamsForAnalysis(value, { zone: zoneUse, lat: lat ?? undefined, lon: lon ?? undefined });
    if (!params) return;
    const key = JSON.stringify(params);
    if (patternsKeyRef.current === key) return;
    patternsKeyRef.current = key; // 记下已试过（含失败），不无限重试
    void patterns.run(async () => {
      const res = await nativeRequest(`${ServerRoot}/astroextra/analysis`, { body: JSON.stringify(params) });
      const r = (res as any)?.Result ?? res;
      if (!r || !Array.isArray(r.patterns)) throw new Error(BE_HINT);
      return r;
    });
  }, [referenceLayout, activeTab, value, zoneUse, lat, lon, patterns.run]);

  const runScan = useCallback(() => {
    const kind = (type === "solecl" || type === "lunecl") ? "eclipses" : "lunations";
    void scan.run(async () => {
      const res = await fetchMundaneEvents({
        startDate: ymd(yearNow, 1, 1), endDate: ymd(yearNow, 12, 31), zone: geo.zone,
        lat: geo.lat, lon: geo.lon, gpsLat: geo.gpsLat, gpsLon: geo.gpsLon, kinds: [kind],
      } as any);
      if (res.err) throw new Error(BE_HINT);
      if (type === "newmoon") return (res.lunations || []).filter((l: any) => l.phase === "New Moon");
      if (type === "fullmoon") return (res.lunations || []).filter((l: any) => l.phase === "Full Moon");
      if (type === "solecl") return (res.eclipses || []).filter((e: any) => e.kind === "solar");
      return (res.eclipses || []).filter((e: any) => e.kind === "lunar");
    });
  }, [scan, type, yearNow, geo]);

  const selectScanRow = (row: any) => {
    const moment = String(row.localTime || "");
    if (referenceLayout) {
      setSelectedMoment("");
      void loadEventMoment(moment, geo as ElectionGeo, undefined, true).then(ok => { if (ok) setSelectedMoment(moment); });
    } else setSelectedMoment(moment);
    if (type === "solecl" || type === "lunecl") {
      void eclipseDetail.run(async () => {
        const [date, time] = moment.split(/[ T]/);
        const res = await nativeRequest("/astroextra/eclipsedetail", {
          body: JSON.stringify({ date, time: time || "00:00:00", zone: geo.zone, eclipseKind: row.kind }),
        });
        const result = (res as any)?.Result ?? res;
        if (!result || result.err || result.durationHours == null) throw new Error(BE_HINT);
        return result;
      });
    }
  };

  const scanEventName = type === "newmoon" ? "新月" : type === "fullmoon" ? "满月" : "食相";
  const scanEventList = () => {
    if (scan.err) return <div role="alert" style={{ ...noteStyle, color: DANGER }}>事件扫描失败：{scan.err}</div>;
    if (!scan.data) return <div style={noteStyle}>点「扫描」列出该年事件，再点选某条按精确时刻起盘。</div>;
    if (!scan.data.length) return <div style={noteStyle}>{`该年无${scanEventName}。`}</div>;
    return <SharedTable density="compact" aria-label={`${yearNow} 年${scanEventName}事件表`} className="mundane-event-list"><tbody>
      {scan.data.map((row: any, i: number) => <tr key={`${row.localTime}-${i}`}><td>
        <ShadcnButton size="sm" aria-pressed={selectedMoment === String(row.localTime || "")} onClick={() => selectScanRow(row)} variant="outline" type="button">
          <span>{row.localTime}</span><span>{`${row.sign ? signCnOf(row.sign) : "—"}${row.eclipseType ? ` · ${row.eclipseType}` : ""}`}</span>
        </ShadcnButton>
      </td></tr>)}
    </tbody></SharedTable>;
  };

  const runSeasonal = useCallback(() => {
    void seasonal.run(async () => {
      const seed = await fetchPreciseJieqiSeed({ year: yearNow, zone: geo.zone, jieqis: INGRESSES.map((i: any) => i.term) });
      if (!seed) throw new Error(BE_HINT);
      return seed;
    });
  }, [seasonal, yearNow, geo.zone]);

  const runGreatConj = useCallback(() => {
    void greatConj.run(async () => {
      const res = await nativeRequest("/astroextra/greatconj", { body: JSON.stringify({ startYear: 1600, endYear: 2100 }) });
      const r = (res as any)?.Result ?? res;
      const list = r?.conjunctions ?? (Array.isArray(r) ? r : []);
      if (!list.length) throw new Error(BE_HINT);
      return list;
    });
  }, [greatConj]);

  const runBarbault = useCallback(() => {
    void barbault.run(async () => {
      const res = await nativeRequest("/astroextra/barbault", {
        body: JSON.stringify({ startYear: 1900, endYear: 2050, stepMonths: 3, planets: BARBAULT_SETS[0].planets }),
      });
      const r = (res as any)?.Result ?? res;
      if (!r || !Array.isArray(r.points) || !r.points.length) throw new Error(BE_HINT);
      return r;
    });
  }, [barbault]);

  const runIngressRoot = useCallback((eventKey: string, kind: "solunar" | "vedic") => {
    const token = referenceLayout ? ++eventSequence.current : 0;
    if (referenceLayout) { patternsChartRef.current = null; patterns.invalidate(); setEventBusy(true); setEventError(""); setIngressMoment(""); }
    void ingressRoot.run(async () => {
      try {
        if (needsGeo) throw new Error("未取数：入境求根需要真实经纬度");
        const mod: any = await import("../../platform/mundane/index");
        const fields = { zone: geo.zone, lat: geo.lat, lon: geo.lon, gpsLat: geo.gpsLat, gpsLon: geo.gpsLon };
        const r = kind === "solunar"
          ? await mod.solveSiderealIngress(solunarTypeKey, yearNow, fields)
          : await mod.solveVedicSolarIngress(eventKey || "ingress_0", yearNow, fields);
        if (!r || !r.moment) throw new Error(BE_HINT);
        if (referenceLayout && token === eventSequence.current) {
          const nextAyanamsa = kind === "solunar" ? "fagan_bradley" : "lahiri";
          const nextHouse = kind === "solunar" ? 10 : 0;
          const nextGeo = { ...geo, zodiacal: 1, siderealAyanamsa: nextAyanamsa, hsys: nextHouse, tradition: 0 } as ElectionGeo;
          if (!await loadEventMoment(r.moment, nextGeo, token, true)) {
            if (token === eventSequence.current) throw new Error("入境时刻起盘失败。");
            return r;
          }
          if (zodiacal === 0) tropicalBackup.current = { hsys: houseSystem, ayanamsa, tradition };
          setZodiacal(1); setAyanamsa(nextAyanamsa); setHouseSystem(nextHouse); setTradition(0);
        }
        return r;
      } finally {
        if (referenceLayout && token === eventSequence.current) setEventBusy(false);
      }
    });
  }, [ingressRoot, needsGeo, geo, solunarTypeKey, yearNow, referenceLayout, loadEventMoment, zodiacal, houseSystem, ayanamsa, tradition, patterns.invalidate]);

  const runNavanayaka = useCallback(() => {
    void navanayaka.run(async () => {
      if (needsGeo) throw new Error("未取数：九主需真实经纬度（各事件入境求根）");
      const nv = await computeNavanayaka(yearNow, {
        zone: geo.zone, lat: geo.lat, lon: geo.lon, gpsLat: geo.gpsLat, gpsLon: geo.gpsLon,
      } as any);
      if (!nv) throw new Error(BE_HINT);
      return nv;
    });
  }, [navanayaka, needsGeo, geo, yearNow]);

  const runSolarReturn = useCallback((target: number) => {
    void solarReturn.run(async () => {
      if (!value) throw new Error("未取数：太阳返照需先有盘");
      const res = await nativeRequest("/astroextra/returns", {
        body: JSON.stringify({ ...(value.params || {}), startYear: target, count: 1 }),
      });
      const r = (res as any)?.Result ?? res;
      const row = r && r.rows && r.rows[0] ? r.rows[0] : null;
      if (!row) throw new Error(BE_HINT);
      return row;
    });
  }, [solarReturn, value]);

  const runSecondary = useCallback((target: number) => {
    void secondary.run(async () => {
      if (!value) throw new Error("未取数：次限需先有盘");
      const res = await nativeRequest("/astroextra/progressions", {
        body: JSON.stringify({ ...(value.params || {}), targetDate: `${target}-01-01`, aspects: [0, 90, 180], orb: 1.5 }),
      });
      const r = (res as any)?.Result ?? res;
      const sec = r && r.methods ? r.methods.find((m: any) => m.method === "secondary") : null;
      if (!sec) throw new Error(BE_HINT);
      return sec;
    });
  }, [secondary, value]);

  const missingSavedCustom = Boolean(caseSeed && isSiderealZodiacal(caseSeed.params.zodiacal)
    && caseSeed.params.siderealAyanamsa === "user" && !customAyanamsa);
  const currentEventMatchesInput = () => {
    if (!referenceLayout) return !!value;
    const loaded = loadedEvent.current;
    return !!value && !eventBusy && !missingSavedCustom && !!loaded && loaded.moment === momentKey(normalizeDateText(eventDate), normalizeTimeText(eventTime))
      && loaded.zone === eventZone && loaded.lat === eventLat && loaded.lon === eventLon
      && loaded.frame === mundaneFrameKey({ hsys: houseSystem, zodiacal, siderealAyanamsa: ayanamsa, tradition, ...customAyanamsa, backendOverrides: classical.backendOverrides });
  };
  const cycleParams=currentEventMatchesInput()?{...value.params,...classical.backendOverrides,
    ...(referenceLayout?{date:normalizeDateText(eventDate),time:normalizeTimeText(eventTime),zone:eventZone,lat:eventLat,lon:eventLon,hsys:houseSystem,
      gpsLat:eventGpsLat??undefined,gpsLon:eventGpsLon??undefined,tradition}:{} )}:null;
  let cycleSource='';try{if(cycleParams)cycleSource=mundaneCycleSourceKey(cycleParams);}catch{/* Invalid inputs remain unavailable. */}
  const cycleYearsKey=useSyncExternalStore(subscribeMundaneCycleYears,()=>JSON.stringify(readMundaneCycleYears(cycleSource)),()=> '{}');
  const cycleYears=useMemo(()=>caseCycleYears?caseCycleYears[cycleSource]??{}:JSON.parse(cycleYearsKey),[caseCycleYears,cycleSource,cycleYearsKey]);
  let cycleRequest=null;try{if(cycleParams)cycleRequest=buildMundaneCycleRequest(cycleParams,cycleSettings,cycleYears);}catch{/* UI explains missing source. */}
  const cycleKey=cycleRequest?mundaneCycleRequestKey(cycleRequest):'';
  const currentCycleKey=useRef(cycleKey);currentCycleKey.current=cycleKey;
  const cycleRemote=useNativeTable(cycleKey,calculationVisible&&type==='cycles',force=>loadMundaneCycle(cycleRequest!,force));
  const cycleText=cycleRemote.result?buildMundaneCycleText(cycleRemote.result.result,cycleRemote.result.request):'';
  const runPatterns = () => {
    patternsChartRef.current = value;
    void patterns.run(async () => {
      if (!currentEventMatchesInput()) throw new Error("请先按当前时间和地点起盘。");
      const params = chartParamsForAnalysis(value, { zone: zoneUse, lat: geo.lat, lon: geo.lon });
      if (!params) throw new Error("本盘起盘参数不全。");
      const res = await nativeRequest(`${ServerRoot}/astroextra/analysis`, { body: JSON.stringify(params) });
      const result = (res as any)?.Result ?? res;
      if (!result || !Array.isArray(result.patterns)) throw new Error(BE_HINT);
      return result;
    });
  };
  const visiblePatterns = referenceLayout && (patternsChartRef.current !== value || eventBusy) ? null : patterns.data;
  const runRectification = () => {
    void rectification.run(async isCurrent => {
      if (!currentEventMatchesInput()) throw new Error("请先按当前时间和地点起盘，再检验事件年。");
      if (!rectYears.length) throw new Error("请选择 1–8 个事件年份。");
      const asc = Number(facts?.meta?.ascLon), mc = Number(facts?.meta?.mcLon);
      if (facts?.meta?.ascLon == null || facts?.meta?.mcLon == null || !Number.isFinite(asc) || !Number.isFinite(mc)) throw new Error("本盘四轴数据不全。");
      const params = chartParamsForAnalysis(value, { zone: zoneUse, lat: geo.lat, lon: geo.lon });
      if (!params) throw new Error("本盘起盘参数不全。");
      const axes = [{ cn: "上升", lon: asc }, { cn: "天顶", lon: mc }, { cn: "下降", lon: asc + 180 }, { cn: "天底", lon: mc + 180 }];
      const distance = (a: number, b: number) => { const d = ((a - b) % 360 + 360) % 360; return Math.min(d, 360 - d); };
      const rows: Array<{ year: number; asc: number; hits: string[] }> = [];
      for (const event of rectYears) {
        if (!isCurrent()) throw new Error("检验已取消。");
        const response = await nativeRequest("/astroextra/returns", { body: JSON.stringify({ ...params, startYear: event, count: 1 }) });
        if (!isCurrent()) throw new Error("检验已取消。");
        const result = (response as any)?.Result ?? response;
        const lon = result?.rows?.[0]?.solarAsc?.lon;
        if (typeof lon !== "number" || !Number.isFinite(lon)) throw new Error(`${yearLabel(event)} 返照上升数据不全。`);
        rows.push({ year: event, asc: lon, hits: axes.filter(axis => distance(lon, axis.lon) <= 3).map(axis => axis.cn) });
      }
      return rows;
    });
  };
  const canSaveCase = currentEventMatchesInput() && coordinateValue(eventLat, "lat") !== null && coordinateValue(eventLon, "lon") !== null;
  const saveCase = async () => {
    if (!canSaveCase || caseBusy) return;
    const name = caseName.trim(), latitude = coordinateValue(eventLat, "lat"), longitude = coordinateValue(eventLon, "lon");
    if (!name || [...name].length > 80) { setCaseError("事件名称须为 1 至 80 个字符。"); return; }
    if (latitude === null || longitude === null) { setCaseError("地点经纬度无效。"); return; }
    setCaseBusy(true); setCaseError(""); setCaseMessage("");
    try {
      const eventChart = { kind: "germany", name, coreVersion: "mundane-v1", calculatedAt: new Date().toISOString(),
        params: { ...stripDivinationClassical(value.params), ...classical.caseValues, date: normalizeDateText(eventDate), time: normalizeTimeText(eventTime), zone: eventZone,
          lat: latitude, lon: longitude, latitude, longitude, gpsLat: eventGpsLat ?? latitude, gpsLon: eventGpsLon ?? longitude,
          hsys: houseSystem, zodiacal, siderealAyanamsa: zodiacal ? ayanamsa : "", tradition,
          ...(zodiacal === 1 && ayanamsa === "user" && customAyanamsa ? customAyanamsa : {}),
          gender: "unknown", ...(cityName ? { cityName } : {}) },
        result: { ...value, params: { ...stripDivinationClassical(value.params), ...classical.caseValues,
          date: normalizeDateText(eventDate), time: normalizeTimeText(eventTime), zone: eventZone,
          lat: eventLat, lon: eventLon, latitude, longitude, gpsLat: eventGpsLat ?? latitude, gpsLon: eventGpsLon ?? longitude,
          hsys: houseSystem, zodiacal, siderealAyanamsa: zodiacal ? ayanamsa : "", tradition } } };
      let savedCycle='';
      if(type==='cycles'){
        const request=buildMundaneCycleRequest(eventChart.params,cycleSettings,cycleYears),entry=await loadMundaneCycle(request);
        if(!currentEventMatchesInput()||currentCycleKey.current!==cycleKey||mundaneCycleRequestKey(request)!==cycleKey)throw Error('事件盘或周期表选项已改变，请重新保存。');
        savedCycle=buildMundaneCycleText(entry.result,entry.request);
      }
      const snapshotYear = currentYear();
      await archiveRepository.saveLocal(eventChart, { recordType: "case", name, notes: caseNotes,
        settings: { schema: "divination-mundane-v1", module: "mundane",
          aiSnapshot: buildMundaneCaseBody({ ...value, params: { ...eventChart.params, ...value?.params } }, { type, rulesetKey, eventYear, snapshotYear }, savedCycle),
          extra: { type, tab: activeTab, rulesetKey, orbScheme, ingressRule, snapshotYear,
          ...(type==='cycles'?{cycleSettings,cycleYears}:{}),
          eventYear, solunarYear, vedicYear, ingressTerm, ingressMoment, solunarTypeKey, solunarWeights, solunarOrb, vedicYearLen, mhKind,
          regionKey, regionCandidate, regionRecord: regions[regionKey] || null, foundingYear, regionTargetYear, garbhaDate, selectedMoment, sarosFirstDate } } });
      setCaseOpen(false); setCaseMessage("事件盘已保存到本地档案。");
    } catch (reason) { setCaseError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setCaseBusy(false); }
  };
  const runRelocation = useCallback((city: any) => {
    setRelocCity(city.cn);
    void relocated.run(async () => {
      if (!currentEventMatchesInput()) throw new Error("请先按当前时间和地点起盘，再重定位。");
      const params = chartParamsForAnalysis(value, { zone: zoneUse, lat: geo.lat, lon: geo.lon });
      if (!params) throw new Error("本盘起盘参数不全。");
      const res = await nativeRequest("/astroextra/relocation", {
        body: JSON.stringify({ ...params, relocLat: city.lat, relocLon: city.lon }),
      });
      const r = (res as any)?.Result ?? res;
      const rc = r && r.chart ? r.chart : null;
      if (!rc) throw new Error(BE_HINT);
      const computed = mundaneFactsOf(rc);
      if (computed?.meta?.ascLon == null || computed?.meta?.mcLon == null) throw new Error("重定位四轴数据不全。");
      return computed;
    });
  }, [relocated, value, referenceLayout, eventBusy, eventDate, eventTime, eventZone, eventLat, eventLon, zoneUse, geo.lat, geo.lon]);

  // AI 快照：仅在拿到真实盘时注册（缺盘必须不注册）。
  useEffect(() => {
    if (!calculationVisible || !cycleParams || !value || !facts || type==='cycles'&&!cycleRemote.result) {invalidateTechniqueSnapshot('mundane');return;}
    const label = (MUNDANE_TYPES.find((t: any) => t.key === type) || {}).label || type;
    const snapshotSource=referenceLayout?{kind:'germany',params:cycleParams,...(caseCycleSettings?{settings:{module:'mundane',extra:{cycleSettings,cycleYears}}}:{})}
      :{kind:chart?.kind,params:chart?.params,settings:chart?.settings,coreVersion:chart?.coreVersion,...(chart?.calculationId?{calculationId:chart.calculationId}:{})};
    const signature=sourceSignature(snapshotSource);
    const patternRows=Array.isArray(visiblePatterns?.patterns)?{patterns:visiblePatterns.patterns.map((p:any)=>({...p,cn:mundanePatternMeaning(p.type)?.cn}))}:null;
    const text=buildMundaneCaseBody({ ...value, params: { ...cycleParams, ...value.params } }, { type, rulesetKey, eventYear: yearNow },
      type === 'cycles' ? cycleText : '', patternRows);
    const meta={sourceSignature:signature,mundaneSource:snapshotSource,mundaneParams:cycleParams,...(cycleKey?{mundaneCycleFingerprint:cycleKey}:{}),...(caseCycleSettings?{mundaneCycleSettings:cycleSettings,mundaneCycleYears:cycleYears}:{}),tab:type,ruleset:rulesetKey,year:yearNow,producer:'MundanePanel.mundane.pan'};
    saveMiscSnapshot('mundane',text,meta);
    return registerAiSnapshot("mundane.pan", () => ({id:"mundane.pan",title:`世俗占星 · ${label}`,text,sourceSignature:signature}));
  }, [value, facts, type, cfg, yearNow, rulesetKey, visiblePatterns, calculationVisible,cycleKey,cycleText,cycleRemote.result,referenceLayout,chart]);

  // ─────────────────────────── 共用卡片块 ───────────────────────────
  const juBlockStyle: CSSProperties = { ...rowStyle, borderTop: `1px solid ${BORDER}`, paddingTop: 3, marginTop: 3 };

  const skeletonBlock = (f: any) => {
    const sk = describeIngressSkeleton(f);
    if (!sk) return <Block title="入境判读骨架"><Missing what="骨架（本盘数据不足）" /></Block>;
    const hL = (h: any, m?: any) => (h ? `第${h}宫${m ? ` · ${m}` : ""}` : "未定");
    const syz = describeMundaneSyzygy(f);
    return (
      <Block title="入境判读骨架">
        <div style={rowStyle}>{`上升 ${sk.ascSignCn}（${sk.ascTemper ? sk.ascTemper.temper : "未取数"}）`}</div>
        <div style={rowStyle}>{`年主星 ${sk.ascRulerCn} 落 ${hL(sk.ascRulerHouse)}${sk.ascRulerAngular ? " · 临轴" : ""}${sk.ascRulerRetro ? " · 逆" : ""}`}</div>
        <div style={rowStyle}>{`政权：10宫主 ${sk.tenthRulerCn} · 太阳 ${hL(sk.sun && sk.sun.house, sk.sun && sk.sun.houseMeaning)}${sk.tenthPlanets.length ? `（10宫内：${sk.tenthPlanets.map((x: any) => x.cn).join("、")}）` : ""}`}</div>
        <div style={rowStyle}>{`民生：月亮 ${hL(sk.moon && sk.moon.house, sk.moon && sk.moon.houseMeaning)}`}</div>
        {syz ? (
          <div style={rowStyle}>{`产前朔望：${syz.signCn} ${syz.signlon != null ? `${Number(syz.signlon).toFixed(1)}°` : ""}${syz.kind ? `（${syz.kind}）` : ""}`}</div>
        ) : <Missing what="产前朔望（本盘未返回 Syzygy）" />}
        <div style={rowStyle}>{`临四轴：${sk.angular.length ? sk.angular.map((a: any) => `${a.cn}(第${a.house}宫)${a.malefic ? "⚠" : ""}`).join("、") : "无"}`}</div>
        <div style={rowStyle}>{`外行星：${sk.outers.length ? sk.outers.map((o: any) => `${o.cn} ${o.houseMeaning}`).join("；") : "—"}`}</div>
      </Block>
    );
  };

  const weatherBlock = (f: any) => {
    const w = describeMundaneWeather(f);
    const scope = (type === "newmoon" || type === "fullmoon") ? "本旬" : "本季";
    return (
      <Block title="专门子流派 · 天气占星">
        {w && w.factors.length ? (
          <>
            <div style={noteStyle}>{`临角或合月行星定${scope}天气倾向（托勒密 astrometeorology）：`}</div>
            {w.factors.map((fa: any) => (
              <div key={fa.key} style={rowStyle}>
                {`${fa.cn}${[fa.angular ? "临角" : "", fa.nearMoon ? "合月" : ""].filter(Boolean).length ? `（${[fa.angular ? "临角" : "", fa.nearMoon ? "合月" : ""].filter(Boolean).join("·")}）` : ""} → ${fa.weather}${fa.malefic ? "（凶星）" : ""}`}
              </div>
            ))}
          </>
        ) : <div style={rowStyle}>{`本盘无临角/合月行星主导，${scope}天气倾向不显著（合于时令）。`}</div>}
      </Block>
    );
  };

  const specialAxesBlock = (f: any) => {
    const sp = describeSpecialAxes(f);
    if (!sp) return <Block title="四轴特殊点"><Missing what="天顶黄经（本盘缺四轴）" /></Block>;
    const rows: Array<[string, number | null]> = [["赤道上升点", sp.eastPoint], ["天顶点 Vertex", sp.vertex], ["反天顶", sp.antivertex]];
    return (
      <Block title="四轴特殊点">
        {rows.map(([cn, v]) => (v == null ? null : (
          <div key={cn} style={rowStyle}>
            {`${cn}：${signCnOf(SIGN_KEYS[Math.floor((((v % 360) + 360) % 360) / 30)])} ${((((v % 360) + 360) % 360) % 30).toFixed(2)}°`}
          </div>
        )))}
        <div style={noteStyle}>{sp.note}</div>
      </Block>
    );
  };

  const chorographyBlock = () => {
    const r = describeChorography(facts, cfg.chorographyDataset);
    if (!r) return <Block title="地理分野"><Missing what="四轴落座（本盘缺四轴数据）" /></Block>;
    return (
      <Block title={`地理分野 Chorography（${r.datasetMeta.label}）`}>
        <div style={noteStyle}>{r.datasetMeta.note}</div>
        {r.axes.map((a: any) => (
          <div key={a.axis} style={{ ...juBlockStyle }}>
            <div>{`${a.cn} ${signCnOf(a.sign)}`}</div>
            <div style={noteStyle}>{`地域：${a.regions.countries.join("、")}`}</div>
            {a.regions.cities.length ? <div style={noteStyle}>{`城市：${a.regions.cities.join("、")}`}</div> : null}
          </div>
        ))}
        {r.citiesOmitted ? <div style={noteStyle}>古典/中世纪档不列城市与现代国家条目（系后世增补，切「现代综合」查看）。</div> : null}
        <div style={{ ...rowStyle, marginTop: 6 }}>托勒密四象限 · 三方主管</div>
        {r.quadrants.map((q: any) => (
          <div key={q.key} style={rowStyle}>
            {`${q.cn}（${q.signs.map((s: string) => signCnOf(s)).join("/")}）主星 ${(PLANET_CN as any)[q.rulers.day]}/${(PLANET_CN as any)[q.rulers.night]} · ${q.region}`}
          </div>
        ))}
        <div style={{ ...noteStyle, marginTop: 6 }}>{CHOROGRAPHY_DISCLAIMER}</div>
      </Block>
    );
  };

  const starsBlock = () => {
    if (!facts) return <Block title="恒星"><Missing what="请先起盘" /></Block>;
    const hits = mundaneFixedStarHits(buildMundaneStarPoints(facts), yearNow, 1.5);
    const dp = value && value.declParallel;
    const groups = dp && Array.isArray(dp.parallel) ? dp.parallel : [];
    const contra = dp && dp.contraParallel && typeof dp.contraParallel === "object" ? dp.contraParallel : {};
    const contraKeys = Object.keys(contra).filter((k) => Array.isArray(contra[k]) && contra[k].length);
    return (
      <>
        <Block title={`世运恒星命中（${yearNow} 年岁差校正 · orb 1.5°）`}>
          {hits.length ? hits.map((h: any, i: number) => (
            <div key={`${h.point}-${h.star}-${i}`} style={{ ...rowStyle, borderTop: i ? `1px solid ${BORDER}` : "none", paddingTop: i ? 3 : 0, marginTop: i ? 3 : 0 }}>
              <div>{`${h.pointCn} 合 ${h.starCn}${h.royal ? `（王星·${h.royal}）` : ""} ${h.nature} · ${h.orb}°`}</div>
              <div style={noteStyle}>{h.meaning}</div>
            </div>
          )) : <div style={rowStyle}>本盘无 1.5° 内恒星命中。</div>}
          <div style={noteStyle}>恒星合四轴或日月时极具分量；王星（东毕宿五/北轩辕十四/西心宿二/南北落师门）尤重。</div>
        </Block>
        <Block title="赤纬平行 / 反平行">
          {!dp ? <Missing what="declParallel（本盘未返回该字段）" /> : (groups.length || contraKeys.length ? (
            <>
              <div style={noteStyle}>同赤纬（≤1°）成平行=如合相之力；异号反平行=如对冲。</div>
              {groups.map((g: any, i: number) => <div key={i} style={rowStyle}>{`平行：${(Array.isArray(g) ? g : []).map(pcn).join(" × ")}`}</div>)}
              {contraKeys.map((k) => <div key={k} style={rowStyle}>{`反平行：${pcn(k)} ↔ ${contra[k].map(pcn).join("、")}`}</div>)}
            </>
          ) : <div style={rowStyle}>本盘无赤纬平行/反平行组。</div>)}
        </Block>
      </>
    );
  };

  const judgeBlocks = () => (
    <>
      {facts ? (() => {
        const ind = mundaneConjunctionIndicator(facts);
        return ind ? (
          <Block title="会合指示星">
            <div style={rowStyle}>{`木土会合于 ${ind.signCn}（${ELEMENT_CN[ind.element] || ind.element} · 角距 ${ind.sep}°）`}</div>
            <div style={rowStyle}>{`指示星 ${ind.strongerCn}（${ind.tone}）`}</div>
            <div style={noteStyle}>{ind.toneText}</div>
            <div style={noteStyle}>{`气候 / 领域：${ind.climate}`}</div>
          </Block>
        ) : null;
      })() : null}

      <Block title="定局 · 年主/盘主">
        {!facts ? <Missing what="请先起盘" /> : (() => {
          const v = describeMundaneVictor(facts, rulesetKey);
          if (!v) return <Missing what="定局（本盘数据不足）" />;
          return (
            <>
              <div style={{ ...rowStyle, fontWeight: 700 }}>{`${glyphOf(v.victor)} ${v.victorCn} · 年主星`}</div>
              <div style={noteStyle}>{v.victorMundane ? v.victorMundane.powerRole : ""}</div>
              <div style={noteStyle}>{`累分 ${v.maxScore}；取点：${v.points.join(" / ")}（各 5 重尊贵 + 宫位 + 偶然状态增减）`}</div>
              {v.scores.filter((x: any) => x.score > 0).map((x: any) => (
                <div key={x.planet} style={rowStyle}>
                  {`${glyphOf(x.planet)} ${x.cn}：${x.score}${x.accidentalItems && x.accidentalItems.length ? `（${x.accidentalItems.map((it: any) => `${it.cn} ${it.v > 0 ? `+${it.v}` : it.v}`).join("，")}）` : ""}`}
                </div>
              ))}
            </>
          );
        })()}
      </Block>

      <Block title="盘型 · 格局">
        {!facts ? <Missing what="请先起盘" /> : (() => {
          const dist = mundaneDistribution(facts, cfg.showOuterPlanets);
          if (!dist) return <Missing what="分布型（本盘不足 3 体）" />;
          return (
            <>
              {dist.jonesInfo ? <div style={rowStyle}>{`分布型 ${dist.jonesInfo.cn}`}</div> : <Missing what="Jones 分布型" />}
              <div style={noteStyle}>{dist.jonesInfo ? dist.jonesInfo.text : ""}</div>
              <div style={rowStyle}>{`元素偏盛 ${dist.domElementCn}（火${dist.elements.fire}·土${dist.elements.earth}·风${dist.elements.air}·水${dist.elements.water}）`}</div>
              <div style={rowStyle}>{`模式偏盛 ${dist.domModeCn}（基本${dist.modes.cardinal}·固定${dist.modes.fixed}·变动${dist.modes.mutable}）`}</div>
              {dist.hemispheres ? <div style={rowStyle}>{`半球 上${dist.hemispheres.above}/下${dist.hemispheres.below} · 东${dist.hemispheres.east}/西${dist.hemispheres.west}`}</div> : null}
              <div style={noteStyle}>{`分布基准：${dist.count} 体（${dist.classical ? "七曜·古典/中世纪规则集" : "含 ♅♆♇·现代/Barbault 规则集"}）`}</div>
            </>
          );
        })()}
        <div style={{ ...rowStyle, marginTop: 6, display: "flex", alignItems: "center", gap: 8 }}>
          <span>相位格局</span>
          {referenceLayout && <ShadcnButton unstyled type="button" disabled={patterns.busy || !currentEventMatchesInput()} onClick={runPatterns}>{patterns.busy ? "计算中…" : "查格局"}</ShadcnButton>}
        </div>
        {(() => {
          if (!facts || !value) return <Missing what="请先起盘" />;
          const r = visiblePatterns as any;
          if (!r) {
            return (
              <>
                {referenceLayout ? (
                  patterns.err ? <div role="alert" style={{ ...noteStyle, color: DANGER }}>格局计算失败</div>
                    : <div style={noteStyle}>点「查格局」检测 大三角/大十字/T三角/Yod/风筝/星群 等。</div>
                ) : patterns.err ? <div role="alert" style={{ ...noteStyle, color: DANGER }}>格局计算失败</div>
                  : patterns.busy ? <div style={noteStyle}>检测中…</div> : null}
              </>
            );
          }
          const OUTER = ["uranus", "neptune", "pluto"];
          const all = Array.isArray(r.patterns) ? r.patterns : [];
          const shown = cfg.showOuterPlanets
            ? all
            : all.filter((p: any) => !(p.points || []).some((id: any) => OUTER.indexOf(String(id).toLowerCase()) >= 0));
          if (!shown.length) return <div style={rowStyle}>本盘无显著相位格局。</div>;
          return shown.map((p: any, i: number) => {
            const m = mundanePatternMeaning(p.type);
            if (!m) return null;
            return (
              <div key={`${p.type}-${i}`} style={{ ...rowStyle, borderTop: i ? `1px solid ${BORDER}` : "none", paddingTop: i ? 3 : 0 }}>
                <div>{`${m.cn}${p.apex ? `（顶点 ${pcn(p.apex)}）` : ""}${p.sign ? `（${signCnOf(String(p.sign).toLowerCase())}）` : ""}`}</div>
                <div style={noteStyle}>{m.text}</div>
              </div>
            );
          });
        })()}
        {!referenceLayout && <details style={{ marginTop: 4 }}>
          <summary style={{ ...noteStyle, cursor: "pointer" }}>相位格局名录</summary>
          {Object.keys(PATTERN_MUNDANE).map((k) => {
            const m = mundanePatternMeaning(k);
            return m ? <div key={k} style={noteStyle}>{`· ${m.cn}：${m.text}`}</div> : null;
          })}
        </details>}
      </Block>

      <Block title="行星落世俗宫">
        {!facts ? <Missing what="请先起盘" /> : (() => {
          const rows = describeMundaneChart(facts);
          if (!rows.length) return <Missing what="落宫判词（本盘无落宫行星）" />;
          return rows.map((r: any) => (
            <div key={r.planet} style={juBlockStyle}>
              <div>{`${referenceLayout ? `${glyphOf(r.planet)} ` : ""}${r.planetCn} 第${r.house}宫 · ${r.houseMeaning}${referenceLayout && r.retro ? " · 逆" : ""}`}</div>
              <div style={noteStyle}>{r.text}</div>
              {r.signTemper ? <div style={noteStyle}>{`座气质 · ${r.signTemper.modeElement}：${r.signTemper.temper}`}</div> : null}
              {!referenceLayout && <div style={noteStyle}>{`宫义（三栏）：${r.houseFull ? `${r.houseFull.body} / ${r.houseFull.institution} / ${r.houseFull.affairs}` : "未取数"}`}</div>}
              {!referenceLayout && <div style={noteStyle}>{`十曜世运义：${r.planetMundane ? `${r.planetMundane.powerRole} · ${r.planetMundane.domains}` : "未取数"}`}</div>}
            </div>
          ));
        })()}
      </Block>
    </>
  );

  const progressionBlock = () => {
    if (!facts || !facts.meta || !facts.meta.ascSign) {
      return <Block title="地区盘推运"><Missing what="请先起建置盘以查看上升星座" /></Block>;
    }
    const target = referenceLayout && type === "region" ? regionTargetYear : yearNow;
    const age = foundingYear != null ? Math.max(0, target - foundingYear) : null;
    const prof = age != null ? mundaneProfection(facts.meta.ascSign, age) : null;
    const fird = age != null ? mundaneFirdaria(facts.meta.sect, age) : null;
    return (
      <>
        <Block title="地区盘推运">
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
            <span style={noteStyle}>建置年</span>
            <ShadcnInput unstyled
              aria-label="建置年" type="number" style={{ ...inputStyle, width: 90 }}
              value={foundingYear == null ? "" : foundingYear}
              onChange={(e) => setFoundingYear(e.target.value === "" ? null : Number(e.target.value))}
            />
            {referenceLayout && type === "region" ? <label style={noteStyle}>目标年 <ShadcnInput unstyled aria-label="推运目标年" type="number" style={{ ...inputStyle, width: 90 }} value={regionTargetYear} onChange={e => { setRegionTargetYear(Number(e.target.value)); solarReturn.invalidate(); secondary.invalidate(); }} /></label> : <span style={noteStyle}>{`目标年 ${target}`}</span>}
            {age != null ? <span style={noteStyle}>{`盘龄 ${age} 年`}</span> : null}
          </div>
          {age == null ? <Missing what="建置年（决定盘龄）" /> : (
            <>
              {prof ? (
                <>
                  <div style={rowStyle}>{`年小限 ${prof.profectedSignCn} · 激活第 ${prof.activatedHouse} 宫（${prof.houseTheme}）`}</div>
                  <div style={rowStyle}>{`年主 ${prof.lordCn}（其命盘状态定全年基调）`}</div>
                  <div style={noteStyle}>{`逐月小限：${prof.months.map((m: any) => `${m.month}月${m.signCn}`).join("、")}`}</div>
                </>
              ) : <Missing what="小限（上升座无效）" />}
              {fird ? (
                <>
                  <div style={{ ...rowStyle, marginTop: 4 }}>{`法达（${fird.sectCn}时主）大期 ${fird.major.planetCn}（盘龄 ${fird.major.start}–${fird.major.end}）${fird.sub ? ` · 子期 ${fird.sub.planetCn}` : " · 交点期不分子期"}`}</div>
                  <div style={noteStyle}>{`序：${fird.sequence.map((x: any) => `${x.planetCn}${x.years}`).join(" · ")}（七政 70+南北交 5 = 75 年一轮）`}</div>
                </>
              ) : <Missing what="法达（盘龄无效）" />}
            </>
          )}
        </Block>

        <Block
          title={`太阳返照 · 次限 · ${target}`}
          extra={(
            <span style={{ display: "flex", gap: 6 }}>
              <ShadcnButton unstyled type="button" style={btnStyle} disabled={solarReturn.busy} onClick={() => runSolarReturn(target)}>{solarReturn.busy ? "计算中…" : "排太阳返照"}</ShadcnButton>
              <ShadcnButton unstyled type="button" style={btnStyle} disabled={secondary.busy} onClick={() => runSecondary(target)}>{secondary.busy ? "计算中…" : "排次限"}</ShadcnButton>
            </span>
          )}
        >
          {solarReturn.err ? <div style={{ ...noteStyle, color: DANGER }}>{solarReturn.err}</div> : null}
          {solarReturn.data ? (
            <div style={rowStyle}>
              <div>{`返照时刻 ${solarReturn.data.solarReturn ? solarReturn.data.solarReturn.datetime : "未取数"}`}</div>
              <div>{`返照上升 ${solarReturn.data.solarAsc ? `${signCnOf(String(solarReturn.data.solarAsc.sign).toLowerCase())} ${Number(solarReturn.data.solarAsc.signlon).toFixed(2)}°` : "未取数"}`}</div>
              <div style={noteStyle}>{`首个月返照 ${solarReturn.data.lunarReturn ? solarReturn.data.lunarReturn.datetime : "未取数"}`}</div>
            </div>
          ) : <Missing what={`${target} 年太阳返照，点击上方按钮计算`} />}
          {secondary.err ? <div style={{ ...noteStyle, color: DANGER }}>{secondary.err}</div> : null}
          {secondary.data ? (
            <div style={{ ...rowStyle, marginTop: 4 }}>
              {(() => {
                const pos = secondary.data.positions || [];
                const pSun = pos.find((p: any) => p.id === "Sun");
                const pMoon = pos.find((p: any) => p.id === "Moon");
                const natalSun = facts.planets && facts.planets.sun ? facts.planets.sun.lon : null;
                const arc = (pSun && natalSun != null) ? (((pSun.lon - natalSun) % 360 + 360) % 360) : null;
                const aspCn: Record<number, string> = { 0: "合", 60: "六合", 90: "刑", 120: "三合", 180: "冲" };
                return (
                  <>
                    {pSun ? <div>{`次限太阳 ${signCnOf(String(pSun.sign || "").toLowerCase())} ${pSun.signlon != null ? `${Number(pSun.signlon).toFixed(1)}°` : ""}`}</div> : null}
                    {pMoon ? <div>{`次限月亮 ${signCnOf(String(pMoon.sign || "").toLowerCase())} ${pMoon.signlon != null ? `${Number(pMoon.signlon).toFixed(1)}°` : ""}`}</div> : null}
                    {arc != null ? <div>{`太阳弧 ${arc.toFixed(1)}°`}</div> : null}
                    {secondary.data.aspectsToNatal && secondary.data.aspectsToNatal.length ? (
                      <div style={noteStyle}>{`应期（次限击本命）：${secondary.data.aspectsToNatal.slice(0, 6).map((a: any) => `次限${pcn(String(a.a))}${aspCn[a.aspect] || `${a.aspect}°`}本命${pcn(String(a.b))}(${a.orb != null ? Number(a.orb).toFixed(1) : "?"}°)`).join("、")}`}</div>
                    ) : null}
                  </>
                );
              })()}
            </div>
          ) : <Missing what={`${target} 年次限与太阳弧，点击上方按钮计算`} />}
        </Block>

        <Block title="主限四轴向运">
          <div style={noteStyle}>
            把本盘上升/天顶按主限弧推向各行星，标记国运重大转折年。此法走专用主限推运引擎（独立成页以保精度）：
            于「占星 → 主限」载入本盘建置日期·时刻·坐标即得逐年向运表。
          </div>
        </Block>
      </>
    );
  };

  const sarosBlock = (f: any) => {
    const r = describeSarosFamily(f);
    if (!r) return null;
    return (
      <Block title="食族 Saros">
        <div style={rowStyle}>{`${r.node.cn}（月距交点 ${r.node.distToNode.toFixed(1)}°）`}</div>
        <div style={noteStyle}>{r.numberingNote}</div>
        <div style={rowStyle}>{`Saros：${r.constTable.sarosSynodicMonths} 朔望月 = ${r.constTable.sarosDays} 日 = ${r.constTable.sarosLabel}`}</div>
        <div style={rowStyle}>{`Metonic：${r.constTable.metonicYears} 年 = ${r.constTable.metonicSynodicMonths} 朔望月（${r.constTable.metonicNote}）`}</div>
        <div style={rowStyle}>{`Inex：${r.constTable.inexSynodicMonths} 朔望月 ≈ ${r.constTable.inexDays} 日（${r.constTable.inexNote}）`}</div>
        <div style={{ ...rowStyle, marginTop: 4 }}>族生命周期</div>
        {SAROS_LIFECYCLE.phases.map((p: any) => <div key={p.key} style={rowStyle}><b>{p.cn}</b>：{p.note}</div>)}
        <div style={{ ...rowStyle, marginTop: 4 }}>判读四步</div>
        {SAROS_READING_STEPS.map((step: string, i: number) => <div key={i} style={rowStyle}>{step}</div>)}
        {referenceLayout && <div style={{ marginTop: 8, paddingTop: 6, borderTop: `1px dashed ${BORDER}` }}>
          <div style={rowStyle}>首食盘入口</div>
          <div className="election-reference-row">
            <DivinationTimeField label="首食" displayText={sarosFirstDate || "点选首食日期"} value={{ date: sarosFirstDate || eventDate, time: "12:00:00", zone: eventZone }}
              onCommit={next => { setSarosFirstDate(next.date); setSarosError(""); }} />
            <ShadcnButton unstyled type="button" disabled={eventBusy} onClick={() => {
              if (!parseCivilInputDate(sarosFirstDate)) { setSarosError("请选择首食日期。"); return; }
              setSarosError(""); setSelectedMoment("");
              void loadEventMoment(`${sarosFirstDate} 12:00:00`, geo as ElectionGeo, undefined, true);
            }}>按该日起盘</ShadcnButton>
          </div>
          {sarosError && <div role="alert" style={{ ...noteStyle, color: DANGER }}>{sarosError}</div>}
        </div>}
        <div style={{ ...noteStyle, marginTop: 4 }}>{SAROS_TABLE_TODO}</div>
      </Block>
    );
  };

  const omenologyBlock = (f: any) => {
    const quad = describeQuadrantNations(f);
    return (
      <Block title="天象占参考">
        {quad ? (
          <>
            <div style={rowStyle}>{`食落象限 → ${quad.cn}（${quad.span}）`}</div>
            <div style={noteStyle}>{quad.note}</div>
            <div style={noteStyle}>{`四象限框架：${QUADRANT_NATIONS.map((n: any) => `${n.cn}(${n.span})`).join(" · ")}`}</div>
          </>
        ) : <Missing what="四轴（本盘缺 ASC/MC）" />}
        <div style={{ ...rowStyle, marginTop: 4 }}>食/光体之色 → 行星效应</div>
        {ECLIPSE_COLOR_OMEN.map((c: any) => <div key={c.color} style={rowStyle}>{`${c.color} → ${c.cn}：${c.effect}`}</div>)}
        <div style={noteStyle}>{ECLIPSE_COLOR_NOTE}</div>
        <div style={{ ...rowStyle, marginTop: 4 }}>彗星</div>
        <div style={rowStyle}>{COMET_OMEN.nature}</div>
        {COMET_OMEN.rules.map((r: string, i: number) => <div key={i} style={rowStyle}>· {r}</div>)}
        <div style={{ ...rowStyle, marginTop: 4 }}>大气天象</div>
        {WEATHER_OMENS.map((w: any) => <div key={w.key} style={rowStyle}><b>{w.cn}</b>：{w.text}</div>)}
        <div style={{ ...noteStyle, marginTop: 4 }}>{OMEN_STRUCTURE_NOTE}</div>
      </Block>
    );
  };

  const scanBlocks = () => {
    const rows = scan.data;
    const evName = type === "newmoon" ? "新月" : (type === "fullmoon" ? "满月" : "食相");
    const title = type === "newmoon" ? "新月图" : (type === "fullmoon" ? "满月图" : (type === "lunecl" ? "月食图" : "日食图"));
    return (
      <>
        {!referenceLayout && <Block
          title={title}
          extra={<ShadcnButton unstyled type="button" onClick={runScan} disabled={scan.busy} style={btnStyle}>{scan.busy ? "扫描中…" : `扫描当年${evName}`}</ShadcnButton>}
        >
          {scan.err ? <div style={{ ...noteStyle, color: DANGER }}>{scan.err}</div> : null}
          {rows ? (rows.length ? (
            <SharedTable density="compact" aria-label={`${yearNow} 年${evName}事件表`} style={{width: "100%"}}>
              <thead><tr><th style={{ textAlign: "left" }}>时刻</th><th style={{ textAlign: "left" }}>座</th><th /></tr></thead>
              <tbody>
                {rows.map((row: any, i: number) => (
                  <tr key={`${row.localTime}-${i}`}>
                    <td>{row.localTime}</td>
                    <td>{`${row.sign ? signCnOf(row.sign) : "—"}${row.eclipseType ? ` · ${row.eclipseType}` : ""}`}</td>
                    <td>
                      <ShadcnButton unstyled
                        type="button" style={btnStyle}
                        onClick={() => selectScanRow(row)}
                      >按此时刻起盘</ShadcnButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </SharedTable>
          ) : <div style={rowStyle}>{`该年无${evName}。`}</div>) : <Missing what={`当年${evName}事件（需点「扫描」经后端星历计算）`} />}
        </Block>}
        {referenceLayout && !selectedMoment && <Block title={title}>左栏扫描并选取一个{type === "newmoon" ? "新月" : type === "fullmoon" ? "满月" : title}时刻起盘。</Block>}

        {selectedMoment && (type === "newmoon" || type === "fullmoon") ? (
          <Block title={referenceLayout ? title : type === "newmoon" ? "新月图判读" : "满月图判读"}>
            <div style={rowStyle}>{`时刻 ${selectedMoment}`}</div>
            {!facts ? <Missing what="请先起盘" /> : (() => {
              const moon = facts.planets ? facts.planets.moon : null;
              if (!moon || !moon.sign) return <Missing what="盘中月亮（当前盘未含月亮）" />;
              return <div style={rowStyle}>{`月亮 ${signCnOf(moon.sign)}${moon.house ? ` · 第${moon.house}宫（${MUNDANE_HOUSE_MEANINGS[moon.house] || "—"}）` : ""}`}</div>;
            })()}
          </Block>
        ) : null}

        {selectedMoment && (type === "solecl" || type === "lunecl") ? (
          <Block title={referenceLayout ? title : type === "lunecl" ? "月食图判读" : "日食图判读"}>
            <div style={rowStyle}>{`时刻 ${selectedMoment}`}</div>
            {!facts ? <Missing what="请先起盘" /> : (() => {
              const kind = type === "lunecl" ? "lunar" : "solar";
              const effOrb = orbScheme !== "auto" ? orbScheme : cfg.orbScheme;
              const ec = describeEclipse(facts, kind);
              const aff = describeEclipseAfflictions(facts, kind, effOrb);
              return (
                <>
                  {ec ? (
                    <>
                      <div style={rowStyle}>{`${ec.luminaryCn} ${ec.signCn} · ${ec.decanLabel}${ec.house ? ` · 第${ec.house}宫` : ""}`}</div>
                      <div style={noteStyle}>{`元素：${ec.elementText}`}</div>
                      <div style={noteStyle}>{`分度：${ec.decanText}`}</div>
                    </>
                  ) : <Missing what="食点（本盘缺发光体）" />}
                  {aff && aff.afflictors.length ? (
                    <div style={noteStyle}>{`受冲行星：${aff.afflictors.map((a: any) => `${a.cn}${a.aspect}(${a.orb}°)${a.malefic ? "⚠" : ""}`).join("、")}（定受影响主题，容许 ${aff.maxOrb}°）`}</div>
                  ) : <Missing what="受冲行星（本盘无硬相位受冲星）" />}
                </>
              );
            })()}
            {eclipseDetail.err ? <div style={{ ...noteStyle, color: DANGER }}>{eclipseDetail.err}</div> : null}
            {eclipseDetail.data && eclipseDetail.data.durationHours != null ? (
              <div style={noteStyle}>{`时长：约 ${eclipseDetail.data.durationHours} 小时 → 影响约 ${eclipseDetail.data.influence} ${eclipseDetail.data.influenceUnit}（食时长定则）。`}</div>
            ) : <Missing what="食时长，选择事件后点击「按此时刻起盘」计算" />}
          </Block>
        ) : null}

        {facts ? sarosBlock(facts) : null}
        {facts ? omenologyBlock(facts) : null}
      </>
    );
  };

  const ingressOverviewBlocks = () => (
    <>
      <Block
        title="年盘概要"
        extra={<ShadcnButton unstyled type="button" onClick={runSeasonal} disabled={seasonal.busy} style={btnStyle}>{seasonal.busy ? "计算中…" : "起四季盘"}</ShadcnButton>}
      >
        {referenceLayout && !ingressMoment ? <div style={noteStyle}>左栏选年份与入宫节气，点「排入宫盘」按精确入宫时刻起盘。春分白羊入宫盘 = 该年年盘。</div> : !value ? <Missing what="请先起盘" /> : (() => {
          const yl = ascendingRulerOf(value);
          const term = referenceLayout ? ingressTerm : "春分";
          const ing = INGRESSES.find((i: any) => i.term === term);
          const effRule = ingressRule !== "auto" ? ingressRule : cfg.ingressRule;
          const gov = yl ? ingressGovernance(yl.signKey, effRule, term) : null;
          return (
            <>
              <div style={rowStyle}>{`年份 ${yearNow} · ${ing ? ing.label.split("（")[0] : "春分入宫"}`}</div>
              {yl ? (
                <div style={rowStyle}>
                  {`上升 ${yl.signCn} → 年主星(命主) ${yl.rulerCn}（本盘上升 ${yl.modality === "fixed" ? "固定" : (yl.modality === "mutable" ? "变动" : "基本")}星座 · ${cfg.label} → 主管约 ${gov ? gov.spanMonths : ingressDurationMonths(yl.signKey)} 个月）`}
                </div>
              ) : <Missing what="上升座（本盘缺四轴）" />}
              {gov ? <div style={noteStyle}>{`${gov.note}${gov.needSeasonal && gov.needSeasonal.length ? `；须再起 ${gov.needSeasonal.map((s: string) => SEASON_INGRESS_CN[s] || s).join(" / ")} 入境盘` : ""}`}</div> : null}
            </>
          );
        })()}
        {seasonal.err ? <div style={{ ...noteStyle, color: DANGER, marginTop: 4 }}>{seasonal.err}</div> : null}
        {seasonal.data ? (
          <div style={{ ...rowStyle, marginTop: 4 }}>
            {INGRESSES.map((ing: any) => {
              const hit = (seasonal.data as any)[ing.term];
              return <div key={ing.term}>{`${SEASON_INGRESS_CN[ing.signKey] || ing.term}：${hit && hit.time ? String(hit.time).slice(0, 16) : "未取数"}`}{referenceLayout && hit?.time && <ShadcnButton unstyled type="button" style={btnStyle} onClick={() => { setIngressTerm(ing.term); void loadEventMoment(hit.time, geo as ElectionGeo, undefined, true).then(ok => { if (ok) setIngressMoment(hit.time); }); }}>起此季盘</ShadcnButton>}</div>;
            })}
          </div>
        ) : <Missing what="四季精确入宫时刻（需点「起四季盘」经后端节气求根）" />}
      </Block>
      {facts ? skeletonBlock(facts) : null}
      {facts ? weatherBlock(facts) : null}
      {facts ? specialAxesBlock(facts) : null}
    </>
  );

  const regionOverviewBlocks = () => (
    <>
      <Block title="地区盘 · 12 世俗宫">
        {facts && facts.houses ? (
          <div style={rowStyle}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => {
              const hi = facts.houses[h];
              const occ = ((hi && hi.planets) || []).filter((k: string) => MUNDANE_MAIN_PLANET_CN[k]).map((k: string) => pcn(k));
              return <div key={h}>{`${h}. ${MUNDANE_HOUSE_MEANINGS[h]} · ${hi && hi.sign ? signCnOf(hi.sign) : "—"} · 宫内星：${occ.length ? occ.join("、") : "—"}`}</div>;
            })}
          </div>
        ) : <Missing what="当前星盘没有宫位数据" />}
      </Block>

      <Block title="时刻校正 · 重定位四轴">
        {facts && facts.meta ? (
          <>
            <div style={rowStyle}>
              {`当前上升 ${facts.meta.ascSign ? signCnOf(facts.meta.ascSign) : "—"} ${facts.meta.ascDegree != null ? `${Number(facts.meta.ascDegree).toFixed(2)}°` : ""}；当前天顶 ${facts.meta.mcLon != null ? signCnOf(SIGN_KEYS[Math.floor((((facts.meta.mcLon % 360) + 360) % 360) / 30)]) : "—"} ${facts.meta.mcLon != null ? `${((((facts.meta.mcLon % 360) + 360) % 360) % 30).toFixed(2)}°` : ""}`}
            </div>
            <div style={noteStyle}>四轴对时刻极敏感（上升约 4 分钟移 1°）。</div>
          </>
        ) : <Missing what="请先起盘查看四轴" />}
        {referenceLayout && <>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 6 }}>
            {([[-30, "−30分"], [-5, "−5分"], [-1, "−1分"], [1, "+1分"], [5, "+5分"], [30, "+30分"]] as Array<[number, string]>).map(([minutes, label]) =>
              <ShadcnButton unstyled key={minutes} type="button" style={btnStyle} onClick={() => { try { changeEventMoment(shiftAstroCivilTime(eventDate, eventTime, `${Math.abs(minutes)}m` as AstroCivilStep, minutes < 0 ? -1 : 1)); } catch (e) { setEventError(String(e)); } }}>{label}</ShadcnButton>)}
          </div>
          <div style={{ ...noteStyle, marginTop: 6 }}>平移建置时刻并重排；取历史事件年比较返照上升与本盘四轴。</div>
          <div style={{ ...titleStyle, marginTop: 10 }}>事件年反推 · 返照收敛检验</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <ShadcnInput unstyled type="number" aria-label="事件检验年份" min={-3000} max={3000} value={rectYearPick} onChange={e => setRectYearPick(Number(e.target.value))} style={{ ...inputStyle, width: 95 }} />
            <ShadcnButton unstyled type="button" style={btnStyle} onClick={() => { if (Number.isInteger(rectYearPick) && rectYearPick >= -3000 && rectYearPick <= 3000 && rectYears.length < 8 && !rectYears.includes(rectYearPick)) setRectYears([...rectYears, rectYearPick]); }}>＋加入</ShadcnButton>
            <ShadcnButton unstyled type="button" style={btnStyle} disabled={rectification.busy} onClick={runRectification}>{rectification.busy ? "检验中…" : "检验"}</ShadcnButton>
          </div>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 5 }}>{rectYears.map(year => <ShadcnButton unstyled key={year} type="button" style={btnStyle} aria-label={`移除事件年 ${year}`} onClick={() => setRectYears(rectYears.filter(item => item !== year))}>{yearLabel(year)} ×</ShadcnButton>)}</div>
          {!rectYears.length && <div style={noteStyle}>选择历史事件年，最多 8 个。</div>}
          {rectification.err && <div role="alert" style={{ ...noteStyle, color: DANGER }}>{rectification.err}</div>}
          {rectification.data && <div style={rowStyle}>{rectification.data.map(row => <div key={row.year}>{`${yearLabel(row.year)} 返照上升 ${((row.asc % 30 + 30) % 30).toFixed(1)}° ${row.hits.length ? `命中${row.hits.join("/")}` : "未中轴"}`}</div>)}<div>{`收敛度 ${rectification.data.filter(row => row.hits.length).length}/${rectification.data.length}（返照上升合本盘四轴 ±3°）`}</div></div>}
        </>}
        <div style={{ ...titleStyle, marginTop: 10 }}>重定位四轴（换地点 · 同时刻）</div>
        {referenceLayout ? <div>选择首都重定位 <XQSelect ariaLabel="选择首都重定位" value={relocCity} disabled={relocated.busy} onChange={value => { const city = MUNDANE_CAPITALS.find((item: any) => item.cn === value); if (city) runRelocation(city); }} options={[{ value: "", label: "选择首都" }, ...MUNDANE_CAPITALS.map((city: any) => ({ value: city.cn, label: city.cn }))]} /></div> : <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
          {MUNDANE_CAPITALS.slice(0, 6).map((c: any) => <ShadcnButton unstyled key={c.cn} type="button" style={btnStyle} disabled={relocated.busy} onClick={() => runRelocation(c)}>{`重定位到${c.cn}`}</ShadcnButton>)}
        </div>}
        {relocated.err ? <div style={{ ...noteStyle, color: DANGER }}>{relocated.err}</div> : null}
        {relocated.data ? <div style={rowStyle}>
          <div>{`${relocCity} 上升 ${relocated.data.meta.ascSign ? signCnOf(relocated.data.meta.ascSign) : "—"} ${((relocated.data.meta.ascLon % 30 + 30) % 30).toFixed(2)}°`}</div>
          <div>{`${relocCity} 天顶 ${signCnOf(SIGN_KEYS[Math.floor((((relocated.data.meta.mcLon % 360) + 360) % 360) / 30)])} ${((relocated.data.meta.mcLon % 30 + 30) % 30).toFixed(2)}°`}</div>
          <div style={noteStyle}>保黄经星位不变，仅四轴和宫位随地点重算。</div>
        </div> : !referenceLayout && <Missing what="重定位四轴（需选首都经后端 relocation 计算）" />}
      </Block>

      {facts ? skeletonBlock(facts) : null}
      {facts ? weatherBlock(facts) : null}
      {facts ? specialAxesBlock(facts) : null}
    </>
  );

  const solunarOverviewBlock = () => {
    const st = describeSolunar(solunarTypeKey, solunarWeights);
    if (!st) return <Block title="恒星派入境 · 概览"><Missing what="盘种（未知 key）" /></Block>;
    const dormant = facts ? isDormantChart(facts, solunarOrb) : null;
    return (
      <Block
        title="恒星派入境 · 概览"
        extra={!referenceLayout && <ShadcnButton unstyled type="button" onClick={() => runIngressRoot("", "solunar")} disabled={ingressRoot.busy} style={btnStyle}>{ingressRoot.busy ? "求根中…" : "排恒星入境盘"}</ShadcnButton>}
      >
        <div style={rowStyle}>{`盘种：${st.cn}`}</div>
        <div style={rowStyle}>{`有效期：${st.span} · 相对强度 ${st.weight}（口径 ${st.weightsCn}）`}</div>
        <div style={noteStyle}>体系：恒星黄道 Fagan/Bradley 差值 · Campanus 卯酉圈量角化 · 角化压倒宫义。</div>
        {ingressRoot.err ? <div style={{ ...noteStyle, color: DANGER }}>{ingressRoot.err}</div> : null}
        {ingressRoot.data ? <div style={rowStyle}>{`入境时刻 ${ingressRoot.data.moment}（恒星黄道 Fagan/Bradley · Campanus）`}</div> : <Missing what="入境精确时刻（需点「排恒星入境盘」经后端求根）" />}
        {dormant == null
          ? <Missing what="休眠判定（需传入按恒星黄道 + Campanus 排出的本盘）" />
          : <div style={rowStyle}>{dormant
            ? `休眠盘：无行星入角（容许 ${solunarOrb}°）——本盘无信息，实务可略过，看下一级时间盘。`
            : "活跃盘：有行星入角，见「角化」页。"}</div>}
        <div style={noteStyle}>时间降阶：年=Capsolar → 季=最近非休眠季太阳入境 → 月=Caplunar → 周=最近非休眠月入境。</div>
      </Block>
    );
  };

  const solunarAngularityBlock = () => {
    if (!facts) return <Block title="角化 Mundoscope"><Missing what="请先起盘" /></Block>;
    const ang = computeAngularity(facts, solunarOrb);
    if (!ang) return <Block title="角化 Mundoscope"><Missing what="本盘（缺行星/宫）" /></Block>;
    const death = rulerDeathSignature(facts, solunarOrb);
    const colorOf = (r: any) => (r.strong ? DANGER : (r.foreground ? "#e67e22" : MUTED));
    return (
      <Block title={`角化 Mundoscope（容许 ${ang.orb}°）`}>
        <div style={noteStyle}>卯酉圈等分量各星到四轴角距——恒星派实务几乎只看「谁紧合四轴」；≤1° 尤强。</div>
        {ang.rows.map((r: any) => (
          <div key={r.planet} style={{ ...rowStyle, color: colorOf(r) }}>
            {`${pcn(r.planet)} 距${r.axisCn} ${r.dist.toFixed(1)}°${r.strong ? "（尤强）" : ""}${r.foreground && r.omen ? ` → ${r.omen.text}` : ""}`}
          </div>
        ))}
        {death ? <div style={{ ...rowStyle, color: DANGER, fontWeight: 700 }}>复合判据命中：土星与太阳皆在角且彼此无相位。</div> : null}
      </Block>
    );
  };

  const horaryBlock = () => {
    if (!facts) return <Block title="世运问判"><Missing what="请先起盘" /></Block>;
    const kindCn = (MUNDANE_HORARY_KINDS.find((k: any) => k.key === mhKind) || {}).cn || mhKind;
    return (
      <Block title={`世运问判 · ${kindCn}`}>
        {mhKind === "war" ? (() => {
          const w = describeWarQuestion(facts);
          if (!w) return <Missing what="一宫主/七宫主（本盘缺宫主）" />;
          return (
            <>
              <div style={rowStyle}>{`己方（一宫主）${w.us.cn} 得分 ${w.us.total}${w.us.items.length ? `（${w.us.items.map((it: any) => `${it.cn} ${it.v > 0 ? `+${it.v}` : it.v}`).join("，")}）` : ""}`}</div>
              <div style={rowStyle}>{`敌方（七宫主）${w.them.cn} 得分 ${w.them.total}${w.them.items.length ? `（${w.them.items.map((it: any) => `${it.cn} ${it.v > 0 ? `+${it.v}` : it.v}`).join("，")}）` : ""}`}</div>
              <div style={rowStyle}>{`月亮（公众/事态）得分 ${w.moon ? w.moon.score : "未取数"}`}</div>
              <div style={rowStyle}>{w.verdict.text}</div>
              <div style={noteStyle}>{w.note}</div>
            </>
          );
        })() : mhKind === "weather" ? (() => {
          const wq = describeWeatherQuestion(facts);
          if (!wq) return <Missing what="本盘（缺行星）" />;
          return (
            <>
              <div style={rowStyle}>{`月所在宿：${wq.moonMansion || "未取数"}`}</div>
              {wq.angular.length
                ? wq.angular.map((a: any) => <div key={a.planet} style={rowStyle}>{`临角 ${a.cn}（第${a.house}宫）：${a.text}`}</div>)
                : <div style={rowStyle}>无行星临角。</div>}
              <div style={rowStyle}>{wq.tone}</div>
              <div style={noteStyle}>{wq.note}</div>
            </>
          );
        })() : (() => {
          const pq = describePriceQuestion(facts);
          if (!pq) return <Missing what="二/八/十一宫主（本盘缺宫主）" />;
          return (
            <>
              {pq.wealth.map((x: any) => (
                <div key={x.house} style={rowStyle}>
                  {`第 ${x.house} 宫主（财货）${x.strength.cn} 得分 ${x.strength.score}${x.strength.items.length ? `（${x.strength.items.map((it: any) => `${it.cn} ${it.v > 0 ? `+${it.v}` : it.v}`).join("，")}）` : ""}`}
                </div>
              ))}
              <div style={rowStyle}>{pq.trend.text}</div>
              <div style={{ ...rowStyle, color: pq.cropRisk ? DANGER : undefined }}>{pq.cropNote}</div>
              <div style={noteStyle}>{pq.note}</div>
            </>
          );
        })()}
      </Block>
    );
  };

  const vedicOverviewBlocks = () => {
    const moonNak = (facts && facts.planets && facts.planets.moon && facts.planets.moon.lon != null)
      ? (() => { const i = Math.floor((((facts.planets.moon.lon % 360) + 360) % 360) / (13 + 20 / 60)); return { idx: i, cn: NAKSHATRA_27[i], key: NAK_KEYPOINTS[i] || null }; })()
      : null;
    return (
      <>
        <Block
          title="吠陀世运 · 年度盘"
          extra={!referenceLayout && <ShadcnButton unstyled type="button" onClick={() => runIngressRoot("ingress_0", "vedic")} disabled={ingressRoot.busy} style={btnStyle}>{ingressRoot.busy ? "求根中…" : "排梅沙入境"}</ShadcnButton>}
        >
          <div style={noteStyle}>梅沙入境（恒星太阳过 0° 恒星白羊，约 4 月 13–14）为年度主盘；全程恒星黄道 Lahiri。</div>
          {ingressRoot.err ? <div style={{ ...noteStyle, color: DANGER }}>{ingressRoot.err}</div> : null}
          {ingressRoot.data ? <div style={rowStyle}>{`当前入境时刻：${ingressRoot.data.moment}`}</div> : <Missing what="梅沙入境精确时刻（需点按钮经后端求根）" />}
          {moonNak
            ? <div style={rowStyle}>{`盘中月宿：${moonNak.cn}（第 ${moonNak.idx + 1} 宿）${moonNak.key ? ` ${moonNak.key}` : ""}`}</div>
            : <Missing what="请先起盘查看月亮黄经" />}
        </Block>
        <MunthaBlock yearNow={yearNow} />
      </>
    );
  };

  const vedicNavanayakaBlock = () => {
    const nv = navanayaka.data;
    return (
      <Block title="年之九主" extra={<ShadcnButton unstyled type="button" onClick={runNavanayaka} disabled={navanayaka.busy} style={btnStyle}>{navanayaka.busy ? "计算中…" : "计算年之九主"}</ShadcnButton>}>
        <div style={noteStyle}>按九事件（阴历年首 + 八次恒星入境）所在星期之主定各职。</div>
        {navanayaka.err ? <div style={{ ...noteStyle, color: DANGER }}>{navanayaka.err}</div> : null}
        {nv ? (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, margin: "6px 0" }}>
              {nv.offices.map((o: any) => (
                <div key={o.key} style={{ border: `1px solid ${BORDER}`, borderRadius: 8, padding: "4px 6px", textAlign: "center" }}>
                  <div style={{ fontSize: 12, fontWeight: 700 }}>{`${o.cn}${o.cnVariant ? `/${o.cnVariant}` : ""}`}</div>
                  <div style={{ fontSize: 12.5 }}>{`${o.lord ? pcnV(o.lord) : "待定"}${o.moment ? `（${String(o.moment).slice(0, 16)}）` : ""}`}</div>
                  <div style={{ fontSize: 10.5, color: MUTED }}>{o.domain}</div>
                </div>
              ))}
            </div>
            {nv.readings.map((t: string, i: number) => <div key={i} style={rowStyle}>{t}</div>)}
            <div style={noteStyle}>{NAVANAYAKA_NOTES.join(" ")}</div>
          </>
        ) : <Missing what="年之九主（需点按钮经后端入境求根）" />}
      </Block>
    );
  };

  const vedicDashaBlock = () => {
    const r = (facts && facts.planets && facts.planets.moon && facts.planets.moon.lon != null)
      ? vimshottariFromMoon(
        facts.planets.moon.lon,
        ingressRoot.data && ingressRoot.data.moment ? String(ingressRoot.data.moment).slice(0, 10) : `${yearNow}-04-14`,
        vedicYearLen === 360 ? 360 : 365.2425,
      )
      : null;
    return (
      <Block title="世运大运（Vimshottari）">
        <div style={noteStyle}>{`年长口径 ${vedicYearLen === 360 ? "360（传统）" : "365.2425（现代）"}；起运以盘中恒星月亮所在宿。`}</div>
        {!r ? <Missing what="请先起盘查看月亮黄经" /> : (
          <>
            <div style={rowStyle}>{`起运主 ${pcnV(r.lordKey)}（月在第 ${r.nakIdx + 1} 宿，余额 ${(r.balanceRatio * 100).toFixed(1)}%）· 九主合 120 年循环`}</div>
            {r.periods.map((p: any) => (
              <div key={`${p.key}-${p.fromYear}`} style={rowStyle}>{`${p.cn} 大运 ${p.fromYear}–${p.toYear}：${p.meaning}`}</div>
            ))}
            <div style={noteStyle}>子期 =（子主年/120）× 大期年；建国时刻常有争议，须与入境/食/会合/流运合参。</div>
          </>
        )}
      </Block>
    );
  };

  const vedicKpBlock = () => {
    const rows: any[] = [];
    if (facts && facts.planets) {
      ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"].forEach((k) => {
        const p = facts.planets[k];
        if (p && p.lon != null) rows.push({ k, ...kpSubLordAt(p.lon) });
      });
    }
    return (
      <Block title="KP 副主链（243 副）">
        {rows.length
          ? rows.map((r) => (
            <div key={r.k} style={rowStyle}>{`${pcnV(r.k)} · 所在宿 ${NAKSHATRA_27[r.nakIdx]} · 宿主 ${pcnV(r.starLord)} · 副主 ${pcnV(r.subLord)}`}</div>
          ))
          : <Missing what="请先起盘查看七曜黄经" />}
        {KP_NOTES.map((t: string, i: number) => <div key={i} style={noteStyle}>{t}</div>)}
      </Block>
    );
  };

  const vedicWeatherBlock = () => {
    const cols = buildSaptaNadi();
    const delivery = garbhaDate ? garbhaDeliveryDate(garbhaDate) : null;
    return (
      <Block title="天气与农业">
        <div style={rowStyle}>{`云之孕（孕期固定 ${GARBHA_CONST.gestationDays} 日）`}</div>
        <div style={noteStyle}>{GARBHA_CONST.note}</div>
        <div style={{ display: "flex", gap: 6, alignItems: "center", margin: "6px 0", flexWrap: "wrap" }}>
          <ShadcnInput unstyled aria-label="受孕日" style={{ ...inputStyle, width: 150 }} placeholder="受孕日 YYYY-MM-DD" value={garbhaDate} onChange={(e) => setGarbhaDate(e.target.value)} />
          <span style={rowStyle}>{delivery ? `→ 预测降雨日 ${delivery}` : "→ 预测降雨日 未取数"}</span>
        </div>
        <div style={noteStyle}>{`${GARBHA_OMENS.good} ${GARBHA_OMENS.bad}`}</div>
        <div style={{ ...rowStyle, marginTop: 6 }}>七潮盘（自昴宿区蛇行 28 宿入 7 列）</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
          {SAPTA_NADI_COLS.map((c: any, ci: number) => (
            <div key={c.key} style={{ border: `1px solid ${BORDER}`, borderRadius: 6, padding: "3px 2px", textAlign: "center" }}>
              <div style={{ fontSize: 10, fontWeight: 700 }}>{c.cn}</div>
              {(cols[ci] || []).map((n: string, i: number) => <div key={i} style={{ fontSize: 9.5, color: MUTED }}>{n}</div>)}
            </div>
          ))}
        </div>
        <div style={noteStyle}>{SAPTA_NADI_READING}</div>
        <div style={{ ...rowStyle, marginTop: 6 }}>物价通则</div>
        <div style={noteStyle}>{`商品配座（古籍例：金=白羊与摩羯）。${ARGHA_RULES.rule}`}</div>
      </Block>
    );
  };

  const vedicTransitBlock = () => (
    <Block title="过境与分野">
      <div style={rowStyle}>土木过境通则</div>
      {TRANSIT_RULES.map((r: any, i: number) => <div key={i} style={rowStyle}>{`${r.cn} · ${r.span} · ${r.effect}`}</div>)}
      <div style={{ ...rowStyle, marginTop: 6 }}>食与彗星</div>
      {ECLIPSE_VEDIC_RULES.map((t: string, i: number) => <div key={i} style={rowStyle}>· {t}</div>)}
      <div style={{ ...rowStyle, marginTop: 6 }}>龟形分野（座级 · 古籍已给数例）</div>
      <div style={rowStyle}>{KURMA_MODERN.map((k: any) => `${signCnOf(k.sign)} = ${k.region}`).join(" · ")}</div>
      <div style={{ ...noteStyle, marginTop: 4 }}>{KURMA_DISCLAIMER}</div>
    </Block>
  );

  const greatYearBlock = () => {
    const r = computeCurrentAge(yearNow, "fagan");
    return (
      <Block title="大年与时代">
        <div style={noteStyle}>
          {`岁差周期(大年)≈ ${GREAT_YEAR_CONST.precessionYears.toLocaleString()} 年（常圆整 ${GREAT_YEAR_CONST.roundedYears.toLocaleString()}）；柏拉图月(一个时代)≈ ${GREAT_YEAR_CONST.platonicMonthYears.join("–")} 年；春分点以约 ${GREAT_YEAR_CONST.rateArcsecPerYear}″/年西退。${AGE_SEQUENCE_NOTE}`}
        </div>
        <div style={{ ...rowStyle, fontWeight: 600, color: GOLD, margin: "6px 0" }}>
          {`${yearNow} 年春分点 · 恒星${r.signCn} ${r.degInSign.toFixed(2)}° → 当前为${r.currentAgeCn}`}
        </div>
        <div style={noteStyle}>
          {`差值 ${r.ayanamsa.toFixed(3)}°（Fagan/Bradley 锚点线性近似）。${r.equalBoundaryYear ? `按等分 30° 口径，春分点退入宝瓶约在 ${r.equalBoundaryYear} 年。` : "春分点已入宝瓶区间。"}`}
        </div>
        <div style={{ ...rowStyle, fontWeight: 600, marginTop: 6 }}>时代边界三法</div>
        {AGE_BOUNDARY_METHODS.map((m: any) => (
          <div key={m.key} style={{ ...rowStyle, borderTop: `1px solid ${BORDER}`, paddingTop: 4, marginTop: 4 }}>
            <div>{`${m.cn} · ${m.boundary}`}</div>
            <div style={noteStyle}>{m.how}</div>
          </div>
        ))}
        <div style={{ ...rowStyle, marginTop: 6 }}>{`宝瓶座时代各家定年（统计区间 ${AGE_CLAIMS_RANGE}）`}</div>
        {AGE_CLAIMS.map((c: any) => <div key={c.key} style={noteStyle}>{`· ${c.year}：${c.basis}`}</div>)}
        <div style={{ ...noteStyle, marginTop: 4 }}>{TIDAL_NOTE}</div>
      </Block>
    );
  };

  const barbaultBlock = () => (
    <Block
      title="Barbault 行星周期指数"
      extra={<ShadcnButton unstyled type="button" onClick={runBarbault} disabled={barbault.busy} style={btnStyle}>{barbault.busy ? "计算中…" : "绘制"}</ShadcnButton>}
    >
      <div style={noteStyle}>{`取慢星两两黄经角距之和成「聚散」曲线（${BARBAULT_SETS[0].cn}）；低谷=聚集（危机），高峰=四散（扩张）。`}</div>
      {barbault.err ? <div style={{ ...noteStyle, color: DANGER }}>{barbault.err}</div> : null}
      {barbault.data ? (() => {
        const pts: any[] = barbault.data.points;
        let lo = pts[0]; let hi = pts[0];
        pts.forEach((p) => { if (p.index < lo.index) lo = p; if (p.index > hi.index) hi = p; });
        return (
          <div style={rowStyle}>
            <div>{`最深谷（聚集）${yearLabel(lo.year)}-${String(lo.month).padStart(2, "0")}（${Math.round(lo.index)}°）`}</div>
            <div>{`最高峰（四散）${yearLabel(hi.year)}-${String(hi.month).padStart(2, "0")}（${Math.round(hi.index)}°）`}</div>
            <div style={noteStyle}>{`${pts.length} 点（Rust swisseph 精算，地心黄经）。`}</div>
          </div>
        );
      })() : <Missing what="Barbault 指数（需点「绘制」经后端计算）" />}
    </Block>
  );

  const greatConjBlocks = () => {
    const table = GREAT_CONJ_TABLE as any[];
    const eras = computeConjunctionEras(table);
    return (
      <>
        <Block
          title="行星周期 · 木土大合相"
          extra={<ShadcnButton unstyled type="button" onClick={runGreatConj} disabled={greatConj.busy} style={btnStyle}>{greatConj.busy ? "计算中…" : "精算 1600–2100"}</ShadcnButton>}
        >
          <div style={noteStyle}>木土合约 20 年一会、约 200 年轮转一象（大三合）；下方静态参考纪年表逐行随包，实时精算走 Rust swisseph。</div>
          {greatConj.err ? <div style={{ ...noteStyle, color: DANGER }}>{greatConj.err}</div> : null}
          {greatConj.data ? (
            <div style={rowStyle}>
              {`共 ${greatConj.data.length} 次（Rust swisseph 精算）；首 ${yearLabel(greatConj.data[0].year)}，末 ${yearLabel(greatConj.data[greatConj.data.length - 1].year)}`}
            </div>
          ) : <Missing what="实时木土大合相（需点「精算」经后端计算）" />}
        </Block>

        <Block title="历史会合分期">
          <div style={noteStyle}>按元素分期并标变迁点（名义周期 ↔ 天文实测并列）：约 20 年君王兴替、约 240 年换元素、约 960 年走遍四元素回火。</div>
          <div style={rowStyle}>{`分期：${eras.segments.map((s: any) => `${s.elementCn}象 ${yearLabel(s.from)}–${yearLabel(s.to)}`).join("；")}`}</div>
          <div style={rowStyle}>{`变迁点：${eras.marks.map((m: any) => `${yearLabel(m.year)} ${m.elementCn}象(${m.kind})`).join("；") || "（区间内无变迁）"}`}</div>
          <div style={{ ...rowStyle, marginTop: 6 }}>三层周期</div>
          {CONJUNCTION_LAYERS.map((l: any) => (
            <div key={l.key} style={{ ...rowStyle, borderTop: `1px solid ${BORDER}`, paddingTop: 3 }}>
              {`${l.cn} · 名义 ${l.nominalYears} 年 / 实 ${l.observedYears} · ${l.meaning}`}
            </div>
          ))}
          <div style={{ ...rowStyle, marginTop: 6 }}>平行三元</div>
          {PARALLEL_TRIADS.map((t: any) => (
            <div key={t.key} style={rowStyle}>{`${t.cn} · ${glyphOf(t.p1)}×${glyphOf(t.p2)} · ${t.note}`}</div>
          ))}
          <div style={{ ...rowStyle, marginTop: 6 }}>参考纪年表（1603–2100 静态对照）</div>
          {table.map((row: any) => (
            <div key={row.year} style={rowStyle}>{`${row.year} · ${row.deg}° ${signCnOf(row.sign)} · ${row.element} · ${row.note || ""}`}</div>
          ))}
        </Block>
      </>
    );
  };

  // ─────────────────────────── 分派 ───────────────────────────
  const body = (() => {
    if (type === "cycles") {
      if(activeTab==='cycletables')return <MundaneCycleTables params={cycleParams} active={calculationVisible} settings={caseCycleSettings??undefined} years={caseCycleYears?cycleYears:undefined} onSettingsChange={caseCycleSettings?setCaseCycleSettings:undefined} onYearsChange={caseCycleYears?years=>setCaseCycleYears(old=>({...old,[cycleSource]:years})):undefined}/>;
      if (referenceLayout) return null;
      if (activeTab === "greatyear") return greatYearBlock();
      if (activeTab === "barbault") return barbaultBlock();
      return greatConjBlocks();
    }
    if (activeTab === "judge") return judgeBlocks();
    if (activeTab === "choro") return chorographyBlock();
    if (activeTab === "stars") return starsBlock();
    if (activeTab === "prog") return progressionBlock();
    if (type === "solunar") return activeTab === "angularity" ? solunarAngularityBlock() : solunarOverviewBlock();
    if (type === "vedicmundane") {
      if (activeTab === "navanayaka") return vedicNavanayakaBlock();
      if (activeTab === "dasha") return vedicDashaBlock();
      if (activeTab === "kp") return vedicKpBlock();
      if (activeTab === "weather") return vedicWeatherBlock();
      if (activeTab === "transit") return vedicTransitBlock();
      return vedicOverviewBlocks();
    }
    if (type === "mundanehorary") return horaryBlock();
    if (type === "region") return regionOverviewBlocks();
    if (type === "newmoon" || type === "fullmoon" || type === "solecl" || type === "lunecl") return scanBlocks();
    return ingressOverviewBlocks();
  })();

  const orbLive = type === "solecl" || type === "lunecl";
  const ruleLive = type === "ingress";

  const controls = (
      <div className={referenceLayout ? "mundane-settings-grid" : undefined} style={{ display: "grid", gridTemplateColumns: referenceLayout ? "repeat(2, minmax(0,1fr))" : "repeat(auto-fit, minmax(150px,1fr))", gap: 8, fontSize: 12.5 }}>
        <div style={{ display: "grid", gap: 3 }}>
          世运规则集
          <XQSelect ariaLabel="世运规则集" value={rulesetKey} onChange={value => { setRulesetKey(value); if (referenceLayout) MUNDANE_PAGE_SETTINGS.save({ mundaneRuleset: value }); }} options={MUNDANE_RULESETS.map((r: any) => ({ value: r.key, label: r.label, shortLabel: referenceLayout ? r.short : undefined }))} /></div>
        <div style={{ display: "grid", gap: 3 }} title={orbLive ? undefined : "只作用于日食/月食盘的受冲行星判定；当前盘型不读此档"}>
          判读容许度
          <XQSelect ariaLabel="判读容许度" value={orbScheme} disabled={!orbLive} onChange={value => { setOrbScheme(value); if (referenceLayout) MUNDANE_PAGE_SETTINGS.save({ mundaneOrbScheme: value }); }} options={[{ value: "auto", label: "随流派（默认）", shortLabel: referenceLayout ? "随流派" : undefined }, { value: "moiety", label: MUNDANE_ORB_SCHEME_CN.moiety }, { value: "by_aspect", label: MUNDANE_ORB_SCHEME_CN.by_aspect }]} /></div>
        <div style={{ display: "grid", gap: 3 }} title={ruleLive ? undefined : "只作用于入宫盘的年盘概要；当前盘型不读此档"}>
          入境主管制
          <XQSelect ariaLabel="入境主管制" value={ingressRule} disabled={!ruleLive} onChange={value => { setIngressRule(value); if (referenceLayout) MUNDANE_PAGE_SETTINGS.save({ mundaneIngressRule: value }); }} options={[{ value: "auto", label: "随流派（默认）", shortLabel: referenceLayout ? "随流派" : undefined }, ...Object.entries(MUNDANE_INGRESS_RULE_CN).map(([value, label]) => ({ value, label: String(label) }))]} /></div>
        <div style={{ display: "grid", gap: 3 }}>
          世俗盘类型
          <XQSelect ariaLabel="世俗盘类型" value={type} onChange={value => { if (referenceLayout) cancelPendingEvent(); setType(value); }} options={MUNDANE_TYPES.map((t: any) => ({ value: t.key, label: t.label }))} /></div>
        {type === "solunar" ? (
          <>
            <div style={{ display: "grid", gap: 3 }}>
              恒星入境盘种
              <XQSelect ariaLabel="恒星入境盘种" value={solunarTypeKey} onChange={value => { if (referenceLayout) cancelPendingEvent(); setSolunarTypeKey(value); }} options={SOLUNAR_TYPES.map((t: any) => ({ value: t.key, label: t.cn }))} /></div>
            <div style={{ display: "grid", gap: 3 }}>
              强度口径
              <XQSelect ariaLabel="强度口径" value={solunarWeights} onChange={value => { setSolunarWeights(value); if (referenceLayout) MUNDANE_PAGE_SETTINGS.save({ solunarWeights: value }); }} options={Object.keys(SOLUNAR_WEIGHTS).map(value => ({ value, label: (SOLUNAR_WEIGHTS as any)[value].cn }))} /></div>
            <div style={{ display: "grid", gap: 3 }}>
              角化容许
              <XQSelect ariaLabel="角化容许" value={solunarOrb} onChange={value => { setSolunarOrb(value); if (referenceLayout) MUNDANE_PAGE_SETTINGS.save({ solunarOrb: value }); }} options={ANGULARITY_ORBS.map((o: any) => ({ value: o.orb, label: o.cn }))} /></div>
          </>
        ) : null}
        {referenceLayout && type === "solunar" && <div style={{ gridColumn: "1 / -1", display: "grid", gap: 6 }}>
          <label>年份<Input unstyled type="number" aria-label="恒星入境年份" min={-3000} max={3000} value={solunarYear} onChange={e => { cancelPendingEvent(); setSolunarYear(Number(e.target.value)); }} /></label>
          <ShadcnButton size="sm" disabled={ingressRoot.busy || eventBusy} onClick={() => runIngressRoot("", "solunar")} variant="outline" type="button">{ingressRoot.busy ? "求根中…" : "排恒星入境盘"}</ShadcnButton>
        </div>}
        {referenceLayout && type === "vedicmundane" && <div style={{ gridColumn: "1 / -1", display: "grid", gap: 6 }}>
          <label>年份<Input unstyled type="number" aria-label="吠陀年份" min={-3000} max={3000} value={vedicYear} onChange={e => { cancelPendingEvent(); setVedicYear(Number(e.target.value)); }} /></label>
          <ShadcnButton size="sm" disabled={ingressRoot.busy || eventBusy} onClick={() => runIngressRoot("ingress_0", "vedic")} variant="outline" type="button">排梅沙入境（年度主盘）</ShadcnButton>
          <div className="election-reference-row">{[["ingress_90", "夏季盘"], ["ingress_180", "秋季盘"], ["ingress_270", "冬季盘"]].map(([key, label]) => <ShadcnButton size="sm" key={key} disabled={ingressRoot.busy || eventBusy} onClick={() => runIngressRoot(key, "vedic")} variant="outline" type="button">{label}</ShadcnButton>)}</div>
        </div>}
        {type === "vedicmundane" ? (
          <div style={{ display: "grid", gap: 3 }}>
            大运年长口径
            <XQSelect ariaLabel="大运年长口径" value={vedicYearLen} onChange={value => { setVedicYearLen(value); if (referenceLayout) MUNDANE_PAGE_SETTINGS.save({ vedicDashaYearLen: value }); }} options={[{ value: 365.2425, label: "365.2425（现代）" }, { value: 360, label: "360（传统）" }]} /></div>
        ) : null}
        {type === "mundanehorary" ? (
          <div style={{ display: "grid", gap: 3 }}>
            问题类型
            <XQSelect ariaLabel="问题类型" value={mhKind} onChange={setMhKind} options={MUNDANE_HORARY_KINDS.map((k: any) => ({ value: k.key, label: k.cn }))} /></div>
        ) : null}
        {referenceLayout && type === "region" && <div style={{ gridColumn: "1 / -1", display: "grid", gap: 6 }}>
          <div>选择地区盘<XQSelect ariaLabel="选择地区盘" value={regionKey} onChange={applyRegion} options={[{ value: "", label: "选择地区盘" }, ...Object.entries(regions).map(([value, rec]) => ({ value, label: rec.cn }))]} /></div>
          {regionKey && (regionCandidates(regionKey) || []).length > 1 && <div>建置时刻候选<XQSelect ariaLabel="建置时刻候选" value={regionCandidate} onChange={value => applyRegion(regionKey, value)} options={regionCandidates(regionKey).map((item: any) => ({ value: item.key, label: item.label }))} /></div>}
          {regionKey && regionCandidate && <div style={noteStyle}>{(regionCandidates(regionKey) || []).find((item: any) => item.key === regionCandidate)?.note}</div>}
          <ShadcnButton size="sm" onClick={() => { setRegionAddOpen(!regionAddOpen); setRegionError(""); }} variant="outline" type="button">{regionAddOpen ? "收起" : "＋ 存当前盘为地区盘"}</ShadcnButton>
          {regionAddOpen && <div style={{ display: "grid", gap: 6 }}><div style={noteStyle}>先用上方时间和地点设置建置时刻，再命名保存。</div>
            <div>首都速填<XQSelect ariaLabel="首都速填" defaultValue="" onChange={applyCapital} options={[{ value: "", label: "选择首都" }, ...MUNDANE_CAPITALS.map((item: any) => ({ value: item.cn, label: item.cn }))]} /></div>
            <Input unstyled aria-label="地区 / 事件名称" placeholder="地区 / 事件名称" value={regionName} onChange={e => setRegionName(e.target.value)} onKeyDown={e => { if (e.key === "Enter") saveCurrentRegion(); }} />
            <ShadcnButton size="sm" disabled={eventBusy} onClick={saveCurrentRegion} variant="outline" type="button">保存当前盘为地区盘</ShadcnButton>{regionError && <p role="alert">{regionError}</p>}
          </div>}
        </div>}
        {referenceLayout && type === "ingress" && <div style={{ gridColumn: "1 / -1", display: "grid", gap: 6 }}>
          <div>入宫节气<XQSelect ariaLabel="入宫节气" value={ingressTerm} onChange={value => { cancelPendingEvent(); setIngressTerm(value); }} options={INGRESSES.map((item: any) => ({ value: item.term, label: item.label }))} /></div>
          <label>年份<Input unstyled type="number" aria-label="入宫年份" min={-3000} max={3000} value={eventYear} onChange={e => { cancelPendingEvent(); setEventYear(Number(e.target.value)); }} /></label>
          <ShadcnButton size="sm" disabled={eventBusy} onClick={() => void castIngress()} variant="outline" type="button">{eventBusy ? "排盘中…" : "排入宫盘"}</ShadcnButton>
        </div>}
        {referenceLayout && ["newmoon", "fullmoon", "solecl", "lunecl"].includes(type) && <div style={{ gridColumn: "1 / -1", display: "grid", gap: 6 }}>
          <label>年份<Input unstyled type="number" aria-label="事件年份" min={-3000} max={3000} value={eventYear} onChange={e => { cancelPendingEvent(); setEventYear(Number(e.target.value)); }} /></label>
          <ShadcnButton size="sm" disabled={scan.busy} onClick={runScan} variant="outline" type="button">{scan.busy ? "扫描中…" : `扫描当年${scanEventName}`}</ShadcnButton>
          {scanEventList()}
        </div>}
        {!referenceLayout && <div style={{ gridColumn: "1 / -1", ...noteStyle }}>
          {`年份 ${yearNow} · 时区 ${zoneUse} · 经度 ${geo.lon == null ? "未取数" : geo.lon} · 纬度 ${geo.lat == null ? "未取数" : geo.lat}`}
        </div>}
      </div>
  );

  const settingsContent = referenceLayout ? <section data-workbench-settings="" aria-label="世俗设置" className="election-reference-settings"><h2>世俗设置</h2>
        <XQSideSection title="时间与地点" collapsible={false}>
          <CivilTimeGroup zone={eventZone} stepper={<CivilTimeStepper step={step} onStepChange={setStep} stepLabel="世俗时间步长"
            onShift={direction => { try { changeEventMoment(shiftAstroCivilTime(eventDate,eventTime,step,direction)); } catch (e) { setEventError(String(e)); } }}
            onNow={() => { try { changeEventMoment(chartZoneCurrentCivil(new Date(),eventZone)); } catch (e) { setEventError(String(e)); } }}
            onApply={() => { void loadEventMoment(`${eventDate} ${eventTime}`); }} />}>
            <DivinationTimeField label="世俗" value={{ date: eventDate, time: eventTime, zone: eventZone }} step={step} onStepChange={setStep}
              onShift={direction => { try { changeEventMoment(shiftAstroCivilTime(eventDate, eventTime, step, direction)); } catch (e) { setEventError(String(e)); } }}
              onNow={() => { try { changeEventMoment(chartZoneCurrentCivil(new Date(), eventZone)); } catch (e) { setEventError(String(e)); } }}
              onCommit={next => { setEventDate(next.date); setEventTime(next.time); setEventZone(next.zone); void loadEventMoment(`${next.date} ${next.time}`, { ...geo, zone: next.zone }); }} />
          </CivilTimeGroup>
          <ShadcnButton size="sm" onClick={() => { try { changeEventMoment(chartZoneCurrentCivil(new Date(), eventZone)); } catch (e) { setEventError(String(e)); } }} variant="outline" type="button">此刻起盘</ShadcnButton>
          <CivilPlaceField cityName={cityName} longitude={eventLon} latitude={eventLat}
            aria-label="选择地点" onClick={() => setPickerOpen(true)} />
        </XQSideSection><XQSideSection title="世俗盘设置" storageKey="mundane.options">{controls}</XQSideSection>
      <XQSideSection title="盘面参数" storageKey="mundane.display">
        <div className="mundane-chart-options">
        <div>黄道<XQSelect ariaLabel="世俗黄道" value={zodiacal ? `sidereal:${ayanamsa}` : "tropical"} onChange={value => { const z = value === "tropical" ? 0 : 1; const a = z ? value.slice(9) : ayanamsa; setZodiacal(z); setAyanamsa(a); MUNDANE_PAGE_SETTINGS.save({ zodiacal: z, siderealAyanamsa: z ? a : "" }); void loadEventMoment(`${eventDate} ${eventTime}`, { ...geo, zodiacal: z, siderealAyanamsa: z ? a : "" } as ElectionGeo); }} options={[{ value: "tropical", label: "回归黄道" }, ...ASTRO_SIDEREAL_AYANAMSA_OPTIONS.map(item => ({ value: `sidereal:${item.value}`, label: `恒星黄道 · ${item.label}` }))]} /></div>
        <div>宫制<XQSelect ariaLabel="世俗宫制" value={houseSystem} onChange={h => { setHouseSystem(h); MUNDANE_PAGE_SETTINGS.save({ hsys: h }); void loadEventMoment(`${eventDate} ${eventTime}`, { ...geo, hsys: h } as ElectionGeo); }} options={ASTRO_FULL_HOUSE_SYSTEMS.map(item => ({ value: item.value, label: item.label }))} /></div>
        <div>外环样式<XQSelect ariaLabel="世俗外环样式" value={wheelSettings.ringStyle} disabled={wheelArt !== "classic"} onChange={writeRingStyle} options={[{ value: "current", label: "清简" }, { value: "original", label: "经典" }]} /></div>
        <div>盘面美术<XQSelect ariaLabel="世俗盘面美术" value={wheelArt} onChange={writeWheelArt} options={WHEEL_ART_OPTIONS.map(item => ({ value: item.value, label: item.label }))} /></div>
        </div>
        {zodiacal === 1 && ayanamsa === "user" && <CustomAyanamsaFields label="世俗" value={customAyanamsa} onApply={next => { setCustomAyanamsa(next); void loadEventMoment(`${eventDate} ${eventTime}`, { ...geo, ...next } as ElectionGeo); }} />}
        <ShadcnButton size="sm" onClick={() => void loadEventMoment(`${eventDate} ${eventTime}`)} variant="outline" type="button">重算星盘</ShadcnButton><ShadcnButton size="sm" onClick={() => setGlossaryOpen(true)} variant="outline" type="button">术语速查</ShadcnButton>
        <ShadcnButton size="sm" disabled={!canSaveCase} onClick={() => { setCaseName(`世俗 ${eventDate} ${eventTime}`); setCaseNotes(""); setCaseError(""); setCaseMessage(""); setCaseOpen(true); }} variant="outline" type="button">存为事件盘</ShadcnButton>

      </XQSideSection>{missingSavedCustom && !eventError && <p role="alert">自定义岁差缺少参考历元或角度；请填写后重新起盘。</p>}{eventBusy && <p role="status">正在起盘…</p>}{eventError && <p role="alert">{eventError}</p>}
      {glossaryOpen && <DivinationGlossary onClose={() => setGlossaryOpen(false)} />}
      <XQModal open={caseOpen} title="存为事件盘" width={420} closable={!caseBusy} onClose={() => { if (!caseBusy) setCaseOpen(false); }} footer={<>
        <ShadcnButton disabled={caseBusy} onClick={() => setCaseOpen(false)} variant="outline" type="button">取消</ShadcnButton><ShadcnButton variant="default" loading={caseBusy} disabled={!canSaveCase} onClick={() => void saveCase()} type="button">保存事件盘</ShadcnButton>
      </>}><div className="election-modal-content">
        <label>事件名称<XQInput aria-label="事件名称" maxLength={80} value={caseName} onChange={e => setCaseName(e.target.value)} /></label>
        <label>备注<XQTextArea aria-label="备注" maxLength={20000} value={caseNotes} onChange={e => setCaseNotes(e.target.value)} /></label>
        <p>{eventDate} {eventTime} · {cityName || `${eventLon} / ${eventLat}`} · {eventZone}</p>
        {caseError && <p role="alert">{caseError}</p>}
      </div></XQModal>
      <CityPickerModal staged isOpen={pickerOpen} resetOnReopen applySelectedZone timeZoneDate={eventDate} initialCityName={cityName || "当前地点"} initialLatitude={Number.isFinite(Number(eventLat)) ? Number(eventLat) : undefined} initialLongitude={Number.isFinite(Number(eventLon)) ? Number(eventLon) : undefined} initialZone={eventZone} onCancel={() => setPickerOpen(false)} onConfirm={location => {
        const nextZone = location.zone || eventZone, nextLat = String(location.latitude), nextLon = String(location.longitude);
        setEventZone(nextZone); setEventLat(nextLat); setEventLon(nextLon); setEventGpsLat(location.latitude); setEventGpsLon(location.longitude); setCityName(location.fullName || location.city || ""); setPickerOpen(false);
        void loadEventMoment(`${eventDate} ${eventTime}`, { ...geo, zone: nextZone, lat: nextLat, lon: nextLon, gpsLat: nextLat, gpsLon: nextLon } as ElectionGeo);
      }} /></section> : controls;
  const stage = <section className="election-reference-wheel" aria-label="世俗盘面" aria-busy={eventBusy}>
    <WorkbenchCanvas fit="square">
      {value ? <AstroWheel showToolbar={false} showLegend={false} onToggleAspectLines={toggleRelativeAspectLines} chartData={{ result: value, params: value.params }} ariaLabel="世俗星盘" settings={{ ...wheelSettings, wheelStyle: wheelArt, referencePalette: true }} onCycleWheelStyle={writeWheelArt} /> : <div className="election-wheel-empty" />}
    </WorkbenchCanvas>
    {phone && <div className="election-mobile-stage-controls">
      <p>世俗时间：{eventDate} {eventTime} · {eventZone}</p>
      <ShadcnButton disabled={eventBusy} onClick={() => { try { changeEventMoment(chartZoneCurrentCivil(new Date(), eventZone)); } catch (e) { setEventError(String(e)); } }} variant="outline" type="button">此刻起盘</ShadcnButton>
      {eventBusy && <p role="status">正在起盘…</p>}
      {missingSavedCustom && !eventError && <p role="alert">自定义岁差缺少参考历元或角度；请填写后重新起盘。</p>}
      {eventError && <p role="alert">{eventError}</p>}
    </div>}
  </section>;
  const details = <div aria-label={referenceLayout ? "世俗判读" : undefined} className={referenceLayout ? "election-reference-judgment" : undefined}>
      <Tabs unstyled className="mundane-detail-tabs" style={{minWidth:0,maxWidth:'100%'}} value={activeTab} onValueChange={next => { if (typeof next === "string") setTab(next); }}>
        <TabsList unstyled aria-label="世俗占星页签" onKeyDownCapture={(event: KeyboardEvent<HTMLDivElement>) => {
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
          event.preventDefault(); event.stopPropagation(); setTab(tabs[next].key); buttons[next].focus();
        }} style={{ display: "flex", flexWrap: referenceLayout ? "nowrap" : "wrap", gap: 6, margin: "8px 0", overflowX: referenceLayout ? "auto" : undefined, minWidth: 0 }}>
          {tabs.map(t => <TabsTrigger unstyled key={t.key} value={t.key} style={referenceLayout
            ? { padding: "7px 5px",fontSize:12,flexShrink:0, border: 0, borderBottom: activeTab === t.key ? "2px solid var(--xy-accent)" : "2px solid transparent", borderRadius: 0, background: "transparent", color: activeTab === t.key ? "var(--xy-accent)" : "inherit", boxShadow: "none", fontWeight: activeTab === t.key ? 600 : 400 }
            : { fontSize: 12.5, padding: "4px 10px", borderRadius: 999, border: `1px solid ${activeTab === t.key ? GOLD : BORDER}`, background: activeTab === t.key ? "var(--xy-accent-soft)" : "transparent", color: "inherit" }}>{t.label}</TabsTrigger>)}
        </TabsList>
        {tabs.filter(t => t.key !== activeTab).map(t => <TabsContent unstyled key={t.key} value={t.key} keepMounted />)}
        <TabsContent unstyled key="active" value={activeTab} className="mundane-body">{body}{referenceLayout && activeTab!=='cycletables' && <MundaneCyclesPanel active={type === "cycles"&&calculationVisible} activeTab={activeTab} rulesetKey={rulesetKey} onCast={castCycleEvent} />}</TabsContent>
      </Tabs>
      </div>;
  if (referenceLayout) return <TechniqueVisibility.Provider value={parentVisible && active}>
    <XQToastNotice message={caseMessage} tone="success" onConsumed={() => setCaseMessage("")} />
    <ResponsiveWorkbench desktopColumns="standard" desktopFill title="世俗" className="mundane-panel election-reference-layout" workspaceLabel="世俗占星"
      overlayClassName="election-mobile-overlay" preserveStage settings={settingsContent} stage={stage} details={details} />
  </TechniqueVisibility.Provider>;
  return <section className="technique-sub-panel mundane-panel" aria-label="世俗占星">
    <XQToastNotice message={caseMessage} tone="success" onConsumed={() => setCaseMessage("")} />
    <header style={{ marginBottom: 8 }}>
      <h3 style={{ fontSize: 15, margin: "0 0 4px" }}>世俗占星 · 技法</h3>
    </header>
    {!value && <div className="mundane-no-chart" style={{ ...noteStyle, marginBottom: 8 }}>
      尚未生成星盘，请先排盘查看判读。
    </div>}
    {settingsContent}{details}
  </section>;
}

function MunthaBlock({ yearNow }: { yearNow: number }) {
  const [founding, setFounding] = useState<number | null>(null);
  const [ascSign, setAscSign] = useState("aries");
  const age = founding != null ? Math.max(0, yearNow - founding) : null;
  const v = age != null ? munthaSign(ascSign, age) : null;
  return (
    <Block title="Muntha 敏感点">
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 6 }}>
        <ShadcnInput unstyled
          aria-label="建国年" type="number" style={{ ...inputStyle, width: 90 }}
          value={founding == null ? "" : founding}
          onChange={(e) => setFounding(e.target.value === "" ? null : Number(e.target.value))}
        />
        <div style={{ minWidth: 96 }}>
          <XQSelect ariaLabel="建国上升座" value={ascSign} onChange={setAscSign}
            options={SIGN_ORDER.map((value: string) => ({ value, label: signCnOf(value) }))} />
        </div>
      </div>
      {v
        ? <div style={rowStyle}>{`Muntha 敏感点：${signCnOf(v)}（建国上升每年顺进一座，盘龄 ${age}）`}</div>
        : <Missing what="建国年 + 建国上升座（决定 Muntha）" />}
      <div style={noteStyle}>建国以建国盘当本命，其返照辅助年度盘；返照体系另排，与本年度盘互参。</div>
    </Block>
  );
}

export default MundanePanel;
