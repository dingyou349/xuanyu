import { Checkbox } from "@/components/ui/checkbox";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useEffect, useMemo, useRef, useState } from "react";
import { Popover, PopoverArrow, PopoverContent, PopoverTrigger } from "../../components/ui/popover";
import { useAstroChartDisplay, writeChartObjectSelection } from "../../direction/useAstroChartDisplay";
import { AstroPrimaryObjectSelector } from "../../direction/AstroPrimaryObjectSelector";
import { parsePdCustomTerms, readSavedPdCustomTerms } from "../../direction/pdOriginalCustomTerms";
import { CLASSICAL_PARAM_SPEC } from "../astroClassical/classicalParamSpec.js";
import { TermsEditor } from "../astroClassical/TermsEditor";
import { CLASSICAL_GLOBALS_EVENT, classicalBackendOverridesFromPlain, getClassicalChartGlobals, setClassicalChartGlobal } from "../astroClassical/classicalChartGlobals.js";
import { AstroChartSettings, type AstroChartSettingsMode } from "../astroSettings/AstroChartSettings";
import { DISPLAY_ASPECTS, DISPLAY_ANGLE_LINES, DISPLAY_PLANET_DEGREES, DISPLAY_TERMS, updateChartDisplay } from "../astroSettings/chartDisplayStore";
import { currentSchoolPreset, SCHOOL_PRESETS, zodiacSelectValue } from "../astroSettings/astroSchoolPresets";
import { useRingStyle, useWheelArt, WHEEL_ART_OPTIONS, writeRingStyle, writeWheelArt } from "../astroSettings/wheelArtStore";
import { AstroSidebarSelect, ASTRO_SIDEBAR_HOUSES, ASTRO_SIDEBAR_RELATIVE_RINGS,
  ASTRO_SIDEBAR_SCHOOLS, ASTRO_SIDEBAR_ZODIACS } from "../astroSettings/AstroSidebarSelect";
import { validateSiderealAyanamsa } from "../astroSettings/astroCustomAyanamsa";
import { relativeOrbOptions } from "../../platform/relative/relativeMobile";
import { relativePairIdentity } from "../../platform/relative/relativeOrbSession";
import { SidebarSection } from "../../components/shared";

type Settings = Record<string, unknown>;
const SESSION_KEY = "xuanyu.relative.settings.v1";
type ClassicalSpec = { key: string; backendKey?: string; send: string };
const classicalSpecs = CLASSICAL_PARAM_SPEC as ClassicalSpec[];
const classicalKeys = new Set(classicalSpecs.flatMap(spec => [spec.key, spec.backendKey || spec.key]));
const STORED_KEYS = new Set(["hsys", "zodiacal", "siderealAyanamsa", "userAyanT0", "userAyanDeg", "aspectModel", "orbs", "orbScale",
  "customTermsDay", "customTermsNight", ...classicalSpecs.filter(spec => spec.send !== "never").map(spec => spec.key)]);

function readSession(identity: string): Settings {
  if (!identity) return {};
  try {
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    if (saved?.identity !== identity || !saved.values || typeof saved.values !== "object" || Array.isArray(saved.values)) return {};
    const terms = (() => {
      try { return parsePdCustomTerms(JSON.stringify({ day: saved.values.customTermsDay, night: saved.values.customTermsNight ?? null })); }
      catch { return null; }
    })();
    return Object.fromEntries(Object.entries(saved.values).filter(([key, value]) => {
      if (!STORED_KEYS.has(key)) return false;
      if (key === "orbs") return value === null || (!!value && typeof value === "object" && !Array.isArray(value) &&
        Object.values(value).every(orb => typeof orb === "number" && Number.isFinite(orb) && orb >= 0 && orb <= 30));
      if (key === "orbScale" && value === null) return true;
      return typeof value === "string" || (typeof value === "number" && Number.isFinite(value)) ||
        (key === "customTermsDay" && terms !== null) ||
        (key === "customTermsNight" && terms !== null && (value === null || terms.night !== null));
    }));
  } catch { return {}; }
}

