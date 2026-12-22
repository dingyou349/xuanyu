/**
 * 太乙神数端到端计算入口。
 *
 * 引擎是原版星阙 Windows `components/taiyi/core/*.js` 的逐字副本
 * （仅 `taiyiSchool.js` 的 dateStrSafe 导入路径改到本地同名文件）。
 * 金标由原版文件独立执行生成（346 组、25 个函数）。
 *
 * 输入口径：公历日期/时间按本地钟表时间构造农历四柱（lunar-javascript 1.7.7，
 * 与原版 PC 同库同版）；需要真太阳时/时区校正时可由上游传入 nongli 覆盖。
 */
import { Solar } from "lunar-javascript";
import * as Core from "./TaiYiCore.js";
import * as School from "./taiyiSchool.js";
import { parseCivilInputDate } from "../calendar/civilCalendar";

export interface TaiyiNongli {
  year: string;
  yearJieqi?: string;
  monthGanZi: string;
  dayGanZi: string;
  time: string;
  minute?: string;
  monthInt: number;
  dayInt: number;
  jieqi?: string;
  jiedelta?: string;
  [key: string]: unknown;
}

export interface TaiyiComputeParams {
  date?: string;
  time?: string;
  zone?: string;
  /** 计类：0 年 1 月 2 日 3 时 4 分 5 太乙命法（缺省 3 时计，与原版一致） */
  style?: number;
  /** 积年法：0 统宗 1 金镜 2 淘金歌 3 太乙局 */
  tn?: number;
  /** 命法性别：0 女 1 男 */
  sex?: number;
  /** 年月计交界：pillar（随四柱）/ lunar（按农历） */
  yearBound?: "pillar" | "lunar";
  /** 日计积日：sync（与日辰同步）/ literal（各派原常数） */
  dayConst?: "sync" | "literal";
  /** 流派五轴（可选；旧存案中的 shijiCoord 自动忽略） */
  school?: Record<string, string>;
  nongli?: TaiyiNongli;
  options?: Record<string, unknown>;
}

export interface TaiyiKook {
  text: string;
  yinYang?: string;
  num?: number | string;
  year?: string;
  [key: string]: unknown;
}

export interface TaiyiPalaceRow {
  palace: string;
  items?: string[];
  [key: string]: unknown;
}

export interface TaiyiBranchRow {
  branch: string;
  items?: string[];
  [key: string]: unknown;
}

export interface TaiyiGanZhi {
  year?: string;
  month?: string;
  day?: string;
  time?: string;
  [key: string]: unknown;
}

export interface TaiyiPanOptions {
  styleLabel?: string;
  methodLabel?: string;
  methodSource?: string;
  accumLabel?: string;
  sexLabel?: string;
  [key: string]: unknown;
}

export interface TaiyiSectionRow {
  label?: unknown;
  value?: unknown;
  sourceKey?: unknown;
}

export interface TaiyiSection {
  title?: unknown;
  rows?: TaiyiSectionRow[];
}

export interface TaiyiPan {
  style?: number;
  styleForPan?: number;
  tn?: number;
  tnForPan?: number;
  sex?: string;
  zhao?: string;
  dateStr?: string;
  timeStr?: string;
  clockTime?: string;
  realSunTime?: string;
  calculationTime?: string;
  lunarText?: string;
  jiedelta?: string;
  jieqi?: string;
  ganzhi?: TaiyiGanZhi;
  accNum?: number;
  jiyuan?: string;
  jiyuanByYear?: string;
  kook: TaiyiKook;
  taishui?: string;
  hegod?: string;
  jigod?: string;
  sf?: string;
  skyeyes?: string;
  se?: string;
  taiyiNum?: number;
  taiyiPalace: string;
  homeCal?: number;
  awayCal?: number;
  setCal?: number;
  homeGeneral?: number;
  homeVGen?: number;
  awayGeneral?: number;
  awayVGen?: number;
  setGeneral?: number;
  setVGen?: number;
  homeGeneralPalace?: string;
  homeVGenPalace?: string;
  awayGeneralPalace?: string;
  awayVGenPalace?: string;
  setGeneralPalace?: string;
  setVGenPalace?: string;
  kingbase?: string;
  officerbase?: string;
  pplbase?: string;
  fgd?: string;
  skyyi?: string;
  earthyi?: string;
  zhifu?: string;
  flyfu?: string;
  wufuNum?: number;
  wufuPalace?: string;
  kingfu?: string;
  taijun?: string;
  flybird?: string;
  threewindNum?: number;
  threewindPalace?: string;
  fivewindNum?: number;
  fivewindPalace?: string;
  eightwindNum?: number;
  eightwindPalace?: string;
  bigyoNum?: number;
  bigyoPalace?: string;
  smyoNum?: number;
  smyoPalace?: string;
  palaceMarks?: Record<string, string>;
  palace16: TaiyiPalaceRow[];
  palaces?: TaiyiPalaceRow[];
  branch12?: TaiyiBranchRow[];
  sections?: TaiyiSection[];
  raw?: Record<string, unknown>;
  options?: TaiyiPanOptions;
  _schoolNote?: string;
  [key: string]: unknown;
}

