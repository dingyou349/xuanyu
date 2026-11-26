import { CivilPlaceField, CivilTimeGroup, CivilTimeStepper, NumericTimeBasisSelect } from "../components/time/CivilTimeControls";
import { REFERENCE_CIVIL_STEPS } from "../components/time/civilTimeOptions";
import { CityPickerModal, type SelectedLocation } from "../components/CityPickerModal";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import React, { useState, useEffect } from "react";
import {
  type BaZiOpt,
  DEFAULT_BAZI_OPT,
  saveBaZiOpt,
} from "./baziSettings/baziSettingsConstants";
import { XQSelect } from "../components/xq-ui";
import { chartZoneCurrentCivil } from "./astroOriginalRadixParams";
import { DivinationTimeField, type DivinationMoment } from "./horary/DivinationTimeField";
import {
  buildBaZiNativeRecalculateParams,
  isBaziCalculationOption,
  shiftBaZiCivilTime,
  type BaZiStepUnit,
} from "./baziSettings/baziCalculationInput";

export * from "./baziSettings/baziSettingsConstants";

export interface BaZiSettingsSidebarProps {
  chartData: any;
  baziOpt: BaZiOpt;
  onUpdateBaziOpt: (newOpt: BaZiOpt) => void;
  onRecalculate?: (updatedParams?: any, updatedName?: string) => void;
  isDrawerMode?: boolean;
  chartStyle?: "fine" | "simple" | "ancient";
  extra?: React.ReactNode;
  onChooseLocation?: () => void;
}

