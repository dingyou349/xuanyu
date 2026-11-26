import { TimePlaceControls, type LiuYaoTimePlaceValue, type TimePlaceAction } from "@/components/time/TimePlaceControls";
import { Button } from "@/components/ui/button";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
/**
 * 三式合一（奇门 · 太乙 · 六壬）移动端盘面。
 *
 * 三盘全部来自原版源码引擎（web/src/platform/sanshi 逐字随包 + 既有奇门/太乙/六壬引擎）：
 *  · 遁甲：原版 DunJiaCalc（时家/刻家/飞盘/阴盘/金函各口径）；
 *  · 太乙：原版 TaiYiCore（十六宫/主客定算/神煞/断法），含流派覆盖层；
 *  · 六壬：SanShiUnitedMain 逐字切片的天地盘/四课/三传（含换将/分昼夜/涉害/年神/土旺流派轴）；
 *  · 合参：原版 buildSanShiUnitedSnapshotText（段单与段内容单一真值源），按段渲染。
 * 缺星历盘 → 月将退「中气过宫」历法规则并在盘上标注；缺任何一盘 → 显式未取数，绝不补造。
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { saveManticSnapshot } from "../../ai/original/mantic/index";
import { computeSanshiUnited, type SanshiComputeResult } from "../../platform/sanshi/compute";
import { requestSanshiZiweiChart } from "../../platform/sanshi/ziweiSihua";
import { buildSanshiWorkspaceText, readSanshiWorkspace, sanshiCalculationOptions, sanshiCaseSourceKey,
  sanshiSnapshotMeta, sanshiStateCalculationKey, type SanshiReadingState } from "../../platform/sanshiCase";
import { qijuMethodSelectValue } from "../../platform/qimen/DunJiaOptions.js";
import type { QimenCalendarSource } from "../../platform/qimen/qimenAdapter";
import { requestQimenWorkspacePan, resolveQimenCalendar } from "../../platform/qimen/qimenWorkspace";
import { resolveQimenRoute } from "../../platform/qimen/route";
import { buildTaiyiBackendRequest } from "../../platform/taiyi/backendRequest";
import { TAIYI_SCHOOL_OPTIONS } from "../../platform/taiyi/taiyiSchool.js";
import { dayBoundaryToAfter23NewDay, lateZiHourModeToBit } from "../../platform/yizhangjing/dayBoundary.js";
import { GLOBAL_SETTINGS_EVENT, readGlobalSettings, type GlobalSettings } from "../../shell/globalSettings";
import { calculateChartNative } from "../../platform/tauriBridge";
import { XQSegmentedControl } from "../../components/xq-ui";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { InspectorTabStrip } from "@/components/workbench/InspectorTabStrip";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { TechniqueQuickFunctions } from "../../components/result/TechniqueQuickFunctions";
import { useCompactViewport } from "../../pages/home/useCompactViewport";
import type { DivinationMoment } from "../horary/DivinationTimeField";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { suzhanCoordinate } from "../../platform/suzhan/adapters";
import { initialSanshiExtras, SanShiOptions } from "./SanShiOptions";
import { SanShiUnifiedBoard } from "./SanShiUnifiedBoard";
import { QiMenOverlayCards } from "../qimen/QiMenOverlay";
import { QiMenJianChuCard } from "../qimen/QiMenJianChu";
import { SanshiReadingSection } from "./SanshiReadingSection";
import { SanshiSihuaReading, type SanshiSihuaSelection } from "./SanshiSihuaReading";
import { buildSanShiZiweiSihuaSnapshotLines } from "../../platform/sanshi/sanShiZiWeiSihuaSlice.js";
import { buildDaxianItems, buildLiunianItems } from "../ziwei/ziweiLuck";
import "./SanShiUnitedPanel.css";

export interface SanShiUnitedPanelProps {
  /** 星历盘（objects/houses/isDiurnal）；缺则月将按中气过宫、外圈星曜显式未取数 */
  chart?: any;
  dateStr?: string;
  timeStr?: string;
  zone?: string;
  lon?: number | string;
  lat?: number | string;
  question?: string;
  onOptionsChange?: (sourceChart: any, options: Record<string, string | number | boolean>) => void;
  onWorkspaceChange?: (sourceChart: any, params: Record<string, string | number>) => void;
  onSnapshotChange?: (sourceChart: any, snapshot: string) => void;
  onRecalculate?: (params: Record<string, unknown>) => void;
  calculating?: boolean;
  sidebarExtra?: ReactNode;
  zeriMode?: boolean;
}

const dash = (value: unknown) => (value === null || value === undefined || value === "" ? "—" : String(value));
const NO_DATA = "未取数";
const EMPTY_SANSHI_RESULT: SanshiComputeResult = {
  ok: false, engine: "sanshi-original-source", snapshot: "", unavailable: [], yuejiangSource: "none",
};

/**
 * 合参段切分：三式合一快照的段头是**独占一行的【段名】**（原版 appendSection 口径），
 * 与独立技法 builder 的 `[段名]` 不同格式（后者已由 builder 内 appendPickedSections 消化）。
 * 只认整行匹配，段名内联的正文行不误切。
 */
export function splitSanshiSections(snapshot: string): Array<{ name: string; body: string }> {
  const out: Array<{ name: string; body: string }> = [];
  let current: { name: string; body: string } | null = null;
  for (const raw of String(snapshot || "").split("\n")) {
    const matched = /^【(.+)】$/.exec(raw.trim());
    if (matched) {
      current = { name: matched[1], body: "" };
      out.push(current);
      continue;
    }
    if (current) current.body += `${current.body ? "\n" : ""}${raw}`;
  }
  return out.map((item) => ({ name: item.name, body: item.body.replace(/\s+$/, "") }));
}

const OVERVIEW_GROUPS = [
  { title: "局与旬", labels: ["局数", "阴阳遁", "旬首", "旬仪", "本旬", "旬空", "时空", "驿马"] },
  { title: "值符 · 值使 · 月将", labels: ["值符", "值使", "月将"] },
] as const;
const OVERLAY_ROWS = new Set(["寄干", "天禽", "推演 · 翻宫", "推演 · 转宫", "推演说明", "十二建星"]);

