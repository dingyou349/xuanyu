import { useEffect, useMemo, useRef, useState } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { zeriCaseSubtab } from "../../platform/zeri/zeriCase";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import {
  compileUiTree,
  defaultTreeFor,
  type ZeriConditionRegistry,
  type ZeriUiNode,
} from "./zeriRegistries";
import { chartOwnParams, chartParamsOf, type ZeriChartInput } from "./zeriTypes";

/**
 * 择日分册面板共用件。
 *
 * AI 快照（契约：只有真实结果才注册；无结果不注册）：
 *   五个可用分册共享快照 id `zeri.scan`（同屏只挂一个分册），文本只来自面板实算字段；
 *   参数缺失/引擎返回空时**不注册**（AI 侧按「无该快照」对待，等价未取数）。
 */
const ZERI_AI_SNAPSHOT_ID = "zeri.scan";

/**
 * 「采用找局结果」写回宿主的标准载荷。
 *
 * 只携带用户可见的时空事实（时刻/时区/扫描冻结的经纬度），不携带任何扫描判读结果：
 * 宿主按自己的标准链路重开该时刻；扫描结果本身不在写回时重算。
 */
export interface ZeriAdoptPayload {
  /** 原始结果行时刻 'YYYY-MM-DD HH:mm(:ss)'。 */
  moment: string;
  /** 拆出的公历日 'YYYY-MM-DD'。 */
  dateStr: string;
  /** 拆出的时刻 'HH:mm(:ss)'。 */
  timeStr: string;
  /** 找局冻结时区（缺省宿主时区）。 */
  zone: string;
  /** 找局冻结纬度（真实数字才携带；空/非法值省略）。 */
  latitude?: number;
  /** 找局冻结经度（真实数字才携带；空/非法值省略）。 */
  longitude?: number;
  /** 找局所用的度分经度。仅当参考地点另有度分值时传入。 */
  lonDms?: string;
  /** 找局冻结地点名（有才携带）。 */
  pos?: string;
}

export interface ZeriPanelProps {
  /** 宿主盘对象（择日面板除天星外不消费其内容；留作宿主契约）。 */
  chart?: ZeriChartInput;
  /** 搜索/起盘日期 'YYYY-MM-DD'。 */
  dateStr?: string;
  /** 时刻 'HH:mm' 或 'HH:mm:ss'（日粒度分册——黄历/天星——可缺省）。 */
  timeStr?: string;
  /** 时区（' +08:00' / '8' / 数值小时；缺省 +08:00）。 */
  zone?: string;
  /** Explicit date passed to the workbench from a day preview. */
  referenceDate?: string;
  /**
   * 「采用此结果」→ 写回宿主（日期/时刻/时区/冻结经纬度）。
   * 由 ZeriBoard 从 ModuleResults 的 onRecalculate 派生；面板直测/无宿主时为 undefined（不显示按钮）。
   * 只写回时空事实，不重算、不伪造扫描判读。
   */
  onAdoptMoment?: (payload: ZeriAdoptPayload) => void;
}

export const DEFAULT_ZERI_ZONE = "+08:00";

export function parseZeriDate(dateStr?: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{1,4})-(\d{1,2})-(\d{1,2})$/.exec(`${dateStr || ""}`.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  return { y, m, d };
}

export function parseZeriTime(timeStr?: string): { hh: number; mm: number; ss: number; text: string } | null {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(`${timeStr || ""}`.trim());
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  const ss = Number(match[3] || 0);
  if (hh > 23 || mm > 59 || ss > 59) return null;
  const pad = (v: number) => (v < 10 ? `0${v}` : `${v}`);
  return { hh, mm, ss, text: `${pad(hh)}:${pad(mm)}:${pad(ss)}` };
}

/** 时间上下文（dateStr+timeStr 双给才算取到；缺一项即 null → 面板显式未取数）。 */
export function zeriDateTimeOf(props: ZeriPanelProps): { dateStr: string; timeStr: string; zone: string } | null {
  const date = parseZeriDate(props.dateStr);
  const time = parseZeriTime(props.timeStr);
  if (!date || !time) return null;
  const pad = (v: number) => (v < 10 ? `0${v}` : `${v}`);
  return {
    dateStr: `${date.y}-${pad(date.m)}-${pad(date.d)}`,
    timeStr: time.text,
    zone: props.zone || DEFAULT_ZERI_ZONE,
  };
}

