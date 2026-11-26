import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { buildZeriRowExplainLines } from "../../platform/zeri/zeriExplainText.js";
import { auditTreeAgainstRegistry } from "../../platform/zeri/conditionTypes.js";
import { finishZeriSavedSearch, freezeZeriSavedSearch, type ZeriSavedSearch, type ZeriSavedSearchCapture,
  type ZeriSavedSearchRange } from "../../platform/zeri/zeriCase";
import { ZERI_C, ZeriButton, ZeriInput, ZeriTab } from "./zeriUi";
import { Tabs, TabsContent, TabsList } from "../../components/ui/tabs";
import { compileUiTree, filterEnabled, type ZeriConditionRegistry, type ZeriUiNode } from "./zeriRegistries";
import { zeriPreviewTime, type ZeriAdoptPayload } from "./zeriPanelBits";
import { CityPickerModal } from "../../components/CityPickerModal";
import { IsoDateTimeField } from "../../components/time/IsoDateTimeField";

/**
 * 择日「找局工作台」（移动端等价物；原版 QimenZeriWorkbench 等十分册工作台）。
 *
 * 真实值纪律：扫描/判读只走各分册随包引擎（runScan/explainAt 由面板注入同一引擎函数），
 * 本组件零判据、零示例行；空结果/失败/条件编译不通过一律显式上屏。
 *
 * 冻结纪律（原版同律）：点「找局」瞬间冻结 cfg/geo/options/编译树/UI 树（frozenRef），
 * 结果行起盘预览与「详情▼」判读恒用冻结值；此后改动输入只标「上一次找局」警示。
 *
 * 结果行两档动作（与宿主契约一致）：
 *  · 点击时刻 = **本面板内**按该时刻起盘预览（onPreviewMoment 回面板覆盖预览态）；
 *  · 「采用」= 把该行冻结的日期/时刻/时区/经纬度写回宿主（onAdoptMoment → ZeriBoard →
 *    ModuleResults.onRecalculate → 既有标准链路）。写回只换时空事实，不重算扫描、不复用判读结果；
 *    宿主时刻更新后按自己的标准链路重开该时刻（原版 onPickInterval/applyExternalPlot 同义）。
 *
 * 方案库：直接用原版 schemeStore.makeSchemeStore 实例（storageKey/exportFormat/mismatchMsg
 * 逐字取原版，见 platform/zeri/schemeStore.js），本组件只做 UI（保存/列表/载入/改名/删除/
 * 导出 JSON/导入/历史），存储与导入格式校验力全在该模块内。
 */

export type ZeriScanCfg = ZeriSavedSearchRange;

export interface ZeriSearchArchiveControls {
  initialSavedSearch?: ZeriSavedSearch | null;
  onSavedSearchChange?: (capture: ZeriSavedSearchCapture) => void;
}

export interface ZeriScanGeo {
  lat?: string;
  lon?: string;
  /** 星阙起始地点的度分与地图坐标分别用于起盘、地点显示。 */
  lonDms?: string;
  pos?: string;
  zone?: string;
}

export interface ZeriScanRow {
  start: string;
  end: string;
  pick?: string;
  pickEnd?: string;
  durationMin?: number;
  days?: number;
  [key: string]: unknown;
}

export interface ZeriScanFrozen {
  cfg: ZeriScanCfg;
  geo: ZeriScanGeo;
  options: Record<string, unknown>;
  /** 编译产物（原版 compile 函数输出；扫描/判读消费形）。 */
  tree: unknown;
  /** 冻结 UI 树（详情判读「设定」列配对用；活树增删后按序配对会错位——原版实抓）。 */
  uiTree: ZeriUiNode;
  /** 冻结指纹（cfg+geo+options+uiTree），驱动 resultsStale。 */
  uiJson: string;
}

export interface ZeriScanSchemeRecord {
  id?: string;
  name: string;
  savedAt?: string;
  config?: {
    cfg?: ZeriScanCfg;
    geo?: ZeriScanGeo | null;
    options?: Record<string, unknown> | null;
    natal?: unknown;
    natalInput?: unknown;
  };
  tree?: ZeriUiNode;
}

export interface ZeriSchemeStore {
  listSchemes: () => ZeriScanSchemeRecord[];
  saveScheme: (name: string, config: unknown, tree: unknown) => { ok: boolean; id?: string; msg?: string };
  deleteScheme: (id: string) => void;
  renameScheme: (id: string, name: string) => { ok: boolean; msg?: string };
  exportSchemes: (ids?: string[]) => string;
  importSchemes: (text: string) => { ok: boolean; added: number; msg: string };
  pushHistory: (config: unknown, tree: unknown) => void;
  listHistory: () => Array<{ at?: string; config?: any; tree?: any }>;
}

