import { useEffect, useState } from "react";
import { findRegionByCoords } from "../../data/chinaRegions";
import { qijuMethodOptionPatch } from "../../platform/qimen/DunJiaCalc";
import { normalizeQimenOverlayOptions, type QimenOverlayOptions } from "../../platform/qimen/qimenOverlays";
import { normalizeQimenRelatedPeople, type QimenRelatedPerson } from "../../platform/qimen/qimenRelatedPeople";
import {
  BOOL_OPTION_KEYS,
  buildQiMenRecalcPayload,
  resolvePlaceName,
  resolveSexValue,
  toInvertedZeroBit,
  toToggleBit,
  type QiMenSettingsOptionValue,
  type QiMenSettingsRecalcOverrides,
} from "./qimenSettingsHelpers";
import {
  asNumber,
  asOptionalString,
  asQimenPan,
  asRecord,
  asString,
  type QiMenChartParamsInput,
  type QiMenRecalculateHandler,
  type UnknownRecord,
} from "./qimenTypes";

export type { QiMenSettingsOptionValue, QiMenSettingsRecalcOverrides } from "./qimenSettingsHelpers";

export interface UseQiMenSettingsStateArgs {
  chartParams?: QiMenChartParamsInput;
  chartResult?: UnknownRecord;
  onRecalculate?: QiMenRecalculateHandler;
  onSavePendingChange?: (pending: boolean) => void;
  showInterpretations?: boolean;
  onInterpretationsChange?: (show: boolean) => void;
}

