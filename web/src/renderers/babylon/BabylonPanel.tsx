import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentPropsWithoutRef } from "react";
import { createPortal } from "react-dom";
import { astroWheelPalette, astroWheelPlanetGlyph, astroWheelSign, ASTRO_WHEEL_GLYPH_FONT, ASTRO_WHEEL_TEXT_FONT } from "../astro/astroWheelPresentation";
import { ZODIAC_SIGNS as WHEEL_SIGNS } from "../astro/astroConstants";
import { fetchFailed } from "../degradeCopy";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveMiscSnapshot } from "../../ai/original/misc/save";
import {
  BABYLON_NORMAL_STARS, BABYLON_PLANETS, BABYLON_SCHEMES, BABYLON_PARAM_SPEC, BABYLON_SIGNS, BABYLON_ZIQPU,
  BABYLON_ZIQPU_MULAPIN, SCHEME_ORDER, MULAPIN, NOTES, MONTHS,
  EAE, FOUR_LANDS, BABYLON_COLORS, GOAL_YEAR, LUNAR_SIX, SAROS, HEMEROLOGY, MICROZODIAC_EXTRA,
  PERIOD_RELATIONS, LUNAR_PHI, SYSTEM_A, SYSTEM_B, DATE_CONSTANTS, TRAPEZOID,
  buildHoroscope, buildMicroGrid, chartToLons, dodeca12, dayLengthC, cPrime,
  exaltationOf, formatSchematic, jdnToDateStr, julianDayIndex,
  jupiterSeriesA, jupiterSeriesB, kalendertextD, kalendertextK, lonToSchematicDate, lonToSignDeg,
  lunarBSeq, lunarFSeqA, lunarPhiSeq, marsSeriesA, mercurySeriesA, microSegment, sarosPattern,
  saturnSeriesA, schemeAffectsTab, schemeKeyLabel, schemeOf, schemeVaryingKeysElsewhere,
  schemeVaryingKeysForTab, sexFormat, sexParse, landOfMonth,
  babylonSign, judgeOpts, kiVerdict, urukSchemeOf, venusSeriesA, buildBabylonSnapshotText,
  verifyPeriods, fetchBabylonEphemeris, digestBabylonEphemeris, computeNaKur,
} from "../../platform/babylon";
import { isTauri, calculateChartNative } from "../../platform/tauriBridge";
import { localServiceRequest } from "../../api";
import {babylonPageSettingsStore,resolveBabylonOptions} from '../../platform/babylon/babylonPageSettings';
import {babylonMountParams,babylonSettingsFingerprint} from '../../platform/babylon/mountSnapshot';
import {useDivinationClassical} from '../horary/useDivinationClassical';
import {buildBabylonSkyRequest,babylonSkyRequestKey} from '../../platform/babylon/babylonSkyData';
import {loadBabylonSky} from '../../platform/babylon/babylonSkyStore';
import {buildBabylonSkySection} from '../../platform/babylon/babylonSkyText';
import {BabylonSkyView} from './BabylonSkyCards';
import {useCalculationVisible,useNativeTable} from '../shared/useNativeTable';
import {invalidateTechniqueSnapshot} from '../../ai/techniqueSnapshots';
import {sourceSignature} from '../../ai/sourceIdentity';
import { BabylonReferenceWheel } from "./BabylonReferenceWheel";
import { XQSelect } from "../../components/xq-ui/XQSelect";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { TechniqueTabList } from "../../components/workbench/TechniqueTabList";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import { useCompactViewport } from "../../pages/home/useCompactViewport";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import "./babylon-reference-layout.css";

/**
 * 巴比伦占星（移动端面板）—— 原版 components/babylon/* 八文类产品的移动端承接。
 *
 * 数据基座（与原版同口径，不可省略）：**恒星黄道 · 毕宿锚（Aldebaran=金牛15°）**星盘
 * （zodiacal=1 + siderealAyanamsa='aldebaran_15tau'）。面板接受宿主 chart，或按
 * dateStr/timeStr/zone/lon/lat 经**原生** `calculate_chart(astrology)`（Rust astro_engine +
 * Swiss Ephemeris 真算，tauriBridge.calculateChartNative）取该口径星盘；
 * **口径校验（zodiacal=Sidereal 且 siderealAyanamsa=aldebaran_15tau）不通过即位置类读数一律
 * 「未取数」**，绝不把回归黄道位置当巴比伦星盘呈现；非原生环境不发取数（浏览器端不以离线/夹具盘顶替）。
 *
 * 除实算历象（朔望/邻近食/NA·KUR，原版走 /astroextra/ephemeris）外，全部产品为逐字随包的
 * 原版纯函数/数据表实算（金标见 tests/babylon-original-source-parity.test.ts）；历象段缺失时
 * 显式标注「需后端」，由 shims/requestUnavailable.js fail-closed。
 */

export interface BabylonPanelProps {
  chart?: any;
  /** The archive/source identity can differ from the natal chart prepared for drawing. */
  sourceChart?: any;
  dateStr?: string;
  timeStr?: string;
  zone?: string;
  lon?: number | string;
  lat?: number | string;
  referenceLayout?: boolean;
  active?: boolean;
}

const PLANET_CN: Record<string, string> = { moon: "月", sun: "日", jupiter: "木", venus: "金", mercury: "水", saturn: "土", mars: "火" };
/** 黄道名 EN→CN（显示用；与 platform/babylon/babylonSnapshot.js 的 zhSign 同表） */
const SIGN_CN: Record<string, string> = { Aries: "白羊", Taurus: "金牛", Gemini: "双子", Cancer: "巨蟹", Leo: "狮子", Virgo: "处女", Libra: "天秤", Scorpio: "天蝎", Sagittarius: "射手", Capricorn: "摩羯", Aquarius: "水瓶", Pisces: "双鱼" };
const PLANET_GLYPH: Record<string, string> = { moon: "☽", sun: "☉", jupiter: "♃", venus: "♀", mercury: "☿", saturn: "♄", mars: "♂" };
const PLANET_COLOR: Record<string, string> = {
  moon: "var(--babylon-planet-moon)", sun: "var(--babylon-planet-sun)", jupiter: "var(--babylon-planet-jupiter)", venus: "var(--babylon-planet-venus)",
  mercury: "var(--babylon-planet-mercury)", saturn: "var(--babylon-planet-saturn)", mars: "var(--babylon-planet-mars)",
};
const PLANETS7 = ["moon", "sun", "jupiter", "venus", "mercury", "saturn", "mars"];

const paneStyle = {
  padding: 14, borderRadius: 14, display: "grid", gap: 10,
  border: "1px solid var(--xq-separator,rgba(128,128,128,.22))",
  background: "var(--xq-secondary-system-background,rgba(80,80,110,.08))",
} as const;
const noteStyle = { fontSize: 12.5, lineHeight: 1.7, color: "var(--xq-secondary-label,rgba(100,100,110,.95))" } as const;
const cellStyle = { padding: "4px 6px", borderTop: "1px dashed rgba(148,163,184,.25)" } as const;

const CONTROL_STYLE = { padding: "6px 8px", borderRadius: 8, border: "1px solid var(--xy-border-strong)", background: "transparent", color: "inherit" } as const;

/** 从 props.chart 取恒星黄道 Result：接受 {result} 信封或裸 Result。 */
export function babylonResultOf(chart: unknown): { result: any | null; sidereal: boolean; reason: string } {
  const c: any = chart;
  if (!c || typeof c !== "object") return { result: null, sidereal: false, reason: "未取数：未接入星盘" };
  const r = (c as any).result && typeof (c as any).result === "object" ? (c as any).result : c;
  const ch = r && r.chart;
  if (!ch || !Array.isArray(ch.objects)) return { result: null, sidereal: false, reason: "未取数：盘内无 chart.objects" };
  const zodiacal = String(ch.zodiacal || "");
  // 岁差制字段的两处真值位置：宿主盘写在 chart.siderealAyanamsa；
  // Rust `calculate_chart(astrology)` 写在 result.params.siderealAyanamsa（astro_engine.rs:826），
  // 两者都是原生返回的自报口径，缺一不可视为「毕宿锚」。
  const ayan = String(ch.siderealAyanamsa || (r && r.params && r.params.siderealAyanamsa) || "");
  const sidereal = zodiacal === "Sidereal" && ayan === "aldebaran_15tau";
  return {
    result: r, sidereal,
    reason: sidereal ? "恒星黄道 · 毕宿锚（Aldebaran=金牛15°）"
      : `本盘口径为${zodiacal || "未知"}${ayan ? ` / ${ayan}` : ""}，非「恒星黄道 · 毕宿锚」——巴比伦星盘的位置必须为该口径，故本页位置类读数留「未取数」，不以后者冒充。`,
  };
}

