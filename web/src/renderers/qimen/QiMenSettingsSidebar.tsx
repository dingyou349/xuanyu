import { NumericTimeBasisSelect } from "../../components/time/CivilTimeControls";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import React, { useState, useEffect, forwardRef, useImperativeHandle } from "react";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import {
  QIJU_METHOD_OPTIONS,
  SCHOOL_OPTIONS,
  CHART_CATEGORY_OPTIONS,
  YUEJIA_QIJU_OPTIONS,
  ZHISHI_OPTIONS,
  KONG_MODE_OPTIONS,
  MA_MODE_OPTIONS,
  SEX_OPTIONS,
  YIXING_OPTIONS,
  DAY_SWITCH_OPTIONS,
  qijuMethodOptionsFor,
  qijuMethodSelectValue,
} from "../../platform/qimen/DunJiaCalc";
import { findRegionByCoords } from "../../data/chinaRegions";
import { PAIPAN_UI_OPTIONS } from "../../platform/qimen/route";
import { XQSelect } from "../../components/xq-ui";
import { TimePlaceControls, type LiuYaoTimePlaceValue } from "../../components/time/TimePlaceControls";
import { liuyaoCoordinate } from "../../platform/coordinateDegrees";
import { QiMenCustomSettingsModal } from "./QiMenCustomSettingsModal";
import { QiMenOverlayControls } from "./QiMenOverlay";
import { QiMenJianChuField } from "./QiMenJianChu";
import { normalizeQimenOverlayOptions } from "../../platform/qimen/qimenOverlays";
import { QiMenRelatedPeoplePicker } from "./QiMenRelatedPeoplePicker";
import { normalizeQimenRelatedPeople, type QimenRelatedPerson } from "../../platform/qimen/qimenRelatedPeople";
import "./qimen-reference.css";

export interface QiMenSettingsSidebarProps {
  chartParams?: Record<string, any>;
  chartResult?: Record<string, any>;
  onRecalculate?: (updatedParams?: any, updatedName?: string) => void;
  onSave?: () => void;
  isDrawerMode?: boolean;
  onCloseDrawer?: () => void;
  extra?: React.ReactNode;
  onSavePendingChange?: (pending: boolean) => void;
  showInterpretations?: boolean;
  onInterpretationsChange?: (show: boolean) => void;
}

export interface QiMenSettingsHandle {
  plot: () => void;
  plotNow: () => string | undefined;
  setJianChu: (show: boolean) => void;
  save: () => void;
}