export interface ZeriScanWorkbenchProps extends ZeriSearchArchiveControls {
  /** 技法名（分册标题/方案文件名的技法段）。 */
  label: string;
  registry: ZeriConditionRegistry;
  /** 面板条件 UI 树（活树；找局瞬间编译 + 冻结副本）。 */
  uiTree: ZeriUiNode;
  /** 面板参数（活值；找局瞬间冻结）。 */
  options: Record<string, unknown>;
  /** 分册参数控件（与面板同一状态）；缺省显示 optionsSummary 摘要。 */
  paramsSlot?: ReactNode;
  /** 参数摘要（无 paramsSlot 时的只读显示）。 */
  optionsSummary?: string[];
  /** 缺省地点（面板传宿主 chart.params 归一值）。 */
  defaultGeo?: ZeriScanGeo;
  /** 时区（geoParams.zone；面板 ctx 优先）。 */
  zone?: string;
  /** 步长口径：hourly=逐时辰（引擎 1 小时采样+分钟级边界分解）；daily=逐日（黄历）。 */
  step?: "hourly" | "daily";
  /** 天星参考找局没有快捷范围；其他工作台依采样粒度提供对应预设。 */
  presetProfile?: "standard" | "huangli" | "none";
  /** 需要经纬度输入（黄历日粒度=false）。 */
  needsGeo?: boolean;
  /** 时间范围种子日期（宿主 dateStr；缺省今日）。 */
  seedDate?: string;
  /** Inclusive number of days in the initial window. */
  initialSpanDays?: number;
  /** Compact search dialog, including its own location picker. */
  compact?: boolean;
  /** 扫描引擎入口（各分册 scanEngine；参数形 { cfg, geoParams, options, tree, onProgress, signal }）。 */
  runScan: (args: any) => Promise<{ intervals?: ZeriScanRow[]; truncated?: boolean } | any>;
  /** 单时刻判读（各分册 explainAt；「详情▼」用）。 */
  explainAt?: (args: any) => any;
  /** 结果表徽章列（分册行附加列：局/柱/课体/…）。 */
  badgeColumns?: Array<{ label: string; pick: (row: ZeriScanRow) => string }>;
  /** 时长列文本（缺省按 durationMin 分/小时；黄历传天数）。 */
  durationOf?: (row: ZeriScanRow) => string;
  /** 原版 schemeStore 实例（storageKey/exportFormat/mismatchMsg 逐字取原版）。 */
  schemeStore: ZeriSchemeStore;
  /** 导出文件名前缀（如「奇门择日方案」）。 */
  schemeFileLabel: string;
  /** 结果行预览同时传入当次扫描的冻结参数；空时刻表示返回宿主。 */
  onPreviewMoment?: (moment: string, frozen?: ZeriScanFrozen) => void;
  /** 单独的行预览入口，适用于有专用预览内容的分册。 */
  rowPreview?: { label: string; render: (row: ZeriScanRow) => ReactNode };
  /**
   * 「采用此结果」= 写回宿主时空事实（日期/时刻/时区/冻结经纬度）。
   * 缺省（面板直测/无宿主）不渲染按钮；不传任何扫描判读结果。
   */
  onAdoptMoment?: (payload: ZeriAdoptPayload, frozen?: ZeriScanFrozen) => void;
  /** 载入方案回灌面板参数（cfg/geo 由本组件生效；options 交面板 setOptions）。 */
  onLoadScheme?: (rec: ZeriScanSchemeRecord) => void;
  /** 载入方案回写面板条件树。 */
  onTreeChange?: (tree: ZeriUiNode) => void;
  /** AI 快照附加段构建（各分册 buildXxxZeriSnapshotExtra；冻结值入参）。 */
  snapshotBuilder?: (frozen: ZeriScanFrozen & { results: ZeriScanRow[]; truncated: boolean; explainAt: (row: ZeriScanRow) => any }) => string;
  /** 快照附加段上抛（面板拼进 zeri.scan；无扫描结果时回 null）。 */
  onSnapshotText?: (text: string | null) => void;
}

const ZONE_FALLBACK = "+08:00";
const BEIJING_SCAN_GEO: ZeriScanGeo = { lat: "39.9", lon: "116.46", lonDms: "116e28", pos: "北京", zone: ZONE_FALLBACK };

function schemeConfigOf(cfg: ZeriScanCfg, geo: ZeriScanGeo, options: Record<string, unknown>) {
  if (!("_natalInput" in options)) return { cfg, geo, options };
  // Reference schemes store birth information next to the scan options.
  const { _natal, _natalInput, ...scanOptions } = options;
  return { cfg, geo, options: scanOptions, natal: _natal ?? null, natalInput: _natalInput ?? null };
}
const DEFAULT_STEP_HINT =
  "逐时辰：引擎 1 小时采样 + 分钟级边界分解；跨度上限 1830 天，命中上限 1000 条";
