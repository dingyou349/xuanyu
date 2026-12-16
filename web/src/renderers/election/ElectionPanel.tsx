import { Button } from "@/components/ui/button";
import { useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import { initialCustomAyanamsa } from "../horary/CustomAyanamsaFields";
import { isSiderealZodiacal } from "../astroSettings/astroCustomAyanamsa";
import { chartZoneCurrentCivil, shiftAstroCivilTime, type AstroCivilStep } from "../shared/civilTime";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS } from "../astroSettings/astroOriginalSettingsOptions";
import { useRelativeWheelSettings } from "../relative/useRelativeWheelSettings";
import { useWheelArt } from "../astroSettings/wheelArtStore";
import { CLASSICAL_GLOBALS_EVENT } from "../astroClassical/classicalChartGlobals.js";
import { useDivinationClassical } from "../horary/useDivinationClassical";
import { DIVINATION_JUDGE_EVENT } from "../../platform/horary/divinationJudgeGlobals.js";
import { judgeLayerOverrides } from "../../platform/horary/judgeLayerOverrides.js";
import { saveMiscSnapshot } from "../../ai/original/misc/save";
import {
  ELECTION_PARAM_SPEC, SIGN_ORDER, TOPIC_MASTER, WEST_SCHOOLS, WEST_SCHOOL_ORDER,
  buildElectionSnapshot, calculateElectionChartForMoment, judgeReturnFacts,
  momentKey, momentOfResult, natalParamsOf, normalizeDateText, normalizeTimeText, runElection,
} from "../../platform/election";
import type { ElectionGeo } from "../../platform/election/electionNative";
import { buildFacts } from "../../renderers/astroClassical/chartFacts.js";
import { ELECTION_TOPICS } from "../../platform/election/electionTopics.js";
import electionStyles from "../shared/astro-event-workbench.module.css";
import {
  STAR_CN, asRecord, coordinateValue, electionResultOf, missingElectionReadings,
  readCaseSeed, readElectionSettings, saveElectionSettings, textOf,
  type ElectionChartResult, type ElectionJudgment, type ElectionNote, type ElectionPanelProps,
  type ElectionParamSpecItem, type ElectionSchoolConfig, type ElectionTopicItem,
} from "./electionTypes";
import { ReferenceTables } from "./ElectionReferenceTables";
import { ElectionJudgmentView } from "./ElectionJudgmentView";
import { ElectionSettingsPanel } from "./ElectionSettingsPanel";
import { ElectionWorkbenchFrame } from "./ElectionWorkbenchFrame";
import { saveElectionCaseRecord, useElectionIntegrations, useElectionNatalPicker } from "./useElectionIntegrations";

export { missingElectionReadings };
export type { ElectionPanelProps };