/** 从 Result 取出生 JDN：优先 params 的历日串，其次 props.dateStr；两者皆缺=未取数。 */
export function babylonJdnOf(result: any | null, dateStr?: string, ad?: unknown): number | null {
  const raw = (result && result.params && (result.params.date || result.params.birth)) || dateStr || "";
  const m = /^\s*(-?\d{1,4})[-/](\d{1,2})[-/](\d{1,2})/.exec(String(raw));
  if (!m) return null;
  let y = parseInt(m[1], 10); const mo = parseInt(m[2], 10); const d = parseInt(m[3], 10);
  const era = result?.params?.ad ?? ad;
  if (y > 0 && era!=null && Number(era)<=0) y = -y;
  if (!y || !(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
  return julianDayIndex(y, mo, d);
}

const BABYLON_TABS = [["horoscope", "个人星盘"], ["ephemeris", "数理星历"], ["mulapin", "图式天文"], ["microzodiac", "微黄道"],
  ["melothesia", "医疗占星"], ["eae", "天象预兆"], ["almanac", "年历预测"], ["hemerology", "吉日历"]];
const BABYLON_TAB_KEY = "horosa.babylon.tab.v1";
const BabylonDetailsTarget = createContext<HTMLElement | null>(null);

function BabylonDetails({ asDiv = false, ...props }: ComponentPropsWithoutRef<"aside"> & { asDiv?: boolean }) {
  const target = useContext(BabylonDetailsTarget);
  const content = asDiv ? <div {...props} /> : <aside {...props} />;
  return target ? createPortal(content, target) : content;
}

function loadBabylonTab(referenceLayout: boolean): string {
  if (!referenceLayout) return "horoscope";
  try {
    const saved = sessionStorage.getItem(BABYLON_TAB_KEY);
    return BABYLON_TABS.some(([key]) => key === saved) ? saved! : "horoscope";
  } catch { return "horoscope"; }
}

export function BabylonPanel({ chart, sourceChart, dateStr, timeStr, zone, lon, lat, referenceLayout = false, active = true }: BabylonPanelProps) {
  const phone = useCompactViewport("(max-width: 767px)");
  const parentVisible = useContext(TechniqueVisibility);
  const calculationVisible=useCalculationVisible(active);
  const [settingsTarget] = useState<HTMLElement | null>(() => typeof document === "undefined" ? null : document.createElement("div"));
  const [detailsTarget] = useState<HTMLElement | null>(() => typeof document === "undefined" ? null : document.createElement("div"));
  const [tab, setTab] = useState<string>(() => loadBabylonTab(referenceLayout));
  const selectTab = (key: string) => {
    setTab(key);
    if (referenceLayout) { try { sessionStorage.setItem(BABYLON_TAB_KEY, key); } catch { /* Storage may be unavailable. */ } }
  };
  const savedKey=useSyncExternalStore(babylonPageSettingsStore.subscribe,babylonPageSettingsStore.serialized,babylonPageSettingsStore.serialized);
  const [localSettings,setLocalSettings]=useState<any>({schemeId:'swissA10',overrides:{}});
  const settings=useMemo(()=>referenceLayout?JSON.parse(savedKey):localSettings,[referenceLayout,savedKey,localSettings]);
  const { schemeId, overrides } = settings;
  const [fetched, setFetched] = useState<any | null>(null);
  const [fetchedKey,setFetchedKey]=useState('');
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const requestSequence = useRef(0);
  const source = chart?.params || chart?.result?.params || {};
  const inputDate = dateStr || chart?.params?.date;
  const classical=useDivinationClassical(source);
  // Only stable birth/chart options enter the request identity; the host often creates a new object on render.
  const inheritedKey = JSON.stringify({...Object.fromEntries([
    "ad", "hsys", "gpsLat", "gpsLon", "strongRecption", "simpleAsp", "virtualPointReceiveAsp", "termsVariant",
    "leoBoundFirst", "geminiBoundEmended", "triplicity", "sectBuffer", "lotReversal", "houseCuspAdvance", "voidClassical",
  ].filter(key => source[key] !== undefined && source[key] !== null).map(key => [key, source[key]])),...classical.backendOverrides});
  const inputKey=JSON.stringify([inputDate,timeStr||source.time,zone||source.zone,lon??source.lon??source.longitude,lat??source.lat??source.latitude,inheritedKey]);
  const inputKeyRef=useRef(inputKey);inputKeyRef.current=inputKey;
  const physicalParams={...source,...JSON.parse(inheritedKey),date:inputDate||source.date,time:timeStr||source.time,zone:zone||source.zone,lat:lat??source.lat??source.latitude,lon:lon??source.lon??source.longitude};
  let skyRequest=null,skyProblem='';try{skyRequest=buildBabylonSkyRequest(physicalParams);}catch(e){skyProblem=e instanceof Error?e.message:String(e);}
  const skyKey=skyRequest?babylonSkyRequestKey(skyRequest):'';
  const sky=useNativeTable(skyKey,calculationVisible,force=>loadBabylonSky(skyRequest!,force));
  const fromProp = useMemo(() => babylonResultOf(chart), [chart]);
  const fromFetched = useMemo(() => babylonResultOf(fetched), [fetched]);
  // The reference module builds its own sidereal chart. A tropical host is never preferred over that result.
  const resolved = fromFetched.result&&fetchedKey===inputKey ? fromFetched : referenceLayout && inputDate
    ? { result: null, sidereal: false, reason: "未取数：恒星黄道盘尚未完成" } : fromProp;

  const fetchSiderealChart = useCallback(async () => {
    const seq = ++requestSequence.current;
    const current = () => seq === requestSequence.current&&inputKeyRef.current===inputKey;
    setError(""); setFetched(null);
    let params:Record<string,any>;
    try{params={...babylonMountParams(physicalParams),name:'巴比伦'};}
    catch(e){setBusy(false);setError(`未取数：${e instanceof Error?e.message:String(e)}`);return;}
    setBusy(true);
    try {
      const r: any = isTauri()
        ? await (async () => {
            const data: any = await calculateChartNative<any>({ kind: "astrology", name: "巴比伦", params });
            return data && data.result ? data.result : data;
          })()
        : (await localServiceRequest<any>("/pc/operations", "POST", {
            version: 1, operation: "astro.chart",
            params: { ...params, lat: String(params.lat), lon: String(params.lon) },
          }))?.response?.Result;
      if (!current()) return;
      if (!r || !r.chart || !Array.isArray(r.chart.objects)) {
        setError("排盘失败：返回结构不含 chart.objects（不以示例盘冒充）。");
        return;
      }
      const checked = babylonResultOf(r);
      if (!checked.sidereal) {
        setError(`排盘返回口径不符：${checked.reason}`);
        return;
      }
      setFetched(r);setFetchedKey(inputKey);
    } catch (e) {
      if (current()) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (current()) setBusy(false);
    }
  }, [inputDate, timeStr, zone, lon, lat, inheritedKey,inputKey]);

  useEffect(() => {
    if (calculationVisible&&referenceLayout && inputDate) void fetchSiderealChart();
    return () => { requestSequence.current += 1; };
  }, [calculationVisible,referenceLayout, inputDate, fetchSiderealChart]);

  const changeScheme = (schemeId: string) => {
    const next = { schemeId, overrides: {} };
    setLocalSettings(next);
    if (referenceLayout) babylonPageSettingsStore.save(next);
  };
  const changeOverride = (key: string, value: string) => {
    setLocalSettings((old: any) => ({ ...old, overrides: { ...old.overrides, [key]: value } }));
    if (referenceLayout) babylonPageSettingsStore.save({overrides:{...babylonPageSettingsStore.read().overrides,[key]:value}});
  };

  const result: any | null = resolved.result;
  const sidereal = resolved.sidereal;
  const lons = useMemo(() => (result && sidereal ? chartToLons(result) : {}), [result, sidereal]);
  const jdn = useMemo(() => babylonJdnOf(result, inputDate, source.ad), [result, inputDate, source.ad]);

  const opts = useMemo(() => {
    return resolveBabylonOptions({schemeId,overrides});
  }, [schemeId, overrides]);

  const bab = useMemo(() => {
    if (jdn === null) return null;
    return buildHoroscope(lons, jdn, opts) as any;
  }, [lons, jdn, opts]);

  // —— 实算历象（朔望/邻近食/NA·KUR）：原版 utils/babylonAiSnapshot.js 同款，走 /astroextra/ephemeris。
  // 原生环境 → universal_backend_rpc("astroextra/ephemeris")（Rust build_ephemeris 逐函数移植）；
  // 非原生/失败/无盘 → digest 恒 null，快照与页面显式「未取数」，绝不估算。 ——
  const [ephemDigest, setEphemDigest] = useState<any | null>(null);
  const [ephemNote, setEphemNote] = useState<string>("");
  useEffect(() => {
    let mounted = true;
    setEphemDigest(null);
    setEphemNote("");
    if (!calculationVisible||jdn === null || !sidereal) {
      setEphemNote("未取数：缺出生历日或非恒星黄道盘（实算历象段不产行）");
      return () => { mounted = false; };
    }
    const params: any = result && result.params ? result.params : {};
    const fields = {
      zone: { value: zone || params.zone || "+08:00" },
      lat: { value: lat !== undefined && lat !== null ? lat : (params.lat || params.latitude || "") },
      lon: { value: lon !== undefined && lon !== null ? lon : (params.lon || params.longitude || "") },
    };
    (async () => {
      try {
        const ephem = await fetchBabylonEphemeris(fields, jdn);
        if (!mounted) return;
        if (!ephem) {
          setEphemNote(fetchFailed("历象数据暂不可用（历日越界或服务无响应）"));
          return;
        }
        let digest = digestBabylonEphemeris(ephem, jdn);
        digest = await computeNaKur(fields, digest);
        if (!mounted) return;
        setEphemDigest(digest);
      } catch (e) {
        if (!mounted) return;
        setEphemNote(fetchFailed(e));
      }
    })();
    return () => { mounted = false; };
  }, [calculationVisible,jdn, sidereal, zone, lon, lat, result]);

  useEffect(() => {
    if (!bab || !calculationVisible || !sky.result || (referenceLayout && (!sidereal || lons.sun === undefined))) {invalidateTechniqueSnapshot('babylon');return undefined;}
    const signature=sourceSignature(sourceChart||chart||{kind:'babylon',params:physicalParams});
    const meta={tab,scheme:schemeId,builder:'buildBabylonSnapshotText',sourceSignature:signature,babylonParams:physicalParams,babylonSettingsFingerprint:babylonSettingsFingerprint(physicalParams)};
    // 持久化模块快照（原版 BabylonMain.saveBabylonSnapshot → saveModuleAISnapshot('babylon')）
    const moduleText = [buildBabylonSnapshotText(bab, { ...opts, lons, ephemDigest: ephemDigest || undefined }),!ephemDigest?'实算历象（朔望/邻近食/NA·KUR）：未取数；当前快照未包含此段，不估算。':'',...buildBabylonSkySection(sky.result.result)].filter(Boolean).join('\n');
    if (moduleText) {
      saveMiscSnapshot("babylon", moduleText,meta);
    }
    return registerAiSnapshot("babylon.chart", () => {
      const text = moduleText;
      if (!text) return null;
      const lines = [text, "", "[口径]", resolved.reason];
      if (!sidereal) lines.push("警告：本盘非恒星黄道（毕宿锚）口径，七曜位置未参与呈现（未取数），不以回归黄道位置冒充。");
      if (!ephemDigest) {
        lines.push(`实算历象（朔望/邻近食/NA·KUR）：未取数：本快照不含该段，不估算。`);
      }
      return { id: "babylon.chart", title: "巴比伦占星（恒星黄道·毕宿锚）", text: lines.join("\n"),sourceSignature:signature };
    });
  }, [bab, opts, lons, resolved.reason, sidereal, ephemDigest, ephemNote, tab, schemeId, calculationVisible, referenceLayout,sky.result,skyKey,chart,sourceChart]);

  const skyCards=(section:'mulapin'|'almanac')=><div className="native-table-panel">{skyProblem&&<p className="native-table-note">天象表：{skyProblem}</p>}{sky.loading&&<p role="status">正在计算天象表…</p>}{sky.error&&<section className="native-table-card"><p role="alert">{sky.error}</p><ShadcnButton variant="outline" onClick={sky.retry}>重试天象表</ShadcnButton></section>}{sky.result&&<BabylonSkyView sky={sky.result.result} section={section}/>}</div>;

  const sc: any = schemeOf(schemeId);
  const schemeLive = schemeAffectsTab(tab);
  const schemeHere = schemeVaryingKeysForTab(tab);
  const schemeElsewhere = schemeVaryingKeysElsewhere(tab);

  const schemeContents = (
    <section data-workbench-settings="" className={referenceLayout ? "babylon-scheme-panel" : undefined} style={referenceLayout ? { ...paneStyle, padding: 10, gap: 6, borderRadius: 8 } : paneStyle} aria-label="巴比伦盘基">
      {!referenceLayout && <><h2 style={{ margin: 0, fontSize: 17 }}>巴比伦占星（美索不达米亚天象体系）</h2>
        <p style={noteStyle}>口座=恒星黄道 · 毕宿锚；星盘无宫位、无相位、无上升点。</p></>}
      <div style={{ fontSize: 12, display: "grid", gap: 4 }}><span className="babylon-scheme-title">派系</span>
        <XQSelect ariaLabel="巴比伦派系" value={schemeId} onChange={changeScheme}
          selectClassName={referenceLayout ? "min-h-8 px-2 py-1" : undefined}
          options={SCHEME_ORDER.map((id) => ({ value: id, label: BABYLON_SCHEMES[id].cn }))} />
      </div>
      {!schemeLive ? <div style={referenceLayout ? { ...noteStyle, fontSize: 11, lineHeight: 1.5 } : noteStyle}>本页不受派系影响（三档只在「位置源 / 分至规范」上有差异，本页两项都不读）；切派系是为别的页签准备的。</div>
        : schemeElsewhere.length ? <div style={referenceLayout ? { ...noteStyle, fontSize: 11, lineHeight: 1.5 } : noteStyle}>本页只受「{schemeHere.map((k: string) => schemeKeyLabel(k)).join(" / ")}」影响；
          {schemeElsewhere.map((x: any) => `「${x.label}」只在${x.tabs.map((t: string) => `「${t}」`).join("、")}页生效`).join("；")}——本页行星位置恒取现代实位。</div> : null}
      {BABYLON_PARAM_SPEC.filter((p: any) => p.key !== "ephemerisSource" && p.appliesTo.includes(tab)).map((p: any) => (
        <div key={p.key} style={referenceLayout ? { display: "flex", alignItems: "center", gap: 8, fontSize: 12 } : { display: "grid", gap: 4, fontSize: 12 }}><span style={referenceLayout ? { flex: "0 0 62px" } : undefined}>{p.label}</span>
          <div style={referenceLayout ? { flex: 1, minWidth: 0 } : undefined}>
            <XQSelect ariaLabel={p.label} value={String((opts as any)[p.key])} onChange={value => changeOverride(p.key, value)}
              selectClassName={referenceLayout ? "min-h-8 px-2 py-1" : undefined}
              options={p.options.map((o: any) => ({ value: String(o.value), label: o.label }))} />
          </div>
        </div>
      ))}
      <div className={referenceLayout ? "babylon-caveat" : undefined} style={referenceLayout ? { ...noteStyle, fontSize: 11, lineHeight: 1.55 } : noteStyle}>{sc.desc}</div>
      {(!referenceLayout || busy || !result || !sidereal) && <div style={{ fontSize: 12.5 }} role="status" aria-label="巴比伦口径状态">
        {busy ? "正在计算恒星黄道盘…" : result ? (sidereal ? "✓ 口径：恒星黄道 · 毕宿锚" : "○ 口径不符：位置类读数未取数") : "未取数：尚无星盘。"}
      </div>}
      {error ? <p role="alert" style={{ ...noteStyle, color: "var(--xq-system-red)" }}>{error}</p> : null}
      {(!referenceLayout || error) && <ShadcnButton unstyled type="button" disabled={busy} onClick={() => { void fetchSiderealChart(); }}>
        {busy ? "排盘中…" : fromProp.result ? "重新排盘（恒星黄道·毕宿锚）" : "按输入排盘（恒星黄道·毕宿锚）"}
      </ShadcnButton>}
    </section>
  );
  const schemePanel = referenceLayout && phone && settingsTarget ? createPortal(schemeContents, settingsTarget) : schemeContents;
  const tabBar = referenceLayout
    ? <TechniqueTabList value={tab} items={BABYLON_TABS.map(([value, label]) => ({ value, label }))} label="巴比伦文类子页签" className="babylon-reference-nav" />
    : <TabsList unstyled activateOnFocus style={{ display: "flex", gap: 6, flexWrap: "wrap" }} aria-label="巴比伦文类子页签">
    {BABYLON_TABS.map(([k, label]) => (
      <TabsTrigger unstyled key={k} value={k}
        style={{ ...CONTROL_STYLE, background: tab === k ? "var(--xy-accent-soft)" : "transparent", fontWeight: tab === k ? 600 : 400 }}>{label}</TabsTrigger>
    ))}
  </TabsList>;
  const product = tab === "horoscope" ? <HoroscopeTab bab={bab} lons={lons} sidereal={sidereal} opts={opts} notes={resolved.reason} ephemDigest={ephemDigest} ephemNote={ephemNote} referenceLayout={referenceLayout} schemePanel={schemePanel} />
    : tab === "ephemeris" ? <EphemerisTab lons={sidereal ? lons : {}} opts={opts} sidereal={sidereal} referenceLayout={referenceLayout} schemePanel={schemePanel} />
    : tab === "mulapin" ? <MulApinTab referenceLayout={referenceLayout} schemePanel={schemePanel} skyCards={skyCards('mulapin')} />
    : tab === "microzodiac" ? <MicrozodiacTab lons={sidereal ? lons : {}} opts={opts} sidereal={sidereal} referenceLayout={referenceLayout} schemePanel={schemePanel} />
    : tab === "melothesia" ? <MelothesiaTab lons={sidereal ? lons : {}} sidereal={sidereal} referenceLayout={referenceLayout} schemePanel={schemePanel} />
    : tab === "eae" ? <EaeTab bab={bab} referenceLayout={referenceLayout} schemePanel={schemePanel} />
    : tab === "almanac" ? <AlmanacTab bab={bab} referenceLayout={referenceLayout} schemePanel={schemePanel} skyCards={skyCards('almanac')} /> : <HemerologyTab bab={bab} referenceLayout={referenceLayout} schemePanel={schemePanel} />;
  const stage = <WorkbenchCanvas className="babylon-reference-canvas">{product}</WorkbenchCanvas>;

  return <Tabs unstyled render={<main />} value={tab} onValueChange={value => selectTab(String(value))} className={referenceLayout ? "horosa-babylon-panel babylon-reference" : "horosa-babylon-panel"} aria-label="巴比伦占星面板"
    style={referenceLayout ? undefined : { padding: 14, display: "grid", gap: 14, alignContent: "start" }}>
    {!referenceLayout && schemePanel}
    {tabBar}
    {BABYLON_TABS.filter(([key]) => key !== tab).map(([key]) => <TabsContent unstyled key={key} value={key} keepMounted />)}
    <TabsContent unstyled key="active" value={tab} className={referenceLayout ? "babylon-reference-page" : undefined} style={{ minWidth: 0 }}>
    {referenceLayout ? <TechniqueVisibility.Provider value={parentVisible && active}>
      <BabylonDetailsTarget.Provider value={phone ? detailsTarget : null}>
        <ResponsiveWorkbench title="巴比伦" className="babylon-mobile-workbench" overlayClassName="babylon-mobile-overlay" desktopFill
          showDetails={tab !== "horoscope" || !!bab} stage={stage} desktopContent={stage}
          settings={<div ref={node => { if (node && settingsTarget && settingsTarget.parentNode !== node) node.appendChild(settingsTarget); }} />}
          details={<div ref={node => { if (node && detailsTarget && detailsTarget.parentNode !== node) node.appendChild(detailsTarget); }} />} />
      </BabylonDetailsTarget.Provider>
    </TechniqueVisibility.Provider> : product}
    </TabsContent>
  </Tabs>;

}

/* ───────────────────────── P1 个人星盘 ───────────────────────── */
function HoroscopeTab({ bab, lons, sidereal, opts, notes, ephemDigest, ephemNote, referenceLayout, schemePanel }: any) {
  const palette = astroWheelPalette();
  if (!bab) return referenceLayout
    ? <section className="babylon-horoscope-layout" aria-label="巴比伦个人星盘"><div className="babylon-reference-wheel" style={noteStyle}>未取数：缺出生历日（JDN），无法装配个人星盘。</div><aside>{schemePanel}</aside></section>
    : <section style={paneStyle}><div style={noteStyle}>未取数：缺出生历日（JDN），无法装配个人星盘。</div></section>;
  const rows = bab.rows.filter((r: any) => !r.missing);
  const eraText = opts.era === "arsacid" ? `安息纪元 ${bab.babylonianDate.seYear - 64} 年` : `S.E.${bab.babylonianDate.seYear} 年`;
  return (
    <section className={referenceLayout ? "babylon-horoscope-layout" : undefined} style={referenceLayout ? undefined : paneStyle} aria-label="巴比伦个人星盘">
      <div className={referenceLayout ? "babylon-reference-wheel" : undefined}>
      {!sidereal ? <div style={{ ...noteStyle, color: "var(--xq-system-orange)" }}>○ {notes}（下列位置读数不作为巴比伦星盘呈现）</div> : null}
      <div style={{ overflowX: "auto" }}>
        {referenceLayout ? <BabylonReferenceWheel rows={rows} solstice={opts.solstice} /> : <svg viewBox="0 0 420 420" style={{ width: "100%", maxWidth: 420, height: "auto", background: palette.wheelBg, borderRadius: "50%" }} role="img" aria-label="恒星黄道星盘（12 宫楔文名环 + 七曜 + 距星）">
          {/* 与原版同式：黄经→坐标，白羊 0° 在左、逆时针增；t = 180 − lon */}
          {(() => {
            const C = 210, R_SIGN_OUT = 190, R_SIGN_IN = 152, R_PLANET = 112, R_NS = 200;
            const ang = (lon: number, r: number) => {
              const t = (180 - lon) * Math.PI / 180;
              return [C + r * Math.cos(t), C - r * Math.sin(t)];
            };
            const placed = rows.slice().sort((a: any, b: any) => a.lon - b.lon).map((r: any) => ({ ...r, dispLon: r.lon }));
            for (let pass = 0; pass < 3; pass += 1) {
              for (let i = 1; i < placed.length; i += 1) {
                const gap = placed[i].dispLon - placed[i - 1].dispLon;
                if (gap < 8) placed[i].dispLon = placed[i - 1].dispLon + 8;
              }
              if (placed.length > 1) {
                const wrapGap = placed[0].dispLon + 360 - placed[placed.length - 1].dispLon;
                if (wrapGap < 8) placed[0].dispLon += (8 - wrapGap);
              }
            }
            const exalt: Record<string, any> = {};
            BABYLON_PLANETS.forEach((p: any) => { const e = exaltationOf(p.key); if (e) exalt[e.sign] = p; });
            const solsticeDeg = opts.solstice === "B8" ? 8 : 10;
            return (
              <g>
                <circle cx={C} cy={C} r={R_SIGN_OUT} fill="none" stroke={palette.ringStroke} strokeWidth="1" />
                <circle cx={C} cy={C} r={72} fill="none" stroke={palette.ringStrokeSubtle} strokeWidth="0.8" />
                {BABYLON_SIGNS.map((s: any, i: number) => {
                  const from = i * 30, to = from + 30, mid = from + 15;
                  const [x1, y1] = ang(from, R_SIGN_OUT), [x2, y2] = ang(from, R_SIGN_IN);
                  const [x3, y3] = ang(to, R_SIGN_OUT), [x4, y4] = ang(to, R_SIGN_IN);
                  const [tx, ty] = ang(mid, (R_SIGN_OUT + R_SIGN_IN) / 2);
                  const isExalt = !!exalt[s.n];
                  return (
                    <g key={s.n}>
                      <path d={`M${x1},${y1} A${R_SIGN_OUT},${R_SIGN_OUT} 0 0 1 ${x3},${y3} L${x4},${y4} A${R_SIGN_IN},${R_SIGN_IN} 0 0 0 ${x2},${y2} Z`}
                        fill={WHEEL_SIGNS[i].color} fillOpacity={isExalt ? 0.2 : (i % 2 ? 0.055 : 0.022)} stroke={palette.ringStrokeSubtle} strokeWidth="0.5" />
                      <text x={tx} y={ty - 2} fontSize="13" fontFamily={ASTRO_WHEEL_TEXT_FONT} textAnchor="middle" fill={WHEEL_SIGNS[i].color}>{s.cn}</text>
                      <text x={tx} y={ty + 9} fontSize="5.5" fontFamily={ASTRO_WHEEL_TEXT_FONT} textAnchor="middle" fill={WHEEL_SIGNS[i].color}>{String(s.cune).split(" / ")[0]}</text>
                    </g>
                  );
                })}
                {BABYLON_NORMAL_STARS.map((ns: any) => {
                  const [x, y] = ang((ns.manualLon ?? 0) + 0, R_NS - 4);
                  return <circle key={ns.i} cx={x} cy={y} r={ns.anchor ? 2.4 : 1.5} fill={ns.anchor ? "#9a6a25" : "rgba(122,94,48,.5)"} />;
                })}
                {[{ L: solsticeDeg, t: "春分" }, { L: 90 + solsticeDeg, t: "夏至" }, { L: 180 + solsticeDeg, t: "秋分" }, { L: 270 + solsticeDeg, t: "冬至" }].map((m) => {
                  const [x, y] = ang(m.L, R_SIGN_IN - 12);
                  const [lx, ly] = ang(m.L, R_SIGN_IN - 26);
                  return (
                    <g key={m.t}>
                      <line x1={ang(m.L, R_SIGN_IN)[0]} y1={ang(m.L, R_SIGN_IN)[1]} x2={x} y2={y} stroke="#9a6a25" strokeWidth="0.9" strokeDasharray="3,2" />
                      <text x={lx} y={ly + 3} fontSize="9" textAnchor="middle" fill="#9a6a25">{m.t}</text>
                    </g>
                  );
                })}
                {placed.map((r: any) => {
                  const [x, y] = ang(r.dispLon ?? r.lon, R_PLANET);
                  const [t1x, t1y] = ang(r.lon, R_SIGN_IN);
                  const [t2x, t2y] = ang(r.lon, R_SIGN_IN - 6);
                  const color = astroWheelSign(r.lon).color;
                  return (
                    <g key={r.key} data-planet={r.key} opacity={r.combust ? 0.55 : 1}>
                      <line x1={t1x} y1={t1y} x2={t2x} y2={t2y} stroke={color} strokeWidth="1.6" />
                      <text data-wheel-point={r.key} x={x} y={y + 5} fontSize="17" fill={color} fontFamily={ASTRO_WHEEL_GLYPH_FONT} textAnchor="middle">{astroWheelPlanetGlyph(r.key[0].toUpperCase()+r.key.slice(1))}</text>
                      <text x={x} y={y + 18} fontSize="8.5" fontFamily={ASTRO_WHEEL_TEXT_FONT} fill={palette.degText} textAnchor="middle">{Math.floor(r.deg)}°{r.combust ? " ŠÚ" : ""}</text>
                    </g>
                  );
                })}
                <text x={C} y={C - 4} fontSize="11" fontFamily={ASTRO_WHEEL_TEXT_FONT} textAnchor="middle" fill={palette.degText} fontWeight="600">恒星黄道</text>
                <text x={C} y={C + 12} fontSize="8" textAnchor="middle" fill={palette.minText}>毕宿锚 · 塞琉古框架</text>
                <text x={C} y={C + 26} fontSize="7.5" textAnchor="middle" fill={palette.minText}>无宫位 · 无相位 · 无上升</text>
              </g>
            );
          })()}
        </svg>}
        {!referenceLayout && <div style={noteStyle}>防重叠：同/邻宫多曜按黄经排序后保证 ≥8° 显示间隔（同法，单向推挤保持相对序）。</div>}
      </div>
      </div>
      <BabylonDetails asDiv className={referenceLayout ? "babylon-reference-readout" : undefined} style={referenceLayout ? undefined : { display: "grid", gap: 10 }}>
      {referenceLayout && schemePanel}

      <Block title="出生历日（算术历）">
        <div>{bab.babylonianDateText}</div>
        <div style={{ opacity: 0.75 }}>{eraText} · 19 年周期第 {bab.babylonianDate.cycleYear} 年 · 该月{bab.monthLen === 30 ? "满(30 日)" : "缺(29 日)"}</div>
        <Caveat>算术历以纪元锚+平均朔望月递推，与逐月观测实历可差 ±1–2 日。</Caveat>
      </Block>

      <Block title="七曜按宫（固定序 月-日-木-金-水-土-火）">
        {referenceLayout ? <div className="babylon-planet-list">{bab.rows.map((r: any) => r.missing ? (
          <div key={r.key}>{r.key} · 待星历数据（未取数）</div>
        ) : <div key={r.key} className="babylon-planet-row">
          <span className="babylon-planet-symbol" style={{ color: PLANET_COLOR[r.key] }}>{PLANET_GLYPH[r.key]}</span>
          <span className="babylon-planet-name">{r.cn}</span>
          <span className="babylon-planet-position">{r.signInfo ? r.signInfo.cn : ""} {degMin(r.deg)} <span className="babylon-planet-cune">{r.signInfo ? r.signInfo.cune : ""}</span></span>
          {r.combust && <span className="babylon-badge muted">已没 ŠÚ</span>}
          {r.inExalt && <span className="babylon-badge ji">秘密之屋</span>}
          {r.nature && <span className={`babylon-badge ${r.nature.includes("吉") ? "ji" : r.nature.includes("凶") ? "xiong" : "muted"}`}>{r.nature}</span>}
        </div>)}</div> : <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} >
          <tbody>
            {bab.rows.map((r: any) => r.missing ? (
              <tr key={r.key}><td style={cellStyle} colSpan={4}>{r.key} · 待星历数据（未取数）</td></tr>
            ) : (
              <tr key={r.key}>
                <td style={{ ...cellStyle, color: PLANET_COLOR[r.key], width: 22 }}>{PLANET_GLYPH[r.key]}</td>
                <td style={{ ...cellStyle, width: 40 }}>{r.cn}</td>
                <td style={cellStyle}>{r.signInfo ? r.signInfo.cn : ""} {degMin(r.deg)} <span style={{ opacity: 0.55 }}>{r.signInfo ? r.signInfo.cune : ""}</span></td>
                <td style={cellStyle}>
                  {r.combust ? <span style={{ marginRight: 4 }}>已没 ŠÚ</span> : null}
                  {r.inExalt ? <span style={{ marginRight: 4 }}>秘密之屋</span> : null}
                  {r.inOwnTrip ? <span style={{ marginRight: 4 }}>本三分</span> : null}
                  <span style={{ opacity: 0.75 }}>{r.nature}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </SharedTable>}
        <Caveat>「已没」按与日距 ≤15° 图式判据；行星序为吉→中→凶的编排序，非空间序。</Caveat>
      </Block>

      {ephemDigest && (ephemDigest.fullBefore || ephemDigest.newNear || ephemDigest.eclipses?.length) ? <Block title="Lunar Three 与邻近食（实算）">
        <div>前月长：{bab.monthLen === 30 ? "满（30 日）" : "缺（29 日）"}（Lunar Three 之一）</div>
        {ephemDigest.fullBefore && <div>出生前最近满月：{ephemDigest.fullBefore.date}（月在{SIGN_CN[ephemDigest.fullBefore.sign] || ephemDigest.fullBefore.sign}）{ephemDigest.na != null && <> · NA（日出→月落）≈ <b>{ephemDigest.na} UŠ</b></>}</div>}
        {ephemDigest.newNear && <div>最近新月（朔）：{ephemDigest.newNear.date}{ephemDigest.kur != null && <> · 残月晨 KUR（月出→日出）≈ <b>{ephemDigest.kur} UŠ</b></>}</div>}
        {!!ephemDigest.eclipses?.length && <div>出生邻近之食：{ephemDigest.eclipses.map((e: any, i: number) => <div key={i} style={{ paddingLeft: 10 }}>· {e.date} {e.kind}{e.sub ? `·${e.sub}` : ""}{e.digit != null ? `（食分 ${e.digit} 指）` : ""} <span className="babylon-badge muted">{e.before ? "生前" : "生后"}</span></div>)}</div>}
        <Caveat>朔望、食、NA 和 KUR 均按本盘地点实算；食分以指（月/日径的 1/12）计，时距以 UŠ（4 分钟）计。NA、KUR 仅在事件次序成立时显示。</Caveat>
      </Block> : !referenceLayout ? <Block title="实算历象（Lunar Three 与邻近食）">
        <div style={noteStyle}>未取数：历象数据暂不可用{ephemNote ? `（${ephemNote}）` : ""}；图式行照常显示，不估算朔望/食/NA·KUR。</div>
      </Block> : null}

      <Block title="该年分至与天狼星（19 年图式方案）">
        <div>春分 {bab.uruk.text.ve} · 夏至 {bab.uruk.text.ss}</div>
        <div>秋分 {bab.uruk.text.ae} · 冬至 {bab.uruk.text.ws}</div>
        <div>天狼星：偕日升 {bab.uruk.text.siriusRise} · 偕日没 {bab.uruk.text.siriusSet}</div>
        <Caveat>星盘所记分至/天狼星取图式方案（非实测）：夏至逐年步进 12 月 + 11;3,10 tithi，三季各 +3 月 3 tithi，天狼没 = 春分 + 1 月 18 tithi。</Caveat>
      </Block>

      <Block title="「位」(bīt niṣirti / KI) 三法">
        <div>① 近生分至月三分主：{bab.bitNisirti.bySolsticeMonth ? bab.bitNisirti.bySolsticeMonth.lordCn : "—"}（组 {bab.bitNisirti.bySolsticeMonth ? bab.bitNisirti.bySolsticeMonth.cn : ""}）</div>
        <div>② 行星实宫三分：{bab.rows.filter((r: any) => !r.missing && r.inOwnTrip).map((r: any) => `${r.cn}(${kiVerdict(r)})`).join("；") || "本盘无行星落其本三分"}</div>
        <div>③ 生日日段主：第 {bab.babylonianDate.day} 日 → {bab.bitNisirti.byDaySegment ? bab.bitNisirti.byDaySegment.cn : "—"}星段</div>
        <Caveat>「位」于星盘中为三分+日段方案，非希腊宫位、亦非「旺=力量增强」；楔文旺位只给宫，度数属希腊叠加。</Caveat>
      </Block>

      <Block title="行星-神-圣数-吉凶">
        {bab.rows.filter((r: any) => !r.missing).map((r: any) => (
          <div key={r.key}><b>{r.cn}</b> · {r.god}{r.number ? ` · 圣数 ${r.number}` : ""} · {r.nature}
            <span style={{ opacity: 0.7, marginLeft: 6, fontSize: 11.5 }}>{(BABYLON_PLANETS.find((p: any) => p.key === r.key) || {}).note}</span>
          </div>
        ))}
      </Block>

      <Block title="神祇祈请">
        <div style={{ fontStyle: "italic" }}>ina amat Bēl u Bēltīja lišlim —— 愿凭 Bēl 与 Bēltīja 之命而安。</div>
        <Caveat>星盘多以此式收尾；另一城邦作 Anu 与 Antu。多数星盘仅记数据不作预言；少数附「其寿将长/他将有子嗣/他将见获利」类后件。</Caveat>
      </Block>

      <Block title="距星说明"><Caveat>{NOTES.normalStars}</Caveat></Block>

      </BabylonDetails>
    </section>
  );
}

/* ───────────────────────── P2 数理星历 ───────────────────────── */
function BabylonStepGraph({ zones }: { zones: any[] }) {
  const W = 520, H = 130, pad = 26;
  const values = zones.map(z => sexParse(z.w));
  const max = Math.max(...values) * 1.12, min = Math.min(...values) * 0.85;
  const x = (lon: number) => pad + lon / 360 * (W - pad * 2);
  const y = (value: number) => H - pad / 2 - (value - min) / (max - min) * (H - pad * 1.4);
  return <svg role="img" aria-label="会合弧阶梯函数" viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", maxWidth: 640 }}>
    <line x1={pad} y1={H-pad/2} x2={W-pad} y2={H-pad/2} stroke="rgba(122,94,48,.35)" />
    {[0, 90, 180, 270, 360].map(d => <text key={d} x={x(d)} y={H-2} fontSize="9" textAnchor="middle" fill="currentColor">{d}°</text>)}
    {zones.map((z, i) => {
      const to = z.to < z.from ? z.to + 360 : z.to, value = sexParse(z.w);
      return <g key={i}><line x1={x(z.from)} y1={y(value)} x2={x(Math.min(to, 360))} y2={y(value)} stroke="#b78a45" strokeWidth="2.2" />
        {to > 360 && <line x1={x(0)} y1={y(value)} x2={x(to-360)} y2={y(value)} stroke="#b78a45" strokeWidth="2.2" />}
        <text x={x((z.from + (to-z.from)/2) % 360)} y={y(value)-5} fontSize="9" textAnchor="middle" fill="currentColor">{z.w}</text></g>;
    })}
  </svg>;
}
function BabylonZigzagGraph({ params, count, label }: { params: any; count: number; label: string }) {
  const W = 520, H = 130, pad = 26;
  const min = sexParse(params.m), max = sexParse(params.M), step = sexParse(params.d);
  let value = sexParse(params.mu), dir = 1;
  const values = Array.from({ length: count }, () => {
    const out = value; value += dir * step;
    if (value > max) { value = 2 * max - value; dir = -1; }
    else if (value < min) { value = 2 * min - value; dir = 1; }
    return out;
  });
  const x = (i: number) => pad + i / (count-1) * (W-pad*2);
  const y = (v: number) => H-pad/2 - (v-min*.98)/(max*1.02-min*.98)*(H-pad*1.4);
  return <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} style={{ width:"100%", maxWidth:640 }}>
    <line x1={pad} y1={y(max)} x2={W-pad} y2={y(max)} stroke="#bf3c36" strokeDasharray="3,3" />
    <line x1={pad} y1={y(min)} x2={W-pad} y2={y(min)} stroke="#3d8f74" strokeDasharray="3,3" />
    <text x={W-pad+2} y={y(max)+3} fontSize="9" fill="#bf3c36">M</text><text x={W-pad+2} y={y(min)+3} fontSize="9" fill="#3d8f74">m</text>
    <polyline points={values.map((v,i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke="#b78a45" strokeWidth="1.6" />
  </svg>;
}
function EphemerisTab({ lons, opts, sidereal, referenceLayout, schemePanel }: any) {
  const [planet, setPlanet] = useState<string>("jupiter");
  const [mercuryPhase, setMercuryPhase] = useState<string>("mf");
  const [venusPhase, setVenusPhase] = useState<string>("el");
  const useB = opts.ephemerisSource === "systemB";
  const anchor = lons[planet] !== undefined ? lons[planet] : 0;
  const series = useMemo(() => {
    try {
      if (planet === "jupiter") return useB ? jupiterSeriesB(anchor, 24) : jupiterSeriesA(anchor, 24);
      if (planet === "saturn") return saturnSeriesA(anchor, 24);
      if (planet === "mars") return marsSeriesA(anchor, 24);
      if (planet === "venus") return venusSeriesA(anchor, venusPhase, 24);
      if (planet === "mercury") return mercurySeriesA(anchor, mercuryPhase, 24);
    } catch (e) {
      return null;
    }
    return null;
  }, [planet, anchor, useB, venusPhase, mercuryPhase]);

  const moonRows = useMemo(() => {
    const n = 24;
    const phi = lunarPhiSeq(n);
    const lonsSun = lunarBSeq(lons.sun || 0, n);
    const f = lunarFSeqA(n);
    let prevC: number | null = null;
    return Array.from({ length: n }, (_, i) => {
      const c = dayLengthC(lonsSun[i].lon, opts.solstice === "B8" ? 8 : 10);
      const cp = prevC === null ? null : cPrime(prevC as number, c);
      prevC = c;
      return { i: i + 1, phi: phi[i], b: lonsSun[i].lon, bw: lonsSun[i].w, c, cp, f: f[i] };
    });
  }, [lons.sun, opts.solstice]);

  const period = PERIOD_RELATIONS.find((p: any) => p.planet === planet);
  const dc = DATE_CONSTANTS.find((p: any) => p.planet === planet);
  const zones = planet === "jupiter" ? SYSTEM_A.jupiter.zones : planet === "saturn" ? SYSTEM_A.saturn.zones
    : planet === "mars" ? SYSTEM_A.mars.zones : planet === "mercury" ? SYSTEM_A.mercury[mercuryPhase].zones
    : planet === "venus" && venusPhase !== "el" ? SYSTEM_A.venus[venusPhase] : null;
  const content = (
    <section className={referenceLayout ? "babylon-ephemeris-content" : undefined} style={paneStyle} aria-label="巴比伦数理星历">
      <div className={referenceLayout ? "babylon-ephemeris-toolbar" : undefined} style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      <div className={referenceLayout ? "babylon-planet-segment" : undefined} style={referenceLayout ? undefined : { display: "flex", gap: 6, flexWrap: "wrap" }}>
        {[["jupiter", "木星"], ["saturn", "土星"], ["mars", "火星"], ["venus", "金星"], ["mercury", "水星"], ["moon", "月亮"]].map(([k, label]) => (
          <ShadcnButton unstyled key={k} type="button" onClick={() => setPlanet(k)} aria-pressed={planet === k}
            style={referenceLayout ? undefined : { ...CONTROL_STYLE, background: planet === k ? "var(--xy-accent-soft)" : "transparent" }}>{label}</ShadcnButton>
        ))}
      </div>
      {planet === "mercury" ? (
        <div className="babylon-phase-control"><XQSelect ariaLabel="水星相位" value={mercuryPhase} onChange={setMercuryPhase}
          options={[["mf", "晨初见 Γ"], ["ef", "昏初见 Ξ"], ["ml", "晨末见 Σ"], ["el", "昏末见 Ω"]].map(([value, label]) => ({ value, label }))} /></div>
      ) : null}
      {planet === "venus" ? (
        <div className="babylon-phase-control"><XQSelect ariaLabel="金星相位" value={venusPhase} onChange={setVenusPhase}
          options={[["el", "昏末见 Ω(恒 215;30)"], ["mf", "晨初见 Γ"], ["ml", "晨末见 Σ"], ["ef", "昏初见 Ξ"]].map(([value, label]) => ({ value, label }))} /></div>
      ) : null}
      </div>
      {zones && <div className={referenceLayout ? "babylon-ephemeris-card" : undefined}><Block title="阶梯函数（会合弧随黄经分带）"><BabylonStepGraph zones={zones} /></Block></div>}
      {planet === "jupiter" && useB && <div className={referenceLayout ? "babylon-ephemeris-card" : undefined}><Block title="锯齿函数（会合弧随序号）"><BabylonZigzagGraph params={SYSTEM_B.jupiter} count={30} label="木星锯齿函数" /></Block></div>}
      {!referenceLayout && planet === "moon" && <Block title="Φ 列锯齿（前 40 步）"><BabylonZigzagGraph params={LUNAR_PHI} count={40} label="月亮 Φ 锯齿函数" /></Block>}
      {!referenceLayout && <div style={noteStyle}>
        锚 = 本盘该行星恒星黄经{!sidereal ? "（本盘非毕宿锚口径 → 锚取 0，仅示算法本身，标注「未取数」）" : ""}；
        递推口径：{useB ? (planet === "jupiter" ? "锯齿函数（System B · 木星表）" : "阶梯函数（System A；锯齿 B 仅木星有表）") : `阶梯函数（System A${opts.ephemerisSource === "swiss" ? "，锚点取现代实位" : ""}）`}。
      </div>}
      {planet === "moon" ? (
        <div className={referenceLayout ? "babylon-ephemeris-card" : undefined}>
          {referenceLayout && <div className="babylon-block-title">月亮多列星历（逐朔望；可真算列）</div>}
          
            <SharedTable density="compact" containerProps={{"style":{ overflowX: "auto" }}} >
              <thead><tr style={{ opacity: 0.65 }}><th style={cellStyle}>行</th><th style={cellStyle}>Φ(UŠ)</th><th style={cellStyle}>B 太阳黄经</th><th style={cellStyle}>太阳月速</th><th style={cellStyle}>C 昼长(UŠ)</th><th style={cellStyle}>C′</th><th style={cellStyle}>F 月速(°/日)</th></tr></thead>
              <tbody>
                {moonRows.map((r) => (
                  <tr key={r.i}>
                    <td style={cellStyle}>{r.i}</td>
                    <td style={cellStyle}>{sexFormat(r.phi, { frac: 2, intGroups: true })}</td>
                    <td style={cellStyle}>{signDeg(r.b)}</td>
                    <td style={cellStyle}>{sexFormat(r.bw, { frac: 2 })}</td>
                    <td style={cellStyle}>{r.c.toFixed(1)}</td>
                    <td style={cellStyle}>{r.cp === null ? "—" : r.cp.toFixed(2)}</td>
                    <td style={cellStyle}>{sexFormat(r.f, { frac: 2 })}</td>
                  </tr>
                ))}
              </tbody>
            </SharedTable>
          
          <Caveat>Φ 锯齿 M={LUNAR_PHI.M} / m={LUNAR_PHI.m} / d={LUNAR_PHI.d}（周期 6247 月 ≈ 505 年）；B 太阳两带 快 30;0（处女13°→双鱼27°）/慢 28;7,30；C 按 3:2 比（216/144/180 UŠ）。F 极值为由 μ/d/周期派生（非原校）；E(黄纬)/Ψ(食分)/G/J 之精确参数未公开原校——结构：Φ→E→Ψ（节点偏移 ±6 finger）、K=G+J、M(n)=M(n−1)+29ᵈ+K。</Caveat>
        </div>
      ) : series ? (
        <div className={referenceLayout ? "babylon-ephemeris-card" : undefined} >
          {referenceLayout && <><div className="babylon-block-title">现象序列（自本盘位置推演 24 步）</div><div style={noteStyle}>
            递推：{useB ? (planet === "jupiter" ? "锯齿函数（System B · 木星表）" : "阶梯函数（System A；锯齿 B 仅木星有表）") : `阶梯函数（System A${opts.ephemerisSource === "swiss" ? "，锚点取现代实位" : ""}）`}。
            {!sidereal && "本盘非毕宿锚口径，锚取 0，仅示算法。"}
          </div></>}
          <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} >
            <thead><tr style={{ opacity: 0.65 }}><th style={cellStyle}>#</th><th style={cellStyle}>黄经</th><th style={cellStyle}>宫位</th><th style={cellStyle}>会合弧 Δλ</th><th style={cellStyle}>间隔 Δt</th></tr></thead>
            <tbody>
              {series.map((r: any, i: number) => (
                <tr key={i}>
                  <td style={cellStyle}>{i + 1}</td>
                  <td style={cellStyle}>{r.lon.toFixed(2)}°</td>
                  <td style={cellStyle}>{signDeg(r.lon)}</td>
                  <td style={cellStyle}>{r.w !== undefined ? `${sexFormat(r.w, { frac: 2 })}°` : "—"}</td>
                  <td style={cellStyle}>{r.months !== undefined ? `${r.months} 月 + ${sexFormat(r.tithi, { frac: 2 })} t` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
        </div>
      ) : <div style={noteStyle}>该星相位序列不可算（未取数）。</div>}
      {referenceLayout && planet === "moon" && <div className="babylon-ephemeris-card"><Block title="Φ 列锯齿（前 40 步）"><BabylonZigzagGraph params={LUNAR_PHI} count={40} label="月亮 Φ 锯齿函数" /></Block></div>}
      {!referenceLayout && period ? (
        <Block title="周期关系">
          <div>Π = {period.Pi} 现象 · Z = {period.Z} 黄道回 · Y = {period.Y} 年；均会合弧 = {period.arc}（= {period.arcDec}°）</div>
          {period.note ? <Caveat>{period.note}</Caveat> : null}
        </Block>
      ) : null}
      {(!referenceLayout || planet === "moon") && <div className={referenceLayout ? "babylon-ephemeris-card" : undefined}><Block title="Saros 食可能格局（38 = 33×6 + 5×5）">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
          {sarosPattern().map((m, i) => <span key={i} style={{ padding: "1px 6px", borderRadius: 6, background: "rgba(148,163,184,.18)", fontSize: 11.5 }}>{m}</span>)}
        </div>
        <Caveat>一 Saros（223 朔望月 ≈ 18 年 11 日 8 时）内食可能之月序；分 5 组 8,7,8,7,8，组内隔 6 月、组间 5 月。选食：黄纬变号附近 |E| 最小（E 规则）或 Ψ′ 刚转正（Ψ′ 规则）。</Caveat>
      </Block></div>}
      {!referenceLayout && <Block title="周期恒等式自检（verifyPeriods）">
        {verifyPeriods().map((c: any) => (
          <div key={c.name} style={{ fontSize: 12.5 }}>{c.ok ? "✓" : "✗"} {c.name}{c.val !== undefined ? `　val=${Number(c.val).toFixed(4)}` : ""}</div>
        ))}
      </Block>}
    </section>
  );
  if (!referenceLayout) return content;
  return <div className="babylon-product-layout"><div className="babylon-product-content">{content}</div>
    <BabylonDetails className="babylon-product-settings">{schemePanel}
      {period && <section style={paneStyle}><Block title="周期关系"><div>Π = {period.Pi} 现象 · Z = {period.Z} 黄道回 · Y = {period.Y} 年</div><div>均会合弧 = {period.arc}（= {period.arcDec}°）</div>{period.note && <Caveat>{period.note}</Caveat>}</Block></section>}
      {dc && <section style={paneStyle}><Block title="日期常数"><div>Δt = Δλ + c；c = {dc.c} tithi · 整月基数 {dc.baseMonths} 月</div>{dc.variants && <Caveat>变体：{dc.variants}</Caveat>}</Block></section>}
      {planet === "jupiter" && <section style={paneStyle}><Block title="梯形法（速度线性递减）"><div>首 60 日行 10;45°；日 60–120 行 5;30°。</div><div>速度-时间图下面积即行程；等积二分得半程时刻约第 {TRAPEZOID.tau.toFixed(1)} 日（非时间中点）。</div><Caveat>速度线性、位置随时间二次；第一留→冲 −4;25°、冲→第二留 −5;35°（全逆行 −10;0°）。可见期 1/3、1/2、2/3 分别为第一留、冲、第二留。</Caveat></Block></section>}
      {planet === "mercury" && <section style={paneStyle}><Block title="水星四相位分带（逐带核得）">
        {[["mf", "晨初见 Γ"], ["ef", "昏初见 Ξ"], ["ml", "晨末见 Σ"], ["el", "昏末见 Ω"]].map(([key, label]) => {
          const item: any = SYSTEM_A.mercury[key];
          return <div key={key}><b>{label}</b>（周期 {item.period}；Δλ={item.dLam}；c={item.c}）<div style={{ opacity: .8, fontSize: 11.5 }}>{item.zones.map((z: any) => `${z.w}@${z.from}°`).join(" · ")}</div></div>;
        })}
        <Caveat>14 个振幅中 9 个大于本带带长，一步常跨两界；另有更早的三列星历系统。</Caveat>
      </Block></section>}
      {(planet === "mars" || planet === "saturn") && <section style={paneStyle}><Block title="锯齿（System B）参数"><div>{planet === "mars" ? `仅均值 μ=${SYSTEM_B.mars.mu} 确；极值未公开原校。` : `仅 d=${SYSTEM_B.saturn.d} 确（三变体同 d）；极值未公开原校。`}</div></Block></section>}
      {planet === "venus" && <section style={paneStyle}><Block title="金星说明"><div>各现象弧值为「超出 360°」部分（真跳 = 360° + 值）；昏末见全黄道恒 215;30°。</div><Caveat>8 年约等于 5 会合（octaeteris）；无真正锯齿系统。</Caveat></Block></section>}
    </BabylonDetails></div>;
}

/* ───────────────────────── P3 图式天文（Mul.Apin） ───────────────────────── */
function BabylonPaths() {
  const W = 640, H = 420;
  const bands = [
    { key:"enlil", y:30, h:130, fill:"rgba(79,111,156,.12)", data:MULAPIN.paths.enlil },
    { key:"anu", y:165, h:120, fill:"rgba(154,106,37,.12)", data:MULAPIN.paths.anu },
    { key:"ea", y:290, h:105, fill:"rgba(61,143,116,.12)", data:MULAPIN.paths.ea },
  ];
  const hash = (name: string) => { let h = 0; for (let i=0; i<name.length; i++) h = (h*31 + name.charCodeAt(i)) % 9973; return h/9973; };
  return <svg role="img" aria-label="三道星空" viewBox={`0 0 ${W} ${H}`} style={{ width:"100%", maxWidth:800 }}>
    {bands.map(b => <g key={b.key}>
      <rect x={10} y={b.y} width={W-20} height={b.h} rx={10} fill={b.fill} stroke="rgba(122,94,48,.28)" />
      <text x={20} y={b.y+17} fontSize="12.5" fontWeight="600" fill="var(--babylon-ink)">{b.data.cn} · {b.data.count} 星（赤纬 {b.data.decl}）</text>
      {b.data.stars.map((name: string, i: number) => {
        const x = 24 + (i+.5)/b.data.stars.length*(W-60), y = b.y+30+hash(name)*(b.h-44);
        return <g key={i}><circle cx={x} cy={y} r={2.1} fill="var(--babylon-ink)" opacity=".85" /><text x={x} y={y+11} fontSize="7.5" fill="var(--babylon-ink)" opacity=".75" textAnchor="middle">{name.split("(")[0].slice(0,8)}</text><title>{name}</title></g>;
      })}
      {b.data.caveat && <text x={W-18} y={b.y+15} fontSize="8" fill="var(--babylon-ink)" opacity=".55" textAnchor="end">{b.data.caveat}</text>}
    </g>)}
    <text x={W/2} y={H-6} fontSize="9" fill="var(--babylon-ink)" opacity=".7" textAnchor="middle">三道以约 ±17° 赤纬为界；五行星行于中道（月路）。{MULAPIN.pathCountCaveat}</text>
  </svg>;
}
function MulApinTab({ referenceLayout, schemePanel,skyCards }: any) {
  const [view, setView] = useState<string>("paths");
  let acc = 0;
  const ziqpu = BABYLON_ZIQPU.map((z: any) => { acc += z.us; return { ...z, at: acc }; });
  const total = acc || 1;
  const C = referenceLayout ? 280 : 210, R = referenceLayout ? 232 : 170;
  const ang = (us: number, r: number) => {
    const t = (90 - us / total * 360) * Math.PI / 180;
    return [C + r * Math.cos(t), C - r * Math.sin(t)];
  };
  return (
    <section className={referenceLayout ? "babylon-product-layout" : undefined} style={referenceLayout ? undefined : paneStyle} aria-label="巴比伦图式天文">
      <div className={referenceLayout ? "babylon-product-content babylon-mulapin-stage" : undefined} style={referenceLayout ? paneStyle : undefined}>
      <div className={referenceLayout ? "babylon-view-segment" : undefined} style={referenceLayout ? undefined : { display: "flex", gap: 6 }}>
        {[["paths", "三道星空"], ["ziqpu", "ziqpu 中天环"]].map(([k, label]) => (
          <ShadcnButton unstyled key={k} type="button" onClick={() => setView(k)} aria-pressed={view === k}
            style={referenceLayout ? undefined : { ...CONTROL_STYLE, background: view === k ? "var(--xy-accent-soft)" : "transparent" }}>{label}</ShadcnButton>
        ))}
      </div>
      <div className={referenceLayout ? "babylon-mulapin-visual" : undefined}>{view === "paths" ? (
        <BabylonPaths />
      ) : (
        <div style={{ overflowX: "auto" }}>
          <svg viewBox={referenceLayout ? "0 0 560 560" : "0 0 420 420"} style={{ width: "100%", maxWidth: referenceLayout ? 560 : 420 }} role="img" aria-label="ziqpu 中天环">
            <circle cx={C} cy={C} r={R} fill="none" stroke="rgba(122,94,48,.35)" strokeWidth="1" />
            {referenceLayout && <circle cx={C} cy={C} r={R-40} fill="none" stroke="rgba(122,94,48,.18)" strokeWidth=".7" strokeDasharray="2,4" />}
            {ziqpu.map((z: any) => {
              const [x, y] = ang(z.at, R);
              const [tx, ty] = ang(z.at, R - 22);
              const [lx, ly] = ang(z.at, R + 16);
              return (
                <g key={z.r}>
                  {referenceLayout && <line x1={tx} y1={ty} x2={x} y2={y} stroke="var(--babylon-gold)" strokeWidth=".7" opacity=".6" />}
                  <circle cx={x} cy={y} r={2.3} fill="var(--babylon-gold)" />
                  <text x={lx} y={ly + 3} fontSize={referenceLayout ? "8.2" : "7.5"} fill="var(--babylon-ink)" textAnchor="middle">{z.cn}</text>
                  <title>{`${z.r} ${z.cn}（${z.en}）· ${z.modern} · 距前星 ${z.us} UŠ`}</title>
                </g>
              );
            })}
            <text x={C} y={C - 6} fontSize="11" textAnchor="middle" fill="var(--babylon-ink)" fontWeight="600">ziqpu 中天环</text>
            <text x={C} y={C + 10} fontSize="8.5" textAnchor="middle" fill="var(--babylon-soft-ink,rgba(122,94,48,.8))">12 bēru = 360°；1 UŠ = 1° = 4 分钟</text>
            {referenceLayout && <text x={C} y={C + 30} fontSize="8" textAnchor="middle" fill="var(--babylon-ink)" opacity=".6">立于北道、对观测者胸口的中天之星，借以夜间报时</text>}
          </svg>
          {!referenceLayout && <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} >
            <thead><tr style={{ opacity: 0.65 }}><th style={cellStyle}>星</th><th style={cellStyle}>距前星 UŠ</th><th style={cellStyle}>现代对应</th></tr></thead>
            <tbody>
              {BABYLON_ZIQPU.map((z: any) => (
                <tr key={z.r}><td style={cellStyle}>{z.r} {z.cn}（{z.en}）</td><td style={cellStyle}>{z.us}</td><td style={cellStyle}>{z.modern}</td></tr>
              ))}
            </tbody>
          </SharedTable>}
          {!referenceLayout && <Caveat>立于北道、对观测者胸口的中天之星，借以夜间报时。出处：{NOTES.ziqpu}</Caveat>}
        </div>
      )}</div>
      </div>
      <BabylonDetails className={referenceLayout ? "babylon-product-settings" : undefined} style={referenceLayout ? undefined : { display: "grid", gap: 10 }}>
      {referenceLayout && schemePanel}
      {skyCards}
      <Block title="偕日升日期（理想历）">
        <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} >
          <thead><tr style={{ opacity: 0.65 }}><th style={cellStyle}>日期</th><th style={cellStyle}>偕日升之星</th></tr></thead>
          <tbody>
            {MULAPIN.heliacal.map((h: any, i: number) => (
              <tr key={i}>
                <td style={cellStyle}>{(MONTHS[h.month - 1] || {}).akk}（{(MONTHS[h.month - 1] || {}).cn}）{h.day} 日</td>
                <td style={cellStyle}>{h.stars}{h.water ? `（水钟 ${h.water}）` : ""}</td>
              </tr>
            ))}
          </tbody>
        </SharedTable>
        <Caveat>理想年 12×30=360 日；「某星于 M 月 d 日升」= 赤经 (d+(M−1)×30)°；日号皆 5 的倍数。{MULAPIN.intervals.join(";")}。</Caveat>
      </Block>
      <Block title="月路星（黄道前身，17 星）">
        <div>{MULAPIN.moonPath.join(" → ")}</div>
        <Caveat>{MULAPIN.moonPathCaveat} 后于约前 400 年规整为 12×30° 均匀黄道（星团/天牛并入金牛，燕/Anunitu 并入双鱼，雇工成白羊）。</Caveat>
      </Block>
      <Block title="汇编内 ziqpu 星（14）"><div>{BABYLON_ZIQPU_MULAPIN.join("、")}</div></Block>
      <Block title="五星图式可见期">
        <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} >
          <thead><tr style={{ opacity: 0.65 }}><th style={cellStyle}>行星</th><th style={cellStyle}>可见</th><th style={cellStyle}>隐没</th></tr></thead>
          <tbody>{MULAPIN.visibility.map((v: any) => (
            <tr key={v.planet}><td style={cellStyle}>{v.cn}</td><td style={cellStyle}>{v.visible}</td><td style={cellStyle}>{v.invisible}</td></tr>
          ))}</tbody>
        </SharedTable>
        <Caveat>{MULAPIN.visibilityNote}</Caveat>
      </Block>
      <Block title="置闰与昼夜（图式）">
        {MULAPIN.intercalation.rules.map((r: string, i: number) => <div key={i}>· {r}</div>)}
        <Caveat>{MULAPIN.intercalation.arithmetic} {MULAPIN.intercalation.dayNight}</Caveat>
      </Block>
      {referenceLayout && <Block title="ziqpu 距表出处"><Caveat>{NOTES.ziqpu}</Caveat></Block>}
      </BabylonDetails>
    </section>
  );
}

/* ───────────────────────── P4 微黄道 ───────────────────────── */
const MICRO_GRID = buildMicroGrid();
function MicrozodiacTab({ lons, opts, sidereal, referenceLayout, schemePanel }: any) {
  const variant = opts.dodecaVariant === "A" ? "A" : "B";
  // 无月时先显示经典算例；用户手选后，迟到的月亮不再覆盖。
  const [position, setPosition] = useState(() => ({ lon: lons.moon !== undefined ? lons.moon : 287, source: lons.moon !== undefined ? "moon" : "classic" }));
  const touched = useRef(false);
  const lon = position.lon;
  useEffect(() => {
    if (!sidereal || lons.moon === undefined) return;
    setPosition(old => old.source === "moon" || (old.source === "classic" && !touched.current) ? { lon: lons.moon, source: "moon" } : old);
  }, [lons.moon, sidereal]);
  const chooseSource = (source: string) => {
    touched.current = true;
    setPosition(old => ({ source, lon: source === "moon" ? lons.moon : source === "sun" ? lons.sun : source === "classic" ? 287 : old.lon }));
  };
  const setLon = (lon: number) => { touched.current = true; setPosition({ lon, source: "custom" }); };
  const { sign, deg } = lonToSignDeg(lon);
  const dd = dodeca12(lon, variant);
  const d13 = kalendertextD(lon);
  const k277 = kalendertextK(lon);
  const dateOf277 = lonToSchematicDate(k277);
  const seg13 = lonToSignDeg(d13);
  const selSign = babylonSign(sign);
  return (
    <section className={referenceLayout ? "babylon-product-layout" : undefined} style={referenceLayout ? undefined : paneStyle} aria-label="巴比伦微黄道">
      <div className={referenceLayout ? "babylon-product-content" : undefined} style={referenceLayout ? paneStyle : undefined}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, fontSize: 12.5 }}>
        {referenceLayout && <div style={{ width: "min(100%, 150px)", flex: "0 1 150px", minWidth: 0 }}><XQSelect ariaLabel="微黄道来源" value={position.source} onChange={chooseSource}
          options={[
            ...(lons.moon !== undefined ? [{ value: "moon", label: "本盘月亮" }] : []),
            ...(lons.sun !== undefined ? [{ value: "sun", label: "本盘太阳" }] : []),
            { value: "classic", label: "经典算例（摩羯 17°）" }, { value: "custom", label: "自选微段（点网格）" },
          ]} /></div>}
        <span>当前位置：<b>{selSign ? selSign.cn : sign} {sexFormat(deg, { frac: 1 })}°</b>（L={lon.toFixed(2)}°）</span>
        {referenceLayout && <span style={noteStyle}>点网格单元可任选微段中点</span>}
        {!referenceLayout && <Slider thumbLabel="微黄道黄经" min={0} max={359.5} step={0.5} value={lon} onValueChange={setLon} style={{ width: "100%" }} />}
      </div>
      <div className={referenceLayout ? "babylon-micro-scroll" : undefined} role={referenceLayout ? "region" : undefined} aria-label={referenceLayout ? "微黄道网格" : undefined} tabIndex={referenceLayout ? 0 : undefined}>
      <div className={referenceLayout ? "babylon-micro-grid" : undefined} style={{ display: "grid", gridTemplateColumns: "repeat(13,minmax(0,1fr))", gap: 2, fontSize: referenceLayout ? 12 : 9.5 }}>
        <div className={referenceLayout ? "babylon-micro-head" : undefined} style={{ opacity: referenceLayout ? 1 : 0.6 }}>宫\段</div>
        {Array.from({ length: 12 }, (_, k) => <div key={`h${k}`} className={referenceLayout ? "babylon-micro-head" : undefined} style={{ opacity: referenceLayout ? 1 : 0.6, textAlign: "center" }}>{k + 1}</div>)}
        {BABYLON_SIGNS.map((s: any) => (
          [<div key={`sh${s.n}`} className={referenceLayout ? "babylon-micro-head" : undefined} title={s.cune} style={{ fontWeight: 600 }}>{s.cn}</div>].concat(
            Array.from({ length: 12 }, (_, kk) => {
              const k = kk + 1;
              const ms = microSegment(s.n, k);
              const from = (s.n - 1) * 30 + (k - 1) * 2.5;
              const isSel = sign === s.n && Math.floor(deg / 2.5) === kk;
              const is13 = seg13.sign === s.n && Math.floor(seg13.deg / 2.5) === kk;
              const msInfo = babylonSign(ms);
              return (
                <ShadcnButton unstyled key={`${s.n}-${k}`} type="button" onClick={() => setLon(from + 1.25)}
                  title={`${s.cn}第 ${k} 段（${from}°–${from + 2.5}°）→ 微宫 ${msInfo ? msInfo.cn : ms}`}
                  style={{
                    padding: "1px 0", fontSize: referenceLayout ? 12 : 9, borderRadius: 3, cursor: "pointer",
                    border: isSel ? "1px solid #bf3c36" : is13 ? "1px dashed #3d8f74" : "1px solid rgba(128,128,128,.25)",
                    background: "transparent", color: "inherit",
                  }}>{msInfo ? msInfo.cn : ms}</ShadcnButton>
              );
            })
          )
        ))}
      </div>
      </div>
      <div style={noteStyle}>红框 = 当前位置所在微段；绿虚框 = ×13 图式月位所落微段。单元字 = 该微段所属「微宫」（自本宫起顺数）。</div>
      </div>
      <BabylonDetails className={referenceLayout ? "babylon-product-settings" : undefined} style={referenceLayout ? undefined : { display: "grid", gap: 10 }}>
      {referenceLayout && schemePanel}
      <Block title={`三算法读出（变体 ${variant}）`}>
        <div>·「十二分」dodecatemorion：宫内度 {sexFormat(deg, { frac: 1 })}° × 12 → <b>{fmtLonOut(dd.lon)}</b></div>
        <div>· 命名微段：{selSign ? selSign.cn : ""}第 {dd.microIndex} 段 → 微宫 <b>{babylonSign(dd.microSign)?.cn || ""}</b></div>
        <div>· ×13（图式月）：13×L mod 360 = <b>{d13.toFixed(1)}°</b>（{fmtLonOut(d13)}）</div>
        <div>· ×277（历日逆映射）：277×L mod 360 = <b>{k277.toFixed(1)}°</b> → 图式 {dateOf277.M} 月 {Math.round(dateOf277.d)} 日</div>
        <Caveat>恒等式 13×277 = 3601 ≡ 1 (mod 360)：乘 277 撤销乘 13（楔文 277 写作 4,37）。×12=仅距角（2.5°微↔30°实）；×13=×12+随日 1°；变体 A（加于宫起点）与 B（加于点本身）结果可差约 29°，楔文方案表行如 B。</Caveat>
      </Block>
      <Block title={`所在宫对应（${selSign ? selSign.cn : ""}）`}>
        <div>身体部位：{selSign ? selSign.body : "—"}（{selSign ? selSign.bodyAkk : ""}）</div>
        <div>仪式配料：{selSign ? selSign.ingredient : "—"}</div>
        <div>巫术/咒类：{selSign && selSign.magic ? selSign.magic : "（该宫未见楔文记载）"}</div>
        <div>旺星（秘密之屋）：{selSign && selSign.exaltOf ? (PLANET_CN[selSign.exaltOf] || selSign.exaltOf) : "（无）"}</div>
        <Caveat>配料或为理论性/暗名（「狮血」类代号）。逐宫「石–草–木」与「城市/神庙」两栏：{MICROZODIAC_EXTRA.stones.caveat}</Caveat>
      </Block>
      <Block title="微段网格结构（144 段）">
        <div>每宫 12 微段 × 2;30° = 144 段；网格样例（宫 1 前 6 段）：{MICRO_GRID.filter((g: any) => g.S === 1 && g.k <= 6).map((g: any) => `${g.k}→${g.microSign}`).join(" ")}</div>
        <Caveat>首段=本宫、续段顺黄道：微宫 = ((宫−1+段−1) mod 12)+1。{MICROZODIAC_EXTRA.microzodiac13} 受孕预兆圆图：{MICROZODIAC_EXTRA.conception}</Caveat>
      </Block>
      </BabylonDetails>
    </section>
  );
}

/* ───────────────────────── P5 医疗占星 ───────────────────────── */
function MelothesiaTab({ lons, sidereal, referenceLayout, schemePanel }: any) {
  const moonSign = sidereal && lons.moon !== undefined ? lonToSignDeg(lons.moon).sign : 1;
  const [sel, setSel] = useState<number>(moonSign);
  const touched = useRef(false);
  useEffect(() => {
    if (sidereal && lons.moon !== undefined && !touched.current) setSel(moonSign);
  }, [sidereal, lons.moon, moonSign]);
  const s = babylonSign(sel);
  return (
    <section className={referenceLayout ? "babylon-product-layout" : undefined} style={referenceLayout ? undefined : paneStyle} aria-label="巴比伦医疗占星">
      <div className={referenceLayout ? "babylon-product-content babylon-medical-stage" : undefined} style={referenceLayout ? paneStyle : undefined}>
        <div style={{ fontSize: referenceLayout ? 16 : 12.5, fontWeight: 600, textAlign: "center" }}>自头至足（ištu muḫḫi adi šēpē）—— 抽象分区轴</div>
        <div className="babylon-medical-axis">
          {BABYLON_SIGNS.map((sg: any) => (
            <ShadcnButton unstyled key={sg.n} type="button" className="babylon-medical-row" aria-pressed={sel === sg.n} onClick={() => { touched.current = true; setSel(sg.n); }}>
              <span>{sg.cn}</span><span className="babylon-medical-cune">{sg.cune}</span>
              <span className="babylon-medical-body">{sg.body}{moonSign === sg.n && sidereal ? "　☾月" : ""}</span>
            </ShadcnButton>
          ))}
        </div>
        <Caveat>结构图仅示「宫 → 部位」映射轴；楔文原件即为表格而非人像。</Caveat>
      </div>
      <BabylonDetails className={referenceLayout ? "babylon-product-settings" : undefined} style={referenceLayout ? undefined : { display: "grid", gap: 10 }}>
        {referenceLayout && schemePanel}
        <div aria-label="星医对应">
          <Block title={`${s ? s.cn : ""} · 星医对应`}>
            <div>身体部位：<b>{s ? s.body : ""}</b>（{s ? s.bodyAkk : ""}）</div>
            <div>仪式配料：{s ? s.ingredient : ""}</div>
            <div>巫术/咒类：{s && s.magic ? s.magic : "（该宫未见楔文记载）"}</div>
            <Caveat>应用逻辑：「〔宫/历单元〕→〔身体部位〕→ 用〔该宫石/草/木〕（于吉日）」。逐宫石草木与城庙名未公开原校——待补，不虚构。</Caveat>
          </Block>
        </div>
        <Block title="吉日链（与吉日历相接）"><div>{HEMEROLOGY.links}</div></Block>
        <Block title="起源之辨（学界未决）"><Caveat>{NOTES.melothesia}</Caveat></Block>
        <Block title="全表（宫 → 部位）">
          <SharedTable density="compact" containerProps={{"style":{ overflowX: "auto" }}}  aria-label="宫位与身体对应">
            <thead><tr><th style={cellStyle}>宫</th><th style={cellStyle}>部位</th><th style={cellStyle}>楔文</th></tr></thead>
            <tbody>{BABYLON_SIGNS.map((sg: any) => <tr key={sg.n} style={{ fontWeight: sel === sg.n ? 700 : 400 }}>
              <td style={cellStyle}>{sg.cn}</td><td style={cellStyle}>{sg.body}</td><td style={cellStyle}>{sg.bodyAkk}</td>
            </tr>)}</tbody>
          </SharedTable>
        </Block>
      </BabylonDetails>
    </section>
  );
}

/* ───────────────────────── P6 天象预兆（EAE） ───────────────────────── */
function EaeTab({ bab, referenceLayout, schemePanel }: any) {
  const birthLand = bab ? landOfMonth(Math.floor(bab.babylonianDate.month.n)) : null;
  const angles: Record<string, number> = { 北: -90, 东: 0, 南: 90, 西: 180 };
  const C = 240, R = 168;
  return (
    <section className={referenceLayout ? "babylon-product-layout" : undefined} style={referenceLayout ? undefined : paneStyle} aria-label="巴比伦天象预兆">
      <div className={referenceLayout ? "babylon-product-content" : undefined} style={referenceLayout ? paneStyle : undefined}>
        <svg role="img" aria-label="四国月食地理" viewBox="0 0 480 480" style={{ width: "100%", maxWidth: 480, margin: "auto", color: "inherit" }}>
          <circle cx={C} cy={C} r={R} fill="rgba(182,147,74,.05)" stroke="rgba(122,94,48,.35)" />
          <circle cx={C} cy={C} r={R*.42} fill="none" stroke="rgba(122,94,48,.3)" strokeDasharray="4,3" />
          <text x={C} y={C+4} textAnchor="middle" fontSize="11" fill="currentColor">月面四象限</text>
          {FOUR_LANDS.map((l: any) => {
            const a=angles[l.dir]*Math.PI/180, x=C+Math.cos(a)*R*.7, y=C+Math.sin(a)*R*.7;
            const hl=birthLand && birthLand.land===l.land;
            return <g key={l.dir}>
              <line x1={C+Math.cos(a)*R*.42} y1={C+Math.sin(a)*R*.42} x2={C+Math.cos(a)*R} y2={C+Math.sin(a)*R} stroke={hl ? "var(--horosa-gold)" : "rgba(122,94,48,.3)"} strokeWidth={hl ? 1.6 : .8} />
              <text x={x} y={y-6} textAnchor="middle" fontSize="13" fill={hl ? "var(--horosa-gold)" : "currentColor"} fontWeight={hl ? 700 : 600}>{l.land.split("(")[0]}</text>
              <text x={x} y={y+10} textAnchor="middle" fontSize="9" fill="currentColor" opacity=".75">{l.dir}方 · {l.wind}</text>
              <text x={x} y={y+24} textAnchor="middle" fontSize="8.5" fill="currentColor" opacity=".6">主 {l.months.join("/")} 月</text>
              <text x={C+Math.cos(a)*(R+22)} y={C+Math.sin(a)*(R+22)+4} textAnchor="middle" fontSize="12" fill="currentColor" opacity=".5">{l.dir}</text>
            </g>;
          })}
          {birthLand && <text x={C} y={26} textAnchor="middle" fontSize="10" fill="var(--horosa-gold)">本盘生月（{Math.floor(bab.babylonianDate.month.n)} 月）所主：{birthLand.land}</text>}
          <text x={C} y={450} textAnchor="middle" fontSize="9.5" fill="currentColor">食时变暗之象限 → 该国之灾；全食 → 普世之灾</text>
          <text x={C} y={464} textAnchor="middle" fontSize="9" fill="currentColor">二元律：右=吉·左=凶；明=吉·暗=凶</text>
        </svg>
        {!birthLand && <div style={noteStyle}>出生月所主之国：未取数（缺出生历日）。</div>}
        <Block title="解读机制"><div>{EAE.mechanism}</div><Caveat>{EAE.ritual}</Caveat></Block>
      </div>
      <BabylonDetails className={referenceLayout ? "babylon-product-settings" : undefined} style={referenceLayout ? undefined : { display: "grid", gap: 10 }}>
      {referenceLayout && schemePanel}
      <Block title="大预兆系列 · 四神分段">
        <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} >
          <thead><tr style={{ opacity: 0.65 }}><th style={cellStyle}>段</th><th style={cellStyle}>泥板</th><th style={cellStyle}>内容</th></tr></thead>
          <tbody>{EAE.segments.map((s: any, i: number) => (
            <tr key={i}><td style={cellStyle}>{s.god}</td><td style={cellStyle}>{s.tablets}</td><td style={cellStyle}>{s.content}{s.caveat ? `（${s.caveat}）` : ""}</td></tr>
          ))}</tbody>
        </SharedTable>
        <Caveat>{EAE.scale}</Caveat>
      </Block>
      <Block title="代表条文（逐字/权威转写）">
        {EAE.examples.map((e: any, i: number) => (
          <div key={i} style={{ marginBottom: 4 }}>
            <span style={{ padding: "1px 6px", borderRadius: 6, background: "rgba(148,163,184,.2)", fontSize: 11.5 }}>{e.type}</span>
            <div style={{ fontStyle: "italic", fontSize: 12.5, marginTop: 2 }}>{e.text}</div>
          </div>
        ))}
        <Caveat>{EAE.exampleCaveat}</Caveat>
      </Block>
      <Block title="颜色象征">
        {BABYLON_COLORS.map((c: any, i: number) => <div key={i}>· {c.color} — {c.planet}：{c.meaning}{c.caveat ? "（各条不一）" : ""}</div>)}
      </Block>
      <Block title="行星预兆主题">
        {EAE.planetOmens.map((p: any, i: number) => <div key={i}>· <b>{p.cn}</b>：{p.theme}</div>)}
        <Caveat>{EAE.verbs} 二元属性（右/左、明/暗、日期、象限）+ 四国地理叠加得出所指之国与时机。{NOTES.fourLands}</Caveat>
      </Block>
      </BabylonDetails>
    </section>
  );
}

/* ───────────────────────── P7 年历预测 ───────────────────────── */
function AlmanacTab({ bab, referenceLayout, schemePanel,skyCards }: any) {
  const W=640, H=380, axisY=H-56;
  const x=(back: number) => 36+(1-back/90)*(W-90);
  const year = bab?.babylonianDate.seYear;
  return (
    <section className={referenceLayout ? "babylon-product-layout" : undefined} style={referenceLayout ? undefined : paneStyle} aria-label="巴比伦年历预测">
      <div className={referenceLayout ? "babylon-product-content" : undefined} style={referenceLayout ? { ...paneStyle, alignItems: "center" } : undefined}>
        <svg role="img" aria-label="目标年取数图" viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", maxWidth: 640, margin: "auto" }}>
          <line x1={30} y1={axisY} x2={W-24} y2={axisY} stroke="rgba(122,94,48,.4)" />
          {[0,18,46,59,71,79,83].map(back => <g key={back}>
            <line x1={x(back)} y1={axisY-3} x2={x(back)} y2={axisY+3} stroke="currentColor" />
            <text x={x(back)} y={axisY+15} textAnchor="middle" fontSize="9" fill="currentColor">{back === 0 ? `目标年 ${year ?? "未取数"}` : `−${back}`}</text>
          </g>)}
          {GOAL_YEAR.map((g: any, gi: number) => g.periods.map((p: number, pi: number) => {
            const y=34+gi*40, color=PLANET_COLOR[g.planet] || "#777";
            return <g key={`${g.planet}-${pi}`}>
              <path d={`M${x(p)},${y+12} C ${x(p)},${axisY-60} ${x(0)},${y+40} ${x(0)},${axisY-6}`} fill="none" stroke={color} strokeWidth="1.3" opacity=".65" strokeDasharray={pi ? "4,3" : undefined} />
              <circle cx={x(p)} cy={y+12} r="3" fill={color} />
              <text x={x(p)} y={y+6} textAnchor="middle" fontSize="10" fontWeight="600" fill={color}>{g.cn} −{p}</text>
            </g>;
          }))}
          <circle cx={x(0)} cy={axisY-6} r="4.5" fill="var(--horosa-gold)" />
          <text x={x(0)} y={40} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--horosa-gold)">Y（预测年）</text>
          <text x={W/2} y={H-26} textAnchor="middle" fontSize="9.5" fill="currentColor">自 Y−周期 年的观测档案取各天体现象与位置 → 施小修正 → 汇为来年逐月预测摘要</text>
          <text x={W/2} y={H-12} textAnchor="middle" fontSize="9" fill="currentColor" opacity=".6">观测记录（逐夜）→ 目标年文本（按周期取数）→ 年历（按宫）/距星年历（相对距星）</text>
        </svg>
      </div>
      <BabylonDetails className={referenceLayout ? "babylon-product-settings" : undefined} style={referenceLayout ? undefined : { display: "grid", gap: 10 }}>
      {referenceLayout && schemePanel}
      {skyCards}
      <Block title="目标年周期表">
        <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} >
          <thead><tr style={{ opacity: 0.65 }}><th style={cellStyle}>天体</th><th style={cellStyle}>周期(年)</th><th style={cellStyle}>±1 日精度</th><th style={cellStyle}>备注</th></tr></thead>
          <tbody>{GOAL_YEAR.map((g: any) => (
            <tr key={g.planet}><td style={cellStyle}>{g.cn}</td><td style={cellStyle}>{(g.periods || []).join(" / ")}</td><td style={cellStyle}>{g.accuracy || "—"}</td><td style={cellStyle}>{g.note}</td></tr>
          ))}</tbody>
        </SharedTable>
      </Block>
      {bab ? (
        <Block title={`本盘目标年取数（S.E.${bab.babylonianDate.seYear}）`}>
          {GOAL_YEAR.map((g: any) => (
            <div key={g.planet}>· {g.cn} ← S.E.{(g.periods || []).map((p: number) => bab.babylonianDate.seYear - p).join(" 与 S.E.")} 年之档案</div>
          ))}
        </Block>
      ) : <div style={noteStyle}>本盘目标年取数：未取数（缺出生历日）。</div>}
      <Block title="Lunar Six（朔望六时距，单位 UŠ）">
        {LUNAR_SIX.map((l: any) => <div key={l.key}>· <b>{l.cune}</b>（{l.phase}）：{l.def}</div>)}
        <Caveat>{NOTES.lunarSix}</Caveat>
      </Block>
      <Block title="月与食（Saros）">
        <div>月之目标年周期 = 18 年 = 223 朔望月 = 1 Saros；{SAROS.days}。</div>
        <Caveat>{SAROS.exeligmos}。年历尚记录：各行星所在宫与入宫日期、现象日期、月食、二分二至（图式）、天狼星——「含编制个人星盘所需全部信息」。</Caveat>
      </Block>
      </BabylonDetails>
    </section>
  );
}

/* ───────────────────────── P8 吉日历 ───────────────────────── */
function HemerologyTab({ bab, referenceLayout, schemePanel }: any) {
  const day = bab ? bab.babylonianDate.day : null;
  const monthLen = bab ? bab.monthLen : 30;
  return (
    <section className={referenceLayout ? "babylon-product-layout" : undefined} style={referenceLayout ? undefined : paneStyle} aria-label="巴比伦吉日历">
      <div className={referenceLayout ? "babylon-product-content" : undefined} style={referenceLayout ? paneStyle : undefined}>
      <div style={{ fontSize: 12.5, fontWeight: 600, textAlign: "center" }}>
        {bab ? `出生月：${bab.babylonianDate.month.akk}（${bab.babylonianDate.month.cn}）· ${monthLen} 日` : "月历（30 日图式）"}
      </div>
      <div style={{ ...noteStyle, textAlign: "center" }}>月始于日落后新月牙首见；日始于日落；昼夜各三更。</div>
      <div aria-label="出生月历" className="babylon-month-grid" style={{ display: "grid", gridTemplateColumns: "repeat(6,minmax(0,1fr))", gap: 6 }}>
        {Array.from({ length: 30 }, (_, i) => {
          const d = i + 1;
          const isBirth = day === d;
          const beyond = d === 30 && monthLen === 29;
          return (
            <div key={d} style={{
              padding: "6px 4px", borderRadius: 8, textAlign: "center", fontSize: 12,
              opacity: beyond ? 0.35 : 1,
              border: isBirth ? "1.5px solid var(--horosa-gold)" : "1px solid rgba(128,128,128,.25)",
              background: isBirth ? "var(--xy-accent-soft)" : "transparent",
            }}>
              <div style={{ fontWeight: isBirth ? 700 : 400 }}>{d}</div>
              {d === 14 ? <div style={{ fontSize: 9, color: "var(--horosa-gold)" }}>理想满月</div> : null}
              {d === 13 || d === 15 || d === 16 ? <div style={{ fontSize: 9, color: "#bf3c36" }}>满月落此凶</div> : null}
              {isBirth ? <div style={{ fontSize: 9, color: "var(--horosa-gold)" }}>出生日</div> : null}
              {beyond ? <div style={{ fontSize: 9, opacity: 0.7 }}>该月缺</div> : null}
            </div>
          );
        })}
      </div>
      <Block title="十二月序">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {MONTHS.map((m: any) => (
            <span key={m.n} style={{ padding: "1px 7px", borderRadius: 6, background: "rgba(148,163,184,.16)", fontSize: 11.5, fontWeight: bab && Math.floor(bab.babylonianDate.month.n) === m.n ? 700 : 400 }}>
              {m.n}·{m.akk}
            </span>
          ))}
        </div>
        <Caveat>19 年 7 闰：周期第 3,6,8,11,14,17,19 年；第 17 年闰六月，其余闰十二月。</Caveat>
      </Block>
      </div>
      <BabylonDetails className={referenceLayout ? "babylon-product-settings" : undefined} style={referenceLayout ? undefined : { display: "grid", gap: 10 }}>
      {referenceLayout && schemePanel}
      <Block title="月宜忌汇编（「他拆毁、他建造」）"><div>{HEMEROLOGY.iqqurIpus}</div></Block>
      <Block title="逐日吉凶历">
        <div>{HEMEROLOGY.babylonianAlmanac}</div>
        <Caveat>{HEMEROLOGY.caveat}</Caveat>
      </Block>
      <Block title="诞生月吉凶（诞生预兆链）">
        {EAE.examples.filter((e: any) => String(e.type || "").indexOf("满月") >= 0).map((e: any, i: number) => <div key={i}>· {e.text}</div>)}
        <div>· 「生于某月」之吉凶底料出自月宜忌传统；个人星盘之后件（其寿将长/将有子嗣）与之同源。</div>
      </Block>
      <Block title="医疗吉日链"><div>{HEMEROLOGY.links}</div></Block>
      </BabylonDetails>
    </section>
  );
}

/* ───────────────────────── 小件 ───────────────────────── */
function Block({ title, children }: { title: string; children: any }) {
  return (
    <div style={{ display: "grid", gap: 4 }}>
      <div className="babylon-block-title" style={{ fontSize: 13, fontWeight: 600 }}>{title}</div>
      {children}
    </div>
  );
}
function Caveat({ children }: { children: any }) {
  return <div className="babylon-caveat" style={{ fontSize: 11.5, lineHeight: 1.7, opacity: 0.72 }}>{children}</div>;
}
function signDeg(lon: number): string {
  const { sign, deg } = lonToSignDeg(lon);
  const s = BABYLON_SIGNS[sign - 1];
  return `${s ? s.cn : sign} ${sexFormat(deg, { frac: 1 })}°`;
}
function degMin(deg: number): string {
  const d = Math.floor(deg);
  const m = Math.round((deg - d) * 60);
  return m >= 60 ? `${d + 1}°0′` : `${d}°${m}′`;
}
function fmtLonOut(lon: number): string {
  const r = lonToSignDeg(lon);
  const si = babylonSign(r.sign);
  return `${si ? si.cn : r.sign} ${sexFormat(r.deg, { frac: 1 })}°`;
}

export default BabylonPanel;