interface LunarJieQiLike {
  getName?: () => string;
  getSolar?: () => unknown;
}

interface LunarLike {
  getPrevJieQi?: (wholeDay?: boolean) => LunarJieQiLike | null;
  getPrevJie?: () => LunarJieQiLike | null;
  getYearInGanZhi: () => string;
  getYearInGanZhiByLiChun?: () => string;
  getMonthInGanZhi: () => string;
  getDayInGanZhi: () => string;
  getTimeInGanZhi: () => string;
  getMonth: () => number;
  getDay: () => number;
}

interface SolarLike {
  getLunar: () => LunarLike;
  subtract?: (other: unknown) => number;
}

function fakeField(date: string, time: string) {
  return {
    value: {
      format(fmt: string) {
        if (fmt === "YYYY-MM-DD") return date;
        if (fmt === "HH:mm:ss") return time;
        return `${date} ${time}`;
      },
    },
  };
}

/** 公历→农历四柱（与原版 nongli 服务同字段；时间按输入钟表时间）。 */
export function buildTaiyiNongli(date: string, time: string): TaiyiNongli | null {
  const parsed = parseCivilInputDate(date);
  // 此离线回退目前仅支持正年；不把历史 BCE 当成库的天文纪年或正年。
  if (!parsed || parsed.year < 1 || parsed.year > 9999) return null;
  const { year: y, month: m, day: d } = parsed;
  const [hh, mm, ss] = String(time || "00:00:00").split(":").map(Number);
  const solar = Solar.fromYmdHms(y, m, d, hh || 0, mm || 0, ss || 0) as SolarLike;
  const lunar = solar.getLunar();
  const prev = lunar.getPrevJieQi ? lunar.getPrevJieQi(false) : lunar.getPrevJie?.();
  const prevSolar = prev && prev.getSolar ? prev.getSolar() : null;
  const dayDiff = prevSolar && solar.subtract ? solar.subtract(prevSolar) : 0;
  return {
    year: lunar.getYearInGanZhi(),
    yearJieqi: lunar.getYearInGanZhiByLiChun ? lunar.getYearInGanZhiByLiChun() : lunar.getYearInGanZhi(),
    monthGanZi: lunar.getMonthInGanZhi(),
    dayGanZi: lunar.getDayInGanZhi(),
    time: lunar.getTimeInGanZhi(),
    minute: "",
    monthInt: Math.abs(lunar.getMonth()),
    dayInt: lunar.getDay(),
    jieqi: prev && prev.getName ? prev.getName() : "",
    jiedelta: prev && prev.getName ? `${prev.getName()}后第${Math.max(1, dayDiff + 1)}天` : "",
  };
}

export interface TaiyiComputeResult {
  ok: boolean;
  error?: string;
  reason?: string;
  engine: "taiyi-original-source";
  pan?: TaiyiPan;
  nongli?: TaiyiNongli;
}

export const TAIYI_ACCUM_BEFORE_EPOCH_REASON = Core.TAIYI_ACCUM_BEFORE_EPOCH_REASON;

/** 从后端结果或异常中提取「所选计式在该日期之前没有积数」的结构化中文原因。 */
export function extractTaiyiEpochRefusal(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const target = record.reason === TAIYI_ACCUM_BEFORE_EPOCH_REASON
    ? record
    : (record.result && typeof record.result === "object" && (record.result as Record<string, unknown>).reason === TAIYI_ACCUM_BEFORE_EPOCH_REASON)
      ? (record.result as Record<string, unknown>)
      : null;
  if (!target) return null;
  const text = String(target.message ?? target.Result ?? "").trim();
  return text || Core.TAIYI_ACCUM_BEFORE_EPOCH_MESSAGE;
}

