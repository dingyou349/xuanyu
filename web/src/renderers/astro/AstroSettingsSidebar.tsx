import { Button as ShadcnButton } from "@/components/ui/button";
import { ChevronRight, RefreshCw } from "lucide-react";
import React, { useState, useEffect, useRef } from "react";
import { CityPickerModal, type SelectedLocation } from "../../components/CityPickerModal";
import {
  type AstroSettings,
  DEFAULT_ASTRO_SETTINGS,
  type AstroSettingsSidebarProps,
} from "../astroSettings/astroSettingsConstants";
import { AstroDateTimeLocationSection } from "../astroSettings/AstroDateTimeLocationSection";
import type { DivinationMoment } from "../shared/DivinationTimeField";
import { AstroHouseSystemSection } from "../astroSettings/AstroHouseSystemSection";
import { AstroDisplayStyleSection } from "../astroSettings/AstroDisplayStyleSection";
import { AstroStarSelectionSection } from "../astroSettings/AstroStarSelectionSection";
import {useReturnSettingsSession} from "../astroSettings/returnSettingsSession";
import {parseAstroCivilTime, shiftAstroCivilTime} from "../shared/civilTime";
import {buildAstroOriginalRecalculateParams,chartZoneCurrentCivil} from "./astroOriginalRadixParams";
import {TermsEditor} from "../astroClassical/TermsEditor";
import {AstroOrbSettings} from "../astroSettings/AstroOrbSettings";
import {
  SCHOOL_PRESETS,
  SCHOOL_PRESET_CUSTOM,
  normalizeSchoolPreset,
  currentSchoolPreset,
} from "../astroSettings/astroSchoolPresets";

export * from "../astroSettings/astroSettingsConstants";

