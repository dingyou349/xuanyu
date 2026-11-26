import { BirthGenderControl, CivilPlaceField, CivilTimeGroup, CivilTimeStepper, NumericTimeBasisSelect } from "../../components/time/CivilTimeControls";
import { CityPickerModal } from "../../components/CityPickerModal";
import { liuyaoCoordinate } from "../../platform/coordinateDegrees";
import { DivinationTimeField, type DivinationMoment } from "../horary/DivinationTimeField";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useEffect, useRef, useState } from "react";
import { XQSelect, XQCheckbox, XQSideSection } from "../../components/xq-ui";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import {
  siHuaTableFor,
  type ChartStarRef,
  type SiHuaTable,
  type StarLightTable,
} from "./ziweiDisplayOverrides";
import {
  ZiWeiCustomBrightnessEditor,
  ZiWeiCustomSihuaEditor,
} from "./ZiWeiCustomTablesPanel";
import { hasZiWeiLongitude } from "../../platform/ziwei/ziweiOptions";
import { readZiWeiExtraOptions } from "../../platform/ziwei/ziweiExtraOptions";
import { ZIWEI_PRESET_OPTIONS, presetOf, ZIWEI_SCHOOL_PRESETS } from "../../platform/zeri/ziweiPresets.js";
import { DI_ZI } from "./ziweiConstants";
import { shiftAstroCivilTime, type AstroCivilStep } from "../astroSettings/astroCivilStep";

function genderOf(raw: unknown): string {
  if (raw === 0 || raw === "0" || raw === "female" || raw === "女") return "female";
  if (raw === 1 || raw === "1" || raw === "male" || raw === "男") return "male";
  return "";
}

/**
 * 盘面显示开关（全部由前端渲染层真实消费，见 ZiWeiGridMatrix / ZiWeiCenterPalace）。
 * 任何在此声明的字段都必须在渲染层有真实消费点，否则即构成"可点击但无效果"的死开关。
 */
export interface ZiWeiDisplayOptions {
  showTips: boolean; // ZiWeiGridMatrix: 星曜悬浮提示
  showOthers: boolean; // ZiWeiGridMatrix: 杂曜吉煞
  showSmall: boolean; // ZiWeiGridMatrix: 十二神（博士/岁前等小星 + 长生十二神 phase）
  showStarLight: boolean; // ZiWeiGridMatrix: 庙旺亮度标注
  showLaiyin: boolean; // ZiWeiGridMatrix: 来因宫角标
  showBodyPalace: boolean; // ZiWeiGridMatrix: 身宫角标
  showSfszLine: boolean; // ZiWeiGridMatrix: 三合盘选中宫位与对宫间的虚线
  zihuaAlways: boolean; // ZiWeiGridMatrix: 宫干自化徽标是否常显（关闭时仅选中宫位显示）
  sixEvilBlack: boolean; // ZiWeiGridMatrix: 六煞书黑
  showMingSihua: boolean; // ZiWeiGridMatrix: 命宫内生年四化徽标
  showDaySihua: boolean; // ZiWeiGridMatrix: 日干四化徽标（按四柱日干实时计算）
  showYearAges: boolean; // ZiWeiGridMatrix: 大限岁数区间条（引擎 direction 值）
  showXiaoxianAges: boolean; // ZiWeiGridMatrix: 小限岁数条（引擎 smallDirection 值）
  centerContent: "clean" | "bazi" | "full"; // ZiWeiCenterPalace: 中宫信息分层
}

const ZW_DISPLAY_GROUPS = [
  { title: "星曜", options: [
    ["showTips", "星曜悬浮提示"], ["showOthers", "显示杂曜"],
    ["showSmall", "显示十二神", "十二神"], ["showStarLight", "庙旺标注"], ["sixEvilBlack", "六煞书黑"],
  ] },
  { title: "宫位与四化", options: [
    ["showLaiyin", "来因宫标记", "来因宫"], ["showBodyPalace", "身宫同缠标记", "身宫同缠"],
    ["showMingSihua", "命宫四化徽标", "命宫四化"], ["showDaySihua", "日干四化徽标", "日干四化"],
    ["zihuaAlways", "宫干自化常显", "自化常显"], ["showSfszLine", "三合盘对宫虚线"],
  ] },
  { title: "运限岁数", options: [["showYearAges", "流年岁数条", "流年岁数"], ["showXiaoxianAges", "小限岁数条", "小限岁数"]] },
] as const;