export function useZeriConditionTree(registry: ZeriConditionRegistry, initialTree?: ZeriUiNode) {
  const [tree, setTree] = useState<ZeriUiNode>(() => initialTree ?? defaultTreeFor(registry));
  const outcome = useMemo(() => compileUiTree(registry, tree), [registry, tree]);
  return { tree, setTree, outcome };
}

/** AI 快照注册（buildText 返回空串/抛错时不注册——面板无真实结果）。 */
export function useZeriAiSnapshot(title: string, buildText: () => string, deps: unknown[], moduleKey?: string, persist = true, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const dispose = registerAiSnapshot(ZERI_AI_SNAPSHOT_ID, () => {
      try {
        const text = buildText();
        if (!text || !text.trim()) return null;
        return { id: ZERI_AI_SNAPSHOT_ID, title, text };
      } catch {
        return null;
      }
    });
    // 持久化模块快照（原版各分册 saveModuleAISnapshot('<book>zeri')）：真实文本才写，空不覆盖旧快照。
    const key = persist ? moduleKey || ZERI_MODULE_KEY_BY_TITLE[title] : undefined;
    if (key) {
      try {
        const text = buildText();
        if (text && text.trim()) {
          saveTechniqueSnapshot(key, text, { tab: "scan", source: "zeri", title, builder: "build*ZeriSnapshot" });
        }
      } catch {
        /* 快照失败不阻断面板 */
      }
    }
    return dispose;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled]);
}

/**
 * 择日分册标题 → 原版技法键（ANALYSIS_TECHNIQUE_LABELS 同源，逐字对照）。
 * 十个分册共用 `useZeriAiSnapshot`，故此表是唯一落库键真值；新增分册须同时补此表。
 */
export const ZERI_MODULE_KEY_BY_TITLE: Readonly<Record<string, string>> = {
  "择日·天星": "tianxing",
  "择日·奇门": "qimenzeri",
  "择日·黄历": "huanglizeri",
  "择日·八字": "bazizeri",
  "择日·太乙": "taiyizeri",
  "择日·紫微": "ziweizeri",
  "择日·六壬": "liurengzeri",
  "择日·三式": "sanshizeri",
  "择日·七政": "qizhengzeri",
  "择日·印度": "indiazeri",
};

export function notFetchedLine(label: string, reason: string): string {
  return `${label}：暂无数据（${reason}）`;
}

/**
 * 宿主盘经纬度默认（找局工作台缺省地点）。
 * 与原版工作台 seedFromBoard 同律：取宿主 chart.params 的 latitude/longitude（兼容 lat/lon/gpsLat/gpsLon）。
 */
export function zeriGeoFromChart(chart: ZeriChartInput): { lat: string; lon: string; pos: string } {
  const p = chartParamsOf(chart);
  const lat = p.latitude ?? p.lat ?? p.gpsLat;
  const lon = p.longitude ?? p.lon ?? p.gpsLon;
  const pos = p.pos ?? p.cityName ?? p.name ?? p.place ?? "";
  const text = (v: unknown) => (v === undefined || v === null || v === "" ? "" : String(v));
  // 宿主档案也可能使用 31n14 / 120e30；数值输入框和找局引擎共用十进制度。
  const coordinate = (v: unknown, axis: "lat" | "lon") => {
    const raw = text(v).trim();
    if (!raw) return "";
    const compass = /^(\d+(?:\.\d+)?)([ewns])(\d+(?:\.\d+)?)?$/i.exec(raw);
    let n: number;
    if (compass) {
      const direction = compass[2].toLowerCase();
      const minutes = Number(compass[3] || 0);
      if (!(axis === "lat" ? /[ns]/ : /[ew]/).test(direction) || minutes >= 60) return "";
      n = (direction === "w" || direction === "s" ? -1 : 1) * (Number(compass[1]) + minutes / 60);
    } else {
      n = Number(raw);
    }
    return Number.isFinite(n) && Math.abs(n) <= (axis === "lat" ? 90 : 180) ? String(n) : "";
  };
  return { lat: coordinate(lat, "lat"), lon: coordinate(lon, "lon"), pos: text(pos) };
}

