/**
 * 占星地图（ACG）面板数据模型 —— 移动端外壳（非原版代码，仅取数/校验/组装）。
 *
 * 【线数据来源 · 关键事实】原版 ACG 行星线不是前端算的：AstroAcg 请求 `${ServerRoot}/location/acg`
 *   → astrostudysrv AcgController → AstroHelper.getAcg → Python astropy/astrostudy/acg/ACGraph.py
 *   （flatlib + Swiss Ephemeris）→ 响应回前端，由 AcgD3Map（本目录逐字随包）画线。
 *   本仓未移植该引擎 → 本模型只做三件事：
 *     ① 从宿主传入的 chart 里找出**真实后端响应**（结构校验，缺字段即视为未取数）；
 *     ② 用原版 AstroAcg.genParams（逐字随包）产出该盘的请求参数（仅展示/转发，不本地算线）；
 *     ③ 把真实响应组装成线表/解读行（解读文案来自随包 interpretations.zh）。
 *   拿不到响应一律显式「未取数」，绝不以近似算法、示例或估算值冒充行星线。
 */
import AstroAcg from "./AstroAcg.jsx";
import { Angles, AstroLines, getAllLines } from "./AcgHelper.js";
import { getInterp, PLANET_ANGLE } from "./interpretations.zh.js";
import { convertLatToStr, convertLonToStr } from "../../planetarium/planetariumHelpers";

/** 原版后端路由（AcgController#/location/acg、/location/acgpoint）。移动端由本机 Rust 引擎承接同名端点。 */
export const ACG_ROUTE = "/location/acg";
export const ACG_POINT_ROUTE = "/location/acgpoint";
export const ACG_EVENT_ROUTE = "/location/acgevent";

/** 本机引擎说明（面板与测试共用一句真话）。 */
export const ACG_BACKEND_NOTE =
  "ACG 行星线由本机原生 Rust 引擎实算（原版 astrostudy/acg/ACGraph.py 逐函数移植 + Swiss Ephemeris，端点 /location/acg）。"
  + "非原生环境或引擎返回失败时一律「未取数」，不以近似算法、示例或估算值冒充。";

export const ACG_POINT_NOTE =
  "落点分析（此地迁移四轴/宫尖/敏感点）与世运事件同为本机原生端点（/location/acgpoint、/location/acgevent）。"
  + "无响应或未命中即为「未取数」，不伪造命中。";

export const ACG_ANGLE_ORDER = ["mc", "ic", "asc", "desc"] as const;
export type AcgAngle = (typeof ACG_ANGLE_ORDER)[number];

/** 与 vendored AcgD3Map 的 ANGLE_CONST 同源（Angles = [ASC, DESC, MC, IC]）。 */
export const ACG_ANGLE_CONST: Record<AcgAngle, string> = {
  asc: Angles[0], desc: Angles[1], mc: Angles[2], ic: Angles[3],
};

export const ACG_ANGLE_CN: Record<AcgAngle, string> = { mc: "中天", ic: "天底", asc: "上升", desc: "下降" };

/** 原版天体中文名（AcgD3Map / AcgPointPanel / AcgReferencePanel 各持一份同表，此处按 AstroLines 顺序同式重建）。 */
export const ACG_PLANET_CN: Record<string, string> = {
  Sun: "太阳", Moon: "月亮", Mercury: "水星", Venus: "金星", Mars: "火星", Jupiter: "木星",
  Saturn: "土星", Uranus: "天王星", Neptune: "海王星", Pluto: "冥王星",
  "North Node": "北交点", "South Node": "南交点", Chiron: "凯龙星",
  "Dark Moon": "莉莉丝", "Purple Clouds": "紫炁",
  Ceres: "谷神星", Pallas: "智神星", Juno: "婚神星", Vesta: "灶神星", Eris: "阋神星",
};

export interface AcgLinePoint {
  lat: number;
  lon: number;
}

