/* [mobile-election-adapter] 择日合参的真实数据编排层。
 *
 * 四段合参的数据源（与原版 ElectionMain / returnCharts 同口径）：
 *   1. 本命合参        —— 本命 Result × 择日 Result → buildFacts + vendored natalIntegration（纯本地）
 *   2. 回归盘与主限    —— returnCharts 的日/月返求根（逐次 calculateChartNative）
 *                         + astro_predictive_native(primary_direction) 的真实主限行
 *   3. 时势合参        —— astroextra/ephemeris 朔望/日月食 + jieqi/24-real-swiss 春分
 *                         + 每个事件时刻 calculateChartNative
 *   4. 逐时/14日扫描   —— workflow.generateCandidates 生成候选 → 每候选真实排盘 → runElection 评分排名
 *
 * 本层只做参数搬运/编排，不生成任何盘面或判定数值。任一真实端点失败都抛出带端点名的错误，
 * 由面板显式「未取数」；绝不返回估算时刻或空结果冒充成功。
 */
import { invokeAstroPredictiveNative } from "../../direction/astroPredictiveNativeRpc";
import { buildFacts } from "../../renderers/astroClassical/chartFacts.js";
import { fetchReturnSet } from "./returnCharts.js";
import { generateCandidates, rankResults } from "./workflow.js";
import { runElection } from "./electionEngine.js";
import moment from "./adapters/momentCompat.js";
import { validateSiderealAyanamsa } from "../../renderers/astroSettings/astroCustomAyanamsa";
import {
  ElectionAstroUnavailableError,
  calculateElectionChart,
  chartAtMoment,
} from "./adapters/nativeAstro";
import { fetchMundaneEvents } from "../mundane/momentPipeline.js";
import { fetchPreciseJieqiSeed } from "../mundane/nativeRequest";
import { civilInputDateToSlash, parseCivilInputDate } from "../calendar/civilCalendar";
import type { ZeriSavedSearchRange } from "../zeri/zeriCase";

export type ElectionGeo = {
  zone: string;
  lat: string | number;
  lon: string | number;
  gpsLat?: string | number;
  gpsLon?: string | number;
  hsys?: number;
  zodiacal?: number;
  siderealAyanamsa?: string;
  userAyanT0?: number;
  userAyanDeg?: number;
  tradition?: number;
  backendOverrides?: Record<string, unknown>;
};

export type ScanRow = {
  label: string;
  moment: string;
  idx: number;
  score: number;
  grade: string;
  crit: number;
  high: number;
};

export type ScanResult = {
  rows: ScanRow[];
  errors: Array<{ label: string; moment: string; message: string }>;
  done: number;
  total: number;
  cancelled: boolean;
};

export type ReturnSetResult = {
  solar: { momentStr: string; facts: any } | null;
  lunar: { momentStr: string; facts: any } | null;
};

export type PdHit = {
  promissor: string;
  significator: string;
  method: string;
  date: string;
  deltaDays: number;
};

export type MundaneSetResult = {
  set: { ingress: any; newMoon: any; fullMoon: any; eclipse: any };
  missing: string[];
  events: { newMoon: string | null; fullMoon: string | null; eclipse: string | null; ingress: string | null };
};

const p2 = (value: number | string) => String(value).padStart(2, "0");

function firstPresent(...values: any[]): any {
  return values.find((value) => value !== undefined && value !== null && String(value).trim() !== "");
}

export function normalizeDateText(raw: any): string {
  const m = /^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})/.exec(String(raw == null ? "" : raw).trim());
  if (!m) return "";
  return `${m[1]}-${p2(m[2])}-${p2(m[3])}`;
}

export function normalizeTimeText(raw: any): string {
  const m = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/.exec(String(raw == null ? "" : raw).trim());
  if (!m) return "";
  return `${p2(m[1])}:${p2(m[2])}:${p2(m[3] || "0")}`;
}

