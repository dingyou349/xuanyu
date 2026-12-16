import type { ReactNode } from "react";
import type {
  ZeriSavedSearch,
  ZeriSavedSearchCapture,
  ZeriSavedSearchRange,
} from "../../platform/zeri/zeriCase";
import type { ZeriConditionRegistry, ZeriUiNode } from "./zeriRegistries";
import { zeriPreviewTime, type ZeriAdoptPayload } from "./zeriPanelBits";
import {
  isZeriRecord,
  type ZeriAbortHandle,
  type ZeriExplainArgs,
  type ZeriGeoParams,
  type ZeriRecord,
  type ZeriScanRowBase,
  type ZeriScanRunArgs,
  type ZeriScanRunResult,
} from "./zeriTypes";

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

export type ZeriScanRow = ZeriScanRowBase;

export interface ZeriScanFrozen {
  cfg: ZeriScanCfg;
  geo: ZeriScanGeo;
  options: ZeriRecord;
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
    options?: ZeriRecord | null;
    natal?: unknown;
    natalInput?: unknown;
  };
  tree?: ZeriUiNode;
}

export interface ZeriSchemeHistoryEntry {
  at?: string;
  config?: ZeriScanSchemeRecord["config"];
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
  listHistory: () => ZeriSchemeHistoryEntry[];
}

export interface ZeriSnapshotBuilderInput extends ZeriScanFrozen {
  results: ZeriScanRow[];
  truncated: boolean;
  explainAt: (row: ZeriScanRow) => unknown;
}

export interface ZeriScanWorkbenchProps extends ZeriSearchArchiveControls {
  /** 技法名（分册标题/方案文件名的技法段）。 */
  label: string;
  registry: ZeriConditionRegistry;
  /** 面板条件 UI 树（活树；找局瞬间编译 + 冻结副本）。 */
  uiTree: ZeriUiNode;
  /** 面板参数（活值；找局瞬间冻结）。 */
  options: ZeriRecord;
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
  runScan: (args: ZeriScanRunArgs) => Promise<ZeriScanRunResult | unknown>;
  /** 单时刻判读（各分册 explainAt；「详情▼」用）。 */
  explainAt?: (args: ZeriExplainArgs) => unknown;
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
  snapshotBuilder?: (frozen: ZeriSnapshotBuilderInput) => string;
  /** 快照附加段上抛（面板拼进 zeri.scan；无扫描结果时回 null）。 */
  onSnapshotText?: (text: string | null) => void;
}

export const ZONE_FALLBACK = "+08:00";
export const BEIJING_SCAN_GEO: ZeriScanGeo = {
  lat: "39.9", lon: "116.46", lonDms: "116e28", pos: "北京", zone: ZONE_FALLBACK,
};
export const DEFAULT_STEP_HINT =
  "逐时辰：按每小时采样并定位分钟级边界；单次跨度上限 1830 天，命中上限 1000 条";
export const DAILY_STEP_HINT = "逐日：每采样日判定一次；跨度上限 1830 天，命中上限 1000 条";

export function schemeConfigOf(cfg: ZeriScanCfg, geo: ZeriScanGeo, options: ZeriRecord) {
  if (!("_natalInput" in options)) return { cfg, geo, options };
  // Reference schemes store birth information next to the scan options.
  const { _natal, _natalInput, ...scanOptions } = options;
  return { cfg, geo, options: scanOptions, natal: _natal ?? null, natalInput: _natalInput ?? null };
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function addDays(dateStr: string, days: number): string {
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

export function geoParamsOf(geo: ZeriScanGeo, zone: string): ZeriGeoParams {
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

export function pickZeriSearchMoment(
  moment: string,
  frozen: ZeriScanFrozen | undefined,
  zone: string | undefined,
  onPickSearch?: (payload: ZeriAdoptPayload, options: ZeriRecord) => void,
) {
  if (!frozen || !onPickSearch) return;
  const payload = zeriScanAdoptPayload(moment, frozen.geo, zone);
  if (payload) onPickSearch(payload, frozen.options);
}

// 表格显示区间边界，起盘和判读选用引擎在区间内提供的候选时刻。
export const pickStart = (row: ZeriScanRow) => String(row.pick || row.start || "");

export function uiJsonOf(cfg: ZeriScanCfg, geo: ZeriScanGeo, options: ZeriRecord, uiTree: ZeriUiNode): string {
  return JSON.stringify({ cfg, geo, options, tree: uiTree });
}

export function createAbort(): ZeriAbortHandle {
  if (typeof AbortController !== "undefined") {
    return new AbortController();
  }
  const signal = { aborted: false };
  return { signal, abort() { signal.aborted = true; } };
}

/** 单源保存（浏览器 <a download>；受限环境静默——失败绝不报成功）。 */
export function downloadJson(text: string, filename: string): void {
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

export function scanPresetsFor(presetProfile: "standard" | "huangli" | "none"): Array<[string, number]> {
  if (presetProfile === "none") return [];
  if (presetProfile === "huangli") return [["本月", 30], ["三月", 91], ["半年", 183], ["一年", 365]];
  return [["今日", 1], ["3天", 3], ["7天", 7], ["30天", 30]];
}

export function formatScanDuration(row: ZeriScanRow, durationOf?: (row: ZeriScanRow) => string): string {
  if (durationOf) return durationOf(row);
  const d = Number(row.durationMin);
  if (!Number.isFinite(d)) return "—";
  return d >= 90 ? `${(d / 60).toFixed(1)}小时` : `${Math.round(d)}分`;
}

export function schemeTreeChildCount(tree: ZeriUiNode | undefined): number {
  if (!isZeriRecord(tree)) return 0;
  return Array.isArray(tree.children) ? tree.children.length : 0;
}