export interface AcgPlanetData {
  ra: number;
  decl: number;
  lon: number;
  lat: number;
  sidLon?: number | null;
  oob?: boolean;
  zenith?: { lat: number; lon: number } | null;
  lines?: {
    mc?: { lon?: number | null } | null;
    ic?: { lon?: number | null } | null;
    asc?: AcgLinePoint[] | null;
    desc?: AcgLinePoint[] | null;
    ls?: AcgLinePoint[] | null;
  } | null;
}

export interface AcgData {
  meta: {
    gmst?: number;
    obliquity?: number;
    jd?: number;
    birth?: { lat: number; lon: number };
    mode?: string;
    coord?: string;
    [key: string]: unknown;
  };
  planets: Record<string, AcgPlanetData>;
  geo?: Record<string, AcgLinePoint[]>;
  eclipse?: AcgEclipseData | null;
}

export interface AcgEclipseData {
  which: "prenatal" | "postnatal";
  filter: "any" | "central";
  jd: number;
  daysFromBirth: number;
  type: "total" | "annular" | "hybrid" | "partial";
  central: boolean;
  greatest: AcgLinePoint;
  magnitude: number;
  widthKm: number | null;
  track: AcgLinePoint[];
  north?: AcgLinePoint[] | null;
  south?: AcgLinePoint[] | null;
  utc: string;
  local: string;
}

export interface AcgPointHit {
  planet: string;
  angle: string;
  orb?: number;
  [key: string]: unknown;
}

export interface AcgPointReport {
  lat: number;
  lon: number;
  orb?: number;
  hits?: AcgPointHit[];
  [key: string]: unknown;
}

export interface AcgPanelInput {
  chart?: unknown;
  dateStr?: string;
  timeStr?: string;
  zone?: string;
  lon?: number | string;
  lat?: number | string;
}

