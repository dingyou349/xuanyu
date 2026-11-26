import { preferredScrollBehavior } from "@/design/motion";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { Button as ShadcnButton } from "@/components/ui/button";
import { LiquidTabIndicator } from "@/components/ui/liquid-tab-indicator";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent } from "@/components/ui/card";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { Table } from "@/components/ui/table";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { computeLiuyaoCase, parseCoinFaces, resolveLiuyaoNongli, type LiuyaoComputeResult } from "../../platform/liuyao/compute";
import { castByCoins, liuyaoYearGanZhi } from "../../platform/liuyao/adapter";
import { LIUYAO_CAST_MODES, LIUYAO_GENDER_LABELS, liuyaoCastLabel, liuyaoCastSignature, liuyaoGender,
  readLiuyaoCastFields, type LiuyaoCastFields } from "../../platform/liuyao/castFields";
import { dayBoundaryToAfter23NewDay, lateZiHourModeToBit } from "../../platform/yizhangjing/dayBoundary.js";
import { GLOBAL_SETTINGS_EVENT, GLOBAL_SETUP_STORAGE_KEY, readGlobalSettings, type GlobalSettings } from "../../shell/globalSettings";
import { LIUYAO_PRESETS, LIUYAO_SCHOOL_OPTIONS, applyPreset } from "../../platform/liuyao/liuyaoSchools.js";
import * as liuyaoSchoolsModule from "../../platform/liuyao/liuyaoSchools.js";
import { readLiuyaoCaseSettings, writeLiuyaoCaseSettings } from "../../platform/liuyao/caseSettings";
import { YONG_MANUAL_OPTIONS, YONGSHEN_CATEGORIES } from "../../platform/liuyao/liuyaoYongShen.js";
import { randomInt } from "../../platform/castRandom";
import { DIZHI, ZHI_CANGGAN } from "../../platform/liuyao/LiuYaoConst.js";
import { zhouyiOrdinal } from "../../platform/liuyao/zhouyiOrdinal";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { invalidateTechniqueSnapshot, loadTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { sourceSignature } from "../../ai/sourceIdentity";
import { getTechniqueAliasList } from "../../ai/originalTechniqueRegistry";
import { saveManticSnapshot } from "../../ai/original/mantic/index";
import {
  describeGuazhanGtRead,
  describeGuazhanGtSave,
  readGuazhanGtSnapshot,
  saveGuazhanGtSnapshot,
} from "../../ai/original/mantic/guazhanGtSnapshot";
import { LiuYaoZhanLeiPanel } from "./LiuYaoZhanLeiPanel";
import { LiuYaoReferencePanel } from "./LiuYaoReferencePanel";
import { LiuYaoBasicShenSha, LiuYaoOverviewDetails } from "./LiuYaoOverviewDetails";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { LiuYaoGuaCiPanel, guaCiEntries } from "./LiuYaoGuaCiPanel";
import { LiuYaoHexagramBoard } from "./LiuYaoHexagramBoard";
import { LiuYaoShenShaOptions } from "./LiuYaoShenShaOptions";
import { LiuYaoYueLiuShen } from "./LiuYaoYueLiuShen";
import { LiuYaoGuFa } from "./LiuYaoGuFa";
import { LiuYaoRiYue } from "./LiuYaoRiYue";
import { LiuYaoDuanJue } from "./LiuYaoDuanJue";
import { LiuYaoShiKan } from "./LiuYaoShiKan";
import { LiuYaoShenShaEx } from "./LiuYaoShenShaEx";
import { LiuYaoCoinCastPad } from "./LiuYaoCoinCastPad";
import { LiuYaoMoreCastPad } from "./LiuYaoMoreCastPad";
import { LIUYAO_LINE_NAMES, LiuYaoHexagramPicker, LiuYaoMovingSelect, LiuYaoRailSection, LiuYaoTrigramSelect, liuyaoMovingPreferences } from "./LiuYaoCastControls";
import { LiuYaoRandomCastPad, type LiuYaoCastPreview, type LiuYaoRandomCastHandle } from "./LiuYaoRandomCastPad";
import { TechniqueQuickFunctions } from "../../components/result/TechniqueQuickFunctions";
import { LiuYaoSelect } from "./LiuYaoSelect";
import type { ManualLiuYaoCast } from "../../platform/liuyao/moreCast";
import { readRiYue } from "../../platform/liuyao/riYueResult";
import { isLiuYaoCastConsistent, isLiuYaoCoreConsistent, sameLiuYaoTimeSources } from "../../platform/liuyao/duanJueResult";
import { XQModal } from "../../components/xq-ui/XQModal";
import { XQSelect } from "../../components/xq-ui/XQSelect";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { useCompactViewport } from "../../pages/home/useCompactViewport";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { LiuYaoTimePlace, liuyaoCoordinate, type LiuYaoTimePlaceValue } from "./LiuYaoTimePlace";
import { buildLiuYaoExportText, liuyaoExportFileName } from "./liuyaoExport";
import { buildLiuYaoSnapshotText } from "./liuyaoSnapshotText";
import { hasCompleteRelatedData } from "./liuyaoRelatedData";
import { liuyaoOpeningInfo, visibleChangsheng } from "./liuyaoChangsheng";
import { getDoctrine, loadDoctrine } from "../../platform/liuyao/data/liuyaoDoctrineCache.js";
import "./liuyao-workspace.css";

/**
 * 六爻（周易纳甲）真实工作台。
 *
 * 计算引擎是原版星阙 Windows `components/gua/*.js` 的逐字副本，
 * 金标由原版文件独立执行生成（1088 组全字段 + 12 组深比较）。
 * 本组件不含任何示例/固定盘面：起卦失败或数据不足时只显示明确原因。
 *
 * 布局（纯展示层，不改算法 / 数据契约）：
 * - 桌面 ≥1024px：CSS grid 三栏 —— 左起卦与参数 / 中本卦·变卦六爻盘 / 右六页签信息甲板；
 * - 手机：盘面优先，起卦与判读通过底部抽屉打开；平板保留长卷；
 * - 三栏内容与页签仍与原版 `GuaZhanMain.renderRightPanel` 的 6 个 TabPane 同名同序。
 */
const YAO_STATE = (yin: boolean) => (yin ? "阴" : "阳");
const GENDER_OPTIONS = (Object.keys(LIUYAO_GENDER_LABELS) as Array<keyof typeof LIUYAO_GENDER_LABELS>)
  .map(value => ({ value, label: LIUYAO_GENDER_LABELS[value] }));
const RELATED_CARDS = [
  { key: "bian", label: "之卦" }, { key: "hu", label: "互卦" },
  { key: "fu", label: "伏神" }, { key: "zong", label: "综卦" }, { key: "cuo", label: "错卦" },
] as const;

/**
 * 右栏六页签：与原版 `GuaZhanMain.renderRightPanel` 的 6 个 TabPane 同名同序。
 * 桌面为右栏甲板；平板长卷按此顺序展开，手机以页签切换判读。
 */
const PANEL_TABS = [
  { key: "overview", label: "概览" },
  { key: "zhuang", label: "装卦" },
  { key: "duanjue", label: "断诀" },
  { key: "zhanlei", label: "占类" },
  { key: "ref", label: "参考" },
  { key: "gua", label: "卦辞" },
] as const;

type PanelTabKey = (typeof PANEL_TABS)[number]["key"];

const DESKTOP_QUERY = RESPONSIVE_QUERIES.shellDesktop;

/**
 * 读取失败一律回退 null（组件再用默认预设），写入失败静默忽略，绝不阻断排盘。
 * 旧包若缺导出，typeof 检查会安全降级。
 */
function loadPersistedSettings(): any {
  try {
    const load = liuyaoSchoolsModule.loadPersistedLiuyaoSettings;
    return typeof load === "function" ? load() : null;
  } catch {
    return null;
  }
}

function savePersistedSettings(settings: any): void {
  try {
    const save = liuyaoSchoolsModule.persistLiuyaoSettings;
    if (typeof save === "function") save(settings);
  } catch {
    /* 配额满/隐私模式/旧包缺失均静默降级 */
  }
}

/** 与 CSS 断点一致：桌面三栏 / 移动长卷。无 matchMedia 环境按桌面处理（SSR 与测试）。 */
function useDesktopWorkspace(): boolean { return useMediaQuery(DESKTOP_QUERY,true); }

type ChipTone = "bad" | "good";

function chip(text: string, tone?: ChipTone) {
  return <span key={text} className="xy-liuyao-result-chip" data-tone={tone}>{text}</span>;
}

/**
 * 面板取值 state：初值来自盘参数（表单 options 优先，其次顶层旧参数），
 * 面板内改动即时生效；换盘（参数变化）时跟随新盘参数，避免旧盘选项回灌。
 */
function useParamState<T>(incoming: T, sourceKey: string): [T, (value: T) => void] {
  const [edit, setEdit] = useState<{ key: string; value: T }>();
  return [edit?.key === sourceKey ? edit.value : incoming, value => setEdit({ key: sourceKey, value })];
}

const EMPTY_PARAMS: Record<string, unknown> = {};
type FrozenCast = { version: 1; signature: string; lines: number[]; moving: number[] };
type FrozenCastState = { status: "valid"; cast: FrozenCast } | { status: "invalid"; raw: unknown } | null;

function readFrozenCast(raw: unknown): FrozenCastState {
  if (raw === undefined || raw === null) return null;
  try {
    if (typeof raw !== "string") throw new Error("invalid");
    const cast = JSON.parse(raw) as FrozenCast;
    if (cast?.version !== 1 || typeof cast.signature !== "string" || !cast.signature ||
        !Array.isArray(cast.lines) || cast.lines.length !== 6 || !cast.lines.every(line => line === 0 || line === 1) ||
        !Array.isArray(cast.moving) || !cast.moving.every(line => Number.isInteger(line) && line >= 1 && line <= 6) ||
        new Set(cast.moving).size !== cast.moving.length) throw new Error("invalid");
    return { status: "valid", cast };
  } catch { return { status: "invalid", raw }; }
}

function sourceTimePlace(params: Record<string, any>, options: Record<string, unknown>): LiuYaoTimePlaceValue {
  const pick = (key: string) => options[key] !== undefined ? options[key] : params[key];
  const coord = (value: unknown) => typeof value === "string" || typeof value === "number" ? value : undefined;
  return {
    date: String(params.date ?? ""), time: String(params.time ?? ""), zone: String(params.zone ?? ""),
    longitude: coord(pick("lon") ?? pick("longitude")), latitude: coord(pick("lat") ?? pick("latitude")),
    cityName: String(params.cityName ?? params.place ?? ""),
  };
}

export function LiuYaoNativeBoard({ chart, onWorkspaceChange, onSaveParams }: {
  chart?: any;
  onWorkspaceChange?: (updatedParams: any) => void;
  onSaveParams?: (updatedParams: any | null) => void;
}) {
  const panelId = useId();
  const params: Record<string, any> = chart?.params || EMPTY_PARAMS;
  // 模块目录表单把用户选择写在 params.options.*（旧写法为顶层同名参数）——表单选择优先。
  const options: Record<string, unknown> = params.options && typeof params.options === "object" ? params.options : EMPTY_PARAMS;
  const paramOf = (key: string): unknown => (options[key] !== undefined ? options[key] : params[key]);
  const source = sourceTimePlace(params, options);
  const sourceKeyFor = (value: Record<string, any>) => JSON.stringify([chart?.id ?? null, chart?.calculationId ?? null,
    chart?.calculatedAt ?? null, chart?.revision ?? null, chart?.name ?? null, value]);
  const rawSourceKey = sourceKeyFor(params);
  // 父工作台原样回传本组件刚发布的参数时保留当前盘；外部恢复任何较早的参数都视为新盘。
  // 同值复制不触发换盘，避免父组件无关重渲染关闭弹窗。
  const [sourceState, setSourceState] = useState(() => ({
    key: `0:${rawSourceKey}`, seen: rawSourceKey, generation: 0,
    pending: null as null | { params: Record<string, any>; signature: string },
  }));
  const ownUpdateEcho = sourceState.pending?.params === params && sourceState.pending?.signature === rawSourceKey;
  // Before the parent echoes an edit, bind the result to the published draft,
  // never to the old parameters still held by the parent.
  const awaitingParent = Boolean(sourceState.pending && rawSourceKey === sourceState.seen && !ownUpdateEcho);
  const aiSourceSignature = chart?.params && typeof chart.params === "object" ? sourceSignature(chart) : null;
  const aiResultSignature = aiSourceSignature && awaitingParent && sourceState.pending
    ? sourceSignature({ ...chart, params: sourceState.pending.params }) : aiSourceSignature;
  const aiEditGeneration = useRef(0);
  const renderAiGeneration = aiEditGeneration.current;
  const mountedAiSignature = useRef<string | null>(null);
  const lastPublishedAiSignature = useRef<string | null>(null);
  let sourceKey = sourceState.key;
  if (rawSourceKey !== sourceState.seen) {
    const echo = ownUpdateEcho;
    const generation = sourceState.generation + (echo ? 0 : 1);
    sourceKey = echo ? sourceState.key : `${generation}:${rawSourceKey}`;
    setSourceState({ key: sourceKey, seen: rawSourceKey, generation, pending: null });
  } else if (sourceState.pending?.params === params) {
    setSourceState({ ...sourceState, pending: null });
  }
  const initialWorkspace = () => ({ sourceKey, draft: source, edited: false, frozen: readFrozenCast(options.liuyaoFrozenCast) });
  const [workspace, setWorkspace] = useState(initialWorkspace);
  // Never render or save the previous chart's edited time while a new source is arriving.
  const current = workspace.sourceKey === sourceKey ? workspace : initialWorkspace();
  useEffect(() => {
    setWorkspace(previous => previous.sourceKey === sourceKey ? previous : initialWorkspace());
  }, [sourceKey]);
  const [gender, setGender] = useParamState(liuyaoGender(paramOf("gender")), sourceKey);
  const effectiveParams = useMemo<Record<string, any>>(() => {
    if (!current.edited) return { ...params, gender };
    // A supplied lunar calendar and hour branch belong to the original time/place.
    const { nongli: _oldNongli, hourZhi: _oldHourZhi, ...rest } = params;
    const { date, time, zone, longitude, latitude, cityName } = current.draft;
    return { ...rest, gender, date, time, zone, lon: longitude, lat: latitude, longitude, latitude, cityName };
  }, [params, gender, current.edited, current.draft]);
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
  // 事盘设置只作用于该盘；未带设置的新盘沿用本机记忆。
  const initialSettings = () => {
    const stored = readLiuyaoCaseSettings(paramOf("liuyaoSettings"));
    return {
      sourceKey,
      value: stored.status === "valid" ? stored.settings : loadPersistedSettings() || applyPreset("default", null),
      fromCase: stored.status !== "absent",
      invalid: stored.status === "invalid",
      raw: stored.status === "invalid" ? stored.raw : undefined,
    };
  };
  const [settingsState, setSettingsState] = useState(initialSettings);
  const currentSettings = settingsState.sourceKey === sourceKey ? settingsState : initialSettings();
  const settings = currentSettings.value;
  useEffect(() => {
    setSettingsState(previous => previous.sourceKey === sourceKey ? previous : initialSettings());
  }, [sourceKey]);
  const [exportStatus, setExportStatus] = useState("");
  const [castError, setCastError] = useState("");
  const savedInputs = useMemo(() => readLiuyaoCastFields(paramOf), [params]);
  const [editedCast, setEditedCast] = useState<{ sourceKey: string; input: LiuyaoCastFields } | null>(null);
  const castInputs = editedCast?.sourceKey === sourceKey ? editedCast.input : savedInputs;
  const { castMode, coinFaces: coinsText, yarrowRolls: yarrowText, lines: linesText, moving: movingText } = castInputs;
  const preferences = useMemo(() => liuyaoMovingPreferences.read(), [sourceKey]);
  const [numberDraft, setNumberDraft] = useParamState(savedInputs.numberValue || (["empty", "number"].includes(savedInputs.castMode) ? "" : "0"), sourceKey);
  const [directNumberInput, setDirectNumberInput] = useParamState(savedInputs.castMode === "number" && savedInputs.numberMovingLine === undefined, sourceKey);
  const legacyNumberMethod = savedInputs.castMode === "number" && savedInputs.movingLine > 0 ? savedInputs.movingLine : -1;
  const [numberMethod, setNumberMethod] = useParamState(savedInputs.numberMovingLine ??
    (savedInputs.castMode === "number" ? legacyNumberMethod : preferences.number), sourceKey);
  const [upTrigram, setUpTrigram] = useParamState(paramOf("upTrigram") !== undefined || savedInputs.castMode === "custom" ? savedInputs.upTrigram : -1, sourceKey);
  const [downTrigram, setDownTrigram] = useParamState(paramOf("downTrigram") !== undefined || savedInputs.castMode === "custom" ? savedInputs.downTrigram : -1, sourceKey);
  const [movingLine, setMovingLine] = useParamState(paramOf("movingLine") !== undefined ? savedInputs.movingLine : preferences.custom, sourceKey);
  // 右栏六页签（概览/装卦/断诀/占类/参考/卦辞）；与原版同名同序。
  const [panelTab, setPanelTab] = useState<PanelTabKey>("overview");
  const panelStack = useRef<HTMLDivElement>(null);
  const randomCastRef = useRef<LiuYaoRandomCastHandle>(null);
  const [randomPreview, setRandomPreview] = useState<LiuYaoCastPreview | null>(null);
  const randomTarget = randomPreview?.target ?? null;
  const randomRunning = randomTarget !== null;
  const desktop = useDesktopWorkspace();
  const phone = useCompactViewport("(max-width: 767px)");
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);
  useEffect(() => { if (phone && randomRunning) setMobileSettingsOpen(false); }, [phone, randomRunning]);
  // 手机把「流派与设置」收进 details（核心起卦参数始终可见）；桌面默认展开全部工具。
  const [settingsOpen, setSettingsOpen] = useState(desktop);
  const [resetForSource, setResetForSource] = useState<string | null>(null);
  const resetButtonRef = useRef<HTMLButtonElement>(null);
  const [shenshaForSource, setShenshaForSource] = useState<string | null>(null);
  const shenshaButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { setResetForSource(null); setShenshaForSource(null); }, [sourceKey]);
  useEffect(() => setSettingsOpen(desktop), [desktop]);
  // guazhan-gt 结构化侧车状态：写入/加载失败都显式展示（不静默）。
  const [gtStatus, setGtStatus] = useState<{ tone: "good" | "muted" | "bad"; text: string }>(() => {
    const read = readGuazhanGtSnapshot();
    const status = describeGuazhanGtRead(read);
    return { tone: status.tone, text: status.text };
  });
  const setGtStatusIfChanged = (next: { tone: "good" | "muted" | "bad"; text: string }) => {
    setGtStatus((prev) => (prev.tone === next.tone && prev.text === next.text ? prev : next));
  };

  const castSignature = liuyaoCastSignature(castInputs);
  const calendarParams = useMemo(() => {
    const { options: _ignored, ...rest } = effectiveParams;
    return {
      ...rest,
      timeAlg: paramOf("timeAlg") as number | undefined,
      after23NewDay: (paramOf("after23NewDay") ?? globalBoundary.day) as number | boolean,
      lateZiHourUseNextDay: (paramOf("lateZiHourUseNextDay") ?? globalBoundary.hour) as number | boolean,
      lon: current.draft.longitude,
      lat: current.draft.latitude,
    };
  }, [effectiveParams, current.draft.longitude, current.draft.latitude, globalBoundary]);
  const computed = useMemo<LiuyaoComputeResult>(() => {
    if (castMode === "empty") {
      return { ok: false, engine: "liuyao-original-source", error: "请选择本卦或使用快捷起卦。" };
    }
    // 已成的非时间卦只更新干支，不因更改时地而重新起卦。
    if (currentSettings.invalid) {
      return { ok: false, engine: "liuyao-original-source" as const, error: "事盘设置无效，请重新选择流派或修改设置。" };
    }
    if (castMode !== "time" && current.frozen?.status === "invalid") {
      return { ok: false, engine: "liuyao-original-source" as const, error: "已保存卦象无效，请重新选择起卦方式或修改输入。" };
    }
    const frozen = castMode !== "time" && current.frozen?.status === "valid" && current.frozen.cast.signature === castSignature
      ? current.frozen.cast : null;
    // 面板 state 已解析过 options，避免旧 options 盖掉面板内的交互值。
    const result = computeLiuyaoCase({
      ...calendarParams,
      ...castInputs,
      castMode: (frozen ? "manual" : castMode) as any,
      ...(frozen ? { lines: frozen.lines, moving: frozen.moving } : {}),
      liuyaoSettings: settings,
    });
    const calculated = frozen && result.cast ? { ...result, cast: { ...result.cast, mode: castMode } } : result;
    if (calculated.ok && (!calculated.context || !calculated.nongli || !calculated.cast ||
        !isLiuYaoCastConsistent(calculated.analysis, calculated.cast) ||
        !sameLiuYaoTimeSources(calculated.analysis, calculated.context, calculated.nongli) ||
        !isLiuYaoCoreConsistent(calculated.analysis, calculated.context))) {
      return { ok: false, engine: "liuyao-original-source" as const, error: "起卦或时间信息未取数或与本盘不一致。" };
    }
    return calculated;
  }, [calendarParams, current.frozen, castSignature, settings, currentSettings.invalid]);

  const previewLines = randomPreview?.lines;
  const previewComplete = previewLines?.every(line => line !== null) ?? false;
  const previewCalendar = useMemo(() => previewComplete && !currentSettings.invalid
    ? computed.nongli ?? resolveLiuyaoNongli(calendarParams)
    : null, [previewComplete, computed.nongli, calendarParams, currentSettings.invalid]);
  const previewMoving = useMemo(() => previewLines?.flatMap((line, index) => line?.change ? [index + 1] : []), [previewLines]);
  // Each frame feeds the board and the active reading from the same local engine.
  const shown = useMemo<LiuyaoComputeResult>(() => {
    if (!previewLines || currentSettings.invalid) return computed;
    const lines = previewLines.map(line => line?.value);
    if (!lines.every(value => value !== undefined) || !previewCalendar) {
      return { ok: false, engine: "liuyao-original-source", error: previewComplete
        ? "起卦时间未取数。"
        : "六爻齐备后显示判读。" };
    }
    return computeLiuyaoCase({ nongli: previewCalendar, castMode: "manual", lines, moving: previewMoving, liuyaoSettings: settings });
  }, [previewLines, previewMoving, previewComplete, previewCalendar, computed, settings, currentSettings.invalid]);

  const result = computed.analysis;
  const nongli = computed.nongli;
  const analysis = shown.analysis;
  const yaos: any[] = analysis?.yaos || [];
  const related = analysis?.related || {};
  const dongBian = analysis?.dongBian;
  const yongShen = analysis?.yongShen;
  const yingqi = analysis?.yingqi;

  // 《断易天机》断语库：随包数据异步载入（占类三栏与 AI 快照共用同一真值源）。
  const [doctrine, setDoctrineState] = useState<any>(() => getDoctrine());
  useEffect(() => {
    let alive = true;
    if (!doctrine) {
      loadDoctrine().then((d: any) => { if (alive && d) setDoctrineState(d); }).catch(() => { /* 载入失败保持未取数 */ });
    }
    return () => { alive = false; };
  }, [doctrine]);

  // 「概览」聚合：六亲落爻分布、世应位置、动爻数——全部取自原版引擎装卦结果，缺字段即不显。
  const liuqinGroups = useMemo(() => {
    const order = ["父母", "兄弟", "子孙", "妻财", "官鬼"];
    const found = new Map<string, number[]>();
    [...yaos]
      .sort((a: any, b: any) => Number(a?.pos) - Number(b?.pos))
      .forEach((y: any) => {
        if (!y?.liuqin) return;
        const arr = found.get(y.liuqin) || [];
        arr.push(Number(y.pos));
        found.set(y.liuqin, arr);
      });
    return order.filter((k) => found.has(k)).map((k) => ({ liuqin: k, positions: found.get(k) as number[] }));
  }, [yaos]);
  const shiYao = yaos.find((y: any) => y?.shiYing === "世");
  const yingYao = yaos.find((y: any) => y?.shiYing === "应");
  const movingCount = Number(dongBian?.movingCount ?? shown.cast?.moving?.length ?? 0);
  const hasSettledMoving = !!computed.cast?.moving.length;
  const guaCi = useMemo(
    () => guaCiEntries({ castLines: computed.cast?.lines, result, guaName: computed.cast?.guaName }),
    [computed.cast?.lines, computed.cast?.guaName, result],
  );

  const invalidateOwnAiSnapshot = () => {
    for (const alias of getTechniqueAliasList("sixyao")) {
      const record = loadTechniqueSnapshot(alias);
      const signature = record?.meta?.sourceSignature;
      // Unattributed legacy records cannot be attached to a chart. Retain a
      // different board's explicitly attributed result if it became latest.
      if (record && (signature === undefined || signature === aiSourceSignature ||
          (lastPublishedAiSignature.current && signature === lastPublishedAiSignature.current))) {
        invalidateTechniqueSnapshot(alias);
      }
    }
  };

  // AI 快照 + guazhan-gt 侧车：仅在原版引擎真实起卦成功（computed.ok）时写。
  // 文本快照与结构化侧车共用同一份 analysis 真值（buildLiuYaoSnapshotText / saveGuazhanGtSnapshot）；
  // 无效结果将历史快照标记为不可用于当前 AI，但保留原内容。
  useEffect(() => {
    // A prior render's effect must not publish after the user began an edit.
    if (renderAiGeneration !== aiEditGeneration.current) return;
    const invalidateCurrent = () => {
      mountedAiSignature.current = null;
      invalidateOwnAiSnapshot();
      invalidateTechniqueSnapshot("guazhan-gt");
    };
    if (randomRunning) {
      invalidateCurrent();
      return;
    }
    if (!computed.ok || !result) {
      invalidateCurrent();
      const base = describeGuazhanGtRead(readGuazhanGtSnapshot());
      const reason = computed.error ? `未成盘：${computed.error}；` : "";
      setGtStatusIfChanged({ tone: base.tone, text: `${reason}${base.text}` });
      return;
    }
    const snapshotText = buildLiuYaoSnapshotText({
      result,
      cast: computed.cast,
      nongli,
      context: computed.context,
      params: effectiveParams,
      castMode,
      settings,
      doctrine,
    });
    if (!snapshotText) {
      invalidateCurrent();
      setGtStatusIfChanged({ tone: "bad", text: "未写入：文本快照为空（引擎结果不完整）" });
      return;
    }
    // 原版键 sixyao 的模块快照（task-17）。原版 buildGuaSnapshotText 的入参是页面 GUI state，
    // 本仓用同一份真实 analysis 按原版段序组装（详见 liuyaoSnapshotText.ts 文件头），标记「同构改写」。
    const gtSaved = saveGuazhanGtSnapshot({ analysis: result, cast: computed.cast, context: computed.context, settings });
    if (gtSaved.status !== "written") invalidateTechniqueSnapshot("guazhan-gt");
    setGtStatusIfChanged(describeGuazhanGtSave(gtSaved));
    if (!aiResultSignature) {
      mountedAiSignature.current = null;
      invalidateOwnAiSnapshot();
      return;
    }
    saveManticSnapshot("sixyao", () => snapshotText, "装卦", { sourceSignature: aiResultSignature });
    mountedAiSignature.current = aiResultSignature;
    lastPublishedAiSignature.current = aiResultSignature;
    return registerAiSnapshot("liuyao.hexagram", () => mountedAiSignature.current === aiResultSignature &&
      renderAiGeneration === aiEditGeneration.current ? ({
      id: "liuyao.hexagram",
      title: "六爻纳甲装卦（原版引擎实算）",
      text: snapshotText,
      sourceSignature: aiResultSignature,
    }) : null);
  }, [computed, result, nongli, effectiveParams, castMode, doctrine, settings, aiSourceSignature, aiResultSignature, renderAiGeneration, randomRunning]);

  const updatedWorkspaceParams = (draft: LiuYaoTimePlaceValue, input: LiuyaoCastFields, frozen: FrozenCastState, timeChanged = true, settingsOverride?: any, nextGender = gender) => {
    const { nongli: _oldNongli, hourZhi: _oldHourZhi, ...withoutCalendar } = params;
    const { liuyaoFrozenCast: _oldFrozen, gender: _oldOptionGender, ...withoutFrozen } = options;
    const { hourZhi: _oldOptionHour, ...withoutOptionHour } = withoutFrozen;
    const rest = timeChanged ? withoutCalendar : params;
    const otherOptions = timeChanged ? withoutOptionHour : withoutFrozen;
    const latitude = liuyaoCoordinate(draft.latitude, "latitude");
    const longitude = liuyaoCoordinate(draft.longitude, "longitude");
    const coordinates = {
      ...(latitude === undefined ? {} : { latitude, lat: latitude }),
      ...(longitude === undefined ? {} : { longitude, lon: longitude }),
    };
    const frozenValue = frozen?.status === "valid" ? JSON.stringify(frozen.cast) : frozen?.status === "invalid" ? frozen.raw : undefined;
    const { numberMovingLine, ...castFields } = input;
    const storedSettings = settingsOverride !== undefined ? writeLiuyaoCaseSettings(settingsOverride)
      : currentSettings.invalid ? currentSettings.raw : writeLiuyaoCaseSettings(settings);
    return {
      ...rest, ...coordinates, date: draft.date, time: draft.time, zone: draft.zone,
      cityName: draft.cityName, place: draft.cityName, gender: nextGender,
      options: { ...otherOptions, ...coordinates, ...castFields, liuyaoSettings: storedSettings,
        ...(numberMovingLine === undefined ? {} : { numberMovingLine }),
        ...(frozenValue === undefined ? {} : { liuyaoFrozenCast: frozenValue }) },
    };
  };

  const publishWorkspace = (next: Record<string, any>) => {
    // Stop exposing the old snapshot immediately, before React or a parent
    // has had a chance to render the edited parameters.
    aiEditGeneration.current++;
    mountedAiSignature.current = null;
    invalidateOwnAiSnapshot();
    const signature = sourceKeyFor(next);
    setSourceState(previous => ({ ...previous, pending: { params: next, signature } }));
    onWorkspaceChange?.(next);
  };

  const setSettingsByUser = (updater: (value: any) => any) => {
    const next = updater(settings);
    // On a restored case apply only this user action to local defaults, not the whole case.
    const remembered = currentSettings.fromCase ? loadPersistedSettings() || applyPreset("default", null) : settings;
    savePersistedSettings(updater(remembered));
    // Keep the committed coin representation and frozen cast in the new convention.
    let nextInputs = castInputs;
    let frozen = current.frozen;
    if (next.coinFace !== settings.coinFace && castMode === "coins" && computed.ok && computed.cast) {
      const moving = new Set(computed.cast.moving);
      const face = next.coinFace === "alt" ? "alt" : "standard";
      const oldRows = parseCoinFaces(coinsText);
      const inputCast = oldRows ? castByCoins(oldRows, settings.coinFace === "alt" ? "alt" : "standard") : null;
      const inputMatchesCast = inputCast?.ok && inputCast.lines.every((line, index) => line === computed.cast!.lines[index]) &&
        inputCast.moving.length === moving.size && inputCast.moving.every(line => moving.has(line));
      // Preserve each coin's position when the recorded input still describes this cast.
      // Older frozen cases can disagree; rebuild their representation from the frozen lines.
      const mirrored = inputMatchesCast && oldRows
        ? oldRows.map(row => row.map(coin => coin ? "0" : "1").join("")).join(",")
        : computed.cast.lines.map((line, index) => {
            const standard = moving.has(index + 1) ? (line === 1 ? 3 : 0) : (line === 1 ? 1 : 2);
            const backs = face === "alt" ? 3 - standard : standard;
            return "1".repeat(backs) + "0".repeat(3 - backs);
          }).join(",");
      nextInputs = { ...castInputs, coinFaces: mirrored };
      frozen = { status: "valid", cast: { version: 1, signature: liuyaoCastSignature(nextInputs),
        lines: [...computed.cast.lines], moving: [...computed.cast.moving] } };
      setEditedCast({ sourceKey, input: nextInputs });
      setWorkspace({ ...current, sourceKey, frozen });
    }
    setSettingsState({ sourceKey, value: next, fromCase: currentSettings.fromCase, invalid: false, raw: undefined });
    publishWorkspace(updatedWorkspaceParams(current.draft, nextInputs, frozen, current.edited, next));
  };
  const setOption = (key: string, value: unknown) => setSettingsByUser(previous => liuyaoSchoolsModule.setOption(previous, key, value));
  const setShenShaMember = (key: "shensha" | "shenshaEx", name: string, checked: boolean, all: string[]) => {
    setSettingsByUser(previous => {
      // 扩展集 null 表示全选；逐项增减分别应用到当前事盘与本机记忆。
      const selected = new Set<string>(Array.isArray(previous[key]?.set) ? previous[key].set : all);
      if (checked) selected.add(name); else selected.delete(name);
      const ordered = all.filter(item => selected.delete(item));
      return liuyaoSchoolsModule.setOption(previous, key, { set: [...ordered, ...selected] });
    });
  };

  const setRelatedMember = (key: string, checked: boolean) => {
    setSettingsByUser(previous => {
      const all = RELATED_CARDS.map(item => item.key as string);
      const selected = new Set<string>(Array.isArray(previous.relatedCards) ? previous.relatedCards : all);
      if (checked) selected.add(key); else selected.delete(key);
      const ordered = all.filter(item => selected.delete(item));
      const next = [...ordered, ...selected];
      return liuyaoSchoolsModule.setOption(previous, "relatedCards", next.length === all.length && selected.size === 0 ? null : next);
    });
  };

  const changeTimePlace = (draft: LiuYaoTimePlaceValue) => {
    randomCastRef.current?.cancel();
    const frozen: FrozenCastState = castMode === "time" ? null : computed.ok && computed.cast
      ? { status: "valid", cast: { version: 1, signature: castSignature,
          lines: [...computed.cast.lines], moving: [...computed.cast.moving] } }
      : current.frozen;
    setWorkspace({ sourceKey, draft, edited: true, frozen });
    publishWorkspace(updatedWorkspaceParams(draft, castInputs, frozen));
  };

  // An explicit cast edit starts a new cast at the current time and updates the saved session.
  const changeCastInputs = (patch: Partial<LiuyaoCastFields>) => {
    randomCastRef.current?.cancel();
    const input = { ...castInputs, ...patch };
    setEditedCast({ sourceKey, input });
    setWorkspace({ ...current, sourceKey, frozen: null });
    publishWorkspace(updatedWorkspaceParams(current.draft, input, null, current.edited));
  };

  // Supply a complete, source-scoped save snapshot without editing the opened archive on mount.
  useEffect(() => {
    if (!onSaveParams) return;
    if (!computed.ok || !computed.cast || currentSettings.invalid || randomRunning) { onSaveParams(null); return; }
    const frozen: FrozenCastState = castMode === "time" ? null : { status: "valid", cast: {
      version: 1, signature: castSignature, lines: [...computed.cast.lines], moving: [...computed.cast.moving],
    } };
    const snapshot = updatedWorkspaceParams(current.draft, castInputs, frozen, current.edited, settings);
    onSaveParams({ ...snapshot, options: { ...snapshot.options,
      timeAlg: paramOf("timeAlg") ?? 0,
      after23NewDay: paramOf("after23NewDay") ?? globalBoundary.day,
      lateZiHourUseNextDay: paramOf("lateZiHourUseNextDay") ?? globalBoundary.hour,
    } });
  }, [onSaveParams, computed, current.draft, current.edited, currentSettings.invalid, settings, castSignature, params, globalBoundary, randomRunning, gender]);

  // 旧存档可能保存已隐藏的预设（如 bushi）或 custom；动态补入当前值，避免下拉无匹配项。
  const schoolOptions = useMemo(() => {
    const current = settings?.school;
    const base = LIUYAO_SCHOOL_OPTIONS as Array<{ value: string; label: string }>;
    if (!current || base.some((option) => option.value === current)) return base;
    const preset = (LIUYAO_PRESETS as Record<string, any>)?.[current];
    const label = preset?.label || (current === "custom" ? "自定义" : String(current));
    return [...base, { value: String(current), label }];
  }, [settings?.school]);

  const canExport = Boolean(computed.ok && result && !randomRunning);
  const castCoinDraft = (value: string) => changeCastInputs({ castMode: "coins", coinFaces: value });
  const castManualDraft = ({ lines, moving }: ManualLiuYaoCast) => {
    changeCastInputs({ castMode: "manual", lines: lines.join(","), moving: moving.join(",") });
  };
  const toggleMovingLine = (position: number) => {
    if (!computed.ok || !computed.cast || randomRunning) return;
    const currentMoving = computed.cast.moving;
    const moving = currentMoving.includes(position) ? currentMoving.filter(item => item !== position)
      : [...currentMoving, position].sort((a, b) => a - b);
    castManualDraft({ lines: computed.cast.lines, moving });
  };

  // Keep shortcuts scoped to an active, valid board and never intercept editing.
  useEffect(() => {
    if (!settings?.yaoHotkeys) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!computed.ok || !computed.cast || randomRunning || event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
          resetForSource === sourceKey || shenshaForSource === sourceKey || !/^[1-6]$/.test(event.key)) return;
      const target = event.target;
      if (target instanceof Element && target.closest('input, textarea, select, [role="combobox"], [role="textbox"], [role="dialog"], [role="menu"], [role="listbox"], [contenteditable]:not([contenteditable="false"])')) return;
      toggleMovingLine(Number(event.key));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const exportResult = () => {
    if (!canExport) {
      setExportStatus("未取数：当前无六爻结果可导出。");
      return;
    }
    try {
      const gtRead = readGuazhanGtSnapshot();
      const text = buildLiuYaoExportText({
        result,
        cast: computed.cast,
        nongli,
        context: computed.context,
        params: effectiveParams,
        settings,
        guazhanGt: gtRead.status === "ready" ? gtRead.structuredGT : null,
        guazhanGtStatus: describeGuazhanGtRead(gtRead).text,
      });
      if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
        throw new Error("当前环境不支持 Blob 下载");
      }
      const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
      const uri = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = uri;
      link.download = liuyaoExportFileName(result, effectiveParams);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => {
        try {
          URL.revokeObjectURL(uri);
        } catch {
          /* 浏览器回收失败不影响已触发的下载 */
        }
      }, 1000);
      setExportStatus("已生成六爻真实结果 TXT");
    } catch (error) {
      setExportStatus(`导出失败：${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const selectTab = (key: PanelTabKey) => {
    setPanelTab(key);
    if (desktop || phone) {
      if (key === panelTab) return;
      const scroller = phone ? panelStack.current?.closest(".xy-overlay-body") : panelStack.current;
      if (scroller) scroller.scrollTop = 0;
      return;
    }
    if (typeof document === "undefined") return;
    const panel = document.getElementById(`${panelId}-liuyao-panel-${key}`);
    const scrollIntoView = (panel as any)?.scrollIntoView;
    if (typeof scrollIntoView === "function") {
      scrollIntoView.call(panel, { behavior: preferredScrollBehavior(), block: "start" });
    }
  };
  const navigateTabs = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const currentIndex = tabs.indexOf(event.target as HTMLButtonElement);
    if (!tabs.length || currentIndex < 0) return;
    const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
      : (currentIndex + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    event.preventDefault();
    event.stopPropagation();
    tabs[nextIndex].focus();
    selectTab(PANEL_TABS[nextIndex].key);
  };

  const notReady = (label: string) => (
    <p role="status" className="xy-liuyao-reading-status">
      {label}未取数：{shown.error || "先完成起卦，再查看此处。"}
    </p>
  );

  const renderOverview = () => {
    const { analysis: result, nongli, cast, context } = shown;
    if (!shown.ok || !result) return notReady("概览");
    const ordinal = zhouyiOrdinal(result.gua?.value);
    return (
      <div className="xy-liuyao-stack">
        <Card as="section" size="sm" className="xy-liuyao-gua-summary gap-0 py-0" aria-label="本卦与空亡">
          <CardContent className="grid gap-2 py-3">
            <SectionHeader title={result.gua?.name || cast?.guaName || "本卦"} titleAs="h4" titleClassName="xy-liuyao-gua-name"
              description={`${result.palaceType?.palace || "—"}宫 · ${result.palaceType?.type || "—"}`}
              action={ordinal !== null ? <span className="xy-liuyao-gua-ordinal">第 {ordinal} 卦</span> : null} />
            {(result.guaXing?.ben || result.guaXing?.bian) && <div className="xy-liuyao-reading-tags">
              {result.guaXing.ben && <span>本卦 {result.guaXing.ben}</span>}
              {result.guaXing.bian && <span>之卦 {result.guaXing.bian}</span>}
            </div>}
          </CardContent>
          <dl className="xy-liuyao-kong-pairs">
            <div><dt>旬空</dt><dd>{result.kongPair || "—"}</dd></div>
            <div><dt>月空</dt><dd>{result.monthKong || "—"}</dd></div>
          </dl>
        </Card>

        <InspectorSection title="世应与动爻" label="六爻概览汇总">
          <div className="xy-liuyao-position-pair" role="group" aria-label="世应">
            <div>
              <strong>{shiYao ? `世在 ${shiYao.pos} 爻` : "世爻未取数"}</strong>
              {shiYao && <span>{shiYao.liuqin || "—"}{shiYao.zhi || ""}</span>}
            </div>
            {yingYao && <div>
              <strong>{`应在 ${yingYao.pos} 爻`}</strong>
              <span>{yingYao.liuqin || "—"}{yingYao.zhi || ""}</span>
            </div>}
          </div>
          <dl className="xy-liuyao-reading-rows">
            <KeyValueRow as="div" label="动爻" value={<>
              <strong>{movingCount > 0 ? `${movingCount} 爻发动` : "静卦"}</strong>
              {movingCount > 0 && <span className="text-xy-text-secondary"> · 第 {cast?.moving.join("、")} 爻</span>}
              {dongBian?.bianGua?.name && <span className="block">之卦 {dongBian.bianGua.name}</span>}
            </>} />
            <KeyValueRow as="div" label="六亲落爻" value={
              liuqinGroups.length ? <ul className="xy-liuyao-reading-tags">
                {liuqinGroups.map(group => <li key={group.liuqin}>{group.liuqin} {group.positions.map(pos => `${pos}爻`).join("")}</li>)}
              </ul> : "未取数"
            } />
            {result.guaShen?.body && <KeyValueRow as="div" label="卦身" value={
              `${result.guaShen.body}${result.guaShen.onChart ? "（在卦）" : "（不上卦）"}`
            } />}
          </dl>
        </InspectorSection>

        {yongShen && (
          <InspectorSection title="用神" label="用神、原神、忌神与仇神">
            <p className="xy-liuyao-yong-primary">
              <strong>{yongShen.label}（{yongShen.yong}）</strong>
              {yongShen.located?.yong?.primary ? <span> · 取 {yongShen.located.yong.primary} 爻</span> : null}
            </p>
            {yongShen.located?.yong?.candidates?.length ? <p className="text-xy-text-secondary">
              候选：{yongShen.located.yong.candidates.map((c: any) => `${c.pos}爻(${c.score})`).join("、")}
            </p> : null}
            {yongShen.note && <p className="text-xy-text-muted">{yongShen.note}</p>}
            <dl className="xy-liuyao-cast-facts">{([
              ["secondary", "兼看"], ["yuan", "原神"], ["ji", "忌神"], ["chou", "仇神"],
            ] as const).map(([key, label]) => {
              const role = yongShen.located?.[key];
              return role && <div key={key}><dt>{label}</dt><dd>{role.target}{role.primary ? ` · 第 ${role.primary} 爻` : ""}</dd></div>;
            })}</dl>
          </InspectorSection>
        )}

        <InspectorSection title="起卦资料">
          <dl className="xy-liuyao-reading-rows">
            <KeyValueRow as="div" label="起卦时间" value={`${current.draft.date} ${current.draft.time}`} />
            <KeyValueRow as="div" label="地点" value={[current.draft.cityName, [current.draft.longitude, current.draft.latitude].filter(value => value != null && value !== "").join(" · ")].filter(Boolean).join(" · ") || "—"} />
            <KeyValueRow as="div" label="四柱" value={[liuyaoYearGanZhi(nongli, settings.yearBoundary), nongli?.monthGanZi, nongli?.dayGanZi, nongli?.timeGanZi || nongli?.time].filter(Boolean).join(" · ") || "—"} />
            <KeyValueRow as="div" label="起卦方式" value={randomRunning ? "随机预览" : liuyaoCastLabel(cast?.mode) || "—"} />
            <KeyValueRow as="div" label="求测人性别" value={LIUYAO_GENDER_LABELS[gender]} />
            <KeyValueRow as="div" label="数字" value={cast?.mode === "number" && castInputs.numberValue ? castInputs.numberValue : "—"} />
            {nongli?.jieqi && <KeyValueRow as="div" label="节气" value={nongli.jieqi} />}
            {!!result.heHui?.length && <KeyValueRow as="div" label="合会" value={result.heHui.map((h: any) => `${h.type}${h.zhis}${h.wuxing}`).join("；")} />}
          </dl>
        </InspectorSection>

        <InspectorSection title="关联卦">
          <dl className="xy-liuyao-cast-facts">
            {([["bian", "变卦"], ["hu", "互卦"], ["zong", "综卦"], ["cuo", "错卦"]] as const).map(([key, label]) => (
              <div key={key}><dt>{label}</dt><dd>{related[key]?.name || "—"}</dd></div>
            ))}
          </dl>
        </InspectorSection>

        <LiuYaoOverviewDetails analysis={result} />

        {/* 应期 */}
        {yingqi?.rules?.length ? (
          <InspectorSection title="应期">
            <ul className="xy-liuyao-overview-list">
              {yingqi.rules.slice(0, 8).map((r: any, i: number) => (
                <li key={i}>{r.rule}{r.targets?.length ? `（${r.targets.join("、")}）` : ""} — {r.hint || r.scope || ""}</li>
              ))}
            </ul>
          </InspectorSection>
        ) : null}

        <LiuYaoRiYue analysis={result} context={context} />
        <LiuYaoShenShaEx analysis={result} context={context} />
        <LiuYaoYueLiuShen analysis={result} settings={settings} />
        <LiuYaoBasicShenSha shenSha={result.shenSha} />

      </div>
    );
  };

  const renderZhuang = () => {
    const { analysis: result, context } = shown;
    if (!shown.ok || !result) return notReady("装卦");
    const showWangShuai = settings?.wangShuaiCol !== false;
    const tipsOn = settings?.showTips !== false;
    const showLiu = !!settings?.sixGods;
    const showSha = !!settings?.shensha?.on;
    const direction = settings?.writeDir === "topDown" ? 1 : -1;
    const moves = new Map<number, any>((dongBian?.moves || []).map((move: any) => [move.pos, move]));
    const renderTable = (data: any, label: string, primary: boolean, simplify: boolean) => {
      const byPos = (items: any) => new Map<number, any>((Array.isArray(items) ? items : []).filter((item: any) => item && Number.isInteger(item.pos)).map((item: any) => [item.pos, item]));
      const liuByPos = byPos(data.liuShen);
      const shaByPos = byPos(data.shenSha?.perYao);
      const riYue = primary ? readRiYue(data, context) : null;
      const ryByPos = byPos(primary ? (riYue?.status === "valid" ? riYue.value.riYue.perYao : null) : data.riYue?.perYao);
      const fuByPos = byPos(data.fushenAll);
      const showBian = primary && movingCount > 0;
      const tags = (value: any) => Array.isArray(value) && value.length
        ? value.map((tag: any, index: number) => <span key={index} title={tipsOn ? tag.why || undefined : undefined}>{chip(tag.t, tag.tone)}</span>)
        : "—";
      return (
        <Table className="xy-liuyao-zhuang-table" aria-label={label} density="compact" wrap
          containerProps={{ className: "xy-liuyao-table-wrap" }}>
            <thead><tr>
              {showLiu ? <th>六神</th> : null}<th>伏神</th><th>本爻</th><th>纳甲</th><th>六亲</th>
              <th>世应</th>{showWangShuai ? <th>旺衰</th> : null}<th>日辰</th><th>月建</th><th>状态</th>{showSha ? <th>神煞</th> : null}{showBian ? <th>动→变</th> : null}
            </tr></thead>
            <tbody>
              {[...data.yaos].sort((a: any, b: any) => direction * (Number(a.pos) - Number(b.pos))).map((y: any) => {
                const ls = liuByPos.get(y.pos);
                const ry = ryByPos.get(y.pos);
                const sha = shaByPos.get(y.pos)?.shensha || [];
                const gan = (data.gans || [])[y.pos - 1];
                const fu = y.fushen || fuByPos.get(y.pos);
                const move = primary ? moves.get(y.pos) : null;
                const simple = simplify && !moves.has(y.pos);
                const state = [
                  y.xunKong ? chip(y.voidKind || "旬空", "bad") : null,
                  y.yuePo ? chip("月破", "bad") : null,
                  y.ruMu ? chip("入墓", "bad") : null,
                  visibleChangsheng(y.changsheng, settings) ? <span key="changsheng" data-testid="liuyao-changsheng">{chip(visibleChangsheng(y.changsheng, settings))}</span> : null,
                  y.anDong === "暗动" ? chip("暗动", "good") : null,
                  ...(Array.isArray(y.sanCeng) ? y.sanCeng.filter((t: string) => t === "岁破" || t === "日破").map((t: string) => chip(t, "bad")) : []),
                  y.yuqiStrong ? chip("余气强", "good") : null,
                ].filter(Boolean);
                return (
                  <tr key={y.pos} aria-label={`第${y.pos}爻`} data-moving={move ? true : undefined}>
                    {showLiu ? <td>{ls?.liushen || "—"}</td> : null}
                    <td>{fu ? `${fu.liuqin || ""}${fu.zhi || ""}${fu.wuxing || ""}` : "—"}</td>
                    <td className="whitespace-nowrap">{move ? "○ " : ""}{YAO_STATE(Boolean(y.yin))}{move ? " 动" : ""}</td>
                    <td><span title={!simple && tipsOn && ZHI_CANGGAN[y.zhi] ? `藏干 ${ZHI_CANGGAN[y.zhi]}` : undefined}>{simple ? y.zhi : <>{gan || ""}{y.zhi}{y.wuxing ? `（${y.wuxing}）` : ""}</>}</span></td>
                    <td>{simple ? "" : y.liuqin || "—"}</td><td>{y.shiYing || "—"}</td>
                    {showWangShuai ? <td>{y.wangShuai || "—"}</td> : null}
                    <td>{tags(ry?.day?.tags)}</td><td>{tags(ry?.month?.tags)}</td>
                    <td>{state.length ? state : "—"}</td>
                    {showSha ? <td>{sha.length ? sha.map((name: string) => chip(name)) : "—"}</td> : null}
                    {showBian ? <td>{move ? <>{move.bian?.zhi}{move.bian?.wuxing}{move.bian?.liuqin}{move.jinShen ? chip("进神", "good") : null}{move.tuiShen ? chip("退神", "bad") : null}{move.fanYin ? chip("反吟", "bad") : null}{move.fuYin ? chip("伏吟", "bad") : null}{move.huiTou?.sheng ? chip("回头生", "good") : null}{move.huiTou?.ke ? chip("回头克", "bad") : null}{move.huiTou?.chong ? chip("回头冲", "bad") : null}{move.huiTou?.he ? chip("回头合", "good") : null}{move.huaKong ? chip("化空", "bad") : null}{move.huaPo ? chip("化破", "bad") : null}{move.huaMu ? chip("化墓", "bad") : null}{move.huaJue ? chip("化绝", "bad") : null}</> : "—"}</td> : null}
                  </tr>
                );
              })}
            </tbody>
        </Table>
      );
    };
    const selected = Array.isArray(settings?.relatedCards) ? settings.relatedCards : null;
    const cards = RELATED_CARDS.filter(({ key }) => (!selected || selected.includes(key)) &&
      (key !== "bian" || (movingCount > 0 && settings?.biangua !== "movingOnly")));
    return (
      <div className="xy-liuyao-stack">
        <section className="xy-liuyao-stack" aria-label="本卦装卦">
          <SectionHeader title={result.gua?.name ? `本卦 · ${result.gua.name}` : "本卦装卦"} titleAs="h5" titleClassName="text-sm" />
          {renderTable(result, "六爻装卦表", true, false)}
        </section>
        {cards.length ? <InspectorSection title="关联卦" description="完整装卦 · 六亲皆按本卦宫">
          {cards.map(({ key, label }) => {
            const data = related[key];
            const complete = hasCompleteRelatedData(data, settings);
            const typ = typeof data?.palaceType?.palace === "string" && data.palaceType.palace.trim() &&
              typeof data.palaceType.type === "string" && data.palaceType.type.trim()
              ? `${data.palaceType.palace}宫·${data.palaceType.type}` : "";
            return <section key={key} aria-label={`${label}关联卦`} className="grid min-w-0 gap-1.5 pb-2">
              <SectionHeader title={complete ? `${label} · ${data.name}` : label} description={complete ? typ : undefined} />
              {complete ? renderTable(data, `${label}装卦表`, false, key === "bian" && !!settings?.bianguaSimplify) : <p role="status">{label}逐爻数据不完整，未显示。</p>}
            </section>;
          })}
        </InspectorSection> : null}

        <LiuYaoShenShaEx analysis={result} context={context} />

        {/* 动变 */}
        {dongBian && dongBian.movingCount > 0 && (
          <InspectorSection title="动变">
            <div>
              {dongBian.bianGua?.name ? `之卦「${dongBian.bianGua.name}」` : ""}
              {dongBian.guaFuYin ? chip("卦伏吟", "bad") : null}
              {dongBian.guaFanYin ? chip("卦反吟", "bad") : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(dongBian.moves || []).map((m: any) => (
                <span key={m.pos} className="rounded-md border border-xy-border px-1.5 py-0.5 text-xs">
                  {m.pos}爻 {m.ben?.zhi}{m.ben?.wuxing} → {m.bian?.zhi}{m.bian?.wuxing}
                  {m.jinShen ? chip("进神", "good") : null}
                  {m.tuiShen ? chip("退神", "bad") : null}
                  {m.fuYin ? chip("伏吟", "bad") : null}
                  {m.fanYin ? chip("反吟", "bad") : null}
                  {m.huiTou?.sheng ? chip("化回头生", "good") : null}
                  {m.huiTou?.ke ? chip("化回头克", "bad") : null}
                  {m.huiTou?.chong ? chip("化冲", "bad") : null}
                  {m.huiTou?.he ? chip("化合", "good") : null}
                  {m.huaKong ? chip("化空", "bad") : null}
                  {m.huaPo ? chip("化破", "bad") : null}
                  {m.huaMu ? chip("化墓", "bad") : null}
                  {m.huaJue ? chip("化绝", "bad") : null}
                </span>
              ))}
            </div>
            {Array.isArray(dongBian.blindEffects) && dongBian.blindEffects.length > 0 ? (
              <section aria-label="盲派变爻作用" style={{ marginTop: 8 }}>
                <strong>盲派 · 变爻作用本卦他爻</strong>
                {dongBian.blindEffects.map((effect: any, index: number) => (
                  <div key={`${effect.from}-${effect.to}-${index}`}>{`第${effect.from}爻(变)${effect.rel}第${effect.to}爻 ${effect.toLiuqin || ""}`}</div>
                ))}
              </section>
            ) : null}
          </InspectorSection>
        )}
      </div>
    );
  };

  const renderDuanJue = () => {
    const { analysis: result, cast, context } = shown;
    if (!shown.ok || !result) {
      return (
        <p role="status" className="xy-liuyao-reading-status">
          未起卦：先在上方选起卦方式并填齐输入，再来看断诀。
        </p>
      );
    }
    const opening = liuyaoOpeningInfo(result, context, settings);
    const riYue = readRiYue(result, context);
    return (
      <div className="xy-liuyao-stack">
        {riYue.status === "valid" ? (
          <section className="xy-liuyao-opening" aria-label="开局信息（三层环境）">
            <h5 className="m-0 font-semibold">开局信息（三层环境）</h5>
            <div className="xy-liuyao-environment">
              {[
                { tier: "太岁", sub: "一年之主", zhi: riYue.value.env.taiSui, poName: "岁破", po: riYue.value.env.suiPo },
                { tier: "月建", sub: "一月司令", zhi: riYue.value.env.yueJian, poName: "月破", po: riYue.value.env.yuePo, note: "最忌爻冲月建" },
                { tier: "日建", sub: "一日之君", zhi: riYue.value.env.riZhi, poName: "日破", po: riYue.value.env.riPo, note: "日下暗中之应" },
              ].map(tier => <div key={tier.tier}><span>{tier.tier} {tier.sub}</span> <b>{tier.zhi || "—"}</b> <span>{tier.poName} {tier.po || "—"}</span>{tier.note ? <small>{tier.note}</small> : null}</div>)}
            </div>
            {riYue.value.nayinDay ? <div>日辰纳音 {riYue.value.nayinDay.name}({riYue.value.nayinDay.wuxing})</div> : null}
            {opening.day ? <div role="region" aria-label="日干禄马生旺墓">日干禄马生旺墓（{opening.modeLabel}）：{opening.day}</div> : null}
            {opening.yong ? <div role="region" aria-label="用神禄马生旺墓">用神禄马生旺墓：{opening.yong}</div> : null}
            {result?.shiShen ? <div>世身（{result.shiShen.mode === "lichunfeng" ? "亥子起" : "子午起"}）：第{result.shiShen.pos}爻 {result.shiShen.zhi}{result.shiShen.wuxing}{result.shiShen.liuqin}</div> : null}
          </section>
        ) : null}
        <LiuYaoRiYue analysis={result} context={context} />
        <LiuYaoShenShaEx analysis={result} context={context} />
        <LiuYaoYueLiuShen analysis={result} settings={settings} />
        <LiuYaoShiKan analysis={result} context={context} settings={settings} cast={cast} />
        <LiuYaoDuanJue analysis={result} context={context} settings={settings} cast={cast} />
        {yingqi ? (
          <InspectorSection title="应期候选">
            <ul className="xy-liuyao-overview-list">
              {[...(Array.isArray(yingqi.rules) ? yingqi.rules : []), ...(Array.isArray(yingqi.byAsk) ? yingqi.byAsk : [])].map((rule: any, i: number) => (
                <li key={i} className="border-b border-xy-border pb-2 last:border-0">
                  <div className="text-xy-text">
                    <strong>{rule.rule}</strong>{Array.isArray(rule.targets) && rule.targets.length ? ` → ${rule.targets.join("、")}` : ""}
                  </div>
                  <p className="text-xy-text-muted">{`[${rule.scope || ""}·${rule.source || ""}]`}{rule.hint ? ` ${rule.hint}` : ""}</p>
                </li>
              ))}
            </ul>
          </InspectorSection>
        ) : null}
        <LiuYaoGuFa analysis={result} context={context} settings={settings} />
      </div>
    );
  };

  const renderPanel = (key: PanelTabKey) => {
    switch (key) {
      case "overview":
        return renderOverview();
      case "zhuang":
        return renderZhuang();
      case "duanjue":
        return renderDuanJue();
      case "zhanlei":
        return (
          <LiuYaoZhanLeiPanel
            analysis={analysis}
            currentGuaName={analysis?.guaName || analysis?.cast?.guaName || shown.cast?.guaName}
            castLines={(() => {
              const value = (analysis as any)?.gua?.value;
              if (Array.isArray(value) && value.length === 6) return value.map((v: any) => (v ? 1 : 0));
              const lines = shown.cast?.lines;
              return Array.isArray(lines) && lines.length === 6 ? lines.map((v: any) => (v ? 1 : 0)) : undefined;
            })()}
          />
        );
      case "ref":
        return <LiuYaoReferencePanel analysis={analysis} />;
      case "gua":
        return <LiuYaoGuaCiPanel entries={guaCi} />;
      default:
        return null;
    }
  };

  const canCastNumber = /^\d+$/.test(numberDraft.trim());
  const canCastCustom = upTrigram >= 0 && downTrigram >= 0;
  const applyCast = (prepare: () => Partial<LiuyaoCastFields>) => {
    setCastError("");
    try { changeCastInputs(prepare()); }
    catch (cause) { setCastError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const castNumber = (numberValue: string, numberMovingLine: number) => applyCast(() => ({
    castMode: "number", numberValue, numberMovingLine,
    numberRandomSeed: numberMovingLine === -2 && /^\d+$/.test(numberValue.trim()) ? randomInt(6) : null,
  }));
  const castCustom = (up: number, down: number, method: number) => applyCast(() => ({
    castMode: "custom", upTrigram: up, downTrigram: down, movingLine: method || -1,
    customRandomSeed: method === -2 ? randomInt(6) : null,
  }));
  const quickCast = (mode: "time" | "number" | "custom" | "yarrow") => {
    if (mode === "number") {
      if (canCastNumber) {
        setDirectNumberInput(false);
        castNumber(numberDraft, numberMethod);
      }
      return;
    }
    if (mode === "custom") {
      if (canCastCustom) castCustom(upTrigram, downTrigram, movingLine);
      return;
    }
    if (mode === "yarrow") {
      applyCast(() => ({ castMode: mode, yarrowRolls: Array.from({ length: 6 }, () => randomInt(16)).join(",") }));
      return;
    }
    applyCast(() => ({ castMode: mode }));
  };
  const chooseDirectCast = (mode: string) => {
    if (mode === "number") {
      setDirectNumberInput(true);
      castNumber(numberDraft, numberMethod);
    } else if (mode === "custom") {
      castCustom(upTrigram, downTrigram, movingLine);
    } else {
      changeCastInputs({ castMode: mode });
    }
  };
  const clearCast = () => {
    setNumberDraft("");
    setUpTrigram(-1);
    setDownTrigram(-1);
    changeCastInputs({ castMode: "empty", lines: "", moving: "", numberValue: "", upTrigram: -1, downTrigram: -1 });
  };
  const toggleRandom = () => randomCastRef.current?.toggleAll();

  return (
    <section className="technique-sub-panel xy-liuyao" aria-label="六爻纳甲真实排盘" data-layout={desktop ? "desktop" : "mobile"}>
      <TechniqueQuickFunctions kind="guazhan" label="易卦" save hasResult={computed.ok && !currentSettings.invalid && !randomRunning} actions={[
        { label: "时间卦", onClick: () => quickCast("time") },
        ...(!phone ? [{ id: "reroll", label: randomRunning ? "停止随机" : "再摇一卦", onClick: toggleRandom }] : []),
        { label: "数字卦", disabled: !canCastNumber, onClick: () => quickCast("number") },
        { label: "自定义", disabled: !canCastCustom, onClick: () => quickCast("custom") },
        { label: "蓍草起卦", onClick: () => quickCast("yarrow") },
      ]} />
      <ResponsiveWorkbench desktopColumns="standard" title="六爻"
        className="xy-liuyao-workspace"
        workspaceTestId="liuyao-workspace"
        workspaceLayout={desktop ? "desktop" : "mobile"}
        overlayClassName="xy-liuyao technique-sub-panel xy-liuyao-mobile-overlay"
        settingsOpen={mobileSettingsOpen}
        onSettingsOpenChange={setMobileSettingsOpen}
        desktopStageFirst
        stage={<div className="xy-liuyao-stage" data-testid="liuyao-stage" role="region" aria-label="六爻卦盘与动爻">
          {(castError || (!randomPreview && !computed.ok && castMode !== "empty")) && (
            <p role="alert" className="xy-liuyao-alert">
              {castError || computed.error || "六爻计算失败"}
            </p>
          )}
          <LiuYaoHexagramBoard
            ok={shown.ok}
            analysis={analysis}
            cast={shown.cast}
            nongli={shown.nongli}
            emptyReason={shown.error}
            preview={randomPreview}
            action={phone ? <ShadcnButton type="button" size="sm" variant={randomRunning ? "default" : "outline"}
              onClick={toggleRandom}>
              {typeof randomTarget === "number" ? `停止${LIUYAO_LINE_NAMES[randomTarget]}爻` : randomRunning ? "停止随机" : "再摇一卦"}
            </ShadcnButton> : undefined}
          />
        </div>}

        details={phone || desktop ? <Tabs unstyled value={panelTab}
          onValueChange={value => { if (typeof value === "string") selectTab(value as PanelTabKey); }}
          render={desktop ? <aside /> : undefined} className="xy-liuyao-deck xy-liuyao-deck--tabs"
          data-testid="liuyao-deck" data-workbench-inspector={desktop ? "pane" : undefined} aria-label="六爻信息甲板">
          <div className="xy-liuyao-deck-nav">
            <TabsList activateOnFocus onKeyDownCapture={navigateTabs} className="xy-liuyao-tabs w-full" aria-label="六爻页签">
              {PANEL_TABS.map(t => <TabsTrigger key={t.key} value={t.key} className="xy-liuyao-tab">{t.label}</TabsTrigger>)}
            </TabsList>
          </div>
          <div className="xy-liuyao-panel-stack" ref={panelStack}>
            {PANEL_TABS.map(t => <TabsContent keepMounted key={t.key} value={t.key}
              unstyled data-testid={panelTab === t.key ? `liuyao-panel-${t.key}` : undefined}
              className="xy-liuyao-panel">
              {panelTab === t.key && <div className="xy-liuyao-panel-body">{renderPanel(t.key)}</div>}
            </TabsContent>)}
          </div>
        </Tabs> : <aside className="xy-liuyao-deck" data-testid="liuyao-deck" data-workbench-inspector="pane" aria-label="六爻信息甲板">
          <nav className="xy-liuyao-tabs xy-has-tab-indicator" aria-label="六爻分区导航">
            {PANEL_TABS.map((t) => {
              const on = panelTab === t.key;
              return (
                <ShadcnButton variant="ghost"
                  key={t.key}
                  type="button"
                  aria-current={on ? "location" : undefined}
                  aria-controls={`${panelId}-liuyao-panel-${t.key}`}
                  onClick={() => selectTab(t.key)}
                  className="xy-liuyao-tab"
                >
                  {t.label}
                </ShadcnButton>
              );
            })}
            <LiquidTabIndicator />
          </nav>

          <div className="xy-liuyao-panel-stack">
            {PANEL_TABS.map((t) => (
              <section
                key={t.key}
                id={`${panelId}-liuyao-panel-${t.key}`}
                aria-labelledby={`${panelId}-liuyao-heading-${t.key}`}
                data-active={panelTab === t.key}
                data-testid={`liuyao-panel-${t.key}`}
                className="xy-liuyao-panel xy-liuyao-card"
              >
                <h4 id={`${panelId}-liuyao-heading-${t.key}`} className="xy-liuyao-panel-title">{t.label}</h4>
                <div className="xy-liuyao-panel-body">{renderPanel(t.key)}</div>
              </section>
            ))}
          </div>
        </aside>}

        settings={<aside data-workbench-settings="" className="xy-liuyao-rail" data-testid="liuyao-rail" aria-label="六爻起卦与参数">
          <LiuYaoRailSection title="时间与地点" defaultOpen>
            <LiuYaoTimePlace value={current.draft} onChange={changeTimePlace} heading={null} className="xy-liuyao-time-place" />
            <XQSelect label="求测人性别" value={gender}
              options={GENDER_OPTIONS}
              onChange={value => {
                setGender(value);
                publishWorkspace(updatedWorkspaceParams(current.draft, castInputs, current.frozen, current.edited, undefined, value));
              }} />
          </LiuYaoRailSection>
          <LiuYaoHexagramPicker index={shown.ok ? shown.cast?.guaIndex ?? null : null}
            moving={previewMoving ?? (computed.ok ? computed.cast?.moving ?? [] : [])} rolling={randomRunning}
            onPick={lines => castManualDraft({ lines, moving: [] })} onToggle={toggleMovingLine} onClear={clearCast} />
          <LiuYaoRailSection title="快捷起卦" defaultOpen>
            <LiuYaoRandomCastPad
              ref={randomCastRef} onPreviewChange={setRandomPreview}
              key={`random:${sourceKey}`}
              cast={computed.ok && computed.cast ? { lines: computed.cast.lines, moving: computed.cast.moving } : null}
              castMode={castMode}
              castSignature={castSignature}
              timeSignature={JSON.stringify(current.draft)}
              randomAlgo={settings?.randomAlgo === "yarrow" ? "yarrow" : "coins"}
              randomConfirm={!!settings?.randomConfirm}
              onCast={castManualDraft}
              onTime={() => quickCast("time")}
              onYarrow={() => quickCast("yarrow")}
            />
          </LiuYaoRailSection>
          <LiuYaoRailSection title="数字起卦" defaultOpen={castMode === "number"}>
            <label className="pd-tool-group">
              <span className="pd-label">报数</span>
              <ShadcnInput aria-label="六爻报数" value={numberDraft} inputMode="numeric"
                onChange={event => {
                  const value = event.target.value;
                  setNumberDraft(value);
                  // Keep live editing for cases opened through the legacy direct-input mode.
                  if (castMode === "number" && directNumberInput) {
                    if (castInputs.numberMovingLine === undefined) changeCastInputs({ numberValue: value });
                    else castNumber(value, numberMethod);
                  }
                }}
                onKeyDown={event => { if (event.key === "Enter") quickCast("number"); }} placeholder="如 123456" />
            </label>
            <LiuYaoMovingSelect number value={numberMethod} onChange={value => {
              setNumberMethod(value);
              setDirectNumberInput(false);
              if (value < 0) liuyaoMovingPreferences.save({ number: value });
              if (canCastNumber) castNumber(numberDraft, value);
            }} />
            <ShadcnButton type="button" size="sm" disabled={!canCastNumber}
              onClick={() => quickCast("number")}>数字起卦</ShadcnButton>
          </LiuYaoRailSection>
          <LiuYaoRailSection title="自定义起卦" defaultOpen={castMode === "custom"}>
            <div className="xy-liuyao-trigrams">
              <LiuYaoTrigramSelect label="上卦" value={upTrigram} onChange={value => {
                setUpTrigram(value);
                if (value >= 0 && downTrigram >= 0) castCustom(value, downTrigram, movingLine);
              }} />
              <LiuYaoTrigramSelect label="下卦" value={downTrigram} onChange={value => {
                setDownTrigram(value);
                if (upTrigram >= 0 && value >= 0) castCustom(upTrigram, value, movingLine);
              }} />
            </div>
            <LiuYaoMovingSelect value={movingLine} onChange={value => {
              setMovingLine(value);
              if (value < 0) liuyaoMovingPreferences.save({ custom: value });
              if (canCastCustom) castCustom(upTrigram, downTrigram, value);
            }} />
            <div className="xy-liuyao-cast-row">
              <ShadcnButton type="button" size="sm" disabled={!canCastCustom}
                onClick={() => quickCast("custom")}>自定义起卦</ShadcnButton>
              {movingLine === -2 && <ShadcnButton type="button" size="sm" variant="outline" disabled={!canCastCustom}
                onClick={() => quickCast("custom")}>重新取随机数</ShadcnButton>}
            </div>
          </LiuYaoRailSection>
          <LiuYaoRailSection title="摇卦录入" defaultOpen={castMode === "coins"}>
            <LiuYaoCoinCastPad
              key={sourceKey}
              value={coinsText}
              coinFace={settings?.coinFace === "alt" ? "alt" : "standard"}
              defaultYaoState={settings?.defaultYaoState === "shaoyin" ? "shaoyin" : "shaoyang"}
              onCast={({ coinFaces }) => castCoinDraft(coinFaces)}
            />
          </LiuYaoRailSection>
          <LiuYaoRailSection title="更多起卦方式">
            <LiuYaoMoreCastPad
              key={`more:${sourceKey}`}
              defaultYaoState={settings?.defaultYaoState === "shaoyin" ? "shaoyin" : "shaoyang"}
              onCast={castManualDraft}
            />
          </LiuYaoRailSection>
          <LiuYaoRailSection title="直接输入" defaultOpen={castMode === "manual" || castMode === "yarrow"}>
            <div className="pd-tool-group">
              <span className="pd-label">起卦方式</span>
              <LiuYaoSelect aria-label="六爻起卦方式" value={castMode} onChange={chooseDirectCast}>
                {LIUYAO_CAST_MODES.map(mode => <option key={mode.value} value={mode.value}>{mode.label}</option>)}
                <option value="empty" disabled>请选择起卦方式</option>
              </LiuYaoSelect>
            </div>
            {castMode === "coins" && <label className="pd-tool-group">
              <span className="pd-label">铜钱序列（1 为背，0 为字，初爻在前）</span>
              <ShadcnInput aria-label="六爻铜钱背面" value={coinsText}
                onChange={event => changeCastInputs({ coinFaces: event.target.value })} placeholder="111,001,100,110,100,000" />
            </label>}
            {castMode === "yarrow" && <label className="pd-tool-group">
              <span className="pd-label">蓍草余数（6 次，每次 0–15）</span>
              <ShadcnInput aria-label="六爻蓍草余数" value={yarrowText}
                onChange={event => changeCastInputs({ yarrowRolls: event.target.value })} placeholder="1,4,8,13,2,7" />
            </label>}
            {castMode === "manual" && <>
              <label className="pd-tool-group">
                <span className="pd-label">六爻线值（初至上，1 阳 0 阴）</span>
                <ShadcnInput aria-label="六爻线值" value={linesText}
                  onChange={event => changeCastInputs({ lines: event.target.value })} placeholder="1,0,1,0,1,0" />
              </label>
              <label className="pd-tool-group">
                <span className="pd-label">动爻</span>
                <ShadcnInput aria-label="六爻动爻列表" value={movingText}
                  onChange={event => changeCastInputs({ moving: event.target.value })} placeholder="1,6" />
              </label>
            </>}
          </LiuYaoRailSection>

          <details
            className="xy-liuyao-card xy-liuyao-settings xy-workbench-section"
            data-testid="liuyao-settings-fold"
            open={settingsOpen}
            onToggle={(event) => setSettingsOpen((event.currentTarget as HTMLDetailsElement).open)}
          >
            <summary className="xy-liuyao-settings-summary">
              <span>流派与设置</span>
              <span className="xy-liuyao-settings-hint">神煞 · 用神 · 口径</span>
            </summary>
            <div className="xy-liuyao-rule-content">
            <fieldset className="xy-liuyao-rule-grid">
              <legend>流派与用神</legend>
              <div className="pd-tool-group xy-liuyao-rule-wide">
                <span className="pd-label">流派预设</span>
                <LiuYaoSelect
                  aria-label="六爻流派预设"
                  value={settings?.school || "default"}
                  onChange={(nextValue) => { const preset = nextValue; setSettingsByUser(previous => applyPreset(preset, previous)); }}
                >
                  {schoolOptions.map((o: any) => (
                    <option key={o.value} value={o.value} disabled={o.value === "custom"}>
                      {o.label}
                    </option>
                  ))}
                </LiuYaoSelect>
              </div>
              <div className="pd-tool-group">
                <span className="pd-label">占测事项</span>
                <LiuYaoSelect aria-label="六爻占测事项" searchable searchPlaceholder="搜索占测事项" value={settings?.askType || "self"} onChange={(nextValue) => setOption("askType", nextValue)}>
                  {YONGSHEN_CATEGORIES.map((c: any) => <option key={c.key} value={c.key}>{c.label}</option>)}
                </LiuYaoSelect>
              </div>
              <div className="pd-tool-group">
                <span className="pd-label">用神（手选）</span>
                <LiuYaoSelect aria-label="六爻用神手选" value={settings?.yongOverride || ""} onChange={(nextValue) => setOption("yongOverride", nextValue)}>
                  <option value="">自动（跟占测事项）</option>
                  {YONG_MANUAL_OPTIONS.map((name) => <option key={name} value={name}>{name}</option>)}
                </LiuYaoSelect>
              </div>
              <div className="pd-tool-group">
                <span className="pd-label">本命（年支）</span>
                <LiuYaoSelect aria-label="六爻本命年支" value={settings?.benming || ""} onChange={(nextValue) => setOption("benming", nextValue)}>
                  <option value="">不用</option>
                  {(DIZHI as string[]).map((zhi) => <option key={zhi} value={zhi}>{zhi}</option>)}
                </LiuYaoSelect>
              </div>
            </fieldset>
            <fieldset className="xy-liuyao-rule-grid">
              <legend>判读规则</legend>
              <div className="pd-tool-group">
                <span className="pd-label">变爻范围</span>
                <LiuYaoSelect aria-label="六爻变爻范围" value={settings?.bianyaoScope || "traditional"} onChange={(nextValue) => setOption("bianyaoScope", nextValue)}>
                  <option value="traditional">传统（回头本位）</option>
                  <option value="blind">盲派（作用他爻）</option>
                </LiuYaoSelect>
              </div>
              <div className="pd-tool-group">
                <span className="pd-label">土长生</span>
                <LiuYaoSelect aria-label="六爻土长生口径" value={settings?.tuChangsheng || "water"} onChange={(nextValue) => setOption("tuChangsheng", nextValue)}>
                  <option value="water">水土同宫（申）</option>
                  <option value="fire">火土同宫（寅）</option>
                  <option value="off">不标</option>
                </LiuYaoSelect>
              </div>
              <div className="pd-tool-group">
                <span className="pd-label">长生用法</span>
                <LiuYaoSelect aria-label="六爻长生用法" value={settings?.changshengUse || "full12"} disabled={settings?.tuChangsheng === "off"} title={settings?.tuChangsheng === "off" ? "不标长生时，此项无可作用对象" : undefined} onChange={(nextValue) => setOption("changshengUse", nextValue)}>
                  <option value="full12">十二宫全用</option>
                  <option value="four">只取生旺墓绝</option>
                </LiuYaoSelect>
              </div>
              <div className="pd-tool-group">
                <span className="pd-label">天时占法</span>
                <LiuYaoSelect aria-label="六爻天时占法" value={settings?.tianshiSchool || "fumu"} onChange={(nextValue) => setOption("tianshiSchool", nextValue)}>
                  <option value="fumu">通行（父母雨子孙晴）</option>
                  <option value="ancient">古法多套（五家分列）</option>
                </LiuYaoSelect>
              </div>
              <div className="pd-tool-group">
                <span className="pd-label">生旺墓阴阳</span>
                <LiuYaoSelect aria-label="六爻生旺墓阴阳" value={settings?.changshengYinYang || "ziping"} disabled={settings?.tuChangsheng === "off"} title={settings?.tuChangsheng === "off" ? "不标长生时，此项无可作用对象" : undefined} onChange={(nextValue) => setOption("changshengYinYang", nextValue)}>
                  <option value="ziping">分阴阳</option>
                  <option value="classic">古法不分</option>
                </LiuYaoSelect>
              </div>
              <div className="pd-tool-group">
                <span className="pd-label">飞伏</span>
                <LiuYaoSelect aria-label="六爻飞伏口径" value={settings?.fushen || "missing"} onChange={(nextValue) => setOption("fushen", nextValue)}>
                  <option value="missing">仅缺用神取</option>
                  <option value="all">逐爻全标</option>
                </LiuYaoSelect>
              </div>
              <div className="pd-tool-group">
                <span className="pd-label">月破</span>
                <LiuYaoSelect aria-label="六爻月破口径" value={settings?.yuepoMode || "inMonth"} onChange={(nextValue) => setOption("yuepoMode", nextValue)}>
                  <option value="inMonth">当月有效</option>
                  <option value="always">不论出月</option>
                </LiuYaoSelect>
              </div>
              <div className="pd-tool-group">
                <span className="pd-label">世身</span>
                <LiuYaoSelect aria-label="六爻世身口径" value={settings?.shishen || "off"} onChange={(nextValue) => setOption("shishen", nextValue)}>
                  <option value="off">不用</option>
                  <option value="standard">子午持世身居初</option>
                  <option value="lichunfeng">亥子持世身居初</option>
                </LiuYaoSelect>
              </div>
              <div className="pd-tool-group">
                <span className="pd-label">贵人歌诀</span>
                <LiuYaoSelect aria-label="六爻贵人歌诀" value={settings?.guirenFa || "standard"} onChange={(nextValue) => setOption("guirenFa", nextValue)}>
                  <option value="standard">甲戊庚牛羊（庚丑未）</option>
                  <option value="geng_ma_hu">庚辛逢马虎（庚寅午）</option>
                </LiuYaoSelect>
              </div>
              <div className="pd-tool-group xy-liuyao-rule-wide">
                <span className="pd-label">进退神土路</span>
                <LiuYaoSelect aria-label="六爻进退神土路" value={settings?.jinTuiTu || "chain"} disabled
                  title="纳甲动变无戌与丑互变，两种取法在实卦中的结果相同。">
                  <option value="chain">丑辰未戌连环</option>
                  <option value="break">戌丑断开</option>
                </LiuYaoSelect>
              </div>
            </fieldset>
            <fieldset className="xy-liuyao-rule-grid">
              <legend>起卦与盘面</legend>
              <div className="pd-tool-group">
                <span className="pd-label">字背口径</span>
                <LiuYaoSelect aria-label="六爻字背口径" value={settings?.coinFace || "standard"} onChange={(nextValue) => setOption("coinFace", nextValue)}>
                  <option value="standard">背为阳（火珠林系）</option>
                  <option value="alt">字为阳（卜筮正宗系）</option>
                </LiuYaoSelect>
              </div>
              <div className="pd-tool-group">
                <span className="pd-label">随机概率源</span>
                <LiuYaoSelect aria-label="六爻随机概率源" value={settings?.randomAlgo || "coins"} onChange={(nextValue) => setOption("randomAlgo", nextValue)}>
                  <option value="coins">三钱（动爻各 1/8）</option>
                  <option value="yarrow">大衍蓍草（老阳 3/16、老阴 1/16）</option>
                </LiuYaoSelect>
              </div>
              <div className="pd-tool-group">
                <span className="pd-label">录入默认爻</span>
                <LiuYaoSelect aria-label="六爻录入默认爻" value={settings?.defaultYaoState || "shaoyang"} onChange={(nextValue) => setOption("defaultYaoState", nextValue)}>
                  <option value="shaoyang">少阳</option>
                  <option value="shaoyin">少阴</option>
                </LiuYaoSelect>
              </div>
              <div className="pd-tool-group">
                <span className="pd-label">变卦装法</span>
                <LiuYaoSelect aria-label="六爻变卦装法" value={settings?.biangua || "full"} onChange={(nextValue) => setOption("biangua", nextValue)}>
                  <option value="full">完整之卦</option><option value="movingOnly">仅显变爻</option>
                </LiuYaoSelect>
              </div>
              <div className="pd-tool-group">
                <span className="pd-label">书写方向</span>
                <LiuYaoSelect aria-label="六爻书写方向" value={settings?.writeDir || "bottomUp"} onChange={(nextValue) => setOption("writeDir", nextValue)}>
                  <option value="bottomUp">上爻在上</option>
                  <option value="topDown">初爻在上</option>
                </LiuYaoSelect>
              </div>
              <div className="pd-tool-group">
                <span className="pd-label">盘顶信息对齐</span>
                <LiuYaoSelect aria-label="六爻盘顶信息对齐" value={settings?.titleAlign || "center"} onChange={(nextValue) => setOption("titleAlign", nextValue)}>
                  <option value="center">居中</option>
                  <option value="right">靠右</option>
                </LiuYaoSelect>
              </div>
              <div className="pd-tool-group">
                <span className="pd-label">定年界线</span>
                <LiuYaoSelect aria-label="六爻定年界线" value={settings?.yearBoundary || "lichun"} onChange={(nextValue) => setOption("yearBoundary", nextValue)}>
                  <option value="lichun">立春</option>
                  <option value="lunar">正月初一</option>
                </LiuYaoSelect>
              </div>
            </fieldset>
            <fieldset className="xy-liuyao-checks">
              <legend>显示项目</legend>
              <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻之卦简显" checked={!!settings?.bianguaSimplify} disabled={!computed.ok || !hasSettledMoving || settings?.biangua === "movingOnly"} onCheckedChange={(checked) => setOption("bianguaSimplify", checked)} /> 之卦简显</label>
              <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻显示六神" checked={!!settings?.sixGods} onCheckedChange={(checked) => setOption("sixGods", checked)} /> 六神</label>
              <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻月建六神" checked={!!settings?.yueLiushen} onCheckedChange={(checked) => setOption("yueLiushen", checked)} /> 月建六神</label>
              <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻启用神煞" checked={!!settings?.shensha?.on} onCheckedChange={(checked) => setOption("shensha", { on: checked })} /> 神煞</label>
              <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻卦身" checked={!!settings?.guashen} onCheckedChange={(checked) => setOption("guashen", checked)} /> 卦身</label>
              <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻旺衰列" checked={settings?.wangShuaiCol !== false} onCheckedChange={(checked) => setOption("wangShuaiCol", checked)} /> 旺衰列</label>
              <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻悬停提示" checked={settings?.showTips !== false} onCheckedChange={(checked) => setOption("showTips", checked)} /> 悬停提示</label>
              <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻余气" checked={!!settings?.yuqi} onCheckedChange={(checked) => setOption("yuqi", checked)} /> 余气</label>
              <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻断诀" checked={!!settings?.doctrine} onCheckedChange={(checked) => setOption("doctrine", checked)} /> 断诀</label>
              <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻应期" checked={!!settings?.yingqi} onCheckedChange={(checked) => setOption("yingqi", checked)} /> 应期</label>
              <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻改爻快捷键" checked={!!settings?.yaoHotkeys} onCheckedChange={(checked) => setOption("yaoHotkeys", checked)} /> 改爻快捷键（1–6）</label>
              <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻古法进阶" checked={!!settings?.gufa} onCheckedChange={(checked) => setOption("gufa", checked)} /> 古法进阶</label>
              <label className="pd-checkbox-wrap"><Checkbox aria-label="六爻随机前确认" checked={!!settings?.randomConfirm} onCheckedChange={(checked) => setOption("randomConfirm", checked)} /> 随机前确认</label>
            </fieldset>
            <fieldset className="xy-liuyao-checks" aria-label="六爻关联卦">
              <legend>关联卦</legend>
              {RELATED_CARDS.map(({ key, label }) => <label key={key} className="pd-checkbox-wrap">
                <Checkbox aria-label={`六爻关联${label}`} checked={!Array.isArray(settings?.relatedCards) || settings.relatedCards.includes(key)}
                  disabled={key === "bian" && (!computed.ok || !hasSettledMoving || settings?.biangua === "movingOnly")}
                  onCheckedChange={(checked) => setRelatedMember(key, checked)} /> {label}
              </label>)}
            </fieldset>
            <div className="xy-liuyao-shensha-entry">
              <ShadcnButton ref={shenshaButtonRef} type="button" variant="outline" size="sm" onClick={() => setShenshaForSource(sourceKey)}>神煞选项…</ShadcnButton>
              <span>基础 · {settings.shensha?.on ? `已选 ${settings.shensha.set?.length ?? 0}` : "关"} / 扩展 · {settings.shenshaEx?.on ? "开" : "关"}</span>
            </div>
            <ShadcnButton ref={resetButtonRef} type="button" variant="outline" size="sm" className="justify-self-start"
              onClick={() => setResetForSource(sourceKey)}>恢复默认设置</ShadcnButton>
            </div>
          </details>
          <div className="xy-liuyao-export-actions">
            <ShadcnButton
              type="button"
              variant="outline"
              size="sm"
              onClick={exportResult}
              disabled={!canExport}
              aria-label="导出六爻结果（TXT）"
              title={randomRunning ? "随机停止后可导出" : canExport ? "导出当前真实六爻结果为 TXT" : "未取数：当前无六爻结果可导出"}
            >
              导出结果（TXT）
            </ShadcnButton>
            <span className="xy-liuyao-export-status" data-testid="liuyao-export-status" role="status">
              {randomRunning ? "随机停止后可导出" : exportStatus || (canExport ? "" : "未取数，暂不可导出")}
            </span>
            <span
              className="xy-liuyao-export-status min-w-0 basis-full"
              data-testid="liuyao-gt-status"
              data-tone={gtStatus.tone}
              role="status"
            >
              结构化结果：{gtStatus.text}
            </span>
          </div>
        </aside>}
      />
      <LiuYaoShenShaOptions
        open={shenshaForSource === sourceKey}
        settings={settings}
        onClose={() => setShenshaForSource(null)}
        finalFocus={() => shenshaButtonRef.current}
        setOption={setOption}
        setMember={setShenShaMember}
      />
      <XQModal
        open={resetForSource === sourceKey}
        title="恢复默认断卦设置？"
        okText="恢复默认"
        cancelText="取消"
        onClose={() => setResetForSource(null)}
        finalFocus={() => resetButtonRef.current}
        onOk={() => {
          if (resetForSource !== sourceKey) return;
          setSettingsByUser(() => liuyaoSchoolsModule.normalizeLiuyaoSettings(null));
          setResetForSource(null);
        }}
      >
        全部断卦设置将重置为出厂默认：流派、取法、神煞、显示与起卦习惯，以及占测事项、用神手选和本命年支。当前卦象不变。
      </XQModal>
    </section>
  );
}