export const QiMenSettingsSidebar = forwardRef<QiMenSettingsHandle, QiMenSettingsSidebarProps>(function QiMenSettingsSidebar({
  chartParams = {},
  chartResult = {},
  onRecalculate,
  onSave,
  isDrawerMode = false,
  onCloseDrawer,
  extra,
  onSavePendingChange,
  showInterpretations,
  onInterpretationsChange,
}: QiMenSettingsSidebarProps, ref) {
  const incomingOpts = chartParams?.options || {};

  // 1. 时间地点状态
  const [dateStr, setDateStr] = useState<string>(chartParams.date || "2003-11-28");
  const [timeStr, setTimeStr] = useState<string>(chartParams.time || "16:30");
  const resolveInitialPlace = () => {
    if (chartParams.place) return chartParams.place;
    if (chartParams.cityName) return chartParams.cityName;
    const l_lon = chartParams.longitude ?? chartParams.lon;
    const l_lat = chartParams.latitude ?? chartParams.lat;
    if (typeof l_lon === "number" && typeof l_lat === "number") {
      const matched = findRegionByCoords(l_lon, l_lat);
      if (matched) return matched.title;
      return `${l_lon.toFixed(2)}°E, ${l_lat.toFixed(2)}°N`;
    }
    return "常用时空";
  };

  const [placeName, setPlaceName] = useState<string>(resolveInitialPlace());
  const [lon, setLon] = useState<number>(chartParams.longitude ?? chartParams.lon ?? 116.4);
  const [lat, setLat] = useState<number>(chartParams.latitude ?? chartParams.lat ?? 39.9);
  const [zone, setZone] = useState<string>(chartParams.zone || "+08:00");


  // 2. 遁甲排盘选项状态
  const [paiPanType, setPaiPanType] = useState<number>(incomingOpts.paiPanType ?? 3);
  const [qijuMethod, setQijuMethod] = useState<string>(incomingOpts.qijuMethod || "zhirun");
  const [shuziReportNumber, setShuziReportNumber] = useState<string>(incomingOpts.shuziReportNumber || "");
  const [school, setSchool] = useState<string>(incomingOpts.school || "转盘");
  const [chartCategory, setChartCategory] = useState<string>(incomingOpts.chartCategory || "shi");
  const [yueJiaQiJuType, setYueJiaQiJuType] = useState<number>(incomingOpts.yueJiaQiJuType ?? 0);
  const [zhiShiType, setZhiShiType] = useState<number>(incomingOpts.zhiShiType ?? 0);
  const [kongMode, setKongMode] = useState<string>(incomingOpts.kongMode || "day");
  const [kongMarkBoth, setKongMarkBoth] = useState<number>(incomingOpts.kongMarkBoth ? 1 : 0);
  const [showAllKong, setShowAllKong] = useState<number>(incomingOpts.showAllKong ? 1 : 0);
  const [overlays, setOverlays] = useState(() => normalizeQimenOverlayOptions(incomingOpts));
  const [yimaMode, setYimaMode] = useState<string>(incomingOpts.yimaMode || "day");
  const resolveSex = () => chartParams.gender === "female" ? 0 : chartParams.gender === "male" ? 1 : incomingOpts.sex != null && Number(incomingOpts.sex) === 0 ? 0 : 1;
  const [sex, setSex] = useState<number>(resolveSex);
  const [shiftPalace, setShiftPalace] = useState<number>(incomingOpts.shiftPalace ?? 0);
  const [shiftZhiFuMode, setShiftZhiFuMode] = useState<string>(incomingOpts.shiftZhiFuMode || "follow");
  const [after23NewDay, setAfter23NewDay] = useState<number>(incomingOpts.after23NewDay ?? 1);
  const [timeAlg, setTimeAlg] = useState<number>(incomingOpts.timeAlg ?? 0);
  const [fengJu, setFengJu] = useState<number>(incomingOpts.fengJu ? 1 : 0);
  const [localInterpretations, setLocalInterpretations] = useState<boolean>(
    incomingOpts.showPatternInterpretation !== false
  );
  const showPatternInterpretation = showInterpretations ?? localInterpretations;
  const relatedSource = chartParams.faRelatedPeople ?? incomingOpts.faRelatedPeople ?? chartResult?.pan?.faRelatedPeople;
  const incomingRelated = normalizeQimenRelatedPeople(relatedSource);
  const incomingRelatedKey = JSON.stringify(incomingRelated);
  const [relatedPeople, setRelatedPeople] = useState<QimenRelatedPerson[]>(incomingRelated);
  useEffect(() => {
    setRelatedPeople(normalizeQimenRelatedPeople(relatedSource));
  }, [incomingRelatedKey, chartParams.date, chartParams.time, chartParams.zone, chartParams.latitude, chartParams.longitude]);
  const relatedPending = JSON.stringify(relatedPeople) !== incomingRelatedKey;

  // 3. 传本设置弹窗
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [zhirunLeapDays, setZhirunLeapDays] = useState<number>(incomingOpts.zhirunLeapDays || 9);
  const [godsPreset, setGodsPreset] = useState<string>(incomingOpts.godsPreset || "baihu_xuanwu");
  const [jiGongMode, setJiGongMode] = useState<string>(incomingOpts.jiGongMode || "kun");
  const [anGanMode, setAnGanMode] = useState<string>(incomingOpts.anGanMode || "off");
  const [showAnZhi, setShowAnZhi] = useState<number>(incomingOpts.showAnZhi ? 1 : 0);
  const [fullNameTips, setFullNameTips] = useState<number>(incomingOpts.fullNameTips ? 1 : 0);
  const [feiXingShun, setFeiXingShun] = useState<number>(incomingOpts.feiXingShun ? 1 : 0);
  const [feiMenShun, setFeiMenShun] = useState<number>(incomingOpts.feiMenShun ? 1 : 0);
  const [feiShenShun, setFeiShenShun] = useState<number>(incomingOpts.feiShenShun ? 1 : 0);
  const [feiMenZhongCan, setFeiMenZhongCan] = useState<number>(incomingOpts.feiMenZhongCan === false ? 1 : 0);
  const [feiMenZhongShow, setFeiMenZhongShow] = useState<number>(incomingOpts.feiMenZhongShow ? 1 : 0);
  // 原版各家完整局法／飞转混合层参数，不再只传 JS 默认值。
  const [yearJiaJu,setYearJiaJu]=useState<string>(incomingOpts.yearJiaJu||"sanyuan");
  const [dayJiaJu,setDayJiaJu]=useState<string>(incomingOpts.dayJiaJu||"yiyuan");
  const [keJiaFenDun,setKeJiaFenDun]=useState<string>(incomingOpts.keJiaFenDun||"zihou");
  const [keZiZhengHuanShi,setKeZiZhengHuanShi]=useState<number>(incomingOpts.keZiZhengHuanShi?1:0);
  const [jinhanMenPai,setJinhanMenPai]=useState<string>(incomingOpts.jinhanMenPai||"book");
  const [lateZiHourUseNextDay,setLateZiHourUseNextDay]=useState<number>(incomingOpts.lateZiHourUseNextDay===0?0:1);
  const [mixLayers,setMixLayers]=useState<Record<string,string>>({
    mixTian:incomingOpts.mixTian||"",mixXing:incomingOpts.mixXing||"",
    mixMen:incomingOpts.mixMen||"",mixShen:incomingOpts.mixShen||""});
  const [feiOptions,setFeiOptions]=useState<Record<string,number>>({
    feiXingShun:incomingOpts.feiXingShun?1:0,feiMenShun:incomingOpts.feiMenShun?1:0,
    feiShenShun:incomingOpts.feiShenShun?1:0,
    feiMenZhongCan:incomingOpts.feiMenZhongCan===false||incomingOpts.feiMenZhongCan===0?0:1,
    feiMenZhongShow:incomingOpts.feiMenZhongShow?1:0});


  // 同步外部变化
  useEffect(() => {
    if (chartParams.date) setDateStr(chartParams.date);
    if (chartParams.time) setTimeStr(chartParams.time);
    if (chartParams.place || chartParams.cityName) {
      setPlaceName(chartParams.place || chartParams.cityName);
    } else if (typeof chartParams.longitude === "number" && typeof chartParams.latitude === "number") {
      const matched = findRegionByCoords(chartParams.longitude, chartParams.latitude);
      if (matched) {
        setPlaceName(matched.title);
      } else {
        setPlaceName(`${chartParams.longitude.toFixed(2)}°E, ${chartParams.latitude.toFixed(2)}°N`);
      }
    }
    if (typeof chartParams.longitude === "number") setLon(chartParams.longitude);
    if (typeof chartParams.latitude === "number") setLat(chartParams.latitude);
    if (chartParams.zone) setZone(chartParams.zone);
    setSex(resolveSex());

    const opts = chartParams.options || {};
    setOverlays(normalizeQimenOverlayOptions(opts));
    if (chartParams.paiPanType !== undefined) setPaiPanType(chartParams.paiPanType);
    else if (opts.paiPanType !== undefined) setPaiPanType(opts.paiPanType);

    if (chartParams.qijuMethod !== undefined) setQijuMethod(chartParams.qijuMethod);
    else if (opts.qijuMethod !== undefined) setQijuMethod(opts.qijuMethod);

    if (chartParams.school !== undefined) setSchool(chartParams.school);
    else if (opts.school !== undefined) setSchool(opts.school);

    if (opts.shuziReportNumber !== undefined) setShuziReportNumber(opts.shuziReportNumber);
    if (opts.chartCategory !== undefined) setChartCategory(opts.chartCategory);
    if (opts.yueJiaQiJuType !== undefined) setYueJiaQiJuType(opts.yueJiaQiJuType);
    if (opts.zhiShiType !== undefined) setZhiShiType(opts.zhiShiType);
    if (opts.kongMode !== undefined) setKongMode(opts.kongMode);
    if (opts.kongMarkBoth !== undefined) setKongMarkBoth(opts.kongMarkBoth ? 1 : 0);
    if (opts.showAllKong !== undefined) setShowAllKong(opts.showAllKong ? 1 : 0);
    if (opts.yimaMode !== undefined) setYimaMode(opts.yimaMode);
    if (opts.shiftPalace !== undefined) setShiftPalace(opts.shiftPalace);
    if (opts.after23NewDay !== undefined) setAfter23NewDay(opts.after23NewDay);
    if (opts.timeAlg !== undefined) setTimeAlg(opts.timeAlg);
    if (opts.fengJu !== undefined) setFengJu(opts.fengJu ? 1 : 0);
    if(opts.yearJiaJu!==undefined)setYearJiaJu(opts.yearJiaJu);
    if(opts.dayJiaJu!==undefined)setDayJiaJu(opts.dayJiaJu);
    if(opts.keJiaFenDun!==undefined)setKeJiaFenDun(opts.keJiaFenDun);
    if(opts.keZiZhengHuanShi!==undefined)setKeZiZhengHuanShi(opts.keZiZhengHuanShi?1:0);
    if(opts.jinhanMenPai!==undefined)setJinhanMenPai(opts.jinhanMenPai);
    if(opts.lateZiHourUseNextDay!==undefined)setLateZiHourUseNextDay(Number(opts.lateZiHourUseNextDay)===0?0:1);
    setMixLayers(prev=>Object.fromEntries(Object.keys(prev).map(k=>[k,opts[k]!==undefined?opts[k]:prev[k]])));
    setFeiOptions(prev=>Object.fromEntries(Object.keys(prev).map(k=>[k,opts[k]!==undefined?(opts[k]===false||opts[k]===0||opts[k]==="0"?0:1):prev[k]])));

  }, [
    chartParams.date,
    chartParams.time,
    chartParams.place,
    chartParams.cityName,
    chartParams.longitude,
    chartParams.latitude,
    chartParams.zone,
    chartParams.gender,
    chartParams.paiPanType,
    chartParams.qijuMethod,
    chartParams.school,
    chartParams.options,
  ]);

  const triggerRecalc = (overrides: Record<string, any> = {}) => {
    if (!onRecalculate) return;
    const finalDate = overrides.date ?? dateStr;
    const finalTime = overrides.time ?? timeStr;
    const finalLon = overrides.lon ?? lon;
    const finalLat = overrides.lat ?? lat;
    const finalPlace = overrides.place ?? placeName;
    const finalZone = overrides.zone ?? zone;
    const finalSex = overrides.options?.sex ?? sex;

    const finalPaiPanType = overrides.paiPanType ?? overrides.options?.paiPanType ?? paiPanType;
    const finalQijuMethod = overrides.qijuMethod ?? overrides.options?.qijuMethod ?? qijuMethod;
    const finalSchool = overrides.school ?? overrides.options?.school ?? school;

    const mergedOptions: Record<string, any> = {
      paiPanType: finalPaiPanType,
      qijuMethod: finalQijuMethod,
      shuziReportNumber,
      school: finalSchool,
      chartCategory,
      yueJiaQiJuType,
      zhiShiType,
      kongMode,
      kongMarkBoth: kongMarkBoth === 1,
      showAllKong: showAllKong === 1,
      yimaMode,
      sex,
      shiftPalace,
      shiftZhiFuMode,
      after23NewDay,
      timeAlg,
      fengJu: fengJu === 1,
      showPatternInterpretation,
      zhirunLeapDays,
      godsPreset,
      jiGongMode,
      anGanMode,
      showAnZhi: showAnZhi === 1,
      fullNameTips: fullNameTips === 1,
      feiXingShun: feiXingShun === 1,
      feiMenShun: feiMenShun === 1,
      feiShenShun: feiShenShun === 1,
      feiMenZhongCan: feiMenZhongCan === 0,
      feiMenZhongShow: feiMenZhongShow === 1,      ...mixLayers,
      ...Object.fromEntries(Object.entries(feiOptions).map(([k,v])=>[k,v===1])),
      yearJiaJu,dayJiaJu,keJiaFenDun,keZiZhengHuanShi:keZiZhengHuanShi===1,
      jinhanMenPai,lateZiHourUseNextDay,
      ...overlays,
      ...(overrides.options || {}),
    };

    onRecalculate({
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
      faRelatedPeople: normalizeQimenRelatedPeople(overrides.faRelatedPeople ?? relatedPeople),
      options: mergedOptions,
      paiPanType: finalPaiPanType,
      qijuMethod: finalQijuMethod,
      school: finalSchool,
    });
  };

  useEffect(() => { onSavePendingChange?.(relatedPending); }, [relatedPending, onSavePendingChange]);
  useImperativeHandle(ref, () => ({
    plot: () => triggerRecalc(),
    setJianChu: (show) => onOptionChange("showJianChu", show),
    plotNow: () => {
      try {
        const now = chartZoneCurrentCivil(new Date(), zone);
        setDateStr(now.date); setTimeStr(now.time);
        triggerRecalc(now);
      } catch { return "时区无效，无法取此刻。请检查时区后重试。"; }
    },
    save: () => { if (!relatedPending) onSave?.(); },
  }));

  const onOptionChange = (key: string, value: any) => {
    switch (key) {
      case "showJiGan":
      case "showTianQin":
      case "tuiYanView":
      case "tuiYanGong":
      case "showJianChu":
        setOverlays(prev => ({ ...prev, [key]: value }));
        break;

      case "yearJiaJu":setYearJiaJu(String(value));break;
      case "dayJiaJu":setDayJiaJu(String(value));break;
      case "keJiaFenDun":setKeJiaFenDun(String(value));break;
      case "keZiZhengHuanShi":setKeZiZhengHuanShi(Number(value));break;
      case "jinhanMenPai":setJinhanMenPai(String(value));break;
      case "lateZiHourUseNextDay":setLateZiHourUseNextDay(Number(value));break;
      case "mixTian":case "mixXing":case "mixMen":case "mixShen":
        setMixLayers(prev=>({...prev,[key]:String(value)}));break;
      case "feiXingShun":case "feiMenShun":case "feiShenShun":
      case "feiMenZhongCan":case "feiMenZhongShow":
        setFeiOptions(prev=>({...prev,[key]:Number(value)}));break;
      case "paiPanType":
        setPaiPanType(value);
        break;
      case "qijuMethod":
        setQijuMethod(value);
        break;
      case "shuziReportNumber":
        setShuziReportNumber(value);
        break;
      case "school":
        setSchool(value);
        break;
      case "chartCategory":
        setChartCategory(value);
        break;
      case "yueJiaQiJuType":
        setYueJiaQiJuType(value);
        break;
      case "zhiShiType":
        setZhiShiType(value);
        break;
      case "kongMode":
        setKongMode(value);
        break;
      case "kongMarkBoth":
        setKongMarkBoth(value);
        break;
      case "showAllKong":
        setShowAllKong(value);
        break;
      case "yimaMode":
        setYimaMode(value);
        break;
      case "sex":
        setSex(value);
        break;
      case "shiftPalace":
        setShiftPalace(value);
        break;
      case "shiftZhiFuMode":
        setShiftZhiFuMode(value);
        break;
      case "after23NewDay":
        setAfter23NewDay(value);
        break;
      case "timeAlg":
        setTimeAlg(value);
        break;
      case "fengJu":
        setFengJu(value);
        break;
      default:
        break;
    }
    // 原版开关采用布尔值。旧实现把 0/1 数字覆写到 mergedOptions 最后，
    // 导致案例存档与源参数 schema 混杂；统一转换后触发真正计算。
    const boolKeys=new Set(["feiXingShun","feiMenShun","feiShenShun","feiMenZhongCan",
      "feiMenZhongShow","keZiZhengHuanShi"]);
    const nativeValue=boolKeys.has(key)?Boolean(Number(value)):value;
    triggerRecalc({ options: { [key]: nativeValue }, [key]: nativeValue });
  };

  return (
    <aside
      className={`horosa-astro-context-panel horosa-astro-input-panel horosa-dunjia-input-panel xy-qimen-settings ${
        isDrawerMode ? "is-drawer-panel" : ""
      }`}
    >
      <div className="horosa-dunjia-input-stack">
        {/* 标题栏 */}
        <div className="horosa-side-panel-heading">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
            <div>
              <div className="horosa-side-panel-title">遁甲设置</div>
              <div className="horosa-side-panel-subtitle">时间、地点与起盘选项</div>
            </div>
            {isDrawerMode && onCloseDrawer && (
              <ShadcnButton unstyled
                type="button"
                onClick={onCloseDrawer}
                className="horosa-drawer-close-btn"
                aria-label="关闭遁甲设置"
                style={{
                  background: "transparent",
                  border: "none",
                  fontSize: 20,
                  color: "var(--horosa-text-muted)",
                  cursor: "pointer",
                }}
              >
                ✕
              </ShadcnButton>
            )}
          </div>
        </div>

        {/* 1. 时间与地点 */}
        <div className="horosa-dunjia-input-section">
          <div className="horosa-dunjia-field-title">
            <span>时间与地点</span>
          </div>

          <TimePlaceControls
            label="遁甲"
            className="xy-liuyao-time-place"
            heading={null}
            referenceView
            value={{ date: dateStr, time: timeStr, zone, latitude: lat, longitude: lon, cityName: placeName }}
            onChange={(next: LiuYaoTimePlaceValue) => {
              const latitude = liuyaoCoordinate(next.latitude, "latitude");
              const longitude = liuyaoCoordinate(next.longitude, "longitude");
              if (latitude === undefined || longitude === undefined) return;
              setDateStr(next.date); setTimeStr(next.time); setZone(next.zone);
              setLat(latitude); setLon(longitude); setPlaceName(next.cityName);
              triggerRecalc({ date: next.date, time: next.time, zone: next.zone, lat: latitude,
                lon: longitude, place: next.cityName });
            }}
          />
        </div>

        {/* 2. 起盘选项 */}
        <div className="horosa-dunjia-input-section">
          <div className="horosa-dunjia-field-title">
            <span>起盘选项</span>
          </div>

          <div className="horosa-dunjia-select-grid">
            {/* 排盘 */}
            <XQSelect
              label="排盘"
              value={paiPanType}
              onChange={(val) => onOptionChange("paiPanType", Number(val))}
              options={PAIPAN_UI_OPTIONS}
            />

            {/* 起局 */}
            <XQSelect
              label="起局"
              value={qijuMethodSelectValue(paiPanType, qijuMethod)}
              onChange={(val) => onOptionChange("qijuMethod", String(val))}
              options={qijuMethodOptionsFor(paiPanType)}
            />

            {/* 盘式 */}
            <XQSelect
              label="盘式"
              value={school}
              onChange={(val) => onOptionChange("school", String(val))}
              options={SCHOOL_OPTIONS}
            />

            {/* 盘类 */}
            <XQSelect
              label="盘类"
              value={chartCategory}
              onChange={(val) => onOptionChange("chartCategory", String(val))}
              options={CHART_CATEGORY_OPTIONS}
            />

            <QiMenRelatedPeoplePicker
              people={relatedPeople}
              disabled={!onRecalculate}
              onChange={(next) => {
                setRelatedPeople(next);
                triggerRecalc({ faRelatedPeople: next });
              }}
            />
            {relatedPending && <span role="status">相关人员已更改，等待盘面更新后可保存。</span>}

            {/* 报数（阴盘模式专属） */}
            {qijuMethod === "shuzi" && (
              <label className="horosa-dunjia-select-field is-wide">
                <span>报数</span>
                <ShadcnInput unstyled
                  className="horosa-dunjia-input"
                  value={shuziReportNumber}
                  onChange={(e) => setShuziReportNumber(e.target.value)}
                  onBlur={() => onOptionChange("shuziReportNumber", shuziReportNumber)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      onOptionChange("shuziReportNumber", shuziReportNumber);
                    }
                  }}
                  placeholder="阴盘起局: 输入报数(各位求和÷9定局)"
                />
              </label>
            )}

            {/* 月家 */}
            <XQSelect
              label="月家"
              value={yueJiaQiJuType}
              disabled={paiPanType !== 1}
              onChange={(val) => onOptionChange("yueJiaQiJuType", Number(val))}
              options={YUEJIA_QIJU_OPTIONS}
            />


            {paiPanType === 0 && <XQSelect label="年家定局法" value={yearJiaJu}
              onChange={v=>onOptionChange("yearJiaJu",String(v))}
              options={[{value:"sanyuan",label:"三元起宫"},{value:"yinian",label:"逐年换局"}]}/>}
            {paiPanType === 2 && <XQSelect label="日家定局法" value={dayJiaJu}
              onChange={v=>onOptionChange("dayJiaJu",String(v))}
              options={[{value:"yiyuan",label:"六十日一局"},{value:"shitian",label:"十日一局"}]}/>}
            {paiPanType === 4 && <>
              <XQSelect label="刻家分遁法" value={keJiaFenDun}
                onChange={v=>onOptionChange("keJiaFenDun",String(v))}
                options={[{value:"zihou",label:"子后阳、午后阴"},{value:"jieqi",label:"按节气分阴阳遁"}]}/>
              <XQSelect label="刻家子正换时" value={keZiZhengHuanShi}
                onChange={v=>onOptionChange("keZiZhengHuanShi",Number(v))}
                options={[{value:0,label:"不开启"},{value:1,label:"子正换时"}]}/>
            </>}
            {paiPanType === 6 && <XQSelect label="八门排法" value={jinhanMenPai}
              onChange={v=>onOptionChange("jinhanMenPai",String(v))}
              options={[{value:"book",label:"书表直录（默认）"},{value:"shun",label:"全顺变体（休门北起顺布）"}]}/>}
            {school === "混合" && <>
              {([["mixTian","混合天盘"],["mixXing","混合九星"],["mixMen","混合八门"],["mixShen","混合八神"]] as const).map(([name,label])=>
                <XQSelect key={name} label={label} value={mixLayers[name]}
                  onChange={v=>onOptionChange(name,String(v))}
                  options={[{value:"",label:"按默认"},{value:"zhuan",label:"转盘"},{value:"fei",label:"飞盘"}]}/>)}
            </>}
            {(school === "飞盘" || school === "混合") && <>
              {([["feiXingShun","飞星顺飞"],["feiMenShun","飞门顺飞"],["feiShenShun","飞神顺飞"],
                ["feiMenZhongCan","飞门中宫参与"],["feiMenZhongShow","中门标示"]] as const).map(([name,label])=>
                <XQSelect key={name} label={label} value={feiOptions[name]}
                  onChange={v=>onOptionChange(name,Number(v))}
                  options={[{value:0,label:"关闭"},{value:1,label:"开启"}]}/>)}
            </>}
            <XQSelect label="晚子时使用次日时柱" value={lateZiHourUseNextDay}
              onChange={v=>onOptionChange("lateZiHourUseNextDay",Number(v))}
              options={[{value:0,label:"今日干起子时"},{value:1,label:"次日干起子时"}]}/>
            {/* 值使 */}
            <XQSelect
              label="值使"
              value={zhiShiType}
              disabled={school === "飞盘" || school === "混合"}
              onChange={(val) => onOptionChange("zhiShiType", Number(val))}
              options={ZHISHI_OPTIONS}
            />

            {/* 空亡 */}
            <XQSelect
              label="空亡"
              value={kongMode}
              onChange={(val) => onOptionChange("kongMode", String(val))}
              options={KONG_MODE_OPTIONS}
            />

            {/* 空亡标注 */}
            <XQSelect
              label="空亡标注"
              value={kongMarkBoth}
              onChange={(val) => onOptionChange("kongMarkBoth", Number(val))}
              options={[
                { value: 0, label: "单一模式(默认)" },
                { value: 1, label: "日空时空并标" },
              ]}
            />

            {/* 四柱空亡 */}
            <XQSelect
              label="四柱空亡"
              value={showAllKong}
              onChange={(val) => onOptionChange("showAllKong", Number(val))}
              options={[
                { value: 0, label: "不显示(默认)" },
                { value: 1, label: "显示年月日时空" },
              ]}
            />

            {paiPanType !== 6 && <QiMenOverlayControls options={{ ...overlays, ...mixLayers, school }} onOptionChange={onOptionChange} />}
            <QiMenJianChuField show={Boolean(overlays.showJianChu)} onChange={value => onOptionChange("showJianChu", value)} />

            {/* 驿马 */}
            <XQSelect
              label="驿马"
              value={yimaMode}
              onChange={(val) => onOptionChange("yimaMode", String(val))}
              options={MA_MODE_OPTIONS}
            />

            {/* 性别 */}
            <XQSelect
              label="性别"
              value={sex}
              onChange={(val) => onOptionChange("sex", Number(val))}
              options={SEX_OPTIONS}
            />

            {/* 移星 */}
            <XQSelect
              label="移星"
              value={shiftPalace}
              onChange={(val) => onOptionChange("shiftPalace", Number(val))}
              options={YIXING_OPTIONS}
            />

            {/* 日界 */}
            <XQSelect
              label="日界"
              value={after23NewDay}
              onChange={(val) => onOptionChange("after23NewDay", Number(val))}
              options={DAY_SWITCH_OPTIONS}
            />

            {/* 时间算法 */}
            <NumericTimeBasisSelect meanSolar={false} legacy={false}
              label="时间算法"
              value={timeAlg}
              onChange={(val) => onOptionChange("timeAlg", Number(val))}
            />

            {/* 封局 */}
            <XQSelect
              label="封局"
              value={fengJu}
              onChange={(val) => onOptionChange("fengJu", Number(val))}
              options={[
                { value: 0, label: "未封局" },
                { value: 1, label: "已封局" },
              ]}
            />

            {/* 格局释义 */}
            <div className="horosa-dunjia-toggle-field">
              <span>格局释义</span>
              <ShadcnButton size="sm" variant={showPatternInterpretation ? "secondary" : "outline"}
                type="button"
                aria-label="格局释义"
                aria-pressed={showPatternInterpretation}
                onClick={() => (onInterpretationsChange ?? setLocalInterpretations)(!showPatternInterpretation)}
              >
                {showPatternInterpretation ? "显示" : "隐藏"}
              </ShadcnButton>
            </div>

            {/* 传本设置 */}
            <div className="horosa-dunjia-toggle-field">
              <span>设置</span>
              <ShadcnButton size="sm" variant="outline"
                type="button"
                onClick={() => setShowSettingsModal(true)}
              >
                传本设置
              </ShadcnButton>
            </div>
          </div>

          {/* 操作按钮行 */}
          <div className="horosa-dunjia-action-row mt-3 grid grid-cols-2 gap-2">
            <ShadcnButton
              type="button"
              onClick={() => triggerRecalc()}
              className="min-w-0"
            >
              起盘
            </ShadcnButton>
            <ShadcnButton variant="outline"
              type="button"
              disabled={!onSave || relatedPending}
              onClick={() => onSave && !relatedPending && onSave()}
              className="min-w-0"
            >
              保存
            </ShadcnButton>
          </div>
          {extra}
        </div>
      </div>

      {/* 传本设置弹窗 Modal */}
      <QiMenCustomSettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        onConfirm={triggerRecalc}
        zhirunLeapDays={zhirunLeapDays}
        setZhirunLeapDays={setZhirunLeapDays}
        godsPreset={godsPreset}
        setGodsPreset={setGodsPreset}
        jiGongMode={jiGongMode}
        setJiGongMode={setJiGongMode}
        anGanMode={anGanMode}
        setAnGanMode={setAnGanMode}
        showAnZhi={showAnZhi}
        setShowAnZhi={setShowAnZhi}
        fullNameTips={fullNameTips}
        setFullNameTips={setFullNameTips}
      />
    </aside>
  );
});