interface AcgPageCtor {
  new (props: { fields: unknown }): {
    genParams: () => Record<string, unknown>;
    snapshotUiState: (report: AcgPointReport | null) => Record<string, unknown>;
    state: { orb: number };
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

/** Validate the optional path independently, so a bad overlay cannot discard a real base map. */
export function isRealAcgEclipse(value: unknown, which: unknown, filter: unknown): value is AcgEclipseData {
  const e = asRecord(value);
  if (!e || e.which !== which || e.filter !== filter) return false;
  const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  const point = (v: unknown) => {
    const p = asRecord(v);
    return !!p && finite(p.lat) && Math.abs(p.lat) <= 90 && finite(p.lon) && Math.abs(p.lon) <= 180;
  };
  if (!["prenatal", "postnatal"].includes(String(e.which)) || !["any", "central"].includes(String(e.filter))
    || !["total", "annular", "hybrid", "partial"].includes(String(e.type)) || typeof e.central !== "boolean"
    || (e.type === "partial" && e.central) || (filter === "central" && !e.central)
    || !finite(e.jd) || !finite(e.daysFromBirth) || !finite(e.magnitude) || e.magnitude < 0
    || !(e.widthKm === null || (finite(e.widthKm) && e.widthKm >= 0)) || !point(e.greatest)
    || !Array.isArray(e.track) || e.track.length < 2 || !e.track.every(point)
    || typeof e.utc !== "string" || !e.utc.trim() || typeof e.local !== "string" || !e.local.trim()) return false;
  if ((which === "prenatal" && e.daysFromBirth > 0) || (which === "postnatal" && e.daysFromBirth < 0)) return false;
  // A real central track may have no recoverable envelope near a polar limit.
  return [e.north, e.south].every(line => line == null || (Array.isArray(line) && line.every(point)));
}

/** 真实后端 ACG 响应的结构校验（缺 meta.birth / planets / 四线字段即不算取到数）。 */
export function isRealAcgData(value: unknown): value is AcgData {
  const obj = asRecord(value);
  if (!obj) return false;
  const meta = asRecord(obj.meta);
  const planets = asRecord(obj.planets);
  if (!meta || !planets) return false;
  const birth = asRecord(meta.birth);
  if (!birth || typeof birth.lat !== "number" || typeof birth.lon !== "number") return false;
  const ids = Object.keys(planets);
  if (!ids.length) return false;
  return ids.some((id) => {
    const p = asRecord(planets[id]);
    const lines = p ? asRecord(p.lines) : null;
    if (!lines) return false;
    const mc = asRecord(lines.mc);
    const asc = lines.asc;
    return (!!mc && typeof mc.lon === "number") || (Array.isArray(asc) && asc.length > 0);
  });
}

/** 从宿主 chart 里找出真实 ACG 响应（原版宿主为 loc/LocAstroMain → AstroAcg，响应经 setAcgSnapshot 发布）。 */
export function findAcgData(chart: unknown): AcgData | null {
  const root = asRecord(chart);
  if (!root) return null;
  const result = asRecord(root.result);
  const candidates = [result?.acg, root.acg, root.acgData, result?.acgData, root.result];
  for (const candidate of candidates) {
    if (isRealAcgData(candidate)) return candidate;
  }
  return null;
}

export function isRealAcgPointReport(value: unknown): value is AcgPointReport {
  const obj = asRecord(value);
  if (!obj) return false;
  if (typeof obj.lat !== "number" || typeof obj.lon !== "number") return false;
  return Array.isArray(obj.hits) || asRecord(obj.relocAngles) !== null || Array.isArray(obj.cusps);
}

export function findAcgPointReport(chart: unknown): AcgPointReport | null {
  const root = asRecord(chart);
  if (!root) return null;
  const result = asRecord(root.result);
  const candidates = [result?.acgPoint, root.acgPoint, result?.pointReport];
  for (const candidate of candidates) {
    if (isRealAcgPointReport(candidate)) return candidate;
  }
  return null;
}

/** Accept the decimal and directional coordinates used by chart records. */
function acgCoordinate(value: unknown, latitude: boolean): { number: number; direction?: string } | null {
  const limit = latitude ? 90 : 180;
  if (typeof value === "number") return Number.isFinite(value) && Math.abs(value) <= limit ? { number: value } : null;
  const text = String(value ?? "").trim().toLowerCase();
  const match = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(text);
  if (match) {
    const degree = Number(match[1]), minute = Number(match[3]), second = Number(match[4] || 0);
    if (!(latitude ? /[ns]/ : /[ew]/).test(match[2]) || minute >= 60 || second >= 60) return null;
    const absolute = degree + minute / 60 + second / 3600;
    if (absolute > limit) return null;
    return { number: /[sw]/.test(match[2]) ? -absolute : absolute, direction: text };
  }
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) && Math.abs(number) <= limit ? { number } : null;
}

/** 缺失的出生输入项（面板据此显式「未取数」且不画图）。 */
export function acgMissingInputs(input: AcgPanelInput): string[] {
  const missing: string[] = [];
  if (!input.dateStr) missing.push("出生日期");
  if (!input.timeStr) missing.push("出生时刻");
  if (!input.zone) missing.push("时区");
  if (!acgCoordinate(input.lat, true)) missing.push("出生纬度");
  if (!acgCoordinate(input.lon, false)) missing.push("出生经度");
  return missing;
}

/** 与原版 AstroAcg 的字段包同形（date/time 只暴露 format/ad/zone，供逐字随包的 fieldsToParams 使用）。 */
export function buildAcgFields(input: AcgPanelInput): Record<string, unknown> {
  const rawDate = String(input.dateStr || "");
  const dateParts = /^([+-]?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(rawDate);
  const date = dateParts ? `${dateParts[1]}/${dateParts[2]}/${dateParts[3]}` : rawDate;
  const time = input.timeStr || "";
  const lat = acgCoordinate(input.lat, true);
  const lon = acgCoordinate(input.lon, false);
  const latStr = lat?.direction ?? convertLatToStr(lat?.number ?? 0);
  const lonStr = lon?.direction ?? convertLonToStr(lon?.number ?? 0);
  const params = asRecord(asRecord(input.chart)?.params) || {};
  const ad = params.ad ?? 1;
  return {
    date: { value: { ad, zone: input.zone, format: (fmt: string) => fmt === "YYYY-MM-DD HH:mm:ss" ? `${date.replace(/\//g, "-")} ${time}` : date } },
    time: { value: { format: () => time } },
    lat: { value: latStr },
    lon: { value: lonStr },
    gpsLat: { value: params.gpsLat ?? latStr },
    gpsLon: { value: params.gpsLon ?? lonStr },
    name: { value: params.name ?? "" },
    pos: { value: params.pos ?? params.cityName ?? "" },
  };
}

/**
 * 该盘的 ACG 请求参数 —— 走逐字随包的 AstroAcg.genParams（原版口径：mode/lsMode/geodetic/hsys/坐标…）。
 * 仅供展示与转发；本仓不据此本地算线。输入不全或原版模块不可用时返回 null。
 */
export function acgRequestParams(input: AcgPanelInput): Record<string, unknown> | null {
  return acgRequestContext(input)?.params ?? null;
}

/** Read the same saved settings and calculations as the map without mounting a page. */
export function acgRequestContext(input: AcgPanelInput) {
  if (acgMissingInputs(input).length) return null;
  try {
    const Page = AstroAcg as unknown as AcgPageCtor;
    const page = new Page({ fields: buildAcgFields(input) });
    return { params: page.genParams(), orb: page.state.orb, snapshotUiState: page.snapshotUiState };
  } catch {
    return null;
  }
}

export interface AcgLineRow {
  lineId: string;
  planet: string;
  angle: AcgAngle;
  planetCN: string;
  angleCN: string;
  /** mc/ic 为经度；asc/desc 为赤道附近锚点（原版标注锚点口径：|lat| 最小点）。 */
  value: number | AcgLinePoint | null;
  display: string;
  points: number;
  interp: string;
}

export function fmtAcgLon(v: number): string {
  return `${Math.abs(v).toFixed(2)}°${v >= 0 ? "E" : "W"}`;
}

export function fmtAcgLat(v: number): string {
  return `${Math.abs(v).toFixed(2)}°${v >= 0 ? "N" : "S"}`;
}

/** 升/降线是曲线：取 |lat| 最小点（赤道附近）作代表点 —— 与 AcgD3Map 标注锚点同口径。 */
export function acgAnchorPoint(pts: AcgLinePoint[] | null | undefined): AcgLinePoint | null {
  if (!Array.isArray(pts) || !pts.length) return null;
  let best = pts[0];
  for (let i = 1; i < pts.length; i += 1) {
    if (Math.abs(pts[i].lat) < Math.abs(best.lat)) best = pts[i];
  }
  return best;
}

export function acgLineRows(data: AcgData, lines: Iterable<string>): AcgLineRow[] {
  const active = new Set(lines);
  const rows: AcgLineRow[] = [];
  for (const planet of AstroLines) {
    const p = data.planets[planet];
    if (!p || !p.lines) continue;
    for (const angle of ACG_ANGLE_ORDER) {
      const lineId = `${planet}:${ACG_ANGLE_CONST[angle]}`;
      if (!active.has(lineId)) continue;
      if (angle === "mc" || angle === "ic") {
        const lon = p.lines[angle]?.lon;
        if (typeof lon !== "number") continue;
        rows.push({
          lineId, planet, angle,
          planetCN: ACG_PLANET_CN[planet] || planet, angleCN: ACG_ANGLE_CN[angle],
          value: lon, display: fmtAcgLon(lon), points: 0,
          interp: getInterp(planet, ACG_ANGLE_CONST[angle]),
        });
      } else {
        const pts = p.lines[angle];
        if (!Array.isArray(pts) || !pts.length) continue;
        const anchor = acgAnchorPoint(pts);
        rows.push({
          lineId, planet, angle,
          planetCN: ACG_PLANET_CN[planet] || planet, angleCN: ACG_ANGLE_CN[angle],
          value: anchor,
          display: anchor ? `${fmtAcgLat(anchor.lat)} ${fmtAcgLon(anchor.lon)}` : "—",
          points: pts.length,
          interp: getInterp(planet, ACG_ANGLE_CONST[angle]),
        });
      }
    }
  }
  return rows;
}

export { Angles, AstroLines, getAllLines };
