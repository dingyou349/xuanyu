import type { SelectedLocation } from "../../components/CityPickerModal";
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
} from "./settings/baziSettingsConstants";
import { FieldSelect } from "../../components/shared/index";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import type { DivinationMoment } from "../shared/DivinationTimeField";
import {
  buildBaZiNativeRecalculateParams,
  isBaziCalculationOption,
  shiftBaZiCivilTime,
  type BaZiStepUnit,
} from "./settings/baziCalculationInput";
import { BaZiSettingsChartTab, BaZiSettingsRulesTab } from "./settings/BaZiSettingsTabs";
import { asBaZiParams, type BaZiParamsInput, type UnknownRecord } from "./baziTypes";

export * from "./settings/baziSettingsConstants";

export interface BaZiSettingsSidebarProps {
  chartData?: { params?: BaZiParamsInput; name?: string } | UnknownRecord | null;
  baziOpt: BaZiOpt;
  onUpdateBaziOpt: (newOpt: BaZiOpt) => void;
  onRecalculate?: (updatedParams: UnknownRecord, updatedName?: string) => void;
  isDrawerMode?: boolean;
  chartStyle?: "fine" | "simple" | "ancient";
  extra?: React.ReactNode;
  onChooseLocation?: () => void;
}

function numericCoord(primary: unknown, fallback: unknown, defaultVal: number): number {
  if (typeof primary === "number") return primary;
  if (typeof fallback === "number") return fallback;
  return defaultVal;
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
  const rawParams = chartData && typeof chartData === "object" && "params" in chartData
    ? (chartData.params as BaZiParamsInput)
    : undefined;
  const params = asBaZiParams(rawParams);

  const [dateStr, setDateStr] = useState<string>(params.date || "2003-11-28");
  const [timeStr, setTimeStr] = useState<string>(params.time || "16:30:25");
  const [cityName, setCityName] = useState<string>(
    params.cityName || params.place || "黄岩区",
  );
  const [lat, setLat] = useState<number>(numericCoord(params.latitude, params.lat, 28.65));
  const [lon, setLon] = useState<number>(numericCoord(params.longitude, params.lon, 121.26));
  const [zone, setZone] = useState<string>(params.zone || "+08:00");
  const [timeError, setTimeError] = useState("");
  const [stepSize, setStepSize] = useState<BaZiStepUnit>("4m");
  const [locationOpen, setLocationOpen] = useState(false);

  useEffect(() => {
    if (params.date) setDateStr(params.date);
    if (params.time) setTimeStr(params.time);
    if (params.cityName || params.place) {
      setCityName(params.cityName || params.place || "黄岩区");
    }
    const nextLat = params.latitude ?? params.lat;
    const nextLon = params.longitude ?? params.lon;
    if (typeof nextLat === "number") setLat(nextLat);
    if (typeof nextLon === "number") setLon(nextLon);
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

  const triggerRecalc = (override?: {
    date?: string;
    time?: string;
    lat?: number;
    lon?: number;
    zone?: string;
    cityName?: string;
    gender?: number;
  }, nextOpt: BaZiOpt = baziOpt) => {
    if (!onRecalculate) return;
    const opt = override?.gender === undefined ? nextOpt : { ...nextOpt, gender: override.gender };
    onRecalculate(buildBaZiNativeRecalculateParams(rawParams, {
      date: override?.date ?? dateStr,
      time: override?.time ?? timeStr,
      latitude: override?.lat ?? lat,
      longitude: override?.lon ?? lon,
      zone: override?.zone ?? zone,
      cityName: override?.cityName ?? cityName,
    }, opt));
  };

  const updateOpt = <K extends keyof BaZiOpt>(key: K, val: BaZiOpt[K]) => {
    const next = { ...baziOpt, [key]: val };
    onUpdateBaziOpt(next);
    saveBaZiOpt(next);
    // PC CnTraditionInput.onFieldsChange recalculates after computational
    // setting changes. Use the *next* options, not stale React props.
    if (isBaziCalculationOption(key)) triggerRecalc(undefined, next);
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
      const stepped = shiftBaZiCivilTime(dateStr, timeStr, stepSize, direction);
      changeMoment({ ...stepped, zone }, confirmed);
    } catch (e) {
      setTimeError(e instanceof Error ? e.message : "八字日期或时间无效");
    }
  };

  const setNow = (confirmed = true) => {
    try {
      changeMoment({ ...chartZoneCurrentCivil(new Date(), zone), zone }, confirmed);
    } catch {
      setTimeError("时区无效，无法取此刻。请检查时区后重试。");
    }
  };

  const applyLocation = (location: SelectedLocation) => {
    const city = location.fullName || location.city;
    setLocationOpen(false);
    setCityName(city);
    setLat(location.latitude);
    setLon(location.longitude);
    setZone(location.zone);
    triggerRecalc({ lat: location.latitude, lon: location.longitude, zone: location.zone, cityName: city });
  };

  const isAncient = chartStyle === "ancient";

  return (
    <div className={`bazi-settings-sidebar ${isDrawerMode ? "is-drawer-mode" : ""}`} data-workbench-settings={isDrawerMode ? "sheet" : ""}>
      {/* The enclosing drawer supplies its own title and close control. */}
      {!isDrawerMode && (
        <div className="xuanyu-side-panel-heading">
          <div className="heading-copy">
            <div className="xuanyu-side-panel-title">八字设置</div>
          </div>
        </div>
      )}

      <div className="xuanyu-bazi-input-stack">
        {extra}
        <Tabs defaultValue="chart" className="min-w-0 flex-col">
          <TabsList variant="segmented" shape="rounded" fill aria-label="八字参数分类" className="w-full">
            <TabsTrigger value="chart">起盘</TabsTrigger>
            <TabsTrigger value="rules">口径</TabsTrigger>
            <TabsTrigger value="display">显示</TabsTrigger>
          </TabsList>
          <TabsContent value="chart" keepMounted className="space-y-2">
            <BaZiSettingsChartTab
              baziOpt={baziOpt}
              updateOpt={updateOpt}
              dateStr={dateStr}
              timeStr={timeStr}
              zone={zone}
              cityName={cityName}
              lat={lat}
              lon={lon}
              timeError={timeError}
              stepSize={stepSize}
              setStepSize={setStepSize}
              stepTime={stepTime}
              setNow={setNow}
              changeMoment={changeMoment}
              triggerRecalc={() => triggerRecalc()}
              locationOpen={locationOpen}
              setLocationOpen={setLocationOpen}
              applyLocation={applyLocation}
              onChooseLocation={onChooseLocation}
            />
          </TabsContent>

          <TabsContent value="rules" keepMounted className="space-y-2">
            <BaZiSettingsRulesTab baziOpt={baziOpt} updateOpt={updateOpt} />
          </TabsContent>

          <TabsContent value="display" keepMounted>
            <Collapsible className="xuanyu-side-section" defaultOpen>
              <CollapsibleTrigger render={<ShadcnButton variant="ghost" />} className="xuanyu-section-header-btn border-0 rounded-none px-3 py-1.5 bg-[color-mix(in_srgb,var(--xy-surface-sunken)_42%,var(--xy-surface))] shadow-none">
                <span className="section-head-title">盘面显示</span>
                <span className="collapse-arrow" aria-hidden="true">▾</span>
              </CollapsibleTrigger>
              <CollapsibleContent className="xuanyu-section-body">
                <div className="xuanyu-field-grid xy-workbench-settings-grid">
                  <FieldSelect<NonNullable<BaZiOpt["ageStyle"]>>
                    label="年龄"
                    value={baziOpt.ageStyle || "nominal"}
                    onChange={(val) => updateOpt("ageStyle", val)}
                    options={[
                      { value: "nominal", label: "虚岁" },
                      { value: "real", label: "周岁" },
                    ]}
                  />
                </div>

                {(
                  [
                    {
                      key: "showRelations",
                      label: "刑冲破害",
                      desc: isAncient ? "古法盘以纳音为纲，切回细盘生效" : "展示天干五合与地支刑冲破害连线",
                      checked: baziOpt.showRelations !== false,
                      disabled: isAncient,
                    },
                    {
                      key: "showShenSha",
                      label: "神煞",
                      desc: "显示各柱吉神凶煞与分组筛选",
                      checked: baziOpt.showShenSha !== false,
                    },
                    {
                      key: "showSchoolMarks",
                      label: "流派标记",
                      desc: "在盘面标出当前流派喜忌与主宾位",
                      checked: !!baziOpt.showSchoolMarks,
                    },
                    {
                      key: "showXiaoyun",
                      label: "小运",
                      desc: "在起运前童限阶段展示小运干支",
                      checked: baziOpt.showXiaoyun !== false,
                    },
                    {
                      key: "onlyZiGanShen",
                      label: "只显示地支藏干十神",
                      desc: "精简藏干显示，仅保留主气十神",
                      checked: !!baziOpt.onlyZiGanShen,
                    },
                  ] as Array<{
                    key: "showRelations" | "showShenSha" | "showSchoolMarks" | "showXiaoyun" | "onlyZiGanShen";
                    label: string;
                    desc: string;
                    checked: boolean;
                    disabled?: boolean;
                  }>
                ).map((item) => (
                  <div key={item.key} className="bazi-settings-switch-row">
                    <div className="bazi-settings-switch-info">
                      <span className="bazi-settings-switch-title">{item.label}</span>
                      <span className="bazi-settings-switch-desc">{item.desc}</span>
                    </div>
                    <Switch
                      checked={item.checked}
                      disabled={item.disabled}
                      aria-label={item.label}
                      onCheckedChange={(checked) => updateOpt(item.key, checked)}
                    />
                  </div>
                ))}

                {baziOpt.showShenSha !== false && (
                  <div className="bazi-settings-grouped-section">
                    <div className="bazi-settings-section-header">
                      <span className="bazi-settings-section-title">神煞分组</span>
                      <span className="bazi-settings-section-hint">点击胶囊切换显隐</span>
                    </div>
                    <div className="bazi-settings-chip-grid">
                      {(
                        [
                          { k: "ji", label: "吉神", icon: "✦", themeClass: "ji-god" },
                          { k: "xiong", label: "凶煞", icon: "⚔", themeClass: "xiong-sha" },
                          { k: "yue", label: "月令系", themeClass: "yue-ling" },
                          { k: "ri", label: "日柱系", themeClass: "ri-zhu" },
                        ] as Array<{
                          k: keyof NonNullable<BaZiOpt["shenshaGroups"]>;
                          label: string;
                          icon?: string;
                          themeClass: string;
                        }>
                      ).map(({ k, label, icon, themeClass }) => {
                        const isChecked = baziOpt.shenshaGroups?.[k] !== false;
                        return (
                          <Checkbox unstyled nativeButton render={<button type="button" />}
                            key={k}
                            checked={isChecked}
                            aria-label={`${label}显隐切换`}
                            className={`bazi-settings-filter-pill ${isChecked ? "active" : "muted"} ${themeClass}`}
                            onCheckedChange={(checked) => {
                              const cur = baziOpt.shenshaGroups || {};
                              updateOpt("shenshaGroups", {
                                ...cur,
                                [k]: checked,
                              });
                            }}
                          >
                            <div className="pill-left">
                              {icon ? <span className="pill-icon" aria-hidden="true">{icon}</span> : null}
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