/** 盘面参数里的真实起盘时刻（date/birth + time）；缺则 null。 */
export function momentOfResult(result: any): string | null {
  const p = (result && result.params) || {};
  const birth = String(p.birth || "").trim().split(/[ T]/);
  const date = normalizeDateText(firstPresent(p.date, birth[0]));
  const time = normalizeTimeText(firstPresent(p.time, birth[1]));
  if (!date || !time) return null;
  return `${date} ${time}`;
}

export function momentKey(dateStr: string, timeStr: string): string | null {
  const date = normalizeDateText(dateStr);
  const time = normalizeTimeText(timeStr);
  return date && time ? `${date} ${time}` : null;
}

/** 原版 fetchChart 请求包口径：本命出生参数（缺任一真实地点/时区 → null，绝不填默认地点）。 */
export function natalParamsOf(
  result: any,
  fallback?: Record<string, any>,
): Record<string, any> | null {
  const p: Record<string, any> = { ...(fallback || {}) };
  // 盘面 params 优先，但空串不覆盖调用方传入的真实地点（Rust 回传的 params 常把 lat/lon 留空）。
  Object.entries((result && result.params) || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== "") p[key] = value;
  });
  const birth = String(p.birth || "").trim().split(/[ T]/);
  const date = normalizeDateText(firstPresent(p.date, birth[0]));
  const time = normalizeTimeText(firstPresent(p.time, birth[1]));
  const zone = firstPresent(p.zone);
  const lat = firstPresent(p.lat, p.latitude, p.gpsLat);
  const lon = firstPresent(p.lon, p.longitude, p.gpsLon);
  if (!date || !time || !zone || lat === undefined || lon === undefined) return null;
  const out: Record<string, any> = {
    ad: date.startsWith('-') ? -1 : p.ad != null ? p.ad : 1,
    date: civilInputDateToSlash(date),
    time,
    zone,
    lat,
    lon,
    hsys: p.hsys != null ? p.hsys : 0,
    zodiacal: p.zodiacal != null ? p.zodiacal : 0,
    siderealAyanamsa: p.siderealAyanamsa != null ? p.siderealAyanamsa : "",
    tradition: 1,
  };
  if (p.gpsLat != null) out.gpsLat = p.gpsLat;
  if (p.gpsLon != null) out.gpsLon = p.gpsLon;
  // The custom sidereal frame belongs to the natal chart; retain it when
  // requesting primary directions, including the legacy options shape.
  if (String(p.siderealAyanamsa || "").toLowerCase() === "user") {
    for (const key of ["userAyanT0", "userAyanDeg"]) {
      const value = p[key] !== undefined ? p[key] : p.options?.[key];
      if (value !== undefined && value !== null) out[key] = value;
    }
  }
  for (const key of ["termsVariant", "leoBoundFirst", "geminiBoundEmended", "triplicity", "sectBuffer", "lotReversal", "houseCuspAdvance", "voidClassical"]) {
    if (p[key] !== undefined && p[key] !== null) out[key] = p[key];
  }
  return out;
}

/** 择日时刻起盘参数（与点「按择日时刻排盘」一致）。 */
export function electionChartParams(dateText: string, timeText: string, geo: ElectionGeo): Record<string, any> {
  const date = normalizeDateText(dateText);
  const time = normalizeTimeText(timeText);
  if (!date || !time) throw new ElectionAstroUnavailableError("择日日期/时刻无效（需 YYYY-MM-DD 与 HH:mm:ss）");
  if (!geo || !geo.zone || firstPresent(geo.lat) === undefined || firstPresent(geo.lon) === undefined) {
    throw new ElectionAstroUnavailableError("择日盘缺少真实时区/经纬度");
  }
  const custom = validateSiderealAyanamsa(geo.zodiacal, geo.siderealAyanamsa, geo.userAyanT0, geo.userAyanDeg);
  return {
    ad: date.startsWith('-') ? -1 : 1,
    date: civilInputDateToSlash(date),
    time,
    zone: geo.zone,
    lat: geo.lat,
    lon: geo.lon,
    hsys: geo.hsys != null ? geo.hsys : 0,
    zodiacal: geo.zodiacal != null ? geo.zodiacal : 0,
    siderealAyanamsa: geo.siderealAyanamsa || "",
    tradition: geo.tradition != null ? geo.tradition : 1,
    predictive: 0,
    pdaspects: [0, 60, 90, 120, 180],
    ...(geo.backendOverrides || {}),
    ...(custom || {}),
  };
}

