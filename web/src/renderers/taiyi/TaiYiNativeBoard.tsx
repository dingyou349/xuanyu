import { Table as SharedTable } from "@/components/ui/table";
import { DIRECT_TRUE_TIME_OPTIONS, NUMERIC_GENDER_OPTIONS } from "../../components/time/civilTimeOptions";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { TechniqueQuickFunctions } from "../../components/result/TechniqueQuickFunctions";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  computeTaiyiPan,
  buildTaiyiNongli,
  TAIYI_STYLE_OPTIONS,
  TAIYI_ACCUM_OPTIONS,
  TAIYI_SCHOOL_OPTIONS,
  DEFAULT_TAIYI_SCHOOL,
} from "../../platform/taiyi/compute";
import { resolveTaiyiDisplayPan } from "../../platform/taiyi/displayPan";
import { buildTaiyiDisplaySnapshot, taiyiSchoolBasis } from "../../platform/taiyi/displaySnapshot";
import { buildTaiyiBackendRequest } from "../../platform/taiyi/backendRequest";
import { dunOfKook } from "../../platform/taiyi/taiyiSchool.js";
import { TAIYI_PAGE_SETTINGS } from "../../platform/taiyi/pageSettings";
import { freezeTaiyiCase, taiyiSnapshotMeta } from "../../platform/taiyi/case";
import { buildSavedTaiyiContext } from "../../ai/savedTaiyiContext";
import { ResultShell } from "../result-shell/ResultShell";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { InspectorSection } from "../../components/workbench/InspectorSection";
import { useCompactViewport } from "../../pages/home/useCompactViewport";
import { XQInput, XQModal, XQSelect, XQSideSection, XQTextArea, XQToastNotice } from "../../components/xq-ui";
import { publicApi } from "../../api";
import { archiveRepository } from "../../archive/repository";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { sourceSignature } from "../../ai/sourceIdentity";
import { TimePlaceControls, liuyaoCoordinate, type LiuYaoTimePlaceValue } from "../../components/time/TimePlaceControls";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { shiftAstroCivilTime } from "../astroSettings/astroCivilStep";
import { dayBoundaryToAfter23NewDay, lateZiHourModeToBit } from "../../platform/yizhangjing/dayBoundary.js";
import { GLOBAL_SETTINGS_EVENT, GLOBAL_SETUP_STORAGE_KEY, readGlobalSettings, type GlobalSettings } from "../../shell/globalSettings";
import { TaiYiSourceDerivedPanel } from "../TaiYiSourceDerivedPanel";
import * as Duanfa from "../../platform/taiyi/taiyiDuanfa.js";
import * as Shuli from "../../platform/taiyi/taiyiShuli.js";
import * as Geju from "../../platform/taiyi/taiyiGeju.js";
import * as Nayin from "../../platform/taiyi/taiyiNayin.js";
import * as Core from "../../platform/taiyi/TaiYiCore.js";
import { TaiyiBoardSvg, TAIYI_MARK_LEGEND, formatTaiyiDisplayValue, taiyiPalaceDetails } from "./TaiyiBoardSvg";
import { TaiyiLifeBoard } from "./TaiyiLifeBoard";
import { computeTaiyiScanPan } from "../../platform/zeri/taiyiZeriScanEngine.js";
import "./TaiYiNativeBoard.css";

/**
 * 太乙神数真实工作台（原版源码引擎）。
 *
 * 五种计类 × 四积年 + 太乙命法 + 流派六轴；
 * 右栏按当前盘式呈现概览、十六宫、神煞、八门、断法与命法：
 * - 概览：本盘基础字段 + 三算/盘面要素摘要；
 * - 十六宫：本盘 palace16 表；
 * - 神煞：十精（二目·八将）、将神与基、风游、十二支落神，全部取本盘真实字段/派生函数；
 * - 八门：原版「八门与宿曜」后端段未随本机时逐项「未取数」，绝不用静态八门表冒充盘面；
 * - 断法：现有断法/数理/格局/纳音/胜负 + 原版盘文字快照 + 完整结构化结果；
 * - 命法：style=5 的命局/行限字段，缺字段逐项「未取数」（原版 taiyi_life 段未随本机）。
 *
 * 真实性约束：任何缺字段一律「未取数」，不写 0、不猜宫、不静态补表；长快照与结构化结果仍可展开查看。
 */
const SCHOOL_AXES: Array<{ key: string; label: string }> = [
  { key: "jishen", label: "计神方向" },
  { key: "wenchang", label: "文昌重留" },
  { key: "keJianChen", label: "客算间辰" },
  { key: "sanji", label: "三基起宫" },
  { key: "youshen", label: "游神方向" },
  { key: "shijiCoord", label: "始击坐标" },
];

const TAIYI_TABS = [
  { key: "overview", label: "概览" },
  { key: "palaces", label: "十六宫" },
  { key: "spirits", label: "神煞" },
  { key: "doors", label: "八门" },
  { key: "rulings", label: "断法" },
  { key: "life", label: "命法" },
] as const;

type TaiyiTabKey = (typeof TAIYI_TABS)[number]["key"];
type TaiyiSectionRow = { label?: unknown; value?: unknown; sourceKey?: unknown };
const DOOR_LIST_FIELDS = ["八门分布", "八宫旺衰"];
const DOOR_FIELDS = ["八门值事", ...DOOR_LIST_FIELDS];
const LIFE_HEXAGRAM_FIELDS = ["出身卦", "年卦", "月卦", "日卦", "时卦", "分卦"];

