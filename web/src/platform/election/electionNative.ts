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
import { yieldToMain } from "../yieldToMain";
import { buildFacts } from "../../renderers/astroClassical/chartFacts.js";
import { fetchReturnSet } from "./returnCharts.js";
import { generateCandidates, rankResults } from "./workflow.js";
import { runElection } from "./electionEngine.js";
import moment from "./adapters/momentCompat.js";
import { ElectionAstroUnavailableError, chartAtMoment } from "./adapters/nativeAstro";
import { fetchMundaneEvents } from "../mundane/momentPipeline.js";
import { fetchPreciseJieqiSeed } from "../mundane/nativeRequest";
import { parseCivilInputDate } from "../calendar/civilCalendar";
import {
  addDaysToYmd,
  asRecord,
  calculateElectionChartForMoment,
  calculateTianxingSelectedChart,
  electionChartParams,
  firstPresent,
  momentKey,
  momentOfResult,
  natalParamsOf,
  normalizeDateText,
  normalizeTimeText,
  tianxingSearchRequest,
  type ElectionFacts,
  type ElectionGeo,
  type ElectionNatalParams,
  type MundaneSetResult,
  type PdHit,
  type ReturnSetResult,
  type ScanResult,
  type ScanRow,
  type UnknownRecord,
} from "./electionNativeParams";

export {
  calculateElectionChartForMoment,
  calculateTianxingSelectedChart,
  electionChartParams,
  momentKey,
  momentOfResult,
  natalParamsOf,
  normalizeDateText,
  normalizeTimeText,
  tianxingSearchRequest,
  type ElectionGeo,
  type ElectionNatalParams,
  type MundaneSetResult,
  type PdHit,
  type ReturnSetResult,
  type ScanResult,
  type ScanRow,
};

interface MundaneEventItem {
  phase?: string;
  localTime?: string;
}

interface ScanCandidate {
  label: string;
  idx: number;
  dt: { format(pattern: string): string };
}

interface ElectionReportLike {
  overall?: { score?: unknown; gradeCn?: unknown; grade?: unknown };
  hard_flags?: Array<{ severity?: string }>;
}

