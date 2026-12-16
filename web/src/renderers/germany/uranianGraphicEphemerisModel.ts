import * as AstroConst from "../astroClassical/astroConst.js";
import * as AstroText from "../astroClassical/astroText.js";
import { SA_RATE } from "../../platform/relative/uranianDial.js";
import { fold, type NatalPoint } from "../../platform/germany/graphicEphemeris";
import { isRecord } from "./uranianDialModel";

export const GEPHEM_PLANET_TONE: Record<string, string> = {
  [AstroConst.SUN]: "#e0a52e",
  [AstroConst.MOON]: "#6f8fd0",
  [AstroConst.MERCURY]: "#e07b39",
  [AstroConst.VENUS]: "#3f9e6a",
  [AstroConst.MARS]: "#d24b46",
  [AstroConst.JUPITER]: "#7b5cbc",
  [AstroConst.SATURN]: "#8a6d3b",
  [AstroConst.URANUS]: "#2f9e9e",
  [AstroConst.NEPTUNE]: "#4a78c2",
  [AstroConst.PLUTO]: "#a85aa8",
  [AstroConst.NORTH_NODE]: "#9a8f5a",
  [AstroConst.SOUTH_NODE]: "#9a8f5a",
  [AstroConst.ASC]: "#5f9e8a",
  [AstroConst.MC]: "#5f9e8a",
};

export function planetName(id: string): string {
  if (AstroText.isUranian(id) && id !== AstroConst.ARIES_POINT) return AstroText.uranianGlyph(id);
  return (AstroText.AstroMsgCN as Record<string, string>)[id] || id;
}

export const GEPHEM_PLANET_TOKEN: Record<string, string> = {
  [AstroConst.SUN]: "var(--xy-chart-aspect-0)", [AstroConst.MOON]: "var(--xy-chart-info)",
  [AstroConst.MERCURY]: "var(--xy-term-dot-summer)", [AstroConst.VENUS]: "var(--xy-chart-aspect-120)",
  [AstroConst.MARS]: "var(--xy-chart-aspect-90)", [AstroConst.JUPITER]: "var(--xy-mewa-purple)",
  [AstroConst.SATURN]: "var(--xy-warning)", [AstroConst.URANUS]: "var(--xy-mewa-cyan)",
  [AstroConst.NEPTUNE]: "var(--xy-mewa-blue)", [AstroConst.PLUTO]: "var(--xy-chart-aspect-180)",
  [AstroConst.NORTH_NODE]: "var(--xy-term-dot-autumn)", [AstroConst.SOUTH_NODE]: "var(--xy-term-dot-autumn)",
  [AstroConst.ASC]: "var(--xy-chart-aspect-60)", [AstroConst.MC]: "var(--xy-chart-aspect-60)",
};

export function themeToneOf(id: string, fallback = "var(--xy-text-secondary)"): string {
  return GEPHEM_PLANET_TOKEN[id] || fallback;
}

export function toneOf(id: string, fallback?: string): string {
  return GEPHEM_PLANET_TONE[id] || (AstroConst.AstroColor as Record<string, string>)[id] || fallback || "#888";
}

export const GEPHEM_SOFT = "var(--xy-text-secondary)";
export const GEPHEM_RATE_KEYS = ["naibod", "cardan", "oneDeg"] as const;
export type GephemRateKey = (typeof GEPHEM_RATE_KEYS)[number];
export const LIFE_MAX_AGE = 90;

const SA_RATE_MAP = SA_RATE as Record<string, number>;

interface FormattableValue {
  format?: (pattern: string) => string;
}

const fv = (fields: unknown, key: string): unknown => {
  if (!isRecord(fields)) return undefined;
  const f = fields[key];
  return isRecord(f) ? f.value : undefined;
};
const fmt = (val: unknown, pattern: string): string | undefined => {
  if (!val || typeof val !== "object") return undefined;
  const fn = (val as FormattableValue).format;
  return typeof fn === "function" ? fn.call(val, pattern) : undefined;
};

export function fieldsToBase(fields: unknown): Record<string, unknown> | null {
  if (!fields) return null;
  return {
    date: fmt(fv(fields, "date"), "YYYY/MM/DD"),
    time: fmt(fv(fields, "time"), "HH:mm:ss"),
    zone: fv(fields, "zone") || "+08:00",
    lat: fv(fields, "lat"),
    lon: fv(fields, "lon"),
    gpsLat: fv(fields, "gpsLat"),
    gpsLon: fv(fields, "gpsLon"),
    hsys: fv(fields, "hsys"),
    zodiacal: fv(fields, "zodiacal"),
    siderealAyanamsa: fv(fields, "siderealAyanamsa"),
  };
}

export function paramsReady(p: unknown): boolean {
  if (!isRecord(p)) return false;
  return ["date", "time", "zone", "lat", "lon"].every((k) => p[k] !== undefined && p[k] !== null && `${p[k]}`.trim() !== "");
}

