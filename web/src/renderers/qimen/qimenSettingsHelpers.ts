import { findRegionByCoords } from "../../data/chinaRegions";
import type { QimenOverlayOptions } from "../../platform/qimen/qimenOverlays";
import { normalizeQimenRelatedPeople, type QimenRelatedPerson } from "../../platform/qimen/qimenRelatedPeople";
import {
  asNumber,
  asOptionalString,
  asRecord,
  type QiMenRecalculateParams,
  type UnknownRecord,
} from "./qimenTypes";

export type QiMenSettingsOptionValue = string | number | boolean;

export type QiMenSettingsRecalcOverrides = {
  date?: string;
  time?: string;
  lon?: number;
  lat?: number;
  place?: string;
  zone?: string;
  paiPanType?: number;
  qijuMethod?: string;
  school?: string;
  faRelatedPeople?: QimenRelatedPerson[];
  options?: UnknownRecord;
  [key: string]: unknown;
};

export const BOOL_OPTION_KEYS = new Set([
  "feiXingShun",
  "feiMenShun",
  "feiShenShun",
  "feiMenZhongCan",
  "feiMenZhongShow",
  "keZiZhengHuanShi",
  "kongMarkBoth",
  "showAllKong",
  "fengJu",
  "showAnZhi",
  "fullNameTips",
]);

export function resolveSexValue(params: UnknownRecord, opts: UnknownRecord): number {
  if (params.gender === "female") return 0;
  if (params.gender === "male") return 1;
  return opts.sex != null && Number(opts.sex) === 0 ? 0 : 1;
}

export function resolvePlaceName(params: UnknownRecord): string {
  const explicit = asOptionalString(params.place) ?? asOptionalString(params.cityName);
  if (explicit) return explicit;
  const lonVal = asNumber(params.longitude) ?? asNumber(params.lon);
  const latVal = asNumber(params.latitude) ?? asNumber(params.lat);
  if (lonVal !== undefined && latVal !== undefined) {
    const matched = findRegionByCoords(lonVal, latVal);
    if (matched) return matched.title;
    return `${lonVal.toFixed(2)}°E, ${latVal.toFixed(2)}°N`;
  }
  return "常用时空";
}

export function toToggleBit(value: unknown, fallback: number): number {
  if (value === undefined) return fallback;
  return value ? 1 : 0;
}

export function toInvertedZeroBit(value: unknown, fallback: number): number {
  if (value === undefined) return fallback;
  return value === false || value === 0 || value === "0" ? 0 : 1;
}

export interface QiMenSettingsSnapshot {
  dateStr: string;
  timeStr: string;
  lon: number;
  lat: number;
  placeName: string;
  zone: string;
  paiPanType: number;
  qijuMethod: string;
  shuziReportNumber: string;
  school: string;
  chartCategory: string;
  yueJiaQiJuType: number;
  zhiShiType: number;
  kongMode: string;
  kongMarkBoth: number;
  showAllKong: number;
  yimaMode: string;
  sex: number;
  shiftPalace: number;
  shiftZhiFuMode: string;
  after23NewDay: number;
  timeAlg: number;
  fengJu: number;
  showPatternInterpretation: boolean;
  zhirunLeapDays: number;
  godsPreset: string;
  jiGongMode: string;
  anGanMode: string;
  showAnZhi: number;
  fullNameTips: number;
  mixLayers: Record<string, string>;
  feiOptions: Record<string, number>;
  yearJiaJu: string;
  dayJiaJu: string;
  keJiaFenDun: string;
  keZiZhengHuanShi: number;
  jinhanMenPai: string;
  lateZiHourUseNextDay: number;
  overlays: Partial<QimenOverlayOptions>;
  relatedPeople: QimenRelatedPerson[];
}

export function buildQiMenRecalcPayload(
  s: QiMenSettingsSnapshot,
  overrides: QiMenSettingsRecalcOverrides = {},
): QiMenRecalculateParams {
  const overrideOpts = asRecord(overrides.options);
  const finalDate = overrides.date ?? s.dateStr;
  const finalTime = overrides.time ?? s.timeStr;
  const finalLon = overrides.lon ?? s.lon;
  const finalLat = overrides.lat ?? s.lat;
  const finalPlace = overrides.place ?? s.placeName;
  const finalZone = overrides.zone ?? s.zone;
  const finalSex = asNumber(overrideOpts.sex) ?? s.sex;
  const finalPaiPanType = asNumber(overrides.paiPanType) ?? asNumber(overrideOpts.paiPanType) ?? s.paiPanType;
  const finalQijuMethod =
    asOptionalString(overrides.qijuMethod) ?? asOptionalString(overrideOpts.qijuMethod) ?? s.qijuMethod;
  const finalSchool = asOptionalString(overrides.school) ?? asOptionalString(overrideOpts.school) ?? s.school;

  const mergedOptions: UnknownRecord = {
    paiPanType: finalPaiPanType,
    qijuMethod: finalQijuMethod,
    shuziReportNumber: s.shuziReportNumber,
    school: finalSchool,
    chartCategory: s.chartCategory,
    yueJiaQiJuType: s.yueJiaQiJuType,
    zhiShiType: s.zhiShiType,
    kongMode: s.kongMode,
    kongMarkBoth: s.kongMarkBoth === 1,
    showAllKong: s.showAllKong === 1,
    yimaMode: s.yimaMode,
    sex: s.sex,
    shiftPalace: s.shiftPalace,
    shiftZhiFuMode: s.shiftZhiFuMode,
    after23NewDay: s.after23NewDay,
    timeAlg: s.timeAlg,
    fengJu: s.fengJu === 1,
    showPatternInterpretation: s.showPatternInterpretation,
    zhirunLeapDays: s.zhirunLeapDays,
    godsPreset: s.godsPreset,
    jiGongMode: s.jiGongMode,
    anGanMode: s.anGanMode,
    showAnZhi: s.showAnZhi === 1,
    fullNameTips: s.fullNameTips === 1,
    ...s.mixLayers,
    ...Object.fromEntries(Object.entries(s.feiOptions).map(([k, v]) => [k, v === 1])),
    yearJiaJu: s.yearJiaJu,
    dayJiaJu: s.dayJiaJu,
    keJiaFenDun: s.keJiaFenDun,
    keZiZhengHuanShi: s.keZiZhengHuanShi === 1,
    jinhanMenPai: s.jinhanMenPai,
    lateZiHourUseNextDay: s.lateZiHourUseNextDay,
    ...s.overlays,
    ...overrideOpts,
  };

  return {
    date: finalDate,
    time: finalTime,
    longitude: finalLon,
    latitude: finalLat,
    lon: finalLon,
    lat: finalLat,
    place: finalPlace,
    cityName: finalPlace,
    zone: finalZone,
    gender: Number(finalSex) === 1 ? "male" : "female",
    faRelatedPeople: normalizeQimenRelatedPeople(overrides.faRelatedPeople ?? s.relatedPeople),
    options: mergedOptions,
    paiPanType: finalPaiPanType,
    qijuMethod: finalQijuMethod,
    school: finalSchool,
  };
}