/** 本命盘起盘参数（合参四段共用；结果带原始 params，保证 natalIntegration 可读出生日期）。 */
export async function calculateElectionChartForMoment(
  dateText: string,
  timeText: string,
  geo: ElectionGeo,
  name = "择日盘",
): Promise<any> {
  return await calculateElectionChart(electionChartParams(dateText, timeText, geo), name);
}

/** PerChart runs the full point roster for the selected Tianxing chart. */
export function calculateTianxingSelectedChart(date: string, time: string, geo: ElectionGeo): Promise<any> {
  return calculateElectionChartForMoment(date, time, { ...geo, tradition: 0 }, "天星择日");
}

/** Use the full first and last selected minutes for an election search. */
export function tianxingSearchRequest(
  cfg: ZeriSavedSearchRange,
  geo: { gpsLat?: unknown; gpsLon?: unknown; lat?: unknown; lon?: unknown; zone?: string },
  options: Record<string, unknown> | undefined,
  conditions: unknown,
) {
  const gpsLat = Number(geo.gpsLat ?? geo.lat), gpsLon = Number(geo.gpsLon ?? geo.lon);
  if (!Number.isFinite(gpsLat) || !Number.isFinite(gpsLon)) {
    throw new Error("请填写搜索地点的经纬度后重试。");
  }
  const asSeconds = (value: string, seconds: string) => /^\d{2}:\d{2}$/.test(value) ? `${value}:${seconds}` : value;
  return {
    ...options, startDate: cfg.startDate, startTime: asSeconds(cfg.startTime || "00:00", "00"),
    endDate: cfg.endDate, endTime: asSeconds(cfg.endTime || "23:59", "59"),
    zone: geo.zone || "+08:00", gpsLat, gpsLon, conditions,
  };
}

/** 回归盘（日返/月返）：自择日时刻回推最近一次精确回归。 */
export async function fetchElectionReturnSet(
  natalResult: any,
  electionMomentStr: string,
  fieldsLike: ElectionGeo,
): Promise<ReturnSetResult> {
  if (!moment(electionMomentStr, "YYYY-MM-DD HH:mm:ss").isValid()) {
    throw new ElectionAstroUnavailableError(`择日时刻无效：${electionMomentStr}`);
  }
  const natalFacts = buildFacts(natalResult);
  if (!natalFacts || !natalFacts.planets.sun || !natalFacts.planets.moon) {
    throw new ElectionAstroUnavailableError("本命盘缺太阳/月亮黄经，无法求回归时刻");
  }
  if (natalFacts.planets.sun.lon == null || natalFacts.planets.moon.lon == null) {
    throw new ElectionAstroUnavailableError("本命盘缺太阳/月亮黄经，无法求回归时刻");
  }
  const result: any = await fetchReturnSet(natalFacts, electionMomentStr, fieldsLike);
  if (!result || (!result.solar && !result.lunar)) {
    throw new ElectionAstroUnavailableError("回归盘求根未返回日返/月返（真实排盘未取数）");
  }
  return result;
}

/**
 * 主限命中：走真实 `astro_predictive_native(method:"primary_direction")` 双通道端点，
 * 取端点 `pd`（兼容旧 `pdlist`）行 [degree, promissor, significator, method, date]（与 Windows 原版
 * /chart → predictives.primaryDirection 的行字段一致），过滤择日日期 ±windowDays。
 * 与 vendored fetchPdHitsNearElection 的差别：端点失败/结构缺失抛错，不静默返回 []。
 */
