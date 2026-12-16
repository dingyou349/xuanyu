/**
 * 六壬端到端计算入口（原版源码引擎，零 explicit any）。
 */
import { Solar } from "lunar-javascript";
import { buildKeData, buildLiuRengLayout, buildSanChuan } from "./liurenCore.js";
import { GanJiZi, SignZiList, YangGan, ZiList } from "./LRConst.js";
import { LIUREN_QI_METHODS } from "./qiMethods";

export { LIUREN_QI_METHODS };

type UnknownRecord = Record<string, unknown>;

export interface LiurenComputeParams {
  date?: string;
  time?: string;
  zone?: string;
  guirengType?: number;
  diurnal?: "auto" | "day" | "night";
  yuejiangMethod?: "zhongqi" | "jieqi" | "richan" | "manual";
  yuejiang?: string;
  yinyangSystem?: "default" | "yinyang";
  seHaiOpts?: Record<string, unknown> | null;
  castMethod?: string;
  xuanShiZhi?: string;
  yanShuNum?: number | string;
  benmingZhi?: string;
  xingnianZhi?: string;
  fenZhouYe?: "chenhun" | "maoyou" | "yinshen";
  seHaiMethod?: "app" | "standard" | "mengzhongji";
  seHaiBoundary?: "app" | "both" | "neither";
  shiRuKe?: boolean;
  tuWangShuai?: "siji" | "huotu";
  yearShenShaSort?: "sanyuan" | "suigui";
  options?: Record<string, unknown>;
}

export interface LiurenComputeMeta {
  dayGanZi: string;
  monthGanZi: string;
  yearGanZi: string;
  timeGanZi: string;
  hourZhi: string;
  yue: string;
  yuejiangSource: "zhongqi" | "manual";
  midTerm: string;
  guirengType: number;
  isDiurnal: boolean;
  jieqi: string;
  castMethod?: string;
  castName?: string;
  castYue?: string;
  castTimeZhi?: string;
  benmingZhi?: string;
  xingnianZhi?: string;
  fenZhouYe?: string;
  seHaiMethod?: string;
  seHaiBoundary?: string;
  shiRuKe?: boolean;
}

export interface LiurenComputeResult {
  ok: boolean;
  error?: string;
  engine: "liuren-original-source";
  layout?: UnknownRecord;
  ke?: UnknownRecord;
  sanChuan?: UnknownRecord;
  meta?: LiurenComputeMeta;
}

const MID_TERMS = ["雨水", "春分", "谷雨", "小满", "夏至", "大暑", "处暑", "秋分", "霜降", "小雪", "冬至", "大寒"];
const YUEJIANG_BY_MID: Record<string, string> = {
  雨水: "亥", 春分: "戌", 谷雨: "酉", 小满: "申", 夏至: "未", 大暑: "午",
  处暑: "巳", 秋分: "辰", 霜降: "卯", 小雪: "寅", 冬至: "丑", 大寒: "子",
};
const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];

interface SolarLike {
  getYear(): number;
  getMonth(): number;
  getDay(): number;
  getHour(): number;
  getMinute(): number;
  getSecond(): number;
  toYmdHms?(): string;
}

interface LunarLike {
  getJieQiTable?(): Record<string, SolarLike | undefined>;
  getSolar?(): SolarLike | null;
}

/** 前一个中气（中气过宫取月将）：用原版同源节气表取不晚于起课时刻的最近中气。 */
export function previousMidTerm(lunar: LunarLike | null | undefined): { name: string; jieqi: string } {
  let table: Record<string, SolarLike | undefined> = {};
  try {
    table = lunar?.getJieQiTable ? lunar.getJieQiTable() : {};
  } catch {
    table = {};
  }
  const now = (() => {
    try {
      const s = lunar?.getSolar ? lunar.getSolar() : null;
      return s ? new Date(s.getYear(), s.getMonth() - 1, s.getDay(), s.getHour(), s.getMinute(), s.getSecond()).getTime() : NaN;
    } catch {
      return NaN;
    }
  })();
  let best: { name: string; time: number; text: string } | null = null;
  for (const [key, solar] of Object.entries(table)) {
    if (!MID_TERMS.includes(key) || !solar) continue;
    const t = new Date(
      solar.getYear(), solar.getMonth() - 1, solar.getDay(),
      solar.getHour(), solar.getMinute(), solar.getSecond(),
    ).getTime();
    if (!Number.isFinite(t) || (Number.isFinite(now) && t > now)) continue;
    if (!best || t > best.time) {
      best = { name: key, time: t, text: `${solar.toYmdHms ? solar.toYmdHms() : ""}` };
    }
  }
  return best ? { name: best.name, jieqi: best.text } : { name: "", jieqi: "" };
}

