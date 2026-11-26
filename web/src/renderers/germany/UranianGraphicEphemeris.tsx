import { Button } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
/**
 * 汉堡/宇宙生物学「图形星历」(Graphic Ephemeris) + 「太阳弧生命图」(Lebensdiagramm)。
 *
 * 原版链路（星阙 Windows astrostudyui）：
 *   components/germany/UranianGraphicEphemeris.js —— X=时间、Y=黄经折叠到盘基(90°/45°/22.5°)。
 *   行运行星折叠后随时间画成斜线(快星呈锯齿),本命点为水平参考线;两者相交 ≈ 该折叠相位应期。
 *   太阳弧生命图:X=年龄 0..90、本命=水平虚线、推进因子=斜线(推进位=本命+年龄×速率,同速率成平行线族),
 *   聚焦因子的推进线与各本命线交叉点 = 该行星图在何岁完成(圆点+悬停读岁)。折叠/推进纯前端算。
 *   行运逐日黄经来自 `/astroextra/ephemeris` 的 dailyPositions(后端封 Swiss Ephemeris 实算);
 *   本仓该端点为原生 Rust `astroextra_engine::build_ephemeris` 逐函数移植 →
 *   `universal_backend_rpc("astroextra/ephemeris")`(见 src/platform/germany/graphicEphemerisRequest.ts)。
 *   扁平化移植(金标对拍见 web/tests/uranian-gephem-original-source-parity.test.ts):
 *   fold / 行运 series 断段 / 月份竖网格 / 字形避让 vspread / 生命图采样 / 聚焦 hits 逐条等同原版。
 *
 * 纪律:曲线数值只来自 dailyPositions 真值与上述折叠算法;端点失败显式「未取数」,
 * 不画示意曲线、不写死月份轴。
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as AstroConst from "../astroClassical/astroConst.js";
import * as AstroText from "../astroClassical/astroText.js";
import { SA_RATE } from "../../platform/relative/uranianDial.js";
import { fetchGraphicEphemerisDailyPositions } from "../../platform/germany/graphicEphemerisRequest";
import { DEFAULT_PLANETS, NATAL_LINE_IDS, GEPHEM_BASES, fold, graphicEphemerisPlanets, graphicEphemerisRange,
  isGraphicEphemerisBase, natalLines, persistGephemDisp, readGraphicEphemerisDisplay,
  type GephemDisp, type NatalPoint } from "../../platform/germany/graphicEphemeris";
import { XQSelect, XQSwitch } from "../../components/xq-ui";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import { useCompactViewport } from "../../pages/home/useCompactViewport";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import "./UranianGraphicEphemeris.css";

export { DEFAULT_PLANETS, NATAL_LINE_IDS, GEPHEM_BASES, fold, natalLines, persistGephemDisp };
export type { NatalPoint };
// 图形星历专用「行星配色」(原版同表):全站主题色板在多数主题下行星为单色,曲线全挤成一团难分辨。
// 曲线 stroke 与右侧字形 fill 共用同一映射,确保「线↔字形」永远同色。纯视觉,不动计算。
export const GEPHEM_PLANET_TONE: Record<string, string> = {
  [AstroConst.SUN]: "#e0a52e",        // 日 金黄
  [AstroConst.MOON]: "#6f8fd0",       // 月 蓝银
  [AstroConst.MERCURY]: "#e07b39",    // 水 橙
  [AstroConst.VENUS]: "#3f9e6a",      // 金 绿
  [AstroConst.MARS]: "#d24b46",       // 火 红
  [AstroConst.JUPITER]: "#7b5cbc",    // 木 紫
  [AstroConst.SATURN]: "#8a6d3b",     // 土 褐
  [AstroConst.URANUS]: "#2f9e9e",     // 天 青
  [AstroConst.NEPTUNE]: "#4a78c2",    // 海 靛
  [AstroConst.PLUTO]: "#a85aa8",      // 冥 品红
  [AstroConst.NORTH_NODE]: "#9a8f5a", // 北交 黄褐
  [AstroConst.SOUTH_NODE]: "#9a8f5a", // 南交 黄褐
  [AstroConst.ASC]: "#5f9e8a",        // 升 灰青
  [AstroConst.MC]: "#5f9e8a",         // 中天 灰青
};
// 星名(行运线 hover tooltip 用):TNP 缩写;白羊点取 Aries;其余取中文名 fallback 英文 id。
export function planetName(id: string): string {
  if (AstroText.isUranian(id) && id !== AstroConst.ARIES_POINT) return AstroText.uranianGlyph(id);
  return AstroText.AstroMsgCN[id] || id;
}
// 曲线/字形取色:优先专用色板,缺则回落全站主题色,再回落柔和文字色。
export function toneOf(id: string, fallback?: string): string {
  return GEPHEM_PLANET_TONE[id] || AstroConst.AstroColor[id] || fallback || "#888";
}

export const GEPHEM_SOFT = "var(--horosa-text-soft)";
export const GEPHEM_RATE_KEYS = ["naibod", "cardan", "oneDeg"] as const;
export type GephemRateKey = (typeof GEPHEM_RATE_KEYS)[number];
export const LIFE_MAX_AGE = 90;

const fv = (fields: any, key: string): any => { const f = fields && fields[key]; return f ? f.value : undefined; };
const fmt = (val: any, pattern: string): any => ((val && typeof val.format === "function") ? val.format(pattern) : undefined);

// ── 原版 fieldsToBase 逐字移植(moment 形字段包 → 请求基座) ──
export function fieldsToBase(fields: any): Record<string, any> | null {
  if (!fields) return null;
  return {
    date: fmt(fv(fields, "date"), "YYYY/MM/DD"), time: fmt(fv(fields, "time"), "HH:mm:ss"),
    zone: fv(fields, "zone") || "+08:00", lat: fv(fields, "lat"), lon: fv(fields, "lon"),
    gpsLat: fv(fields, "gpsLat"), gpsLon: fv(fields, "gpsLon"),
    hsys: fv(fields, "hsys"), zodiacal: fv(fields, "zodiacal"), siderealAyanamsa: fv(fields, "siderealAyanamsa"),
  };
}
export function paramsReady(p: any): boolean {
  if (!p) return false;
  return ["date", "time", "zone", "lat", "lon"].every((k) => p[k] !== undefined && p[k] !== null && `${p[k]}`.trim() !== "");
}

/**
 * 本仓宿主星盘参数(chart.params: {date,time,zone,latitude,longitude,hsys,zodiacal,…})
 * → 原版 fieldsToBase 产出的请求基座同形(键名/取值口径一致,时间补秒、日期换 `/`)。
 */
