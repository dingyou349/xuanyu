/**
 * [mobile] 世俗占星（mundane）适配层 —— 原版 `utils/request` + `utils/constants` 的移动端等价入口。
 *
 * 原版调用形：`request(`${Constants.ServerRoot}/astroextra/xxx`, { body: JSON.stringify(p), timeoutMs })`。
 * 移动端没有原版本地服务：本模块把**原版端点路径**逐一映射到本仓已验收的 Rust 端点
 * （`astro_predictive_native` / `universal_backend_rpc`），并返回与原版同形的响应包装
 * （外层 `{ Result }`，与原版 `(data && data.Result) ? data.Result : data` 的取法一致）。
 *
 * 桌面走进程内 RPC；浏览器自动改走同源代理的本地 Rust 服务（/predict/native）。
 * 纪律：未列出的端点、服务不可用一律 fail-closed 抛错（调用方渲染「需后端」），
 * 绝不以本地近似值冒充后端结果。
 */
import { invokeUniversalBackendRpc } from "../tauriBridge";
import { invokeAstroPredictiveNative } from "../../direction/astroPredictiveNativeRpc";
import { MUNDANE_BACKEND_HINT, MUNDANE_ENDPOINT_MAP, ServerRoot } from "./nativeConstants";
import { civilInputDateToSlash } from "../calendar/civilCalendar";

export { MUNDANE_BACKEND_HINT, MUNDANE_ENDPOINT_MAP, ServerRoot };

export class MundaneBackendUnavailableError extends Error {
  readonly endpoint: string;
  constructor(endpoint: string, reason?: string) {
    super(`${MUNDANE_BACKEND_HINT}（${endpoint}${reason ? `：${reason}` : ""}）`);
    this.name = "MundaneBackendUnavailableError";
    this.endpoint = endpoint;
  }
}

function predictive(method: string, params: Record<string, unknown>): Promise<any> {
  // 桌面走专用命令；网页解包 /predict/native 信封并保留后端错误。
  return invokeAstroPredictiveNative("astro_predictive_native", { method, params });
}

/** 原版端点路径（含 ServerRoot 前缀或裸路径）。 */
function endpointPathOf(url: string): string {
  const raw = String(url || "");
  const at = raw.indexOf("/astroextra/");
  if (at >= 0) return raw.slice(at);
  const jieqi = raw.indexOf("/jieqi");
  return jieqi >= 0 ? raw.slice(jieqi) : raw;
}