/** 回归盘（日返/月返）：自择日时刻回推最近一次精确回归。 */
export async function fetchElectionReturnSet(
  natalResult: unknown,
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
  const result = (await fetchReturnSet(natalFacts, electionMomentStr, fieldsLike)) as ReturnSetResult | null;
  if (!result || (!result.solar && !result.lunar)) {
    throw new ElectionAstroUnavailableError("回归盘暂无数据，请重试");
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
  natalParams: UnknownRecord,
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
  let envelope: UnknownRecord;
  try {
    const raw = await invokeAstroPredictiveNative<unknown>("astro_predictive_native", {
      method: "primary_direction",
      params,
    });
    envelope = asRecord(raw);
  } catch (reason) {
    const detail = reason instanceof Error ? reason.message : String(reason);
    throw new ElectionAstroUnavailableError(`主限计算暂未完成：${detail}`);
  }
  const code = envelope.ResultCode;
  if (code !== undefined && code !== null && Number(code) !== 0) {
    throw new ElectionAstroUnavailableError(
      typeof envelope.message === "string" && envelope.message ? envelope.message : "主限计算暂未完成，请稍后重试",
    );
  }
  const resultObj = envelope.Result !== undefined ? asRecord(envelope.Result) : envelope;
  const rows = Array.isArray(resultObj.pd)
    ? resultObj.pd
    : Array.isArray(resultObj.pdlist)
      ? resultObj.pdlist
      : null;
  if (!rows) {
    throw new ElectionAstroUnavailableError("主限端点未返回有效数据，请稍后重试");
  }
  const elec = moment(normalizeDateText(electionDateStr), "YYYY-MM-DD");
  if (!elec.isValid()) throw new ElectionAstroUnavailableError(`择日日期无效：${electionDateStr}`);
  const win = o.windowDays || 240;
  const out: PdHit[] = [];
  rows.forEach((row: unknown) => {
    if (!Array.isArray(row) || !row[4]) return;
    const d = moment(String(row[4]).split(/[ T]/)[0], "YYYY-MM-DD");
    if (!d.isValid()) return;
    const delta = d.diff(elec, "days");
    if (!Number.isFinite(delta) || Math.abs(delta) > win) return;
    out.push({
      promissor: String(row[1] || ""),
      significator: String(row[2] || ""),
      method: String(row[3] || ""),
      date: String(row[4]).split(/[ T]/)[0]!,
      deltaDays: delta,
    });
  });
  return out.sort((a, b) => Math.abs(a.deltaDays) - Math.abs(b.deltaDays)).slice(0, o.limit || 8);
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
  const lunations = (await fetchMundaneEvents({
    startDate: addDaysToYmd(baseDate, -45),
    endDate: baseDate,
    ...common,
    kinds: ["lunations"],
  })) as { err?: unknown; lunations?: MundaneEventItem[] };
  if (lunations.err) {
    console.error("[electionNative] 时势星历端点失败: astroextra/ephemeris·lunations", lunations.err);
    throw new ElectionAstroUnavailableError("朔望星历数据暂未就绪，请稍后重试");
  }
  const newMoons = (lunations.lunations || []).filter((item) => item.phase === "New Moon");
  const fullMoons = (lunations.lunations || []).filter((item) => item.phase === "Full Moon");
  const lastNew = newMoons[newMoons.length - 1];
  const lastFull = fullMoons[fullMoons.length - 1];

  const eclipses = (await fetchMundaneEvents({
    startDate: addDaysToYmd(baseDate, -220),
    endDate: baseDate,
    ...common,
    kinds: ["eclipses"],
  })) as { err?: unknown; eclipses?: MundaneEventItem[] };
  if (eclipses.err) {
    console.error("[electionNative] 时势星历端点失败: astroextra/ephemeris·eclipses", eclipses.err);
    throw new ElectionAstroUnavailableError("日月食星历数据暂未就绪，请稍后重试");
  }
  const eclipseList = eclipses.eclipses || [];
  const lastEclipse = eclipseList[eclipseList.length - 1];

  const missing: string[] = [];
  const factsAt = async (label: string, momentStr: string | undefined): Promise<ElectionFacts | null> => {
    if (!momentStr) {
      missing.push(`${label}（星历未返回该事件时刻）`);
      return null;
    }
    try {
      const result = await chartAtMoment(momentStr, geo);
      const facts = buildFacts(result);
      if (!facts) {
        missing.push(`${label}（该时刻排盘数据不完整）`);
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

  let ingressF: ElectionFacts | null = null;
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
      missing.push("当年春分入宫盘（暂未获取到春分时刻）");
    }
  } catch (reason) {
    const detail = reason instanceof Error ? reason.message : String(reason);
    missing.push(`当年春分入宫盘（${detail}）`);
  }

  const set = { ingress: ingressF, newMoon: newMoonF, fullMoon: fullMoonF, eclipse: eclipseF };
  if (!set.ingress && !set.newMoon && !set.fullMoon && !set.eclipse) {
    throw new ElectionAstroUnavailableError(`时势盘暂无可用事件数据：${missing.join("；") || "无事件"}`);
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
  runOpts?: UnknownRecord;
  natalFacts?: ElectionFacts;
  castChart?: (moment: string, geo: ElectionGeo) => Promise<unknown>;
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
  const candidates = generateCandidates(
    base,
    mode,
    mode === "hours" ? { startHour: 6, endHour: 22 } : { days: 14 },
  ) as ScanCandidate[];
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
      const candidate = candidates[index]!;
      const momentStr = candidate.dt.format("YYYY-MM-DD HH:mm:ss");
      try {
        const chart = await castChart(momentStr, geo);
        if (cancelled()) return;
        let report: ElectionReportLike | null;
        try {
          report = runElection(chart, topicId, natalFacts || null, null, runOpts || {}) as ElectionReportLike | null;
        } catch (reason) {
          const detail = reason instanceof Error ? reason.message : String(reason);
          throw new Error(`判定引擎异常：${detail}`, { cause: reason });
        }
        if (!report || !report.overall) throw new Error("判定引擎未返回总评");
        rows.push({
          label: candidate.label,
          moment: momentStr,
          idx: candidate.idx,
          score: Number(report.overall.score),
          grade: String(report.overall.gradeCn || report.overall.grade || ""),
          crit: (report.hard_flags || []).filter((flag) => flag.severity === "critical").length,
          high: (report.hard_flags || []).filter((flag) => flag.severity === "high").length,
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
      await yieldToMain();
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return {
    rows: rankResults(rows) as ScanRow[],
    errors,
    done,
    total,
    cancelled: cancelled(),
  };
}

export { moment as electionMoment };