export function hostParamsToRequestBase(p: any): Record<string, any> | null {
  if (!p) return null;
  const rawDate = p.date != null ? String(p.date) : undefined;
  const rawTime = p.time != null ? String(p.time) : undefined;
  return {
    date: rawDate !== undefined ? rawDate.replace(/-/g, "/") : undefined,
    time: rawTime !== undefined && /^\d{1,2}:\d{2}$/.test(rawTime) ? `${rawTime}:00` : rawTime,
    zone: p.zone || "+08:00",
    lat: p.latitude ?? p.lat, lon: p.longitude ?? p.lon,
    gpsLat: p.gpsLat, gpsLon: p.gpsLon,
    hsys: p.hsys, zodiacal: p.zodiacal, siderealAyanamsa: p.siderealAyanamsa,
  };
}

// ── 几何与派生(逐字对应原版 render()/renderLife() 内的数据派生块) ──
export interface GephemGeometry {
  W: number; H: number; mL: number; mR: number; mT: number; mB: number;
}
export interface GephemSeries { pid: string; color: string; d: string; endY: number | null; }
export interface GephemLabel { id: string; y: number; color: string; labelY: number; }

export type TransitViewArgs = GephemGeometry & {
  rows: any[]; planets: string[]; base: number; nat: NatalPoint[];
};
export interface TransitView {
  n: number;
  series: GephemSeries[];
  monthMarks: Array<{ x: number; label: string }>;
  yTicks: Array<{ v: number; y: number }>;
  natLabels: GephemLabel[];
  traLabels: GephemLabel[];
}

const fmtDeg = (v: number): string => (Number.isInteger(v) ? `${v}°` : `${v.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}°`);
// 字形标签垂直避让(本命点常折叠到相近高度 → 原全堆一起;此处按 minGap 顶开 + 连线回真位)。
function vspread(items: Array<{ y: number; labelY?: number }>, minGap: number, lo: number, hi: number): any[] {
  const s = items.slice().sort((a, b) => a.y - b.y);
  let prev = -Infinity;
  s.forEach((it: any) => { const g = Math.max(it.y, prev + minGap); it.labelY = g; prev = g; });
  const over = s.length ? ((s[s.length - 1] as any).labelY - hi) : 0;
  if (over > 0) s.forEach((it: any) => { it.labelY = Math.max(lo, it.labelY - over); });
  return s;
}