/** 缺字段一律「未取数」；数组/对象保留全部真实内容。 */
function displayText(value: unknown): string {
  if (value === null || value === undefined || value === "") return "未取数";
  if (Array.isArray(value)) {
    return value.length ? value.map((item) => displayText(item)).join("、") : "未取数";
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function isRecord(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function Kv({ label, value, stacked = false, className }: { label: string; value: unknown; stacked?: boolean; className?: string }) {
  const text = displayText(value);
  const fullWidth = stacked || label.length > 12 || text.length > 20 || text.includes("\n");
  return <KeyValueRow label={label} value={text} layout={fullWidth ? "stacked" : "inline"} className={className} />;
}

function ShuliTags({ tags }: { tags?: unknown }) {
  if (!Array.isArray(tags) || tags.length === 0) {
    return <span className="taiyi-native-tag" data-tone="neutral">未取数</span>;
  }
  return (
    <span className="taiyi-native-tag-list">
      {tags.map((tag, index) => {
        const text = String(tag);
        const tone = typeof Shuli.shuliTone === "function" ? String(Shuli.shuliTone(text)) : "neutral";
        return (
          <span key={`${text}-${index}`} className="taiyi-native-tag" data-tone={tone}>
            {text}
          </span>
        );
      })}
    </span>
  );
}

function CalcRow({ label, value, tags, metric = false }: { label: string; value: unknown; tags?: unknown; metric?: boolean }) {
  return <KeyValueRow label={label} value={<span className={metric ? "taiyi-native-metric-value" : "flex flex-wrap items-start gap-1.5"}>
    <strong>{displayText(value)}</strong>
    <ShuliTags tags={tags} />
  </span>} />;
}

function PalaceOccupants({ items, empty }: { items: unknown; empty: string }) {
  if (!Array.isArray(items) || items.length === 0) return <span className="text-xy-text-muted">{empty}</span>;
  return <>{items.map((item, index) => (
    <span className="inline-block max-w-full" key={`${item}-${index}`}>{String(item ?? "")}{index < items.length - 1 && "、"}</span>
  ))}</>;
}

/** 原版 formatWindValue：落宫(数)；两者皆缺才「未取数」。 */
function windText(pan: any, prefix: string): string {
  const palace = displayText(pan?.[`${prefix}Palace`]);
  const num = displayText(pan?.[`${prefix}Num`]);
  if (palace === "未取数" && num === "未取数") return "未取数";
  if (palace === "未取数") return `未取数(${num})`;
  return num === "未取数" ? palace : `${palace}(${num})`;
}

/** 原版 pan.sections 取值（原版 taiyi_life 后端段的通用形状）；本机 core 不产出时返回 undefined。 */
function panSectionValue(pan: any, keys: string[]): unknown {
  const sections = Array.isArray(pan?.sections) ? pan.sections : [];
  for (const section of sections) {
    const rows = Array.isArray(section?.rows) ? section.rows : [];
    for (const row of rows) {
      const key = row?.sourceKey ?? row?.label;
      if (key !== undefined && keys.includes(String(key))) return row?.value;
    }
  }
  return undefined;
}

/** 按标题取后端原盘行，缺段时由对应页签提示。 */
function panSectionRows(pan: any, title: string): TaiyiSectionRow[] {
  const sections = Array.isArray(pan?.sections) ? pan.sections : [];
  const rows = sections.find((section: any) => String(section?.title ?? "") === title)?.rows;
  return Array.isArray(rows) ? rows : [];
}

/** 保留原盘字段。仅对确定为列表的字段逐项排版，其他值沿用原盘文字。 */
function SectionCard({
  title, rows, compact = false, lead = false, listFields = [],
}: {
  title: string;
  rows?: TaiyiSectionRow[];
  compact?: boolean;
  lead?: boolean;
  listFields?: readonly string[];
}) {
  if (!rows?.length) return null;
  return (
    <InspectorSection title={title} className={lead ? "taiyi-native-lead" : undefined}>
      <div className={compact ? "taiyi-native-field-grid" : "taiyi-native-fields"}>
        {rows.map((row, index) => {
          const label = displayText(row.label);
          const value = formatTaiyiDisplayValue(row.value);
          const key = `${String(row.sourceKey ?? row.label)}-${index}`;
          const entries = listFields.includes(label) ? value.split("、") : [];
          if (entries.length > 1 && entries.every(Boolean)) {
            return <KeyValueRow key={key} label={label} layout="stacked" value={
              <ul className="taiyi-native-entry-grid" role="list">
                {entries.map((entry, itemIndex) => <li key={`${entry}-${itemIndex}`}>{entry}</li>)}
              </ul>
            } />;
          }
          if (compact && label.length <= 7 && value.length <= 12) {
            return <KeyValueRow key={key} label={label} value={value} layout="stacked" />;
          }
          return <Kv key={key} label={label} value={value} className={compact ? "col-span-full" : undefined} />;
        })}
      </div>
    </InspectorSection>
  );
}

function fenyeText(fenye: any): string | null {
  if (!isRecord(fenye)) return null;
  const one = (item: any) =>
    isRecord(item)
      ? `${displayText(item.gong)}${displayText(item.gua)}·${displayText(item.zhou)}（${displayText(item.men)}·${displayText(item.qi)}）·${displayText(item.omen)}`
      : "未取数";
  const parts: string[] = [];
  if (fenye.taiyi) parts.push(`太乙临${one(fenye.taiyi)}`);
  if (fenye.shiji) parts.push(`始击临${one(fenye.shiji)}`);
  return parts.length ? parts.join("；") : null;
}

function limitYunText(limitYun: any): string | null {
  if (!isRecord(limitYun)) return null;
  const daxian = isRecord(limitYun.daxian) ? limitYun.daxian : {};
  const xiaoxian = isRecord(limitYun.xiaoxian) ? limitYun.xiaoxian : {};
  const erxian = isRecord(limitYun.erxian) ? limitYun.erxian : {};
  return `大限太乙临${displayText(daxian.at)}（${displayText(daxian.span)}）·小限文昌临${displayText(xiaoxian.at)}（${displayText(xiaoxian.span)}）·二限大游${displayText(erxian.dayou)}/小游${displayText(erxian.xiaoyou)}`;
}

function nayinText(nayin: any): string | null {
  if (!isRecord(nayin)) return null;
  return `${displayText(nayin.pillar)}柱 ${displayText(nayin.ganzhi)}·${displayText(nayin.nayin)}（${displayText(nayin.element)}）`;
}

/**
 * 面板取值 state：初值来自盘参数（模块目录表单写入 params.options，旧写法为顶层同名参数），
 * 面板内改动即时生效；换盘时跟随新盘参数，避免旧盘选项回灌。
 */
function useParamState<T>(incoming: T, source: string): [T, (value: T) => void] {
  const [state, setState] = useState({ source, incoming, value: incoming });
  const value = state.source === source && Object.is(state.incoming, incoming) ? state.value : incoming;
  return [value, next => setState({ source, incoming, value: next })];
}

function taiyiSex(value: unknown): number {
  if (value === 0 || value === "0" || value === "女" || String(value).toLowerCase() === "female") return 0;
  if (value === -1 || value === "-1" || value === "未知" || value === "unknown") return -1;
  return 1;
}

function boundaryBit(value: unknown): number | undefined {
  if (value === 1 || value === "1" || value === true) return 1;
  if (value === 0 || value === "0" || value === false) return 0;
  return undefined;
}

function savedSchool(value: unknown): Record<string, string> {
  const result: Record<string, string> = { ...DEFAULT_TAIYI_SCHOOL };
  if (!isRecord(value)) return result;
  for (const { key } of SCHOOL_AXES) {
    const choices = (TAIYI_SCHOOL_OPTIONS as Record<string, Array<{ value: string }>>)[key] || [];
    if (choices.some(choice => choice.value === value[key])) result[key] = value[key];
  }
  return result;
}

const EMPTY_PARAMS: Record<string, any> = {};

export interface TaiyiSearchContext {
  timePlace: LiuYaoTimePlaceValue;
  options: Record<string, unknown>;
}

export function TaiYiNativeBoard({ chart, zeriMode = false, renderZeriSearch, onWorkspaceChange }: {
  chart?: any;
  zeriMode?: boolean;
  renderZeriSearch?: (readContext: () => TaiyiSearchContext) => ReactNode;
  onWorkspaceChange?: (current: any) => void;
}) {
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const [zoomed, setZoomed] = useState(false);
  const params = chart?.params || EMPTY_PARAMS;
  const options: Record<string, unknown> = params.options && typeof params.options === "object" ? params.options : {};
  const paramOf = (key: string): unknown => (options[key] !== undefined ? options[key] : params[key]);
  const sourceKey = sourceSignature(chart);
  const savedSettings = useMemo(() => chart?.recordType === "case" ? TAIYI_PAGE_SETTINGS.defaults() : TAIYI_PAGE_SETTINGS.load(), [sourceKey]);
  const incomingStyle = zeriMode ? 3 : Number(paramOf("style") ?? savedSettings.style);
  const incomingTn = Number(paramOf("tn") ?? savedSettings.tn);
  const incomingSex = taiyiSex(paramOf("sex") ?? paramOf("gender"));
  const [style, setStyle] = useParamState<number>(incomingStyle, sourceKey);
  const [tn, setTn] = useParamState<number>(incomingTn, sourceKey);
  const [sexChoice, setSex] = useParamState<number>(incomingSex, sourceKey);
  const isLifeStyle = style === 5;
  // The reference requires a sex for the life chart. An unknown selection in
  // the other modes is sent to the engine as male, but kept in the workbench.
  const sex = isLifeStyle && sexChoice === -1 ? 1 : sexChoice;
  const incomingBasis = !zeriMode && (paramOf("timeBasis") ?? savedSettings.timeBasis) === "trueSolar" ? "trueSolar" : "direct";
  const [timeBasis, setTimeBasis] = useParamState<"direct" | "trueSolar">(incomingBasis, sourceKey);
  const incomingGame = zeriMode ? 0 : boundaryBit(paramOf("gameTheory")) ?? savedSettings.gameTheory;
  const [gameTheory, setGameTheory] = useParamState<number>(incomingGame, sourceKey);
  const [recast, setRecast] = useState<{ source: string; count: number } | null>(null);
  const recastCount = recast?.source === sourceKey ? recast.count : 0;
  const recalculate = () => setRecast(previous => ({ source: sourceKey, count: previous?.source === sourceKey ? previous.count + 1 : 1 }));
  const [globalBoundary, setGlobalBoundary] = useState(() => {
    const global = readGlobalSettings();
    return { day: dayBoundaryToAfter23NewDay(global.dayBoundary), hour: lateZiHourModeToBit(global.lateZiHourMode) };
  });
  useEffect(() => {
    const update = (event: Event) => {
      if (event.type === "storage" && (event as StorageEvent).key !== GLOBAL_SETUP_STORAGE_KEY) return;
      const global = (event as CustomEvent<GlobalSettings>).detail || readGlobalSettings();
      const day = dayBoundaryToAfter23NewDay(global.dayBoundary);
      const hour = lateZiHourModeToBit(global.lateZiHourMode);
      setGlobalBoundary(previous => previous.day === day && previous.hour === hour ? previous : { day, hour });
    };
    window.addEventListener(GLOBAL_SETTINGS_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(GLOBAL_SETTINGS_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);
  const incomingAfter23 = boundaryBit(paramOf("after23NewDay")) ?? globalBoundary.day;
  const incomingLateZi = boundaryBit(paramOf("lateZiHourUseNextDay")) ?? globalBoundary.hour;
  const [dayOverride, setDayOverride] = useState<{ source: string; value: number } | null>(null);
  const after23 = dayOverride?.source === sourceKey ? dayOverride.value : incomingAfter23;
  const lateZi = incomingLateZi;
  const incomingSchool = useMemo(() => savedSchool(paramOf("school")
    ?? (chart?.recordType === "case" && (chart?.settings?.schema === "taiyi-case-v1" || chart?.settings?.schema === "zeri-taiyi-v1") ? chart.settings.school : undefined)
    ?? savedSettings.school), [sourceKey]);
  const [school, setSchool] = useParamState<Record<string, string>>(incomingSchool, sourceKey);
  const [requestedTab, setActiveTab] = useState<TaiyiTabKey>("overview");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const palaceTrigger = useRef<SVGElement>(null);
  const deckRef = useRef<HTMLElement>(null);
  const incomingBoardMark = (paramOf("showBoardMark") ?? savedSettings.showBoardMark) === true;
  const [showBoardMark, setShowBoardMark] = useParamState(incomingBoardMark, sourceKey);
  const [selectedPalace, setSelectedPalace] = useState<number | null>(null);
  const [caseOpen, setCaseOpen] = useState(false);
  const [caseName, setCaseName] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);
  const [caseError, setCaseError] = useState("");
  const [quickError, setQuickError] = useState("");
  const [caseMessage, setCaseMessage] = useState("");
  const mounted = useRef(false);
  const activeSource = useRef(sourceKey);
  activeSource.current = sourceKey;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { setCaseOpen(false); setCaseBusy(false); setCaseError(""); setCaseMessage(""); setQuickError(""); }, [sourceKey]);
  // 自持时地只属于触发编辑的来源盘；切换盘后不能沿用上一课的时地。
  const [castPlace, setCastPlace] = useState<{ source: string; value: LiuYaoTimePlaceValue } | null>(null);
  const activeCastPlace = castPlace?.source === sourceKey ? castPlace.value : null;
  const timePlace: LiuYaoTimePlaceValue = activeCastPlace ?? {
    date: String(params.date ?? ""), time: String(params.time ?? ""), zone: String(params.zone ?? ""),
    latitude: params.latitude ?? params.lat, longitude: params.longitude ?? params.lon,
    cityName: String(params.cityName ?? params.place ?? ""),
  };
  const effectiveParams = useMemo(
    () => {
      if (!activeCastPlace) return params;
      // 农历与旧时地绑定；不能把宿主盘缓存的四柱用于另一课。
      const { nongli: _oldNongli, ...rest } = params;
      return {
        ...rest, ...activeCastPlace,
        latitude: liuyaoCoordinate(activeCastPlace.latitude, "latitude"),
        longitude: liuyaoCoordinate(activeCastPlace.longitude, "longitude"),
      };
    },
    [params, activeCastPlace],
  );

  // 本地引擎只出「底盘」，**不在这里盖流派**：参考端把流派覆盖统一盖在选定的底盘上
  // （`TaiYiMain.recalc`：`applyTaiyiSchool(pan, options.school)`），底盘来自后端。
  // 覆盖层盖在本地盘还是后端盘上，结果不同（会改写参与 palace16 装配的字段），故必须统一出口。
  const computed = useMemo(
    () => {
      const savedOptions = effectiveParams.options && typeof effectiveParams.options === "object"
        ? effectiveParams.options : {};
      return computeTaiyiPan({
        ...effectiveParams,
        // 表单和旧档案的 options 保持原有优先级；面板当前值写回同一层，
        // 避免离线兜底盘继续使用进入页面时的计类、积年法或性别。
        // School is applied once, after the backend/local base is selected.
        // Explicit null also blocks an older top-level `school` from being
        // applied by computeTaiyiPan before that selection.
        options: { ...savedOptions, style, tn, sex, school: null },
      });
    },
    [effectiveParams, style, tn, sex],
  );
  const localPan = computed.pan;
  // 太乙属「客户端自算」技法（useTechniqueCalculation 对这类 kind 把 result 置空），
  // 而「八门与宿曜」这一段的算法只存在于后端引擎（参考端 JS 前端从未实现，见
  // vendor/kintaiyi/kintaiyi.py:1599-1608）——本地 TS 引擎取不到。
  // 这里在后端可达时补取一次 pan 只为拿 sections；离线时静默保持「未提供」说明，
  // 绝不以固定表推填（金函玉镜/宿曜断事/八宫旺衰都是固定表，凭印象写就是假数据）。
  const backendRequest = useMemo(() => buildTaiyiBackendRequest({
    params: effectiveParams as Record<string, unknown>, style, tn, sex, timeBasis,
    after23NewDay: after23 === 1, lateZiHourUseNextDay: lateZi === 1, gameTheory: style !== 5 && gameTheory === 1,
    includeDisplayMetadata: true, name: (params as any)?.name,
  }), [effectiveParams, style, tn, sex, timeBasis, after23, lateZi, gameTheory]);
  const backendKey = JSON.stringify(backendRequest);
  const originalBackendKey = JSON.stringify(buildTaiyiBackendRequest({
    params: params as Record<string, unknown>, style: incomingStyle, tn: incomingTn, sex: incomingSex,
    timeBasis: incomingBasis, after23NewDay: incomingAfter23 === 1, lateZiHourUseNextDay: incomingLateZi === 1,
    gameTheory: incomingStyle !== 5 && incomingGame === 1, includeDisplayMetadata: true, name: (params as any)?.name,
  }));
  const corruptCase = !zeriMode && chart?.recordType === "case" && chart?.settings?.schema === "taiyi-case-v1"
    && chart.settings.calculationKey !== undefined && recastCount === 0 && buildSavedTaiyiContext(chart).status !== "ready";
  const restoredCase = !corruptCase && chart?.recordType === "case" && (chart?.settings?.schema === "taiyi-case-v1" || (zeriMode && chart?.settings?.schema === "zeri-taiyi-v1"))
    && isRecord(chart.result) && (Array.isArray(chart.result.palace16) || chart.result.kook != null)
    && backendKey === originalBackendKey && JSON.stringify(school) === JSON.stringify(incomingSchool) && recastCount === 0;
  const requestKey = JSON.stringify([backendKey, recastCount]);
  const [backendState, setBackendState] = useState<{ key: string; result: Record<string, unknown> | null; error?: string } | null>(null);
  const backendResult = backendState?.key === requestKey ? backendState.result : null;
  const backendPending = backendState?.key !== requestKey;
  useEffect(() => {
    if (restoredCase || corruptCase) return;
    let alive = true;
    // 请求体由 buildTaiyiBackendRequest 统一构造（契约白名单 + options 嵌套 + sex→gender），
    // 见该模块注释：摊在 params 顶层的 style/tn/sex/school 会被契约判 INVALID_INPUT 而恒 400，
    // 界面随后静默退回本地装配盘 —— 十六宫就是这样与参考端跑偏的。
    publicApi<any>(
      "/charts/calculate",
      "POST",
      backendRequest,
    )
      .then((data) => {
        const res: any = (data as any)?.result ?? data;
        if (alive) setBackendState({ key: requestKey, result: res && typeof res === "object" ? res : null });
      })
      .catch((failure) => {
        if (alive) setBackendState({ key: requestKey, result: null, error: failure instanceof Error ? failure.message : "太乙结果读取失败" });
      });
    return () => {
      alive = false;
    };
  }, [requestKey, backendRequest, restoredCase, corruptCase]);

  // 唯一出口：底盘（后端优先、本地兜底）+ 流派覆盖。中栏圆盘与右栏六页签共用这一个 pan，
  // 与参考端 `setState({ pan: displayPan })` 同构。
  const backendPan = backendResult;
  // 本地兜底没有完整实现这些可选口径；非默认选择时等真实后端结果，失败明确报错。
  const usableLocalPan = useMemo(() => {
    if (zeriMode) {
      try {
        return computeTaiyiScanPan({ zone: effectiveParams.zone, lat: liuyaoCoordinate(timePlace.latitude, "latitude"), lon: liuyaoCoordinate(timePlace.longitude, "longitude"), ad: 1 },
          { tn, after23NewDay: after23, lateZiHourUseNextDay: lateZi }, effectiveParams.date, effectiveParams.time);
      } catch { return null; }
    }
    return timeBasis === "direct" && after23 === 1 && lateZi === 1 && (style === 5 || gameTheory === 0) ? localPan : null;
  }, [zeriMode, effectiveParams, timePlace.latitude, timePlace.longitude, tn, after23, lateZi, timeBasis, style, gameTheory, localPan]);
  const display = useMemo(
    () => corruptCase ? { pan: null, source: "none" as const, degraded: true, schoolApplied: false } : restoredCase
      ? { pan: chart.result, source: chart.settings.source === "backend" ? "backend" as const : "local" as const,
          degraded: chart.settings.source !== "backend", schoolApplied: true }
      : resolveTaiyiDisplayPan({ backendPan, localPan: usableLocalPan, school }),
    [corruptCase, restoredCase, chart, backendPan, usableLocalPan, school],
  );
  // The clock fields belong to the current request or restored case, even if
  // an older backend result omitted its display-only clockTime metadata.
  const pan = useMemo(() => display.pan ? {
    ...display.pan,
    clockTime: [timePlace.date, timePlace.time].filter(Boolean).join(" "),
  } : null, [display.pan, timePlace.date, timePlace.time]);
  useEffect(() => { setSelectedPalace(null); }, [backendKey, school, sourceKey, showBoardMark]);
  const juText = pan?.kook?.text || (pan?.kook?.yinYang && pan.kook.num != null
    ? `${pan.kook.yinYang}遁${pan.kook.num}局` : null);
  const dun = dunOfKook(pan);

  // 断语和圆盘都只取当前显示盘，不能将迟到或旧盘的段落拼进本地兜底盘。
  const pickRows = (title: string) => panSectionRows(pan, title);
  const doorRows = pickRows("八门与宿曜");
  const rulingRows = pickRows("断法");
  const lifeRows = pickRows("命法");
  const lifeLimitRows = pickRows("命宫行限");
  // E7「后端真值优先」：太乙是客户端自算技法，chart.result 是空对象，
  // 结论块原先读 chart.result.raw 必然全空（渲染出一张「未取数」卡）。
  // 改用后端结果，拿不到时整块不渲染，而不是显示一排「未取数」。
  // 结论块整体取自**同一个**后端对象：`raw` 与 `taiyiPalace` 必须同源。
  // 若 raw 取后端、落宫取显示盘（显示盘可能是本地兜底），这一行就会自相矛盾
  // （实测：太乙=艮（后端）配 落宫=坤（本地））。
  const conclusionSource: any = pan?.raw ? pan : null;
  const conclusionRaw: any = conclusionSource?.raw ?? null;
  // 后端 `taiyiPalace` 是宫名（如「艮」），而 raw.太乙 也是宫名；两者相同时只显示一次，
  // 免得出现「艮 · 艮」这种看起来像 bug 的重复。
  const conclusionTaiyiText = (() => {
    const god = displayText(conclusionRaw?.["太乙"]);
    const palace = displayText(conclusionSource?.taiyiPalace);
    if (!palace || palace === god) return god;
    return `${god} · ${palace}`;
  })();
  const gameLabel = style === 5 ? "命法不适用" : gameTheory === 0 ? "关闭"
    : pickRows("博弈").length ? "开启" : "开启（本次未算博弈）";
  const caseParams = useMemo(() => ({
    date: timePlace.date, time: timePlace.time, zone: timePlace.zone,
    latitude: liuyaoCoordinate(timePlace.latitude, "latitude"), longitude: liuyaoCoordinate(timePlace.longitude, "longitude"),
    gender: sex === 0 ? "female" : "male", ...(timePlace.cityName ? { cityName: timePlace.cityName } : {}),
    options: { style, tn, sex, timeBasis, after23NewDay: after23, lateZiHourUseNextDay: lateZi, gameTheory, showBoardMark },
  }), [timePlace.date, timePlace.time, timePlace.zone, timePlace.latitude, timePlace.longitude, timePlace.cityName,
    sex, style, tn, timeBasis, after23, lateZi, gameTheory, showBoardMark]);
  const currentCase = useMemo(() => !zeriMode && (restoredCase || !backendPending)
    ? freezeTaiyiCase(chart, caseParams, pan, display.source, school) : null,
  [zeriMode, restoredCase, backendPending, chart, caseParams, pan, display.source, school]);
  const currentDraft = useMemo(() => ({ ...chart, params: caseParams, result: {}, recordType: "case",
    settings: { schema: "taiyi-case-v1", module: "taiyi", school, source: display.source } }), [chart, caseParams, school, display.source]);

  const derived = useMemo(() => {
    if (!pan) return null;
    try {
      return {
        sanyuan: Duanfa.computeSanyuan(pan),
        taisuiAlias: Duanfa.computeTaisuiAlias(pan),
        shenSuan: Duanfa.computeShenSuan(pan),
        fenye: Duanfa.computeFenye(pan),
        door: Duanfa.activeDoorJixiong(pan),
        ehui: Duanfa.computeEhui(pan),
        limitYun: Duanfa.computeLimitYun(pan),
        shiJing: Duanfa.computeShiJing(pan),
        wuziyuan: Duanfa.computeWuziyuan(pan),
        heShen: Duanfa.computeHeShen(pan),
        shuli: Shuli.computeTaiyiShuli(pan),
        geju: Geju.computeGeju(pan),
        nayin: Nayin.computeTaiyiNayin(pan),
        victory: Duanfa.computeVictory(pan, Geju.computeGeju(pan)),
        snapshot: Core.buildTaiyiSnapshotLines(pan),
      };
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }, [pan]);

  const schoolBasis = taiyiSchoolBasis(pan);

  // The selected real backend chart is sufficient even when the optional
  // local preview cannot calculate a historical date.
  useEffect(() => {
    const snapshotKey = zeriMode ? "taiyizeri" : "taiyi";
    if (!pan || (!zeriMode && !restoredCase && backendPending)) {
      invalidateTechniqueSnapshot(snapshotKey);
      return;
    }
    const s = displayText;
    const nongli = computed.nongli;
    // 四柱与显示盘同源；不能拿本地兜底历法覆盖已经选用的后端盘。
    const pillars = isRecord(pan.ganzhi) ? pan.ganzhi : null;
    const fourPillars = pillars
      ? [pillars.year, pillars.month, pillars.day, pillars.time].filter(Boolean).join(" ")
      : display.source === "local" && nongli
        ? [nongli.yearJieqi || nongli.year, nongli.monthGanZi, nongli.dayGanZi, nongli.time].filter(Boolean).join(" ")
        : "";
    const jieDelta = pan.jiedelta || (display.source === "local" ? nongli?.jiedelta : "");
    const d = derived && !("error" in derived) ? derived as Record<string, any> : null;
    const lines = [
      ...(schoolBasis ? [`[流派与底盘口径]\n${schoolBasis}`] : []),
      `起盘时间：${effectiveParams.date ? `${effectiveParams.date} ${effectiveParams.time || ""}`.trim() : "未取数"}${effectiveParams.zone ? `（UTC${effectiveParams.zone}）` : ""}${jieDelta ? `；${jieDelta}` : ""}`,
      `地点：${timePlace.cityName || (timePlace.latitude !== undefined && timePlace.longitude !== undefined ? `${timePlace.latitude}, ${timePlace.longitude}` : "未取数")}；时间基准：${timeBasis === "trueSolar" ? "真太阳时" : "直接时间"}；${after23 === 1 ? "23点" : "24点"}换日`,
      `四柱：${fourPillars || "未取数"}`,
      `博弈分析：${gameLabel}`,
      `局：${s(juText)}${pan.kook?.year ? ` · ${pan.kook.year}` : ""}`,
      `太乙：${s(pan.taiyiNum)} · ${s(pan.taiyiPalace)}；文昌：${s(pan.skyeyes)}；始击：${s(pan.sf)}；太岁：${s(pan.taishui)}；合神：${s(pan.hegod)}；计神：${s(pan.jigod)}`,
      `主算/客算/定算：${s(pan.homeCal)} / ${s(pan.awayCal)} / ${s(pan.setCal)}；主大将/客大将/定大将：${s(pan.homeGeneral)} / ${s(pan.awayGeneral)} / ${s(pan.setGeneral)}；主参将/客参将/定参将：${s(pan.homeVGen)} / ${s(pan.awayVGen)} / ${s(pan.setVGen)}`,
      ...((pan.palace16 || []) as any[]).map((row) =>
        `· ${row.palace}：${Array.isArray(row.items) && row.items.length ? row.items.join("、") : "无临宫星曜"}`),
      ...(d
        ? [
            `断法：三垣 ${s(d.sanyuan)}；太岁古名 ${s(d.taisuiAlias)}；参将之算 ${s(d.shenSuan)}；分野 ${s(d.fenye)}；八门吉凶 ${s(d.door)}；厄会 ${s(d.ehui)}；限运 ${s(d.limitYun)}；十精 ${s(d.shiJing)}；五子元 ${s(d.wuziyuan)}；合神 ${s(d.heShen)}`,
            `数理：${s(d.shuli)}；格局：${s(d.geju)}；纳音：${s(d.nayin)}；胜负：${s(d.victory)}`,
          ]
        : ["断法/数理：未取数"]),
    ];
    // 原版键 taiyi 的正文保留逐字端口；适配层补充流派覆盖与底盘章节的口径说明。
    // options.*Label 用本面板真实下拉所选项的 label 补齐（原版同样由左栏选项表提供）。
    const styleLabel = (TAIYI_STYLE_OPTIONS as any[]).find((o) => Number(o.value) === Number(style))?.label ?? (Number(style) === 5 ? "太乙命法" : "");
    const accumLabel = (TAIYI_ACCUM_OPTIONS as any[]).find((o) => Number(o.value) === Number(tn))?.label ?? "";
    const snapshot = buildTaiyiDisplaySnapshot({
      ...pan,
      dateStr: pan.dateStr || (effectiveParams.date ? String(effectiveParams.date) : ""),
      timeStr: pan.timeStr || (effectiveParams.time ? String(effectiveParams.time) : ""),
      realSunTime: typeof pan.realSunTime === "string" ? pan.realSunTime : "",
      lunarText: pan.lunarText || "",
      options: { styleLabel, accumLabel, methodLabel: accumLabel, sexLabel: pan.zhao || "", timeBasisLabel: timeBasis === "trueSolar" ? "真太阳时" : "直接时间", daySwitchLabel: display.source === "backend" ? (after23 === 1 ? "23点算第二天" : "24点算第二天") : "本地兜底", gameTheoryLabel: gameLabel },
    });
    if (snapshot) saveTechniqueSnapshot(snapshotKey, snapshot, { tab: "太乙盘", sourceSignature: sourceKey, zone: effectiveParams.zone,
      ...(!zeriMode ? taiyiSnapshotMeta(chart, currentCase) : {}) });
    else invalidateTechniqueSnapshot(snapshotKey);
    return registerAiSnapshot("taiyi.pan", () => ({
      id: "taiyi.pan",
      title: "太乙神数十六宫（原版引擎实算）",
      text: lines.join(String.fromCharCode(10)),
    }));
  }, [computed, pan, juText, derived, schoolBasis, effectiveParams.date, effectiveParams.time, effectiveParams.zone, timePlace.cityName, timePlace.latitude, timePlace.longitude, timeBasis, after23, display.source, style, tn, sourceKey, gameLabel, zeriMode, chart, currentCase, restoredCase, backendPending]);
  useEffect(() => {
    if (!zeriMode) onWorkspaceChange?.(currentCase ?? currentDraft);
  }, [zeriMode, onWorkspaceChange, currentCase, currentDraft]);

  const d = derived && !("error" in derived) ? (derived as Record<string, any>) : null;
  const shuli = isRecord(d?.shuli) ? d?.shuli : null;
  const geju: any[] = Array.isArray(d?.geju) ? d.geju : [];
  const victory = isRecord(d?.victory) ? d.victory : null;
  const shiJing: any[] | null = Array.isArray(d?.shiJing) ? d.shiJing : null;
  const heShen = isRecord(d?.heShen) ? d.heShen : null;
  const shenSuanEntries = isRecord(d?.shenSuan) ? Object.entries(d.shenSuan) : [];
  const branch12: any[] = Array.isArray(pan?.branch12) ? pan.branch12 : [];
  // 十六宫直接取当前显示盘（= 后端盘 + 流派覆盖）的 palace16。
  // 不再单独挑后端 palace16：那样流派覆盖会盖在本地盘上、却显示后端未覆盖的盘，一改流派就对不上。
  const palace16: any[] = Array.isArray(pan?.palace16) ? (pan.palace16 as any[]) : [];
  const lifeSectionPresent = lifeRows.length > 0 || lifeLimitRows.length > 0;

  const visibleTabs = TAIYI_TABS.filter(({ key }) => {
    if (key === "life") return isLifeStyle && !zeriMode;
    if (isLifeStyle && key === "doors") return doorRows.length > 0;
    if (isLifeStyle && key === "rulings") return ["断法", "七大兵法", "博弈"].some(title => pickRows(title).length > 0);
    return true;
  });
  const activeTab = visibleTabs.some(tab => tab.key === requestedTab) ? requestedTab : "overview";
  useEffect(() => {
    if (activeTab !== requestedTab) setActiveTab(activeTab);
  }, [activeTab, requestedTab]);
  useEffect(() => {
    const deck = deckRef.current;
    if (deck) (deck.closest(".xy-overlay-body") ?? deck).scrollTop = 0;
  }, [activeTab, selectedPalace]);
  const palaceDetail = pan && showBoardMark && !isLifeStyle && selectedPalace !== null
    ? taiyiPalaceDetails(pan, selectedPalace, geju) : null;
  const selectPalace = (index: number | null, trigger: SVGElement) => {
    setSelectedPalace(index);
    if (index === null) return;
    setActiveTab("palaces");
    if (phone) {
      palaceTrigger.current = trigger;
      setDetailsOpen(true);
    }
  };
  const latitude = liuyaoCoordinate(timePlace.latitude, "latitude");
  const longitude = liuyaoCoordinate(timePlace.longitude, "longitude");
  let validCaseMoment = latitude !== undefined && longitude !== undefined;
  try {
    shiftAstroCivilTime(timePlace.date, timePlace.time, "1m", 1);
    chartZoneCurrentCivil(new Date(), timePlace.zone);
  } catch { validCaseMoment = false; }
  const canSaveCase = Boolean(pan && validCaseMoment && (restoredCase || !backendPending) && (zeriMode || currentCase));
  const openCase = () => {
    setCaseName(`太乙 ${timePlace.date} ${timePlace.time}`);
    setCaseNotes(""); setCaseError(""); setCaseMessage(""); setCaseOpen(true);
  };
  const plotNow = () => {
    try {
      const current = chartZoneCurrentCivil(new Date(), timePlace.zone);
      setCastPlace({ source: sourceKey, value: { ...timePlace, ...current } });
      setQuickError("");
      recalculate();
    } catch {
      setQuickError("时区无效，无法取此刻。请检查时区后重试。");
    }
  };
  const saveCase = async () => {
    if (!canSaveCase || caseBusy || latitude === undefined || longitude === undefined) return;
    const name = caseName.trim();
    if (!name || [...name].length > 80) { setCaseError("事盘名称须为 1 至 80 个字符。"); return; }
    const savingSource = sourceKey;
    const styleLabel = (TAIYI_STYLE_OPTIONS as any[]).find(o => Number(o.value) === style)?.label ?? (style === 5 ? "太乙命法" : "");
    const methodLabel = (TAIYI_ACCUM_OPTIONS as any[]).find(o => Number(o.value) === tn)?.label ?? "";
    const snapshot = buildTaiyiDisplaySnapshot({
      ...pan, dateStr: pan.dateStr || timePlace.date, timeStr: pan.timeStr || timePlace.time,
      options: { styleLabel, accumLabel: methodLabel, methodLabel, sexLabel: pan.zhao || "",
        timeBasisLabel: timeBasis === "trueSolar" ? "真太阳时" : "直接时间",
        daySwitchLabel: display.source === "backend" ? (after23 ? "23点算第二天" : "24点算第二天") : "本地兜底", gameTheoryLabel: gameLabel },
    }) || "";
    const caseSchema = zeriMode ? "zeri-taiyi-v1" : "taiyi-case-v1";
    const frozen = {
      kind: zeriMode ? "zeri" : "taiyi", name, coreVersion: caseSchema, calculatedAt: new Date().toISOString(),
      params: { date: timePlace.date, time: timePlace.time, zone: timePlace.zone, latitude, longitude,
        gender: sex === 0 ? "female" : "male", ...(timePlace.cityName ? { cityName: timePlace.cityName } : {}),
        options: { style, tn, sex, timeBasis, after23NewDay: after23, lateZiHourUseNextDay: lateZi, gameTheory, showBoardMark } },
      result: pan,
    };
    setCaseBusy(true); setCaseError(""); setCaseMessage("");
    try {
      const saved = !zeriMode && currentCase ? { ...currentCase, name } : frozen;
      await archiveRepository.saveLocal(saved, { recordType: "case", name, notes: caseNotes,
        settings: !zeriMode && currentCase ? currentCase.settings : { schema: caseSchema, module: zeriMode ? "taiyizeri" : "taiyi", source: display.source, school, aiSnapshot: snapshot } });
      if (mounted.current && activeSource.current === savingSource) {
        setCaseOpen(false); setCaseMessage("事盘已保存到本地档案。");
      }
    } catch (error) {
      if (mounted.current && activeSource.current === savingSource) setCaseError(error instanceof Error ? error.message : String(error));
    } finally {
      if (mounted.current && activeSource.current === savingSource) setCaseBusy(false);
    }
  };

  return (
    <ResultShell
      kind="taiyi"
      className="taiyi-native-board"
      ariaLabel="太乙神数真实排盘"
      title="太乙神数"
      state={corruptCase ? { error: "已保存太乙盘面与参数不一致，请检查设置并重新起盘。", alertClassName: "taiyi-native-alert" } : !pan ? backendPending && !!effectiveParams.date
        ? { loading: true, loadingText: "正在读取太乙结果…" }
        : { error: backendState?.key === requestKey && backendState.error || computed.error || "太乙结果没有可显示的盘面", alertClassName: "taiyi-native-alert" }
        : null}
    >
    {!zeriMode && <TechniqueQuickFunctions kind="taiyi" label="太乙" save hasResult={canSaveCase && !caseBusy}
      onSave={openCase} actions={[
        { label: "起盘", onClick: recalculate },
        { label: "此刻起局", onClick: plotNow },
      ]} />}
    <XQToastNotice message={caseMessage} tone="success" onConsumed={() => setCaseMessage("")} />
        <ResponsiveWorkbench desktopColumns="standard" desktopFill title={zeriMode ? "太乙择日" : "太乙"} className="taiyi-native-workspace"
          overlayClassName="taiyi-native-mobile-overlay" showDetails={Boolean(pan)}
          detailsOpen={detailsOpen} onDetailsOpenChange={open => {
            if (open) palaceTrigger.current = null;
            setDetailsOpen(open);
          }} detailsFinalFocus={() => palaceTrigger.current?.isConnected ? palaceTrigger.current : null}
          settings={<aside data-workbench-settings="" className="taiyi-native-rail" data-testid="taiyi-rail" aria-label="太乙参数设置">
            {zeriMode && renderZeriSearch && <div className="qimen-zeri-sidebar-extra"><strong>太乙择日</strong>
              {renderZeriSearch(() => ({ timePlace: { ...timePlace }, options: {
                tn, school: { ...school }, after23NewDay: after23, lateZiHourUseNextDay: lateZi, sex, showBoardMark,
              } }))}</div>}
            <XQSideSection title="时间与地点" collapsible={false}>
              <TimePlaceControls key={sourceKey} label="太乙" className="xy-workbench-settings-stack" value={timePlace}
                heading={null} onApply={value => { setCastPlace({ source: sourceKey, value }); recalculate(); }}
                onChange={value => setCastPlace({ source: sourceKey, value })} />
              {activeCastPlace && <ShadcnButton variant="ghost" size="sm" onClick={() => setCastPlace(null)}
                title="恢复为命盘记录的出生时间" type="button">恢复本盘</ShadcnButton>}
            </XQSideSection>

            <XQSideSection title="盘式选项" storageKey="taiyi.options">
              <div className="xy-workbench-settings-grid">
                  <XQSelect key={isLifeStyle ? "life-sex" : "standard-sex"} label={isLifeStyle ? "命法性别" : "性别"}
                    density="compact" ariaLabel="太乙命法性别" value={sex} onChange={setSex}
                    options={isLifeStyle ? NUMERIC_GENDER_OPTIONS : [{ value: -1, label: "未知" }, ...NUMERIC_GENDER_OPTIONS]} />
                  <XQSelect label="盘式" density="compact" ariaLabel="太乙计类" value={style} disabled={zeriMode}
                    onChange={value => { setStyle(value); TAIYI_PAGE_SETTINGS.save({ style: value }); }}
                    options={[...TAIYI_STYLE_OPTIONS.map((o: any) => ({ value: Number(o.value), label: String(o.label).replace("時", "时").replace("計", "计") })), { value: 5, label: "太乙命法" }]} />
                  <XQSelect label="时间基准" density="compact" ariaLabel="太乙时间基准" value={timeBasis} disabled={zeriMode}
                    onChange={value => { setTimeBasis(value); TAIYI_PAGE_SETTINGS.save({ timeBasis: value }); }}
                    options={DIRECT_TRUE_TIME_OPTIONS} />
                  <XQSelect label="换日" density="compact" ariaLabel="太乙换日" value={after23}
                    onChange={value => setDayOverride({ source: sourceKey, value })}
                    options={[{ value: 1, label: "23点算第二天", shortLabel: "23点换日" }, { value: 0, label: "24点算第二天", shortLabel: "24点换日" }]} />
                {style !== 5 && <>
                  <XQSelect label="博弈" density="compact" ariaLabel="太乙博弈" value={gameTheory} disabled={zeriMode}
                    onChange={value => { setGameTheory(value); TAIYI_PAGE_SETTINGS.save({ gameTheory: value }); }}
                    options={[{ value: 0, label: "关闭" }, { value: 1, label: "开启" }]} />
                  <XQSelect label="盘面标注" density="compact" ariaLabel="太乙盘面标注" value={showBoardMark ? 1 : 0}
                    onChange={value => { setShowBoardMark(value === 1); TAIYI_PAGE_SETTINGS.save({ showBoardMark: value === 1 }); }}
                    options={[{ value: 0, label: "关(简洁)" }, { value: 1, label: "开(分野/高亮/连线/点击)", shortLabel: "开(增强)" }]} />
                </>}
              </div>
            </XQSideSection>
            {style !== 5 && <XQSideSection title="流派设置" storageKey="taiyi.school">
              <div className="xy-workbench-settings-grid">
                <div data-settings-span="full">
                  <XQSelect label="古法公式" density="compact" ariaLabel="太乙积年法" value={tn}
                    onChange={value => { setTn(value); TAIYI_PAGE_SETTINGS.save({ tn: value }); }}
                    options={TAIYI_ACCUM_OPTIONS.map((o: any) => ({ value: Number(o.value), label: String(o.label).replace("統", "统").replace("鏡", "镜") }))} />
                </div>
                {SCHOOL_AXES.map((axis) => {
                  const opts = (TAIYI_SCHOOL_OPTIONS as any)?.[axis.key] || [];
                  return <XQSelect key={axis.key} label={axis.label} density="compact" ariaLabel={`太乙流派 ${axis.label}`}
                    hint={axis.key === "shijiCoord" ? "实验选项" : undefined}
                    value={school[axis.key] ?? "default"}
                    onChange={value => { setSchool({ ...school, [axis.key]: value }); TAIYI_PAGE_SETTINGS.saveMapEntry("school", axis.key, value); }}
                    options={Array.isArray(opts) && opts.length ? opts : [{ value: "default", label: "默认" }]} />;
                })}
              </div>
            </XQSideSection>}
              <div className="taiyi-native-main-actions">
                <ShadcnButton size="sm" onClick={recalculate} type="button">起盘</ShadcnButton>
                <ShadcnButton size="sm" disabled={!canSaveCase} onClick={openCase} variant="outline" type="button">保存事盘</ShadcnButton>
              </div>
          </aside>}

          stage={pan ? (
          <main className="taiyi-native-stage" data-testid="taiyi-stage" aria-label="太乙排盘舞台">
            <Card as="section" size="sm" className="taiyi-native-stage-card min-w-0 gap-0 py-0">
              <SectionHeader className="taiyi-stage-head" titleAs="h3"
                title={isLifeStyle ? "十二宫命法盘" : "太乙十六宫"}
                description={isLifeStyle ? pan.zhao : juText}
                action={phone && <ShadcnButton size="sm" aria-pressed={zoomed} onClick={() => setZoomed(!zoomed)} variant="outline" type="button">
                  {zoomed ? "适合屏幕" : "放大盘面"}
                </ShadcnButton>} />
              <div data-testid={display.degraded ? "taiyi-backend-degraded" : "taiyi-backend-ok"}>
                {display.degraded && !isLifeStyle && <ResultFeedback className="taiyi-native-meta px-3 pb-1"
                  loading={backendPending && !restoredCase}
                  loadingText="正在读取完整结果，当前显示本地基盘。"
                  status={!backendPending ? "当前显示本地基盘，方位与判读以完整结果为准。" : undefined} />}
              </div>
              <div className="taiyi-native-chart-viewport">
              <div className={`horosa-taiyi-board-host ${zoomed ? "is-zoomed" : ""}`}>
                {isLifeStyle ? <TaiyiLifeBoard pan={pan} pending={backendPending && !restoredCase} /> : <TaiyiBoardSvg
                  // 圆盘与「十六宫」页签同源：都取当前显示盘（后端盘 + 流派覆盖）。
                  pan={pan}
                  showBoardMark={showBoardMark}
                  selectedPalace={selectedPalace}
                  onSelectPalace={selectPalace}
                  gejuList={geju}
                />}
              </div>
              </div>
              {!isLifeStyle && <footer className="taiyi-stage-footer">
                {[["主算", pan.homeCal], ["客算", pan.awayCal], ["定算", pan.setCal]].map(([label, value]) => (
                  <KeyValueRow key={label} className="taiyi-stage-metric" label={label} value={displayText(value)} />
                ))}
                {showBoardMark && <ul className="taiyi-stage-legend" aria-label="盘面图例">
                  {TAIYI_MARK_LEGEND.map(({ mark, name, color }) => <li key={mark}>
                    <b style={{ color }} aria-hidden="true">{mark}</b>{name}
                  </li>)}
                </ul>}
              </footer>}
            </Card>
          </main>) : null}

          details={pan ? (
          <aside className="taiyi-native-deck" data-testid="taiyi-deck" aria-label="太乙信息甲板" ref={deckRef}>
            <Tabs value={activeTab} onValueChange={(value) => { if (visibleTabs.some(tab => tab.key === value)) setActiveTab(value as TaiyiTabKey); }} className="min-w-0 flex-col gap-0">
            <div className="taiyi-native-tabbar">
              {!phone && <h3 data-inspector-title="">太乙判读</h3>}
              <TabsList fill activateOnFocus aria-label="太乙面板页签" className="taiyi-native-tablist">
                {visibleTabs.map(tab => <TabsTrigger key={tab.key} value={tab.key}>{tab.label}</TabsTrigger>)}
              </TabsList>
            </div>

            {/* 概览（原版右栏「概览」TabPane）：现有概览 + 三算/盘面要素摘要，缺字段「未取数」 */}
            <TabsContent value="overview" keepMounted aria-label="太乙概览" className="taiyi-native-tabpanel">
              {isLifeStyle && lifeSectionPresent && (
                <SectionCard title="命身速览" lead compact rows={lifeRows.filter(row => ["命宫", "身宫"].includes(String(row.label)))} />
              )}
              <InspectorSection title="三算摘要" className="taiyi-native-lead">
                <div className="taiyi-native-calculations">
                  <CalcRow metric label="主算" value={pan.homeCal} tags={shuli?.home} />
                  <CalcRow metric label="客算" value={pan.awayCal} tags={shuli?.away} />
                  <CalcRow metric label="定算" value={pan.setCal} tags={shuli?.set} />
                </div>
                <div className="taiyi-native-fields">
                  <Kv label="太乙宫阴阳" value={shuli?.yinYang} />
                  <Kv label="胜负" value={victory ? `${displayText(victory.side)} — ${displayText(victory.verdict)}` : null} />
                </div>
              </InspectorSection>
              <InspectorSection title="盘面要素摘要">
                <div className="taiyi-native-field-grid">
                  <KeyValueRow layout="stacked" label="太乙数" value={displayText(pan.taiyiNum)} />
                  <KeyValueRow layout="stacked" label="太乙落宫" value={displayText(pan.taiyiPalace)} />
                  <KeyValueRow layout="stacked" label="文昌" value={displayText(pan.skyeyes)} />
                  <KeyValueRow layout="stacked" label="始击" value={displayText(pan.sf)} />
                  <KeyValueRow layout="stacked" label="定目" value={displayText(pan.se)} />
                  <KeyValueRow layout="stacked" label="计神" value={displayText(pan.jigod)} />
                  <KeyValueRow layout="stacked" label="合神" value={displayText(heShen ? `${displayText(heShen.hegod)}（六合${displayText(heShen.he)}）` : pan.hegod)} />
                  <KeyValueRow layout="stacked" label="太岁" value={displayText(pan.taishui)} />
                  <KeyValueRow layout="stacked" label="飞鸟" value={displayText(pan.flybird)} />
                </div>
              </InspectorSection>
              <InspectorSection title="时空基准">
                <KeyValueRow label="当地时间" value={<>
                  {displayText(pan.clockTime)}
                  {timePlace.zone && <span className="block font-normal text-xy-text-muted">UTC{timePlace.zone}</span>}
                </>} />
                <Kv label="真太阳时" value={pan.realSunTime} />
                {pan.calculationTime && timeBasis === "trueSolar" && <Kv label="用于起盘" value={pan.calculationTime} />}
                <Kv label="地点" value={timePlace.cityName || (latitude !== undefined && longitude !== undefined ? `${longitude} / ${latitude}` : null)} />
                <Kv label="农历" value={pan.lunarText} />
                <Kv label="四柱" value={pan.ganzhi && [pan.ganzhi.year, pan.ganzhi.month, pan.ganzhi.day, pan.ganzhi.time].filter(Boolean).join(" ")} />
                <Kv label="节气" value={pan.jiedelta} />
                <Kv label="时间基准" value={timeBasis === "trueSolar" ? "真太阳时" : "当地时间"} />
                <Kv label="换日" value={after23 ? "23点算第二天" : "24点算第二天"} />
              </InspectorSection>
              <InspectorSection title="起局">
                <Kv label="起盘方式" value={pan.options?.styleLabel || (style === 5 ? "太乙命法" : null)} />
                <Kv label="历史年号" value={pan.reignYear || panSectionValue(pan, ["年號", "年号"])} />
                <Kv label="太乙纪元" value={pan.calendarEra || pan.jiyuan || panSectionValue(pan, ["紀元"])} />
                <Kv label="五子元" value={d?.wuziyuan} />
                {!isLifeStyle && <>
                  <Kv label="阴阳遁" value={dun ? `${dun}遁` : null} />
                  <Kv label="古法公式" value={pan.options?.methodLabel || pan.options?.accumLabel} />
                  <Kv label="古法出处" value={pan.options?.methodSource} />
                  <Kv label="博弈" value={gameLabel} />
                  <Kv label="流派" value={pan._schoolNote || "沿用底盘"} />
                  {schoolBasis && <p className="taiyi-native-meta" data-testid="taiyi-school-basis">{schoolBasis}</p>}
                </>}
                <Kv label="积数" value={pan.accNum} />
                {pan.zhao && <Kv label="命式" value={pan.zhao} />}
                <Kv label="局式" value={juText} />
              </InspectorSection>

              <div className="taiyi-native-card-grid">
                {conclusionRaw && (
                  <InspectorSection title={schoolBasis ? "底盘原结论" : "盘面结论"}>
                    <div className="taiyi-native-fields" data-testid="taiyi-backend-conclusion">
                      <Kv label="局式" value={conclusionRaw?.["局式"]?.文} />
                      <Kv label="太乙 / 落宫" value={conclusionTaiyiText} />
                      <Kv label="主算 / 客算" value={displayText(conclusionRaw?.["主算"]?.[0]) + " / " + displayText(conclusionRaw?.["客算"]?.[0])} />
                    </div>
                  </InspectorSection>
                )}
                <InspectorSection title="将参与诸神">
                  <Kv label="主大将 / 客大将 / 定大将" value={`${displayText(pan.homeGeneral)} / ${displayText(pan.awayGeneral)} / ${displayText(pan.setGeneral)}`} />
                  <Kv label="主参将 / 客参将 / 定参将" value={`${displayText(pan.homeVGen)} / ${displayText(pan.awayVGen)} / ${displayText(pan.setVGen)}`} />
                  <Kv label="五福 / 大游 / 小游" value={`${displayText(pan.wufuNum)} / ${displayText(pan.bigyoNum)} / ${displayText(pan.smyoNum)}`} />
                  <Kv label="君基 / 臣基 / 民基" value={`${displayText(pan.kingbase)} / ${displayText(pan.officerbase)} / ${displayText(pan.pplbase)}`} />
                  <Kv label="四神 / 天乙 / 地乙" value={`${displayText(pan.fgd)} / ${displayText(pan.skyyi)} / ${displayText(pan.earthyi)}`} />
                  <Kv label="直符 / 飞符" value={`${displayText(pan.zhifu)} / ${displayText(pan.flyfu)}`} />
                  <Kv label="三风 / 五风 / 八风" value={`${displayText(pan.threewindNum)} / ${displayText(pan.fivewindNum)} / ${displayText(pan.eightwindNum)}`} />
                </InspectorSection>

              </div>
            </TabsContent>

            {/* 十六宫（原版右栏「十六宫」TabPane）：本盘 palace16 */}
            <TabsContent value="palaces" keepMounted aria-label="太乙十六宫页" className="taiyi-native-tabpanel">
              {palaceDetail && <InspectorSection title={palaceDetail.title} description={palaceDetail.kind} className="taiyi-native-lead"
                action={<ShadcnButton type="button" size="sm" variant="ghost" className="max-[767px]:min-h-(--xy-touch)" onClick={() => {
                  setSelectedPalace(null);
                  if (phone) setDetailsOpen(false);
                }}>清除</ShadcnButton>}>
                {palaceDetail.meaning && <p className="taiyi-native-meta">{palaceDetail.meaning}</p>}
                <div className="taiyi-native-fields">
                  {palaceDetail.fenye && <Kv stacked label="分野" value={palaceDetail.fenye} />}
                  <Kv stacked label="驻神" value={palaceDetail.occupants?.length ? palaceDetail.occupants : "无临宫星曜"} />
                  {palaceDetail.roles.length > 0 && <Kv stacked label="落点" value={palaceDetail.roles} />}
                  {palaceDetail.patterns.length > 0 && <Kv stacked label="格局" value={palaceDetail.patterns} />}
                </div>
              </InspectorSection>}
              <InspectorSection title="十六宫一览">
                <SharedTable density="compact" wrap className="taiyi-native-table" aria-label="太乙十六宫">
                  <thead><tr><th scope="col">宫位</th><th scope="col">临宫星曜</th></tr></thead>
                  <tbody>
                    {palace16.map((row: any) => (
                      <tr key={row.palace} data-state={palaceDetail?.palace === row.palace ? "selected" : undefined}>
                        <th scope="row">{row.palace}</th>
                        <td><PalaceOccupants items={row.items} empty="无临宫星曜" /></td>
                      </tr>
                    ))}
                  </tbody>
                </SharedTable>
              </InspectorSection>
            </TabsContent>

            {/* 神煞（原版右栏「神煞」TabPane）：十精/将神与基/风游/十二支落神，全部本盘真实派生 */}
            <TabsContent value="spirits" keepMounted aria-label="太乙神煞" className="taiyi-native-tabpanel">
              <InspectorSection title="十精（二目·八将）" label="太乙十精" className="taiyi-native-lead">
                {shiJing && shiJing.length > 0 ? (
                  <ul className="taiyi-native-spirit-grid" role="list">
                    {shiJing.map((item: any, index: number) => (
                      <li key={`${item?.name}-${index}`}>
                        <strong>{displayText(item?.name)}·{displayText(item?.at)}</strong>
                        <span className="taiyi-native-tag" data-role={item?.role}>{displayText(item?.role)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ResultFeedback compact empty="本盘暂未生成十精。" />
                )}
              </InspectorSection>

              <InspectorSection title="十二支落神" label="太乙十二支落神">
                {branch12.length > 0 ? (
                  <div className="taiyi-native-field-grid">
                    {branch12.map((row: any) => (
                      <KeyValueRow key={row.branch} layout="stacked" label={displayText(row.branch)}
                        value={<PalaceOccupants items={row.items} empty="无落神" />} />
                    ))}
                  </div>
                ) : (
                  <ResultFeedback compact empty="本盘暂未返回十二支落神。" />
                )}
              </InspectorSection>

              <div className="taiyi-native-card-grid">
                <InspectorSection title="将神与基" label="太乙将神与基">
                  <Kv label="主大将 / 主参将" value={`${displayText(pan.homeGeneralPalace)}(${displayText(pan.homeGeneral)}) / ${displayText(pan.homeVGenPalace)}(${displayText(pan.homeVGen)})`} />
                  <Kv label="客大将 / 客参将" value={`${displayText(pan.awayGeneralPalace)}(${displayText(pan.awayGeneral)}) / ${displayText(pan.awayVGenPalace)}(${displayText(pan.awayVGen)})`} />
                  <Kv label="定大将 / 定参将" value={`${displayText(pan.setGeneralPalace)}(${displayText(pan.setGeneral)}) / ${displayText(pan.setVGenPalace)}(${displayText(pan.setVGen)})`} />
                  <Kv label="君基 / 臣基 / 民基" value={`${displayText(pan.kingbase)} / ${displayText(pan.officerbase)} / ${displayText(pan.pplbase)}`} />
                  <Kv label="四神 / 天乙 / 地乙" value={`${displayText(pan.fgd)} / ${displayText(pan.skyyi)} / ${displayText(pan.earthyi)}`} />
                  <Kv label="直符 / 飞符" value={`${displayText(pan.zhifu)} / ${displayText(pan.flyfu)}`} />
                  <Kv label="五福 / 帝符 / 太尊" value={`${displayText(pan.wufuPalace)}(${displayText(pan.wufuNum)}) / ${displayText(pan.kingfu)} / ${displayText(pan.taijun)}`} />
                  <Kv label="飞鸟" value={pan.flybird} />
                  <Kv label="合神六合" value={heShen ? `${displayText(heShen.hegod)}·六合${displayText(heShen.he)}` : null} />
                  <Kv label="太岁古名" value={d?.taisuiAlias} />
                  <div className="taiyi-native-subhead">诸神之算</div>
                  {shenSuanEntries.length > 0 ? shenSuanEntries.map(([name, item]: [string, any]) => (
                    <CalcRow key={name} label={name} value={item?.value} tags={item?.tags} />
                  )) : <Kv label="诸神之算" value={null} />}
                </InspectorSection>

                <InspectorSection title="风游" label="太乙风游">
                  <Kv label="三风 / 五风 / 八风" value={`${windText(pan, "threewind")} / ${windText(pan, "fivewind")} / ${windText(pan, "eightwind")}`} />
                  <Kv label="大游 / 小游" value={`${windText(pan, "bigyo")} / ${windText(pan, "smyo")}`} />
                </InspectorSection>

                <SectionCard title="太乙诸神" rows={pickRows("太乙诸神")} compact />
                <SectionCard title="原盘风游" rows={pickRows("风游")} compact />
                <SectionCard title="十二神" rows={pickRows("十二神")} />
              </div>
            </TabsContent>

            {/* 八门（原版右栏「八门」TabPane = 「八门与宿曜」后端段）：本地 core 无该段时明确未取数 */}
            <TabsContent value="doors" keepMounted aria-label="太乙八门" className="taiyi-native-tabpanel">
              {doorRows.length ? (
                <>
                  <SectionCard title="八门与八宫" lead rows={doorRows.filter(row => DOOR_FIELDS.includes(String(row.label)))} listFields={DOOR_LIST_FIELDS} />
                  <SectionCard title="宿曜与金函玉镜" rows={doorRows.filter(row => !DOOR_FIELDS.includes(String(row.label)))} />
                </>
              ) : (
                <InspectorSection title="八门与宿曜">
                  <ResultFeedback compact empty="本盘暂未提供「八门与宿曜」数据。请检查计算服务后重新起盘。" />
                </InspectorSection>
              )}
            </TabsContent>

            {/* 断法（原版右栏「断法」TabPane + 数理/格局/纳音/胜负）：全部现有真实派生与完整结果 */}
            <TabsContent value="rulings" keepMounted aria-label="太乙断法页" className="taiyi-native-tabpanel">
              <SectionCard title="断法" lead rows={[
                ...rulingRows.filter(row => row.label === "胜负"),
                ...rulingRows.filter(row => row.label !== "胜负"),
              ]} />
              <SectionCard title="七大兵法" rows={pickRows("七大兵法")} compact />
              <SectionCard title="博弈" rows={pickRows("博弈")} />
              {d ? (
                <>
                  <div className="taiyi-native-card-grid">
                    <InspectorSection title="数理 / 格局 / 纳音" label="太乙数理格局">
                      <div className="taiyi-native-fields">
                        <Kv label="胜负" value={victory?.side} />
                        <Kv stacked label="断语" value={victory?.verdict} />
                      </div>
                      {Array.isArray(victory?.reasons) && victory.reasons.length > 0 && (
                        <ul className="taiyi-native-reasons">
                          {victory.reasons.map((reason: unknown, index: number) => (
                            <li key={`${String(reason)}-${index}`}>{displayText(reason)}</li>
                          ))}
                        </ul>
                      )}
                      <div className="taiyi-native-subhead">数理</div>
                      <div className="taiyi-native-calculations">
                        <CalcRow metric label="主算" value={pan.homeCal} tags={shuli?.home} />
                        <CalcRow metric label="客算" value={pan.awayCal} tags={shuli?.away} />
                        <CalcRow metric label="定算" value={pan.setCal} tags={shuli?.set} />
                      </div>
                      <Kv label="太乙宫阴阳" value={shuli?.yinYang} />
                      <div className="taiyi-native-subhead">格局</div>
                      {geju.length > 0 ? (
                        <div className="taiyi-native-tag-list">
                          {geju.map((item: any, index: number) => (
                            <span key={`${item?.name}-${index}`} className="taiyi-native-tag" data-tone="bad" title={item?.text}>
                              {displayText(item?.name)}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <Kv label="格局" value="无显著掩迫囚格对" />
                      )}
                      <Kv label="纳音" value={nayinText(d.nayin)} />
                    </InspectorSection>

                    <InspectorSection title="断法推演" label="太乙断法">
                      <Kv label="三垣" value={d.sanyuan} />
                      <Kv label="太岁古名" value={d.taisuiAlias} />
                      <Kv label="参将之算" value={shenSuanEntries.length > 0 ? `${shenSuanEntries.length}项` : null} />
                      {shenSuanEntries.map(([name, item]: [string, any]) => (
                        <CalcRow key={name} label={name} value={item?.value} tags={item?.tags} />
                      ))}
                      <Kv stacked label="分野" value={fenyeText(d.fenye)} />
                      <Kv label="八门吉凶" value={d.door ? `${displayText(d.door.door)}门·${displayText(d.door.jixiong)}` : null} />
                      <Kv label="厄会" value={Array.isArray(d.ehui) ? (d.ehui.length ? d.ehui.join("、") : "无厄会") : null} />
                      <Kv stacked label="限运" value={limitYunText(d.limitYun)} />
                      <Kv stacked label="十精" value={shiJing ? shiJing.map((item: any) => `${displayText(item?.name)}(${displayText(item?.role)})·${displayText(item?.at)}`).join("；") : null} />
                      <Kv label="五子元" value={d.wuziyuan} />
                      <Kv label="合神六合" value={heShen ? `${displayText(heShen.hegod)}·六合${displayText(heShen.he)}` : null} />
                    </InspectorSection>
                  </div>

                  {Array.isArray(d.snapshot) && d.snapshot.length > 0 && (
                    <details className="taiyi-native-details">
                      <summary>完整盘文字快照</summary>
                      <pre className="taiyi-native-pre">{d.snapshot.join("\n")}</pre>
                    </details>
                  )}
                </>
              ) : derived && "error" in derived ? (
                <ResultFeedback compact error={`派生失败：${derived.error}`} />
              ) : (
                <ResultFeedback compact empty="本盘暂未生成断法派生结果。" />
              )}

              {/* 原版太乙核（Rust `secondary/source-kernels`）源码对验 */}
              {activeTab === "rulings" && <TaiYiSourceDerivedPanel result={pan as Record<string, unknown>} />}
            </TabsContent>

            {/* 命法（原版右栏「命法」TabPane）：style=5 的命局/行限 */}
            <TabsContent value="life" keepMounted aria-label="太乙命法" className="taiyi-native-tabpanel">
              {lifeSectionPresent ? (
                <>
                  <SectionCard title="命身与星曜" lead compact rows={lifeRows.filter(row => !LIFE_HEXAGRAM_FIELDS.includes(String(row.label)))} />
                  <SectionCard title="命卦" compact rows={lifeRows.filter(row => LIFE_HEXAGRAM_FIELDS.includes(String(row.label)))} />
                  <SectionCard title="命宫行限" rows={lifeLimitRows} listFields={["天盘", "十二命宫", "阳九行限", "百六行限"]} />
                </>
              ) : isLifeStyle && <>
                <ResultFeedback compact loading={backendPending} loadingText="正在读取命法数据…"
                  empty={!backendPending && "本盘暂未提供命法数据。请检查计算服务后重新起盘。"} />
                <div className="taiyi-native-card-grid">
                  <InspectorSection title="命局" label="太乙命法命局">
                    <Kv label="起盘方式" value={isLifeStyle ? "太乙命法" : pan?.options?.styleLabel} />
                    <Kv label="历史年号" value={panSectionValue(pan, ["年號", "历史年号"])} />
                    <Kv label="太乙纪元" value={pan ? `${displayText(pan.jiyuan || pan.jiyuanByYear)}${d?.sanyuan ? `·${displayText(d.sanyuan)}` : ""}` : null} />
                    <Kv label="性别" value={pan?.options?.sexLabel ?? pan?.sex} />
                    <Kv label="命局" value={panSectionValue(pan, ["命局"])} />
                    <Kv label="命宫" value={panSectionValue(pan, ["命宫", "安命宮"])} />
                    <Kv label="身宫" value={panSectionValue(pan, ["身宫", "安身宮"])} />
                    <Kv label="飞禄" value={panSectionValue(pan, ["飞禄", "飛祿"])} />
                    <Kv label="飞马" value={panSectionValue(pan, ["飞马", "飛馬"])} />
                    <Kv label="黑符" value={panSectionValue(pan, ["黑符"])} />
                    <Kv label="年卦 / 月卦" value={`${displayText(panSectionValue(pan, ["年卦"]))} / ${displayText(panSectionValue(pan, ["月卦"]))}`} />
                    <Kv label="十二命宫排列" value={panSectionValue(pan, ["十二命宫", "十二命宮排列"])} />
                    <Kv label="本盘局式（时计基盘）" value={pan?.kook?.text} />
                  </InspectorSection>

                  <InspectorSection title="行限" label="太乙命法行限">
                    <Kv label="阳九 / 百六" value={`${displayText(panSectionValue(pan, ["陽九", "阳九"]))} / ${displayText(panSectionValue(pan, ["百六"]))}`} />
                    <Kv label="阳九行限" value={panSectionValue(pan, ["陽九行限", "阳九行限"])} />
                    <Kv label="百六行限" value={panSectionValue(pan, ["百六行限"])} />
                  </InspectorSection>
                </div>
              </>}
            </TabsContent>
            </Tabs>
          </aside>) : null}
        />
      {!zeriMode && <>
        {quickError && <p className="taiyi-native-alert" role="alert">{quickError}</p>}
      </>}
      <XQModal open={caseOpen} title="保存太乙事盘" width={420} closable={!caseBusy}
        onClose={() => { if (!caseBusy) setCaseOpen(false); }} footer={<>
          <ShadcnButton disabled={caseBusy} onClick={() => setCaseOpen(false)} variant="outline" type="button">取消</ShadcnButton>
          <ShadcnButton variant="default" loading={caseBusy} disabled={!canSaveCase} onClick={() => void saveCase()} type="button">保存</ShadcnButton>
        </>}>
        <div className="taiyi-native-case-form">
          <label>事盘名称<XQInput aria-label="事盘名称" maxLength={80} value={caseName} onChange={e => setCaseName(e.target.value)} /></label>
          <label>备注<XQTextArea aria-label="事盘备注" maxLength={20000} value={caseNotes} onChange={e => setCaseNotes(e.target.value)} /></label>
          <p>{timePlace.date} {timePlace.time} · {timePlace.cityName || `${longitude} / ${latitude}`} · {timePlace.zone}</p>
          {caseError && <p role="alert">{caseError}</p>}
        </div>
      </XQModal>
    </ResultShell>
  );
}