function SanshiOverview({ body, computed, timeAlg, after23 }: {
  body: string; computed: SanshiComputeResult; timeAlg: number; after23: number;
}) {
  const rows = body.split("\n").filter(line => line.trim()).map(line => {
    const separator = line.search(/[：:]/);
    return separator > 0 ? { label: line.slice(0, separator), value: line.slice(separator + 1) } : { label: "", value: line };
  });
  const byLabel = new Map(rows.map(({ label, value }) => [label, value]));
  const horse = rows.find(row => row.label === "时马" || row.label === "日马");
  const otherRows = rows.filter(row => row !== horse && !OVERLAY_ROWS.has(row.label) &&
    !OVERVIEW_GROUPS.some(group => (group.labels as readonly string[]).includes(row.label)));
  const spirits: Array<{ name: string; value?: unknown }> = computed.dunjia?.shenSha?.allItems ?? [];
  return <section className="sanshi-deck-panel" aria-label="三式分论·概览">
    {OVERVIEW_GROUPS.map(({ title, labels }) => <InspectorSection key={title} title={title}>
      <div className="sanshi-info-grid">
        {labels.map(label => <KeyValueRow key={label} label={label === "驿马" ? horse?.label || label : label} layout="stacked"
          className={label === "局数" ? "sanshi-overview-lead" : undefined}
          value={dash(label === "驿马" ? horse?.value : byLabel.get(label))} />)}
      </div>
    </InspectorSection>)}
    <InspectorSection title="起盘口径">
      <KeyValueRow label="时间算法" value={timeAlg === 0 ? "真太阳时" : "直接时间"} />
      <KeyValueRow label="换日" value={after23 === 1 ? "23点算第二天" : "24点算第二天"} />
      {otherRows.map(({ label, value }, index) => label ? <KeyValueRow key={`${label}-${index}`} label={label} value={value} />
        : <p key={index} className="m-0 whitespace-pre-wrap text-sm">{value}</p>)}
    </InspectorSection>
    <QiMenOverlayCards pan={computed.dunjia} />
    <QiMenJianChuCard value={computed.dunjia?.jianChu} />
    {spirits.length > 0 && <InspectorSection title="神煞">
      <div className="sanshi-info-grid">{spirits.map((item, index) =>
        <KeyValueRow key={`${item.name}-${index}`} label={item.name} layout="stacked" value={dash(item.value)} />)}</div>
    </InspectorSection>}
  </section>;
}

/**
 * 原版三式合一的三个独立页签段（T11）：用神 / 化解 / 紫微四化。
 *
 * 数据来源（单一真值源，不另造文案）：
 *  · 用神 = 原版遁甲快照经 `appendPickedSections(..., '奇门')` 重发到三式合一的【奇门用神分论】段；
 *  · 化解 = 同链的【奇门化解方案】段（六害/门迫/击刑等原版化解条目）；
 *  · 紫微四化 = 原版 `buildSanShiZiweiSihuaSnapshotLines` 产出的【紫微四化】段（生年/大运/流年四化）。
 * 面板只从**已算出的合参快照**里按段名取正文；段不存在即显式「未取数」并说明缺哪一件输入，
 * 绝不把别的段文案搬来冒充（段名与 `sanshiSnapshotSections.js` 的挑段单逐字一致）。
 */
export const SANSHI_PROMOTED_SECTIONS = [
  { key: "yongshen", title: "用神", sectionName: "奇门用神分论", source: "遁甲快照「用神分论」段（三式合一挑段重发）" },
  { key: "huajie", title: "化解", sectionName: "奇门化解方案", source: "遁甲快照「化解方案」段（三式合一挑段重发）" },
  { key: "sihua", title: "紫微四化", sectionName: "紫微四化", source: "SanShiZiWeiSihua 段（生年/大运/流年四化）" },
] as const;

export type SanshiPromotedKey = (typeof SANSHI_PROMOTED_SECTIONS)[number]["key"];

/**
 * 原版三式 16 个深页签（概览 / 太乙 5 / 六壬 6 / 遁甲 3 / 紫微四化 / 合参全段）。
 * 段名与 `sanshiSnapshotSections.js` 的段单逐字一致；段缺失时由 UI 显式未取数。
 */
export const SANSHI_DEEP_TABS = [
  { key: "overview", label: "概览", sections: ["概览"] },
  { key: "taiyi-overview", label: "太乙·概览", sections: ["太乙"] },
  { key: "taiyi-palaces", label: "太乙·十六宫", sections: ["太乙十六宫"] },
  { key: "taiyi-bamen", label: "太乙·八门", sections: ["太乙八门与宿曜"] },
  { key: "taiyi-judge", label: "太乙·断法", sections: ["太乙断法", "太乙七大兵法", "太乙博弈", "太乙命法", "太乙命宫行限"] },
  { key: "taiyi-life", label: "太乙·命法", sections: ["太乙命法", "太乙命宫行限"] },
  { key: "liureng-dage", label: "六壬·大格", sections: ["六壬大格"] },
  { key: "liureng-xiaoju", label: "六壬·小局", sections: ["六壬小局"] },
  { key: "liureng-bifa", label: "六壬·毕法", sections: ["毕法（已命中）"] },
  { key: "liureng-reference", label: "六壬·参考", sections: ["六壬参考"] },
  { key: "liureng-overview", label: "六壬·概览", sections: ["大六壬", "六壬概览", "十二盘式", "常用神煞", "年月神煞", "三传旺衰"] },
  { key: "liureng-qizheng", label: "六壬·七政", sections: ["七政"] },
  { key: "qimen-palaces", label: "遁甲·八宫", sections: ["八宫详解", "神煞", "正北坎宫", "东北艮宫", "正东震宫", "东南巽宫", "正南离宫", "西南坤宫", "正西兑宫", "西北乾宫"] },
  { key: "qimen-yongshen", label: "遁甲·用神", sections: ["奇门用神分论"] },
  { key: "qimen-huajie", label: "遁甲·化解", sections: ["奇门化解方案", "奇门六害总览", "奇门八门化气大阵"] },
  { key: "ziwei-sihua", label: "紫微四化", sections: ["紫微四化"] },
  { key: "all", label: "合参全段", sections: [] },
] as const;

export type SanshiDeepTabKey = (typeof SANSHI_DEEP_TABS)[number]["key"];