function parseBody(init: any): Record<string, any> {
  const body = init && init.body;
  if (body == null) return {};
  if (typeof body === "string") {
    try {
      const parsed = JSON.parse(body);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof body === "object" ? body : {};
}

/**
 * 星历事件：原版 /astroextra/ephemeris 一个端点同时回逐日行/入座/留驻/朔望/日月食/行运触发/
 * 升落/现象/偕日。本仓 `universal_backend_rpc("astroextra/ephemeris")` 即该端点原版逐函数移植
 * （build_ephemeris），请求包形状与 momentPipeline 发出的完全一致，直接透传，不做本地近似。
 */
async function fetchEphemerisEvents(p: Record<string, any>) {
  const res = await invokeUniversalBackendRpc<any>("astroextra/ephemeris", p);
  if (!res || res.ResultCode !== 0 || !res.Result) {
    throw new MundaneBackendUnavailableError("/astroextra/ephemeris", "原生星历端点返回错误");
  }
  const r = res.Result;
  return {
    lunarPhases: r.lunarPhases || [],
    ingresses: r.ingresses || [],
    stations: r.stations || [],
    eclipses: r.eclipses || [],
    dailyPositions: r.dailyPositions || [],
    transitAspects: r.transitAspects || [],
    riseSet: r.riseSet || [],
    phenomena: r.phenomena || [],
    heliacal: r.heliacal || [],
    limits: (r.params && r.params.limits) || null,
  };
}

/**
 * 原版 `AstroExtraCommon.chartParams(chartObj)` 的移动端等价：从本盘 Result 取出生参数。
 * 缺出生日期一律返回 null（调用方显式「未取数」，不发注定失败的请求）。
 * 本轮请求的命盘来自本仓原生 /chart（params.zodiacal 为 "Tropical"/"Sidereal" 文案），
 * 这里按原版请求包口径折算回 0/1，其余键随盘透传（orbs/orbScale/界系/宗派缓冲…）。
 */
export function chartParamsForAnalysis(
  result: any,
  fallback?: { zone?: string; lat?: number | string; lon?: number | string },
): Record<string, any> | null {
  const params = (result && result.params) || {};
  const birth = String(params.birth || "").trim();
  const parts = birth.split(/\s+/);
  const date = String(params.date || parts[0] || "").trim();
  if (!date) return null;
  const time = String(params.time || parts[1] || "12:00:00");
  const zone = String(params.zone || (fallback && fallback.zone) || "+00:00");
  const lat = params.lat != null ? params.lat : fallback && fallback.lat;
  const lon = params.lon != null ? params.lon : fallback && fallback.lon;
  if (lat == null || lon == null) return null;
  const sidereal = params.zodiacal === 1 || params.zodiacal === "1"
    || String(params.zodiacal || "").toLowerCase() === "sidereal";
  const out: Record<string, any> = {
    date,
    time,
    ad: params.ad !== undefined ? params.ad : 1,
    zone,
    lat,
    lon,
    hsys: params.hsys !== undefined ? params.hsys : 0,
    zodiacal: sidereal ? 1 : 0,
    siderealAyanamsa: params.siderealAyanamsa !== undefined ? params.siderealAyanamsa : "",
    tradition: false,
    predictive: false,
  };
  for (const key of [
    "orbs", "orbScale", "termsVariant", "leoBoundFirst", "geminiBoundEmended", "triplicity",
    "westNodeType", "westLilithType", "sectBuffer", "lotReversal", "houseCuspAdvance",
    "voidClassical", "planetaryHourMethod", "sunriseMode", "userAyanT0", "userAyanDeg",
  ]) {
    if (params[key] !== undefined && params[key] !== null) out[key] = params[key];
  }
  return out;
}

/** 原版 /astroextra/analysis（analyze_chart 全量：patterns/almutem/恒星命中/古典格局/行星时/埃及历…）。 */
async function fetchAnalysis(p: Record<string, any>) {
  const res = await invokeUniversalBackendRpc<any>("astroextra/analysis", p);
  if (!res || res.ResultCode !== 0 || !res.Result) {
    throw new MundaneBackendUnavailableError("/astroextra/analysis", "原生分析端点返回错误");
  }
  return res.Result;
}

/** 契约层返照时刻：date 是 "YYYY-MM-DD HH:mm:ss"，date/time 另见 dirParams；解析不了返回 null。 */
function returnMomentOf(res: any): { datetime: string; date: string; time: string } | null {
  const stamp = typeof res?.date === "string" ? res.date.trim() : "";
  if (!stamp) return null;
  const [d, t = ""] = stamp.split(" ");
  return {
    datetime: stamp,
    date: typeof res?.dirParams?.date === "string" && res.dirParams.date ? res.dirParams.date : d,
    time: typeof res?.dirParams?.time === "string" && res.dirParams.time ? res.dirParams.time : t,
  };
}
/** 契约层返照盘上升：dirChart.chart.objects 里 id==="Asc" 的 lon（新形状无 asc / jd / returnParams）。 */
function returnAscOf(res: any): number | null {
  const objects = res?.dirChart?.chart?.objects;
  if (!Array.isArray(objects)) return null;
  const asc = objects.find((o: any) => o && o.id === "Asc");
  return asc && typeof asc.lon === "number" && Number.isFinite(asc.lon) ? asc.lon : null;
}
/** 太阳返照：原版 /astroextra/returns 逐行回 { solarReturn, solarAsc, lunarReturn }；契约层回单次返照对象，此处如实换算。 */
async function fetchReturns(p: Record<string, any>) {
  const startYear = Number(p.startYear);
  if (!Number.isFinite(startYear)) throw new MundaneBackendUnavailableError("/astroextra/returns", "缺少 startYear");
  const targetDate = `${startYear}/01/01`;
  const [solar, lunar] = await Promise.all([
    predictive("solar_lunar_return", { ...p, returnType: "solar", targetDate }),
    predictive("solar_lunar_return", { ...p, returnType: "lunar", targetDate }).catch(() => null),
  ]);
  const solarMoment = returnMomentOf(solar);
  if (!solarMoment) throw new MundaneBackendUnavailableError("/astroextra/returns", "返照端点未返回时刻");
  const lunarMoment = returnMomentOf(lunar);
  const asc = returnAscOf(solar);
  const signIdx = asc == null ? null : Math.floor(((asc % 360) + 360) % 360 / 30);
  const SIGN_NAMES = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
  return {
    rows: [{
      // jd / returnParams 在契约层回包里已不存在，故不再提供（缺就是缺，不补常数）。
      solarReturn: solarMoment,
      solarAsc: asc == null ? null : { lon: asc, sign: SIGN_NAMES[signIdx as number], signlon: ((asc % 30) + 30) % 30 },
      lunarReturn: lunarMoment,
    }],
  };
}

/**
 * 原版 `request(url, init)` 的移动端实现。返回 `{ Result }`（原版响应包装）。
 * @param url 形如 `${ServerRoot}/astroextra/...`
 * @param init `{ body: string|object, timeoutMs?, silent? }`
 */
export default async function request(url: string, init?: any): Promise<any> {
  const endpoint = endpointPathOf(url);
  const mapped = MUNDANE_ENDPOINT_MAP[endpoint];
  if (!mapped) throw new MundaneBackendUnavailableError(endpoint || String(url), "未登记的端点");
  const p = parseBody(init);
  let result: any;
  switch (endpoint) {
    case "/astroextra/ephemeris":
      result = await fetchEphemerisEvents(p);
      break;
    case "/astroextra/analysis":
      result = await fetchAnalysis(p);
      break;
    case "/astroextra/eclipsedetail":
      result = await predictive("eclipse_detail", {
        date: civilInputDateToSlash(p.date),
        time: p.time || "00:00:00",
        zone: p.zone || "+08:00",
        eclipseKind: p.eclipseKind || "solar",
      });
      break;
    case "/astroextra/greatconj":
      result = await predictive("great_conjunctions", { startYear: p.startYear, endYear: p.endYear });
      break;
    case "/astroextra/planetcycles":
      result = await predictive("planet_cycles", {
        startYear: p.startYear, endYear: p.endYear, p1: p.p1, p2: p.p2,
        aspect: p.aspect, ...(p.center ? { center: p.center } : {}),
      });
      break;
    case "/astroextra/barbault":
      result = await predictive("barbault", { startYear: p.startYear, endYear: p.endYear, stepMonths: p.stepMonths, planets: p.planets,...(p.harm!==undefined?{harm:p.harm}:{}) });
      break;
    case "/astroextra/returns":
      result = await fetchReturns(p);
      break;
    case "/astroextra/progressions":
      result = await predictive("progressions", { ...p, targetDate: civilInputDateToSlash(p.targetDate) });
      break;
    case "/astroextra/relocation":
      result = await predictive("relocation", { ...p, relocLat: p.relocLat, relocLon: p.relocLon });
      break;
    default:
      throw new MundaneBackendUnavailableError(endpoint, "适配层未实现");
  }
  return { ResultCode: 0, Result: result };
}

/** 原版 `/jieqi` 精确节气种子（MundaneMain 入宫盘/四季盘用）；回 `{ [term]: { term, time } }`。 */
export async function fetchPreciseJieqiSeed(params: Record<string, any>): Promise<Record<string, any> | null> {
  const year = Number(params && params.year);
  if (!Number.isFinite(year)) throw new MundaneBackendUnavailableError("/jieqi", "缺少年份");
  const zone = (params && params.zone) || "+08:00";
  const wanted: string[] = Array.isArray(params && params.jieqis) && params.jieqis.length
    ? params.jieqis
    : ["春分", "夏至", "秋分", "冬至"];
  const res = await invokeUniversalBackendRpc<any>("jieqi/24-real-swiss", { year, zone });
  if (res?.ResultCode !== 0) throw new MundaneBackendUnavailableError("/jieqi", "原生节气端点返回错误");
  const rows = res?.Result?.fenzhi?.terms;
  if (!Array.isArray(rows) || rows.length !== 24) throw new MundaneBackendUnavailableError("/jieqi", "原生节气数据不完整");
  const seed: Record<string, any> = {};
  rows.forEach((row: any) => {
    const term = row?.jieqi;
    if (!term) return;
    seed[term] = { term, time: row.time, solarLongitude: row.solarLongitude };
  });
  if (!wanted.every((t) => seed[t] && seed[t].time)) return null;
  return seed;
}