const ZW_DISPLAY_OVERLAYS = [
  { key: "childLimit", label: "童限", subtitle: "上大限前逐岁本命宫" },
  { key: "zhongxian", label: "沈氏三限", subtitle: "大限细分 2.5 年中限" },
  { key: "qishuWei", label: "河洛气数位", subtitle: "官禄宫干四化回照" },
  { key: "borrowPalace", label: "中州借宫", subtitle: "空宫借对宫正曜" },
  { key: "huoPan", label: "活盘", subtitle: "点宫为太极点重排宫名" },
  { key: "taiSuiRuGua", label: "紫云太岁入卦", subtitle: "关系人生肖落宫" },
] as const;

/** 原版「盘面显示」三档预设（完整/标准/精简）；自定义态不高亮。 */
const ZW_DISPLAY_PRESETS: Record<string, Partial<ZiWeiDisplayOptions>> = {
  full: {
    showOthers: true, showSmall: true, showStarLight: true, showLaiyin: true,
    showBodyPalace: true, showYearAges: true, showXiaoxianAges: true,
    zihuaAlways: true, showSfszLine: true,
  },
  standard: {
    showOthers: true, showSmall: false, showStarLight: true, showLaiyin: true,
    showBodyPalace: true, showYearAges: false, showXiaoxianAges: false,
    zihuaAlways: false, showSfszLine: true,
  },
  minimal: {
    showOthers: false, showSmall: false, showStarLight: false, showLaiyin: false,
    showBodyPalace: false, showYearAges: false, showXiaoxianAges: false,
    zihuaAlways: false, showSfszLine: false,
  },
};
const ZW_DISPLAY_PRESET_KEYS: (keyof ZiWeiDisplayOptions)[] = [
  "showOthers", "showSmall", "showStarLight", "showLaiyin", "showBodyPalace",
  "showYearAges", "showXiaoxianAges", "zihuaAlways", "showSfszLine",
];
function displayPresetOf(options: ZiWeiDisplayOptions): string {
  for (const [key, flags] of Object.entries(ZW_DISPLAY_PRESETS)) {
    if (ZW_DISPLAY_PRESET_KEYS.every((k) => Boolean(options[k]) === Boolean(flags[k]))) return key;
  }
  return "custom";
}

/**
 * 「流派预设」表与判据全部改用**原版逐字副本** `platform/zeri/ziweiPresets.js`
 * （10 档 × 28 键 + `presetOf(school, opts, lastPicked)`）。
 *
 * 此前本端自建了一份只含三合/飞星/全书三档、且只比 6 个键的简化表，于是其余七档被置灰并标注
 * 「本版不提供」—— 而原版左栏**十档全部可选**（实测）。简化表已删除，避免两份口径漂移。
 */

/** 原版 preset 字段名 → 本端选项字段名（原版叫 `sihua`，本端叫 `sihuaSchool`）。 */
function presetToSchoolOptions(preset: Record<string, unknown>): Partial<ZiWeiSchoolOptions> {
  const { label: _label, sihua, ...rest } = preset as { label?: unknown; sihua?: unknown } & Record<string, unknown>;
  return { ...(rest as Partial<ZiWeiSchoolOptions>), ...(sihua !== undefined ? { sihuaSchool: sihua as string } : {}) };
}

/**
 * 流派与传本算法选项。
 *
 * 计算类（timeAlg / lateZi / leapMonth / yearBoundary / tianmaBasis）已由
 * `platform/ziwei/ziweiCalculation.ts` 真实消费：任一项偏离本仓默认口径时，
 * `ZiWeiStudio` 会用本地 TS 传本引擎重排（不触发后端假重算）。
 * `chartType` 是纯盘面显示分支（四化盘/三合盘），不改安星。
 * `sihuaSchool` / `brightnessSource` 仍是显示层表覆盖。
 */
export interface ZiWeiSchoolOptions {
  timeAlg: number; // 0=真太阳时（需经度） / 1=直接时间（默认，现盘口径）
  chartType: number; // 1=四化盘（自化/日干四化徽标） / 0=三合盘（三方四正常显、隐藏自化）
  sihuaSchool: string; // 显示层：内置流派或 custom（存 localStorage['ziweiSihuaCustom']）
  brightnessSource: string; // 显示层：内置表或 custom（存 localStorage['ziweiBrightnessCustom']）
  yearBoundary: string; // 计算：lunar_1_1=正月初一（默认） / lichun=立春换年
  lateZi: string; // 计算：zi_zheng=子正换日（默认） / zi_chu=子初换日 / dual=双盘
  leapMonth: string; // 计算：mid_split=十五分界（默认） / next_month=整月归下月
  tianmaBasis: string; // 计算：month=月马（默认） / year=年支三合马
  /**
   * 传本扩展键（原版 `ZWEngineOptions` 的其余字段：daxianSpan / starSet / sanPan / shangShi /
   * huoling / kongNaming / lifeMasterBy / liuYueBasis / liunianSihuaGan / changshengStart /
   * changshengDirection / kuiYue / kongwangStyle / xiaoxianMode + 9 个显示层 overlay 开关）。
   *
   * 原版左栏**没有**这些键的独立控件 —— 它们只由「流派预设」下拉整体写入；
   * 本端照做：值域校验见 `platform/ziwei/ziweiExtraOptions.ts`（fail-closed）。
   */
  [extra: string]: unknown;
}