export function ElectionPanel({ chart, dateStr, timeStr, zone, lon, lat, referenceLayout = false, active = true }: ElectionPanelProps) {
  const controlsId = useId();
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const parentVisible = useContext(TechniqueVisibility);
  const [mobilePanel, setMobilePanel] = useState<"settings" | "details" | null>(null);
  const [caseSeed] = useState(() => referenceLayout ? readCaseSeed(chart) : null);
  const chartRec = asRecord(chart);
  const chartParamsRec = asRecord(chartRec?.params);
  const classical = useDivinationClassical(caseSeed?.params ?? chartParamsRec);
  const [savedSettings] = useState(readElectionSettings);
  const [initialNow] = useState(() => {
    if (!referenceLayout) return { date: "", time: "" };
    if (caseSeed) return { date: caseSeed.date, time: caseSeed.time };
    try { return chartZoneCurrentCivil(new Date(), String(zone || chartParamsRec?.zone || "")); }
    catch { return { date: "", time: "" }; }
  });
  const wheelSettings = useRelativeWheelSettings();
  const wheelArt = useWheelArt();
  const [houseSystem, setHouseSystem] = useState<number>(
    referenceLayout
      ? (caseSeed && typeof caseSeed.params.hsys === "number" && ASTRO_FULL_HOUSE_SYSTEMS.some(item => item.value === caseSeed.params.hsys) ? caseSeed.params.hsys : savedSettings.house)
      : 0,
  );
  const [zodiacal, setZodiacal] = useState<number>(referenceLayout ? (caseSeed ? (isSiderealZodiacal(caseSeed.params.zodiacal) ? 1 : 0) : savedSettings.zodiac) : 0);
  const [ayanamsa, setAyanamsa] = useState<string>(
    referenceLayout
      ? (caseSeed && typeof caseSeed.params.siderealAyanamsa === "string" && ASTRO_SIDEREAL_AYANAMSA_OPTIONS.some(item => item.value === caseSeed.params.siderealAyanamsa) ? caseSeed.params.siderealAyanamsa : savedSettings.ayanamsa)
      : "lahiri",
  );
  const [customAyanamsa, setCustomAyanamsa] = useState(() => initialCustomAyanamsa(caseSeed?.params ?? chartParamsRec, Boolean(caseSeed)));
  const [step, setStep] = useState<AstroCivilStep>("4m");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [caseOpen, setCaseOpen] = useState(false);
  const [caseName, setCaseName] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);
  const [caseMessage, setCaseMessage] = useState("");
  const [caseError, setCaseError] = useState("");
  const [cityName, setCityName] = useState(() => textOf(chartParamsRec?.cityName || chartParamsRec?.place));
  const chartSequence = useRef(0);
  const [globalRevision, setGlobalRevision] = useState(0);

  useEffect(() => {
    let mounted = true;
    const changed = (event: Event) => {
      const update = () => { if (mounted) setGlobalRevision(value => value + 1); };
      if ((event as CustomEvent<{ key?: string }>).detail?.key === "*") queueMicrotask(update); else update();
    };
    window.addEventListener(CLASSICAL_GLOBALS_EVENT, changed);
    window.addEventListener(DIVINATION_JUDGE_EVENT, changed);
    return () => { mounted = false; window.removeEventListener(CLASSICAL_GLOBALS_EVENT, changed); window.removeEventListener(DIVINATION_JUDGE_EVENT, changed); };
  }, []);

  const seedExtra = caseSeed?.extra;
  const [topicId, setTopicId] = useState<string>(() =>
    typeof seedExtra?.topicId === "string" && (ELECTION_TOPICS as ElectionTopicItem[]).some(item => item.value === seedExtra.topicId) ? seedExtra.topicId : "marriage");
  const [westSchool, setWestSchool] = useState<string>(
    referenceLayout ? (typeof seedExtra?.westSchool === "string" && (WEST_SCHOOL_ORDER as string[]).includes(seedExtra.westSchool) ? seedExtra.westSchool : savedSettings.school) : "modern_main",
  );
  const [calibre, setCalibre] = useState<Record<string, unknown>>(referenceLayout ? (caseSeed ? caseSeed.calibre : savedSettings.calibre) : {});
  const [tradeSide, setTradeSide] = useState<string>(() => typeof seedExtra?.tradeSide === "string" && ["buy", "sell"].includes(seedExtra.tradeSide) ? seedExtra.tradeSide : "");
  const [talismanStar, setTalismanStar] = useState<string>(() => typeof seedExtra?.talismanStar === "string" && STAR_CN[seedExtra.talismanStar] ? seedExtra.talismanStar : "");
  const [surgeryPart, setSurgeryPart] = useState<string>(() => typeof seedExtra?.surgeryPart === "string" && (SIGN_ORDER as string[]).includes(seedExtra.surgeryPart) ? seedExtra.surgeryPart : "");
  const [surgeryPartOpposite, setSurgeryPartOpposite] = useState<boolean>(() => seedExtra?.surgeryPartOpposite === true);
  const [crisisDate, setCrisisDate] = useState<string>(() => typeof seedExtra?.crisisDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(seedExtra.crisisDate) ? seedExtra.crisisDate : "");
  const [crisisMoonLon, setCrisisMoonLon] = useState<number | null>(null);
  const [crisisLoading, setCrisisLoading] = useState<boolean>(false);
  const [tab, setTab] = useState<string>("overall");
  const [refTab, setRefTab] = useState<string>("thema");
  const [refOpen, setRefOpen] = useState<boolean>(false);
  const [fetched, setFetched] = useState<ElectionChartResult | null>(() => caseSeed?.result || null);
  const [fetchedMoment, setFetchedMoment] = useState<string>(() => caseSeed ? momentKey(caseSeed.date, caseSeed.time) || "" : "");
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [elecDate, setElecDate] = useState<string>(initialNow.date);
  const [elecTime, setElecTime] = useState<string>(initialNow.time);
  const [elecZone, setElecZone] = useState<string>("");
  const [elecLon, setElecLon] = useState<string>("");
  const [elecLat, setElecLat] = useState<string>("");

  const propResult = useMemo(() => electionResultOf(chart), [chart]);
  const hostParams = useMemo<Record<string, unknown>>(
    () => ({ ...(chartParamsRec || {}), ...(asRecord(propResult?.params) || {}) }),
    [chartParamsRec, propResult],
  );
  const defaultBirth = useMemo(() => {
    const birth = String(hostParams.birth || "").trim().split(/[ T]/);
    return {
      date: normalizeDateText(textOf(dateStr) || textOf(hostParams.date) || textOf(birth[0])),
      time: normalizeTimeText(textOf(timeStr) || textOf(hostParams.time) || textOf(birth[1])),
    };
  }, [dateStr, hostParams, timeStr]);

  const effectiveDate = referenceLayout ? elecDate : elecDate || defaultBirth.date;
  const effectiveTime = referenceLayout ? elecTime : elecTime || defaultBirth.time || "12:00:00";
  const effectiveZone = elecZone || textOf(zone) || textOf(hostParams.zone);
  const effectiveLon = elecLon || (lon !== undefined && lon !== null ? String(lon) : textOf(hostParams.lon ?? hostParams.longitude ?? hostParams.gpsLon));
  const effectiveLat = elecLat || (lat !== undefined && lat !== null ? String(lat) : textOf(hostParams.lat ?? hostParams.latitude ?? hostParams.gpsLat));
  const schoolsMap = WEST_SCHOOLS as Record<string, ElectionSchoolConfig>;
  const school = schoolsMap[westSchool] || schoolsMap.modern_main;

  const geo = useMemo<ElectionGeo>(() => ({
    zone: effectiveZone, lat: effectiveLat, lon: effectiveLon,
    gpsLat: referenceLayout ? effectiveLat : (hostParams.gpsLat as string | number | undefined) ?? effectiveLat,
    gpsLon: referenceLayout ? effectiveLon : (hostParams.gpsLon as string | number | undefined) ?? effectiveLon,
    hsys: referenceLayout ? houseSystem : school.hsys ?? 0,
    zodiacal: referenceLayout ? zodiacal : 0,
    siderealAyanamsa: referenceLayout ? (zodiacal ? ayanamsa : "") : textOf(hostParams.siderealAyanamsa),
    tradition: 1, ...customAyanamsa, ...(referenceLayout ? { backendOverrides: classical.backendOverrides } : {}),
  }), [effectiveZone, effectiveLat, effectiveLon, hostParams.gpsLat, hostParams.gpsLon, hostParams.siderealAyanamsa, school.hsys, referenceLayout, houseSystem, zodiacal, ayanamsa, customAyanamsa, classical.backendOverrides]);
  const overridesKey = JSON.stringify(geo.backendOverrides || {});
  const [fetchedOverridesKey, setFetchedOverridesKey] = useState(overridesKey);
  const observedOverridesKey = useRef(overridesKey);

  const hasGeo = /^[+-]\d{2}:\d{2}$/.test(effectiveZone.trim()) && String(effectiveLat).trim() !== "" && String(effectiveLon).trim() !== "";
  const effectiveMoment = momentKey(effectiveDate, effectiveTime);
  const result = referenceLayout ? (fetchedOverridesKey === overridesKey ? fetched : null) : fetched || propResult;
  const activeMoment = fetchedMoment || effectiveMoment || momentOfResult(result) || "";
  const fetchedStale = Boolean(fetched && (!effectiveMoment || effectiveMoment !== fetchedMoment));

  const loadChartAtMoment = useCallback(async (targetMoment: string, overrideGeo?: ElectionGeo) => {
    const token = ++chartSequence.current;
    setError("");
    const [datePart, timePart] = String(targetMoment || "").trim().split(/[ T]/);
    const key = momentKey(datePart, timePart);
    const requestGeo = overrideGeo || geo;
    if (!key) { setBusy(false); setError("请输入有效的择日日期和时刻。"); return; }
    if (!/^[+-]\d{2}:\d{2}$/.test(String(requestGeo.zone).trim()) || String(requestGeo.lat).trim() === "" || String(requestGeo.lon).trim() === "") {
      setBusy(false); setError("请选择有效的时区和经纬度。"); return;
    }
    setBusy(true);
    try {
      const r = await calculateElectionChartForMoment(datePart, timePart, requestGeo, "择日盘") as ElectionChartResult;
      if (token !== chartSequence.current) return;
      setFetched(r); setFetchedMoment(key);
      setFetchedOverridesKey(JSON.stringify(requestGeo.backendOverrides || {}));
    } catch (reason) {
      if (token !== chartSequence.current) return;
      setError(reason instanceof Error ? reason.message : String(reason));
      setFetched(null); setFetchedMoment("");
    } finally { if (token === chartSequence.current) setBusy(false); }
  }, [geo]);

  useEffect(() => {
    if (referenceLayout && !caseSeed && !fetched) void loadChartAtMoment(momentKey(effectiveDate, effectiveTime) || "");
    else if (referenceLayout) setBusy(false);
    return () => { chartSequence.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (observedOverridesKey.current === overridesKey) return;
    observedOverridesKey.current = overridesKey;
    if (referenceLayout && effectiveMoment) void loadChartAtMoment(effectiveMoment);
  }, [effectiveMoment, loadChartAtMoment, overridesKey, referenceLayout]);

  const changeMoment = useCallback((next: { date: string; time: string }) => {
    setElecDate(next.date); setElecTime(next.time);
    void loadChartAtMoment(`${next.date} ${next.time}`);
  }, [loadChartAtMoment]);
  const shiftMoment = (direction: 1 | -1) => {
    try { changeMoment(shiftAstroCivilTime(effectiveDate, effectiveTime, step, direction)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };
  const fetchChartNow = useCallback(() => {
    if (!effectiveMoment) { setError("请填写有效的择日日期和时刻后再排盘。"); return Promise.resolve(); }
    return loadChartAtMoment(effectiveMoment);
  }, [effectiveMoment, loadChartAtMoment]);

  useEffect(() => {
    let cancelled = false;
    setCrisisMoonLon(null);
    if (!crisisDate || !/^\d{4}-\d{2}-\d{2}$/.test(crisisDate) || !hasGeo) { setCrisisLoading(false); return undefined; }
    setCrisisLoading(true);
    calculateElectionChartForMoment(crisisDate, "12:00:00", geo, "择日盘·病始")
      .then(r => {
        if (cancelled) return;
        const chartObj = asRecord(asRecord(r)?.chart);
        const objs = Array.isArray(chartObj?.objects) ? chartObj.objects : [];
        const moon = objs.map(asRecord).find(o => o?.id === "Moon");
        setCrisisMoonLon(moon && Number.isFinite(Number(moon.lon)) ? Number(moon.lon) : null);
      })
      .catch(() => { if (!cancelled) setCrisisMoonLon(null); })
      .finally(() => { if (!cancelled) setCrisisLoading(false); });
    return () => { cancelled = true; };
  }, [crisisDate, geo, hasGeo]);

  const opts = useMemo(() => ({
    ...(referenceLayout ? (judgeLayerOverrides() as Record<string, unknown>) : {}),
    westSchool, surgeryPart: surgeryPart || null, surgeryPartOpposite,
    electionParams: Object.keys(calibre).length ? calibre : null,
    tradeSide: tradeSide || "", talismanStar: talismanStar || null,
    crisisBase: crisisDate && crisisMoonLon !== null ? { date: crisisDate, moonLon: crisisMoonLon } : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [westSchool, surgeryPart, surgeryPartOpposite, calibre, tradeSide, talismanStar, crisisDate, crisisMoonLon, referenceLayout, globalRevision]);

  const natalPicker = useElectionNatalPicker(chartRec, geo);
  const natalResult = referenceLayout ? natalPicker.selectedNatal?.result || null : propResult;
  const natalParams = useMemo(() => natalParamsOf(natalResult, {
    ...(referenceLayout ? natalPicker.selectedNatal?.params || {} : hostParams),
    ...(!referenceLayout && hasGeo ? { zone: effectiveZone, lat: effectiveLat, lon: effectiveLon } : {}),
  }) as unknown as Record<string, unknown> | null, [natalResult, hostParams, hasGeo, effectiveZone, effectiveLat, effectiveLon, referenceLayout, natalPicker.selectedNatal]);

  const integrations = useElectionIntegrations({
    referenceLayout, natalResult, natalParams, activeMoment, effectiveMoment, hasGeo, geo,
    westSchool, calibre, topicId, opts, setElecDate, setElecTime, loadChartAtMoment,
  });

  const natalMoment = momentOfResult(natalResult);
  const judgedMoment = momentOfResult(result);
  const natalZone = textOf(asRecord(natalResult?.params)?.zone);
  const judgedZone = textOf(asRecord(result?.params)?.zone);
  const sameAsNatal = !referenceLayout && Boolean(natalMoment && judgedMoment && natalMoment === judgedMoment && (!natalZone || !judgedZone || natalZone === judgedZone));
  const natalFacts = useMemo(() => (natalResult ? buildFacts(natalResult) : null), [natalResult]);

  const judgement = useMemo<ElectionJudgment | { __error: string } | null>(() => {
    if (!result) return null;
    try { return runElection(result, topicId, sameAsNatal ? null : natalFacts, integrations.mundaneData?.set || null, opts) as ElectionJudgment; }
    catch (e) { return { __error: e instanceof Error ? e.message : String(e) }; }
  }, [result, topicId, opts, natalFacts, sameAsNatal, integrations.mundaneData]);

  const j = judgement && !("__error" in judgement && judgement.__error) ? (judgement as ElectionJudgment) : null;
  const engineError = judgement && "__error" in judgement && judgement.__error ? judgement.__error : "";

  useEffect(() => {
    if (!j || !active) return undefined;
    const missing = missingElectionReadings(result);
    const snapshotExtra = { returnSet: integrations.returns, pdHits: integrations.pdHits };
    const moduleText = buildElectionSnapshot(j, snapshotExtra);
    if (moduleText) saveMiscSnapshot("election", moduleText, { tab: "judgment", topic: j.topic?.cn, builder: "buildElectionSnapshot" });
    return registerAiSnapshot("election.judgment", () => {
      const text = buildElectionSnapshot(j, snapshotExtra);
      if (!text) return null;
      const lines = [text];
      if (missing.length) lines.push("", `[判读说明]\n本盘未附${missing.join("、")}等资料，相关判读可能不完整。`);
      return { id: "election.judgment", title: `择日盘判定（${j.topic.cn}）`, text: lines.join("\n") };
    });
  }, [j, result, integrations.returns, integrations.pdHits, active]);

  const missingSavedCustom = Boolean(caseSeed && isSiderealZodiacal(caseSeed.params.zodiacal) && caseSeed.params.siderealAyanamsa === "user" && !customAyanamsa);
  const canSaveCase = Boolean(result && j && !busy && !missingSavedCustom && !fetchedStale && effectiveMoment && hasGeo && (!referenceLayout || fetchedOverridesKey === overridesKey) && coordinateValue(effectiveLat, "lat") !== null && coordinateValue(effectiveLon, "lon") !== null);

  const saveCase = async () => {
    if (!canSaveCase || caseBusy || !result || !j) return;
    setCaseBusy(true); setCaseError(""); setCaseMessage("");
    try {
      await saveElectionCaseRecord({
        result, judgment: j, caseName, caseNotes, effectiveDate, effectiveTime, effectiveZone,
        effectiveLat, effectiveLon, houseSystem, zodiacal, ayanamsa, customAyanamsa, cityName,
        classicalCaseValues: classical.caseValues, topicId, westSchool, calibre, tradeSide,
        talismanStar, surgeryPart, surgeryPartOpposite, crisisDate, returns: integrations.returns, pdHits: integrations.pdHits,
      });
      setCaseOpen(false); setCaseMessage("事件盘已保存到本地档案。");
    } catch (reason) { setCaseError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setCaseBusy(false); }
  };

  const topicMap = TOPIC_MASTER as Record<string, { cn?: string; topic_id?: string }>;
  const topic = topicMap[topicId] || topicMap.marriage;
  const natalNotes: ElectionNote[] = j?.natal?.available && Array.isArray(j.natal.notes) ? j.natal.notes : [];
  const transitNotes = natalNotes.filter(n => n.kind !== "timelord");
  const timelordNotes = natalNotes.filter(n => n.kind === "timelord");
  const returnNotes: ElectionNote[] = integrations.returns
    ? [...(integrations.returns.solar ? (judgeReturnFacts("日返", integrations.returns.solar) as ElectionNote[]) : []), ...(integrations.returns.lunar ? (judgeReturnFacts("月返", integrations.returns.lunar) as ElectionNote[]) : [])]
    : [];

  const settingsContent = (
    <ElectionSettingsPanel
      referenceLayout={referenceLayout} controlsId={controlsId} phone={phone}
      effectiveDate={effectiveDate} effectiveTime={effectiveTime} effectiveZone={effectiveZone}
      effectiveLon={effectiveLon} effectiveLat={effectiveLat} cityName={cityName}
      step={step} onStepChange={setStep} onShiftMoment={shiftMoment}
      onNow={() => { try { changeMoment(chartZoneCurrentCivil(new Date(), effectiveZone)); } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } }}
      onFetchChartNow={() => { void fetchChartNow(); }}
      onCommitMoment={next => { setElecDate(next.date); setElecTime(next.time); setElecZone(next.zone); void loadChartAtMoment(`${next.date} ${next.time}`, { ...geo, zone: next.zone }); }}
      onOpenPicker={() => setPickerOpen(true)} westSchool={westSchool}
      onChangeSchool={id => {
        setWestSchool(id);
        if (referenceLayout) {
          const nextHouse = schoolsMap[id]?.hsys;
          saveElectionSettings(nextHouse == null ? { westSchool: id } : { westSchool: id, hsys: nextHouse });
          if (nextHouse != null && nextHouse !== houseSystem) { setHouseSystem(nextHouse); if (effectiveMoment) void loadChartAtMoment(effectiveMoment, { ...geo, hsys: nextHouse }); }
        }
      }}
      calibre={calibre}
      onChangeCalibre={(key, value) => {
        const spec = (ELECTION_PARAM_SPEC as ElectionParamSpecItem[]).find(item => item.key === key);
        const next = { ...calibre }; const choice = spec?.options.find(item => String(item.value) === value);
        if (choice) next[key] = choice.value; else delete next[key];
        setCalibre(next);
        const persisted = { ...next }; delete persisted.querentGender;
        saveElectionSettings({ electionParams: persisted });
      }}
      onResetCalibre={() => { setCalibre({}); saveElectionSettings({ electionParams: {} }); }}
      topicId={topicId} onTopicChange={setTopicId} tradeSide={tradeSide} onTradeSideChange={setTradeSide}
      talismanStar={talismanStar} onTalismanStarChange={setTalismanStar} surgeryPart={surgeryPart} onSurgeryPartChange={setSurgeryPart}
      surgeryPartOpposite={surgeryPartOpposite} onSurgeryPartOppositeChange={setSurgeryPartOpposite}
      crisisDate={crisisDate} onCrisisDateChange={setCrisisDate} crisisLoading={crisisLoading} crisisMoonLon={crisisMoonLon}
      scanState={integrations.scanState} hasGeo={hasGeo} effectiveMoment={effectiveMoment} hasJudgment={Boolean(j)}
      onRunScan={mode => { void integrations.runScanNow(mode); if (phone) setMobilePanel("details"); }}
      selectedNatal={natalPicker.selectedNatal} onClearNatal={natalPicker.clearNatal}
      onOpenNatalPicker={() => void natalPicker.openNatalPicker()} mundaneBusy={integrations.mundaneBusy}
      hasMundaneData={Boolean(integrations.mundaneData)} mundaneError={integrations.mundaneError}
      onFetchMundane={() => void integrations.fetchMundaneNow()} refOpen={refOpen}
      onToggleRef={() => { setRefOpen(value => !value); if (referenceLayout && phone && !refOpen) setMobilePanel("details"); }}
      zodiacal={zodiacal} ayanamsa={ayanamsa}
      onChangeZodiac={value => {
        const nextZodiac = value === "tropical" ? 0 : 1; const nextAyanamsa = nextZodiac ? value.slice(9) : ayanamsa;
        setZodiacal(nextZodiac); setAyanamsa(nextAyanamsa); saveElectionSettings({ zodiacal: nextZodiac, siderealAyanamsa: nextAyanamsa });
        if (effectiveMoment) void loadChartAtMoment(effectiveMoment, { ...geo, zodiacal: nextZodiac, siderealAyanamsa: nextZodiac ? nextAyanamsa : "" });
      }}
      houseSystem={houseSystem}
      onChangeHouseSystem={next => { setHouseSystem(next); saveElectionSettings({ hsys: next }); if (effectiveMoment) void loadChartAtMoment(effectiveMoment, { ...geo, hsys: next }); }}
      ringStyle={wheelSettings.ringStyle} wheelArt={wheelArt} customAyanamsa={customAyanamsa}
      onApplyCustomAyanamsa={next => { setCustomAyanamsa(next); if (effectiveMoment) void loadChartAtMoment(effectiveMoment, { ...geo, ...next }); }}
      canSaveCase={canSaveCase} onOpenCaseModal={() => { setCaseName(`择日 ${effectiveDate} ${effectiveTime}`); setCaseNotes(""); setCaseError(""); setCaseMessage(""); setCaseOpen(true); }}
      onOpenGlossary={() => setGlossaryOpen(true)} fetchedStale={fetchedStale} fetchedMoment={fetchedMoment}
      hasFetched={Boolean(fetched)} hasResult={Boolean(result)} busy={busy} missingSavedCustom={missingSavedCustom}
      error={error} engineError={engineError} glossaryOpen={glossaryOpen} onCloseGlossary={() => setGlossaryOpen(false)}
      pickerOpen={pickerOpen} onCancelPicker={() => setPickerOpen(false)}
      onConfirmPicker={location => {
        const nextZone = location.zone || effectiveZone, nextLat = String(location.latitude), nextLon = String(location.longitude);
        setElecZone(nextZone); setElecLat(nextLat); setElecLon(nextLon); setCityName(location.fullName || location.city || ""); setPickerOpen(false);
        if (effectiveMoment) void loadChartAtMoment(effectiveMoment, { ...geo, zone: nextZone, lat: nextLat, lon: nextLon, gpsLat: nextLat, gpsLon: nextLon });
      }}
      caseOpen={caseOpen} caseBusy={caseBusy} caseName={caseName} caseNotes={caseNotes} caseError={caseError}
      onCloseCaseModal={() => { if (!caseBusy) setCaseOpen(false); }} onCaseNameChange={setCaseName}
      onCaseNotesChange={setCaseNotes} onSaveCase={() => void saveCase()} natalPickerOpen={natalPicker.natalPickerOpen}
      natalLoading={natalPicker.natalLoading} natalOptions={natalPicker.natalOptions} natalError={natalPicker.natalError}
      showCurrentNatalOption={Boolean(propResult && !caseSeed)} currentChartName={typeof chartRec?.name === "string" && chartRec.name ? chartRec.name : "本命"}
      onCloseNatalPicker={natalPicker.closeNatalPicker} onSelectNatal={id => void natalPicker.selectNatal(id)}
      onLegacyDateChange={setElecDate} onLegacyTimeChange={setElecTime} onLegacyZoneChange={setElecZone}
      onLegacyLonChange={setElecLon} onLegacyLatChange={setElecLat}
      onLegacyCalibreField={(key, value) => setCalibre({ ...calibre, [key]: value || undefined })}
    />
  );

  const details = (
    <div className={referenceLayout ? `election-reference-judgment ${electionStyles.judgment}` : undefined} aria-label={referenceLayout ? "择日判读" : undefined}>
      {refOpen ? <>
        {phone && referenceLayout && <Button className={`election-mobile-close-reference ${electionStyles.closeReference}`} onClick={() => setRefOpen(false)} variant="outline" type="button">关闭表格速查</Button>}
        <ReferenceTables tab={refTab} setTab={setRefTab} compact={phone && referenceLayout} />
      </> : null}
      {j ? (
        <ElectionJudgmentView
          j={j} tab={tab} setTab={setTab} referenceLayout={referenceLayout} topicFallbackId={topic?.topic_id}
          sameAsNatal={sameAsNatal} judgedMoment={judgedMoment} natalResult={natalResult}
          natalParams={natalParams} activeMoment={activeMoment} effectiveMoment={effectiveMoment} hasGeo={hasGeo}
          transitNotes={transitNotes} timelordNotes={timelordNotes}
          returns={integrations.returns} returnsBusy={integrations.returnsBusy} returnsError={integrations.returnsError} returnNotes={returnNotes}
          onFetchReturns={() => { void integrations.fetchReturnsNow(); }}
          pdHits={integrations.pdHits} pdBusy={integrations.pdBusy} pdError={integrations.pdError}
          onFetchPd={() => { void integrations.fetchPdNow(); }}
          mundaneData={integrations.mundaneData} mundaneBusy={integrations.mundaneBusy} mundaneError={integrations.mundaneError}
          onFetchMundane={() => { void integrations.fetchMundaneNow(); }}
          scanState={integrations.scanState} onRunScan={mode => { void integrations.runScanNow(mode); }}
          onCancelScan={integrations.cancelScan} onApplyScanCandidate={integrations.applyScanCandidate}
        />
      ) : null}
    </div>
  );

  return (
    <ElectionWorkbenchFrame
      referenceLayout={referenceLayout} parentVisible={parentVisible} active={active} phone={phone}
      result={result} judgment={j}
      schoolLabel={j?.westSchool?.cn || schoolsMap[westSchool]?.cn || westSchool}
      topicLabel={j?.topic?.cn || topic?.cn || "择日"}
      returns={integrations.returns} pdHits={integrations.pdHits}
      effectiveDate={effectiveDate} effectiveTime={effectiveTime} effectiveZone={effectiveZone}
      fetchedStale={fetchedStale} busy={busy} missingSavedCustom={missingSavedCustom}
      error={error} engineError={engineError} caseMessage={caseMessage}
      wheelSettings={wheelSettings as unknown as Record<string, unknown>} wheelArt={wheelArt}
      mobilePanel={mobilePanel} settingsContent={settingsContent} details={details}
      onClearCaseMessage={() => setCaseMessage("")} onChangeMoment={changeMoment}
      onError={setError} onSetMobilePanel={setMobilePanel}
    />
  );
}