export function hostParamsToRequestBase(p: unknown): Record<string, unknown> | null {
  if (!isRecord(p)) return null;
  const rawDate = p.date != null ? String(p.date) : undefined;
  const rawTime = p.time != null ? String(p.time) : undefined;
  return {
    date: rawDate !== undefined ? rawDate.replace(/-/g, "/") : undefined,
    time: rawTime !== undefined && /^\d{1,2}:\d{2}$/.test(rawTime) ? `${rawTime}:00` : rawTime,
    zone: p.zone || "+08:00",
    lat: p.latitude ?? p.lat,
    lon: p.longitude ?? p.lon,
    gpsLat: p.gpsLat,
    gpsLon: p.gpsLon,
    hsys: p.hsys,
    zodiacal: p.zodiacal,
    siderealAyanamsa: p.siderealAyanamsa,
  };
}

export interface GephemGeometry {
  W: number; H: number; mL: number; mR: number; mT: number; mB: number;
}
export interface GephemSeries { pid: string; color: string; d: string; endY: number | null; }
export interface GephemLabel { id: string; y: number; color: string; labelY: number; }
export interface DailyPositionPoint { lon: number }
export interface DailyEphemerisRow {
  date?: string;
  positions?: Record<string, DailyPositionPoint | undefined>;
}

export type TransitViewArgs = GephemGeometry & {
  rows: DailyEphemerisRow[]; planets: string[]; base: number; nat: NatalPoint[];
};
export interface TransitView {
  n: number;
  series: GephemSeries[];
  monthMarks: Array<{ x: number; label: string }>;
  yTicks: Array<{ v: number; y: number }>;
  natLabels: GephemLabel[];
  traLabels: GephemLabel[];
}

export const fmtDeg = (v: number): string =>
  (Number.isInteger(v) ? `${v}°` : `${v.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}°`);

function vspread<T extends { y: number }>(items: T[], minGap: number, lo: number, hi: number): Array<T & { labelY: number }> {
  const s: Array<T & { labelY: number }> = items
    .toSorted((a, b) => a.y - b.y)
    .map((item) => ({ ...item, labelY: item.y }));
  let prev = -Infinity;
  s.forEach((it) => { const g = Math.max(it.y, prev + minGap); it.labelY = g; prev = g; });
  const over = s.length ? s[s.length - 1].labelY - hi : 0;
  if (over > 0) s.forEach((it) => { it.labelY = Math.max(lo, it.labelY - over); });
  return s;
}