const SANSHI_TAB_GROUPS = [
  { value: "overview", label: "概览", tabs: ["overview"] },
  { value: "taiyi", label: "太乙", tabs: ["taiyi-overview", "taiyi-palaces", "taiyi-bamen", "taiyi-judge"] },
  { value: "liureng", label: "六壬", tabs: ["liureng-dage", "liureng-xiaoju", "liureng-bifa", "liureng-reference", "liureng-overview", "liureng-qizheng"] },
  { value: "qimen", label: "遁甲", tabs: ["qimen-palaces", "qimen-yongshen", "qimen-huajie"] },
  { value: "ziwei", label: "紫微四化", tabs: ["ziwei-sihua"] },
] as const;
type SanshiTabGroup = (typeof SANSHI_TAB_GROUPS)[number]["value"];
function initialSanshiTab(chart: any): SanshiDeepTabKey {
  const saved = chart?.params?.options?.sanshiInfoTab;
  return SANSHI_TAB_GROUPS.some(group => group.tabs.some(tab => tab === saved)) ? saved : "overview";
}
const SANSHI_PALACES = ["乾", "坎", "艮", "震", "巽", "离", "坤", "兑"] as const;
type SanshiPalace = (typeof SANSHI_PALACES)[number];
function initialSanshiPalace(chart: any): SanshiPalace {
  const saved = chart?.params?.options?.sanshiPalace;
  return SANSHI_PALACES.some(item => item === saved) ? saved : "乾";
}
function palaceSection(sections: Array<{name: string; body: string}>, palace: SanshiPalace) {
  const body = sections.find(section => section.name === "八宫详解")?.body || "";
  const lines = body.split("\n");
  const start = lines.findIndex(line => line.trim() === `${palace}宫：`);
  if (start < 0) return null;
  const end = lines.findIndex((line, index) => index > start && SANSHI_PALACES.some(item => line.trim() === `${item}宫：`));
  return { name: `${palace}宫`, body: lines.slice(start + 1, end < 0 ? undefined : end).join("\n").trim() };
}

/** 从合参段列表里挑出三个独立页签的段正文；缺段 → null（由 UI 显示未取数，不补文案）。 */
export function pickSanshiPromotedSections(
  sections: Array<{ name: string; body: string }>,
): Record<SanshiPromotedKey, { name: string; body: string } | null> {
  const out = {} as Record<SanshiPromotedKey, { name: string; body: string } | null>;
  for (const item of SANSHI_PROMOTED_SECTIONS) {
    out[item.key] = sections.find((section) => section.name === item.sectionName) ?? null;
  }
  return out;
}

function savedBoundaryBit(value: unknown): 0 | 1 | null {
  if (value === 0 || value === "0" || value === false) return 0;
  if (value === 1 || value === "1" || value === true) return 1;
  return null;
}

function initialSanshiOptions(chart: any) {
  const saved = chart?.params?.options || {};
  const day = savedBoundaryBit(saved.after23NewDay);
  const hour = savedBoundaryBit(saved.lateZiHourUseNextDay);
  const global = readGlobalSettings();
  const rawGuireng = saved.guireng === null || saved.guireng === "" ? NaN : Number(saved.guireng);
  const rawSex = saved.sex ?? chart?.params?.gender;
  const sex = rawSex === 0 || rawSex === "0" || rawSex === "female" || rawSex === "女" ? 0 : 1;
  const selected = (value: unknown, choices: readonly (string | number)[], fallback: string | number) =>
    choices.find(choice => String(choice) === String(value)) ?? fallback;
  const overrides = {
    day: saved.sanshiDayFollowsGlobal === true ? false : day !== null,
    hour: saved.sanshiLateZiFollowsGlobal === true ? false : hour !== null,
  };
  return {
    values: {
      guireng: Number.isInteger(rawGuireng) && rawGuireng >= 0 && rawGuireng <= 4 ? rawGuireng : 2,
      sex,
      taiyiStyle: selected(saved.taiyiStyle, [0, 1, 2, 3, 4], 3) as number,
      taiyiAccum: selected(saved.taiyiAccum, [0, 1, 2, 3], 0) as number,
      paiPanType: selected(saved.paiPanType, [0, 1, 2, 3, 4, 6], 3) as number,
      school: selected(saved.school, ["转盘", "飞盘", "混合"], "转盘") as string,
      qijuMethod: selected(saved.qijuMethod, ["zhirun", "chaibu", "maoshan", "wurun", "shuzi"], "zhirun") as string,
      shuziReportNumber: String(saved.shuziReportNumber ?? ""),
      yueJiangMethod: selected(saved.yueJiangMethod, ["zhongqi", "jieqi", "richan"], "zhongqi") as string,
      fenZhouYe: selected(saved.fenZhouYe, ["chenhun", "maoyou", "yinshen"], "chenhun") as string,
      timeAlg: Number(saved.timeAlg) === 1 ? 1 : 0,
      taiyiTimeBasis: saved.taiyiTimeBasis === "trueSolar" ? "trueSolar" as const : "direct" as const,
      chartCategory: saved.chartCategory === "ming" ? "ming" as const : "shi" as const,
      faRelatedPeople: String(saved.faRelatedPeople || ""),
      after23NewDay: day ?? dayBoundaryToAfter23NewDay(global.dayBoundary),
      lateZiHourUseNextDay: hour ?? lateZiHourModeToBit(global.lateZiHourMode),
      sanshiDayFollowsGlobal: !overrides.day,
      sanshiLateZiFollowsGlobal: !overrides.hour,
    },
    overrides,
  };
}

export function SanShiUnitedPanel(props: SanShiUnitedPanelProps) {
  return <SanShiWorkspace key={sanshiCaseSourceKey(props.chart)} {...props} />;
}