export function useRelativeWorkbenchSettings(chart: { params?: Settings },
  { preserveOnPairChange = false }: { preserveOnPairChange?: boolean } = {}) {
  const identity = relativePairIdentity(chart.params);
  const [session, setSession] = useState(() => ({ identity, values: readSession(identity) }));
  const [generation, setGeneration] = useState(0);
  const [revision, setRevision] = useState(0);
  const globalSnapshot = useRef<Record<string, unknown>>(getClassicalChartGlobals());
  const patch = (values: Settings) => setSession(previous => ({ identity,
    values: { ...(preserveOnPairChange || previous.identity === identity ? previous.values : readSession(identity)), ...values } }));
  useEffect(() => {
    if (!identity) return;
    if (session.identity !== identity) {
      if (preserveOnPairChange) setSession(previous => previous.identity === identity ? previous : { identity, values: previous.values });
      return;
    }
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch { /* session remains usable in memory */ }
  }, [identity, session, preserveOnPairChange]);
  useEffect(() => {
    let mounted = true;
    const applyGlobals = (event: Event) => {
      if (!mounted) return;
      const next = getClassicalChartGlobals();
      const named = event.type === CLASSICAL_GLOBALS_EVENT ? (event as CustomEvent).detail?.key : undefined;
      const changed = classicalSpecs.filter(spec => spec.send !== "never" &&
        (named === spec.key || ((named === "*" || event.type === "storage") && globalSnapshot.current[spec.key] !== next[spec.key])));
      globalSnapshot.current = next;
      if (changed.length) setSession(previous => ({ identity,
        values: { ...(preserveOnPairChange || previous.identity === identity ? previous.values : readSession(identity)),
          ...Object.fromEntries(changed.map(spec => [spec.key, next[spec.key]])) } }));
      setRevision(value => value + 1);
    };
    const update = (event: Event) => {
      // Self-healing may broadcast while another component is rendering.
      if ((event as CustomEvent).detail?.key === "*") queueMicrotask(() => applyGlobals(event));
      else applyGlobals(event);
    };
    window.addEventListener(CLASSICAL_GLOBALS_EVENT, update);
    window.addEventListener("storage", update);
    return () => { mounted = false; window.removeEventListener(CLASSICAL_GLOBALS_EVENT, update); window.removeEventListener("storage", update); };
  }, [identity, preserveOnPairChange]);
  const overrides = preserveOnPairChange || session.identity === identity ? session.values : readSession(identity);
  const base = chart.params || {};
  const options = base.options && typeof base.options === "object" && !Array.isArray(base.options) ? base.options as Settings : {};
  const globals = getClassicalChartGlobals();
  const merged: Settings = { ...globals, ...options, ...base, ...overrides };
  // The backend aliases (for example starOrb) and UI names represent one
  // setting. Resolve each layer before creating the request so a changed value,
  // including its default, cannot be masked by an older chart parameter.
  for (const spec of classicalSpecs) {
    if (spec.send === "never") { merged[spec.key] = globals[spec.key]; continue; }
    for (const layer of [overrides, base, options, globals]) {
      const value = layer[spec.key] ?? (spec.backendKey ? layer[spec.backendKey] : undefined);
      if (value !== undefined && value !== null && value !== "") { merged[spec.key] = value; break; }
    }
  }
  if (Number(merged.termsVariant) === 4) {
    try {
      const stored = readSavedPdCustomTerms(chart, merged);
      if (stored) { const table = parsePdCustomTerms(stored); merged.customTermsDay = table.day; merged.customTermsNight = table.night; }
    } catch { /* The reference falls back to Egyptian bounds when no valid table exists. */ }
  }
  const rawParams = useMemo(() => {
    const request: Settings = { ...options, ...base, ...overrides };
    const nested: Settings = { ...options };
    for (const key of [...classicalKeys, "customTermsDay", "customTermsNight"]) { delete request[key]; delete nested[key]; }
    if (request.options && typeof request.options === "object") request.options = nested;
    return { ...request, ...classicalBackendOverridesFromPlain(merged) };
    // JSON values form the request and avoid resetting charts on unrelated parent renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(merged), revision]);
  let error = "";
  let customAyanamsa: ReturnType<typeof validateSiderealAyanamsa> = null;
  try { customAyanamsa = validateSiderealAyanamsa(rawParams.zodiacal, rawParams.siderealAyanamsa, rawParams.userAyanT0, rawParams.userAyanDeg); }
  catch (reason) { error = reason instanceof Error ? reason.message : String(reason); }
  // 3.14 forwards the current chart's orb settings to both people and all
  // relationship charts. Remove stale nested values when a preset resets them.
  const params = useMemo(() => {
    const result: Settings = { ...rawParams, ...(customAyanamsa || {}) };
    delete result.orbs;
    delete result.orbScale;
    if (result.options && typeof result.options === "object" && !Array.isArray(result.options)) {
      const options = { ...result.options as Settings };
      delete options.orbs;
      delete options.orbScale;
      result.options = options;
    }
    return { ...result, ...relativeOrbOptions(merged) };
  }, [rawParams, JSON.stringify(customAyanamsa)]);
  return { params, patch, generation, recalculate: () => setGeneration(value => value + 1), error, values: merged };
}

import { SettingsPopover } from "../shared/SettingsPopover";
export { SettingsPopover };

export type RelativeSidebarSection = "system" | "style" | "display";
export type RelativeSidebarSections = Record<RelativeSidebarSection, boolean>;

export function RelativeSettingsSidebar({ values, patch, recalculate, onOpenSingle, sections, onSectionChange, hideWheelStyle = false }: {
  values: Settings; patch: (values: Settings) => void; recalculate: () => void;
  onOpenSingle?: () => void;
  sections?: RelativeSidebarSections; onSectionChange?: (section: RelativeSidebarSection, open: boolean) => void;
  hideWheelStyle?: boolean;
}) {
  const display = useAstroChartDisplay();
  const [termsOpen, setTermsOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState<AstroChartSettingsMode | null>(null);
  const sheetTrigger = useRef<HTMLElement | null>(null);
  const wheelArt = useWheelArt();
  const ring = useRingStyle();
  const zodiac = zodiacSelectValue(Number(values.zodiacal || 0), String(values.siderealAyanamsa || ""));
  const preset = currentSchoolPreset(values as Parameters<typeof currentSchoolPreset>[0]);
  const setPreset = (key: string) => {
    const option = SCHOOL_PRESETS[key];
    if (!option) return;
    const sidereal = option.zodiac.startsWith("sidereal:");
    for (const [name, value] of Object.entries({ termsVariant: option.termsVariant, triplicity: option.tripSystem,
      lotReversal: option.lotReversal, sectBuffer: option.sectBuffer, lotsDocReverse: option.lotsDocReverse }))
      setClassicalChartGlobal(name, value);
    patch({ hsys: option.hsys, zodiacal: sidereal ? 1 : 0, siderealAyanamsa: sidereal ? option.zodiac.slice(9) : "",
      termsVariant: option.termsVariant, triplicity: option.tripSystem, lotReversal: option.lotReversal,
      sectBuffer: option.sectBuffer, aspectModel: option.aspectModel, lotsDocReverse: option.lotsDocReverse,
      orbs: option.aspectModel === "degree" ? { Venus: 7 } : null });
  };
  const changeAspect = (id: string) => writeChartObjectSelection("aspects", display.aspects.includes(id)
    ? display.aspects.filter(value => value !== id) : [...display.aspects, id]);
  const changeZodiac = (value: string) => patch({ zodiacal: value === "tropical" ? 0 : 1,
    siderealAyanamsa: value === "tropical" ? "" : value.slice(9) });
  const quickFlags = [[DISPLAY_ASPECTS, "相位线"], [DISPLAY_ANGLE_LINES, "四角"], [DISPLAY_PLANET_DEGREES, "度数"], [DISPLAY_TERMS, "界限"]] as const;
  return <aside data-workbench-settings="" className="relative-settings" aria-label="合盘设置">
    <h2>合盘设置</h2>
    {onOpenSingle && <div className="relative-settings-mode" aria-label="盘面模式">
      <SegmentedControl<"single" | "multi">
        ariaLabel="盘面模式"
        value="multi"
        onValueChange={mode => { if (mode === "single") onOpenSingle(); }}
        options={[{ value: "single", label: "单盘" }, { value: "multi", label: "多盘" }]}
        fullWidth
      />
    </div>}
    <SidebarSection title="盘制与流派" storageKey="astro.input.system" className="relative-side-section" open={sections?.system} onOpenChange={open => onSectionChange?.("system", open)}>
      <AstroSidebarSelect label="流派预设" ariaLabel="合盘流派预设" value={preset} onChange={setPreset} options={ASTRO_SIDEBAR_SCHOOLS} />
      <div className="relative-settings-fields">
        <AstroSidebarSelect label="黄道" ariaLabel="合盘黄道" value={zodiac} onChange={changeZodiac} options={ASTRO_SIDEBAR_ZODIACS} />
        {zodiac === "sidereal:user" && <div className="relative-settings-custom">
          <label>参考历元<ShadcnInput type="number" aria-label="参考历元" value={String(values.userAyanT0 ?? "")} onChange={event => patch({ userAyanT0: event.target.value })} /></label>
          <label>基准岁差角<ShadcnInput type="number" aria-label="基准岁差角" value={String(values.userAyanDeg ?? "")} onChange={event => patch({ userAyanDeg: event.target.value })} /></label>
        </div>}
        <AstroSidebarSelect label="宫制" ariaLabel="合盘宫制" value={Number(values.hsys ?? 1)} onChange={hsys => patch({ hsys })} options={ASTRO_SIDEBAR_HOUSES} />
      </div>
    </SidebarSection>
    {!hideWheelStyle && (
      <SidebarSection title="星盘样式" storageKey="astro.style" className="relative-side-section" open={sections?.style} onOpenChange={open => onSectionChange?.("style", open)}>
        <div className="relative-settings-fields">
          <AstroSidebarSelect label="外环样式" value={ring} disabled={wheelArt !== "classic"} onChange={writeRingStyle} options={ASTRO_SIDEBAR_RELATIVE_RINGS} />
          <AstroSidebarSelect label="盘面美术" value={wheelArt} onChange={writeWheelArt} options={WHEEL_ART_OPTIONS} />
        </div>
      </SidebarSection>
    )}
    <SidebarSection title="显示" storageKey="astro.quick" className="relative-side-section" open={sections?.display} onOpenChange={open => onSectionChange?.("display", open)}>
      <div className="relative-settings-quick">{quickFlags.map(([flag, label]) =>
        <label key={flag}><Checkbox checked={display.flags.includes(flag)} onCheckedChange={checked => updateChartDisplay(flag, checked)} />{label}</label>)}</div>
      <div className="relative-settings-quick" role="group" aria-label="相位选择">
        {[["Asp0", "0°"], ["Asp60", "60°"], ["Asp90", "90°"], ["Asp120", "120°"], ["Asp180", "180°"], ["Asp45", "45°"]].map(([id, label]) =>
          <label key={id}><Checkbox checked={display.aspects.includes(id)} onCheckedChange={() => changeAspect(id)} />{label}</label>)}
      </div>
      <div className="relative-settings-actions">
        <SettingsPopover name="显示星体"><AstroPrimaryObjectSelector embedded planets={display.planets} lots={display.lots}
          onPlanets={ids => writeChartObjectSelection("xuanyu.astro.visibleStars", ids)} onLots={ids => writeChartObjectSelection("xuanyu.astro.visibleLots", ids)} /></SettingsPopover>
        <ShadcnButton variant="outline" size="sm" type="button" aria-haspopup="dialog" onClick={event => {
          sheetTrigger.current = event.currentTarget;
          setSheetMode("chart");
        }}>星盘与古典设置</ShadcnButton>
      </div>
    </SidebarSection>
    <ShadcnButton variant="default" size="sm" type="button" className="w-full" onClick={recalculate}>重算合盘</ShadcnButton>
    <AstroChartSettings
      mode={sheetMode}
      onClose={() => setSheetMode(null)}
      finalFocus={() => sheetTrigger.current}
      values={values}
      orbs={(values.orbs as Record<string, number> | null | undefined)}
      orbScale={(values.orbScale as number | null | undefined)}
      onOrbsApply={orbPatch => patch(orbPatch)}
      onTermsSaved={table => {
        setClassicalChartGlobal("termsVariant", 4);
        patch({ termsVariant: 4, customTermsDay: table.day, customTermsNight: table.night });
      }}
    />
    {termsOpen && <TermsEditor values={values} onClose={() => setTermsOpen(false)} onSaved={table => {
      setClassicalChartGlobal("termsVariant", 4);
      patch({ termsVariant: 4, customTermsDay: table.day, customTermsNight: table.night });
      setTermsOpen(false);
    }} />}
  </aside>;
}