export async function fetchElectionPdHits(
  natalParams: Record<string, any>,
  electionDateStr: string,
  opts?: { pdMethod?: string; pdTimeKey?: string; windowDays?: number; limit?: number },
): Promise<PdHit[]> {
  const o = opts || {};
  if (!natalParams || !natalParams.date || !natalParams.time) {
    throw new ElectionAstroUnavailableError("缺完整本命出生参数，不能请求主限");
  }
  const params = {
    ...natalParams,
    predictive: 1,
    includePrimaryDirection: true,
    pdtype: 0,
    showPdBounds: 0,
    pdMethod: o.pdMethod || "core_alchabitius",
    pdTimeKey: ({ Cardan: "Cardano", Placidus: "Ptolemy" } as Record<string, string>)[o.pdTimeKey || ""]
      || o.pdTimeKey || "Ptolemy",
    pdDirect: 1,
    pdConverse: 0,
    pdAntiscia: 0,
    pdTerms: 0,
    pdaspects: [0, 60, 90, 120, 180],
  };
  let envelope: any;
  try {
    envelope = await invokeAstroPredictiveNative<any>("astro_predictive_native", {
      method: "primary_direction",
      params,
    });
  } catch (reason) {
    const detail = reason instanceof Error ? reason.message : String(reason);
    throw new ElectionAstroUnavailableError(`主限端点失败（astro_predictive_native·primary_direction）：${detail}`);
  }
  const code = envelope && envelope.ResultCode;
  if (code !== undefined && code !== null && Number(code) !== 0) {
    throw new ElectionAstroUnavailableError(
      `主限端点返回错误（astro_predictive_native·primary_direction）：${envelope.message || envelope.code || `ResultCode ${code}`}`,
    );
  }
  const R = envelope && envelope.Result !== undefined ? envelope.Result : envelope;
  const rows = Array.isArray(R?.pd) ? R.pd : Array.isArray(R?.pdlist) ? R.pdlist : null;
  if (!rows) {
    throw new ElectionAstroUnavailableError("主限端点未返回 pd 或 pdlist 行（真实主限未取数）");
  }
  const elec = moment(normalizeDateText(electionDateStr), "YYYY-MM-DD");
  if (!elec.isValid()) throw new ElectionAstroUnavailableError(`择日日期无效：${electionDateStr}`);
  const win = o.windowDays || 240;
  const out: PdHit[] = [];
  rows.forEach((row: any) => {
    if (!Array.isArray(row) || !row[4]) return;
    const d = moment(String(row[4]).split(/[ T]/)[0], "YYYY-MM-DD");
    if (!d.isValid()) return;
    const delta = d.diff(elec, "days");
    if (!Number.isFinite(delta) || Math.abs(delta) > win) return;
    out.push({
      promissor: String(row[1] || ""),
      significator: String(row[2] || ""),
      method: String(row[3] || ""),
      date: String(row[4]).split(/[ T]/)[0],
      deltaDays: delta,
    });
  });
  return out.sort((a, b) => Math.abs(a.deltaDays) - Math.abs(b.deltaDays)).slice(0, o.limit || 8);
}

function addDaysToYmd(dateText: string, days: number): string {
  const d = moment(normalizeDateText(dateText), "YYYY-MM-DD");
  if (!d.isValid()) return "";
  return d.add(days, "days").format("YYYY-MM-DD");
}

/**
 * 时势合参（原版 ElectionMain.fetchMundaneSet 同口径）：
 *   前一次新月/满月（近 45 日事件）+ 前一次日/月食（近 220 日）+ 当年春分入宫盘（jieqi/24-real-swiss），
 *   每个事件时刻用真实排盘 independently 起盘后交给 vendored mundaneIntegration。
 */