/** 行运视图:每星折叠后按日连线,跨 0/base 边界(相邻样本差 > base/2)断开重接;月份竖网格 + 字形避让。 */
export function computeTransitView(args: TransitViewArgs): TransitView {
  const { rows, planets, base, nat, mL, mR, mT, mB, W, H } = args;
  const plotW = W - mL - mR, plotH = H - mT - mB;
  const n = rows.length;
  const xAt = (i: number) => mL + (n <= 1 ? 0 : (i / (n - 1)) * plotW);
  const yAt = (f: number) => mT + (f / base) * plotH;

  const series: GephemSeries[] = planets.map((pid) => {
    const color = toneOf(pid);
    const segs: Array<Array<{ x: number; y: number; f: number }>> = []; let cur: Array<{ x: number; y: number; f: number }> = [];
    for (let i = 0; i < n; i++) {
      const pos = rows[i].positions && rows[i].positions[pid];
      if (!pos || !Number.isFinite(Number(pos.lon))) { if (cur.length) { segs.push(cur); cur = []; } continue; }
      const f = fold(pos.lon, base);
      if (cur.length) { const prevF = cur[cur.length - 1].f; if (Math.abs(f - prevF) > base / 2) { segs.push(cur); cur = []; } }
      cur.push({ x: xAt(i), y: yAt(f), f });
    }
    if (cur.length) segs.push(cur);
    const d = segs.map((seg) => seg.map((p, k) => `${k === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")).join(" ");
    const last = rows[n - 1] && rows[n - 1].positions && rows[n - 1].positions[pid];
    return { pid, color, d, endY: last ? yAt(fold(last.lon, base)) : null };
  });

  // 月份竖网格 + 标签。
  const monthMarks: Array<{ x: number; label: string }> = [];
  let lastMonth: string | null = null;
  for (let i = 0; i < n; i++) {
    const ym = (rows[i].date || "").slice(0, 7); // 'YYYY-MM'
    if (ym && ym !== lastMonth) { lastMonth = ym; monthMarks.push({ x: xAt(i), label: ym.replace("-", "/") }); }
  }

  // Y 轴刻度(0..base 五等分);非整度显示一位小数(45°盘的 11.25°/33.75° 等)。
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({ v: (base * t), y: yAt(base * t) }));

  const softTone = GEPHEM_SOFT;
  // 本命字形=内列(x=plot 右缘+8);行运字形=外列。各自避让,互不挤。
  const natLabels: GephemLabel[] = vspread(nat.map((p) => ({ id: p.id, y: yAt(fold(p.lon, base)), color: toneOf(p.id, softTone) })), 18, mT + 2, mT + plotH - 2);
  const traLabels: GephemLabel[] = vspread(
    series.filter((s) => s.endY != null).map((s) => ({ id: s.pid, y: s.endY as number, color: s.color })),
    18, mT + 2, mT + plotH - 2,
  );
  return { n, series, monthMarks, yTicks, natLabels, traLabels };
}

export type LifeViewArgs = GephemGeometry & {
  nat: NatalPoint[]; base: number; lifeRate: string; lifeFocus: string;
};
export interface LifeHit { age: number; from: string; to: string; x: number; y: number; }
export interface LifeView {
  rate: number;
  series: GephemSeries[];
  focus: NatalPoint;
  hits: LifeHit[];
  yTicks: Array<{ v: number; y: number }>;
  ageTicks: number[];
  natLabels: GephemLabel[];
  traLabels: GephemLabel[];
  natX: number;
  traX: number;
}

/**
 * 太阳弧生命图(Lebensdiagramm):X=年龄 0..90、Y=折叠黄经。本命因子=水平虚线;
 * 推进因子=斜线(推进位=本命+年龄×速率,同速率→平行线族,跨折叠界断段);
 * 聚焦因子的推进线与各本命线交叉点=该行星图在此岁完成(圆点+悬停读岁)。纯前端零请求。
 */
export function computeLifeView(args: LifeViewArgs): LifeView {
  const { nat, base, lifeRate, lifeFocus, mL, mR, mT, mB, W, H } = args;
  const rate = SA_RATE[lifeRate] || SA_RATE.naibod;
  const MAX_AGE = LIFE_MAX_AGE;
  const plotW = W - mL - mR, plotH = H - mT - mB;
  const xAt = (age: number) => mL + (age / MAX_AGE) * plotW;
  const yAt = (f: number) => mT + (f / base) * plotH;

  // 推进斜线:采样 0..90 步长 0.5,跨折叠界(相邻差>base/2)断段——与行运模式 series 同构。
  const series: GephemSeries[] = nat.map((p) => {
    const color = toneOf(p.id, GEPHEM_SOFT);
    const segs: Array<Array<{ x: number; y: number; f: number }>> = []; let cur: Array<{ x: number; y: number; f: number }> = [];
    for (let age = 0; age <= MAX_AGE; age += 0.5) {
      const f = fold(p.lon + age * rate, base);
      if (cur.length) { const prevF = cur[cur.length - 1].f; if (Math.abs(f - prevF) > base / 2) { segs.push(cur); cur = []; } }
      cur.push({ x: xAt(age), y: yAt(f), f });
    }
    if (cur.length) segs.push(cur);
    const d = segs.map((seg) => seg.map((pt, k) => `${k === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ")).join(" ");
    return { pid: p.id, color, d, endY: yAt(fold(p.lon + MAX_AGE * rate, base)) };
  });

  // 聚焦因子交点:F 推进线与每条本命水平线的相交岁数 = (fold(B−F) + k·base)/rate ≤ 90。
  const focus = nat.find((p) => p.id === lifeFocus) || nat[0];
  const hits: LifeHit[] = [];
  if (focus) {
    nat.forEach((b) => {
      const delta = fold(b.lon - focus.lon, base);
      for (let k = 0; ; k++) {
        const age = (delta + k * base) / rate;
        if (age > MAX_AGE) break;
        if (age >= 0.25) { hits.push({ age, from: focus.id, to: b.id, x: xAt(age), y: yAt(fold(b.lon, base)) }); }
      }
    });
  }

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({ v: (base * t), y: yAt(base * t) }));
  const ageTicks: number[] = []; for (let a = 0; a <= MAX_AGE; a += 10) ageTicks.push(a);

  const natLabels: GephemLabel[] = vspread(nat.map((p) => ({ id: p.id, y: yAt(fold(p.lon, base)), color: toneOf(p.id, GEPHEM_SOFT) })), 18, mT + 2, mT + plotH - 2);
  const traLabels: GephemLabel[] = vspread(series.map((s) => ({ id: s.pid, y: s.endY as number, color: s.color })), 18, mT + 2, mT + plotH - 2);
  const natX = mL + plotW + 8;
  const traX = mL + plotW + 32;
  return { rate, series, focus, hits, yTicks, ageTicks, natLabels, traLabels, natX, traX };
}

// ─────────────────────── 面板 ───────────────────────

const pad2 = (n: number) => String(n).padStart(2, "0");
const dateInputValue = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayInputValue = (offsetDays = 0) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  return dateInputValue(d);
};
export interface UranianGraphicEphemerisProps {
  /** 宿主盘(原版 props.chart):取 .chart.objects/.angles 作本命参考线;可传 chart.result 记录或内层对象 */
  chart?: any;
  /** 宿主星盘参数(chart.params);缺则尝试 chart.chartParams */
  hostParams?: Record<string, any>;
  /** 原版 props.height(缺省 720) */
  height?: number;
  /** Keep the mounted view dormant while another auxiliary view is selected. */
  active?: boolean;
  /** Fill a parent that supplies a bounded desktop height. */
  desktopFill?: boolean;
}

interface TipState { x: number; y: number; id: string; kind: string; color: string; }

export function UranianGraphicEphemeris({ chart, hostParams, height, active = true, desktopFill = false }: UranianGraphicEphemerisProps): React.ReactElement {
  const disp = useMemo(readGraphicEphemerisDisplay, []);
  const [base, setBase] = useState<number>(() => isGraphicEphemerisBase(disp.base) ? disp.base : 90);
  // 太阳弧生命图模式:X 轴改年龄、本命=水平线、推进因子=斜线(同速率→平行线族),交叉=该行星图在何岁完成。
  const [mode, setMode] = useState<"transit" | "life">(disp.mode === "life" ? "life" : "transit");
  const [lifeFocus, setLifeFocus] = useState<string>(disp.lifeFocus || (AstroConst.SUN as string));
  const [lifeRate, setLifeRate] = useState<GephemRateKey>(() => (GEPHEM_RATE_KEYS.indexOf(disp.lifeRate as any) >= 0 ? (disp.lifeRate as GephemRateKey) : "naibod"));
  const [includeMoon, setIncludeMoon] = useState<boolean>(!!disp.includeMoon);
  const [start, setStart] = useState<string>(() => todayInputValue(0));
  const [end, setEnd] = useState<string>(() => todayInputValue(364));
  const [rows, setRows] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [tip, setTip] = useState<TipState | null>(null);
  const [vw, setVw] = useState<number>(() => (typeof window !== "undefined" ? window.innerWidth || 1200 : 1200));
  const [vh, setVh] = useState<number>(() => (typeof window !== "undefined" ? window.innerHeight || 900 : 900));
  const [cw, setCw] = useState(0); // 实测容器内宽(像素空间渲染用)
  const [canvasHeight, setCanvasHeight] = useState(0);
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const chartAreaRef = useRef<HTMLDivElement | null>(null);
  const tipHostRef = useRef<HTMLDivElement | null>(null);

  const saveDisp = useCallback((patch: GephemDisp) => {
    if (patch.base !== undefined) setBase(patch.base);
    if (patch.mode !== undefined) setMode(patch.mode === "life" ? "life" : "transit");
    if (patch.lifeFocus !== undefined) setLifeFocus(patch.lifeFocus);
    if (patch.lifeRate !== undefined) setLifeRate(patch.lifeRate as GephemRateKey);
    if (patch.includeMoon !== undefined) setIncludeMoon(!!patch.includeMoon);
    persistGephemDisp(patch);
  }, []);

  // ephemBase 接线(原版 :129 同款):90°盘切流派/本仓「盘基」控件广播该盘基 → 已挂载实例实时换盘(折叠纯前端,零重取)。
  useEffect(() => {
    const onEphemBase = (e: Event) => {
      const b = (e as CustomEvent).detail ? (e as CustomEvent).detail.base : null;
      if (isGraphicEphemerisBase(b)) saveDisp({ base: b });
    };
    window.addEventListener("horosa-uranian-ephembase", onEphemBase);
    return () => window.removeEventListener("horosa-uranian-ephembase", onEphemBase);
  }, [saveDisp]);

  const measure = useCallback(() => {
    const el = chartAreaRef.current || wrapRef.current;
    if (!el) return;
    const w = el.clientWidth - (el === wrapRef.current ? 16 : 0);
    if (w > 0) setCw((prev) => (Math.abs(w - prev) > 2 ? w : prev));
    const h = chartAreaRef.current?.parentElement?.clientHeight || 0;
    if (h > 0) setCanvasHeight((prev) => (Math.abs(h - prev) > 2 ? h : prev));
  }, []);

  const onResize = useCallback(() => {
    if (typeof window === "undefined") return;
    setVw(window.innerWidth || 1200);
    setVh(window.innerHeight || 900);
    measure();
  }, [measure]);

  useEffect(() => {
    measure();
    window.addEventListener("resize", onResize);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    const target = chartAreaRef.current || wrapRef.current;
    if (target) observer?.observe(target);
    if (chartAreaRef.current?.parentElement) observer?.observe(chartAreaRef.current.parentElement);
    return () => { observer?.disconnect(); window.removeEventListener("resize", onResize); };
  }, [measure, onResize, phone, desktopFill]);
  useEffect(() => { if (active) measure(); }, [active, measure]);

  const planetSet = useMemo(() => graphicEphemerisPlanets(includeMoon), [includeMoon]);

  // 请求基座:宿主参数 → 原版 fieldsToBase 同形(键名/口径一致)。缺出生资料 → paramsReady 挡下(显式提示,不发注定失败的请求)。
  const reqBase = useMemo(
    () => hostParamsToRequestBase(hostParams || (chart && (chart.params || chart.chartParams)) || null),
    [chart, hostParams],
  );
  const reqKey = useMemo(() => JSON.stringify({
    base: reqBase,
    startDate: start ? start.replace(/-/g, "/") : start,
    endDate: end ? end.replace(/-/g, "/") : end,
    planets: planetSet,
  }), [reqBase, start, end, planetSet]);

  useEffect(() => {
    if (!active) return;
    if (!paramsReady(reqBase)) { setNote("请先完善出生信息后查看图形星历"); setRows(null); return; }
    const range = graphicEphemerisRange(start, end);
    if (!range) { setLoading(false); setNote("请选择有效的图形星历起止日期"); setRows(null); return; }
    const payload: Record<string, any> = {
      ...reqBase,
      startDate: range.start.replace(/(?!^)-/g, "/"), endDate: range.end.replace(/(?!^)-/g, "/"),
      startTime: "00:00:00", endTime: "00:00:00",
      planets: planetSet, includeTransits: false,
    };
    Object.keys(payload).forEach((k) => { if (payload[k] === undefined) delete payload[k]; });
    let cancelled = false;
    setLoading(true); setNote(null); setRows(null);
    fetchGraphicEphemerisDailyPositions(payload)
      .then((daily) => {
        if (cancelled) return;
        setRows(daily);
        setLoading(false);
        setNote(daily.length ? null : "该区间无星历数据");
      })
      .catch((err: any) => {
        if (cancelled) return;
        setRows(null);
        setLoading(false);
        setNote(String((err && err.message) || err || "星历获取失败"));
      });
    return () => { cancelled = true; };
  }, [active, reqKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const nat = useMemo(() => natalLines(chart), [chart]);
  const isLife = mode === "life";

  const showTip = useCallback((e: React.MouseEvent, id: string, kind: string) => {
    const host = tipHostRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    setTip({ x: e.clientX - rect.left + host.scrollLeft + 14, y: e.clientY - rect.top + host.scrollTop + 14, id, kind, color: toneOf(id, "#888") });
  }, []);
  const hideTip = useCallback(() => setTip((t) => (t ? null : t)), []);

  // 像素空间渲染(viewBox=像素,width/height=同值像素 → 1:1 不拉伸字形)。
  const W = Math.max(680, Math.round(cw || ((vw || 1280) - 220)));
  const naturalH = Math.max(340, Math.round(Math.min((height || 720) - 66, (vh || 900) - 286)));
  const H = desktopFill && !phone && vw >= 1024 && canvasHeight > 0
    ? Math.min(naturalH, Math.max(240, canvasHeight - 64)) : naturalH;
  const mL = 46, mR = 84, mT = 14, mB = 30;
  const stroke = "var(--horosa-chart-stroke, currentColor)";
  const soft = "var(--horosa-text-soft, var(--text-secondary))";
  const geom: GephemGeometry = { W, H, mL, mR, mT, mB };

  const transitView = useMemo(
    () => (isLife ? null : computeTransitView({ ...geom, rows: rows || [], planets: planetSet, base, nat })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isLife, W, H, rows, planetSet, base, nat],
  );
  const lifeView = useMemo(
    () => (isLife && nat.length ? computeLifeView({ ...geom, nat, base, lifeRate, lifeFocus }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isLife, W, H, nat, base, lifeRate, lifeFocus],
  );

  const plotW = W - mL - mR, plotH = H - mT - mB;
  const natX = mL + plotW + 8;
  const traX = mL + plotW + 32;

  const planetGlyph = (id: string, color: string) => {
    const tnp = AstroText.isUranian(id) && id !== AstroConst.ARIES_POINT;
    if (tnp) return <tspan style={{ fontWeight: 600 }}>{AstroText.uranianGlyph(id)}</tspan>;
    const ch = id === AstroConst.ARIES_POINT ? AstroText.AstroMsg[AstroConst.ARIES] : AstroText.AstroMsg[id];
    if (ch) return <tspan style={{ fontFamily: AstroConst.AstroChartFont }} fill={color}>{ch}</tspan>;
    return <tspan>{AstroText.AstroMsgCN[id] || id}</tspan>;
  };

  const modeControls = <div className="uranian-gephem-button-group">
        {([["transit", "行运星历"], ["life", "太阳弧生命图"]] as const).map(([m, label]) => (
          <Button key={m} size="sm" className="uranian-gephem-toggle" onClick={() => saveDisp({ mode: m })} aria-pressed={mode === m} variant={(mode === m) ? "default" : "outline"} type="button">{label}</Button>
        ))}
      </div>;
  const parameterControls = <>
      {!isLife ? (
        <span className="uranian-gephem-date-range">
          <ShadcnInput unstyled type="date" value={start} aria-label="起始日期" className="uranian-gephem-field"
            onChange={(e) => { if (e.target.value) setStart(e.target.value); }} />
          <span aria-hidden="true">→</span>
          <ShadcnInput unstyled type="date" value={end} aria-label="结束日期" className="uranian-gephem-field"
            onChange={(e) => { if (e.target.value) setEnd(e.target.value); }} />
        </span>
      ) : null}
      <div className="uranian-gephem-button-group">
        {([[90, "90° (H4)"], [45, "45° (H8)"], [22.5, "22.5° (H16)"]] as const).map(([b, label]) => (
          <Button key={label} size="sm" className="uranian-gephem-toggle" onClick={() => saveDisp({ base: b })} data-gephem-base={b} aria-pressed={base === b} variant={(base === b) ? "default" : "outline"} type="button">{label}</Button>
        ))}
      </div>
      {!isLife ? (
        <XQSwitch className="uranian-gephem-moon" size="sm" label="含月亮" checked={includeMoon}
          onChange={value => saveDisp({ includeMoon: value })} />
      ) : null}
      {isLife ? (
        <div className="uranian-gephem-life-controls">
          <span>聚焦因子</span>
          <XQSelect value={lifeFocus} ariaLabel="聚焦因子" className="uranian-gephem-focus"
            onChange={value => saveDisp({ lifeFocus: value })}
            options={nat.map(p => ({ value: p.id, label: planetName(p.id) }))} />
          <span className="uranian-gephem-button-group">
            {([["naibod", "均日弧"], ["cardan", "59′12″"], ["oneDeg", "1°/年"]] as const).map(([r, label]) => (
              <Button key={r} size="sm" className="uranian-gephem-toggle" onClick={() => saveDisp({ lifeRate: r })} aria-pressed={lifeRate === r} variant={(lifeRate === r) ? "default" : "outline"} type="button">{label}</Button>
            ))}
          </span>
        </div>
      ) : (
        <span className="uranian-gephem-explanation">行运行星折叠到盘基,与本命水平线相交≈应期(最长约 366 天/次)</span>
      )}
    </>;
  const standardControls = <div data-workbench-settings="" className="uranian-gephem-controls">{modeControls}{parameterControls}</div>;

  const tipNode = tip ? (
    <div className="uranian-gephem-tooltip" style={{
      position: "absolute", left: tip.x, top: tip.y, pointerEvents: "none", zIndex: 6,
      background: "var(--horosa-surface-solid, var(--card-bg))", color: "var(--horosa-text, var(--text-primary))",
      border: "1px solid var(--horosa-border, rgba(148,163,184,0.4))", borderRadius: 6, padding: "3px 9px",
      fontSize: 13, whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 6, boxShadow: "0 2px 10px rgba(0,0,0,0.18)",
    }}>
      <span style={{ width: 9, height: 9, borderRadius: "50%", background: tip.color, display: "inline-block", flex: "0 0 auto" }} />
      <span>{planetName(tip.id)}（{tip.kind}）</span>
    </div>
  ) : null;

  const natalLineNodes = (view: { natLabels: GephemLabel[] }) => (
    <>
      {nat.map((p, i) => {
        const y = mT + (fold(p.lon, base) / base) * plotH;
        const color = toneOf(p.id, soft);
        return (
          <g key={`n${i}`}>
            <line x1={mL} y1={y} x2={mL + plotW} y2={y} stroke="transparent" strokeWidth={7} style={{ cursor: "pointer" }}
              onMouseMove={(e) => showTip(e, p.id, "本命")} onMouseLeave={hideTip} />
            <line x1={mL} y1={y} x2={mL + plotW} y2={y} stroke={color} strokeWidth={0.9} strokeDasharray="3,3" opacity={0.45} style={{ pointerEvents: "none" }} />
          </g>
        );
      })}
      {view.natLabels.map((l, i) => (
        <g key={`nl${i}`}>
          {Math.abs(l.labelY - l.y) > 1 ? <line x1={mL + plotW} y1={l.y} x2={natX - 1} y2={l.labelY} stroke={l.color} strokeWidth={0.5} opacity={0.4} /> : null}
          <text x={natX} y={l.labelY} dy="0.32em" textAnchor="start" fontSize={17} fill={l.color} stroke="none" opacity={0.9} style={{ cursor: "default", paintOrder: "fill" }}>
            <title>{`${planetName(l.id)}（本命）`}</title>
            {planetGlyph(l.id, l.color)}
          </text>
        </g>
      ))}
    </>
  );

  const plot = <>
      {isLife ? (
        !nat.length ? (
          <div className="uranian-gephem-notice">请先完善出生信息（本命盘就绪后即可查看生命图）</div>
        ) : lifeView ? (
          <>
            {cw > 0 && cw < W ? <div className="uranian-gephem-scroll-hint">左右滑动查看完整图表</div> : null}
            <div ref={tipHostRef} className="uranian-gephem-plot" role="region" aria-label="太阳弧生命图，可水平滚动" tabIndex={0}>
              <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ display: "block", color: stroke }}
                className="xq-chart-renderer xq-chart-renderer-astro">
                <rect x={mL} y={mT} width={plotW} height={plotH} fill="none" stroke={stroke} strokeWidth="1" opacity="0.5" />
                {lifeView.yTicks.map((t, i) => (
                  <g key={`y${i}`}>
                    <line x1={mL} y1={t.y} x2={mL + plotW} y2={t.y} stroke={stroke} strokeWidth="0.6" opacity="0.18" />
                    <text x={mL - 6} y={t.y} dy="0.32em" textAnchor="end" fontSize="10" fill={soft}>{fmtDeg(t.v)}</text>
                  </g>
                ))}
                {lifeView.ageTicks.map((a) => {
                  const ax = mL + (a / LIFE_MAX_AGE) * plotW;
                  return (
                    <g key={`a${a}`}>
                      <line x1={ax} y1={mT} x2={ax} y2={mT + plotH} stroke={stroke} strokeWidth="0.5" opacity="0.12" />
                      <text x={ax} y={mT + plotH + 16} textAnchor="middle" fontSize="9" fill={soft}>{a}岁</text>
                    </g>
                  );
                })}
                {natalLineNodes(lifeView)}
                {lifeView.series.map((s, i) => (
                  <g key={`s${i}`} className="horosa-gephem-line" data-gephem-life-planet={s.pid}>
                    {s.d ? <path className="horosa-gephem-line-hit" d={s.d} fill="none" stroke="transparent" strokeWidth={9} strokeLinejoin="round" style={{ cursor: "pointer" }}
                      onMouseMove={(e) => showTip(e, s.pid, "太阳弧推进")} onMouseLeave={hideTip} /> : null}
                    <path className="horosa-gephem-line-vis" d={s.d} fill="none" stroke={s.color}
                      strokeWidth={s.pid === lifeView.focus.id ? 2.4 : 1.1}
                      opacity={s.pid === lifeView.focus.id ? 0.95 : 0.5} style={{ pointerEvents: "none" }} />
                  </g>
                ))}
                {lifeView.hits.map((h, i) => (
                  <circle key={`h${i}`} className="horosa-gephem-hit" cx={h.x.toFixed(1)} cy={h.y.toFixed(1)} r="3.4"
                    fill="var(--horosa-accent)" stroke="var(--horosa-surface-solid)" strokeWidth="1"
                    style={{ cursor: "pointer" }}
                    onMouseMove={(e) => showTip(e, h.to, `${planetName(h.from)}推进→ · ${h.age.toFixed(1)}岁`)}
                    onMouseLeave={hideTip} />
                ))}
                {lifeView.traLabels.map((l, i) => (
                  <g key={`tl${i}`}>
                    {Math.abs(l.labelY - l.y) > 1 ? <line x1={mL + plotW} y1={l.y} x2={traX - 1} y2={l.labelY} stroke={l.color} strokeWidth={0.5} opacity={0.5} /> : null}
                    <text x={traX} y={l.labelY} dy="0.32em" textAnchor="start" fontSize={19} fontWeight={600} fill={l.color} stroke="none" style={{ cursor: "default", paintOrder: "fill" }}>
                      <title>{`${planetName(l.id)}（推进 90 岁位）`}</title>
                      {planetGlyph(l.id, l.color)}
                    </text>
                  </g>
                ))}
              </svg>
              {tipNode}
            </div>
            <div style={{ color: soft, fontSize: 11, marginTop: 6 }}>
              斜线=太阳弧推进因子（同速率平行线族，加粗=聚焦因子）；虚线=本命参考；金点=聚焦因子推进线与本命线交叉，即该行星图完成之岁（悬停读数）。速率与折叠盘基可调，纯几何推算不取星历。
            </div>
          </>
        ) : null
      ) : note ? (
        <div className="uranian-gephem-notice">{note}</div>
      ) : (
        <>
          {cw > 0 && cw < W ? <div className="uranian-gephem-scroll-hint">左右滑动查看完整图表</div> : null}
          <div ref={tipHostRef} className="uranian-gephem-plot" role="region" aria-label="行运星历图，可水平滚动" tabIndex={0}>
            {loading && !rows ? <div style={{ color: soft, fontSize: 12, marginBottom: 6 }}>取数中…</div> : null}
            <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ display: "block", color: stroke }}
              className="xq-chart-renderer xq-chart-renderer-astro">
              {/* 外框 */}
              <rect x={mL} y={mT} width={plotW} height={plotH} fill="none" stroke={stroke} strokeWidth="1" opacity="0.5" />
              {/* Y 网格 + 刻度 */}
              {transitView!.yTicks.map((t, i) => (
                <g key={`y${i}`}>
                  <line x1={mL} y1={t.y} x2={mL + plotW} y2={t.y} stroke={stroke} strokeWidth="0.6" opacity="0.18" />
                  <text x={mL - 6} y={t.y} dy="0.32em" textAnchor="end" fontSize="10" fill={soft}>{fmtDeg(t.v)}</text>
                </g>
              ))}
              {/* 月份竖网格 */}
              {transitView!.monthMarks.map((mm, i) => (
                <g key={`m${i}`}>
                  <line x1={mm.x} y1={mT} x2={mm.x} y2={mT + plotH} stroke={stroke} strokeWidth="0.5" opacity="0.12" />
                  {i % 2 === 0 ? <text x={mm.x} y={mT + plotH + 16} textAnchor="middle" fontSize="9" fill={soft}>{mm.label}</text> : null}
                </g>
              ))}
              {/* 本命参考线(水平虚线) */}
              {natalLineNodes(transitView!)}
              {/* 行运曲线:加宽透明命中路径承载 hover,可见线在其上。 */}
              {transitView!.series.map((s, i) => (
                <g key={`s${i}`} className="horosa-gephem-line" data-gephem-planet={s.pid}>
                  {s.d ? <path className="horosa-gephem-line-hit" d={s.d} fill="none" stroke="transparent" strokeWidth={9} strokeLinejoin="round" style={{ cursor: "pointer" }}
                    onMouseMove={(e) => showTip(e, s.pid, "行运")} onMouseLeave={hideTip} /> : null}
                  <path className="horosa-gephem-line-vis" d={s.d} fill="none" stroke={s.color} strokeWidth={1.6} opacity={0.92} style={{ pointerEvents: "none" }} />
                </g>
              ))}
              {/* 行运字形(外列,粗,避让 + 连线回末端) */}
              {transitView!.traLabels.map((l, i) => (
                <g key={`tl${i}`}>
                  {Math.abs(l.labelY - l.y) > 1 ? <line x1={mL + plotW} y1={l.y} x2={traX - 1} y2={l.labelY} stroke={l.color} strokeWidth={0.5} opacity={0.5} /> : null}
                  <text x={traX} y={l.labelY} dy="0.32em" textAnchor="start" fontSize={19} fontWeight={600} fill={l.color} stroke="none" style={{ cursor: "default", paintOrder: "fill" }}>
                    <title>{`${planetName(l.id)}（行运）`}</title>
                    {planetGlyph(l.id, l.color)}
                  </text>
                </g>
              ))}
            </svg>
            {tipNode}
          </div>
          <div style={{ color: soft, fontSize: 11, marginTop: 6 }}>
            实线=行运行星(折叠盘基)；虚线=本命参考。右侧内列=本命字形、外列=行运字形(均自动避让,按行星配色)。悬停线或字形显星名。折叠位相交即该硬相位(0/90/180/270)触发期。月亮默认不画(过快)。
          </div>
        </>
      )}
    </>;
  const canvas = <WorkbenchCanvas fit="flow" className="uranian-gephem-canvas"><div ref={chartAreaRef} className="uranian-gephem-content">{plot}</div></WorkbenchCanvas>;
  return <div ref={wrapRef} className="horosa-uranian-gephem" style={wrapStyle}>
    <ResponsiveWorkbench title="图形星历" className="uranian-gephem-workbench" active={active} showDetails={false}
      desktopFill={desktopFill} desktopColumns={desktopFill ? "chart-side" : undefined}
      settings={<div className="uranian-gephem-controls uranian-gephem-mobile-settings">{parameterControls}</div>}
      stage={<><div className="uranian-gephem-mobile-mode">{modeControls}</div>{canvas}</>}
      details={null} desktopContent={desktopFill ? <>{canvas}<aside data-workbench-settings="" className="uranian-gephem-inspector">{standardControls}</aside></> : <>{standardControls}{plot}</>} />
  </div>;
}

// CSS 变量桥接:面板内沿用原版 `var(--horosa-text-soft)` / `var(--horosa-chart-stroke)` 取色语义,
// 本仓无同名全局变量 → 在面板根上就地定义(自定义属性可内联),颜色随主题走本仓既有 token。
const wrapStyle = {
  padding: "4px 8px",
  "--horosa-text-soft": "var(--xy-text-secondary)",
  "--horosa-chart-stroke": "var(--xy-text)",
  "--horosa-text": "var(--xy-text)",
  "--horosa-surface-solid": "var(--xy-surface-raised)",
  "--horosa-border": "var(--xy-border)",
} as React.CSSProperties;
