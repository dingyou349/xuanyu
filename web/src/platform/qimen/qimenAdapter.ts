import { Solar } from "lunar-javascript";
import { calcDunJia, buildLocalJieqiYearSeed, normalizeKinqimenData } from "./DunJiaCalc";
import { formatSignedDate, parseDateParts } from "./dateStrSafe.js";
import { paiPanTypeToBackendMode } from "./route";
import { adjustBaziSolarParts } from "../baziOfflineCivilOriginal";
import { calcEquationOfTime } from "../offline/offlineAstroMath";
import { normalizeQimenRelatedPeople } from "./qimenRelatedPeople";

export interface ComputeQimenParams {
  date?: string;
  time?: string;
  zone?: string;
  longitude?: number;
  latitude?: number;
  lon?: number;
  lat?: number;
  gender?: string;
  options?: Record<string, any>;
  paiPanType?: number;
  qijuMethod?: string;
  school?: string;
  timeAlg?: number;
  kongMode?: string;
  yimaMode?: string;
  after23NewDay?: number;
  fengJu?: boolean;
  shuziReportNumber?: string;
  [key: string]: any;
}

export interface QimenCalendarResult {
  birth: string;
  jiedelta?: string;
  isDiurnal?: boolean;
}

export interface QimenCalendarSource {
  nongli: QimenCalendarResult;
  displaySolarTime: string;
  backendPan?: Record<string, unknown>;
}

export function qimenTimeOptions(params: ComputeQimenParams) {
  const options = params.options ?? {};
  const boundaryBit = (value: unknown) => value === 0 || value === "0" || value === false ? 0 : 1;
  return {
    timeAlg: Number(params.timeAlg ?? options.timeAlg) === 1 ? 1 as const : 0 as const,
    after23NewDay: boundaryBit(params.after23NewDay ?? options.after23NewDay),
    lateZiHourUseNextDay: boundaryBit(params.lateZiHourUseNextDay ?? options.lateZiHourUseNextDay),
  };
}

export function qimenMoment(text: string) {
  const date = parseDateParts(text);
  const clock = /\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(text);
  if (!date || !clock) throw new Error("奇门排盘时间无效");
  return { ...date, hour: Number(clock[1]), minute: Number(clock[2]), second: Number(clock[3] ?? 0) };
}