export function AstroSettingsSidebar({
  chartData,
  onRecalculate,
  settings = DEFAULT_ASTRO_SETTINGS,
  onUpdateSettings,
  isDrawerMode = false,
  compactSections,
  onCloseDrawer,
  onOpenChartSettings,
}: AstroSettingsSidebarProps) {
  const sectionsCompact = compactSections ?? isDrawerMode;
  const params = chartData?.params || {};
  const returnValues=useReturnSettingsSession(chartData,params);
  // Restore request-level custom SIDM_USER from the saved native natal. UI
  // settings are a view preference and may not carry both numeric fields.
  const userT0=settings.userAyanT0??params.userAyanT0??params.options?.userAyanT0;
  const userDeg=settings.userAyanDeg??params.userAyanDeg??params.options?.userAyanDeg;
  const actualSettings={...settings,userAyanT0:userT0,userAyanDeg:userDeg};

  const fallbackMoment = () => {
    try {
      const civil = chartZoneCurrentCivil(new Date(), params.zone || "+08:00");
      return `${civil.date} ${civil.time}`;
    } catch {
      return "";
    }
  };

  // Local state for live editable form fields
  const [dateTimeDraft, setDateTimeDraft] = useState<string>(() =>
    params.date && params.time ? `${params.date} ${params.time}` : fallbackMoment(),
  );
  const [dateTimeError, setDateTimeError] = useState("");
  const dateTimeRevision = useRef(0);
  const submittedTime = useRef<(DivinationMoment & { revision: number }) | null>(null);
  const incomingTime = useRef({ date: params.date, time: params.time, zone: params.zone });
  const [cityName, setCityName] = useState<string>(params.cityName || params.place || "");
  const [lat, setLat] = useState<number>(params.latitude ?? params.lat ?? 39.9);
  const [lon, setLon] = useState<number>(params.longitude ?? params.lon ?? 116.4);
  const [zone, setZone] = useState<string>(params.zone || "+08:00");
  const [locationOpen, setLocationOpen] = useState<boolean>(false);
  const [customAyanError,setCustomAyanError]=useState('');
  const [termsOpen,setTermsOpen]=useState(false);
  const [orbOpen,setOrbOpen]=useState(false);
  const [pendingPreset, setPendingPreset] = useState<string | null>(null);

  // A recalculation may return after the user has started another clock edit.
  useEffect(() => {
    const { date, time, zone: incomingZone } = params;
    const previous = incomingTime.current;
    const clockChanged = date !== previous.date || time !== previous.time;
    if (!clockChanged && incomingZone === previous.zone) return;
    incomingTime.current = { date, time, zone: incomingZone };
    const submitted = submittedTime.current;
    submittedTime.current = null;
    if (submitted && dateTimeRevision.current > submitted.revision && date && time && incomingZone === submitted.zone) {
      try {
        const incoming = parseAstroCivilTime(`${date} ${time}`);
        const requested = parseAstroCivilTime(`${submitted.date} ${submitted.time}`);
        if (incoming.date === requested.date && incoming.time === requested.time) return;
      } catch { /* Unexpected external dates still replace the draft below. */ }
    }
    if (incomingZone) setZone(incomingZone);
    if (clockChanged && (date || time)) {
      setDateTimeDraft(previous => {
        const [previousDate, previousTime] = previous.trim().split(/\s+/);
        const nowCivil = fallbackMoment().split(/\s+/);
        return `${date || previousDate || nowCivil[0] || ""} ${time || previousTime || nowCivil[1] || ""}`.trim();
      });
      setDateTimeError("");
    }
  }, [params.date, params.time, params.zone]);

  // Sync location when chartData changes.
  useEffect(() => {
    if (params.cityName || params.place) {
      setCityName(params.cityName || params.place || "");
    }
    const nextLat = params.latitude ?? params.lat;
    const nextLon = params.longitude ?? params.lon;
    if (typeof nextLat === "number") setLat(nextLat);
    if (typeof nextLon === "number") setLon(nextLon);
  }, [
    params.cityName,
    params.place,
    params.latitude,
    params.longitude,
    params.lat,
    params.lon,
  ]);

  const updateSetting = <K extends keyof AstroSettings>(
    key: K,
    val: AstroSettings[K],
  ) => {
    if (onUpdateSettings) {
      onUpdateSettings({ ...actualSettings, [key]: val });
    }
  };

  // 一次性写入多个设置键(流派预设 = 多键原子写入)。
  const applySettingsPatch = (patch: Partial<AstroSettings>) => {
    if (onUpdateSettings) {
      onUpdateSettings({ ...actualSettings, ...patch });
    }
  };

  // Helper to trigger recalculation with current form parameters
  const triggerRecalc = (override?: {
    date?: string;
    time?: string;
    lat?: number;
    lon?: number;
    zone?: string;
    cityName?: string;
    hsys?: number;
    zodiacal?: number;
    siderealAyanamsa?: string;
    userAyanT0?:number;userAyanDeg?:number;
    termsVariant?:number;triplicity?:string;lotReversal?:number;sectBuffer?:string;lotsDocReverse?:number;
    customTermsDay?:unknown[];customTermsNight?:unknown[]|null;
    orbs?:Record<string,number>|null;
    orbScale?:number|null;
  }) => {
    if (!onRecalculate) return false;
    let editedTime;
    try {
      editedTime = override?.date && override?.time
        ? { date: override.date, time: override.time }
        : parseAstroCivilTime(dateTimeDraft);
      setDateTimeError("");
    } catch (error) {
      setDateTimeError(error instanceof Error ? error.message : "日期或时间无效");
      return false;
    }
    const finalDate = override?.date ?? editedTime.date;
    const finalTime = override?.time ?? editedTime.time;
    const finalLat = override?.lat ?? lat;
    const finalLon = override?.lon ?? lon;
    const finalHsys = override?.hsys ?? settings.hsys;
    const finalZodiacal = override?.zodiacal ?? settings.zodiacal;

    try {
      const next=buildAstroOriginalRecalculateParams(params,{
        date:finalDate,time:finalTime,latitude:finalLat,longitude:finalLon,
        zone:override?.zone??zone,cityName:override?.cityName??cityName
      },actualSettings,{hsys:finalHsys,zodiacal:finalZodiacal,
        siderealAyanamsa:override?.siderealAyanamsa,
        userAyanT0:override?.userAyanT0,userAyanDeg:override?.userAyanDeg,
        termsVariant:override?.termsVariant,triplicity:override?.triplicity,
        lotReversal:override?.lotReversal,sectBuffer:override?.sectBuffer,
        lotsDocReverse:override?.lotsDocReverse,
        ...(override && Object.prototype.hasOwnProperty.call(override,"customTermsDay") ? {customTermsDay:override.customTermsDay} : {}),
        ...(override && Object.prototype.hasOwnProperty.call(override,"customTermsNight") ? {customTermsNight:override.customTermsNight} : {}),
        ...(override && Object.prototype.hasOwnProperty.call(override,"orbs") ? {orbs:override.orbs} : {}),
        ...(override && Object.prototype.hasOwnProperty.call(override,"orbScale") ? {orbScale:override.orbScale} : {})});
      // Preserve only settings edited during this chart session. Unedited
      // defaults retain the original request's omission semantics.
      Object.assign(next,returnValues.edited);
      if(Object.keys(returnValues.edited).length)next.options={...next.options,...returnValues.edited};
      setCustomAyanError('');
      submittedTime.current = { date: finalDate, time: finalTime, zone: override?.zone ?? zone, revision: dateTimeRevision.current };
      onRecalculate(next);
      return true;
    } catch(e){
      setCustomAyanError(e instanceof Error?e.message:String(e));
      return false;
    }
  };

  const applyLocation = (location: SelectedLocation) => {
    const selectedName = location.fullName || location.city || "未命名地点";
    dateTimeRevision.current += 1;
    setCityName(selectedName);
    setLat(location.latitude);
    setLon(location.longitude);
    setZone(location.zone);
    setLocationOpen(false);
    if (settings.realtime !== false) triggerRecalc({
      lat: location.latitude, lon: location.longitude, zone: location.zone, cityName: selectedName,
    });
  };

  const commitSchoolPreset = (normalized: string) => {
    const preset = SCHOOL_PRESETS[normalized];
    if (!preset) return;
    setPendingPreset(null);
    const patch: Partial<AstroSettings> = {
      schoolPreset: normalized,
      zodiacal: 0,
      hsys: preset.hsys,
      termsVariant: preset.termsVariant,
      triplicity: preset.tripSystem,
      lotReversal: preset.lotReversal,
      sectBuffer: preset.sectBuffer,
      lotsDocReverse: preset.lotsDocReverse,
      aspectModel: preset.aspectModel,
      orbs: preset.aspectModel === "degree" ? { Venus: 7 } : null,
    };
    applySettingsPatch(patch);
    if (settings.realtime !== false) {
      triggerRecalc({
        zodiacal: 0,
        hsys: preset.hsys,
        termsVariant: preset.termsVariant,
        triplicity: preset.tripSystem,
        lotReversal: preset.lotReversal,
        sectBuffer: preset.sectBuffer,
        lotsDocReverse: preset.lotsDocReverse,
        orbs: preset.aspectModel === "degree" ? { Venus: 7 } : null,
      });
    }
  };

  // 选流派预设：整组覆盖当前手动值时采用非阻塞内联确认，避免打断阅读流。
  const applySchoolPreset = (presetKey: string) => {
    const normalized = normalizeSchoolPreset(presetKey);
    if (normalized === SCHOOL_PRESET_CUSTOM) return;
    if (!SCHOOL_PRESETS[normalized]) return;
    if (currentSchoolPreset(actualSettings) === SCHOOL_PRESET_CUSTOM) {
      setPendingPreset(normalized);
      return;
    }
    commitSchoolPreset(normalized);
  };

  // The selected birthplace civil clock is independent of browser timezone
  // and daylight saving. Zero hour/min/sec and years 1–99 must be preserved.
  const stepTime = (direction: 1 | -1) => {
    try {
      const current = parseAstroCivilTime(dateTimeDraft);
      const next = shiftAstroCivilTime(current.date,current.time,settings.stepSize,direction);
      dateTimeRevision.current += 1;
      setDateTimeDraft(`${next.date} ${next.time}`);
      setDateTimeError("");
      if(settings.realtime!==false)triggerRecalc(next);
    }catch(error){
      setDateTimeError(error instanceof Error ? error.message : "日期或时间无效");
    }
  };

  // "此刻" (Now) handler
  const setNow = () => {
    try {
      // The chart zone can differ from the browser/computer time zone.
      const {date,time}=chartZoneCurrentCivil(new Date(),zone);
      dateTimeRevision.current += 1;
      setDateTimeDraft(`${date} ${time}`);
      setDateTimeError("");
      if(settings.realtime!==false)triggerRecalc({date,time});
    }catch{setDateTimeError("时区无效，无法取此刻。请检查时区后重试。");}
  };

  const changeMoment = (next: DivinationMoment, confirmed: boolean) => {
    dateTimeRevision.current += 1;
    setDateTimeDraft(`${next.date} ${next.time}`);
    setDateTimeError("");
    setZone(next.zone);
    if (confirmed || settings.realtime !== false) triggerRecalc(next);
  };

  return (
    <div
      className={`pc-astro-settings-sidebar ${isDrawerMode ? "is-drawer-mode" : ""}`}
      data-workbench-settings={isDrawerMode ? "sheet" : ""}
      data-workbench-scroll-host={isDrawerMode ? undefined : "inner"}
      role="region"
      aria-label="命盘参数设置"
    >
      <div className="astro-settings-scroll-body" data-workbench-scroll-body="">
        <AstroDateTimeLocationSection
          settings={settings}
          updateSetting={updateSetting}
          dateTime={dateTimeDraft}
          dateTimeError={dateTimeError}
          onDateTimeChange={changeMoment}
          zone={zone}
          cityName={cityName}
          onChooseLocation={() => setLocationOpen(true)}
          lat={lat}
          lon={lon}
          onStepTime={stepTime}
          onSetNow={setNow}
          onTriggerRecalc={triggerRecalc}
        />

        <CityPickerModal staged isOpen={locationOpen} resetOnReopen applySelectedZone
          initialCityName={cityName} initialLatitude={lat} initialLongitude={lon} initialZone={zone}
          timeZoneDate={dateTimeDraft.trim().split(/\s+/)[0]}
          onCancel={() => setLocationOpen(false)} onConfirm={applyLocation} />

        <AstroHouseSystemSection
          compact={sectionsCompact}
          settings={actualSettings}
          updateSetting={updateSetting}
          onTriggerRecalc={triggerRecalc}
          onEditTerms={() => setTermsOpen(true)}
          onSchoolPresetChange={applySchoolPreset}
        />

        {pendingPreset && SCHOOL_PRESETS[pendingPreset] && (
          <div
            role="alertdialog"
            aria-label="确认切换流派预设"
            className="grid gap-2 rounded-lg border border-xy-accent bg-xy-surface-raised p-2.5 text-xs"
          >
            <p className="m-0 leading-relaxed text-xy-text">
              切换到「{SCHOOL_PRESETS[pendingPreset].label}」将覆盖当前手动设定的黄道、宫制、界系与古典参数，是否继续？
            </p>
            <div className="flex flex-wrap gap-2">
              <ShadcnButton size="xs" type="button" onClick={() => commitSchoolPreset(pendingPreset)}>
                确认切换
              </ShadcnButton>
              <ShadcnButton size="xs" variant="outline" type="button" onClick={() => setPendingPreset(null)}>
                取消
              </ShadcnButton>
            </div>
          </div>
        )}

        <AstroDisplayStyleSection
          compact={sectionsCompact}
          settings={settings}
          updateSetting={updateSetting}
          returnValues={returnValues}
          onOpenChartSettings={onOpenChartSettings}
          orbControl={
            <ShadcnButton className="astro-settings-link" variant="outline" size="field" type="button"
              aria-haspopup="dialog" aria-expanded={orbOpen} onClick={() => setOrbOpen(true)} disabled={!onRecalculate}>
              容许度设置<ChevronRight className="size-3" aria-hidden="true" />
            </ShadcnButton>
          }
        />

        <AstroStarSelectionSection
          compact={sectionsCompact}
          settings={settings}
          updateSetting={updateSetting}
        />

        {customAyanError&&<p role="alert">{customAyanError}</p>}
      </div>
      {orbOpen && <AstroOrbSettings
        orbs={settings.orbs === undefined ? (params.orbs ?? params.options?.orbs) : settings.orbs}
        orbScale={settings.orbScale === undefined ? (params.orbScale ?? params.options?.orbScale) : settings.orbScale}
        onClose={() => setOrbOpen(false)} onApply={patch => {
          applySettingsPatch(patch);
          triggerRecalc(patch);
          setOrbOpen(false);
        }} />}
      {termsOpen && <TermsEditor values={{...params.options,...params,
        customTermsDay:settings.customTermsDay??params.customTermsDay??params.options?.customTermsDay,
        customTermsNight:settings.customTermsNight===undefined ? (params.customTermsNight??params.options?.customTermsNight) : settings.customTermsNight}}
        onClose={() => setTermsOpen(false)} onSaved={table => {
          const patch={termsVariant:4,customTermsDay:table.day,customTermsNight:table.night};
          applySettingsPatch(patch);
          setTermsOpen(false);
          if(settings.realtime!==false)triggerRecalc(patch);
        }} />}
      {/* ── 底部固定重算盘面操作栏（独立于滚动体，永不遮挡上方控件） ── */}
      <div className="sidebar-bottom-actions">
        <ShadcnButton size="field"
          type="button"
          onClick={() => {
            const applied = triggerRecalc();
            if (applied && isDrawerMode) {
              onCloseDrawer?.();
            }
          }}
          title="按照当前设定参数重新研算本命盘"
        >
          <RefreshCw className="size-3.5" aria-hidden="true" />
          {isDrawerMode ? "重算盘面并应用" : "重算盘面"}
        </ShadcnButton>
        {isDrawerMode && (
          <ShadcnButton size="field" variant="outline"
            type="button"
            onClick={onCloseDrawer}
          >
            完成
          </ShadcnButton>
        )}
      </div>
    </div>
  );
}