/** 本版不提供的项（缺输入/引擎不支持）的统一说明；已接线项不得使用。 */
const NowireHint: React.FC<{ text: string }> = ({ text }) => (
  <small className="ziwei-nowire-hint">本版不提供 · {text}</small>
);

export interface ZiWeiSettingsSidebarProps {
  chartParams?: any;
  chartName?: string;
  displayOptions: ZiWeiDisplayOptions;
  onUpdateDisplayOptions: (patch: Partial<ZiWeiDisplayOptions>) => void;
  schoolOptions: ZiWeiSchoolOptions;
  onUpdateSchoolOptions: (patch: Partial<ZiWeiSchoolOptions>) => void;
  onRecalculate?: (updatedParams?: any, updatedName?: string) => void;
  zeriMode?: boolean;
  sidebarExtra?: React.ReactNode;
  onChooseLocation?: () => void;
  onNow?: () => void;
  /** 已保存的自定义四化表（null = 无有效数据/坏数据已回退）。 */
  customSihuaTable?: SiHuaTable | null;
  /** 本地自定义四化表坏数据/补全提示（显示层已回退）。 */
  customSihuaNotice?: string | null;
  /** 保存自定义四化表；返回是否成功写入 localStorage。 */
  onSaveCustomSihua?: (table: SiHuaTable) => boolean;
  /** 已保存的自定义亮度表（null = 无有效数据/坏数据已回退）。 */
  customBrightnessTable?: StarLightTable | null;
  /** 本地自定义亮度表坏数据/补全提示（显示层已回退）。 */
  customBrightnessNotice?: string | null;
  /** 当前盘出现的星曜/地支，用于自定义亮度编辑器的覆盖模板。 */
  chartStars?: ChartStarRef[];
  /** 保存自定义亮度表；返回是否成功写入 localStorage。 */
  onSaveCustomBrightness?: (table: StarLightTable) => boolean;
  isDrawerMode?: boolean;
  onCloseDrawer?: () => void;
  /** 当前是否有传本参数偏离默认口径、由本地 TS 引擎接管。 */
  localEngineActive?: boolean;
  /** 本地引擎重排失败时的明确原因（失败时回退后端盘，不伪造）。 */
  localEngineError?: string | null;
  /** 存档里非法/不支持的传本参数提示（已按默认口径回显）。 */
  schoolOptionsNotice?: string | null;
}

