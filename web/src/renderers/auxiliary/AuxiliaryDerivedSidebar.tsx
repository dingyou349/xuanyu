import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { CivilPlaceField, CivilTimeGroup, CivilTimeStepper } from "@/components/time/CivilTimeControls";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import React, { useEffect, useRef, useState } from "react";
import { CityPickerModal } from "../../components/CityPickerModal";
import { useAstroChartDisplay } from "../../direction/useAstroChartDisplay";
import { AstroPrimaryObjectSelector } from "../../direction/AstroPrimaryObjectSelector";
import { shiftAstroCivilTime, type AstroCivilStep } from "../astroSettings/astroCivilStep";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { ChartDisplayOptions } from "../astroSettings/ChartDisplayOptions";
import { DISPLAY_ASPECTS, DISPLAY_ANGLE_LINES, DISPLAY_PLANET_DEGREES, DISPLAY_TERMS, updateChartDisplay } from "../astroSettings/chartDisplayStore";
import { useRingStyle, useWheelArt, WHEEL_ART_OPTIONS, writeRingStyle, writeWheelArt } from "../astroSettings/wheelArtStore";
import { currentSchoolPreset, SCHOOL_PRESETS } from "../astroSettings/astroSchoolPresets";
import { AstroSidebarSelect, ASTRO_SIDEBAR_RINGS, ASTRO_SIDEBAR_SCHOOLS } from "../astroSettings/AstroSidebarSelect";
import { CLASSICAL_GLOBALS_EVENT, getClassicalChartGlobals, setClassicalChartGlobal } from "../astroClassical/classicalChartGlobals.js";
import { CLASSICAL_PARAM_SPEC } from "../astroClassical/classicalParamSpec.js";
import { ClassicalGlobalOptions } from "../astroClassical/ClassicalGlobalOptions";
import { TermsEditor } from "../astroClassical/TermsEditor";
import { SettingsPopover } from "../relative/RelativeSettingsSidebar";
import { DivinationTimeField, type DivinationMoment } from "../horary/DivinationTimeField";
import { XQModal, XQSelect, XQSideSection } from "../../components/xq-ui";

type Values = Record<string, any>;
const classicalSpecs = CLASSICAL_PARAM_SPEC as { key: string; backendKey?: string; send: string }[];
/** Explicit chart values override globals; display-only choices remain global. */
export function divisionalClassicalOverrides(params: Values): Values {
  const options = params.options && typeof params.options === "object" ? params.options : {};
  const values: Values = { ...options, ...params };
  for (const spec of classicalSpecs) {
    if (spec.send === "never") { delete values[spec.key]; continue; }
    const value = params[spec.key] ?? (spec.backendKey ? params[spec.backendKey] : undefined) ??
      options[spec.key] ?? (spec.backendKey ? options[spec.backendKey] : undefined);
    if (value === undefined || value === null) delete values[spec.key];
    else values[spec.key] = value;
  }
  return values;
}
function coordinate(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || String(raw).trim() === "") return undefined;
  const s = String(raw).trim();
  const m = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(s);
  if (m) {
    if (Number(m[3]) >= 60 || Number(m[4] || 0) >= 60) return undefined;
    return (Number(m[1]) + Number(m[3]) / 60 + Number(m[4] || 0) / 3600) * (/[sw]/i.test(m[2]) ? -1 : 1);
  }
  const number = Number(s);
  return Number.isFinite(number) ? number : undefined;
}
function saveSelection(key: string, values: string[]) {
  try { localStorage.setItem(key, JSON.stringify(values)); window.dispatchEvent(new Event("horosa:astro-visible-stars-changed")); } catch { /* display still works without storage */ }
}

