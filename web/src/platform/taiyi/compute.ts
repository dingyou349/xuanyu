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
  /** 流派六轴（可选） */
  school?: Record<string, string>;
  nongli?: TaiyiNongli;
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
  const solar = Solar.fromYmdHms(y, m, d, hh || 0, mm || 0, ss || 0);
  const lunar = solar.getLunar();
  const prev = (lunar as any).getPrevJieQi ? (lunar as any).getPrevJieQi(false) : (lunar as any).getPrevJie();
  const prevSolar = prev && prev.getSolar ? prev.getSolar() : null;
  const dayDiff = prevSolar && (solar as any).subtract ? (solar as any).subtract(prevSolar) : 0;
  return {
    year: (lunar as any).getYearInGanZhi(),
    yearJieqi: (lunar as any).getYearInGanZhiByLiChun ? (lunar as any).getYearInGanZhiByLiChun() : (lunar as any).getYearInGanZhi(),
    monthGanZi: (lunar as any).getMonthInGanZhi(),
    dayGanZi: (lunar as any).getDayInGanZhi(),
    time: (lunar as any).getTimeInGanZhi(),
    minute: "",
    monthInt: Math.abs((lunar as any).getMonth()),
    dayInt: (lunar as any).getDay(),
    jieqi: prev && prev.getName ? prev.getName() : "",
    jiedelta: prev && prev.getName ? `${prev.getName()}后第${Math.max(1, dayDiff + 1)}天` : "",
  };
}

export interface TaiyiComputeResult {
  ok: boolean;
  error?: string;
  engine: "taiyi-original-source";
  pan?: any;
  nongli?: TaiyiNongli;
}

/** 真实太乙排盘：十六宫、主客定算、神煞、断法、数理、格局、纳音、命法与流派覆盖。 */
export function computeTaiyiPan(params: TaiyiComputeParams): TaiyiComputeResult {
  // 表单选项写入 params.options（见 useTechniqueCalculation/completeModuleDirectory），
  // 顶层键为面板直调与旧档案兼容；离线路径此前只读顶层会静默忽略表单选择。
  const param = (key: string): unknown => {
    const opts = (params as any).options;
    return opts && opts[key] !== undefined ? opts[key] : (params as any)[key];
  };
  const date = String(params.date || "").replace(/\//g, "-").split(" ")[0];
  const time = String(params.time || "00:00:00");
  if (!/^\d{1,5}-\d{1,2}-\d{1,2}$/.test(date)) {
    return { ok: false, engine: "taiyi-original-source", error: "太乙排盘需要真实公历日期" };
  }
  const nongli = params.nongli || buildTaiyiNongli(date, time);
  if (!nongli) {
    return { ok: false, engine: "taiyi-original-source", error: "太乙排盘需要可用的农历四柱输入" };
  }
  const fields = { date: fakeField(date, time), time: fakeField(date, time) };
  const styleParam = param("style");
  const tnParam = param("tn");
  const sexParam = param("sex");
  const options = {
    style: styleParam === undefined ? 3 : Number(styleParam),
    tn: tnParam === undefined ? 0 : Number(tnParam),
    sex: sexParam === undefined ? 1 : Number(sexParam),
  };
  let pan: any;
  try {
    pan = Core.calcTaiyiPanFromKintaiyi(fields, nongli, options);
  } catch (error) {
    return { ok: false, engine: "taiyi-original-source", nongli, error: `太乙引擎计算失败：${error instanceof Error ? error.message : String(error)}` };
  }
  if (!pan || typeof pan !== "object") {
    return { ok: false, engine: "taiyi-original-source", nongli, error: "太乙引擎未返回有效盘面" };
  }
  const schoolParam = param("school") as Record<string, unknown> | undefined;
  if (schoolParam) {
    try {
      // 原版 applyTaiyiSchool 返回 { pan, overrides, geoSuan }：取其中的盘面本体。
      const applied = School.applyTaiyiSchool(pan, { ...School.DEFAULT_TAIYI_SCHOOL, ...schoolParam });
      pan = applied?.pan ?? applied;
    } catch {
      /* 流派覆盖失败时保留基础盘，由界面提示 */
    }
  }
  return { ok: true, engine: "taiyi-original-source", pan, nongli };
}

export const TAIYI_STYLE_OPTIONS = Core.TAIYI_STYLE_OPTIONS;
export const TAIYI_ACCUM_OPTIONS = Core.TAIYI_ACCUM_OPTIONS;
export const TAIYI_SCHOOL_OPTIONS = School.TAIYI_SCHOOL_OPTIONS;
export const DEFAULT_TAIYI_SCHOOL = School.DEFAULT_TAIYI_SCHOOL;