/** 真实太乙排盘：十六宫、主客定算、神煞、断法、数理、格局、纳音、命法与流派覆盖。 */
export function computeTaiyiPan(params: TaiyiComputeParams | Record<string, unknown>): TaiyiComputeResult {
  // 表单选项写入 params.options（见 useTechniqueCalculation/completeModuleDirectory），
  // 顶层键为面板直调与旧档案兼容；离线路径此前只读顶层会静默忽略表单选择。
  const rawParams = params as Record<string, unknown>;
  const param = (key: string): unknown => {
    const opts = rawParams.options && typeof rawParams.options === "object" && !Array.isArray(rawParams.options)
      ? (rawParams.options as Record<string, unknown>)
      : undefined;
    return opts && opts[key] !== undefined ? opts[key] : rawParams[key];
  };
  const date = String(params.date || "").replace(/\//g, "-").split(" ")[0];
  const time = String(params.time || "00:00:00");
  if (!/^-?\d{1,5}-\d{1,2}-\d{1,2}$/.test(date)) {
    return { ok: false, engine: "taiyi-original-source", error: "太乙排盘需要真实公历日期" };
  }
  const nongli = (params.nongli as TaiyiNongli | undefined) || buildTaiyiNongli(date, time);
  if (!nongli) {
    return { ok: false, engine: "taiyi-original-source", error: "太乙排盘需要可用的农历四柱输入" };
  }
  const fields = { date: fakeField(date, time), time: fakeField(date, time) };
  const styleParam = param("style");
  const tnParam = param("tn");
  const sexParam = param("sex");
  const yearBoundParam = param("yearBound");
  const dayConstParam = param("dayConst");
  const options = {
    style: styleParam === undefined ? 3 : Number(styleParam),
    tn: tnParam === undefined ? 0 : Number(tnParam),
    sex: sexParam === undefined ? 1 : Number(sexParam),
    yearBound: Core.resolveTaiyiYearBound(yearBoundParam),
    dayConst: Core.resolveTaiyiDayConst(dayConstParam),
  };
  let pan: TaiyiPan | null | undefined;
  try {
    pan = Core.calcTaiyiPanFromKintaiyi(fields, nongli, options) as TaiyiPan | null | undefined;
  } catch (error) {
    const refusal = extractTaiyiEpochRefusal(error);
    if (refusal) {
      return { ok: false, engine: "taiyi-original-source", nongli, reason: TAIYI_ACCUM_BEFORE_EPOCH_REASON, error: refusal };
    }
    return { ok: false, engine: "taiyi-original-source", nongli, error: `太乙引擎计算失败：${error instanceof Error ? error.message : String(error)}` };
  }
  if (!pan || typeof pan !== "object") {
    return { ok: false, engine: "taiyi-original-source", nongli, error: "太乙引擎未返回有效盘面" };
  }
  const schoolParam = param("school") as Record<string, unknown> | undefined;
  if (schoolParam) {
    try {
      const applied = School.applyTaiyiSchool(pan, School.normalizeTaiyiSchool(schoolParam)) as { pan?: TaiyiPan } | TaiyiPan | null;
      pan = (applied && typeof applied === "object" && "pan" in applied && applied.pan ? applied.pan : applied) as TaiyiPan;
    } catch {
      /* 流派覆盖失败时保留基础盘，由界面提示 */
    }
  }
  return { ok: true, engine: "taiyi-original-source", pan, nongli };
}

export const TAIYI_STYLE_OPTIONS = Core.TAIYI_STYLE_OPTIONS;
export const TAIYI_ACCUM_OPTIONS = Core.TAIYI_ACCUM_OPTIONS;
export const TAIYI_YEAR_BOUND_OPTIONS = Core.TAIYI_YEAR_BOUND_OPTIONS;
export const TAIYI_DAY_CONST_OPTIONS = Core.TAIYI_DAY_CONST_OPTIONS;
export const resolveTaiyiYearBound = Core.resolveTaiyiYearBound;
export const resolveTaiyiDayConst = Core.resolveTaiyiDayConst;
export const TAIYI_SCHOOL_OPTIONS = School.TAIYI_SCHOOL_OPTIONS;
export const DEFAULT_TAIYI_SCHOOL = School.DEFAULT_TAIYI_SCHOOL;