/** 月将地支 → 对应"太阳所在星座"（供原版 getChartYue 使用）。 */
export function signForYuejiang(branch: string): string | null {
  const idx = (SignZiList as string[]).indexOf(branch);
  return idx >= 0 ? SIGNS[idx]! : null;
}

/** 次客第 N 筹：自月将本位起，阳支后三前五、阴支前三后五。 */
export function liurenChouBranch(yueEff: string, chou: 1 | 2 | 3): string {
  const index = (ZiList as string[]).indexOf(yueEff);
  if (index < 0) return "";
  const yang = index % 2 === 0;
  if (chou === 1) return (ZiList as string[])[index]!;
  const second = yang ? (index - 3 + 12) % 12 : (index + 3) % 12;
  if (chou === 2) return (ZiList as string[])[second]!;
  const third = yang ? (second + 5) % 12 : (second - 5 + 12) % 12;
  return (ZiList as string[])[third]!;
}

export interface LiurenQiXY {
  X: string;
  Y: string;
}

/** 起课法 → 天盘起支 X 与地盘临位 Y（逐字对齐原版 computeQiXY）。 */
export function computeLiurenQiXY(
  castMethod: string,
  branches: {
    yueEff: string;
    timeBranch: string;
    dayBranch: string;
    monthBranch: string;
    yearBranch: string;
    yearGan: string;
    dayGan: string;
    benmingZhi?: string;
    xingnianZhi?: string;
    xuanShiZhi?: string;
    yanShuNum?: number | string;
  },
): LiurenQiXY {
  const {
    yueEff, timeBranch, dayBranch, monthBranch, yearBranch, yearGan, dayGan,
    benmingZhi = "", xingnianZhi = "", xuanShiZhi = "", yanShuNum,
  } = branches;
  const jiDayGan = (GanJiZi as Record<string, string>)[dayGan] || "";
  const jiYearGan = (GanJiZi as Record<string, string>)[yearGan] || "";
  const benming = (ZiList as string[]).includes(benmingZhi) ? benmingZhi : "";
  const xingnian = (ZiList as string[]).includes(xingnianZhi) ? xingnianZhi : "";
  let X = yueEff;
  let Y = timeBranch;
  switch (castMethod) {
    case "bake2": X = monthBranch; Y = yearBranch; break;
    case "bake3": X = yearBranch; Y = monthBranch; break;
    case "bake4": X = monthBranch; Y = jiDayGan; break;
    case "bake5": X = jiYearGan; Y = timeBranch; break;
    case "bake6": X = yueEff; Y = jiDayGan; break;
    case "bake7": X = yueEff; Y = yearBranch; break;
    case "bake8": X = yearBranch; Y = yueEff; break;
    case "bake9": X = yueEff; Y = benming; break;
    case "bake10": X = yueEff; Y = xingnian; break;
    case "bake11": X = yearBranch; Y = benming; break;
    case "bake12": X = yearBranch; Y = xingnian; break;
    case "tsjs": X = yearBranch; Y = timeBranch; break;
    case "yjjs": X = monthBranch; Y = timeBranch; break;
    case "xnjs": X = xingnian; Y = timeBranch; break;
    case "bmjs": X = benming; Y = timeBranch; break;
    case "cike1": X = liurenChouBranch(yueEff, 1) || yueEff; Y = timeBranch; break;
    case "cike2": X = liurenChouBranch(yueEff, 2) || yueEff; Y = timeBranch; break;
    case "cike3": X = liurenChouBranch(yueEff, 3) || yueEff; Y = timeBranch; break;
    case "alnr": X = yearBranch; Y = dayBranch; break;
    case "alns": X = yearBranch; Y = timeBranch; break;
    case "alyr": X = monthBranch; Y = dayBranch; break;
    case "alys": X = monthBranch; Y = timeBranch; break;
    case "xuanshi":
      X = yueEff;
      Y = (ZiList as string[]).includes(xuanShiZhi) ? xuanShiZhi : timeBranch;
      break;
    case "yanshu": {
      X = yueEff;
      const timeIndex = (ZiList as string[]).indexOf(timeBranch);
      const count = parseInt(String(yanShuNum ?? ""), 10);
      if (timeIndex < 0 || !Number.isFinite(count)) { Y = timeBranch; break; }
      const step = ((count % 12) + 12) % 12;
      const forward = (YangGan as string[]).includes(dayGan);
      Y = (ZiList as string[])[forward ? (timeIndex + step) % 12 : (timeIndex - step + 12) % 12]!;
      break;
    }
    case "baoshu": {
      X = yueEff;
      const count = parseInt(String(yanShuNum ?? ""), 10);
      if (!Number.isFinite(count)) { Y = timeBranch; break; }
      const remainder = ((count % 12) + 12) % 12;
      Y = (ZiList as string[])[remainder === 0 ? 11 : remainder - 1]!;
      break;
    }
    default:
      break;
  }
  if (!(ZiList as string[]).includes(X)) X = yueEff;
  if (!(ZiList as string[]).includes(Y)) Y = timeBranch;
  return { X, Y };
}