export function computeQimenFull(params: ComputeQimenParams = {}, source?: QimenCalendarSource): any {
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
  const jieqiYearSeeds: Record<number, any> = {};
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
    return {
      year: ec.getYear(),
      yearGanZi: ec.getYear(),
      yearJieqi: ec.getYear(),
      month: `${lunar.getMonthInChinese()}月`,
      monthInt: lunar.getMonth(),
      monthGanZi: ec.getMonth(),
      day: lunar.getDayInChinese(),
      dayInt: lunar.getDay(),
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
  const resolved = backendPan ? normalizeKinqimenData(backendPan, pan, options, nongli) : pan;
  const result = qimenResultFromPan(params, resolved, options, displaySolarTime);
  if (!backendPan) return result;
  const backendSelected = backendPan.selected as Record<string, unknown>;
  return {
    ...backendPan,
    ...result,
    selected: { ...backendSelected, ...result.selected,
      "值符值使": { ...(backendSelected["值符值使"] as Record<string, unknown>), ...result.selected["值符值使"] } },
  };
}

/** Convert an already calculated pan into the shared nine-palace view shape. */
export function qimenResultFromPan(
  params: ComputeQimenParams, pan: any, options: Record<string, any> = params.options || {}, displaySolarTime?: string,
): any {
  const dateStr = String(params.date || "");
  const timeStr = String(params.time || "");
  // An explicit empty selection must also suppress the legacy global fallback.
  pan.faRelatedPeople = normalizeQimenRelatedPeople(params.faRelatedPeople ?? options.faRelatedPeople);

  const shenMap: Record<string, string> = {};
  const xingMap: Record<string, string> = {};
  const menMap: Record<string, string> = {};
  const tianMap: Record<string, string> = {};
  const diMap: Record<string, string> = {};

  (pan.cells || []).forEach((c: any) => {
    const pName = c.palaceName;
    shenMap[pName] = c.god || "";
    xingMap[pName] = c.tianXing
      ? (c.tianXing.length === 1 ? `天${c.tianXing}` : c.tianXing)
      : "";
    menMap[pName] = c.door ? (c.door.endsWith("门") ? c.door : `${c.door}门`) : "";
    tianMap[pName] = c.tianGan || "";
    diMap[pName] = c.diGan || "";

    if (pName === "离") {
      shenMap["離"] = shenMap["离"];
      xingMap["離"] = xingMap["离"];
      menMap["離"] = menMap["离"];
      tianMap["離"] = tianMap["离"];
      diMap["離"] = diMap["离"];
    }
    if (pName === "兑") {
      shenMap["兌"] = shenMap["兑"];
      xingMap["兌"] = xingMap["兑"];
      menMap["兌"] = menMap["兑"];
      tianMap["兌"] = tianMap["兑"];
      diMap["兌"] = diMap["兑"];
    }
  });

  const ganzhiStr = `${pan.ganzhi.year}年 ${pan.ganzhi.month}月 ${pan.ganzhi.day}日 ${pan.ganzhi.time}时`;
  const palaceName = (num: number) => pan.cells?.find((cell: any) => cell.palaceNum === num)?.palaceName || "";
  const zfGong = palaceName(pan.zhiFuPalace);
  const zsGong = palaceName(pan.zhiShiPalace);
  const yiMaPalace = Number(pan.yiMa?.palace || 0);
  const yiMaName = yiMaPalace >= 1 && yiMaPalace <= 9
    ? String(pan.cells?.[yiMaPalace - 1]?.palaceName || "") : "";
  const yiMaBranch = String(pan.yiMa?.yimaZhi || "");
  const yiMaSelected: Record<string, string> = {};
  if (yiMaName && yiMaBranch) {
    yiMaSelected[yiMaName] = yiMaBranch;
    yiMaSelected[pan.yiMa.mode === "time" ? "时马" : "日马"] = yiMaBranch;
  }

  const selected: Record<string, any> = {
    "干支": ganzhiStr,
    "排局": pan.juText,
    ...(pan.jieqiText != null ? { "節氣": pan.jieqiText, "节气": pan.jieqiText } : {}),
    "旬首": pan.xunShou || "",
    "值符值使": {
      "值符星宮": [pan.zhiFu || "", zfGong],
      "值符星宫": [pan.zhiFu || "", zfGong],
      "值使門宮": [pan.zhiShi || "", zsGong],
      "值使门宫": [pan.zhiShi || "", zsGong],
    },
    "旬空": pan.xunKong || { 日空: pan.kongWang || "" },
    "馬星": yiMaSelected,
    "马星": yiMaSelected,
    "神": shenMap,
    "星": xingMap,
    "門": menMap,
    "门": menMap,
    "天盤": tianMap,
    "天盘": tianMap,
    "地盤": diMap,
    "地盘": diMap,
  };

  const modeLabel =
    pan.options?.boardTag ||
    `时家·${options.school || "转盘"} (${options.qijuMethod === "zhirun" ? "置闰" : options.qijuMethod})`;

  // 上报用的 `mode` 由**盘家**推导（与 route.ts 同一张表 paiPanTypeToBackendMode）。
  // 此前读表单字段 `qimenMode`；该字段已从模块表单撤掉（盘家成为唯一选择器），
  // 故改由盘家推导 —— 否则本地链路会恒报 "hour"，与实际盘家不符。
  const reportedMode = paiPanTypeToBackendMode(options.paiPanType) ?? "hour";

  return {
    mode: reportedMode,
    ninePalaces: pan.cells || [],
    pan,
    selected,
    qijuMethod: options.qijuMethod,
    ju: pan.juText,
    dateStr,
    timeStr,
    realSunTime: displaySolarTime ?? String(pan.realSunTime || ""),
    ganzhiStr,
    ganzhi: pan.ganzhi,
    modeLabel,
  };
}
