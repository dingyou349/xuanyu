import { useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { MUNDANE_PAGE_SETTINGS } from "../../platform/mundane/mundanePageSettings";
import { calculateElectionChartForMoment, momentKey, normalizeDateText, normalizeTimeText } from "../../platform/election";
import type { ElectionGeo } from "../../platform/election/electionNative";
import { chartZoneCurrentCivil, type AstroCivilStep } from "../shared/civilTime";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS } from "../astroSettings/astroOriginalSettingsOptions";
import { useRelativeWheelSettings } from "../relative/useRelativeWheelSettings";
import { useWheelArt } from "../astroSettings/wheelArtStore";
import { initialCustomAyanamsa } from "../horary/CustomAyanamsaFields";
import { isSiderealZodiacal } from "../astroSettings/astroCustomAyanamsa";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import {
  mundaneCycleSettingsStore,
  normalizeMundaneCycleSettings,
  type MundaneCyclePreferences,
  type MundaneCycleYears,
} from "../../platform/mundane/mundaneCycleSettings";
import { mundaneCycleSourceKey } from "../../ai/mundaneMountComputation";
import { useCalculationVisible } from "../shared/useNativeTable";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { useDivinationClassical } from "../horary/useDivinationClassical";
import {
  ANGULARITY_ORBS,
  INGRESSES,
  MUNDANE_HORARY_KINDS,
  MUNDANE_RULESETS,
  MUNDANE_TYPES,
  SOLUNAR_TYPES,
  SOLUNAR_WEIGHTS,
  allRegions,
  clampYear,
  currentYear,
  mundaneFactsOf,
  rulesetConfig,
} from "../../platform/mundane/index";
import {
  asRecord,
  caseYear,
  coordinateValue,
  mundaneFrameKey,
  mundaneValueOf,
  readMundaneCaseSeed,
  type MundaneAngularityOrbItem,
  type MundaneChartResult,
  type MundaneFacts,
  type MundaneGeo,
  type MundaneHoraryKindItem,
  type MundaneIngressItem,
  type MundaneLoadedEvent,
  type MundanePanelProps,
  type MundaneRegionRecord,
  type MundaneRulesetConfig,
  type MundaneRulesetItem,
  type MundaneSolunarTypeItem,
  type MundaneTab,
  type MundaneTypeItem,
} from "./mundaneTypes";
import { MundaneSettingsSidebar } from "./MundaneSettingsSidebar";
import { MundaneBodyView } from "./MundaneBodyView";
import { MundaneWorkbenchFrame } from "./MundaneWorkbenchFrame";
import { useMundaneBackendActions } from "./useMundaneBackendActions";
import { saveMundaneEventCase } from "./mundaneCaseSave";
import { createMundaneRegionActions } from "./mundaneRegionActions";
import { useMundaneCycleAndSnapshot } from "./useMundaneCycleAndSnapshot";

export type { MundanePanelProps } from "./mundaneTypes";

function tabListOf(type: string): MundaneTab[] {
  if (type === "cycles") {
    return [{ key: "cycles", label: "木土纪元" }, { key: "barbault", label: "巴博指数（Barbault）" }, { key: "greatyear", label: "大年时代" }, { key: "cycletables", label: "周期表" }];
  }
  if (type === "solunar") {
    return [{ key: "overview", label: "概览" }, { key: "angularity", label: "角化" }, { key: "judge", label: "判读" }, { key: "stars", label: "恒星" }];
  }
  if (type === "vedicmundane") {
    return [
      { key: "overview", label: "年度盘" }, { key: "navanayaka", label: "九主" }, { key: "dasha", label: "大运" },
      { key: "kp", label: "KP" }, { key: "weather", label: "天气农业" }, { key: "transit", label: "过境分野" },
    ];
  }
  if (type === "mundanehorary") {
    return [{ key: "question", label: "问判" }, { key: "judge", label: "判读" }, { key: "stars", label: "恒星" }];
  }
  const tabs: MundaneTab[] = [{ key: "overview", label: "概览" }, { key: "judge", label: "判读" }, { key: "stars", label: "恒星" }];
  if (type === "ingress" || type === "region") tabs.push({ key: "choro", label: "分野" });
  if (type === "region") tabs.push({ key: "prog", label: "推运" });
  return tabs;
}