/** 找局结果行时刻（'YYYY-MM-DD HH:mm(:ss)'）→ 面板预览时间上下文（拆 date/time）。 */
export function zeriPreviewTime(moment: string): { dateStr: string; timeStr: string } | null {
  const m = /^(\d{1,4}-\d{1,2}-\d{1,2})[ T](\d{1,2}:\d{2}(?::\d{2})?)$/.exec(`${moment || ""}`.trim());
  if (!m) return null;
  const date = parseZeriDate(m[1].replace(/^(\d{4})-(\d{1,2})-(\d{1,2})$/, (_s, y, mo, d) => `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`));
  const time = parseZeriTime(m[2]);
  if (!date || !time) return null;
  const pad = (v: number) => (v < 10 ? `0${v}` : `${v}`);
  return { dateStr: `${date.y}-${pad(date.m)}-${pad(date.d)}`, timeStr: time.text };
}

export function isValidLatLon(lat: unknown, lon: unknown): boolean {
  return typeof lat === "number" && Number.isFinite(lat) && Math.abs(lat) <= 90 &&
    typeof lon === "number" && Number.isFinite(lon) && Math.abs(lon) <= 180;
}

export function coordFromChart(chart: ZeriChartInput, which: "lat" | "lon"): string {
  const p = chartParamsOf(chart);
  const v = which === "lat" ? (p.latitude ?? p.lat ?? p.gpsLat) : (p.longitude ?? p.lon ?? p.gpsLon);
  return v === undefined || v === null || v === "" ? "" : String(v);
}

export function resolveZeriInitialSeed(chart: ZeriChartInput, subtab: string, zone?: string, preferSavedZone = false) {
  const source = chartOwnParams(chart);
  const saved = zeriCaseSubtab(chart) === subtab;
  const geo = zeriGeoFromChart(chart);
  const resolvedZone = String((preferSavedZone && saved ? source.zone : zone || source.zone) || DEFAULT_ZERI_ZONE);
  let now = { date: "", time: "" };
  try { now = chartZoneCurrentCivil(new Date(), resolvedZone); } catch { /* Caller reports invalid zone. */ }
  return { source, saved, geo, resolvedZone, now };
}

export function useZeriPreviewContext(props: ZeriPanelProps, previewMoment: string | null, previewZone?: string) {
  const hostCtx = zeriDateTimeOf(props);
  const preview = previewMoment ? zeriPreviewTime(previewMoment) : null;
  return useMemo(
    () => (preview ? zeriDateTimeOf({ dateStr: preview.dateStr, timeStr: preview.timeStr, zone: previewZone || props.zone }) : hostCtx),
    [preview?.dateStr, preview?.timeStr, previewZone, hostCtx, props.zone],
  );
}

export function useZeriCompactOptions<T extends Record<string, unknown>>(
  defaults: T,
  initialScanOptions?: Record<string, unknown>,
  compact?: boolean,
  merge?: (prev: Partial<T>, incoming: Record<string, unknown> | null | undefined) => T,
  extraInitial?: Record<string, unknown>,
) {
  const [options, setOptions] = useState<T>(() => (
    merge ? merge(defaults, { ...initialScanOptions, ...extraInitial }) : { ...defaults, ...initialScanOptions, ...extraInitial }
  ));
  const initialOptionsKey = JSON.stringify(initialScanOptions || {});
  const lastOptionsKey = useRef(initialOptionsKey);
  useEffect(() => {
    if (compact && lastOptionsKey.current !== initialOptionsKey) {
      setOptions(previous => (merge ? merge(previous, initialScanOptions) : { ...previous, ...(initialScanOptions || {}) }));
    }
    lastOptionsKey.current = initialOptionsKey;
  }, [initialOptionsKey, compact]);
  return [options, setOptions] as const;
}