export async function fetchElectionMundaneSet(
  baseDateStr: string,
  geo: ElectionGeo,
): Promise<MundaneSetResult> {
  const baseDate = normalizeDateText(baseDateStr);
  if (!baseDate) throw new ElectionAstroUnavailableError("缺择日日期，不能拉时势盘");
  if (!geo || !geo.zone || firstPresent(geo.lat) === undefined || firstPresent(geo.lon) === undefined) {
    throw new ElectionAstroUnavailableError("时势合参缺少真实时区/经纬度");
  }
  const common = {
    zone: geo.zone,
    lat: geo.lat,
    lon: geo.lon,
    gpsLat: geo.gpsLat != null ? geo.gpsLat : geo.lat,
    gpsLon: geo.gpsLon != null ? geo.gpsLon : geo.lon,
  };
  const lunations = await fetchMundaneEvents({
    startDate: addDaysToYmd(baseDate, -45),
    endDate: baseDate,
    ...common,
    kinds: ["lunations"],
  });
  if (lunations.err) {
    throw new ElectionAstroUnavailableError("时势星历端点失败（astroextra/ephemeris·lunations）");
  }
  const newMoons = (lunations.lunations || []).filter((item: any) => item.phase === "New Moon");
  const fullMoons = (lunations.lunations || []).filter((item: any) => item.phase === "Full Moon");
  const lastNew = newMoons[newMoons.length - 1];
  const lastFull = fullMoons[fullMoons.length - 1];

  const eclipses = await fetchMundaneEvents({
    startDate: addDaysToYmd(baseDate, -220),
    endDate: baseDate,
    ...common,
    kinds: ["eclipses"],
  });
  if (eclipses.err) {
    throw new ElectionAstroUnavailableError("时势星历端点失败（astroextra/ephemeris·eclipses）");
  }
  const eclipseList = eclipses.eclipses || [];
  const lastEclipse = eclipseList[eclipseList.length - 1];

  const missing: string[] = [];
  const factsAt = async (label: string, momentStr: string | undefined): Promise<any> => {
    if (!momentStr) {
      missing.push(`${label}（星历未返回该事件时刻）`);
      return null;
    }
    try {
      const result = await chartAtMoment(momentStr, geo);
      const facts = buildFacts(result);
      if (!facts) {
        missing.push(`${label}（该时刻排盘未返回可判读 facts）`);
        return null;
      }
      return facts;
    } catch (reason) {
      const detail = reason instanceof Error ? reason.message : String(reason);
      missing.push(`${label}（${detail}）`);
      return null;
    }
  };

  const [newMoonF, fullMoonF, eclipseF] = await Promise.all([
    factsAt("前一次新月图", lastNew && lastNew.localTime),
    factsAt("前一次满月图", lastFull && lastFull.localTime),
    factsAt("前一次日/月食图", lastEclipse && lastEclipse.localTime),
  ]);

  let ingressF: any = null;
  let ingressMoment: string | null = null;
  try {
    const year = parseCivilInputDate(baseDate)?.year;
    const seed = await fetchPreciseJieqiSeed({
      year,
      ad: year && year < 0 ? -1 : 1,
      zone: geo.zone,
      lon: geo.lon,
      lat: geo.lat,
      gpsLat: common.gpsLat,
      gpsLon: common.gpsLon,
      timeAlg: 0,
      jieqis: ["春分"],
    });
    const hit = seed && seed["春分"];
    if (hit && hit.time) {
      ingressMoment = String(hit.time);
      ingressF = await factsAt("当年春分入宫盘", ingressMoment);
    } else {
      missing.push("当年春分入宫盘（jieqi/24-real-swiss 未返回春分时刻）");
    }
  } catch (reason) {
    const detail = reason instanceof Error ? reason.message : String(reason);
    missing.push(`当年春分入宫盘（${detail}）`);
  }

  const set = { ingress: ingressF, newMoon: newMoonF, fullMoon: fullMoonF, eclipse: eclipseF };
  if (!set.ingress && !set.newMoon && !set.fullMoon && !set.eclipse) {
    throw new ElectionAstroUnavailableError(`时势盘全部事件未取数：${missing.join("；") || "无事件"}`);
  }
  return {
    set,
    missing,
    events: {
      newMoon: (lastNew && lastNew.localTime) || null,
      fullMoon: (lastFull && lastFull.localTime) || null,
      eclipse: (lastEclipse && lastEclipse.localTime) || null,
      ingress: ingressMoment,
    },
  };
}

