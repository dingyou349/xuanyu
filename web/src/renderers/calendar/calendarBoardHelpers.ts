import { Solar } from "lunar-javascript";
import { buildHuangliDay } from "../../platform/calendar/huangliDay.js";
import { astroYear, civilJdnOfYmd, civilMonthDays, displayYear, formatCivilDate, parseCivilInputDate } from "../../platform/calendar/civilCalendar.js";
import { civilSanyuanDay, civilSanyuanYearPoints, civilWutuDay, civilWutuMonth } from "../../platform/calendar/civilTongshu.js";
import { donggongDay } from "../../platform/calendar/tongshu/donggong.js";
import { qimenDieShuDay } from "../../platform/calendar/tongshu/qimenDieShu.js";
import { xuankongDay, xuankongForHour } from "../../platform/calendar/tongshu/xuankong.js";
import { TONGSHU_SCHOOL_MAP, schoolNeeds } from "../../platform/calendar/tongshuSchools.js";
import { yongshiVerdict } from "../../platform/calendar/tongshuData.js";
import type { TongshuSettings } from "../../platform/calendar/tongshuSettings";
import type {
  AlmanacDay,
  AlmanacHourEntry,
  AlmanacView,
  CalendarChartParams,
  CalendarMonthData,
  DonggongDayResult,
  DonggongMonthRow,
  DonggongVerdict,
  HuangliMonthData,
  LiexiuContext,
  LiexiuNearestPoint,
  LiexiuPoint,
  TongshuComputed,
  TongshuSchoolMeta,
  TongshuSchoolNeeds,
  WutuDayResult,
  YearAuspiciousBoard,
  YearAuspiciousCategoryResult,
} from "./calendarTypes";

/** 原版三元玄空/奇门叠数均为十二时辰（此前移动端只排子卯午酉四时辰）。 */
export const ALL_HOUR_BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
export const QUICK_EVENT_HIGHLIGHTS = ["嫁娶", "出行", "开市", "入宅", "动土", "安床", "祭祀", "求医"] as const;

export function ymdOf(y: number, m: number, d: number): string {
  return formatCivilDate(astroYear(y), m, d);
}

/** 月历采用历史纪年；lunar-javascript 接收天文年，并需补齐公元前的展示。 */
export function calendarDay(y: number, m: number, d: number, hour: number): AlmanacDay {
  const engineYear = astroYear(y);
  const result = buildHuangliDay(engineYear, m, d, hour) as AlmanacDay;
  if (y > 1) return result;
  const lunar = Solar.fromYmdHms(engineYear, m, d, hour, 0, 0).getLunar();
  if (y > 0 && lunar.getYear() > 0) return result;
  const lunarYear = displayYear(lunar.getYear());
  const digits = "〇一二三四五六七八九";
  const lunarText = lunarYear < 0
    ? `公元前${String(-lunarYear).split("").map((digit) => digits[Number(digit)]).join("")}年${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`
    : result.lunar.text;
  return Object.defineProperties({}, {
    ...Object.getOwnPropertyDescriptors(result),
    input: { value: { ...result.input, y }, enumerable: true, writable: true, configurable: true },
    solar: { value: { ...result.solar, ymd: ymdOf(y, m, d) }, enumerable: true, writable: true, configurable: true },
    lunar: { value: { ...result.lunar, text: lunarText }, enumerable: true, writable: true, configurable: true },
  }) as AlmanacDay;
}

/** 保留原日号；目标月没有该日时，取下一个有效日或月末。 */
export function dayInMonth(y: number, m: number, d: number): number {
  const days = civilMonthDays(y, m);
  if (!days.length) return 1;
  return days.find((day) => day >= d) ?? days[days.length - 1];
}

/** 月份加减与网格使用相同的民用历，避免 JS Date 把早期年份当成 19xx。 */
export function shiftMonth(y: number, m: number, delta: number, d: number): { y: number; m: number; d: number } {
  const monthIndex = astroYear(y) * 12 + m - 1 + delta;
  const ny = displayYear(Math.floor(monthIndex / 12));
  const nm = ((monthIndex % 12) + 12) % 12 + 1;
  return { y: ny, m: nm, d: dayInMonth(ny, nm, d) };
}