export function computeTransitView(args: TransitViewArgs): TransitView {
  const { rows, planets, base, nat, mL, mR, mT, mB, W, H } = args;
  const plotW = W - mL - mR, plotH = H - mT - mB;
  const n = rows.length;
  const xAt = (i: number) => mL + (n <= 1 ? 0 : (i / (n - 1)) * plotW);
  const yAt = (f: number) => mT + (f / base) * plotH;

  const series: GephemSeries[] = planets.map((pid) => {
    const color = toneOf(pid);
    const segs: Array<Array<{ x: number; y: number; f: number }>> = [];
    let cur: Array<{ x: number; y: number; f: number }> = [];
    for (let i = 0; i < n; i++) {
      const pos = rows[i].positions && rows[i].positions?.[pid];
      if (!pos || !Number.isFinite(Number(pos.lon))) { if (cur.length) { segs.push(cur); cur = []; } continue; }
      const f = fold(pos.lon, base);
      if (cur.length) { const prevF = cur[cur.length - 1].f; if (Math.abs(f - prevF) > base / 2) { segs.push(cur); cur = []; } }
      cur.push({ x: xAt(i), y: yAt(f), f });
    }
    if (cur.length) segs.push(cur);
    const d = segs.map((seg) => seg.map((p, k) => `${k === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")).join(" ");
    const last = rows[n - 1] && rows[n - 1].positions && rows[n - 1].positions?.[pid];
    return { pid, color, d, endY: last ? yAt(fold(last.lon, base)) : null };
  });

  const monthMarks: Array<{ x: number; label: string }> = [];
  let lastMonth: string | null = null;
  for (let i = 0; i < n; i++) {
    const ym = (rows[i].date || "").slice(0, 7);
    if (ym && ym !== lastMonth) { lastMonth = ym; monthMarks.push({ x: xAt(i), label: ym.replace("-", "/") }); }
  }

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({ v: base * t, y: yAt(base * t) }));
  const softTone = GEPHEM_SOFT;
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

export function computeLifeView(args: LifeViewArgs): LifeView {
  const { nat, base, lifeRate, lifeFocus, mL, mR, mT, mB, W, H } = args;
  const rate = SA_RATE_MAP[lifeRate] || SA_RATE_MAP.naibod;
  const MAX_AGE = LIFE_MAX_AGE;
  const plotW = W - mL - mR, plotH = H - mT - mB;
  const xAt = (age: number) => mL + (age / MAX_AGE) * plotW;
  const yAt = (f: number) => mT + (f / base) * plotH;

  const series: GephemSeries[] = nat.map((p) => {
    const color = toneOf(p.id, GEPHEM_SOFT);
    const segs: Array<Array<{ x: number; y: number; f: number }>> = [];
    let cur: Array<{ x: number; y: number; f: number }> = [];
    for (let age = 0; age <= MAX_AGE; age += 0.5) {
      const f = fold(p.lon + age * rate, base);
      if (cur.length) { const prevF = cur[cur.length - 1].f; if (Math.abs(f - prevF) > base / 2) { segs.push(cur); cur = []; } }
      cur.push({ x: xAt(age), y: yAt(f), f });
    }
    if (cur.length) segs.push(cur);
    const d = segs.map((seg) => seg.map((pt, k) => `${k === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ")).join(" ");
    return { pid: p.id, color, d, endY: yAt(fold(p.lon + MAX_AGE * rate, base)) };
  });

  const focus = nat.find((p) => p.id === lifeFocus) || nat[0];
  const hits: LifeHit[] = [];
  if (focus) {
    nat.forEach((b) => {
      const delta = fold(b.lon - focus.lon, base);
      for (let k = 0; ; k++) {
        const age = (delta + k * base) / rate;
        if (age > MAX_AGE) break;
        if (age >= 0.25) hits.push({ age, from: focus.id, to: b.id, x: xAt(age), y: yAt(fold(b.lon, base)) });
      }
    });
  }

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({ v: base * t, y: yAt(base * t) }));
  const ageTicks: number[] = [];
  for (let a = 0; a <= MAX_AGE; a += 10) ageTicks.push(a);

  const natLabels: GephemLabel[] = vspread(nat.map((p) => ({ id: p.id, y: yAt(fold(p.lon, base)), color: toneOf(p.id, GEPHEM_SOFT) })), 18, mT + 2, mT + plotH - 2);
  const traLabels: GephemLabel[] = vspread(series.map((s) => ({ id: s.pid, y: s.endY as number, color: s.color })), 18, mT + 2, mT + plotH - 2);
  return { rate, series, focus, hits, yTicks, ageTicks, natLabels, traLabels, natX: mL + plotW + 8, traX: mL + plotW + 32 };
}

const pad2 = (n: number) => String(n).padStart(2, "0");
export const dateInputValue = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const todayInputValue = (offsetDays = 0) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  return dateInputValue(d);
};

export function buildEphemerisPlainModel(mode: "transit" | "life", base: number, hitsCount: number, seriesCount: number) {
  return {
    eyebrow: `图形星历 · ${mode === "life" ? "太阳弧终生线" : "行运交叉线"}`,
    headline: mode === "life"
      ? `终生太阳弧推运图（${base}° 折叠 · 命中 ${hitsCount} 处交叉点）`
      : `行运图形星历（${base}° 折叠 · ${seriesCount} 条实算星轨）`,
    lead: mode === "life"
      ? "把一生 0–90 岁的太阳弧推进画成斜线族，与水平本命虚线的每一个金色交点，都对应某组行星图精确成真的年份。"
      : "将行星走过的弧度折入同一纵轴，实线为流年行运、虚线为本命参考：实线穿过虚线的时刻，即为 0°/90°/180°/270° 硬相位精准触发窗口。",
    guideLine: "斜线与水平本命虚线的交点，直接用视觉呈现硬相位精准触发的月份或流年岁数",
    metrics: [
      { label: "展示模式", value: mode === "life" ? "太阳弧终生" : "行运星历", tone: "accent" as const },
      { label: "折叠盘基", value: `${base}°` },
      { label: "聚焦曲线", value: mode === "life" ? `${hitsCount} 交点` : `${seriesCount} 条` },
      { label: "快速读法", value: "线交即应期" },
    ],
    highlights: [
      {
        id: "geph-1",
        label: "如何一眼找到关键月份/年份？",
        badge: "看交点",
        tone: "angular" as const,
        detail: "悬停任意曲线交点或金色圆点即可读取星名与精准时刻；多条慢行星同时密集交汇的年份，往往是人生大转折期。",
      },
      {
        id: "geph-2",
        label: "为什么折叠成 90° 或 45°？",
        badge: "硬相位合并",
        tone: "shift" as const,
        detail: "在 90° 纵轴上，合相、刑相、冲相统统落在同一水平线上，省去逐月翻星历表的繁琐。",
      },
    ],
    primerTitle: "图形星历读盘导览",
    primerPoints: [
      "横轴是时间（月份或 0–90 岁），纵轴是折叠后的黄经度数。",
      "可随时在左侧/参数栏切换「行运」看近期月度节奏，或切「终生太阳弧」看一生关键岁数。",
    ],
    aiPrompts: [
      {
        label: "解读当前图形星历里的密集交汇窗口",
        prompt: `请结合我当前量化盘图形星历（${mode === "life" ? "终生太阳弧模式" : "行运模式"}，${base}° 折叠盘基）的特征，帮我梳理近期与关键年份的触发重点。`,
      },
    ],
    proSwitchText: "切回全宽专业视图，细调折叠盘基、聚焦因子、时间跨度与星历曲线",
  };
}
