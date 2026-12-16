import { astroYear } from "../calendar/civilCalendar";
import { buildJinKouRunYear } from "../jinkou/runYear";
import { buildKeData, buildLiuRengLayout, buildSanChuanData } from "../zeri/liurengMainCore.js";
import { computeLiurenQiXY, LIUREN_QI_METHODS, signForYuejiang } from "./compute";
import { getSignZi, SignZiList, ZiList } from "./LRConst.js";
import { buildLiurenPanelsFromEngine } from "./panels";
import type { JinKouBirth } from "../jinkou/birth";

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : {};
}

export type LiurenOptions = {
  zhangshengElem: string;
  guirengType: number;
  timeAlg: number;
  castMethod: string;
  yueMode: string;
  manualYue: string;
  fenZhouYe: string;
  seHaiMethod: string;
  seHaiBoundary: string;
  shiRuKe: boolean;
  xiangOn: boolean;
  zhanCategory: string;
  yearShenShaSort: string;
  yinyangSystem: string;
  tuWangShuai: string;
  xuanShiZhi: string;
  yanShuNum: string;
  after23NewDay: boolean;
  lateZiHourUseNextDay: boolean;
};

export const DEFAULT_LIUREN_OPTIONS: LiurenOptions = {
  zhangshengElem: "", guirengType: 2, timeAlg: 0, castMethod: "zheng", yueMode: "zhongqi", manualYue: "子",
  fenZhouYe: "chenhun", seHaiMethod: "app", seHaiBoundary: "app", shiRuKe: false,
  xiangOn: false, zhanCategory: "general", yearShenShaSort: "sanyuan", yinyangSystem: "danmu",
  tuWangShuai: "siji", xuanShiZhi: "", yanShuNum: "", after23NewDay: true, lateZiHourUseNextDay: true,
};

const yearOf = (date: string) => {
  const match = /^(-?\d{1,6})[-/]/.exec(date);
  return match ? astroYear(Number(match[1])) : NaN;
};

const pillar = (liureng: UnknownRecord, key: string, fallback: string) => {
  const fourCols = asRecord(liureng.fourColumns);
  const col = asRecord(fourCols[key]);
  const nongli = asRecord(liureng.nongli);
  return String(col.ganzi || nongli[fallback] || "");
};