function SanShiWorkspace({ chart, dateStr, timeStr, zone, lon, lat, question, onOptionsChange, onWorkspaceChange, onSnapshotChange, onRecalculate, calculating = false, sidebarExtra, zeriMode = false }: SanShiUnitedPanelProps) {
  const tabId = useId();
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const [zoomed, setZoomed] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const deck = useRef<HTMLElement>(null);
  const frozen = useMemo(() => readSanshiWorkspace(chart), [chart]);
  const damagedFrozen = chart?.result?.schema === 'sanshi-case-v1' && !frozen;
  const initial = useRef(initialSanshiOptions(chart));
  const [guireng, setGuireng] = useState(initial.current.values.guireng);
  const [sex, setSex] = useState(initial.current.values.sex);
  const [taiyiStyle, setTaiyiStyle] = useState(initial.current.values.taiyiStyle);
  const [taiyiAccum, setTaiyiAccum] = useState(initial.current.values.taiyiAccum);
  const [paiPanType, setPaiPanType] = useState(initial.current.values.paiPanType);
  const [school, setSchool] = useState(initial.current.values.school);
  const [qijuMethod, setQijuMethod] = useState(initial.current.values.qijuMethod);
  const [shuziReportNumber, setShuziReportNumber] = useState(initial.current.values.shuziReportNumber);
  const [yueJiangMethod, setYueJiangMethod] = useState(initial.current.values.yueJiangMethod);
  const [fenZhouYe, setFenZhouYe] = useState(initial.current.values.fenZhouYe);
  const [timeAlg, setTimeAlg] = useState(initial.current.values.timeAlg);
  const [taiyiTimeBasis, setTaiyiTimeBasis] = useState<"direct" | "trueSolar">(initial.current.values.taiyiTimeBasis);
  const [chartCategory, setChartCategory] = useState<"shi" | "ming">(initial.current.values.chartCategory);
  const [faRelatedPeople, setFaRelatedPeople] = useState(initial.current.values.faRelatedPeople);
  const [boundary, setBoundary] = useState(() => ({
    after23NewDay: initial.current.values.after23NewDay,
    lateZiHourUseNextDay: initial.current.values.lateZiHourUseNextDay,
  }));
  const boundaryOverrides = useRef(initial.current.overrides);
  const previousChart = useRef(chart);
  const sourceChanged = previousChart.current !== chart;
  useEffect(() => {
    const update = (event: Event) => {
      const global = (event as CustomEvent<GlobalSettings>).detail || readGlobalSettings();
      setBoundary(previous => ({
        after23NewDay: boundaryOverrides.current.day ? previous.after23NewDay : dayBoundaryToAfter23NewDay(global.dayBoundary),
        lateZiHourUseNextDay: boundaryOverrides.current.hour ? previous.lateZiHourUseNextDay : lateZiHourModeToBit(global.lateZiHourMode),
      }));
    };
    window.addEventListener(GLOBAL_SETTINGS_EVENT, update);
    return () => window.removeEventListener(GLOBAL_SETTINGS_EVENT, update);
  }, []);
  const [extras, setExtras] = useState(() => initialSanshiExtras(chart));
  const setExtra = (key: string, value: string | number | boolean) => setExtras(previous => ({ ...previous, [key]: value }));
  const [questionText, setQuestionText] = useState<string>(question || "");
  const [deepTab, setDeepTab] = useState<SanshiDeepTabKey>(() => initialSanshiTab(chart));
  const [palace, setPalace] = useState<SanshiPalace>(() => initialSanshiPalace(chart));
  const [sihuaReading, setSihuaReading] = useState<{ key: string; selection: SanshiSihuaSelection } | null>(null);
  const lastTabByGroup = useRef<Partial<Record<SanshiTabGroup, SanshiDeepTabKey>>>({});
  const [moment, setMoment] = useState<DivinationMoment>({ date: dateStr || "", time: timeStr || "", zone: zone || "" });
  const [place, setPlace] = useState({ lon, lat, cityName: String(chart?.params?.cityName || chart?.params?.place || "") });
  const [timeError, setTimeError] = useState("");

  useEffect(() => {
    const element = deck.current;
    if (element) (element.closest(".xy-overlay-body") ?? element).scrollTop = 0;
  }, [deepTab, palace]);

  useEffect(() => {
    setMoment({ date: dateStr || "", time: timeStr || "", zone: zone || "" });
    setPlace({ lon, lat, cityName: String(chart?.params?.cityName || chart?.params?.place || "") });
    setQuestionText(question || "");
    setTimeError("");
  }, [chart, dateStr, timeStr, zone, lon, lat, question]);

  const calculationOptions = useMemo(() => ({
    ...sanshiCalculationOptions(chart?.params?.options || {}),
    ...extras,
    guireng, sex, taiyiStyle, taiyiAccum, paiPanType, school,
    qijuMethod: qijuMethodSelectValue(paiPanType, qijuMethod), shuziReportNumber,
    yueJiangMethod, fenZhouYe, timeAlg, taiyiTimeBasis, chartCategory, faRelatedPeople, ...boundary,
    sanshiDayFollowsGlobal: !boundaryOverrides.current.day,
    sanshiLateZiFollowsGlobal: !boundaryOverrides.current.hour,
  }), [chart, extras, guireng, sex, taiyiStyle, taiyiAccum, paiPanType, school, qijuMethod, shuziReportNumber,
    yueJiangMethod, fenZhouYe, timeAlg, taiyiTimeBasis, chartCategory, faRelatedPeople, boundary]);
  const readingKey = JSON.stringify([moment, place.lon, place.lat, sex, timeAlg, boundary]);
  const sihuaSelection = sihuaReading?.key === readingKey ? sihuaReading.selection
    : frozen?.computed.ziweiSihua && frozen.state.moment.date === moment.date && frozen.state.moment.time === moment.time &&
      frozen.state.moment.zone === moment.zone && frozen.state.place.lon === place.lon && frozen.state.place.lat === place.lat &&
      frozen.state.options.sex === sex && frozen.state.options.timeAlg === timeAlg &&
      frozen.state.options.after23NewDay === boundary.after23NewDay &&
      frozen.state.options.lateZiHourUseNextDay === boundary.lateZiHourUseNextDay
      ? frozen.computed.ziweiSihua : { daxianIdx: 0, liunianIdx: 0 };
  const options = useMemo(() => ({ ...calculationOptions, sanshiInfoTab: deepTab, sanshiPalace: palace,
    ...(sihuaSelection.daxianIdx || sihuaSelection.liunianIdx ? {
      sanshiDaxianIdx: sihuaSelection.daxianIdx, sanshiLiunianIdx: sihuaSelection.liunianIdx,
    } : {}),
  }), [calculationOptions, deepTab, palace, sihuaSelection.daxianIdx, sihuaSelection.liunianIdx]);
  const effectiveOptions = useMemo(() => ({
    ...calculationOptions,
    taiyiSchool: Object.fromEntries(Object.keys(TAIYI_SCHOOL_OPTIONS).map(key => [key, extras[`taiyiSchool_${key}`]])),
  }), [calculationOptions, extras]);
  const readingState: SanshiReadingState = { moment, place, question: questionText, options };
  const frozenActive = Boolean(frozen && sanshiStateCalculationKey(frozen.state) === sanshiStateCalculationKey(readingState));
  useEffect(() => {
    // A different restored chart must not inherit controls from the previous one.
    if (previousChart.current !== chart) {
      previousChart.current = chart;
      const next = initialSanshiOptions(chart);
      boundaryOverrides.current = next.overrides;
      setGuireng(next.values.guireng);
      setSex(next.values.sex);
      setTaiyiStyle(next.values.taiyiStyle);
      setTaiyiAccum(next.values.taiyiAccum);
      setPaiPanType(next.values.paiPanType);
      setSchool(next.values.school);
      setQijuMethod(next.values.qijuMethod);
      setShuziReportNumber(next.values.shuziReportNumber);
      setYueJiangMethod(next.values.yueJiangMethod);
      setFenZhouYe(next.values.fenZhouYe);
      setTimeAlg(next.values.timeAlg);
      setTaiyiTimeBasis(next.values.taiyiTimeBasis);
      setChartCategory(next.values.chartCategory);
      setFaRelatedPeople(next.values.faRelatedPeople);
      setBoundary({ after23NewDay: next.values.after23NewDay, lateZiHourUseNextDay: next.values.lateZiHourUseNextDay });
      const nextExtras = initialSanshiExtras(chart);
      setExtras(nextExtras);
      setDeepTab(initialSanshiTab(chart));
      setPalace(initialSanshiPalace(chart));
      setSihuaReading(null);
      lastTabByGroup.current = {};
      onOptionsChange?.(chart, { ...next.values, ...nextExtras, sanshiInfoTab: initialSanshiTab(chart), sanshiPalace: initialSanshiPalace(chart) });
      return;
    }
    onOptionsChange?.(chart, options);
  }, [chart, options, onOptionsChange]);

  // A sanshi envelope is not a star chart. Fetch a reference chart for this
  // exact cast and never reuse an earlier response after the inputs change.
  const customAyanamsa = Number(extras.zodiacal) === 1 && extras.siderealAyanamsa === "user";
  const customT0 = String(extras.userAyanT0 ?? "").trim();
  const customDeg = String(extras.userAyanDeg ?? "").trim();
  const customAyanamsaValid = !customAyanamsa || (customT0 !== "" && customDeg !== "" && Number.isFinite(Number(customT0)) && Number.isFinite(Number(customDeg)));
  const astroParams = {
    date: moment.date, time: moment.time, zone: moment.zone, lat: place.lat, lon: place.lon,
    gender: sex === 0 ? "female" : "male",
    hsys: Number(extras.hsys),
    zodiacal: Number(extras.zodiacal),
    siderealAyanamsa: String(extras.siderealAyanamsa),
    ...(customAyanamsa && customAyanamsaValid ? { userAyanT0: Number(customT0), userAyanDeg: Number(customDeg) } : {}),
  };
  const astroKey = JSON.stringify([astroParams, customAyanamsaValid, customT0, customDeg]);
  const [astroState, setAstroState] = useState<{ key: string; chart?: any; error?: string } | null>(null);
  useEffect(() => {
    if (chart?.kind !== "sanshi") return;
    if (frozenActive || damagedFrozen) return;
    let active = true;
    setAstroState(null);
    if (!customAyanamsaValid) {
      setAstroState({ key: astroKey, error: "请填写有效的自定义参考历元和岁差角。" });
      return () => { active = false; };
    }
    if (!moment.date || !moment.time || !moment.zone || place.lat == null || place.lon == null) {
      setAstroState({ key: astroKey, error: "缺少起盘时地。" });
      return () => { active = false; };
    }
    void calculateChartNative<any>({ kind: "astrology", name: "三式起课星盘", fullAstrology: true, params: astroParams })
      .then(value => {
        const bodies = value?.result?.chart?.objects;
        if (!Array.isArray(bodies) || !bodies.some((body: any) => body?.id === "Sun" && typeof body.sign === "string" && body.sign)) {
          throw new Error("星历盘缺少太阳位置。");
        }
        if (active) setAstroState({ key: astroKey, chart: value });
      })
      .catch(error => { if (active) setAstroState({ key: astroKey, error: error instanceof Error ? error.message : String(error) }); });
    return () => { active = false; };
  }, [chart?.kind, astroKey, frozenActive, damagedFrozen, retryCount]);
  const currentAstro = frozenActive ? frozen!.computed.snapshotData?.liurengChartForLr
    : chart?.kind === "sanshi" ? (astroState?.key === astroKey ? astroState.chart : null) : chart;

  const decimalCoordinate = (value: string | number | undefined, latitude: boolean) => {
    if (value === undefined) return undefined;
    try { return suzhanCoordinate(value, latitude); } catch { return undefined; }
  };
  const latitude = decimalCoordinate(place.lat, true);
  const longitude = decimalCoordinate(place.lon, false);
  const validCastPlace = Boolean(moment.date && moment.time && moment.zone && latitude !== undefined && longitude !== undefined);
  const needsLiveSources = chart?.kind === "sanshi" && !frozenActive && !damagedFrozen;
  const qimenParams = { ...moment, latitude, longitude, gender: sex === 0 ? "female" : "male", options: effectiveOptions };
  const needsBackendQimen = !resolveQimenRoute(qimenParams, { backendAvailable: true }).needsLocalEngine;
  // Only service inputs belong to this key. Changes to reading, the outer ring or other schools reuse the current Qimen data.
  const qimenCalendarKey = JSON.stringify([moment, latitude, longitude, sex, timeAlg, boundary]);
  const [qimenCalendarState, setQimenCalendarState] = useState<{ key: string; source?: QimenCalendarSource; error?: string } | null>(null);
  useEffect(() => {
    if (chart?.kind !== "sanshi" || frozenActive || damagedFrozen || !validCastPlace) return;
    let active = true;
    setQimenCalendarState(null);
    void resolveQimenCalendar(qimenParams).then(source => {
      if (active) setQimenCalendarState({ key: qimenCalendarKey, source });
    }).catch(error => {
      if (active) setQimenCalendarState({ key: qimenCalendarKey, error: error instanceof Error ? error.message : String(error) });
    });
    return () => { active = false; };
  }, [chart?.kind, qimenCalendarKey, frozenActive, damagedFrozen, validCastPlace, retryCount]);
  const currentCalendar = qimenCalendarState?.key === qimenCalendarKey ? qimenCalendarState.source : undefined;
  const qimenKey = JSON.stringify([qimenCalendarKey, paiPanType, school, qijuMethod]);
  const [qimenState, setQimenState] = useState<{ key: string; source?: QimenCalendarSource; error?: string } | null>(null);
  useEffect(() => {
    if (!currentCalendar || chart?.kind !== "sanshi" || frozenActive || damagedFrozen || !needsBackendQimen) return;
    let active = true;
    setQimenState(null);
    void requestQimenWorkspacePan(qimenParams, currentCalendar).then(({ pan }) => {
      if (active) setQimenState({ key: qimenKey, source: { ...currentCalendar, backendPan: pan } });
    }).catch(error => {
      if (active) setQimenState({ key: qimenKey, error: error instanceof Error ? error.message : String(error) });
    });
    return () => { active = false; };
  }, [chart?.kind, qimenKey, currentCalendar, frozenActive, damagedFrozen, needsBackendQimen]);
  const currentQimen = needsBackendQimen && qimenState?.key === qimenKey ? qimenState.source : undefined;
  const qimenCalendar = currentQimen ?? currentCalendar;
  const qimenServiceError = (qimenCalendarState?.key === qimenCalendarKey ? qimenCalendarState.error : undefined)
    || (needsBackendQimen && qimenState?.key === qimenKey ? qimenState.error : undefined);
  const taiyiKey = JSON.stringify([moment, place.lat, place.lon, sex, taiyiStyle, taiyiAccum, taiyiTimeBasis, extras.gameTheory,
    boundary.after23NewDay, boundary.lateZiHourUseNextDay]);
  const [taiyiState, setTaiyiState] = useState<{ key: string; pan?: any; error?: string } | null>(null);
  useEffect(() => {
    if (chart?.kind !== "sanshi") return;
    if (frozenActive || damagedFrozen) return;
    let active = true;
    setTaiyiState(null);
    const latitude = decimalCoordinate(place.lat, true), longitude = decimalCoordinate(place.lon, false);
    if (!moment.date || !moment.time || !moment.zone || latitude === undefined || longitude === undefined) {
      setTaiyiState({ key: taiyiKey, error: "缺少有效起盘时地。" });
      return () => { active = false; };
    }
    const request = buildTaiyiBackendRequest({ params: { ...moment, latitude, longitude },
      style: taiyiStyle, tn: taiyiAccum, sex, timeBasis: taiyiTimeBasis,
      after23NewDay: boundary.after23NewDay === 1, lateZiHourUseNextDay: boundary.lateZiHourUseNextDay === 1,
      gameTheory: Number(extras.gameTheory) === 1,
      includeDisplayMetadata: true, name: "三式太乙" });
    void calculateChartNative<any>(request).then(value => {
      const pan = value?.result;
      if (!pan || typeof pan !== "object" || !(Array.isArray(pan.palace16) || pan.kook != null || pan.taiyiPalace != null)) {
        throw new Error("太乙后端没有返回有效盘。");
      }
      if (active) setTaiyiState({ key: taiyiKey, pan });
    }).catch(error => { if (active) setTaiyiState({ key: taiyiKey, error: error instanceof Error ? error.message : String(error) }); });
    return () => { active = false; };
  }, [chart?.kind, taiyiKey, frozenActive, damagedFrozen, retryCount]);
  const currentTaiyi = frozenActive ? frozen!.computed.taiyi : taiyiState?.key === taiyiKey ? taiyiState.pan : null;

  const ziweiKey = JSON.stringify([readingKey, retryCount]);
  const [ziweiState, setZiweiState] = useState<{ key: string; chart?: Record<string, any>; error?: string } | null>(null);
  useEffect(() => {
    if (!needsLiveSources || !validCastPlace) return;
    let active = true;
    void requestSanshiZiweiChart({ ...moment, latitude, longitude, gender: sex === 0 ? "female" : "male",
      timeAlg, after23NewDay: boundary.after23NewDay === 1, lateZiHourUseNextDay: boundary.lateZiHourUseNextDay === 1,
    }).then(chart => {
      if (active) setZiweiState({ key: ziweiKey, chart });
    }).catch(error => {
      if (active) setZiweiState({ key: ziweiKey, error: error instanceof Error ? error.message : String(error) });
    });
    return () => { active = false; };
  }, [needsLiveSources, validCastPlace, ziweiKey]);
  const currentZiwei = ziweiState?.key === ziweiKey ? ziweiState.chart : undefined;
  const astroError = astroState?.key === astroKey ? astroState.error : undefined;
  const taiyiError = taiyiState?.key === taiyiKey ? taiyiState.error : undefined;
  const ziweiError = ziweiState?.key === ziweiKey ? ziweiState.error : undefined;
  const sourceError = needsLiveSources && validCastPlace ? [
    qimenServiceError && `奇门服务：${qimenServiceError}`,
    astroError && `星历盘：${astroError}`,
    taiyiError && `太乙后端：${taiyiError}`,
    ziweiError && `紫微四化：${ziweiError}`,
  ].filter(Boolean).join(" · ") : "";
  const pendingSources = needsLiveSources && validCastPlace && (
    (!qimenServiceError && (!qimenCalendar || (needsBackendQimen && !currentQimen))) ||
    (!currentAstro && !astroError) || (!currentTaiyi && !taiyiError) || (!currentZiwei && !ziweiError)
  );

  const updateMoment = (next: DivinationMoment) => {
    setTimeError(""); setMoment(next);
    onWorkspaceChange?.(chart, { date: next.date, time: next.time, zone: next.zone });
  };
  const plotNow = () => {
    try { const next = { ...moment, ...chartZoneCurrentCivil(new Date(), moment.zone) }; updateMoment(next); plot(next); }
    catch (error) { setTimeError(error instanceof Error ? error.message : String(error)); }
  };
  const plot = (at = moment) => {
    const latitude = decimalCoordinate(place.lat, true), longitude = decimalCoordinate(place.lon, false);
    if (!at.date || !at.time || !at.zone || latitude === undefined || longitude === undefined) {
      setTimeError("请填写完整的起盘时间、时区和地点。"); return;
    }
    setTimeError("");
    onRecalculate?.({ ...chart?.params, ...at, latitude, longitude, cityName: place.cityName,
      gender: sex === 0 ? "female" : "male", question: questionText, options });
  };
  const baseComputed = useMemo<SanshiComputeResult>(
    () => damagedFrozen ? { ...EMPTY_SANSHI_RESULT, error: '已存三式盘面与参数不一致，请检查原档案。' }
      : frozenActive ? frozen!.computed : sourceChanged || pendingSources ? EMPTY_SANSHI_RESULT : computeSanshiUnited({
      date: moment.date,
      time: moment.time,
      zone: moment.zone,
      lon: place.lon,
      lat: place.lat,
      gender: chart?.kind === "sanshi" ? (sex === 0 ? "female" : "male") : undefined,
      options: effectiveOptions,
      chart: currentAstro,
      qimenCalendar,
      taiyiBackendPan: currentTaiyi,
      preferBackendTaiyi: chart?.kind === "sanshi",
      ziweiBackendChart: needsLiveSources && validCastPlace ? currentZiwei ?? null : undefined,
      outerCoord: extras.outerCoord === "equatorial" ? "equatorial" : "ecliptic",
    }),
    [moment, place, sex, effectiveOptions, currentAstro, currentTaiyi, currentZiwei, qimenCalendar, chart?.kind,
      extras.outerCoord, frozenActive, damagedFrozen, frozen, sourceChanged, pendingSources, needsLiveSources, validCastPlace],
  );
  const computed = useMemo(() => {
    const sihua = baseComputed.ziweiSihua;
    if (!sihua || !baseComputed.snapshot.includes("\n【紫微四化】\n")) return baseComputed;
    const daxian = buildDaxianItems(sihua.chart);
    const daxianIdx = Math.max(0, Math.min(sihuaSelection.daxianIdx, daxian.length - 1));
    const liunian = buildLiunianItems(sihua.chart, daxian[daxianIdx] ?? null);
    const liunianIdx = Math.max(0, Math.min(sihuaSelection.liunianIdx, liunian.length - 1));
    if (daxianIdx === sihua.daxianIdx && liunianIdx === sihua.liunianIdx) return baseComputed;
    const body = buildSanShiZiweiSihuaSnapshotLines(sihua.chart, daxianIdx, liunianIdx).join("\n");
    const snapshot = baseComputed.snapshot.replace(/(?<=\n【紫微四化】\n)[\s\S]+?(?=\n\n【|$)/, () => body);
    return { ...baseComputed, snapshot, ziweiSihua: { ...sihua, daxianIdx, liunianIdx } };
  }, [baseComputed, sihuaSelection.daxianIdx, sihuaSelection.liunianIdx]);
  const selectSihua = (value: SanshiSihuaSelection) => {
    setSihuaReading({ key: readingKey, selection: value });
  };
  const readyToSave = Boolean(computed.ok && computed.snapshot && !computed.unavailable.length &&
    !sourceChanged && !calculating && !pendingSources && !sourceError);

  const sections = useMemo(() => splitSanshiSections(computed.snapshot), [computed.snapshot]);
  // AI 快照：仅在原版引擎真实产段时注册（sanshi.united）；缺件如实写「未取数」。
  useEffect(() => {
    if (sourceChanged || !computed.snapshot || (needsLiveSources && !readyToSave)) {
      invalidateTechniqueSnapshot("sanshiunited");
      onSnapshotChange?.(chart, "");
      return;
    }
    const text = buildSanshiWorkspaceText(computed, readingState);
    // 原版键 sanshiunited 的模块快照（task-17）：
    // 合参正文 `computed.snapshot` 就是原版 `buildSanShiUnitedSnapshotText` 的**逐字端口输出**
    // （platform/sanshi/sanshiUnitedCore.js:1340，段单与段内容单一真值源）；此处只在正文前附上
    // 本盘真实起盘元信息（占问/时刻/月将来源/经纬/未取数项）后落库，不改原版段落本身。
    saveManticSnapshot("sanshiunited", () => text, "合参", chart?.kind === 'sanshi'
      ? sanshiSnapshotMeta(chart, readingState, computed) : undefined);
    onSnapshotChange?.(chart, computed.snapshot);
    return registerAiSnapshot("sanshi.united", () => ({
      id: "sanshi.united",
      title: "三式合一（奇门·太乙·六壬）合参",
      text,
    }));
  }, [computed, questionText, moment, place, options, taiyiTimeBasis, sourceChanged, needsLiveSources, readyToSave, chart, onSnapshotChange]);

  const changeTimePlace = (next: LiuYaoTimePlaceValue, action: TimePlaceAction) => {
    const at = { date: next.date, time: next.time, zone: next.zone };
    if (action === "location") {
      if (next.latitude === undefined || next.longitude === undefined) return;
      setTimeError("");
      setMoment(at);
      const cityName = next.cityName || "自定义坐标";
      setPlace({ lat: next.latitude, lon: next.longitude, cityName });
      onWorkspaceChange?.(chart, { latitude: next.latitude, longitude: next.longitude,
        lat: next.latitude, lon: next.longitude, zone: next.zone, cityName });
      return;
    }
    updateMoment(at);
    if (action === "confirm" || action === "step" || action === "now" || action === "quick") plot(at);
  };
  const timeControls = <div className="grid min-w-0 gap-2">
    <TimePlaceControls label="三式"
      value={{...moment, latitude: place.lat, longitude: place.lon, cityName: place.cityName}} onChange={changeTimePlace} />
    <ResultFeedback compact error={timeError} />
  </div>;

  if (sourceChanged) return <section aria-label="三式合一"><p role="status">正在载入当前盘…</p></section>;

  if (!moment.date || !moment.time) {
    return (
      <section className="technique-sub-panel flex flex-col gap-2.5" aria-label="三式合一">
        {timeControls}
        <ResultFeedback compact empty={`${NO_DATA}：三式合一需要「起局时刻」。请选择公历日期和时刻后起盘。`} />
      </section>
    );
  }

  const selectedGroup = SANSHI_TAB_GROUPS.find(group => group.tabs.some(tab => tab === deepTab)) || SANSHI_TAB_GROUPS[0];
  const selectedTab = SANSHI_DEEP_TABS.find(item => item.key === deepTab) || SANSHI_DEEP_TABS[0];
  const hasSubtabs = selectedGroup.tabs.length > 1;
  const chosenPalace = palaceSection(sections, palace);
  const activeSections = selectedTab.key === "qimen-palaces" ? (chosenPalace ? [chosenPalace] : [])
    : (selectedTab.sections as readonly string[]).map(name => sections.find(section => section.name === name)).filter(Boolean) as Array<{name:string; body:string}>;
  const selectDeepTab = (next: SanshiDeepTabKey) => {
    const group = SANSHI_TAB_GROUPS.find(item => item.tabs.some(tab => tab === next));
    if (group) lastTabByGroup.current[group.value] = next;
    setDeepTab(next);
  };
  const readingContent = pendingSources && !sourceError ? <ResultFeedback compact loading loadingText="正在准备当前排盘的判读…" />
    : deepTab === "overview" && activeSections.length ? <SanshiOverview body={activeSections[0].body}
    computed={computed} timeAlg={timeAlg} after23={boundary.after23NewDay} />
    : activeSections.length ? activeSections.map(section => deepTab === "ziwei-sihua" && computed.ziweiSihua &&
      buildDaxianItems(computed.ziweiSihua.chart).length ? <SanshiSihuaReading key={section.name} body={section.body}
        chart={computed.ziweiSihua.chart} selection={computed.ziweiSihua} onChange={selectSihua} />
      : <SanshiReadingSection key={section.name} name={section.name} body={section.body} palace={deepTab === "qimen-palaces"}
          notice={deepTab === "ziwei-sihua" && computed.unavailable.filter(item => item.includes("紫微")).map(item =>
            <ResultFeedback compact empty={item} key={item} />)} />)
      : <ResultFeedback compact empty={`${NO_DATA}：本盘未产出${selectedTab.label}对应的内容。`} />;

  return (
    <section className="sanshi-shell" aria-label="三式合一">
      <TechniqueQuickFunctions kind="sanshi" label="三式合一" save hasResult={readyToSave} actions={[
        { label: "起盘", onClick: () => plot(), disabled: !onRecalculate || calculating },
        { label: "此刻起盘", onClick: plotNow, disabled: !onRecalculate || calculating },
      ]} />
      <ResponsiveWorkbench desktopColumns="standard" desktopFill
        title={zeriMode ? "三式择日" : "三式合一"} className="technique-sub-panel sanshi-workspace"
        overlayClassName="sanshi-mobile-overlay"
        settings={<aside data-workbench-settings={phone ? "sheet" : ""} className="sanshi-workspace-rail" data-testid="sanshi-rail" aria-label="三式设置">
        {!phone && <SectionHeader title="三式设置" titleAs="h3" className="sanshi-settings-header" />}
        {sidebarExtra}
        {timeControls}
        <SanShiOptions sex={sex} setSex={setSex} paiPanType={paiPanType} setPaiPanType={setPaiPanType}
          school={school} setSchool={setSchool} qijuMethod={qijuMethod} setQijuMethod={setQijuMethod}
          shuziReportNumber={shuziReportNumber} setShuziReportNumber={setShuziReportNumber}
          taiyiStyle={taiyiStyle} setTaiyiStyle={setTaiyiStyle} taiyiAccum={taiyiAccum} setTaiyiAccum={setTaiyiAccum}
          timeAlg={timeAlg} setTimeAlg={setTimeAlg} taiyiTimeBasis={taiyiTimeBasis} setTaiyiTimeBasis={setTaiyiTimeBasis}
          after23NewDay={boundary.after23NewDay} setAfter23NewDay={value => { boundaryOverrides.current.day = true; setBoundary(previous => ({ ...previous, after23NewDay: value })); }}
          lateZiHourUseNextDay={boundary.lateZiHourUseNextDay} setLateZiHourUseNextDay={value => { boundaryOverrides.current.hour = true; setBoundary(previous => ({ ...previous, lateZiHourUseNextDay: value })); }}
          chartCategory={chartCategory} setChartCategory={setChartCategory} faRelatedPeople={faRelatedPeople} setFaRelatedPeople={setFaRelatedPeople}
          guireng={guireng} setGuireng={setGuireng} yueJiangMethod={yueJiangMethod} setYueJiangMethod={setYueJiangMethod}
          fenZhouYe={fenZhouYe} setFenZhouYe={setFenZhouYe} extra={extras} setExtra={setExtra}
          question={questionText} setQuestion={value => { setQuestionText(value); onWorkspaceChange?.(chart, { question: value }); }} zeriMode={zeriMode} />
      </aside>}

      stage={<main className="sanshi-workspace-stage" data-testid="sanshi-stage" aria-busy={pendingSources || undefined}>
        <ResultFeedback compact className="w-full" loading={!sourceError && pendingSources} loadingText="正在计算当前三式盘…"
          error={sourceError || (!computed.ok && !computed.snapshot ? computed.error : undefined)}
          empty={!sourceError && !pendingSources && computed.unavailable.length > 0 && `${NO_DATA}：${computed.unavailable.join("；")}`}
          action={sourceError && validCastPlace ? <Button type="button" size="sm" variant="outline"
            onClick={() => setRetryCount(count => count + 1)}>重试排盘</Button> : undefined} />
        {phone && <div className="sanshi-stage-actions"><Button size="sm" aria-pressed={zoomed} onClick={() => setZoomed(value => !value)} variant="outline" type="button">{zoomed ? "适合屏幕" : "放大盘面"}</Button></div>}
        <div className={`sanshi-chart-viewport ${phone && zoomed ? "is-zoomed" : ""}`}>
        {pendingSources ? <div className="sanshi-unified-board rounded-(--xy-radius-md) bg-xy-surface-sunken" aria-hidden="true" /> :
          <SanShiUnifiedBoard moment={moment} nongli={computed.nongli} liureng={computed.liureng}
          dunjia={computed.dunjia} lrLayout={computed.lrLayout} keData={computed.keData} sanChuan={computed.sanChuan}
          outerData={computed.outerData} showWeakSolid={extras.showWeakSolid !== false} />}
        </div>
      </main>}

      details={<aside ref={deck} className="sanshi-workspace-deck" data-workbench-inspector={phone ? "sheet" : ""} data-testid="sanshi-deck" aria-label="三式信息">
        <header className="sanshi-deck-header">
        {!phone && <h3 data-inspector-title="">三式判读</h3>}
        <InspectorTabStrip aria-label="三式信息分类" value={selectedGroup.value}
          items={SANSHI_TAB_GROUPS.map(group => ({ value: group.value, label: group.label,
            id: `${tabId}-group-tab-${group.value}`, controlsId: `${tabId}-group-panel-${group.value}` }))}
          onValueChange={groupKey => {
            const group = SANSHI_TAB_GROUPS.find(item => item.value === groupKey)!;
            selectDeepTab(lastTabByGroup.current[groupKey] || group.tabs[0]);
          }} />
        {hasSubtabs && <InspectorTabStrip key={selectedGroup.value} aria-label={`${selectedGroup.label}分论`} value={deepTab}
          className="sanshi-detail-tabs"
          items={selectedGroup.tabs.map(key => {
            const item = SANSHI_DEEP_TABS.find(tab => tab.key === key)!;
            return { value: item.key, label: item.label.split("·").at(-1)!,
              id: `${tabId}-detail-tab-${item.key}`, controlsId: `${tabId}-detail-panel-${item.key}` };
          })} onValueChange={selectDeepTab} />}
        {deepTab === "qimen-palaces" && <XQSegmentedControl className="sanshi-palace-picker" ariaLabel="遁甲八宫" size="sm"
          options={SANSHI_PALACES.map(item => ({ value: item, label: item }))} value={palace} onChange={setPalace} />}
        </header>
        {SANSHI_TAB_GROUPS.map(group => <div key={group.value} role="tabpanel" className="sanshi-deck-panel"
          id={`${tabId}-group-panel-${group.value}`} aria-labelledby={`${tabId}-group-tab-${group.value}`}
          hidden={group.value !== selectedGroup.value} tabIndex={group.tabs.length === 1 ? 0 : undefined}>
          {group.value === selectedGroup.value && (hasSubtabs
            ? group.tabs.map(key => <div key={key} role="tabpanel" className="sanshi-deck-panel"
              id={`${tabId}-detail-panel-${key}`} aria-labelledby={`${tabId}-detail-tab-${key}`}
              hidden={deepTab !== key} tabIndex={0}>{deepTab === key && readingContent}</div>)
            : readingContent)}
        </div>)}
      </aside>} />
    </section>
  );
}

export default SanShiUnitedPanel;