export function parseCalendarParams(params?: CalendarChartParams) {
  const raw = String(params?.date || "").trim();
  const match = /^([+-]?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(raw);
  const [y, m, d] = match ? match.slice(1).map(Number) : [NaN, NaN, NaN];
  const now = new Date();
  const era = Number(params?.ad ?? params?.options?.ad);
  const year = Number.isInteger(y) && y ? (y > 0 && era < 0 ? -y : y) : now.getFullYear();
  const month = Number.isInteger(m) && m >= 1 && m <= 12 ? m : now.getMonth() + 1;
  const day = Number.isInteger(d) && d >= 1 ? d : now.getDate();
  const suppliedHour = params?.hour == null || params.hour === "" ? NaN : Number(params.hour);
  const timeMatch = /^(\d{1,2}):\d{2}(?::\d{2})?$/.exec(String(params?.time ?? "").trim());
  const timeHour = timeMatch ? Number(timeMatch[1]) : NaN;
  const hour = [suppliedHour, timeHour].find((value) => Number.isInteger(value) && value >= 0 && value <= 23) ?? 12;
  return {
    y: year,
    m: month,
    d: dayInMonth(year, month, day),
    hour,
  };
}

export function directoryCalendarView(view?: string): AlmanacView | undefined {
  if (view === "nongli" || view === "huangli" || view === "tongshu" || view === "rizi") return view;
  return undefined;
}

export function computeTongshuResult(
  settings: TongshuSettings,
  y: number,
  m: number,
  d: number,
): TongshuComputed {
  const schoolMap = TONGSHU_SCHOOL_MAP as Record<string, TongshuSchoolMeta | undefined>;
  const school: TongshuSchoolMeta = schoolMap[settings.school] || {};
  const kind = school.label || settings.school;
  const needs = schoolNeeds(settings.school) as TongshuSchoolNeeds;
  const engineYear = astroYear(y);
  try {
    switch (settings.school) {
      case "qimen":
        return { kind, school, needs, value: qimenDieShuDay({ y: engineYear, m, d }) };
      case "sanyuanliexiu":
        return { kind, school, needs, value: civilSanyuanDay({ year: y, month: m, day: d }) };
      case "wutu":
        return {
          kind,
          school,
          needs,
          value: {
            day: civilWutuDay({ year: y, month: m, day: d }),
            month: civilWutuMonth({ year: y, month: m, day: d }),
          },
        };
      case "sanyuan":
        return {
          kind,
          school,
          needs,
          value: {
            day: xuankongDay({ y: engineYear, m, d }, settings.mingYear),
            hours: ALL_HOUR_BRANCHES.map((hourZhi) => ({
              hourZhi,
              result: xuankongForHour({ y: engineYear, m, d, hourZhi }, settings.mingYear),
            })),
          },
        };
      default:
        return { kind, school, needs, value: donggongDay({ y: engineYear, m, d }) };
    }
  } catch (error) {
    return { kind, school, needs, error: error instanceof Error ? error.message : String(error) };
  }
}

export function computeLiexiuContext(y: number, m: number, d: number): LiexiuContext | null {
  try {
    const pointsOf = (yy: number) => civilSanyuanYearPoints(yy) as LiexiuPoint[];
    const engineYear = astroYear(y);
    const points = pointsOf(engineYear);
    const all = [...pointsOf(engineYear - 1), ...points, ...pointsOf(engineYear + 1)];
    const sel = civilJdnOfYmd(y, m, d);
    let nearest: LiexiuNearestPoint | null = null;
    all.forEach((p) => {
      const date = parseCivilInputDate(p.ymd);
      if (!date) return;
      const diff = civilJdnOfYmd(date.year, date.month, date.day) - sel;
      if (!nearest || Math.abs(diff) < Math.abs(nearest.diff)) nearest = { ...p, diff };
    });
    return { points, nearest };
  } catch {
    return null;
  }
}

export function buildHuangliMonth(calendarMonth: CalendarMonthData): HuangliMonthData | null {
  try {
    const days = calendarMonth.days.map((row) => {
      const date = parseCivilInputDate(row.date);
      let hd: AlmanacDay | null = null;
      let wt: WutuDayResult | null = null;
      // 网格只取日级真值（原版 dayExtra 同口径，正午 12 点）；选中日卡片才按时辰输入。
      if (date) {
        try { hd = calendarDay(date.year, date.month, date.day, 12); } catch { hd = null; }
        try { wt = civilWutuDay({ year: date.year, month: date.month, day: date.day }) as WutuDayResult; } catch { wt = null; }
      }
      return { ...row, hd, wt };
    });
    return { ...calendarMonth, days };
  } catch {
    return null;
  }
}

export function buildDonggongMonth(y: number, m: number, eventName: string): DonggongMonthRow[] | null {
  try {
    return civilMonthDays(y, m).map((dd) => {
      const dayRow = calendarDay(y, m, dd, 12);
      return {
        d: dd,
        ymd: ymdOf(y, m, dd),
        r: donggongDay({ y: astroYear(y), m, d: dd }) as DonggongDayResult,
        yv: yongshiVerdict(dayRow, eventName) as DonggongVerdict,
      };
    });
  } catch {
    return null;
  }
}

export function buildHuangliAiSnapshotLines({
  day,
  view,
  tongshu,
  yearBoard,
  yearList,
  yearCategory,
}: {
  day: AlmanacDay;
  view: AlmanacView;
  tongshu: TongshuComputed | null;
  yearBoard: YearAuspiciousBoard | null;
  yearList: YearAuspiciousCategoryResult | null | undefined;
  yearCategory: string;
}): string[] {
  const { lunar } = day;
  const clipped = (text: string, max = 1800) =>
    text.length > max ? `${text.slice(0, max)}…（截断）` : text;
  const times: AlmanacHourEntry[] = Array.isArray(day.times) ? day.times : [];
  return [
    `公历：${day.solar.ymd} 星期${day.solar.week}；农历：${lunar.text}（${lunar.yearGZ}年 ${lunar.monthGZ}月 ${lunar.dayGZ}日 · 属${lunar.shengxiao}）${lunar.jieqi ? `；节气：${lunar.jieqi}${lunar.jieqiTime ? ` ${lunar.jieqiTime}` : ""}` : ""}`,
    `建除：${day.jianchu.name}（${day.jianchu.jx === "good" ? "吉" : "凶"}）；黄黑道：${day.huanghei.dao}·${day.huanghei.shen}；星宿：${day.xiu.name}（${day.xiu.xiang}·${day.xiu.luck}）；六曜：${day.liuyao}；九星：${day.nineStar?.name || "暂无数据"}；冲煞：冲${day.chong?.desc || "暂无数据"} 煞${day.chong?.sha || "暂无数据"}`,
    `宜：${(day.yi || []).join("、") || "无"}`,
    `忌：${(day.ji || []).join("、") || "无"}`,
    `吉神：${(day.jishen || []).join("、") || "无"}；凶煞：${(day.xiongsha || []).join("、") || "无"}`,
    `彭祖百忌：${day.pengzu ? `${day.pengzu.gan}；${day.pengzu.zhi}` : "暂无数据"}；胎神：${day.tai || "暂无数据"}；日禄：${day.lu || "暂无数据"}；纳音：${day.nayin || "暂无数据"}；喜神${day.positions?.xi || "暂无数据"} 福神${day.positions?.fu || "暂无数据"} 财神${day.positions?.cai || "暂无数据"}；阳贵${day.positions?.yangGui || "暂无数据"} 阴贵${day.positions?.yinGui || "暂无数据"}`,
    `时辰吉凶（${times.length} 时辰）：`,
    ...times.map((t) =>
      `· ${t.ganzhi}时 ${t.range} ${t.tianshen} ${t.luck}｜宜 ${(t.yi || []).join("、") || "无"}；忌 ${(t.ji || []).join("、") || "无"}；冲${t.chong} 煞${t.sha}`),
    ...(day.yearGods
      ? [`年神：太岁 ${day.yearGods.yearGanZhi}（${day.yearGods.taisui?.dir || "暂无数据"}）· 岁破 ${day.yearGods.suipo?.zhi || "暂无数据"}（${day.yearGods.suipo?.dir || "暂无数据"}）· 三煞 ${day.yearGods.sansha?.ju || "暂无数据"}`]
      : []),
    ...(view === "tongshu" && tongshu && !tongshu.error && tongshu.value !== undefined
      ? [`通书·${tongshu.kind}：${clipped(JSON.stringify(tongshu.value))}`]
      : []),
    ...(view === "year" && yearBoard?.ok && Array.isArray(yearList?.list)
      ? [
          "",
          "[年度吉日榜]",
          `年度吉日榜·${yearCategory}（前 12 条）：`,
          ...yearList.list.map((row) =>
            `· ${row.ymd} 星期${row.week} 农历${row.lunar} ${row.ganzhi} 建除${row.jianchu} ${row.xiu} ${row.huangdao} 评分${row.score}｜${(row.reasons || []).map((r) => `${r.t === "good" ? "＋" : "－"}${r.text}`).join("；")}`),
        ]
      : []),
  ];
}