export const ZiWeiSettingsSidebar: React.FC<ZiWeiSettingsSidebarProps> = ({
  chartParams,
  chartName = "紫微命盘",
  displayOptions,
  onUpdateDisplayOptions,
  schoolOptions,
  onUpdateSchoolOptions,
  onRecalculate,
  zeriMode = false,
  sidebarExtra,
  onChooseLocation,
  onNow,
  customSihuaTable = null,
  customSihuaNotice = null,
  onSaveCustomSihua,
  customBrightnessTable = null,
  customBrightnessNotice = null,
  chartStars = [],
  onSaveCustomBrightness,
  isDrawerMode = false,
  onCloseDrawer,
  localEngineActive = false,
  localEngineError = null,
  schoolOptionsNotice = null,
}) => {
  const [openSections, setOpenSections] = useState({
    timeSpace: true,
    school: true,
  });
  // 三合/飞星在排盘口径上同源（原版 `presetOf` 靠 `lastPicked` 消歧）：记住用户所选，避免选中后回显成另一档。
  const [lastSchoolPreset, setLastSchoolPreset] = useState<string>("sanhe");
  const schoolPresetValue = presetOf(schoolOptions.sihuaSchool, schoolOptions, lastSchoolPreset) as string;

  // ── 流派叠层（显示层后处理）开关的当前值 + 紫云关系人编辑 ──
  const overlayExtras = (() => {
    try {
      return readZiWeiExtraOptions({ options: schoolOptions });
    } catch {
      // 非法值由 Studio 侧报错（fail-closed）；此处只求「回显成未开」，不静默改用户选择。
      return {} as Record<string, unknown>;
    }
  })();
  const taiSuiRelatives = Array.isArray(schoolOptions.taiSuiRelatives)
    ? (schoolOptions.taiSuiRelatives as { branch?: string; role?: string; sex?: string }[])
    : [];
  const setTaiSuiRelatives = (next: { branch?: string; role?: string; sex?: string }[]) => {
    onUpdateSchoolOptions({ taiSuiRelatives: next });
  };
  const onUpdateRelative = (idx: number, patch: Partial<{ branch: string; role: string; sex: string }>) => {
    setTaiSuiRelatives(taiSuiRelatives.map((rel, i) => (i === idx ? { ...rel, ...patch } : rel)));
  };
  const removeRelative = (idx: number) => {
    setTaiSuiRelatives(taiSuiRelatives.filter((_, i) => i !== idx));
  };

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // ── 显示层自定义表编辑器（四化 / 亮度）──
  // 打开时预填：已保存的自定义表 > 当前内置流派表。保存只写显示层与 localStorage。
  const [sihuaEditorOpen, setSihuaEditorOpen] = useState(false);
  const [sihuaEditorSession, setSihuaEditorSession] = useState(0);
  const [brightnessEditorOpen, setBrightnessEditorOpen] = useState(false);
  const [brightnessEditorSession, setBrightnessEditorSession] = useState(0);

  // 记住最近一次内置选择：取消自定义编辑且尚未保存时回退到它。
  const lastBuiltinSihuaRef = useRef(
    schoolOptions.sihuaSchool !== "custom" ? schoolOptions.sihuaSchool : "beipai",
  );
  const lastBuiltinBrightnessRef = useRef(
    schoolOptions.brightnessSource !== "custom" ? schoolOptions.brightnessSource : "zi_jian",
  );
  useEffect(() => {
    if (schoolOptions.sihuaSchool !== "custom") {
      lastBuiltinSihuaRef.current = schoolOptions.sihuaSchool;
    }
    if (schoolOptions.brightnessSource !== "custom") {
      lastBuiltinBrightnessRef.current = schoolOptions.brightnessSource;
    }
  }, [schoolOptions.sihuaSchool, schoolOptions.brightnessSource]);

  const sihuaPresetTable = siHuaTableFor(lastBuiltinSihuaRef.current || "beipai");
  const sihuaEditorInitial = customSihuaTable || sihuaPresetTable;

  const handleSihuaSchoolChange = (value: string) => {
    if (value === "custom") {
      setSihuaEditorSession((session) => session + 1);
      setSihuaEditorOpen(true);
      onUpdateSchoolOptions({ sihuaSchool: "custom" });
      return;
    }
    setSihuaEditorOpen(false);
    onUpdateSchoolOptions({ sihuaSchool: value });
  };

  const handleCancelSihuaCustom = () => {
    setSihuaEditorOpen(false);
    if (!customSihuaTable) {
      onUpdateSchoolOptions({ sihuaSchool: lastBuiltinSihuaRef.current || "beipai" });
    }
  };

  const handleBrightnessSourceChange = (value: string) => {
    if (value === "custom") {
      setBrightnessEditorSession((session) => session + 1);
      setBrightnessEditorOpen(true);
      onUpdateSchoolOptions({ brightnessSource: "custom" });
      return;
    }
    setBrightnessEditorOpen(false);
    onUpdateSchoolOptions({ brightnessSource: value });
  };

  const handleCancelBrightnessCustom = () => {
    setBrightnessEditorOpen(false);
    if (!customBrightnessTable) {
      onUpdateSchoolOptions({
        brightnessSource: lastBuiltinBrightnessRef.current || "zi_jian",
      });
    }
  };

  // 基础生辰时空参数
  const [date, setDate] = useState<string>(() => chartParams?.date ?? "");
  const [time, setTime] = useState<string>(() => chartParams?.time ?? "");
  const [zone, setZone] = useState<string>(() => chartParams?.zone || "+08:00");
  const [gender, setGender] = useState<string>(() => genderOf(chartParams?.gender));
  const [stepUnit, setStepUnit] = useState<AstroCivilStep>("4m");
  const [timeError, setTimeError] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const momentRef = useRef<DivinationMoment>({ date, time, zone });
  // Desktop and mobile drawers are separate mounted controls. Both follow a
  // newly calculated chart while retaining an in-progress local draft until it changes.
  useEffect(() => { const next = chartParams?.date ?? ""; momentRef.current = { ...momentRef.current, date: next }; setDate(next); }, [chartParams?.date]);
  useEffect(() => { const next = chartParams?.time ?? ""; momentRef.current = { ...momentRef.current, time: next }; setTime(next); }, [chartParams?.time]);
  useEffect(() => { const next = chartParams?.zone || "+08:00"; momentRef.current = { ...momentRef.current, zone: next }; setZone(next); }, [chartParams?.zone]);
  useEffect(() => setGender(genderOf(chartParams?.gender)), [chartParams?.gender]);

  // 真太阳时需要出生地经度；缺经度时该档置灰并明确说明（不静默当作已生效）。
  const hasLongitude = hasZiWeiLongitude(chartParams);

  const saveMoment = (moment: DivinationMoment) => {
    momentRef.current = moment;
    setTimeError(""); setDate(moment.date); setTime(moment.time); setZone(moment.zone);
  };
  const commitMoment = (moment: DivinationMoment) => {
    saveMoment(moment);
    onRecalculate?.({...chartParams, ...moment, gender});
  };

  // 弹层内调整是草稿，外行调整立即重排。
  const shiftTime = (delta: number, commit: boolean) => {
    try {
      const current = momentRef.current;
      const next = { ...current, ...shiftAstroCivilTime(current.date, current.time, stepUnit, delta < 0 ? -1 : 1) };
      if (commit) commitMoment(next); else saveMoment(next);
    } catch {
      setTimeError("日期或时间无效，无法步进。");
    }
  };
  const handleStepTime = (delta: number) => shiftTime(delta, true);

  const handleGenderChange = (nextGender: string) => {
    setGender(nextGender);
    if (onRecalculate) {
      onRecalculate({
        ...chartParams,
        ...momentRef.current,
        gender: nextGender,
      });
    }
  };

  const setNow = () => {
    if (onNow) { onNow(); return; }
    try { const currentZone = momentRef.current.zone; commitMoment({...chartZoneCurrentCivil(new Date(), currentZone), zone: currentZone}); }
    catch { setTimeError("时区无效，无法取此刻。请检查时区后重试。"); }
  };
  const setDraftNow = () => {
    try { const currentZone = momentRef.current.zone; saveMoment({...chartZoneCurrentCivil(new Date(), currentZone), zone: currentZone}); }
    catch { setTimeError("时区无效，无法取此刻。请检查时区后重试。"); }
  };

  return (
    <div className={`pc-ziwei-settings-sidebar ${isDrawerMode ? "is-drawer-mode" : ""}`} data-workbench-settings={isDrawerMode ? "sheet" : undefined}>
      {/* 顶栏标题 */}
      <div className="horosa-side-panel-heading">
        <div>
          <div className="horosa-side-panel-title">紫微设置</div>
          <div className="horosa-side-panel-subtitle">时间步进、流派与盘面选项</div>
        </div>
        {isDrawerMode && (
          <ShadcnButton unstyled
            type="button"
            className="drawer-close-inline-btn"
            onClick={onCloseDrawer}
            aria-label="关闭设置抽屉"
          >
            ✕
          </ShadcnButton>
        )}
      </div>

      <div className="horosa-ziwei-input-stack">
        {sidebarExtra}
        {/* Section 1: 生辰时空与步进 */}
        <div className="horosa-side-section">
          <ShadcnButton unstyled
            type="button"
            className="horosa-section-header-btn"
            onClick={() => toggleSection("timeSpace")}
          >
            <span className="section-head-title">生辰时空与步进</span>
            <span className={`collapse-arrow ${openSections.timeSpace ? "is-open" : ""}`}>▼</span>
          </ShadcnButton>

          {openSections.timeSpace && (
            <div className="horosa-section-body civil-birth-controls">
              <CivilTimeGroup zone={zone} error={timeError} stepper={
                <CivilTimeStepper step={stepUnit} onStepChange={setStepUnit} onShift={handleStepTime}
                  stepLabel="时间微调步进" onNow={setNow} onApply={() => commitMoment(momentRef.current)} />}>
                <DivinationTimeField label={zeriMode ? "紫微择日" : "出生"} triggerLabel="出生日期与时间"
                  value={{date,time,zone}} onCommit={commitMoment} onDraftChange={saveMoment} onQuickCommit={commitMoment}
                  step={stepUnit} onStepChange={setStepUnit} onShift={delta => shiftTime(delta, false)} onNow={setDraftNow} />
              </CivilTimeGroup>
              <div className="civil-birth-options">
                <BirthGenderControl value={gender} onChange={handleGenderChange} />
                <NumericTimeBasisSelect label="计算基准时间" value={schoolOptions.timeAlg}
                  meanSolar={false} legacy={false} hasLongitude={hasLongitude}
                  onChange={timeAlg => onUpdateSchoolOptions({timeAlg})} />
              </div>
              {!hasLongitude && <div data-nowire="timeAlg"><NowireHint text="缺出生地经度，无法计算真太阳时；可选择直接时间。" /></div>}
              <CivilPlaceField aria-label="紫微选择地点" cityName={chartParams?.cityName || chartParams?.place}
                latitude={chartParams?.latitude ?? chartParams?.lat} longitude={chartParams?.longitude ?? chartParams?.lon}
                disabled={!onChooseLocation && !onRecalculate} onClick={() => onChooseLocation ? onChooseLocation() : setPickerOpen(true)} />
              <CityPickerModal staged isOpen={pickerOpen} resetOnReopen applySelectedZone timeZoneDate={date}
                initialCityName={chartParams?.cityName || chartParams?.place || "当前坐标"}
                initialLatitude={liuyaoCoordinate(chartParams?.latitude ?? chartParams?.lat, "latitude")}
                initialLongitude={liuyaoCoordinate(chartParams?.longitude ?? chartParams?.lon, "longitude")}
                initialZone={zone || undefined} onCancel={() => setPickerOpen(false)} onConfirm={location => {
                  setPickerOpen(false);
                  if (!Number.isFinite(location.latitude) || Math.abs(location.latitude) > 90 ||
                      !Number.isFinite(location.longitude) || Math.abs(location.longitude) > 180) {
                    setTimeError("请选择有效的地点坐标。"); return;
                  }
                  try { chartZoneCurrentCivil(new Date(), location.zone); }
                  catch { setTimeError("请选择有效的地点时区。"); return; }
                  const moment = { ...momentRef.current, zone: location.zone };
                  saveMoment(moment);
                  const cityName = location.fullName || location.city;
                  onRecalculate?.({ ...chartParams, ...moment, latitude: location.latitude, longitude: location.longitude,
                    lat: location.latitude, lon: location.longitude, cityName, place: cityName, gender });
                }} />
            </div>
          )}
        </div>

        {/* Section 2: 流派与传本算法 */}
        <div className="horosa-side-section">
          <ShadcnButton unstyled
            type="button"
            className="horosa-section-header-btn"
            onClick={() => toggleSection("school")}
          >
            <span className="section-head-title">流派与传本算法</span>
            <span className={`collapse-arrow ${openSections.school ? "is-open" : ""}`}>▼</span>
          </ShadcnButton>

          {openSections.school && (
            <div className="horosa-section-body">
              {(localEngineActive || localEngineError || schoolOptionsNotice) && (
                <div className="ziwei-nowire-banner" role="note">
                  {localEngineActive && (
                    <span className="ziwei-local-engine-tag">当前：已按本机传本设置重排</span>
                  )}
                  {localEngineError && (
                    <span className="ziwei-custom-warning" role="alert">
                      {" "}重排失败，已按默认设置显示：{localEngineError}
                    </span>
                  )}
                  {schoolOptionsNotice && (
                    <span className="ziwei-custom-warning" role="status">
                      {" "}{schoolOptionsNotice}
                    </span>
                  )}
                </div>
              )}
              <div className="horosa-field-grid">
                {/* 流派预设（原版十档 + 自定义，**全部可选**；一键套用该流派的全部传本开关） */}
                <div className="horosa-field-block full-width">
                  <XQSelect
                    label="流派预设"
                    value={schoolPresetValue}
                    onChange={(val) => {
                      const key = String(val);
                      const preset = (ZIWEI_SCHOOL_PRESETS as Record<string, Record<string, unknown>>)[key];
                      if (!preset) return;
                      setLastSchoolPreset(key);
                      onUpdateSchoolOptions(presetToSchoolOptions(preset));
                    }}
                    options={ZIWEI_PRESET_OPTIONS as any}
                  />
                </div>

                {/* 四化流派 */}
                <div className={`horosa-field-block${sihuaEditorOpen ? " ziwei-field-wide" : ""}`}>
                  <XQSelect
                    label="十干四化流派"
                    value={schoolOptions.sihuaSchool}
                    onChange={(val) => handleSihuaSchoolChange(String(val))}
                    options={[
                      { value: "beipai", label: "通用飞星派 (庚太阴科/天同忌)" },
                      { value: "zhongzhou", label: "王亭之中州派 (戊右弼科/庚天府科)" },
                      { value: "quanshu", label: "紫微斗数全书系 (庚天同科/太阴忌)" },
                      { value: "beixiang", label: "北派秘传 (天同科/天相忌)" },
                      { value: "custom", label: "自定义…（编辑十干四化并存入本机）" },
                    ]}
                  />
                  {customSihuaNotice && (
                    <div className="ziwei-custom-warning" role="status">
                      {customSihuaNotice}
                    </div>
                  )}
                  {sihuaEditorOpen && (
                    <ZiWeiCustomSihuaEditor
                      key={`sihua-custom-${sihuaEditorSession}`}
                      initialTable={sihuaEditorInitial}
                      presetTable={sihuaPresetTable}
                      onSave={onSaveCustomSihua || (() => false)}
                      onCancel={handleCancelSihuaCustom}
                    />
                  )}
                </div>

                {/* 庙旺亮度源 */}
                <div className={`horosa-field-block${brightnessEditorOpen ? " ziwei-field-wide" : ""}`}>
                  <XQSelect
                    label="星曜庙旺体系"
                    value={schoolOptions.brightnessSource}
                    onChange={(val) => handleBrightnessSourceChange(String(val))}
                    options={[
                      { value: "zi_jian", label: "经典通用（默认，中州五档）" },
                      { value: "quanshu", label: "《紫微斗数全书》煞星改订" },
                      { value: "quanshu_full", label: "《紫微斗数全书》七档全表" },
                      { value: "custom", label: "自定义…（粘贴亮度 JSON 并存入本机）" },
                    ]}
                  />
                  {customBrightnessNotice && (
                    <div className="ziwei-custom-warning" role="status">
                      {customBrightnessNotice}
                    </div>
                  )}
                  {brightnessEditorOpen && (
                    <ZiWeiCustomBrightnessEditor
                      key={`brightness-custom-${brightnessEditorSession}`}
                      initialTable={customBrightnessTable}
                      chartStars={chartStars}
                      onSave={onSaveCustomBrightness || (() => false)}
                      onCancel={handleCancelBrightnessCustom}
                    />
                  )}
                </div>

                {/* 盘式选择：纯显示分支，不改安星 */}
                <div className="horosa-field-block">
                  <XQSelect
                    label="排盘盘式"
                    value={schoolOptions.chartType}
                    onChange={(val) => onUpdateSchoolOptions({ chartType: Number(val) })}
                    options={[
                      { value: 1, label: "四化盘 (宫干自化/日干四化徽标)" },
                      { value: 0, label: "三合盘 (三方四正常显，隐藏自化徽标)" },
                    ]}
                  />
                </div>

                {/* 晚子时换日：真实改变换日/农历日/双盘 */}
                <div className="horosa-field-block">
                  <XQSelect
                    label="晚子时规则"
                    value={schoolOptions.lateZi}
                    onChange={(val) => onUpdateSchoolOptions({ lateZi: String(val) })}
                    options={[
                      { value: "zi_zheng", label: "子正换日 (0点为日界，默认·现盘口径)" },
                      { value: "zi_chu", label: "子初换日 (23点起算次日，主流)" },
                      { value: "dual", label: "双盘 (23点生辰：当日盘/次日盘)" },
                    ]}
                  />
                </div>

                {/* 闰月划分 */}
                <div className="horosa-field-block">
                  <XQSelect
                    label="闰月处理法则"
                    value={schoolOptions.leapMonth}
                    onChange={(val) => onUpdateSchoolOptions({ leapMonth: String(val) })}
                    options={[
                      { value: "mid_split", label: "月半分界 (十五前随本月，十六后随下月，默认)" },
                      { value: "next_month", label: "并入下月 (全按下一月计算)" },
                    ]}
                  />
                </div>

                {/* 定年界线 */}
                <div className="horosa-field-block">
                  <XQSelect
                    label="岁首定年界线"
                    value={schoolOptions.yearBoundary}
                    onChange={(val) => onUpdateSchoolOptions({ yearBoundary: String(val) })}
                    options={[
                      { value: "lunar_1_1", label: "正月初一 (斗数传统，默认)" },
                      { value: "lichun", label: "立春交节 (随八字节气换年)" },
                    ]}
                  />
                </div>

                {/* 天马依据 */}
                <div className="horosa-field-block">
                  <XQSelect
                    label="天马起法依据"
                    value={schoolOptions.tianmaBasis}
                    onChange={(val) => onUpdateSchoolOptions({ tianmaBasis: String(val) })}
                    options={[
                      { value: "month", label: "月马 (月支起天马，默认·现盘口径)" },
                      { value: "year", label: "年支三合马 (年支起天马，通行主流)" },
                    ]}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <XQSideSection title={<span className="text-[length:var(--xy-text-sm)]">盘面显示与标记</span>}
          role="group" aria-label="盘面显示与标记" className="mb-0 shrink-0 rounded-(--xy-radius-md)">
          <div className="xy-workbench-settings-stack">
            <XQSelect
              label="盘面显示"
              value={displayPresetOf(displayOptions)}
              onChange={(value) => {
                const preset = ZW_DISPLAY_PRESETS[value];
                if (preset) onUpdateDisplayOptions(preset);
              }}
              options={[
                { value: "full", label: "完整" },
                { value: "standard", label: "标准" },
                { value: "minimal", label: "精简" },
                { value: "custom", label: "自定义" },
              ]}
            />
            <XQSelect<ZiWeiDisplayOptions["centerContent"]>
              label="中宫信息展示层级"
              value={displayOptions.centerContent}
              onChange={(centerContent) => onUpdateDisplayOptions({ centerContent })}
              options={[
                { value: "clean", label: "简洁模式 (四柱核心与命身主)", shortLabel: "简洁模式" },
                { value: "bazi", label: "四柱与节气要素" },
                { value: "full", label: "全量信息 (含子斗、斗君与对冲)", shortLabel: "全量信息" },
              ]}
            />
            {ZW_DISPLAY_GROUPS.map(({ title, options }) => (
              <FieldSet key={title} className="min-w-0 border-t border-xy-border pt-0.5">
                <FieldLegend variant="label" className="mb-0 px-1 text-xy-text-secondary data-[variant=label]:text-[length:var(--xy-text-xs)]">
                  {title}
                </FieldLegend>
                <div className="grid grid-cols-2 gap-1">
                  {options.map(([key, label, shortLabel]) => {
                    const oppositeLine = key === "showSfszLine";
                    const disabled = oppositeLine && schoolOptions.chartType === 1;
                    return <XQCheckbox
                      key={key}
                      checked={key === "showTips" ? displayOptions.showTips !== false : displayOptions[key]}
                      disabled={disabled}
                      label={shortLabel ?? label}
                      ariaLabel={shortLabel ? label : undefined}
                      subtitle={disabled ? "四化盘不画该虚线，切换到三合盘后可用" : undefined}
                      className={oppositeLine || key === "showTips" ? "xy-workbench-choice col-span-full" : "xy-workbench-choice"}
                      onChange={(checked) => onUpdateDisplayOptions({ [key]: checked })}
                    />;
                  })}
                </div>
              </FieldSet>
            ))}
          </div>
        </XQSideSection>

        {/* 叠层只影响显示，沿用流派预设的选项值。 */}
        <XQSideSection title={<span className="text-[length:var(--xy-text-sm)]">流派叠层（显示）</span>}
          role="group" aria-label="流派叠层（显示）" className="mb-0 shrink-0 rounded-(--xy-radius-md)">
          <div className="@container/ziwei-overlays">
            <div className="grid gap-1 @min-[20rem]/ziwei-overlays:grid-cols-2">
              {ZW_DISPLAY_OVERLAYS.map(({ key, label, subtitle }) => (
                <XQCheckbox
                  key={key}
                  checked={overlayExtras[key] === true}
                  label={label}
                  subtitle={subtitle}
                  className="xy-workbench-choice"
                  onChange={(checked) => onUpdateSchoolOptions({ [key]: checked })}
                />
              ))}
            </div>
          </div>

          {/* 紫云关系人列表：随盘存，不入预设比较（参考端 `ziweiPresets.js:6` 同口径）。 */}
          {overlayExtras.taiSuiRuGua === true && (
            <div className="ziwei-relative-editor mt-2 grid gap-2 border-t border-xy-border pt-2">
              {taiSuiRelatives.map((rel, idx) => (
                <div key={`rel-${idx}`} className="ziwei-relative-row grid min-w-0 grid-cols-2 gap-1">
                  <XQSelect
                    ariaLabel={`关系人${idx + 1}生肖`}
                    value={rel.branch || ""}
                    onChange={(val) => onUpdateRelative(idx, { branch: String(val) })}
                    options={DI_ZI.map((zhi) => ({ value: zhi, label: `${zhi}（生肖）`, shortLabel: `生肖${zhi}` }))}
                  />
                  <XQSelect
                    ariaLabel={`关系人${idx + 1}角色`}
                    value={rel.role || ""}
                    onChange={(val) => onUpdateRelative(idx, { role: String(val) })}
                    options={[
                      { value: "", label: "（角色）", shortLabel: "角色" },
                      ...["父", "母", "配偶", "子", "女", "兄弟", "姊妹", "友"].map((r) => ({
                        value: r,
                        label: r,
                      })),
                    ]}
                  />
                  <XQSelect
                    ariaLabel={`关系人${idx + 1}性别`}
                    value={rel.sex || ""}
                    onChange={(val) => onUpdateRelative(idx, { sex: String(val) })}
                    options={[
                      { value: "", label: "（性别）", shortLabel: "性别" },
                      { value: "male", label: "男" },
                      { value: "female", label: "女" },
                    ]}
                  />
                  <ShadcnButton variant="ghost" size="sm" className="min-h-(--xy-settings-control-height)" aria-label={`移除关系人${idx + 1}`} onClick={() => removeRelative(idx)} type="button">
                    移除
                  </ShadcnButton>
                </div>
              ))}
              <ShadcnButton variant="outline" size="sm" className="min-h-(--xy-settings-control-height)" onClick={() =>
                  setTaiSuiRelatives([
                    ...taiSuiRelatives,
                    { branch: "子", role: "", sex: "" },
                  ])
                } type="button">
                ＋添加关系人
              </ShadcnButton>
            </div>
          )}
        </XQSideSection>
      </div>
    </div>
  );
};