export function computeLiurenCase(params: LiurenComputeParams): LiurenComputeResult {
  const paramMap = params as UnknownRecord;
  const optsMap = params.options && typeof params.options === "object" ? params.options : undefined;
  const param = (key: string): unknown => (optsMap && optsMap[key] !== undefined ? optsMap[key] : paramMap[key]);
  const date = String(params.date || "").replace(/\//g, "-").split(" ")[0]!;
  const time = String(params.time || "00:00:00");
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm, ss] = time.split(":").map(Number);
  if (!y || !m || !d) {
    return { ok: false, engine: "liuren-original-source", error: "六壬起课需要真实公历日期与时间" };
  }
  const solar = Solar.fromYmdHms(y, m, d, hh || 0, mm || 0, ss || 0);
  const lunar = solar.getLunar();
  const dayGanZi = lunar.getDayInGanZhi();
  const monthGanZi = lunar.getMonthInGanZhi();
  const yearGanZi = lunar.getYearInGanZhi ? lunar.getYearInGanZhi() : "";
  const timeGanZi = lunar.getTimeInGanZhi();
  const hourZhi = timeGanZi.slice(1);

  let yue = "";
  let yuejiangSource: "zhongqi" | "manual" = "zhongqi";
  let midTerm = "";
  const monthMethod = param("yuejiangMethod");
  if (monthMethod === "jieqi" || monthMethod === "richan") {
    return { ok: false, engine: "liuren-original-source", error: "节气换将与日躔需要六壬工作台的同课太阳星历" };
  }
  if (monthMethod === "manual") {
    const manual = String(param("yuejiang") || "");
    if (!(ZiList as string[]).includes(manual)) {
      return { ok: false, engine: "liuren-original-source", error: "手动月将必须是十二地支之一" };
    }
    yue = manual;
    yuejiangSource = "manual";
  } else {
    const prev = previousMidTerm(lunar as unknown as LunarLike);
    if (!prev.name) {
      return { ok: false, engine: "liuren-original-source", error: "无法从历法确定前一中气，不能推导月将" };
    }
    midTerm = prev.name;
    yue = YUEJIANG_BY_MID[prev.name] || "";
    if (!yue) {
      return { ok: false, engine: "liuren-original-source", error: `未收录中气「${prev.name}」的月将` };
    }
  }

  const sign = signForYuejiang(yue);
  if (!sign) {
    return { ok: false, engine: "liuren-original-source", error: `月将「${yue}」无法映射到太阳星座` };
  }

  const dayBranch = String(dayGanZi).slice(1);
  const monthBranch = String(monthGanZi).slice(1);
  const yearBranch = String(yearGanZi).slice(1);
  const yearGan = String(yearGanZi).slice(0, 1);
  const dayGan = String(dayGanZi).slice(0, 1);

  const fenZhouYe = String(param("fenZhouYe") || "chenhun");
  const fenZhouYeDay = fenZhouYe === "maoyou"
    ? ["卯", "辰", "巳", "午", "未", "申"].includes(hourZhi)
    : fenZhouYe === "yinshen"
      ? ["寅", "卯", "辰", "巳", "午", "未"].includes(hourZhi)
      : undefined;
  const isDiurnal =
    param("diurnal") === "day" ? true
    : param("diurnal") === "night" ? false
    : fenZhouYeDay !== undefined ? fenZhouYeDay
    : ["卯", "辰", "巳", "午", "未", "申"].includes(hourZhi);

  const castMethod = String(param("castMethod") || "zheng");
  if (!LIUREN_QI_METHODS.some((method) => method.key === castMethod)) {
    return { ok: false, engine: "liuren-original-source", error: `未知起课法「${castMethod}」` };
  }

  const benmingFromBirth = (ZiList as string[])[(((y - 4) % 12) + 12) % 12] || "";
  const benmingZhiParam = String(param("benmingZhi") || "");
  const benmingZhi = (ZiList as string[]).includes(benmingZhiParam) ? benmingZhiParam : benmingFromBirth;
  const xingnianParam = String(param("xingnianZhi") || "");
  const xingnianZhi = (ZiList as string[]).includes(xingnianParam) ? xingnianParam : "";
  const xuanShiZhi = String(param("xuanShiZhi") || "");
  const yanShuRaw = param("yanShuNum");
  const yanShuNum =
    yanShuRaw === undefined || yanShuRaw === null || yanShuRaw === ""
      ? undefined
      : typeof yanShuRaw === "number" || typeof yanShuRaw === "string"
        ? yanShuRaw
        : String(yanShuRaw);

  const needsBenming = ["bake9", "bake11", "bmjs"].includes(castMethod);
  const needsXingnian = ["bake10", "bake12", "xnjs"].includes(castMethod);
  if (needsBenming && !benmingZhi) {
    return { ok: false, engine: "liuren-original-source", error: "暂无数据：请先填写出生年份或手动指定本命支" };
  }
  if (needsXingnian && !xingnianZhi) {
    return { ok: false, engine: "liuren-original-source", error: "暂无数据：请先手动指定行年支" };
  }
  if (["yanshu", "baoshu"].includes(castMethod) && yanShuNum === undefined) {
    return { ok: false, engine: "liuren-original-source", error: castMethod === "baoshu" ? "报数/端法需要输入数字" : "演数法需要输入随感之数" };
  }

  const qiXY = computeLiurenQiXY(castMethod, {
    yueEff: yue,
    timeBranch: hourZhi,
    dayBranch,
    monthBranch,
    yearBranch,
    yearGan,
    dayGan,
    benmingZhi,
    xingnianZhi,
    xuanShiZhi,
    yanShuNum,
  });

  const chart = {
    objects: [{ id: "Sun", sign, lon: 15 }],
    isDiurnal,
    nongli: { dayGanZi, time: timeGanZi, monthGanZi, yearGanZi },
  };
  const seHaiMethod = String(param("seHaiMethod") || "app");
  const seHaiBoundary = String(param("seHaiBoundary") || "app");
  const rawSeHaiOpts = param("seHaiOpts");
  const seHaiOpts = {
    method: seHaiMethod,
    boundary: seHaiBoundary,
    shiRuKe: param("shiRuKe") === true || param("shiRuKe") === "true",
    ...(rawSeHaiOpts && typeof rawSeHaiOpts === "object" && !Array.isArray(rawSeHaiOpts) ? (rawSeHaiOpts as UnknownRecord) : {}),
  };
  const castOverride = {
    isDiurnal,
    yue: qiXY.X,
    timeZhi: qiXY.Y,
    actualYue: yue,
    yinyangSystem: param("yinyangSystem") === "yinyang" ? "yinyang" : undefined,
    seHaiOpts,
  };
  const guirengRaw = param("guirengType");
  const guirengType = Number.isInteger(Number(guirengRaw)) && guirengRaw !== undefined && guirengRaw !== null && guirengRaw !== "" ? Number(guirengRaw) : 2;
  if (guirengType < 0 || guirengType > 4) {
    return { ok: false, engine: "liuren-original-source", error: "贵人法必须是 0–4 档之一" };
  }
  let layout: UnknownRecord | null;
  try {
    layout = buildLiuRengLayout(chart, guirengType, castOverride) as UnknownRecord | null;
  } catch (error) {
    return { ok: false, engine: "liuren-original-source", error: `六壬天地盘计算失败：${error instanceof Error ? error.message : String(error)}` };
  }
  if (!layout) {
    return { ok: false, engine: "liuren-original-source", error: "六壬引擎未返回天地盘" };
  }
  const ke = buildKeData(layout, chart) as UnknownRecord & { raw?: unknown };
  const sanChuan = buildSanChuan(layout, ke.raw, chart, castOverride) as UnknownRecord;
  return {
    ok: true,
    engine: "liuren-original-source",
    layout,
    ke,
    sanChuan,
    meta: {
      dayGanZi, monthGanZi, yearGanZi, timeGanZi, hourZhi, yue,
      yuejiangSource, midTerm, guirengType, isDiurnal,
      jieqi: lunar.getPrevJieQi ? (lunar.getPrevJieQi(false)?.getName?.() || "") : "",
      castMethod,
      castName: LIUREN_QI_METHODS.find((method) => method.key === castMethod)?.name || castMethod,
      castYue: qiXY.X,
      castTimeZhi: qiXY.Y,
      benmingZhi,
      xingnianZhi,
      fenZhouYe,
      seHaiMethod,
      seHaiBoundary,
      shiRuKe: seHaiOpts.shiRuKe,
    },
  };
}