const DAILY_STEP_HINT = "逐日：每采样日判定一次；跨度上限 1830 天，命中上限 1000 条";

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function addDays(dateStr: string, days: number): string {
  const m = /^(\d{1,4})-(\d{1,2})-(\d{1,2})$/.exec(dateStr || "");
  if (!m) return dateStr;
  const d = new Date(0);
  d.setUTCFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  d.setUTCDate(d.getUTCDate() + (days - 1));
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function defaultZeriSearchRange(seedDate?: string, inclusiveDays = 1): ZeriScanCfg {
  const startDate = seedDate || todayStr();
  return { startDate, startTime: "00:00", endDate: addDays(startDate, inclusiveDays), endTime: "23:59" };
}

export function geoParamsOf(geo: ZeriScanGeo, zone: string) {
  const num = (v: unknown) => {
    if (v === undefined || v === null || `${v}`.trim() === "") return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  };
  const lat = num(geo.lat);
  const lon = num(geo.lon);
  return {
    zone: geo.zone || zone || ZONE_FALLBACK,
    lat, lon: geo.lonDms || lon, gpsLat: lat, gpsLon: lon,
    pos: geo.pos || "",
    ad: 1, gender: 1,
  };
}

export function zeriScanAdoptPayload(moment: string, geo: ZeriScanGeo, zone = ""): ZeriAdoptPayload | null {
  const parsed = zeriPreviewTime(moment);
  if (!parsed) return null;
  const point = geoParamsOf(geo, zone);
  return {
    moment, ...parsed, zone: point.zone,
    ...(point.gpsLat !== undefined ? { latitude: point.gpsLat } : {}),
    ...(point.gpsLon !== undefined ? { longitude: point.gpsLon } : {}),
    ...(geo.lonDms ? { lonDms: geo.lonDms } : {}),
    ...(point.pos ? { pos: point.pos } : {}),
  };
}

// 表格显示区间边界，起盘和判读选用引擎在区间内提供的候选时刻。
const pickStart = (row: ZeriScanRow) => String(row.pick || row.start || "");

function uiJsonOf(cfg: ZeriScanCfg, geo: ZeriScanGeo, options: Record<string, unknown>, uiTree: ZeriUiNode): string {
  return JSON.stringify({ cfg, geo, options, tree: uiTree });
}

function createAbort(): { signal: { aborted: boolean; addEventListener?: any }; abort: () => void } {
  if (typeof AbortController !== "undefined") {
    return new AbortController();
  }
  const signal: any = { aborted: false };
  return { signal, abort() { signal.aborted = true; } };
}

/** 单源保存（浏览器 <a download>；受限环境静默——失败绝不报成功）。 */
function downloadJson(text: string, filename: string): void {
  try {
    if (typeof document === "undefined") return;
    const url = `data:application/json;charset=utf-8,${encodeURIComponent(text)}`;
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    // 受限 webview 环境静默
  }
}

export function ZeriScanWorkbench(props: ZeriScanWorkbenchProps) {
  const {
    label, registry, uiTree, options, paramsSlot, optionsSummary, defaultGeo, zone,
    step = "hourly", presetProfile = step === "daily" ? "huangli" : "standard", needsGeo = true, seedDate, initialSpanDays = 1, compact = false, runScan, explainAt, badgeColumns, durationOf,
    schemeStore, schemeFileLabel, onPreviewMoment, rowPreview, onAdoptMoment, onLoadScheme, onTreeChange,
  } = props;
  const onSnapshotTextRef = useRef(props.onSnapshotText);
  onSnapshotTextRef.current = props.onSnapshotText;
  const snapshotBuilderRef = useRef(props.snapshotBuilder);
  snapshotBuilderRef.current = props.snapshotBuilder;
  const explainAtRef = useRef(explainAt);
  explainAtRef.current = explainAt;
  const runScanRef = useRef(runScan);
  runScanRef.current = runScan;

  const onSavedSearchRef = useRef(props.onSavedSearchChange);
  onSavedSearchRef.current = props.onSavedSearchChange;
  const [savedSearch] = useState(() => props.initialSavedSearch);
  const referenceDefaults = compact ? registry.scanDefaults : undefined;
  const initialGeo = referenceDefaults?.location === "beijing" ? BEIJING_SCAN_GEO : defaultGeo;
  const [cfg, setCfg] = useState<ZeriScanCfg>(() =>
    savedSearch?.cfg ?? defaultZeriSearchRange(referenceDefaults ? undefined : seedDate, initialSpanDays));
  const [geo, setGeo] = useState<ZeriScanGeo>(() => {
    const savedGeo = savedSearch?.geo;
    return {
      ...initialGeo,
      lat: String(savedGeo?.gpsLat ?? savedGeo?.lat ?? initialGeo?.lat ?? ""),
      lon: String(savedGeo?.gpsLon ?? savedGeo?.lon ?? initialGeo?.lon ?? ""),
      ...(typeof savedGeo?.lonDms === "string" ? { lonDms: savedGeo.lonDms } : {}),
      pos: savedGeo?.pos ?? initialGeo?.pos ?? "",
      zone: savedGeo?.zone || initialGeo?.zone || zone || ZONE_FALLBACK,
    };
  });
  const [pickerOpen, setPickerOpen] = useState(false);
  // 宿主盘经纬度后到（chart 异步就绪）时补种，不覆盖用户已填值
  useEffect(() => {
    if (!initialGeo || referenceDefaults?.location === "beijing") return;
    setGeo((g) => {
      const next = { ...g };
      let changed = false;
      if ((next.lat === undefined || next.lat === "") && initialGeo.lat) { next.lat = initialGeo.lat; changed = true; }
      if ((next.lon === undefined || next.lon === "") && initialGeo.lon) { next.lon = initialGeo.lon; changed = true; }
      if (!next.pos && initialGeo.pos) { next.pos = initialGeo.pos; changed = true; }
      return changed ? next : g;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialGeo?.lat, initialGeo?.lon, initialGeo?.pos, referenceDefaults?.location]);

  const [initialFrozen] = useState<ZeriScanFrozen | null>(() => {
    if (!savedSearch?.results) return null;
    const compiled = compileUiTree(registry, uiTree);
    if (!compiled.ok) return null;
    return { cfg, geo, options, tree: compiled.compiled, uiTree, uiJson: uiJsonOf(cfg, geo, options, uiTree) };
  });
  const frozenRef = useRef(initialFrozen);
  const abortRef = useRef<{ abort: () => void } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; hits: number } | null>(null);
  const [results, setResults] = useState<ZeriScanRow[] | null>(() => initialFrozen ? savedSearch!.results : null);
  const [truncated, setTruncated] = useState(() => !!(initialFrozen && savedSearch?.truncated));
  const [scanErr, setScanErr] = useState("");
  const [adoptMsg, setAdoptMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [scanEpoch, setScanEpoch] = useState(0);
  const [tab, setTab] = useState<"scan" | "result" | "schemes">(() => initialFrozen ? "result" : "scan");
  const [expandKey, setExpandKey] = useState("");
  const [explainMap, setExplainMap] = useState<Record<string, { loading?: boolean; tree?: any; err?: string }>>(() =>
    Object.fromEntries((savedSearch?.explanations ?? []).flatMap((entry, i) => entry ? [[`0:${i}`, entry]] : [])));

  const [schemeName, setSchemeName] = useState("");
  const schemeImportInputRef = useRef<HTMLInputElement>(null);
  const [schemeMsg, setSchemeMsg] = useState("");
  const [schemeTick, setSchemeTick] = useState(0);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");

  const outcome = useMemo(() => compileUiTree(registry, uiTree), [registry, uiTree]);
  const frozen = frozenRef.current;
  const resultsStale = !!(frozen && frozen.uiJson !== uiJsonOf(cfg, geo, options, uiTree));

  const schemes = useMemo(() => {
    try { return schemeStore.listSchemes() || []; } catch { return []; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schemeStore, schemeTick]);
  const history = useMemo(() => {
    try { return schemeStore.listHistory() || []; } catch { return []; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schemeStore, schemeTick, scanEpoch]);

  const explainFrozenRow = (source: ZeriScanFrozen, row: ZeriScanRow) => explainAtRef.current?.({
    cfg: source.cfg, geoParams: geoParamsOf(source.geo, zone || ""), options: source.options, tree: source.tree,
    t: pickStart(row),
  });

  useEffect(() => {
    const saveSearch = onSavedSearchRef.current;
    if (!saveSearch) return;
    // Freeze the inputs that yielded the visible result rows even if the draft is later edited.
    const source = results && !scanning ? frozenRef.current : null;
    const savedGeo = source?.geo ?? geo;
    const explanations = source && results === savedSearch?.results ? savedSearch.explanations : undefined;
    const search = freezeZeriSavedSearch({
      cfg: source?.cfg ?? cfg,
      geo: { ...savedGeo, ...geoParamsOf(savedGeo, zone || "") },
      options: source?.options ?? options,
      tree: source?.uiTree ?? filterEnabled(uiTree) ?? uiTree,
      results: source ? results : null,
      truncated: Boolean(source && truncated),
      explanations,
    });
    const finish = source && !explanations && explainAtRef.current
      ? () => finishZeriSavedSearch(search, row => explainFrozenRow(source, row))
      : undefined;
    saveSearch({ search, finish });
  }, [cfg, geo, options, uiTree, zone, results, truncated, scanning]);

  // ── 快照上抛（有真实结果才报；无扫描回 null） ──
  useEffect(() => {
    const report = onSnapshotTextRef.current;
    if (!report) return;
    const fz = frozenRef.current;
    const builder = snapshotBuilderRef.current;
    if (!fz || results == null || !builder) { report(null); return; }
    let text: string | null = null;
    try {
      text = builder({
        ...fz, results, truncated,
        explainAt: (row: ZeriScanRow) => {
          try { return explainFrozenRow(fz, row) ?? null; }
          catch { return null; }
        },
      }) || null;
    } catch { text = null; }
    report(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results, truncated, scanEpoch]);

  const cancelScan = () => {
    try { abortRef.current?.abort(); } catch { /* 忽略 */ }
  };

  const runScanNow = async () => {
    if (scanning) return;
    const compiled = outcome;
    if (!compiled.ok) {
      setScanErr(`请修正搜索条件：${compiled.error}`);
      setTab("result");
      return;
    }
    // 冻结 UI 树取「剔停用后」形（=compile 实际求值面）：判读「设定」列与 explain 叶先序 zip 不错位，
    // 快照条件描述也不把停用行当生效行展示（移动端加性 enabled 语义）。
    let frozenUiTree: ZeriUiNode;
    try {
      const filtered = filterEnabled(uiTree);
      frozenUiTree = JSON.parse(JSON.stringify(filtered || uiTree));
    } catch {
      frozenUiTree = JSON.parse(JSON.stringify(uiTree));
    }
    const fz: ZeriScanFrozen = {
      cfg: { ...cfg }, geo: { ...geo, zone: geo.zone || zone || ZONE_FALLBACK }, options: { ...options },
      tree: compiled.compiled,
      uiTree: frozenUiTree,
      uiJson: uiJsonOf(cfg, geo, options, uiTree),
    };
    frozenRef.current = fz;
    try {
      schemeStore.pushHistory(schemeConfigOf(fz.cfg, fz.geo, fz.options), fz.uiTree);
      setSchemeTick((t) => t + 1);
    } catch { /* 历史落盘失败不阻断找局 */ }
    abortRef.current = createAbort();
    setScanning(true); setProgress(null); setResults(null); setTruncated(false); setScanErr("");
    setAdoptMsg(null);
    setExpandKey(""); setExplainMap({});
    setScanEpoch((e) => e + 1);
    setTab("result");
    try {
      const res = await runScanRef.current({
        cfg: step === "daily" ? { startDate: fz.cfg.startDate, endDate: fz.cfg.endDate } : fz.cfg,
        geoParams: geoParamsOf(fz.geo, zone || ""),
        options: fz.options,
        tree: fz.tree,
        signal: (abortRef.current as any)?.signal,
        onProgress: (p: any) => {
          if (!p) return;
          setProgress({ done: p.done, total: p.total, hits: p.hits });
          if (Array.isArray(p.partial) && p.partial.length) setResults(p.partial.slice());
        },
      });
      setResults(Array.isArray(res?.intervals) ? res.intervals : []);
      setTruncated(!!res?.truncated);
      setScanning(false); setProgress(null);
    } catch (e: any) {
      setScanning(false); setProgress(null);
      if (e && e.name === "AbortError") {
        // 取消：保留已流式的部分结果（如有），进度收口
      } else {
        setScanErr((e && e.message) || "找局失败");
      }
    }
  };

  const previewAt = (moment: string) => {
    const fz = frozenRef.current;
    if (fz) onPreviewMoment?.(moment, fz);
  };

  const openExplain = (index: number, row: ZeriScanRow) => {
    const ck = `${scanEpoch}:${index}`;
    if (expandKey === ck) { setExpandKey(""); return; }
    setExpandKey(ck);
    if (explainMap[ck] || !explainAtRef.current) return;
    const fz = frozenRef.current;
    if (!fz) return;
    setExplainMap((m) => ({ ...m, [ck]: { loading: true } }));
    Promise.resolve()
      .then(() => explainFrozenRow(fz, row))
      .then((rsp) => setExplainMap((m) => ({ ...m, [ck]: { tree: rsp?.tree || null, err: rsp?.err || "" } })))
      .catch((e) => setExplainMap((m) => ({ ...m, [ck]: { err: (e && e.message) || "判读失败" } })));
  };

  /**
   * 「采用此结果」：只把冻结的时空事实（时刻/时区/经纬度）写回宿主。
   * 不重算扫描、不把扫描判读塞进宿主结果；宿主按自己的标准链路重开该时刻。
   */
  const adoptRow = (row: ZeriScanRow) => {
    if (!onAdoptMoment) return;
    const fz = frozenRef.current;
    if (!fz) {
      setAdoptMsg({ ok: false, text: "请重新找局后再采用。" });
      return;
    }
    const moment = pickStart(row);
    const payload = zeriScanAdoptPayload(moment, fz.geo, zone);
    if (!payload) {
      setAdoptMsg({ ok: false, text: "这一局的时刻无效，请重新找局。" });
      return;
    }
    try {
      onAdoptMoment(payload, fz);
      // 宿主时刻已更新：清掉面板内预览，避免旧预览态继续覆盖宿主时刻（空串=回宿主）。
      onPreviewMoment?.("");
      setAdoptMsg({
        ok: true,
        text: `已采用 ${payload.dateStr} ${payload.timeStr}（时区 ${payload.zone}）。`,
      });
    } catch {
      setAdoptMsg({ ok: false, text: "采用失败，请重试。" });
    }
  };

  const durationText = (row: ZeriScanRow): string => {
    if (durationOf) return durationOf(row);
    const d = Number(row.durationMin);
    if (!Number.isFinite(d)) return "—";
    return d >= 90 ? `${(d / 60).toFixed(1)}小时` : `${Math.round(d)}分`;
  };

  const applyPreset = (days: number) => {
    const startDate = todayStr();
    setCfg((c) => ({ ...c, startDate, startTime: step === "daily" ? c.startTime : "00:00", endDate: addDays(startDate, days), endTime: step === "daily" ? c.endTime : "23:59" }));
  };
  const presets: Array<[string, number]> = presetProfile === "none" ? [] : presetProfile === "huangli"
    ? [["本月", 30], ["三月", 91], ["半年", 183], ["一年", 365]]
    : [["今日", 1], ["3天", 3], ["7天", 7], ["30天", 30]];

  const applyScheme = (rec: ZeriScanSchemeRecord) => {
    try {
      const issues = rec && rec.tree ? auditTreeAgainstRegistry(rec.tree as any, registry.types as any) : [];
      if (issues.length) {
        setSchemeMsg(`方案「${rec?.name || ""}」有 ${issues.length} 处已失效设置：${issues.slice(0, 2).join("；")}${issues.length > 2 ? "；…" : ""}`);
      }
    } catch { /* 审计失败不拦载入 */ }
    if (rec?.tree) onTreeChange?.(rec.tree);
    if (rec?.config) {
      if (rec.config.cfg && rec.config.cfg.startDate) setCfg((c) => ({ ...c, ...rec.config!.cfg }));
      if (rec.config.geo && typeof rec.config.geo === "object") {
        const loaded = rec.config.geo;
        setGeo((g) => ({ ...g, lonDms: undefined, ...loaded }));
      }
      onLoadScheme?.(rec);
    }
    setTab("scan");
  };

  const saveCurrent = () => {
    const r = schemeStore.saveScheme(schemeName, schemeConfigOf(cfg, geo, options), uiTree);
    if (r.ok) { setSchemeName(""); setSchemeMsg(""); setSchemeTick((t) => t + 1); }
    else setSchemeMsg(r.msg || "保存失败");
  };

  const commitRename = (id?: string) => {
    if (!id) return;
    const r = schemeStore.renameScheme(id, renameText);
    setSchemeMsg(r.ok ? "已重命名" : r.msg || "重命名失败");
    setRenameId(null);
    setSchemeTick((t) => t + 1);
  };

  const onImportFile = (e: any) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file || typeof FileReader === "undefined") return;
    const reader = new FileReader();
    reader.onload = () => {
      const r = schemeStore.importSchemes(`${reader.result ?? ""}`);
      setSchemeMsg(r.ok ? `已导入 ${r.added} 个方案（同名覆盖）` : `导入失败：${r.msg}`);
      setSchemeTick((t) => t + 1);
    };
    reader.readAsText(file);
  };

  // ── 扫描设置 ──
  const scanView = (
    <div data-workbench-settings="">
      <div style={{ fontSize: 11, color: ZERI_C.dim, marginBottom: 5 }}>{compact ? "时间范围" : `时间范围（${step === "daily" ? DAILY_STEP_HINT : DEFAULT_STEP_HINT}）`}</div>
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
        <IsoDateTimeField label="找局起始" date={cfg.startDate} time={cfg.startTime} zone={geo.zone || zone} showTime={step !== "daily"}
          onChange={({ date, time }) => setCfg((c) => ({ ...c, startDate: date, startTime: time }))} />
        <span style={{ color: ZERI_C.dim }}>→</span>
        <IsoDateTimeField label="找局结束" date={cfg.endDate} time={cfg.endTime} zone={geo.zone || zone} showTime={step !== "daily"}
          onChange={({ date, time }) => setCfg((c) => ({ ...c, endDate: date, endTime: time }))} />
        {presets.map(([text, days]) => (
          <ZeriButton key={text} text={text} onClick={() => applyPreset(days)} />
        ))}
      </div>

      {needsGeo ? (
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
          <span style={{ fontSize: 11, color: ZERI_C.dim }}>地点</span>
          {compact && <ZeriButton text="选择搜索地点" onClick={() => setPickerOpen(true)} />}
          <span style={{ fontSize: 11, color: ZERI_C.dim }}>纬度</span>
          <ZeriInput ariaLabel="找局纬度" type="number" width={96} value={geo.lat ?? ""} onChange={(v) => setGeo((g) => ({ ...g, lat: v }))} />
          <span style={{ fontSize: 11, color: ZERI_C.dim }}>经度</span>
          <ZeriInput ariaLabel="找局经度" type="number" width={96} value={geo.lon ?? ""} onChange={(v) => setGeo((g) => ({ ...g, lon: v, lonDms: undefined }))} />
          <span style={{ fontSize: 11, color: ZERI_C.dim }}>时区 {geo.zone || zone || ZONE_FALLBACK}</span>
          {!geo.lat && !geo.lon ? (
            <span style={{ fontSize: 11, color: ZERI_C.dim }}>默认沿用当前盘面的地点。</span>
          ) : null}
        </div>
      ) : (
        <div style={{ fontSize: 11, color: ZERI_C.dim, marginBottom: 6 }}>日粒度：与地点/时刻无关（黄历日课口径）。</div>
      )}

      {!compact && <div style={{ marginBottom: 6 }}>
        <div style={{ fontSize: 11, color: ZERI_C.dim, marginBottom: 4 }}>找局选项</div>
        {paramsSlot || (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {optionsSummary && optionsSummary.length ? optionsSummary.map((c, i) => (
              <span key={i} style={{ fontSize: 11, padding: "1px 8px", borderRadius: 10, background: "rgba(148,163,184,.12)", border: `1px solid ${ZERI_C.border}` }}>{c}</span>
            )) : <span style={{ fontSize: 11, color: ZERI_C.dim }}>本分册无扫描参数</span>}
          </div>
        )}
      </div>}

      <div style={{ fontSize: 12, marginBottom: 8 }}>
        条件：{outcome.ok
          ? <span style={{ color: ZERI_C.ok }}>已选 {outcome.enabledLeaves} 条条件</span>
          : <span style={{ color: ZERI_C.danger }}>条件有误：{outcome.error}</span>}
      </div>

      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <ZeriButton text="找局" primary disabled={scanning || (!!referenceDefaults && outcome.enabledLeaves === 0)} onClick={() => { void runScanNow(); }} />
        {scanning ? <ZeriButton text="取消扫描" danger onClick={cancelScan} /> : null}
        {!compact && <span style={{ fontSize: 11, color: ZERI_C.dim }}>
          点击结果预览，点击「采用」按该时刻和地点排盘。
        </span>}
      </div>
      {scanErr ? <div role="alert" style={{ marginTop: 6, fontSize: 12, color: ZERI_C.danger }}>{scanErr}</div> : null}
      <CityPickerModal staged isOpen={pickerOpen} resetOnReopen initialCityName={geo.pos} initialLatitude={geo.lat ? Number(geo.lat) : undefined} initialLongitude={geo.lon ? Number(geo.lon) : undefined} initialZone={geo.zone || zone}
        onCancel={() => setPickerOpen(false)} onConfirm={location => { setGeo({ lat: String(location.latitude), lon: String(location.longitude), zone: location.zone || geo.zone, pos: location.fullName || location.city }); setPickerOpen(false); }} />
    </div>
  );

  // ── 结果 ──
  const resultView = (
    <div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
        {scanning ? <ZeriButton text="取消扫描" danger onClick={cancelScan} /> : null}
        {scanning && progress ? (
          <span style={{ fontSize: 12, color: ZERI_C.dim }}>扫描中 {progress.done}/{progress.total} 样 · 已命中 {progress.hits}</span>
        ) : null}
        {!scanning && results ? (
          <span style={{ fontSize: 12, color: ZERI_C.dim }}>
            共 {results.length} 个{step === "daily" ? "日段" : "时段"}{truncated ? "（结果已达上限，请缩小搜索范围）" : ""}。{compact ? (step === "daily" ? "点击日期查看当日日课" : "点击时刻起盘") : "点击结果可预览"}
          </span>
        ) : null}
      </div>
      {scanErr ? <div role="alert" style={{ fontSize: 12, color: ZERI_C.danger, marginBottom: 6 }}>{scanErr}</div> : null}
      {adoptMsg ? (
        <div
          role="status"
          style={{
            fontSize: 12, marginBottom: 6, padding: "5px 10px", borderRadius: 6,
            color: adoptMsg.ok ? ZERI_C.ok : ZERI_C.danger,
            background: adoptMsg.ok ? "rgba(16,185,129,.10)" : "rgba(239,68,68,.10)",
            border: `1px solid ${adoptMsg.ok ? "rgba(16,185,129,.45)" : "rgba(239,68,68,.45)"}`,
          }}
        >
          {adoptMsg.text}
        </div>
      ) : null}
      {resultsStale ? (
        <div style={{ color: ZERI_C.accent, background: ZERI_C.chip, border: `1px solid ${ZERI_C.accent}`, borderRadius: 6, fontSize: 12, padding: "5px 10px", marginBottom: 6 }}>
          条件/参数/时间范围已被修改：下方结果对应「上一次找局」——请重新点「找局」。
        </div>
      ) : null}

      {(!results || !results.length) && !scanning ? (
        <div style={{ fontSize: 12, color: ZERI_C.dim, padding: "8px 2px" }}>
          {step === "daily"
            ? (results ? "时间范围内无满足条件的日子。" : "尚未择吉。")
            : (results ? "时间范围内无满足条件的时辰。" : "尚未找局。")}
        </div>
      ) : null}

      {results && results.length ? (
        <div style={{ border: `1px solid ${ZERI_C.border}`, borderRadius: 8 }}>
          <div style={{ display: "flex", gap: 8, fontSize: 11, color: ZERI_C.dim, padding: "6px 10px", borderBottom: `1px solid ${ZERI_C.border}`, flexWrap: "wrap" }}>
            <span style={{ width: 28 }}>#</span>
            <span style={{ flex: "1 1 120px" }}>{step === "daily" ? "起日" : "开始"}</span>
            <span style={{ flex: "1 1 120px" }}>{step === "daily" ? "止日" : "结束"}</span>
            <span style={{ width: 58, textAlign: "right" }}>{step === "daily" ? "天数" : "时长"}</span>
            {(badgeColumns || []).map((c) => <span key={c.label} style={{ flex: "0 1 130px", textAlign: "center" }}>{c.label}</span>)}
            <span style={{ width: 62, textAlign: "center" }}>详情</span>
            <span style={{ width: 40, textAlign: "center" }}>{rowPreview?.label ?? (step === "daily" ? "日课" : "盘")}</span>
            {onAdoptMoment ? <span style={{ width: 56, textAlign: "center" }}>采用</span> : null}
          </div>
          {results.map((row, i) => {
            const ck = `${scanEpoch}:${i}`;
            const ex = explainMap[ck] || {};
            return (
              <div key={`${ck}:${row.start}`} style={{ borderBottom: `1px dashed ${ZERI_C.border}` }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", padding: "7px 10px", flexWrap: "wrap" }}>
                  <span style={{ width: 28, fontSize: 11, color: ZERI_C.dim, textAlign: "right" }}>{i + 1}</span>
                  <ShadcnButton unstyled
                    type="button"
                    title={step === "daily" ? "查看起日日课" : "以时段起始时刻起盘预览"}
                    onClick={() => previewAt(pickStart(row))}
                    style={cellButtonStyle}
                  >
                    {row.start}
                  </ShadcnButton>
                  <ShadcnButton unstyled
                    type="button"
                    title={step === "daily" ? "查看止日日课" : "以时段结束时刻起盘预览"}
                    onClick={() => previewAt(String(row.pickEnd || row.end))}
                    style={cellButtonStyle}
                  >
                    {row.end}
                  </ShadcnButton>
                  <span style={{ width: 58, textAlign: "right", fontSize: 12 }}>{durationText(row)}</span>
                  {(badgeColumns || []).map((c) => (
                    <span key={c.label} style={{ flex: "0 1 130px", textAlign: "center", fontSize: 12 }}>{c.pick(row)}</span>
                  ))}
                  <span style={{ width: 62, textAlign: "center" }}>
                    <ZeriButton text={expandKey === ck ? "收起 ▲" : "详情 ▼"} onClick={() => openExplain(i, row)} />
                  </span>
                  <span style={{ width: 40, textAlign: "center" }}>
                    {rowPreview ? rowPreview.render(row) : <ZeriButton text={step === "daily" ? "日课" : "盘"} onClick={() => previewAt(pickStart(row))} />}
                  </span>
                  {onAdoptMoment ? (
                    <span style={{ width: 56, textAlign: "center" }}>
                      <ZeriButton
                        text="采用"
                        primary
                        onClick={() => adoptRow(row)}
                      />
                    </span>
                  ) : null}
                </div>
                {expandKey === ck ? (
                  <div style={{ padding: "2px 10px 8px 46px", background: "var(--xy-accent-soft)", fontSize: 12, lineHeight: 1.7 }}>
                    <div style={{ fontSize: 11, color: ZERI_C.dim, marginBottom: 2 }}>
                      {step === "daily" ? "按起日判读" : "按区间内的命中时刻判读"}
                    </div>
                    {ex.loading ? <div style={{ color: ZERI_C.dim }}>判读中…</div> : null}
                    {ex.err ? <div style={{ color: ZERI_C.danger }}>{ex.err}</div> : null}
                    {ex.tree ? (
                      <div>
                        {buildZeriRowExplainLines(
                          { tree: ex.tree },
                          frozen?.uiTree || uiTree,
                          (leaf: any) => { try { return registry.summary(leaf) || leaf?.type || ""; } catch { return leaf?.type || ""; } },
                          "",
                        ).map((line: string, li: number) => (
                          <div key={li} style={{ color: line.includes("✓") ? ZERI_C.ok : line.includes("✗") ? ZERI_C.danger : ZERI_C.text }}>{line}</div>
                        ))}
                      </div>
                    ) : null}
                    {ex.tree === null && !ex.loading && !ex.err ? <div style={{ color: ZERI_C.dim }}>该时刻判读返回空（引擎无盘）</div> : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );

  // ── 方案库 ──
  const schemesView = (
    <div>
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
        <ZeriInput ariaLabel="方案名" width={150} placeholder="方案名…" value={schemeName} onChange={setSchemeName} />
        <ZeriButton text="保存方案" disabled={!schemeName.trim()} onClick={saveCurrent} />
        <ZeriButton text="导出全部(JSON)" disabled={!schemes.length} onClick={() => downloadJson(schemeStore.exportSchemes(), `${schemeFileLabel}_${new Date().toISOString().slice(0, 10)}.json`)} />
        <ShadcnButton unstyled type="button" onClick={() => schemeImportInputRef.current?.click()}
          style={{ fontSize: 12, color: ZERI_C.text, cursor: "pointer", border: `1px solid ${ZERI_C.border}`, borderRadius: 8, padding: "3px 10px", background: "transparent" }}>
          导入方案(JSON)
        </ShadcnButton>
        <ShadcnInput unstyled ref={schemeImportInputRef} type="file" accept=".json,application/json" aria-label="导入方案文件" style={{ display: "none" }} onChange={onImportFile} />
      </div>
      {schemeMsg ? <div style={{ fontSize: 12, color: ZERI_C.dim, marginBottom: 6 }}>{schemeMsg}</div> : null}

      <div style={{ fontSize: 12, color: ZERI_C.dim, marginBottom: 4 }}>已存方案（{schemes.length}）</div>
      {!schemes.length ? <div style={{ fontSize: 12, color: ZERI_C.dim, marginBottom: 6 }}>暂无已存方案——上方「保存方案」。</div> : null}
      {schemes.map((s) => (
        <div key={s.id || s.name} style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", padding: "5px 0", borderBottom: `1px dashed ${ZERI_C.border}` }}>
          {renameId === s.id ? (
            <>
              <ZeriInput ariaLabel="方案新名" width={150} value={renameText} onChange={setRenameText} />
              <ZeriButton text="存" primary onClick={() => commitRename(s.id)} />
              <ZeriButton text="取消" onClick={() => setRenameId(null)} />
            </>
          ) : (
            <>
              <span style={{ fontSize: 12, fontWeight: 700, flex: "1 1 130px", wordBreak: "break-all" }}>{s.name}</span>
              <span style={{ fontSize: 11, color: ZERI_C.dim }}>{(s.savedAt || "").replace("T", " ").slice(0, 16)}</span>
              <span style={{ fontSize: 11, color: ZERI_C.dim }}>{((s.tree as any)?.children || []).length} 条</span>
              <ZeriButton text="载入" onClick={() => applyScheme(s)} />
              <ZeriButton text="改名" onClick={() => { setRenameId(s.id || null); setRenameText(s.name); }} />
              <ZeriButton text="导出" onClick={() => downloadJson(schemeStore.exportSchemes([s.id as string]), `${schemeFileLabel}_${s.name}.json`)} />
              <ZeriButton text="删除" danger onClick={() => { if (s.id) schemeStore.deleteScheme(s.id); setSchemeTick((t) => t + 1); }} />
            </>
          )}
        </div>
      ))}

      {history.length ? (
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 12, color: ZERI_C.dim, marginBottom: 4 }}>最近找局（{history.length}）</div>
          {history.slice(0, 10).map((h, i) => (
            <div key={i} style={{ display: "flex", gap: 6, alignItems: "center", padding: "4px 0", borderBottom: `1px dashed ${ZERI_C.border}` }}>
              <span style={{ fontSize: 12, flex: "1 1 140px" }}>{(h.at || "").replace("T", " ").slice(0, 16)}</span>
              <span style={{ fontSize: 11, color: ZERI_C.dim }}>{h.config?.cfg ? `${h.config.cfg.startDate} ~ ${h.config.cfg.endDate}` : ""}</span>
              <ZeriButton text="载入" onClick={() => applyScheme({ name: "最近找局", config: h.config, tree: h.tree })} />
            </div>
          ))}
        </div>
      ) : null}

      <div style={{ fontSize: 11, color: ZERI_C.dim, marginTop: 8 }}>
        导出为 JSON 可跨设备/跨用户分享；导入同名方案以文件内容覆盖本地；导入格式不符显式拒绝（mismatchMsg）。
      </div>
    </div>
  );

  return (
    <Tabs unstyled value={tab} onValueChange={(value) => setTab(value as typeof tab)}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
        <TabsList unstyled activateOnFocus aria-label="找局工作台" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <ZeriTab value="scan" text="扫描设置" active={tab === "scan"} />
          <ZeriTab value="result" text={results ? `找局结果(${results.length})` : "找局结果"} active={tab === "result"} />
          <ZeriTab value="schemes" text={`方案库(${schemes.length})`} active={tab === "schemes"} />
        </TabsList>
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 11, color: ZERI_C.dim }}>{label}</span>
      </div>
      <TabsContent unstyled keepMounted value="scan">{tab === "scan" ? scanView : null}</TabsContent>
      <TabsContent unstyled keepMounted value="result">{tab === "result" ? resultView : null}</TabsContent>
      <TabsContent unstyled keepMounted value="schemes">{tab === "schemes" ? schemesView : null}</TabsContent>
    </Tabs>
  );
}

const cellButtonStyle = {
  flex: "1 1 120px", textAlign: "left", fontSize: 12, cursor: "pointer",
  background: "transparent", color: ZERI_C.text, border: "none", padding: 0, textDecoration: "underline dotted",
} as const;