export function useQiMenSettingsState({
  chartParams = {},
  chartResult = {},
  onRecalculate,
  onSavePendingChange,
  showInterpretations,
  onInterpretationsChange,
}: UseQiMenSettingsStateArgs) {
  const paramsRec = asRecord(chartParams);
  const incomingOpts = asRecord(paramsRec.options);

  const [dateStr, setDateStr] = useState<string>(() => asString(paramsRec.date, "2003-11-28"));
  const [timeStr, setTimeStr] = useState<string>(() => asString(paramsRec.time, "16:30"));
  const [placeName, setPlaceName] = useState<string>(() => resolvePlaceName(paramsRec));
  const [lon, setLon] = useState<number>(() => asNumber(paramsRec.longitude) ?? asNumber(paramsRec.lon) ?? 116.4);
  const [lat, setLat] = useState<number>(() => asNumber(paramsRec.latitude) ?? asNumber(paramsRec.lat) ?? 39.9);
  const [zone, setZone] = useState<string>(() => asString(paramsRec.zone, "+08:00"));

  const [paiPanType, setPaiPanType] = useState<number>(
    () => asNumber(incomingOpts.paiPanType) ?? asNumber(paramsRec.paiPanType) ?? 3,
  );
  const [qijuMethod, setQijuMethod] = useState<string>(
    () => asOptionalString(incomingOpts.qijuMethod) ?? asOptionalString(paramsRec.qijuMethod) ?? "zhirun",
  );
  const [shuziReportNumber, setShuziReportNumber] = useState<string>(() => asString(incomingOpts.shuziReportNumber));
  const [school, setSchool] = useState<string>(
    () => asOptionalString(incomingOpts.school) ?? asOptionalString(paramsRec.school) ?? "转盘",
  );
  const [chartCategory, setChartCategory] = useState<string>(() => asString(incomingOpts.chartCategory, "shi"));
  const [yueJiaQiJuType, setYueJiaQiJuType] = useState<number>(() => asNumber(incomingOpts.yueJiaQiJuType) ?? 0);
  const [zhiShiType, setZhiShiType] = useState<number>(() => asNumber(incomingOpts.zhiShiType) ?? 0);
  const [kongMode, setKongMode] = useState<string>(() => asString(incomingOpts.kongMode, "day"));
  const [kongMarkBoth, setKongMarkBoth] = useState<number>(() => (incomingOpts.kongMarkBoth ? 1 : 0));
  const [showAllKong, setShowAllKong] = useState<number>(() => (incomingOpts.showAllKong ? 1 : 0));
  const [overlays, setOverlays] = useState<Partial<QimenOverlayOptions>>(() => normalizeQimenOverlayOptions(incomingOpts));
  const [yimaMode, setYimaMode] = useState<string>(() => asString(incomingOpts.yimaMode, "day"));
  const [sex, setSex] = useState<number>(() => resolveSexValue(paramsRec, incomingOpts));
  const [shiftPalace, setShiftPalace] = useState<number>(() => asNumber(incomingOpts.shiftPalace) ?? 0);
  const [shiftZhiFuMode, setShiftZhiFuMode] = useState<string>(() => asString(incomingOpts.shiftZhiFuMode, "follow"));
  const [after23NewDay, setAfter23NewDay] = useState<number>(() => asNumber(incomingOpts.after23NewDay) ?? 1);
  const [timeAlg, setTimeAlg] = useState<number>(() => asNumber(incomingOpts.timeAlg) ?? 0);
  const [fengJu, setFengJu] = useState<number>(() => (incomingOpts.fengJu ? 1 : 0));
  const [localInterpretations, setLocalInterpretations] = useState<boolean>(
    () => incomingOpts.showPatternInterpretation !== false,
  );
  const showPatternInterpretation = showInterpretations ?? localInterpretations;

  const relatedSource =
    paramsRec.faRelatedPeople ?? incomingOpts.faRelatedPeople ?? asQimenPan(chartResult.pan)?.faRelatedPeople;
  const incomingRelated = normalizeQimenRelatedPeople(relatedSource);
  const incomingRelatedKey = JSON.stringify(incomingRelated);
  const [relatedPeople, setRelatedPeople] = useState<QimenRelatedPerson[]>(incomingRelated);
  useEffect(() => {
    setRelatedPeople(normalizeQimenRelatedPeople(relatedSource));
  }, [incomingRelatedKey, paramsRec.date, paramsRec.time, paramsRec.zone, paramsRec.latitude, paramsRec.longitude]);
  const relatedPending = JSON.stringify(relatedPeople) !== incomingRelatedKey;

  const [zhirunLeapDays, setZhirunLeapDays] = useState<number>(() => asNumber(incomingOpts.zhirunLeapDays) || 9);
  const [godsPreset, setGodsPreset] = useState<string>(() => asString(incomingOpts.godsPreset, "baihu_xuanwu"));
  const [jiGongMode, setJiGongMode] = useState<string>(() => asString(incomingOpts.jiGongMode, "kun"));
  const [anGanMode, setAnGanMode] = useState<string>(() => asString(incomingOpts.anGanMode, "off"));
  const [showAnZhi, setShowAnZhi] = useState<number>(() => (incomingOpts.showAnZhi ? 1 : 0));
  const [fullNameTips, setFullNameTips] = useState<number>(() => (incomingOpts.fullNameTips ? 1 : 0));

  const [yearJiaJu, setYearJiaJu] = useState<string>(() => asString(incomingOpts.yearJiaJu, "sanyuan"));
  const [dayJiaJu, setDayJiaJu] = useState<string>(() => asString(incomingOpts.dayJiaJu, "yiyuan"));
  const [keJiaFenDun, setKeJiaFenDun] = useState<string>(() => asString(incomingOpts.keJiaFenDun, "zihou"));
  const [keZiZhengHuanShi, setKeZiZhengHuanShi] = useState<number>(() => (incomingOpts.keZiZhengHuanShi ? 1 : 0));
  const [jinhanMenPai, setJinhanMenPai] = useState<string>(() => asString(incomingOpts.jinhanMenPai, "book"));
  const [lateZiHourUseNextDay, setLateZiHourUseNextDay] = useState<number>(
    () => (incomingOpts.lateZiHourUseNextDay === 0 ? 0 : 1),
  );
  const [mixLayers, setMixLayers] = useState<Record<string, string>>(() => ({
    mixTian: asString(incomingOpts.mixTian),
    mixXing: asString(incomingOpts.mixXing),
    mixMen: asString(incomingOpts.mixMen),
    mixShen: asString(incomingOpts.mixShen),
  }));
  const [feiOptions, setFeiOptions] = useState<Record<string, number>>(() => ({
    feiXingShun: incomingOpts.feiXingShun ? 1 : 0,
    feiMenShun: incomingOpts.feiMenShun ? 1 : 0,
    feiShenShun: incomingOpts.feiShenShun ? 1 : 0,
    feiMenZhongCan: incomingOpts.feiMenZhongCan === false || incomingOpts.feiMenZhongCan === 0 ? 0 : 1,
    feiMenZhongShow: incomingOpts.feiMenZhongShow ? 1 : 0,
  }));

  useEffect(() => {
    const p = asRecord(chartParams);
    const opts = asRecord(p.options);

    const nextDate = asOptionalString(p.date);
    if (nextDate) setDateStr(nextDate);
    const nextTime = asOptionalString(p.time);
    if (nextTime) setTimeStr(nextTime);
    const nextPlace = asOptionalString(p.place) ?? asOptionalString(p.cityName);
    if (nextPlace) {
      setPlaceName(nextPlace);
    } else if (typeof p.longitude === "number" && typeof p.latitude === "number") {
      const matched = findRegionByCoords(p.longitude, p.latitude);
      setPlaceName(matched ? matched.title : `${p.longitude.toFixed(2)}°E, ${p.latitude.toFixed(2)}°N`);
    }
    if (typeof p.longitude === "number") setLon(p.longitude);
    if (typeof p.latitude === "number") setLat(p.latitude);
    const nextZone = asOptionalString(p.zone);
    if (nextZone) setZone(nextZone);
    setSex(resolveSexValue(p, opts));

    setOverlays(normalizeQimenOverlayOptions(opts));
    const nextPaiPan = asNumber(p.paiPanType) ?? asNumber(opts.paiPanType);
    if (nextPaiPan !== undefined) setPaiPanType(nextPaiPan);
    const nextQiju = asOptionalString(p.qijuMethod) ?? asOptionalString(opts.qijuMethod);
    if (nextQiju !== undefined) setQijuMethod(nextQiju);
    const nextSchool = asOptionalString(p.school) ?? asOptionalString(opts.school);
    if (nextSchool !== undefined) setSchool(nextSchool);

    if (opts.shuziReportNumber !== undefined) setShuziReportNumber(asString(opts.shuziReportNumber));
    if (opts.chartCategory !== undefined) setChartCategory(asString(opts.chartCategory));
    const nextYue = asNumber(opts.yueJiaQiJuType);
    if (nextYue !== undefined) setYueJiaQiJuType(nextYue);
    const nextZhiShi = asNumber(opts.zhiShiType);
    if (nextZhiShi !== undefined) setZhiShiType(nextZhiShi);
    if (opts.kongMode !== undefined) setKongMode(asString(opts.kongMode));
    if (opts.kongMarkBoth !== undefined) setKongMarkBoth(toToggleBit(opts.kongMarkBoth, 0));
    if (opts.showAllKong !== undefined) setShowAllKong(toToggleBit(opts.showAllKong, 0));
    if (opts.yimaMode !== undefined) setYimaMode(asString(opts.yimaMode));
    const nextShift = asNumber(opts.shiftPalace);
    if (nextShift !== undefined) setShiftPalace(nextShift);
    const nextAfter23 = asNumber(opts.after23NewDay);
    if (nextAfter23 !== undefined) setAfter23NewDay(nextAfter23);
    const nextTimeAlg = asNumber(opts.timeAlg);
    if (nextTimeAlg !== undefined) setTimeAlg(nextTimeAlg);
    if (opts.fengJu !== undefined) setFengJu(toToggleBit(opts.fengJu, 0));
    if (opts.zhirunLeapDays !== undefined) setZhirunLeapDays(Number(opts.zhirunLeapDays));
    if (opts.godsPreset !== undefined) setGodsPreset(String(opts.godsPreset));
    if (opts.jiGongMode !== undefined) setJiGongMode(String(opts.jiGongMode));
    if (opts.anGanMode !== undefined) setAnGanMode(String(opts.anGanMode));
    if (opts.showAnZhi !== undefined) setShowAnZhi(toToggleBit(opts.showAnZhi, 0));
    if (opts.fullNameTips !== undefined) setFullNameTips(toToggleBit(opts.fullNameTips, 0));
    if (opts.yearJiaJu !== undefined) setYearJiaJu(asString(opts.yearJiaJu));
    if (opts.dayJiaJu !== undefined) setDayJiaJu(asString(opts.dayJiaJu));
    if (opts.keJiaFenDun !== undefined) setKeJiaFenDun(asString(opts.keJiaFenDun));
    if (opts.keZiZhengHuanShi !== undefined) setKeZiZhengHuanShi(toToggleBit(opts.keZiZhengHuanShi, 0));
    if (opts.jinhanMenPai !== undefined) setJinhanMenPai(asString(opts.jinhanMenPai));
    if (opts.lateZiHourUseNextDay !== undefined) {
      setLateZiHourUseNextDay(Number(opts.lateZiHourUseNextDay) === 0 ? 0 : 1);
    }
    setMixLayers((prev) =>
      Object.fromEntries(Object.keys(prev).map((k) => [k, opts[k] !== undefined ? asString(opts[k]) : prev[k]])),
    );
    setFeiOptions((prev) =>
      Object.fromEntries(Object.keys(prev).map((k) => [k, toInvertedZeroBit(opts[k], prev[k])])),
    );
  }, [
    paramsRec.date, paramsRec.time, paramsRec.place, paramsRec.cityName,
    paramsRec.longitude, paramsRec.latitude, paramsRec.zone, paramsRec.gender,
    paramsRec.paiPanType, paramsRec.qijuMethod, paramsRec.school, paramsRec.options,
  ]);

  const triggerRecalc = (overrides: QiMenSettingsRecalcOverrides = {}) => {
    if (!onRecalculate) return;
    onRecalculate(
      buildQiMenRecalcPayload(
        {
          dateStr, timeStr, lon, lat, placeName, zone, paiPanType, qijuMethod,
          shuziReportNumber, school, chartCategory, yueJiaQiJuType, zhiShiType,
          kongMode, kongMarkBoth, showAllKong, yimaMode, sex, shiftPalace,
          shiftZhiFuMode, after23NewDay, timeAlg, fengJu, showPatternInterpretation,
          zhirunLeapDays, godsPreset, jiGongMode, anGanMode, showAnZhi, fullNameTips,
          mixLayers, feiOptions, yearJiaJu, dayJiaJu, keJiaFenDun, keZiZhengHuanShi,
          jinhanMenPai, lateZiHourUseNextDay, overlays, relatedPeople,
        },
        overrides,
      ),
    );
  };

  const onOptionChange = (key: string, value: QiMenSettingsOptionValue) => {
    switch (key) {
      case "showJiGan": case "showTianQin": case "tuiYanView": case "tuiYanGong": case "showJianChu":
        setOverlays((prev) => ({ ...prev, [key]: value }));
        break;
      case "yearJiaJu": setYearJiaJu(String(value)); break;
      case "dayJiaJu": setDayJiaJu(String(value)); break;
      case "keJiaFenDun": setKeJiaFenDun(String(value)); break;
      case "keZiZhengHuanShi": setKeZiZhengHuanShi(Number(value)); break;
      case "jinhanMenPai": setJinhanMenPai(String(value)); break;
      case "lateZiHourUseNextDay": setLateZiHourUseNextDay(Number(value)); break;
      case "mixTian": case "mixXing": case "mixMen": case "mixShen":
        setMixLayers((prev) => ({ ...prev, [key]: String(value) }));
        break;
      case "feiXingShun": case "feiMenShun": case "feiShenShun":
      case "feiMenZhongCan": case "feiMenZhongShow":
        setFeiOptions((prev) => ({ ...prev, [key]: Number(value) }));
        break;
      case "paiPanType": setPaiPanType(Number(value)); break;
      case "qijuMethod": setQijuMethod(String(value)); break;
      case "shuziReportNumber": setShuziReportNumber(String(value)); break;
      case "school": setSchool(String(value)); break;
      case "chartCategory": setChartCategory(String(value)); break;
      case "yueJiaQiJuType": setYueJiaQiJuType(Number(value)); break;
      case "zhiShiType": setZhiShiType(Number(value)); break;
      case "kongMode": setKongMode(String(value)); break;
      case "kongMarkBoth": setKongMarkBoth(Number(value)); break;
      case "showAllKong": setShowAllKong(Number(value)); break;
      case "yimaMode": setYimaMode(String(value)); break;
      case "sex": setSex(Number(value)); break;
      case "shiftPalace": setShiftPalace(Number(value)); break;
      case "shiftZhiFuMode": setShiftZhiFuMode(String(value)); break;
      case "after23NewDay": setAfter23NewDay(Number(value)); break;
      case "timeAlg": setTimeAlg(Number(value)); break;
      case "fengJu": setFengJu(Number(value)); break;
      case "zhirunLeapDays": setZhirunLeapDays(Number(value)); break;
      case "godsPreset": setGodsPreset(String(value)); break;
      case "jiGongMode": setJiGongMode(String(value)); break;
      case "anGanMode": setAnGanMode(String(value)); break;
      case "showAnZhi": setShowAnZhi(Number(value)); break;
      case "fullNameTips": setFullNameTips(Number(value)); break;
      default: break;
    }

    const nativeValue = BOOL_OPTION_KEYS.has(key) ? Boolean(Number(value)) : value;
    if (key === "qijuMethod") {
      const linkedPatch = asRecord(
        qijuMethodOptionPatch("qijuMethod", String(nativeValue), {
          qijuMethod, school, jiGongMode, godsPreset, anGanMode,
        }),
      );
      if (linkedPatch.school !== undefined) setSchool(String(linkedPatch.school));
      if (linkedPatch.jiGongMode !== undefined) setJiGongMode(String(linkedPatch.jiGongMode));
      if (linkedPatch.godsPreset !== undefined) setGodsPreset(String(linkedPatch.godsPreset));
      if (linkedPatch.anGanMode !== undefined) setAnGanMode(String(linkedPatch.anGanMode));
      triggerRecalc({
        options: linkedPatch,
        qijuMethod: asOptionalString(linkedPatch.qijuMethod),
        ...(linkedPatch.school !== undefined ? { school: String(linkedPatch.school) } : {}),
      });
      return;
    }
    triggerRecalc({ options: { [key]: nativeValue }, [key]: nativeValue });
  };

  useEffect(() => {
    onSavePendingChange?.(relatedPending);
  }, [relatedPending, onSavePendingChange]);

  const togglePatternInterpretation = () => {
    (onInterpretationsChange ?? setLocalInterpretations)(!showPatternInterpretation);
  };

  return {
    dateStr, setDateStr, timeStr, setTimeStr, placeName, setPlaceName, lon, setLon, lat, setLat, zone, setZone,
    paiPanType, qijuMethod, shuziReportNumber, setShuziReportNumber, school, chartCategory, yueJiaQiJuType,
    zhiShiType, kongMode, kongMarkBoth, showAllKong, overlays, yimaMode, sex, shiftPalace, after23NewDay,
    timeAlg, fengJu, showPatternInterpretation, togglePatternInterpretation, relatedPeople, setRelatedPeople,
    relatedPending, zhirunLeapDays, godsPreset, jiGongMode, anGanMode, showAnZhi, fullNameTips, yearJiaJu,
    dayJiaJu, keJiaFenDun, keZiZhengHuanShi, jinhanMenPai, lateZiHourUseNextDay, mixLayers, feiOptions,
    triggerRecalc, onOptionChange,
  };
}
