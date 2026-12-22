import { Solar } from "lunar-javascript";
import { calcDunJia, buildLocalJieqiYearSeed, normalizeKinqimenData } from "./DunJiaCalc";
import { formatSignedDate } from "./dateStrSafe.js";
import { adjustBaziSolarParts } from "../baziOfflineCivilOriginal";
import { calcEquationOfTime } from "../offline/offlineAstroMath";
import {
  qimenMoment,
  qimenResultFromPan,
  qimenTimeOptions,
  type ComputeQimenParams,
  type QimenCalendarResult,
  type QimenCalendarSource,
  type QimenComputeResult,
  type QimenPan,
} from "./qimenFormat";

export {
  qimenMoment,
  qimenResultFromPan,
  qimenTimeOptions,
  type ComputeQimenParams,
  type QimenCalendarResult,
  type QimenCalendarSource,
  type QimenComputeResult,
  type QimenPan,
};

export function computeQimenFull(params: ComputeQimenParams = {}, source?: QimenCalendarSource): QimenComputeResult {
  const dateStr = params.date || "2003-11-28";
  const timeStr = params.time || "16:30";
  const zoneStr = params.zone || "+08:00";
  const lon = params.longitude ?? params.lon ?? 121.25;
  const lat = params.latitude ?? params.lat ?? 28.05;

  const incomingOpts = params.options || {};
  const timeOptions = qimenTimeOptions(params);
  const { timeAlg } = timeOptions;

  const fields = {
    date: { value: dateStr },
    time: { value: timeStr },
    zone: { value: zoneStr },
  };

  const civilTime = `${dateStr} ${timeStr}`;
  const displaySolarTime = source?.displaySolarTime ?? (() => {
    const civil = qimenMoment(civilTime);
    const year = civil.year < 0 ? civil.year + 1 : civil.year;
    const solar = adjustBaziSolarParts({ ...civil, year }, { timeAlg: 0, lon, zone: zoneStr }, calcEquationOfTime);
    const solarYear = solar.year <= 0 ? solar.year - 1 : solar.year;
    const clock = [solar.hour, solar.minute, solar.second].map(part => String(part).padStart(2, "0")).join(":");
    return `${formatSignedDate(solarYear, solar.month, solar.day)} ${clock}`;
  })();
  const workingTime = timeAlg === 1 ? civilTime : source?.nongli.birth ?? displaySolarTime;
  const { year: calcY, month: calcM, day: calcD, hour: calcH, minute: calcMin, second: calcSec } = qimenMoment(workingTime);

  // 构建前、中、后三年节气高精度种子表，保证置闰、拆补、茅山、无闰及跨年节气1:1精确
  const jieqiYearSeeds: Record<number, unknown> = {};
  [calcY - 1, calcY, calcY + 1].forEach((y) => {
    const seed = buildLocalJieqiYearSeed(y, zoneStr);
    if (seed) jieqiYearSeeds[y] = seed;
  });

  const context = {
    displaySolarTime,
    longitude: lon,
    latitude: lat,
    jieqiYearSeeds,
  };

  const nongli = source?.nongli ?? (() => {
    const solar = Solar.fromYmdHms(calcY, calcM, calcD, calcH, calcMin, calcSec);
    const lunar = solar.getLunar();
    const ec = lunar.getEightChar();
    const shiftedLunar = timeOptions.after23NewDay === 1 && calcH === 23 ? solar.next(1).getLunar() : lunar;
    return {
      year: ec.getYear(),
      yearGanZi: ec.getYear(),
      yearJieqi: ec.getYear(),
      yearGZByLunar: lunar.getYearInGanZhi(),
      ziweiYearGZByLunar: shiftedLunar.getYearInGanZhi(),
      month: `${lunar.getMonthInChinese()}月`,
      monthInt: lunar.getMonth(),
      monthNum: Math.abs(lunar.getMonth()),
      ziweiMonthNum: Math.abs(shiftedLunar.getMonth()),
      monthGanZi: ec.getMonth(),
      day: lunar.getDayInChinese(),
      dayInt: lunar.getDay(),
      dayNum: lunar.getDay(),
      ziweiDayNum: shiftedLunar.getDay(),
      dayGanZi: ec.getDay(),
      time: ec.getTime(),
      timeGanZi: ec.getTime(),
      jieqi: lunar.getPrevJieQi()?.getName(),
      birth: workingTime,
      bazi: {
        fourColumns: {
          year: { ganzi: ec.getYear() },
          month: { ganzi: ec.getMonth() },
          day: { ganzi: ec.getDay() },
          time: { ganzi: ec.getTime() },
        },
      },
    };
  })();

  const options = {
    ...incomingOpts,
    paiPanType: params.paiPanType ?? incomingOpts.paiPanType ?? 3,
    qijuMethod: params.qijuMethod || incomingOpts.qijuMethod || "zhirun",
    shuziReportNumber: params.shuziReportNumber ?? incomingOpts.shuziReportNumber ?? "",
    school: params.school || incomingOpts.school || "转盘",
    chartCategory: params.chartCategory || incomingOpts.chartCategory || "shi",
    yueJiaQiJuType: params.yueJiaQiJuType ?? incomingOpts.yueJiaQiJuType ?? 0,
    zhiShiType: params.zhiShiType ?? incomingOpts.zhiShiType ?? 0,
    yearJiaJu: params.yearJiaJu || incomingOpts.yearJiaJu || "sanyuan",
    dayJiaJu: params.dayJiaJu || incomingOpts.dayJiaJu || "yiyuan",
    keJiaFenDun: params.keJiaFenDun || incomingOpts.keJiaFenDun || "zihou",
    keZiZhengHuanShi: params.keZiZhengHuanShi ?? incomingOpts.keZiZhengHuanShi ?? false,
    jinhanMenPai: params.jinhanMenPai || incomingOpts.jinhanMenPai || "book",
    kongMode: params.kongMode || incomingOpts.kongMode || "day",
    kongMarkBoth: params.kongMarkBoth ?? incomingOpts.kongMarkBoth ?? false,
    showAllKong: params.showAllKong ?? incomingOpts.showAllKong ?? false,
    yimaMode: params.yimaMode || incomingOpts.yimaMode || "day",
    sex: (params.gender === "female" || incomingOpts.sex === 0) ? 0 : 1,
    shiftPalace: params.shiftPalace ?? incomingOpts.shiftPalace ?? 0,
    shiftZhiFuMode: params.shiftZhiFuMode || incomingOpts.shiftZhiFuMode || "follow",
    ...timeOptions,
    fengJu: !!(params.fengJu || incomingOpts.fengJu),
    zhirunLeapDays: params.zhirunLeapDays ?? incomingOpts.zhirunLeapDays ?? 9,
    godsPreset: params.godsPreset || incomingOpts.godsPreset || "baihu_xuanwu",
    jiGongMode: params.jiGongMode || incomingOpts.jiGongMode || "kun",
    anGanMode: params.anGanMode || incomingOpts.anGanMode || "off",
    showJiGan: params.showJiGan ?? incomingOpts.showJiGan,
    showTianQin: params.showTianQin ?? incomingOpts.showTianQin,
    tuiYanView: params.tuiYanView ?? incomingOpts.tuiYanView,
    tuiYanGong: params.tuiYanGong ?? incomingOpts.tuiYanGong,
    showJianChu: params.showJianChu ?? incomingOpts.showJianChu,
    showAnZhi: params.showAnZhi ?? incomingOpts.showAnZhi ?? false,
    feiXingShun: params.feiXingShun ?? incomingOpts.feiXingShun ?? false,
    feiMenShun: params.feiMenShun ?? incomingOpts.feiMenShun ?? false,
    feiShenShun: params.feiShenShun ?? incomingOpts.feiShenShun ?? false,
    feiMenZhongCan: params.feiMenZhongCan ?? incomingOpts.feiMenZhongCan ?? true,
    feiMenZhongShow: params.feiMenZhongShow ?? incomingOpts.feiMenZhongShow ?? false,
    mixTian: params.mixTian ?? incomingOpts.mixTian ?? "",
    mixXing: params.mixXing ?? incomingOpts.mixXing ?? "",
    mixMen: params.mixMen ?? incomingOpts.mixMen ?? "",
    mixShen: params.mixShen ?? incomingOpts.mixShen ?? "",
  };

  const pan = calcDunJia(fields, nongli, options, context);
  if (!pan) {
    throw new Error("奇门遁甲计算失败，请检查输入参数");
  }
  const backendPan = source?.backendPan;
  const resolved = (backendPan ? normalizeKinqimenData(backendPan, pan, options, nongli) : pan) as QimenPan;
  const result = qimenResultFromPan(params, resolved, options, displaySolarTime);
  if (!backendPan) return result;
  const backendSelected = (backendPan.selected && typeof backendPan.selected === "object"
    ? backendPan.selected
    : {}) as Record<string, unknown>;
  const backendZfZs = backendSelected["值符值使"] && typeof backendSelected["值符值使"] === "object"
    ? (backendSelected["值符值使"] as Record<string, unknown>)
    : {};
  return {
    ...backendPan,
    ...result,
    selected: {
      ...backendSelected,
      ...result.selected,
      "值符值使": { ...backendZfZs, ...result.selected["值符值使"] },
    },
  };
}