function signedDate(params: Values): string {
  const date = String(params.date || "").replace(/\//g, "-");
  return Number(params.ad ?? params.options?.ad) < 0 && date && !date.startsWith("-") ? `-${date}` : date;
}

export function AuxiliaryDerivedSidebar({ params, onApply, onOpenMulti, active = true }: { params: Values; onApply: (changes: Values) => void; onOpenMulti?: () => void; active?: boolean }) {
  const display = useAstroChartDisplay();
  const ring = useRingStyle();
  const art = useWheelArt();
  const [date, setDate] = useState(signedDate(params));
  const [time, setTime] = useState(String(params.time || ""));
  const [zone, setZone] = useState(String(params.zone || ""));
  const [step, setStep] = useState<AstroCivilStep>("4m");
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState("");
  const [pendingSchool, setPendingSchool] = useState<string | null>(null);
  const schoolControl = useRef<HTMLDivElement>(null);
  const [termsOpen, setTermsOpen] = useState(false);
  const [, refreshClassical] = useState(0);
  const applyRef = useRef(onApply);
  const changingPreset = useRef(false);
  const lastGlobals = useRef(getClassicalChartGlobals());
  const paramsRef = useRef(params);
  applyRef.current = onApply;
  paramsRef.current = params;
  useEffect(() => {
    if (!active) return;
    let mounted = true;
    const receive = (event: Event) => {
      if (!mounted) return;
      const globals = getClassicalChartGlobals();
      const named = (event as CustomEvent).detail?.key;
      const changed = classicalSpecs.filter(spec => named === spec.key ||
        ((named === "*" || event.type === "storage") && lastGlobals.current[spec.key] !== globals[spec.key]));
      lastGlobals.current = globals;
      refreshClassical(value => value + 1);
      if (changingPreset.current) return;
      const patch: Values = {};
      for (const spec of changed) {
        if (spec.send === "never") continue;
        const current = paramsRef.current;
        const options = current.options && typeof current.options === "object" ? current.options : {};
        if ((current[spec.key] ?? (spec.backendKey ? current[spec.backendKey] : undefined) ?? options[spec.key] ??
          (spec.backendKey ? options[spec.backendKey] : undefined)) === globals[spec.key]) continue;
        patch[spec.key] = globals[spec.key];
        if (spec.backendKey) patch[spec.backendKey] = globals[spec.key];
      }
      if (Object.keys(patch).length) applyRef.current(patch);
    };
    const onChange = (event: Event) => {
      // A storage self-heal may broadcast while a component is rendering.
      if ((event as CustomEvent).detail?.key === "*") queueMicrotask(() => receive(event));
      else receive(event);
    };
    window.addEventListener(CLASSICAL_GLOBALS_EVENT, onChange);
    window.addEventListener("storage", onChange);
    // A hidden, retained page may have missed changes made in another page.
    receive(new CustomEvent(CLASSICAL_GLOBALS_EVENT, { detail: { key: "*" } }));
    return () => { mounted = false; window.removeEventListener(CLASSICAL_GLOBALS_EVENT, onChange); window.removeEventListener("storage", onChange); };
  }, [active]);
  useEffect(() => { setDate(signedDate(params)); setTime(String(params.time || "")); setZone(String(params.zone || "")); }, [params.date, params.time, params.zone, params.ad, params.options?.ad]);
  const globals = getClassicalChartGlobals();
  const all = { ...globals, ...divisionalClassicalOverrides(params) };
  const school = currentSchoolPreset({ ...all, hsys: Number(all.hsys ?? 1), zodiacal: Number(all.zodiacal ?? 0) });
  const apply = (changes: Values) => { setError(""); onApply(changes); };
  const commitMoment = (next: DivinationMoment) => {
    setDate(next.date); setTime(next.time); setZone(next.zone);
    apply({ ...next, ad: next.date.startsWith("-") ? -1 : 1 });
  };
  const submitTime = () => {
    try { shiftAstroCivilTime(date, time, "1m", 1); commitMoment({ date, time, zone }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };
  const move = (direction: 1 | -1) => {
    try { commitMoment({ ...shiftAstroCivilTime(date, time, step, direction), zone }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };
  const now = () => {
    try { commitMoment({ ...chartZoneCurrentCivil(new Date(), zone), zone }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };
  const selectSchool = (key: string) => {
    const preset = SCHOOL_PRESETS[key]; if (!preset) return;
    const changes = { hsys: preset.hsys, zodiacal: 0, siderealAyanamsa: "", termsVariant: preset.termsVariant,
      triplicity: preset.tripSystem, lotReversal: preset.lotReversal, sectBuffer: preset.sectBuffer,
      aspectModel: preset.aspectModel, lotsDocReverse: preset.lotsDocReverse,
      orbs: preset.aspectModel === "degree" ? { Venus: 7 } : null };
    changingPreset.current = true;
    try {
      for (const name of ["termsVariant", "triplicity", "lotReversal", "sectBuffer", "lotsDocReverse"] as const)
        setClassicalChartGlobal(name, changes[name]);
    } finally { changingPreset.current = false; }
    setPendingSchool(null); apply(changes);
  };
  const latitude = coordinate(params.latitude ?? params.lat);
  const longitude = coordinate(params.longitude ?? params.lon);
  return <aside data-workbench-settings="" className="relative-settings aux-divisional-settings" role="region" aria-label="命盘设置">
    <h2>命盘设置</h2>
    {onOpenMulti && <div className="relative-settings-mode" aria-label="盘面模式">
      <ShadcnButton unstyled type="button" aria-pressed="true">单盘</ShadcnButton>
      <ShadcnButton unstyled type="button" aria-pressed="false" onClick={onOpenMulti}>多盘</ShadcnButton>
    </div>}
    <div className="aux-divisional-time"><strong>时间与地点</strong>
      <CivilTimeGroup zone={zone} stepper={<CivilTimeStepper step={step} onStepChange={setStep} onShift={move} onNow={now} onApply={submitTime}
        backwardLabel="时间后退" forwardLabel="时间前进" />}>
        <DivinationTimeField label="分盘" value={{ date, time, zone }} onCommit={commitMoment}
          step={step} onStepChange={setStep} onShift={move} onNow={now} />
      </CivilTimeGroup>
      <CivilPlaceField cityName={String(params.cityName || params.place || "")} longitude={longitude} latitude={latitude}
        onClick={() => setPicker(true)} aria-label="选择地点" />
      {error && <ResultFeedback  error={<>{error}</>} />}
    </div>
    <XQSideSection title="盘制与流派" storageKey="astro.input.system" className="aux-divisional-section">
      <div ref={schoolControl}><AstroSidebarSelect label="流派预设" ariaLabel="分盘流派预设" value={school} options={ASTRO_SIDEBAR_SCHOOLS} onChange={key => {
        if (school === "custom") setPendingSchool(key); else selectSchool(key);
      }} /></div>
    </XQSideSection>
    <XQSideSection title="星盘样式" storageKey="astro.style" className="aux-divisional-section"><div className="relative-settings-fields">
      <AstroSidebarSelect label="外环样式" value={ring} disabled={art !== "classic"} onChange={writeRingStyle} options={ASTRO_SIDEBAR_RINGS} />
      <AstroSidebarSelect label="盘面美术" value={art} onChange={writeWheelArt} options={WHEEL_ART_OPTIONS} />
    </div></XQSideSection>
    <XQSideSection title="显示" storageKey="astro.quick" className="aux-divisional-section">
      <div className="relative-settings-actions">
      <SettingsPopover name="显示星体"><AstroPrimaryObjectSelector embedded planets={display.planets} lots={display.lots} onPlanets={ids => saveSelection("horosa.astro.visibleStars",ids)} onLots={ids => saveSelection("horosa.astro.visibleLots",ids)} /></SettingsPopover>
      <SettingsPopover name="宫位与黄道" title="宫位制与黄道">{null}</SettingsPopover>
      <SettingsPopover name="显示与样式"><div className="relative-settings-popover-fields">
        <AstroSidebarSelect label="外环样式" ariaLabel="弹层外环样式" value={ring} disabled={art !== "classic"} onChange={writeRingStyle} options={ASTRO_SIDEBAR_RINGS} />
        <AstroSidebarSelect label="盘面美术" ariaLabel="弹层盘面美术" value={art} onChange={writeWheelArt} options={WHEEL_ART_OPTIONS} />
      </div><ChartDisplayOptions showWheelArt={false} includeGlobalOptions={false} />
        <ClassicalGlobalOptions values={all} onEditTerms={() => setTermsOpen(true)} />
      </SettingsPopover>
      <SettingsPopover name="快捷切换"><h4>快捷显示</h4><div className="relative-settings-quick">{[[DISPLAY_ASPECTS,"相位线"],[DISPLAY_ANGLE_LINES,"四角"],[DISPLAY_PLANET_DEGREES,"度数"],[DISPLAY_TERMS,"界限"]].map(([flag,label]) => <label key={flag}><Checkbox checked={display.flags.includes(flag as number)} onCheckedChange={checked => updateChartDisplay(flag as number,checked)} />{label}</label>)}</div><h4>相位选择</h4><div className="relative-settings-quick" aria-label="相位选择">
        {[["Asp0","0º（M）"],["Asp60","60º（P）"],["Asp90","90º（R）"],["Asp120","120º（S）"],["Asp180","180º（W）"],["Asp45","45º（O）"]].map(([id,label]) =>
          <label key={id}><Checkbox checked={display.aspects.includes(id)} onCheckedChange={() => saveSelection("aspects", display.aspects.includes(id) ? display.aspects.filter(value => value !== id) : [...display.aspects, id])} />{label}</label>)}
      </div></SettingsPopover></div>
      <div className="relative-settings-quick">{[[DISPLAY_ASPECTS,"相位线"],[DISPLAY_ANGLE_LINES,"四角"],[DISPLAY_PLANET_DEGREES,"度数"],[DISPLAY_TERMS,"界限"]].map(([flag,label]) => <label key={flag}><Checkbox checked={display.flags.includes(flag as number)} onCheckedChange={checked => updateChartDisplay(flag as number,checked)} />{label}</label>)}</div>
    </XQSideSection>
    <ShadcnButton unstyled type="button" onClick={submitTime}>重算星盘</ShadcnButton>
    <CityPickerModal staged isOpen={picker} resetOnReopen applySelectedZone timeZoneDate={date} initialCityName={params.cityName || params.place || ""} initialLatitude={latitude} initialLongitude={longitude} initialZone={zone} onCancel={() => setPicker(false)} onConfirm={location => {
      setPicker(false);
      if (!Number.isFinite(location.latitude) || Math.abs(location.latitude) > 90 || !Number.isFinite(location.longitude) || Math.abs(location.longitude) > 180) { setError("请选择有效的经纬度"); return; }
      const name = location.fullName || location.city || "";
      apply({ latitude: location.latitude, longitude: location.longitude, lat: location.latitude, lon: location.longitude,
        gpsLat: location.latitude, gpsLon: location.longitude, zone: location.zone || params.zone, cityName: name, place: name });
    }} />
    <XQModal open={pendingSchool !== null} title="切换流派" width={420} okText="继续切换"
      finalFocus={() => schoolControl.current?.querySelector<HTMLElement>('[role="combobox"]') ?? null}
      onClose={() => setPendingSchool(null)} onOk={() => { if (pendingSchool) selectSchool(pendingSchool); }}>
      <p>切换流派会覆盖当前手动设置。</p>
    </XQModal>
    {termsOpen && <TermsEditor values={all} onClose={() => setTermsOpen(false)} onSaved={table => {
      changingPreset.current = true;
      try { setClassicalChartGlobal("termsVariant", 4); } finally { changingPreset.current = false; }
      setTermsOpen(false); apply({ termsVariant: 4, customTermsDay: table.day, customTermsNight: table.night });
    }} />}
  </aside>;
}