export function MundanePanel(props: MundanePanelProps) {
  const { chart, year, zone, lon, lat, referenceLayout = false, active = true } = props;
  const chartRec = asRecord(chart);
  const chartParams = asRecord(chartRec?.params);
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const parentVisible = useContext(TechniqueVisibility);
  const calculationVisible = useCalculationVisible(active);
  const cycleSettingsKey = useSyncExternalStore(mundaneCycleSettingsStore.subscribe, mundaneCycleSettingsStore.serialized, mundaneCycleSettingsStore.serialized);
  const [caseSeed] = useState(() => referenceLayout ? readMundaneCaseSeed(chart) : null);
  const [caseCycleSettings, setCaseCycleSettings] = useState<MundaneCyclePreferences | null>(() =>
    caseSeed?.extra.cycleSettings ? normalizeMundaneCycleSettings(caseSeed.extra.cycleSettings) : null,
  );
  const cycleSettings = useMemo<MundaneCyclePreferences>(
    () => caseCycleSettings ?? (JSON.parse(cycleSettingsKey) as MundaneCyclePreferences),
    [caseCycleSettings, cycleSettingsKey],
  );
  const [caseCycleYears, setCaseCycleYears] = useState<Record<string, MundaneCycleYears> | null>(() => {
    if (!caseSeed?.extra.cycleSettings) return null;
    try { return { [mundaneCycleSourceKey(caseSeed.params)]: caseSeed.extra.cycleYears ?? {} }; } catch { return {}; }
  });
  const classical = useDivinationClassical(caseSeed?.params ?? chartParams);
  const [savedSettings] = useState(() => referenceLayout && !caseSeed ? MUNDANE_PAGE_SETTINGS.load() : MUNDANE_PAGE_SETTINGS.defaults());
  const [initialNow] = useState(() => {
    if (!referenceLayout) return { date: "", time: "" };
    if (caseSeed) return { date: caseSeed.date, time: caseSeed.time };
    try { return chartZoneCurrentCivil(new Date(), String(zone || chartParams?.zone || "")); }
    catch { return { date: "", time: "" }; }
  });
  const [eventDate, setEventDate] = useState(initialNow.date);
  const [eventTime, setEventTime] = useState(initialNow.time);
  const [eventZone, setEventZone] = useState(() => caseSeed?.zone ?? String(zone ?? chartParams?.zone ?? ""));
  const [eventLat, setEventLat] = useState(() => caseSeed?.lat ?? String(lat ?? chartParams?.latitude ?? chartParams?.lat ?? ""));
  const [eventLon, setEventLon] = useState(() => caseSeed?.lon ?? String(lon ?? chartParams?.longitude ?? chartParams?.lon ?? ""));
  const [eventGpsLat, setEventGpsLat] = useState<number | null>(() => coordinateValue(caseSeed?.params?.gpsLat ?? caseSeed?.lat ?? chartParams?.gpsLat ?? lat ?? chartParams?.latitude ?? chartParams?.lat, "lat"));
  const [eventGpsLon, setEventGpsLon] = useState<number | null>(() => coordinateValue(caseSeed?.params?.gpsLon ?? caseSeed?.lon ?? chartParams?.gpsLon ?? lon ?? chartParams?.longitude ?? chartParams?.lon, "lon"));
  const [cityName, setCityName] = useState(() => String(chartParams?.cityName || chartParams?.place || ""));
  const [eventResult, setEventResult] = useState<MundaneChartResult | null>(() => caseSeed?.result || null);
  const [eventBusy, setEventBusy] = useState(false);
  const [eventError, setEventError] = useState("");
  const [eventYear, setEventYear] = useState(() => caseYear(caseSeed?.extra.eventYear, clampYear(Number(initialNow.date.slice(0, 4)) || currentYear(), currentYear())));
  const [solunarYear, setSolunarYear] = useState(() => caseYear(caseSeed?.extra.solunarYear, eventYear));
  const [vedicYear, setVedicYear] = useState(() => caseYear(caseSeed?.extra.vedicYear, eventYear));
  const [ingressTerm, setIngressTerm] = useState(() => (INGRESSES as MundaneIngressItem[]).some(item => item.term === caseSeed?.extra.ingressTerm) ? String(caseSeed!.extra.ingressTerm) : "春分");
  const [ingressMoment, setIngressMoment] = useState(() => typeof caseSeed?.extra.ingressMoment === "string" && caseSeed.extra.ingressMoment.replace("T", " ").replace(/\//g, "-") === `${caseSeed.date} ${caseSeed.time}` ? caseSeed.extra.ingressMoment : "");
  const [houseSystem, setHouseSystem] = useState<number>(() => ASTRO_FULL_HOUSE_SYSTEMS.some(item => item.value === caseSeed?.params.hsys) ? Number(caseSeed!.params.hsys) : savedSettings.hsys);
  const [zodiacal, setZodiacal] = useState<number>(() => caseSeed ? (isSiderealZodiacal(caseSeed.params.zodiacal) ? 1 : 0) : savedSettings.zodiacal);
  const [ayanamsa, setAyanamsa] = useState<string>(() => ASTRO_SIDEREAL_AYANAMSA_OPTIONS.some(item => item.value === caseSeed?.params.siderealAyanamsa) ? String(caseSeed!.params.siderealAyanamsa) : savedSettings.siderealAyanamsa || "lahiri");
  const [customAyanamsa, setCustomAyanamsa] = useState(() => initialCustomAyanamsa(caseSeed?.params ?? chartParams, Boolean(caseSeed)));
  const [tradition, setTradition] = useState<number>(() => caseSeed?.params.tradition === 0 ? 0 : 1);
  const tropicalBackup = useRef<{ hsys: number; ayanamsa: string; tradition: number } | null>(null);
  const [step, setStep] = useState<AstroCivilStep>("4m");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [caseOpen, setCaseOpen] = useState(false);
  const [caseName, setCaseName] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);
  const [caseError, setCaseError] = useState("");
  const [caseMessage, setCaseMessage] = useState("");
  const eventSequence = useRef(0);
  const loadedEvent = useRef<MundaneLoadedEvent | null>(caseSeed ? {
    moment: momentKey(caseSeed.date, caseSeed.time)!, zone: caseSeed.zone, lat: caseSeed.lat, lon: caseSeed.lon,
    frame: mundaneFrameKey({ hsys: houseSystem, zodiacal, siderealAyanamsa: ayanamsa, tradition, ...customAyanamsa, backendOverrides: classical.backendOverrides }),
  } : null);
  const wheelSettings = useRelativeWheelSettings();
  const wheelArt = useWheelArt();
  const value = useMemo<MundaneChartResult | null>(() => {
    if (!referenceLayout) return mundaneValueOf(chart);
    const frame = mundaneFrameKey({ hsys: houseSystem, zodiacal, siderealAyanamsa: ayanamsa, tradition, ...customAyanamsa, backendOverrides: classical.backendOverrides });
    return loadedEvent.current?.frame === frame ? eventResult : null;
  }, [chart, eventResult, referenceLayout, houseSystem, zodiacal, ayanamsa, tradition, customAyanamsa, classical.backendOverrides]);
  const zoneUse = referenceLayout ? eventZone : zone || String(value?.params?.zone || "") || "+08:00";
  const facts = useMemo<MundaneFacts | null>(() => {
    if (!value) return null;
    try { return mundaneFactsOf(value) as MundaneFacts | null; } catch { return null; }
  }, [value]);

  const [type, setType] = useState<string>(() => (MUNDANE_TYPES as MundaneTypeItem[]).some(item => item.key === caseSeed?.extra.type) ? String(caseSeed!.extra.type) : "ingress");
  const yearNow = useMemo(() => clampYear(referenceLayout ? (type === "solunar" ? solunarYear : type === "vedicmundane" ? vedicYear : eventYear) : year != null ? year : currentYear(), currentYear()), [year, referenceLayout, eventYear, solunarYear, vedicYear, type]);
  const [tab, setTab] = useState<string>(() => typeof caseSeed?.extra.tab === "string" ? caseSeed.extra.tab : "overview");
  const tabs = useMemo(() => tabListOf(type), [type]);
  const activeTab = tabs.some(t => t.key === tab) ? tab : tabs[0].key;

  const [rulesetKey, setRulesetKey] = useState<string>(() => (MUNDANE_RULESETS as MundaneRulesetItem[]).some(item => item.key === caseSeed?.extra.rulesetKey) ? String(caseSeed!.extra.rulesetKey) : savedSettings.mundaneRuleset);
  const cfg = useMemo<MundaneRulesetConfig>(() => rulesetConfig(rulesetKey) as MundaneRulesetConfig, [rulesetKey]);
  const [orbScheme, setOrbScheme] = useState<string>(() => ["auto", "moiety", "by_aspect"].includes(String(caseSeed?.extra.orbScheme || "")) ? String(caseSeed!.extra.orbScheme) : savedSettings.mundaneOrbScheme);
  const [ingressRule, setIngressRule] = useState<string>(() => ["auto", "quarterly", "aries_annual", "capricorn_year"].includes(String(caseSeed?.extra.ingressRule || "")) ? String(caseSeed!.extra.ingressRule) : savedSettings.mundaneIngressRule);
  const [solunarTypeKey, setSolunarTypeKey] = useState<string>(() => (SOLUNAR_TYPES as MundaneSolunarTypeItem[]).some(item => item.key === caseSeed?.extra.solunarTypeKey) ? String(caseSeed!.extra.solunarTypeKey) : "capsolar");
  const [solunarWeights, setSolunarWeights] = useState<string>(() => Object.keys(SOLUNAR_WEIGHTS).includes(String(caseSeed?.extra.solunarWeights || "")) ? String(caseSeed!.extra.solunarWeights) : savedSettings.solunarWeights);
  const [solunarOrb, setSolunarOrb] = useState<number>(() => (ANGULARITY_ORBS as MundaneAngularityOrbItem[]).some(item => item.orb === caseSeed?.extra.solunarOrb) ? Number(caseSeed!.extra.solunarOrb) : savedSettings.solunarOrb);
  const [vedicYearLen, setVedicYearLen] = useState<number>(() => [360, 365.2425].includes(Number(caseSeed?.extra.vedicYearLen)) ? Number(caseSeed!.extra.vedicYearLen) : savedSettings.vedicDashaYearLen);
  const [mhKind, setMhKind] = useState<string>(() => (MUNDANE_HORARY_KINDS as MundaneHoraryKindItem[]).some(item => item.key === caseSeed?.extra.mhKind) ? String(caseSeed!.extra.mhKind) : "war");
  const [foundingYear, setFoundingYear] = useState<number | null>(() => Number.isInteger(caseSeed?.extra.foundingYear) ? caseYear(caseSeed!.extra.foundingYear, eventYear) : null);
  const [regionTargetYear, setRegionTargetYear] = useState<number>(() => caseYear(caseSeed?.extra.regionTargetYear, eventYear));
  const [regions, setRegions] = useState<Record<string, MundaneRegionRecord>>(() => {
    const list = allRegions() as Record<string, MundaneRegionRecord>, key = caseSeed?.extra.regionKey, rec = caseSeed?.extra.regionRecord;
    if (typeof key === "string" && key && !list[key] && rec && typeof rec === "object") list[key] = rec;
    return list;
  });
  const [regionKey, setRegionKey] = useState(() => typeof caseSeed?.extra.regionKey === "string" ? caseSeed.extra.regionKey : "");
  const [regionCandidate, setRegionCandidate] = useState(() => typeof caseSeed?.extra.regionCandidate === "string" ? caseSeed.extra.regionCandidate : "");
  const [regionAddOpen, setRegionAddOpen] = useState(false);
  const [regionName, setRegionName] = useState("");
  const [regionError, setRegionError] = useState("");
  const [rectYearPick, setRectYearPick] = useState(currentYear());
  const [rectYears, setRectYears] = useState<number[]>([]);
  const [relocCity, setRelocCity] = useState("");
  const [garbhaDate, setGarbhaDate] = useState(() => typeof caseSeed?.extra.garbhaDate === "string" ? caseSeed.extra.garbhaDate : "");
  const [selectedMoment, setSelectedMoment] = useState(() => typeof caseSeed?.extra.selectedMoment === "string" ? caseSeed.extra.selectedMoment : "");
  const [sarosFirstDate, setSarosFirstDate] = useState(() => typeof caseSeed?.extra.sarosFirstDate === "string" && parseCivilInputDate(caseSeed.extra.sarosFirstDate) ? caseSeed.extra.sarosFirstDate : "");
  const [sarosError, setSarosError] = useState("");

  const geo = useMemo<MundaneGeo>(() => ({
    zone: zoneUse,
    lon: referenceLayout ? eventLon : ((value?.params?.lon as string | number | undefined) ?? (lon != null ? lon : null)),
    lat: referenceLayout ? eventLat : ((value?.params?.lat as string | number | undefined) ?? (lat != null ? lat : null)),
    gpsLon: referenceLayout ? (eventGpsLon ?? undefined) : (value?.params?.gpsLon != null ? Number(value.params.gpsLon) : (lon != null ? lon : 0)),
    gpsLat: referenceLayout ? (eventGpsLat ?? undefined) : (value?.params?.gpsLat != null ? Number(value.params.gpsLat) : (lat != null ? lat : 0)),
    ...(referenceLayout ? { hsys: houseSystem, zodiacal, siderealAyanamsa: zodiacal ? ayanamsa : "", ...customAyanamsa, tradition, backendOverrides: classical.backendOverrides } : {}),
  }), [value, zoneUse, lon, lat, referenceLayout, eventLon, eventLat, eventGpsLon, eventGpsLat, houseSystem, zodiacal, ayanamsa, customAyanamsa, tradition, classical.backendOverrides]);
  const overridesKey = JSON.stringify(classical.backendOverrides);
  const observedOverridesKey = useRef(overridesKey);
  const needsGeo = geo.lon == null || geo.lat == null || String(geo.lon).trim() === "" || String(geo.lat).trim() === "";
  const missingSavedCustom = Boolean(caseSeed && isSiderealZodiacal(caseSeed.params.zodiacal) && caseSeed.params.siderealAyanamsa === "user" && !customAyanamsa);

  const currentEventMatchesInput = useCallback(() => {
    if (!referenceLayout) return Boolean(value);
    const loaded = loadedEvent.current;
    return Boolean(value) && !eventBusy && !missingSavedCustom && Boolean(loaded)
      && loaded!.moment === momentKey(normalizeDateText(eventDate), normalizeTimeText(eventTime))
      && loaded!.zone === eventZone && loaded!.lat === eventLat && loaded!.lon === eventLon
      && loaded!.frame === mundaneFrameKey({ hsys: houseSystem, zodiacal, siderealAyanamsa: ayanamsa, tradition, ...customAyanamsa, backendOverrides: classical.backendOverrides });
  }, [referenceLayout, value, eventBusy, missingSavedCustom, eventDate, eventTime, eventZone, eventLat, eventLon, houseSystem, zodiacal, ayanamsa, tradition, customAyanamsa, classical.backendOverrides]);

  const onBeforeLoadEventRef = useRef<(existingToken?: number) => void>(() => {});
  const loadEventMoment = useCallback(async (moment: string, nextGeo: ElectionGeo = geo as ElectionGeo, existingToken?: number, syncInput = false): Promise<boolean> => {
    onBeforeLoadEventRef.current(existingToken);
    const token = existingToken ?? ++eventSequence.current;
    const [rawDate, rawTime] = String(moment || "").trim().split(/[ T]/);
    const date = normalizeDateText(rawDate || ""), time = normalizeTimeText(rawTime || "");
    if (!momentKey(date, time) || !/^[+-]\d{2}:\d{2}$/.test(String(nextGeo.zone || "")) || !String(nextGeo.lat ?? "").trim() || !String(nextGeo.lon ?? "").trim()) {
      if (token === eventSequence.current) { setEventBusy(false); setEventError("请选择有效的时刻、时区和经纬度。"); }
      return false;
    }
    if (referenceLayout) {
      setSelectedMoment(previous => {
        const [previousDate, previousTime] = previous.split(/[ T]/);
        return momentKey(previousDate || "", previousTime || "") === momentKey(date, time) ? previous : "";
      });
    }
    setEventBusy(true); setEventError("");
    try {
      const result = await calculateElectionChartForMoment(date, time, nextGeo, "世俗盘") as MundaneChartResult;
      if (token !== eventSequence.current) return false;
      loadedEvent.current = { moment: momentKey(date, time)!, zone: String(nextGeo.zone), lat: String(nextGeo.lat), lon: String(nextGeo.lon), frame: mundaneFrameKey(nextGeo) };
      setEventResult(result); setIngressMoment("");
      if (syncInput) { setEventDate(date); setEventTime(time); }
      return true;
    } catch (reason) {
      if (token === eventSequence.current) { loadedEvent.current = null; setEventResult(null); setEventError(reason instanceof Error ? reason.message : String(reason)); }
      return false;
    } finally { if (token === eventSequence.current) setEventBusy(false); }
  }, [geo, referenceLayout]);

  const actions = useMundaneBackendActions({
    referenceLayout, type, activeTab, yearNow, value, facts, geo, needsGeo, zoneUse, lat, lon,
    solunarTypeKey, rectYears, eventDate, eventTime, eventZone, eventLat, eventLon, eventBusy,
    houseSystem, zodiacal, ayanamsa, tradition, overridesKey, eventSequence, tropicalBackup,
    currentEventMatchesInput, loadEventMoment, setSelectedMoment, setRelocCity, setEventBusy,
    setEventError, setIngressMoment, setZodiacal, setAyanamsa, setHouseSystem, setTradition,
  });

  useEffect(() => {
    onBeforeLoadEventRef.current = (existingToken?: number) => {
      if (referenceLayout) { actions.resetPatternsForChart(); actions.eclipseDetail.invalidate(); }
      if (existingToken === undefined) actions.ingressRoot.invalidate();
    };
  }, [referenceLayout, actions.resetPatternsForChart, actions.eclipseDetail.invalidate, actions.ingressRoot.invalidate]);

  useEffect(() => {
    if (referenceLayout && !eventResult) void loadEventMoment(`${eventDate} ${eventTime}`);
    else if (referenceLayout) setEventBusy(false);
    return () => { eventSequence.current++; };
    // Fast Refresh re-runs effects while retaining state; never replace an existing chart with the initial time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (observedOverridesKey.current === overridesKey) return;
    observedOverridesKey.current = overridesKey;
    if (!referenceLayout) return;
    actions.invalidateAllTasks();
    setSelectedMoment(""); setIngressMoment(""); setEventResult(null);
    void loadEventMoment(`${eventDate} ${eventTime}`);
  }, [overridesKey, referenceLayout, eventDate, eventTime, loadEventMoment, actions.invalidateAllTasks]);

  const cancelPendingEvent = () => { eventSequence.current++; actions.ingressRoot.invalidate(); setEventBusy(false); setIngressMoment(""); };
  const changeEventMoment = (next: { date: string; time: string }) => { setEventDate(next.date); setEventTime(next.time); void loadEventMoment(`${next.date} ${next.time}`); };

  const regionActions = createMundaneRegionActions({
    geo, yearNow, ingressTerm, zodiacal, houseSystem, ayanamsa, tradition,
    eventDate, eventTime, eventZone, eventLat, eventLon, eventGpsLat, eventGpsLon,
    regions, regionName, eventSequence, tropicalBackup, loadedEvent, currentEventMatchesInput, loadEventMoment,
    invalidateIngressAndPatterns: () => { actions.ingressRoot.invalidate(); actions.resetPatternsForChart(); },
    invalidateSolarAndSecondary: () => { actions.solarReturn.invalidate(); actions.secondary.invalidate(); },
    setEventBusy, setEventError, setIngressMoment, setZodiacal, setHouseSystem, setAyanamsa, setTradition,
    setRegionKey, setRegionCandidate, setRegionError, setFoundingYear, setRegionTargetYear,
    setEventZone, setEventLat, setEventLon, setEventGpsLat, setEventGpsLon, setCityName,
    setType, setTab, setRegionName, setRegions, setRegionAddOpen,
  });

  const { cycleParams, cycleSource, cycleYears, cycleKey, getCurrentCycleKey } = useMundaneCycleAndSnapshot({
    referenceLayout, calculationVisible, currentEventMatches: currentEventMatchesInput(),
    value, facts, chartRec, type, cfg, yearNow, rulesetKey, eventDate, eventTime, eventZone,
    eventLat, eventLon, eventGpsLat, eventGpsLon, houseSystem, tradition,
    backendOverrides: classical.backendOverrides, caseCycleSettings, cycleSettings,
    caseCycleYears, visiblePatterns: actions.visiblePatterns,
  });

  const canSaveCase = currentEventMatchesInput() && coordinateValue(eventLat, "lat") !== null && coordinateValue(eventLon, "lon") !== null;
  const saveCase = async () => {
    if (!canSaveCase || caseBusy || !value) return;
    setCaseBusy(true); setCaseError(""); setCaseMessage("");
    try {
      await saveMundaneEventCase({
        value, caseName, caseNotes, eventDate, eventTime, eventZone, eventLat, eventLon, eventGpsLat, eventGpsLon,
        cityName, houseSystem, zodiacal, ayanamsa, tradition, customAyanamsa, classicalCaseValues: classical.caseValues,
        type, activeTab, rulesetKey, orbScheme, ingressRule, eventYear, solunarYear, vedicYear, ingressTerm, ingressMoment,
        solunarTypeKey, solunarWeights, solunarOrb, vedicYearLen, mhKind, regionKey, regionCandidate,
        regionRecord: regions[regionKey] || null, foundingYear, regionTargetYear, garbhaDate, selectedMoment, sarosFirstDate,
        cycleSettings, cycleYears, cycleKey, getCurrentCycleKey, currentEventMatchesInput,
      });
      setCaseOpen(false); setCaseMessage("事件盘已保存到本地档案。");
    } catch (reason) { setCaseError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setCaseBusy(false); }
  };

  const settingsContent = (
    <MundaneSettingsSidebar
      referenceLayout={referenceLayout} type={type} yearNow={yearNow} zoneUse={zoneUse} geo={geo}
      rulesetKey={rulesetKey} orbScheme={orbScheme} ingressRule={ingressRule} solunarTypeKey={solunarTypeKey}
      solunarWeights={solunarWeights} solunarOrb={solunarOrb} solunarYear={solunarYear} vedicYear={vedicYear}
      vedicYearLen={vedicYearLen} mhKind={mhKind} eventYear={eventYear} ingressTerm={ingressTerm}
      eventDate={eventDate} eventTime={eventTime} eventZone={eventZone} eventLat={eventLat} eventLon={eventLon}
      cityName={cityName} eventBusy={eventBusy} eventError={eventError} missingSavedCustom={missingSavedCustom}
      step={step} houseSystem={houseSystem} zodiacal={zodiacal} ayanamsa={ayanamsa} customAyanamsa={customAyanamsa}
      ringStyle={wheelSettings.ringStyle} wheelArt={wheelArt} regions={regions} regionKey={regionKey}
      regionCandidate={regionCandidate} regionAddOpen={regionAddOpen} regionName={regionName} regionError={regionError}
      selectedMoment={selectedMoment} scan={actions.scan} ingressRootBusy={actions.ingressRoot.busy}
      canSaveCase={canSaveCase} pickerOpen={pickerOpen} glossaryOpen={glossaryOpen} caseOpen={caseOpen}
      caseName={caseName} caseNotes={caseNotes} caseBusy={caseBusy} caseError={caseError}
      onSetRulesetKey={setRulesetKey} onSetOrbScheme={setOrbScheme} onSetIngressRule={setIngressRule}
      onSetType={setType} onSetSolunarTypeKey={setSolunarTypeKey} onSetSolunarWeights={setSolunarWeights}
      onSetSolunarOrb={setSolunarOrb} onSetSolunarYear={setSolunarYear} onSetVedicYear={setVedicYear}
      onSetVedicYearLen={setVedicYearLen} onSetMhKind={setMhKind} onSetIngressTerm={setIngressTerm}
      onSetEventYear={setEventYear} onCancelPendingEvent={cancelPendingEvent}
      onRunIngressRoot={actions.runIngressRoot} onCastIngress={() => void regionActions.castIngress()}
      onRunScan={actions.runScan} onSelectScanRow={actions.selectScanRow} onApplyRegion={regionActions.applyRegion}
      onToggleRegionAddOpen={() => { setRegionAddOpen(!regionAddOpen); setRegionError(""); }}
      onApplyCapital={regionActions.applyCapital} onSetRegionName={setRegionName} onSaveCurrentRegion={regionActions.saveCurrentRegion}
      onSetStep={setStep} onChangeEventMoment={changeEventMoment}
      onCommitTimeField={next => { setEventDate(next.date); setEventTime(next.time); setEventZone(next.zone); void loadEventMoment(`${next.date} ${next.time}`, { ...geo, zone: next.zone } as ElectionGeo); }}
      onLoadCurrentMoment={nextGeo => { void loadEventMoment(`${eventDate} ${eventTime}`, nextGeo); }}
      onEventError={setEventError} onSetPickerOpen={setPickerOpen} onSetGlossaryOpen={setGlossaryOpen}
      onChangeZodiacal={(z, a) => { setZodiacal(z); setAyanamsa(a); void loadEventMoment(`${eventDate} ${eventTime}`, { ...geo, zodiacal: z, siderealAyanamsa: z ? a : "" } as ElectionGeo); }}
      onChangeHouseSystem={h => { setHouseSystem(h); void loadEventMoment(`${eventDate} ${eventTime}`, { ...geo, hsys: h } as ElectionGeo); }}
      onApplyCustomAyanamsa={next => { setCustomAyanamsa(next); void loadEventMoment(`${eventDate} ${eventTime}`, { ...geo, ...next } as ElectionGeo); }}
      onOpenSaveCase={() => { setCaseName(`世俗 ${eventDate} ${eventTime}`); setCaseNotes(""); setCaseError(""); setCaseMessage(""); setCaseOpen(true); }}
      onCloseSaveCase={() => { if (!caseBusy) setCaseOpen(false); }}
      onSetCaseName={setCaseName} onSetCaseNotes={setCaseNotes} onSaveCase={() => void saveCase()}
      onConfirmCity={location => {
        const nextZone = location.zone || eventZone, nextLat = String(location.latitude), nextLon = String(location.longitude);
        setEventZone(nextZone); setEventLat(nextLat); setEventLon(nextLon); setEventGpsLat(location.latitude); setEventGpsLon(location.longitude); setCityName(location.fullName || location.city || ""); setPickerOpen(false);
        void loadEventMoment(`${eventDate} ${eventTime}`, { ...geo, zone: nextZone, lat: nextLat, lon: nextLon, gpsLat: nextLat, gpsLon: nextLon } as ElectionGeo);
      }}
    />
  );

  const bodyContent = (
    <MundaneBodyView
      type={type} activeTab={activeTab} referenceLayout={referenceLayout} calculationVisible={calculationVisible}
      yearNow={yearNow} rulesetKey={rulesetKey} cfg={cfg} orbScheme={orbScheme} ingressRule={ingressRule}
      ingressTerm={ingressTerm} ingressMoment={ingressMoment} solunarTypeKey={solunarTypeKey}
      solunarWeights={solunarWeights} solunarOrb={solunarOrb} vedicYearLen={vedicYearLen} mhKind={mhKind}
      foundingYear={foundingYear} regionTargetYear={regionTargetYear} eventDate={eventDate} eventTime={eventTime}
      eventZone={eventZone} eventBusy={eventBusy} geo={geo} rectYearPick={rectYearPick} rectYears={rectYears}
      relocCity={relocCity} garbhaDate={garbhaDate} selectedMoment={selectedMoment} sarosFirstDate={sarosFirstDate}
      sarosError={sarosError} value={value} facts={facts} cycleParams={cycleParams}
      caseCycleSettings={caseCycleSettings} hasCaseCycleYears={Boolean(caseCycleYears)} cycleYears={cycleYears}
      canRunPatterns={currentEventMatchesInput()} scan={actions.scan} seasonal={actions.seasonal}
      eclipseDetail={actions.eclipseDetail} greatConj={actions.greatConj} barbault={actions.barbault}
      ingressRoot={actions.ingressRoot} navanayaka={actions.navanayaka} solarReturn={actions.solarReturn}
      secondary={actions.secondary} relocated={actions.relocated} rectification={actions.rectification}
      patterns={actions.patterns} visiblePatterns={actions.visiblePatterns}
      onSetCaseCycleSettings={setCaseCycleSettings}
      onSetCaseCycleYears={years => setCaseCycleYears(old => ({ ...old, [cycleSource]: years }))}
      onRunPatterns={actions.runPatterns} onFoundingYearChange={setFoundingYear}
      onRegionTargetYearChange={nextYear => { setRegionTargetYear(nextYear); actions.solarReturn.invalidate(); actions.secondary.invalidate(); }}
      onRunSolarReturn={actions.runSolarReturn} onRunSecondary={actions.runSecondary}
      onRunIngressRoot={actions.runIngressRoot} onRunNavanayaka={actions.runNavanayaka}
      onGarbhaDateChange={setGarbhaDate} onRunBarbault={actions.runBarbault} onRunGreatConj={actions.runGreatConj}
      onChangeEventMoment={changeEventMoment} onEventError={setEventError}
      onRectYearPickChange={setRectYearPick} onRectYearsChange={setRectYears}
      onRunRectification={actions.runRectification} onRunRelocation={actions.runRelocation}
      onRunScan={actions.runScan} onSelectScanRow={actions.selectScanRow}
      onSarosFirstDateChange={setSarosFirstDate} onSarosError={setSarosError}
      onSelectSarosMoment={(moment, nextGeo) => { setSelectedMoment(""); void loadEventMoment(moment, nextGeo, undefined, true); }}
      onRunSeasonal={actions.runSeasonal}
      onCastSeasonalIngress={(term, time) => { setIngressTerm(term); void loadEventMoment(time, geo as ElectionGeo, undefined, true).then(ok => { if (ok) setIngressMoment(time); }); }}
    />
  );

  return (
    <MundaneWorkbenchFrame
      referenceLayout={referenceLayout} parentVisible={parentVisible} active={active}
      calculationVisible={calculationVisible} phone={phone} type={type} rulesetKey={rulesetKey}
      yearNow={yearNow} value={value} eventDate={eventDate} eventTime={eventTime} eventZone={eventZone}
      eventBusy={eventBusy} eventError={eventError} missingSavedCustom={missingSavedCustom}
      caseMessage={caseMessage} wheelSettings={wheelSettings as unknown as Record<string, unknown>}
      wheelArt={wheelArt} tabs={tabs} activeTab={activeTab} settingsContent={settingsContent}
      bodyContent={bodyContent} onSetTab={setTab} onClearCaseMessage={() => setCaseMessage("")}
      onChangeEventMoment={changeEventMoment} onEventError={setEventError}
      onCastCycleEvent={regionActions.castCycleEvent}
    />
  );
}