/** Assemble every panel from the same calculated course and its actual ephemeris. */
export function buildLiurenWorkbenchPan(
  liurengInput: unknown,
  astroInput: unknown,
  options: LiurenOptions,
  event: { date: string },
  birth: JinKouBirth | null,
  birthYearGanZi = "",
) {
  const liureng = asRecord(liurengInput);
  const astro = asRecord(astroInput);
  const yearGanZi = pillar(liureng, "year", "yearJieqi");
  const monthGanZi = pillar(liureng, "month", "monthGanZi");
  const dayGanZi = pillar(liureng, "day", "dayGanZi");
  const timeGanZi = pillar(liureng, "time", "time");
  if (![yearGanZi, monthGanZi, dayGanZi, timeGanZi].every((value) => /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(value))) {
    throw new Error("同课数据缺少完整四柱。");
  }
  const objects = Array.isArray(astro.objects) ? astro.objects : [];
  const sunRaw = objects.find((item) => asRecord(item).id === "Sun");
  const sun = asRecord(sunRaw);
  const longitude = typeof sun.lon === "number" ? sun.lon : NaN;
  const eventYear = yearOf(event.date);
  if (!Number.isFinite(eventYear)) throw new Error("起课日期无效。");
  const offset = options.yueMode === "jieqi" ? 15 : options.yueMode === "richan" ? -(23.853 + 0.0139644 * (eventYear - 2000)) : 0;
  const yue = options.yueMode === "manual" ? options.manualYue
    : options.yueMode === "zhongqi" ? getSignZi(sun.sign)
    : Number.isFinite(longitude) ? (SignZiList as string[])[Math.floor((((longitude + offset) % 360) + 360) % 360 / 30)] : "";
  if (!yue) throw new Error("无法确定月将。");
  const hourZhi = timeGanZi[1]!;
  let isDiurnal: boolean;
  if (options.fenZhouYe === "day") isDiurnal = true;
  else if (options.fenZhouYe === "night") isDiurnal = false;
  else if (options.fenZhouYe === "maoyou") isDiurnal = ["卯", "辰", "巳", "午", "未", "申"].includes(hourZhi);
  else if (options.fenZhouYe === "yinshen") isDiurnal = ["寅", "卯", "辰", "巳", "午", "未"].includes(hourZhi);
  else if (typeof astro.isDiurnal === "boolean") isDiurnal = astro.isDiurnal;
  else throw new Error("未取得太阳昼夜位置，请重试。");

  const birthYear = birth ? yearOf(birth.date) : NaN;
  const actualBirthYear = /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(birthYearGanZi) ? birthYearGanZi : "";
  const civilBirthYear = birth ? Number(/^(-?\d{1,6})[-/]/.exec(birth.date)?.[1]) : NaN;
  const benmingZhi = Number.isFinite(civilBirthYear) ? (ZiList as string[])[((civilBirthYear - 4) % 12 + 12) % 12]! : "";
  const runyear = birth && actualBirthYear && Number.isFinite(birthYear)
    ? buildJinKouRunYear({
      birthYear, birthGanZi: actualBirthYear, eventYear, eventGanZi: yearGanZi, gender: birth.gender,
    })
    : null;
  const xingnianZhi = runyear?.year?.[1] || "";
  if (!LIUREN_QI_METHODS.some((method) => method.key === options.castMethod)) throw new Error("未知起课法。");
  if (["bake9", "bake11", "bmjs"].includes(options.castMethod) && !benmingZhi) throw new Error("请先确认卜卦人的出生资料，以确定本命。");
  if (["bake10", "bake12", "xnjs"].includes(options.castMethod) && !xingnianZhi) throw new Error("请先确认有效的卜卦人出生资料，以确定行年。");
  if (["yanshu", "baoshu"].includes(options.castMethod) && !/^-?\d+$/.test(options.yanShuNum.trim())) throw new Error("请输入有效的演数或报数。");
  const xy = computeLiurenQiXY(options.castMethod, {
    yueEff: yue, timeBranch: hourZhi, dayBranch: dayGanZi[1]!, monthBranch: monthGanZi[1]!,
    yearBranch: yearGanZi[1]!, yearGan: yearGanZi[0]!, dayGan: dayGanZi[0]!, benmingZhi, xingnianZhi,
    xuanShiZhi: options.xuanShiZhi, yanShuNum: options.yanShuNum,
  });
  const castOverride = {
    yue: xy.X, timeZhi: xy.Y, actualYue: yue, isDiurnal,
    yinyangSystem: options.yinyangSystem,
    seHaiOpts: { method: options.seHaiMethod, boundary: options.seHaiBoundary, shiRuKe: options.shiRuKe },
  };
  const chartLite = { ...astro, isDiurnal, nongli: { ...asRecord(liureng.nongli), yearGanZi, monthGanZi, dayGanZi, time: timeGanZi } };
  const layout = buildLiuRengLayout(chartLite, options.guirengType, castOverride);
  if (!layout) throw new Error("未能生成六壬天地盘。");
  const ke = buildKeData(layout, chartLite);
  const sanChuan = buildSanChuanData(layout, ke.raw, chartLite, castOverride);
  if (!sanChuan) throw new Error("未能生成六壬三传。");
  const pan = { chartLite, layout, ke, sanChuan, castOverride, xun: liureng.xun, lrGods: liureng };
  const panels = buildLiurenPanelsFromEngine({
    dayGanZi, monthGanZi, yearGanZi, timeGanZi,
    sign: signForYuejiang(yue) || "", isDiurnal, guirengType: options.guirengType,
    zhangshengElem: options.zhangshengElem, zhanCategory: options.zhanCategory,
    yearShenShaSort: options.yearShenShaSort as "sanyuan" | "suigui",
    tuWangShuai: options.tuWangShuai as "siji" | "huotu", runyear, benMingBranch: benmingZhi, prebuilt: pan,
  });
  if (!panels.ok) throw new Error(panels.error || "未能生成六壬参考栏。");
  return { ...pan, panels, meta: { yearGanZi, monthGanZi, dayGanZi, timeGanZi, hourZhi, yue, isDiurnal, benmingZhi, xingnianZhi, runyear } };
}