export type ScanOptions = {
  mode: "hours" | "days";
  baseMoment: string;
  geo: ElectionGeo;
  topicId: string;
  runOpts?: Record<string, any>;
  natalFacts?: ReturnType<typeof buildFacts>;
  castChart?: (moment: string, geo: ElectionGeo) => Promise<any>;
  concurrency?: number;
  isCancelled?: () => boolean;
  onProgress?: (progress: { done: number; total: number }) => void;
};

/**
 * 逐时/14 日真实择优扫描。上限 24 个候选（本日 6–22 时 = 17；未来 14 日 = 14），
 * 并发 3 个真实排盘、可取消、逐候选进度。单候选失败进入 errors，不伪造分数。
 */
export async function runElectionScan(options: ScanOptions): Promise<ScanResult> {
  const { mode, baseMoment, geo, topicId, runOpts, natalFacts, castChart = chartAtMoment, isCancelled, onProgress } = options;
  const base = moment(baseMoment, "YYYY-MM-DD HH:mm:ss");
  if (!base.isValid()) throw new ElectionAstroUnavailableError(`扫描基准时刻无效：${baseMoment}`);
  if (!geo || !geo.zone || firstPresent(geo.lat) === undefined || firstPresent(geo.lon) === undefined) {
    throw new ElectionAstroUnavailableError("择优扫描缺少真实时区/经纬度");
  }
  const candidates: any[] = generateCandidates(
    base,
    mode,
    mode === "hours" ? { startHour: 6, endHour: 22 } : { days: 14 },
  );
  if (!candidates.length) throw new ElectionAstroUnavailableError("候选时刻生成失败");
  if (candidates.length > 24) throw new ElectionAstroUnavailableError(`候选时刻超过上限（${candidates.length} > 24）`);

  const total = candidates.length;
  let done = 0;
  let cursor = 0;
  const rows: ScanRow[] = [];
  const errors: ScanResult["errors"] = [];
  const cancelled = () => !!isCancelled && isCancelled();
  const concurrency = Math.max(1, Math.min(options.concurrency || 3, total));

  const worker = async () => {
    for (;;) {
      if (cancelled()) return;
      const index = cursor;
      cursor += 1;
      if (index >= total) return;
      const candidate = candidates[index];
      const momentStr = candidate.dt.format("YYYY-MM-DD HH:mm:ss");
      try {
        const chart = await castChart(momentStr, geo);
        if (cancelled()) return;
        let report: any;
        try {
          report = runElection(chart, topicId, natalFacts || null, null, runOpts || {});
        } catch (reason) {
          const detail = reason instanceof Error ? reason.message : String(reason);
          throw new Error(`判定引擎异常：${detail}`);
        }
        if (!report || !report.overall) throw new Error("判定引擎未返回总评");
        rows.push({
          label: candidate.label,
          moment: momentStr,
          idx: candidate.idx,
          score: Number(report.overall.score),
          grade: String(report.overall.gradeCn || report.overall.grade || ""),
          crit: (report.hard_flags || []).filter((flag: any) => flag.severity === "critical").length,
          high: (report.hard_flags || []).filter((flag: any) => flag.severity === "high").length,
        });
      } catch (reason) {
        if (cancelled()) return;
        errors.push({
          label: candidate.label,
          moment: momentStr,
          message: reason instanceof Error ? reason.message : String(reason),
        });
      }
      done += 1;
      onProgress?.({ done, total });
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return {
    rows: rankResults(rows),
    errors,
    done,
    total,
    cancelled: cancelled(),
  };
}

export { moment as electionMoment };