export function BaZiSettingsSidebar({
  chartData,
  baziOpt = DEFAULT_BAZI_OPT,
  onUpdateBaziOpt,
  onRecalculate,
  isDrawerMode = false,
  chartStyle = "fine",
  extra,
  onChooseLocation,
}: BaZiSettingsSidebarProps) {
  const params = chartData?.params || {};

  // Form field state
  const [dateStr, setDateStr] = useState<string>(params.date || "2003-11-28");
  const [timeStr, setTimeStr] = useState<string>(params.time || "16:30:25");
  const [cityName, setCityName] = useState<string>(
    params.cityName || params.place || "黄岩区"
  );
  const [lat, setLat] = useState<number>(params.latitude ?? params.lat ?? 28.65);
  const [lon, setLon] = useState<number>(params.longitude ?? params.lon ?? 121.26);
  const [zone, setZone] = useState<string>(params.zone || "+08:00");
  const [timeError, setTimeError] = useState("");
  const [stepSize, setStepSize] = useState<BaZiStepUnit>("4m");
  const [locationOpen, setLocationOpen] = useState(false);

  // Sync params when chartData changes
  useEffect(() => {
    if (params.date) setDateStr(params.date);
    if (params.time) setTimeStr(params.time);
    if (params.cityName || params.place) {
      setCityName(params.cityName || params.place || "黄岩区");
    }
    if (typeof (params.latitude ?? params.lat) === "number") setLat(params.latitude ?? params.lat);
    if (typeof (params.longitude ?? params.lon) === "number") setLon(params.longitude ?? params.lon);
    if (params.zone) setZone(params.zone);
  }, [
    params.date,
    params.time,
    params.cityName,
    params.place,
    params.latitude,
    params.longitude,
    params.lat,
    params.lon,
    params.zone,
  ]);

  const updateOpt = <K extends keyof BaZiOpt>(key: K, val: BaZiOpt[K]) => {
    const next = { ...baziOpt, [key]: val };
    onUpdateBaziOpt(next);
    saveBaZiOpt(next);
    // PC CnTraditionInput.onFieldsChange recalculates after computational
    // setting changes. Use the *next* options, not stale React props.
    if (isBaziCalculationOption(key)) triggerRecalc(undefined,next);
  };

  const triggerRecalc = (override?: {
    date?: string;
    time?: string;
    lat?: number;
    lon?: number;
    zone?: string;
    cityName?: string;
    gender?: number;
  }, nextOpt:BaZiOpt=baziOpt) => {
    if (!onRecalculate) return;
    const opt=override?.gender===undefined?nextOpt:{...nextOpt,gender:override.gender};
    onRecalculate(buildBaZiNativeRecalculateParams(params,{
      date:override?.date??dateStr,
      time:override?.time??timeStr,
      latitude:override?.lat??lat,
      longitude:override?.lon??lon,
      zone:override?.zone??zone,
      cityName:override?.cityName??cityName,
    },opt));
  };

  const changeMoment = (next: DivinationMoment, confirmed: boolean) => {
    setTimeError("");
    setDateStr(next.date);
    setTimeStr(next.time);
    setZone(next.zone);
    if (confirmed) triggerRecalc(next);
  };

  const stepTime = (direction: 1 | -1, confirmed = true) => {
    try {
      const stepped = shiftBaZiCivilTime(dateStr,timeStr,stepSize,direction);
      changeMoment({ ...stepped, zone }, confirmed);
    } catch (e) {
      setTimeError(e instanceof Error ? e.message : "八字日期或时间无效");
    }
  };

  // "此刻" (Now)
  const setNow = (confirmed = true) => {
    try { changeMoment({ ...chartZoneCurrentCivil(new Date(), zone), zone }, confirmed); }
    catch { setTimeError("时区无效，无法取此刻。请检查时区后重试。"); return; }
  };

  const applyLocation = (location: SelectedLocation) => {
    const city = location.fullName || location.city;
    setLocationOpen(false);
    setCityName(city);
    setLat(location.latitude);
    setLon(location.longitude);
    setZone(location.zone);
    triggerRecalc({lat: location.latitude, lon: location.longitude, zone: location.zone, cityName: city});
  };

  const isAncient = chartStyle === "ancient";

  return (
    <div className={`pc-bazi-settings-sidebar ${isDrawerMode ? "is-drawer-mode" : ""}`} data-workbench-settings={isDrawerMode ? "sheet" : ""}>
      {/* The enclosing drawer supplies its own title and close control. */}
      {!isDrawerMode && (
        <div className="horosa-side-panel-heading">
          <div className="heading-copy">
            <div className="horosa-side-panel-title">八字设置</div>
          </div>
        </div>
      )}

      <div className="horosa-bazi-input-stack">
        {extra}
        <Tabs defaultValue="chart" className="min-w-0 flex-col">
          <TabsList aria-label="八字参数分类" className="grid w-full grid-cols-3">
            <TabsTrigger value="chart">起盘</TabsTrigger>
            <TabsTrigger value="rules">口径</TabsTrigger>
            <TabsTrigger value="display">显示</TabsTrigger>
          </TabsList>
          <TabsContent value="chart" keepMounted className="space-y-2">
            <Collapsible className="horosa-side-section" defaultOpen>
              <CollapsibleTrigger render={<ShadcnButton unstyled />} className="horosa-section-header-btn">
                <span className="section-head-title">时间与地点</span>
                <span className="collapse-arrow" aria-hidden="true">▾</span>
              </CollapsibleTrigger>
              <CollapsibleContent className="horosa-section-body civil-time-place">
                <CivilTimeGroup zone={zone} error={timeError} stepper={
                  <CivilTimeStepper step={stepSize} onStepChange={value => setStepSize(value as BaZiStepUnit)}
                    stepOptions={REFERENCE_CIVIL_STEPS} onShift={stepTime} onNow={() => setNow()}
                    onApply={() => triggerRecalc()} backwardLabel="后退一个时间步长" forwardLabel="前进一个时间步长" />}>
                  <DivinationTimeField label="出生" triggerLabel="出生日期与时间" value={{date: dateStr, time: timeStr, zone}}
                    step={stepSize} stepOptions={REFERENCE_CIVIL_STEPS} onStepChange={value => setStepSize(value as BaZiStepUnit)}
                    onShift={direction => stepTime(direction, false)} onNow={() => setNow(false)}
                    onDraftChange={next => changeMoment(next, false)} onCommit={next => changeMoment(next, true)} />
                </CivilTimeGroup>
                <CivilPlaceField cityName={cityName} latitude={lat} longitude={lon} aria-label="选择地点"
                  onClick={onChooseLocation ?? (() => setLocationOpen(true))} />
                <CityPickerModal isOpen={locationOpen} resetOnReopen staged applySelectedZone timeZoneDate={dateStr}
                  initialCityName={cityName} initialLatitude={lat} initialLongitude={lon} initialZone={zone}
                  onCancel={() => setLocationOpen(false)} onConfirm={applyLocation} />
              </CollapsibleContent>
            </Collapsible>

            <Collapsible className="horosa-side-section" defaultOpen>
              <CollapsibleTrigger render={<ShadcnButton unstyled />} className="horosa-section-header-btn">
                <span className="section-head-title">基本起盘</span>
                <span className="collapse-arrow" aria-hidden="true">▾</span>
              </CollapsibleTrigger>
              <CollapsibleContent className="horosa-section-body">
                <div className="horosa-field-grid xy-workbench-settings-grid">
                  {/* 性别 */}
                  <XQSelect
                    label="性别"
                    value={baziOpt.gender ?? 1}
                    onChange={(val) => {
                      const num = Number(val);
                      updateOpt("gender", num);
                    }}
                    options={[
                      { value: 1, label: "男" },
                      { value: 0, label: "女" },
                      { value: -1, label: "未知(按男排)" },
                    ]}
                  />

                  {/* 时间算法 */}
                  <NumericTimeBasisSelect label="时间算法" value={baziOpt.timeAlg ?? 0}
                    onChange={val => updateOpt("timeAlg",val)} />

                  <div data-settings-span="full">
                    <XQSelect
                      label="晚子时"
                      value={baziOpt.ziHourMode ?? "zichu"}
                      onChange={(val) => updateOpt("ziHourMode", val as any)}
                      options={[
                        { value: "zichu", label: "子初换日（23点即换日）" },
                        { value: "zichuToday", label: "子初换日·时干今日" },
                        { value: "yezi", label: "夜子时（日守今·时干次日）" },
                        { value: "zizheng", label: "子正换日（24点换日）" },
                      ]}
                    />
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>
          </TabsContent>

          <TabsContent value="rules" keepMounted className="space-y-2">
            <Collapsible className="horosa-side-section" defaultOpen>
              <CollapsibleTrigger render={<ShadcnButton unstyled />} className="horosa-section-header-btn">
                <span className="section-head-title">起盘口径</span>
                <span className="collapse-arrow" aria-hidden="true">▾</span>
              </CollapsibleTrigger>
              <CollapsibleContent className="horosa-section-body">
                <div className="horosa-field-grid xy-workbench-settings-grid">
                  {/* 命宫起法 */}
                  <XQSelect
                    label="命宫起法"
                    value={baziOpt.minggongMethod ?? "tongxing"}
                    onChange={(val) => updateOpt("minggongMethod", val as any)}
                    options={[
                      { value: "tongxing", label: "通行版" },
                      { value: "shufa", label: "子平数法" },
                    ]}
                  />

                  {/* 月律分野 */}
                  <XQSelect
                    label="月律分野"
                    value={baziOpt.fenyeVersion ?? "common"}
                    onChange={(val) => updateOpt("fenyeVersion", val as any)}
                    options={[
                      { value: "common", label: "通行版" },
                      { value: "fajue", label: "法诀版" },
                    ]}
                  />

                  {/* 南半球月令 */}
                  <XQSelect
                    label="南半球月令"
                    value={baziOpt.southMonth ?? "none"}
                    onChange={(val) => updateOpt("southMonth", val as any)}
                    options={[
                      { value: "none", label: "不对冲" },
                      { value: "chong", label: "对冲" },
                    ]}
                  />

                  {/* 起运精度 */}
                  <XQSelect
                    label="起运精度"
                    value={baziOpt.dayunPrecision ?? "precise"}
                    onChange={(val) => updateOpt("dayunPrecision", val as any)}
                    options={[
                      { value: "precise", label: "精确(年月日时)", shortLabel: "精确" },
                      { value: "integer", label: "整数(取整岁)", shortLabel: "取整岁" },
                    ]}
                  />

                  {/* 藏干版本 */}
                  <XQSelect
                    label="藏干版本"
                    value={baziOpt.cangVersion ?? "common"}
                    onChange={(val) => updateOpt("cangVersion", val as any)}
                    options={[
                      { value: "common", label: "通行版" },
                      { value: "fenye", label: "分野加权" },
                    ]}
                  />

                  {/* 生肖归属 */}
                  <XQSelect
                    label="生肖归属"
                    value={baziOpt.zodiacBoundary ?? "lichun"}
                    onChange={(val) => updateOpt("zodiacBoundary", val as any)}
                    options={[
                      { value: "lichun", label: "立春" },
                      { value: "lunar", label: "正月初一" },
                    ]}
                  />
                </div>
              </CollapsibleContent>
            </Collapsible>

            <Collapsible className="horosa-side-section" defaultOpen>
              <CollapsibleTrigger render={<ShadcnButton unstyled />} className="horosa-section-header-btn">
                <span className="section-head-title">判读规则</span>
                <span className="collapse-arrow" aria-hidden="true">▾</span>
              </CollapsibleTrigger>
              <CollapsibleContent className="horosa-section-body">
                <div className="horosa-field-block full-width">
                  <XQSelect
                    label="主用流派"
                    value={baziOpt.school ?? "zonghe"}
                    onChange={(val) => updateOpt("school", val as any)}
                    options={[
                      { value: "zonghe", label: "传统综合" },
                      { value: "fuyi", label: "扶抑派" },
                      { value: "geju", label: "格局派" },
                      { value: "tiaohou", label: "调候派" },
                      { value: "bingyao", label: "病药派" },
                      { value: "tongguan", label: "通关派" },
                      { value: "mangpai", label: "盲派" },
                      { value: "nayin", label: "纳音古法" },
                    ]}
                  />
                </div>
                <XQSelect
                  label="长生"
                  value={baziOpt.phaseType ?? 0}
                  onChange={(val) => updateOpt("phaseType", Number(val))}
                  options={[
                    { value: 0, label: "长生火土同（阴阳同序）" },
                    { value: 1, label: "长生水土同（阴阳同序）" },
                    { value: 2, label: "长生阳顺阴逆" },
                  ]}
                />
                <XQSelect
                  label="神煞查法"
                  value={baziOpt.godKeyPos ?? "年"}
                  onChange={(val) => updateOpt("godKeyPos", val as any)}
                  options={[
                    { value: "年", label: "按年柱查" },
                    { value: "日", label: "按日柱查" },
                    { value: "年日", label: "年日都查" },
                  ]}
                />
                <XQSelect
                  label="天医口径"
                  value={baziOpt.tianyiSchool ?? "xieji"}
                  onChange={(val) => updateOpt("tianyiSchool", val as "xieji" | "ziping")}
                  options={[
                    { value: "xieji", label: "协纪辨方书（兼地医）" },
                    { value: "ziping", label: "子平（月支退一位）" },
                  ]}
                />
              </CollapsibleContent>
            </Collapsible>
          </TabsContent>

          <TabsContent value="display" keepMounted>
            <Collapsible className="horosa-side-section" defaultOpen>
              <CollapsibleTrigger render={<ShadcnButton unstyled />} className="horosa-section-header-btn">
                <span className="section-head-title">盘面显示</span>
                <span className="collapse-arrow" aria-hidden="true">▾</span>
              </CollapsibleTrigger>
              <CollapsibleContent className="horosa-section-body">
                <div className="horosa-field-grid xy-workbench-settings-grid">
                  {/* 刑冲破害 */}
                  <XQSelect
                    label="刑冲破害"
                    disabled={isAncient}
                    value={baziOpt.showRelations === false ? 0 : 1}
                    onChange={(val) => updateOpt("showRelations", Number(val) === 1)}
                    options={[
                      { value: 1, label: "显示" },
                      { value: 0, label: "隐藏" },
                    ]}
                    title={isAncient ? "古法盘不画刑冲破害关系层；切回细盘生效" : undefined}
                  />

                  {/* 神煞 */}
                  <XQSelect
                    label="神煞"
                    value={baziOpt.showShenSha === false ? 0 : 1}
                    onChange={(val) => updateOpt("showShenSha", Number(val) === 1)}
                    options={[
                      { value: 1, label: "显示" },
                      { value: 0, label: "隐藏" },
                    ]}
                  />

                  {/* 流派标记 */}
                  <XQSelect
                    label="流派标记"
                    value={baziOpt.showSchoolMarks ? 1 : 0}
                    onChange={(val) => updateOpt("showSchoolMarks", Number(val) === 1)}
                    options={[
                      { value: 0, label: "隐藏" },
                      { value: 1, label: "显示" },
                    ]}
                  />

                  {/* 小运 */}
                  <XQSelect
                    label="小运"
                    value={baziOpt.showXiaoyun === false ? 0 : 1}
                    onChange={(val) => updateOpt("showXiaoyun", Number(val) === 1)}
                    options={[
                      { value: 1, label: "显示" },
                      { value: 0, label: "隐藏" },
                    ]}
                  />

                  {/* 年龄 */}
                  <XQSelect
                    label="年龄"
                    value={baziOpt.ageStyle || "nominal"}
                    onChange={(val) => updateOpt("ageStyle", val as any)}
                    options={[
                      { value: "nominal", label: "虚岁" },
                      { value: "real", label: "周岁" },
                    ]}
                  />

                  {/* 界面样式 */}
                  <XQSelect
                    label="界面样式"
                    value={baziOpt.uiMode || "modern"}
                    onChange={(val) => updateOpt("uiMode", val as any)}
                    options={[
                      { value: "modern", label: "新版界面" },
                      { value: "legacy", label: "旧版界面" },
                    ]}
                  />
                </div>

                {/* 仅藏干十神开关 (iOS 26 Capsule Switch Row) */}
                <div className="ios26-switch-row">
                  <div className="ios26-switch-info">
                    <span className="ios26-switch-title">只显示地支藏干十神</span>
                    <span className="ios26-switch-desc">精简藏干显示，仅保留主气十神</span>
                  </div>
                  <Switch unstyled nativeButton render={<button type="button" />}
                    checked={!!baziOpt.onlyZiGanShen}
                    aria-label="只显示地支藏干十神"
                    className={`ios26-switch-control ${baziOpt.onlyZiGanShen ? "checked" : ""}`}
                    onCheckedChange={(checked) => updateOpt("onlyZiGanShen", checked)}
                  />
                </div>

                {/* 神煞分组 (iOS 26 Capsule Filter Pills) */}
                {baziOpt.showShenSha !== false && (
                  <div className="ios26-grouped-section">
                    <div className="ios26-section-header">
                      <span className="ios26-section-title">神煞分组</span>
                      <span className="ios26-section-hint">点击胶囊切换显隐</span>
                    </div>
                    <div className="ios26-chip-grid">
                      {[
                        ["ji", "吉神", "✦", "ji-god"],
                        ["xiong", "凶煞", "⚔", "xiong-sha"],
                        ["yue", "月令系", "", "yue-ling"],
                        ["ri", "日柱系", "", "ri-zhu"],
                      ].map(([k, label, icon, themeClass]) => {
                        const isChecked =
                          baziOpt.shenshaGroups?.[k as keyof typeof baziOpt.shenshaGroups] !== false;
                        return (
                          <Checkbox unstyled nativeButton render={<button type="button" />}
                            key={k}
                            checked={isChecked}
                            aria-label={`${label}显隐切换`}
                            className={`ios26-filter-pill ${isChecked ? "active" : "muted"} ${themeClass}`}
                            onCheckedChange={(checked) => {
                              const cur = baziOpt.shenshaGroups || {};
                              updateOpt("shenshaGroups", {
                                ...cur,
                                [k]: checked,
                              });
                            }}
                          >
                            <div className="pill-left">
                              <span className="pill-icon">{icon}</span>
                              <span className="pill-label">{label}</span>
                            </div>
                            <span className="pill-status-dot" />
                          </Checkbox>
                        );
                      })}
                    </div>
                  </div>
                )}
              </CollapsibleContent>
            </Collapsible>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

export default BaZiSettingsSidebar;
