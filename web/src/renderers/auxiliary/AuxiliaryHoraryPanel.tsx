import { ResultFeedback } from "@/components/ui/feedback";
import { CivilPlaceField, CivilTimeGroup, CivilTimeStepper } from "@/components/time/CivilTimeControls";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CityPickerModal } from "../../components/CityPickerModal";
import { archiveRepository } from "../../archive/repository";
import { calculateChartNative } from "../../platform/tauriBridge";
import { horaryBackendFields, HORARY_SCHOOLS } from "../../platform/horary/horarySchools.js";
import { TextInput, AppModal, FieldSelect, SidebarSection, TextAreaField, ToastNotice } from "../../components/shared";
import { isHoraryCase } from "../../platform/horary/horaryCase";
import { readHoraryPageSettings, writeHoraryPageSettings } from "../../platform/horary/horaryPageSettings";
import { sphericalMidpoint } from "../../platform/horary/horaryCore.js";
import { buildHoraryOverlay } from "../../platform/horary/horaryOverlayData.js";
import { civilInputMomentWallMs, formatCivilMomentWallMs } from "../../platform/calendar/civilCalendar";
import { normalizeDateText, normalizeTimeText, momentKey } from "../../platform/election/electionNative";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import { shiftAstroCivilTime, type AstroCivilStep } from "../shared/civilTime";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS } from "../astroSettings/astroOriginalSettingsOptions";
import { useWheelArt, writeWheelArt, writeRingStyle, WHEEL_ART_OPTIONS } from "../astroSettings/wheelArtStore";
import { CLASSICAL_GLOBALS_EVENT } from "../astroClassical/classicalChartGlobals.js";
import { divinationBackendOverrides, divinationCaseValues, HORARY_GLOBAL_KEYS, readClassicalValue, stripDivinationClassical, useDivinationClassical } from "../horary/useDivinationClassical";
import { DIVINATION_JUDGE_EVENT } from "../../platform/horary/divinationJudgeGlobals.js";
import { DivinationGlossary } from "../horary/DivinationGlossary";
import { DivinationTimeField } from "../shared/DivinationTimeField";
import { CustomAyanamsaFields, initialCustomAyanamsa } from "../horary/CustomAyanamsaFields";
import { isSiderealZodiacal, validateSiderealAyanamsa } from "../astroSettings/astroCustomAyanamsa";
import { HoraryPanel, type HoraryCaseState } from "../horary/HoraryPanel";
import { AstroWheel } from "../astro/AstroWheel";
import { asRecord, asString, type AstroRecord } from "../astro/astroTypes";
import { useRelativeWheelSettings, toggleRelativeAspectLines } from "../relative/useRelativeWheelSettings";

type Moment = { date: string; time: string; zone: string; latitude: string | number; longitude: string | number };
type HoraryChartEnvelope = AstroRecord & {
  coreVersion?: string;
  params?: AstroRecord;
  result?: AstroRecord & {
    chart?: { objects?: AstroRecord[]; houses?: AstroRecord[] };
    params?: AstroRecord;
  };
  settings?: { extra?: AstroRecord };
};
type RequestState = { key: string; chart?: HoraryChartEnvelope; error?: string };

// A restored case may have explicit school-bound values. Changing the school
// replaces them with the selected school's preset, including explicit zeroes.
const SCHOOL_CLASSICAL_KEYS = ["termsVariant", "geminiBoundEmended", "triplicity", "lotReversal"];
const horarySchools = HORARY_SCHOOLS as Record<string, { backend?: AstroRecord } | undefined>;
function schoolClassicalValues(school: string, saved?: AstroRecord) {
  const preset = horaryBackendFields(school) as AstroRecord;
  const baseline: AstroRecord = { ...preset, geminiBoundEmended: horarySchools[school]?.backend?.geminiBoundEmended ?? 0 };
  return Object.fromEntries(SCHOOL_CLASSICAL_KEYS.map(key => [key, readClassicalValue(saved, key) ?? baseline[key]]));
}

function coordinate(value: unknown, axis: "lat" | "lon"): number | null {
  const text = String(value ?? "").trim();
  const match = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(text);
  let result: number;
  if (match) {
    if (!(axis === "lat" ? /[ns]/i : /[ew]/i).test(match[2]) || Number(match[3]) >= 60 || Number(match[4] || 0) >= 60) return null;
    result = (Number(match[1]) + Number(match[3]) / 60 + Number(match[4] || 0) / 3600) * (/[sw]/i.test(match[2]) ? -1 : 1);
  } else {
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
    result = Number(text);
  }
  return Number.isFinite(result) && Math.abs(result) <= (axis === "lat" ? 90 : 180) ? result : null;
}

function initialMoment(params: AstroRecord): Moment {
  const zone = String(params.zone ?? "");
  let date = "", time = "";
  try { ({ date, time } = chartZoneCurrentCivil(new Date(), zone)); } catch { /* The zone can be entered below. */ }
  const latRaw = params.latitude ?? params.lat;
  const lonRaw = params.longitude ?? params.lon;
  return {
    date,
    time,
    zone,
    latitude: typeof latRaw === "number" || typeof latRaw === "string" ? latRaw : "",
    longitude: typeof lonRaw === "number" || typeof lonRaw === "string" ? lonRaw : "",
  };
}

/** An event chart is independent of the person's natal time. */
export function AuxiliaryHoraryPanel({ params, chart, active = true }: { params: AstroRecord; chart?: unknown; active?: boolean }) {
  const controlId = useId();
  const [savedSettings] = useState(readHoraryPageSettings);
  const [caseSeed] = useState(() => {
    const seedChart = asRecord(chart) as HoraryChartEnvelope;
    const seedBody = asRecord(asRecord(seedChart.result).chart);
    if (!isHoraryCase(chart) || !Array.isArray(seedBody.objects) || !Array.isArray(seedBody.houses)) return null;
    const p = asRecord(seedChart.params);
    const date = normalizeDateText(String(p.date ?? "")), time = normalizeTimeText(String(p.time ?? "")), zone = String(p.zone ?? "");
    const latRaw = p.lat ?? p.latitude, lonRaw = p.lon ?? p.longitude;
    const latitude = typeof latRaw === "number" || typeof latRaw === "string" ? latRaw : "";
    const longitude = typeof lonRaw === "number" || typeof lonRaw === "string" ? lonRaw : "";
    if (!momentKey(date, time) || !zone || coordinate(latitude, "lat") === null || coordinate(longitude, "lon") === null) return null;
    const extra = asRecord(asRecord(seedChart.settings).extra);
    return { chart: seedChart, extra, moment: { date, time, zone, latitude, longitude } as Moment, params: p };
  });
  const [draft, setDraft] = useState(() => caseSeed?.moment || initialMoment(params));
  const [request, setRequest] = useState(() => {
    const seedSchool = asString(caseSeed?.extra.horarySchool);
    const resolvedSchool = caseSeed ? (horarySchools[seedSchool] ? seedSchool : "classical") : savedSettings.horarySchool;
    const seedHsys = typeof caseSeed?.params.hsys === "number" ? caseSeed.params.hsys : Number(caseSeed?.params.hsys);
    const seedAyanamsa = asString(caseSeed?.params.siderealAyanamsa);
    return {
      moment: draft,
      school: resolvedSchool,
      tradition: caseSeed?.params.tradition === 0 || caseSeed?.params.tradition === 1 ? caseSeed.params.tradition
        : Number((horaryBackendFields(resolvedSchool) as AstroRecord).tradition ?? 1),
      hsys: caseSeed ? (ASTRO_FULL_HOUSE_SYSTEMS.some(item => item.value === seedHsys) ? seedHsys : 2)
        : (ASTRO_FULL_HOUSE_SYSTEMS.some(item => item.value === savedSettings.hsys) ? savedSettings.hsys : 2),
      zodiacal: caseSeed ? (isSiderealZodiacal(caseSeed.params.zodiacal) ? 1 : 0) : savedSettings.zodiacal,
      ayanamsa: caseSeed ? (ASTRO_SIDEREAL_AYANAMSA_OPTIONS.some(item => item.value === seedAyanamsa) ? seedAyanamsa : "lahiri")
        : (ASTRO_SIDEREAL_AYANAMSA_OPTIONS.some(item => item.value === savedSettings.siderealAyanamsa) ? savedSettings.siderealAyanamsa : "lahiri"),
      custom: initialCustomAyanamsa(caseSeed?.params ?? params, Boolean(caseSeed)),
      revision: 0,
    };
  });
  const classical = useDivinationClassical(caseSeed?.params ?? params, HORARY_GLOBAL_KEYS);
  const [schoolClassical, setSchoolClassical] = useState(() => schoolClassicalValues(request.school, caseSeed?.params));
  const backendOverrides = useMemo(() => divinationBackendOverrides({ ...classical.values, ...schoolClassical }), [classical.values, schoolClassical]);
  const caseValues = useMemo(() => divinationCaseValues(backendOverrides), [backendOverrides]);
  const key = JSON.stringify([request, backendOverrides]);
  const [state, setState] = useState<RequestState | null>(() => {
    if (!caseSeed) return null;
    const seedResult = asRecord(caseSeed.chart.result);
    return {
      key,
      chart: {
        ...caseSeed.chart,
        result: { ...seedResult, params: { ...stripDivinationClassical(asRecord(seedResult.params)), ...caseSeed.params, ...caseValues } },
      },
    };
  });
  const restoredKey = useRef<string | null>(caseSeed ? key : null);
  const [caseSettings, setCaseSettings] = useState<HoraryCaseState | null>(null);
  const [caseOpen, setCaseOpen] = useState(false);
  const [caseName, setCaseName] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);
  const [caseError, setCaseError] = useState("");
  const [caseMessage, setCaseMessage] = useState("");
  const [nowError, setNowError] = useState("");
  const [step, setStep] = useState<AstroCivilStep>("4m");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [cityName, setCityName] = useState(String(caseSeed?.params.cityName ?? params.cityName ?? params.pos ?? ""));
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const wheelSettings = useRelativeWheelSettings();
  const wheelArt = useWheelArt();
  const [globalRevision, setGlobalRevision] = useState(0);
  useEffect(() => {
    let mounted = true;
    const changed = (event: Event) => {
      const update = () => { if (mounted) setGlobalRevision(value => value + 1); };
      if ((event as CustomEvent).detail?.key === "*") queueMicrotask(update); else update();
    };
    window.addEventListener(CLASSICAL_GLOBALS_EVENT, changed);
    window.addEventListener(DIVINATION_JUDGE_EVENT, changed);
    return () => { mounted = false; window.removeEventListener(CLASSICAL_GLOBALS_EVENT, changed); window.removeEventListener(DIVINATION_JUDGE_EVENT, changed); };
  }, []);

  useEffect(() => {
    if (restoredKey.current === key) return undefined;
    restoredKey.current = null;
    let cancelled = false;
    const { moment } = request;
    const hasValue = (value: unknown) => value !== undefined && value !== null && String(value).trim() !== "";
    const gpsLat = coordinate(moment.latitude, "lat"), gpsLon = coordinate(moment.longitude, "lon");
    if (![moment.date, moment.time, moment.zone, moment.latitude, moment.longitude].every(hasValue) || gpsLat === null || gpsLon === null) {
      setState({ key, error: "请填写卜卦日期、时刻、时区和经纬度。" });
      return () => { cancelled = true; };
    }
    let custom;
    try { custom = validateSiderealAyanamsa(request.zodiacal, request.ayanamsa, request.custom?.userAyanT0, request.custom?.userAyanDeg); }
    catch (reason) { setState({ key, error: reason instanceof Error ? reason.message : String(reason) }); return () => { cancelled = true; }; }
    const time = /^\d{2}:\d{2}$/.test(moment.time) ? `${moment.time}:00` : moment.time;
    const inherited = stripDivinationClassical(caseSeed?.params ?? params);
    const values: AstroRecord = { ...inherited, ...backendOverrides,
      tradition: request.tradition,
      hsys: request.hsys, zodiacal: request.zodiacal, siderealAyanamsa: request.zodiacal ? request.ayanamsa : "",
      date: moment.date, time, zone: moment.zone, gpsLat, gpsLon,
      lat: moment.latitude, lon: moment.longitude, latitude: moment.latitude, longitude: moment.longitude,
      ad: moment.date.startsWith("-") ? -1 : 1 };
    delete values.userAyanT0; delete values.userAyanDeg;
    if (custom) Object.assign(values, custom);
    delete values.cityName;
    delete values.place;
    delete values.birth;
    if (values.options && typeof values.options === "object" && !Array.isArray(values.options)) {
      const nextOptions: AstroRecord = { ...(values.options as AstroRecord) };
      delete nextOptions.birth;
      delete nextOptions.cityName;
      delete nextOptions.place;
      delete nextOptions.userAyanT0; delete nextOptions.userAyanDeg;
      values.options = nextOptions;
    }
    setState(null);
    calculateChartNative<HoraryChartEnvelope>({ kind: "astrology", name: "卜卦盘", fullAstrology: true, params: values })
      .then((nextChart) => {
        if (!cancelled) setState({ key, chart: { ...nextChart,
          params: { ...stripDivinationClassical(nextChart.params), ...caseValues },
          result: { ...nextChart.result, params: { ...stripDivinationClassical(nextChart.result?.params), ...stripDivinationClassical(nextChart.params), ...caseValues } },
        } });
      })
      .catch(error => { if (!cancelled) setState({ key, error: error instanceof Error ? error.message : String(error) }); });
    return () => { cancelled = true; };
  }, [key]);

  const current = state?.key === key ? state : null;
  const missingSavedCustom = Boolean(caseSeed && isSiderealZodiacal(caseSeed.params.zodiacal)
    && caseSeed.params.siderealAyanamsa === "user" && !request.custom);
  const canSaveCase = Boolean(!missingSavedCustom && current?.chart?.result?.chart && caseSettings
    && momentKey(draft.date, draft.time) === momentKey(request.moment.date, request.moment.time)
    && draft.zone === request.moment.zone && String(draft.latitude) === String(request.moment.latitude)
    && String(draft.longitude) === String(request.moment.longitude)
    && coordinate(draft.latitude, "lat") !== null && coordinate(draft.longitude, "lon") !== null);
  const saveCase = async () => {
    if (!canSaveCase || caseBusy || !caseSettings || !current?.chart) return;
    const name = caseName.trim(), latitude = coordinate(draft.latitude, "lat"), longitude = coordinate(draft.longitude, "lon");
    if (!name || [...name].length > 80) { setCaseError("事件名称须为 1 至 80 个字符。"); return; }
    if (latitude === null || longitude === null) { setCaseError("地点经纬度无效。"); return; }
    setCaseBusy(true); setCaseError(""); setCaseMessage("");
    try {
      const eventChart = {
        kind: "germany", name, coreVersion: current.chart.coreVersion || "horary-v1", calculatedAt: new Date().toISOString(),
        params: { ...stripDivinationClassical(current.chart.params), ...caseValues, date: normalizeDateText(draft.date), time: normalizeTimeText(draft.time), zone: draft.zone,
          lat: latitude, lon: longitude, latitude, longitude, gpsLat: latitude, gpsLon: longitude,
          hsys: request.hsys, zodiacal: request.zodiacal, siderealAyanamsa: request.zodiacal ? request.ayanamsa : "", tradition: request.tradition, gender: "unknown",
          ...(cityName ? { cityName } : {}) }, result: current.chart.result,
      };
      await archiveRepository.saveLocal(eventChart, { recordType: "case", name, notes: caseNotes,
        settings: { schema: "divination-horary-v1", module: "horary", extra: caseSettings } });
      setCaseOpen(false); setCaseMessage("事件盘已保存到本地档案。");
    } catch (error) { setCaseError(error instanceof Error ? error.message : String(error)); }
    finally { setCaseBusy(false); }
  };
  const update = (name: keyof Moment, value: string) => { setNowError(""); setDraft(previous => ({ ...previous, [name]: value })); };
  const recalculate = (moment: Moment) => { setNowError(""); setRequest(previous => ({ ...previous, moment, revision: previous.revision + 1 })); };
  const useNow = () => {
    try {
      const next = { ...draft, ...chartZoneCurrentCivil(new Date(), draft.zone) };
      setDraft(next);
      recalculate(next);
    } catch (error) {
      setNowError(error instanceof Error ? error.message : String(error));
    }
  };
  const shiftMoment = (direction: 1 | -1) => {
    try {
      const next = { ...draft, ...shiftAstroCivilTime(draft.date, draft.time, step, direction) };
      setDraft(next); recalculate(next);
    } catch (error) { setNowError(error instanceof Error ? error.message : String(error)); }
  };
  const applyCamp = (settings: HoraryCaseState): string | null => {
    const latitude = coordinate(settings.querentLat, "lat"), longitude = coordinate(settings.querentLon, "lon");
    const querentMs = civilInputMomentWallMs(`${settings.querentDate} ${settings.querentTime}`);
    if (latitude === null || longitude === null || !Number.isFinite(querentMs)) return "请填写有效的问卜者日期、时刻和经纬度。";
    let next: Moment;
    if (settings.castingCamp === "querent") {
      next = { date: normalizeDateText(settings.querentDate), time: normalizeTimeText(settings.querentTime),
        zone: settings.querentZone || draft.zone, latitude, longitude };
      setCityName(settings.querentPlace);
    } else if (settings.castingCamp === "midpoint") {
      const currentMs = civilInputMomentWallMs(`${draft.date} ${draft.time}`);
      const currentLat = coordinate(draft.latitude, "lat"), currentLon = coordinate(draft.longitude, "lon");
      if (!Number.isFinite(currentMs) || currentLat === null || currentLon === null) return "请先填写有效的当前起盘时地。";
      const [date, time] = formatCivilMomentWallMs((currentMs + querentMs) / 2).split(" ");
      const middle = sphericalMidpoint(currentLat, currentLon, latitude, longitude);
      if (!date || !time || !Number.isFinite(middle.lat) || !Number.isFinite(middle.lng)) return "无法计算这两地的时空中点。";
      next = { date, time, zone: draft.zone, latitude: middle.lat, longitude: middle.lng };
      setCityName("时空中点");
    } else return null;
    setDraft(next); recalculate(next); return null;
  };

  const controls = <section aria-label="卜卦时间与地点" className="horary-reference-time-place">
    <div className="horary-reference-time-title">时间与地点</div><div className="horary-reference-inputs">
      <CivilTimeGroup zone={draft.zone} stepper={<CivilTimeStepper label="卜卦" step={step} onStepChange={setStep} onShift={shiftMoment}
        onNow={useNow} nowAriaLabel="此刻起盘" onApply={() => recalculate(draft)} applyAriaLabel="重算卜卦盘" />}>
        <DivinationTimeField label="卜卦" value={{ date: draft.date, time: draft.time, zone: draft.zone }} step={step} onStepChange={setStep} onShift={shiftMoment} onNow={useNow}
          onCommit={value => { const next = { ...draft, ...value }; setDraft(next); recalculate(next); }} />
      </CivilTimeGroup>
      <div className="horary-reference-location">
        <CivilPlaceField cityName={cityName} longitude={draft.longitude} latitude={draft.latitude}
          aria-label="选择地点" onClick={() => setPickerOpen(true)} />
        <details><summary>手动输入时区与经纬度</summary><div className="horary-reference-coordinates">
          <label>时区 <ShadcnInput unstyled aria-label="卜卦时区" value={draft.zone} onChange={e => update("zone", e.target.value)} placeholder="+08:00" /></label>
          <label>纬度 <ShadcnInput unstyled aria-label="卜卦纬度" value={String(draft.latitude)} onChange={e => update("latitude", e.target.value)} /></label>
          <label>经度 <ShadcnInput unstyled aria-label="卜卦经度" value={String(draft.longitude)} onChange={e => update("longitude", e.target.value)} /></label>
        </div></details>
      </div>
    </div>
    {!current && <ResultFeedback  status={<>正在计算卜卦盘…</>} />}
    {nowError && <ResultFeedback  error={<>无法取此刻：{nowError}</>} />}
    {missingSavedCustom && !current?.error && <ResultFeedback  error={<>自定义岁差缺少参考历元或角度；请填写后重新起盘。</>} />}
    {current?.error && <ResultFeedback  error={<>卜卦盘计算失败：{current.error}</>} />}
    <CityPickerModal staged isOpen={pickerOpen} resetOnReopen applySelectedZone timeZoneDate={draft.date} initialCityName={cityName || "当前地点"} initialLatitude={coordinate(draft.latitude, "lat") ?? undefined}
      initialLongitude={coordinate(draft.longitude, "lon") ?? undefined} initialZone={draft.zone} onCancel={() => setPickerOpen(false)} onConfirm={location => {
        const next = { ...draft, latitude: location.latitude, longitude: location.longitude, zone: location.zone || draft.zone };
        setCityName(location.fullName || location.city || ""); setPickerOpen(false); setDraft(next); recalculate(next);
      }} />
  </section>;
  const displayControls = <SidebarSection title="盘面参数" storageKey="divination.chartopts" role="region" aria-label="卜卦盘面参数"><div className="horary-reference-display">
    <div className="horary-reference-display-select"><label htmlFor={`${controlId}-zodiac`}>黄道</label><FieldSelect id={`${controlId}-zodiac`} ariaLabel="卜卦黄道" value={request.zodiacal ? `sidereal:${request.ayanamsa}` : "tropical"}
      options={[{ value: "tropical", label: "回归黄道" }, ...ASTRO_SIDEREAL_AYANAMSA_OPTIONS.map(item => ({ value: `sidereal:${item.value}`, label: `恒星黄道 · ${item.label}` }))]}
      onChange={value => {
        const zodiacal = value === "tropical" ? 0 : 1, ayanamsa = zodiacal ? value.slice(9) : request.ayanamsa;
        writeHoraryPageSettings({ zodiacal, siderealAyanamsa: ayanamsa });
        setRequest(previous => ({ ...previous, zodiacal, ayanamsa, revision: previous.revision + 1 }));
      }} /></div>
    <div className="horary-reference-display-select"><label htmlFor={`${controlId}-houses`}>宫制</label><FieldSelect id={`${controlId}-houses`} ariaLabel="卜卦宫制" value={request.hsys}
      options={ASTRO_FULL_HOUSE_SYSTEMS.map(item => ({ value: item.value, label: item.label }))}
      onChange={hsys => { writeHoraryPageSettings({ hsys }); setRequest(previous => ({ ...previous, hsys, revision: previous.revision + 1 })); }} /></div>
    <div className="horary-reference-display-select"><label htmlFor={`${controlId}-ring`}>外环样式</label><FieldSelect id={`${controlId}-ring`} ariaLabel="卜卦外环样式" value={wheelSettings.ringStyle} disabled={wheelArt !== "classic"}
      options={[{ value: "current", label: "清简" }, { value: "original", label: "经典" }]} onChange={value => writeRingStyle(value === "original" ? "original" : "current")} /></div>
    <div className="horary-reference-display-select"><label htmlFor={`${controlId}-art`}>盘面美术</label><FieldSelect id={`${controlId}-art`} ariaLabel="卜卦盘面美术" value={wheelArt}
      options={WHEEL_ART_OPTIONS.map(item => ({ value: item.value, label: item.label }))} onChange={writeWheelArt} /></div>
    {request.zodiacal === 1 && request.ayanamsa === "user" && <CustomAyanamsaFields label="卜卦" value={request.custom} onApply={next => setRequest(previous => ({ ...previous, custom: next, revision: previous.revision + 1 }))} />}
    <ShadcnButton unstyled type="button" onClick={() => recalculate(draft)}>重算星盘</ShadcnButton>
    <ShadcnButton unstyled type="button" onClick={() => setGlossaryOpen(true)}>术语速查</ShadcnButton>
    <ShadcnButton unstyled type="button" disabled={!canSaveCase} onClick={() => { setCaseName(`卜卦 ${draft.date} ${draft.time}`); setCaseNotes(""); setCaseError(""); setCaseMessage(""); setCaseOpen(true); }}>存为事件盘</ShadcnButton>

    <AppModal open={caseOpen} title="存为事件盘" width={420} closable={!caseBusy} onClose={() => { if (!caseBusy) setCaseOpen(false); }} footer={<>
      <ShadcnButton disabled={caseBusy} onClick={() => setCaseOpen(false)} variant="outline" type="button">取消</ShadcnButton>
      <ShadcnButton variant="default" loading={caseBusy} disabled={!canSaveCase} onClick={() => void saveCase()} type="button">保存事件盘</ShadcnButton>
    </>}><div className="election-modal-content">
      <div style={{ display: "grid", gap: 4 }}><label htmlFor={`${controlId}-case-name`}>事件名称</label><TextInput id={`${controlId}-case-name`} aria-label="事件名称" maxLength={80} value={caseName} onChange={e => setCaseName(e.target.value)} /></div>
      <div style={{ display: "grid", gap: 4 }}><label htmlFor={`${controlId}-case-notes`}>备注</label><TextAreaField id={`${controlId}-case-notes`} aria-label="备注" maxLength={20000} value={caseNotes} onChange={e => setCaseNotes(e.target.value)} /></div>
      <p>{draft.date} {draft.time} · {cityName || `${draft.longitude} / ${draft.latitude}`} · {draft.zone}</p>
      {caseError && <ResultFeedback  error={<>{caseError}</>} />}
    </div></AppModal>
    {glossaryOpen && <DivinationGlossary onClose={() => setGlossaryOpen(false)} />}
  </div></SidebarSection>;
  const body = current?.chart?.result?.chart;
  const bodyHouses = Array.isArray(body?.houses) ? body.houses : [];
  const categoryHouses: Record<string, number> = { wealth: 2, lost: 2, family: 3, message: 3, property: 4, pregnancy: 5, health: 6, marriage: 7, lawsuit: 7, theft: 7, death: 8, travel: 9, career: 10, hope: 11, enemy: 12, lost_animal: 6, trade: 7, father: 4, mother: 10 };
  let targetHouse = caseSettings ? categoryHouses[caseSettings.questionCategory] : undefined;
  if (caseSettings?.horaryOverrides.parentHousesVariant === "modern") {
    if (caseSettings.questionCategory === "father") targetHouse = 10;
    if (caseSettings.questionCategory === "mother") targetHouse = 4;
  }
  const ruler = (house: number | undefined) => asString(bodyHouses.find((h) => h.id === `House${house}`)?.ruler);
  const keyPlanets = caseSettings?.chartFocus ? [...new Set([ruler(1), ruler(targetHouse), "Moon"].filter(Boolean))] : [];
  const horaryOverlay = current?.chart?.result && caseSettings ? buildHoraryOverlay(current.chart.result, caseSettings) : null;
  const wheel = Array.isArray(body?.objects) && body.objects.length && Array.isArray(body?.houses) && body.houses.length
    ? <AstroWheel showToolbar={false} showLegend={false} panZoomEnabled onToggleAspectLines={toggleRelativeAspectLines} chartData={current?.chart} settings={{ ...wheelSettings, wheelStyle: wheelArt, referencePalette: true, keyPlanets, horaryOverlay }} ariaLabel="卜卦星盘" />
    : null;
  const mobileStageControls = <div className="horary-mobile-stage-controls">
    <p>起卦时间：{request.moment.date} {request.moment.time} · {request.moment.zone}</p>
    <ShadcnButton variant="default" onClick={useNow} type="button">此刻起盘</ShadcnButton>
    {!current && <ResultFeedback  status={<>正在计算卜卦盘…</>} />}
    {nowError && <ResultFeedback  error={<>无法取此刻：{nowError}</>} />}
    {missingSavedCustom && !current?.error && <ResultFeedback  error={<>自定义岁差缺少参考历元或角度；请填写后重新起盘。</>} />}
    {current?.error && <ResultFeedback  error={<>卜卦盘计算失败：{current.error}</>} />}
  </div>;
  return <>
    <ToastNotice message={caseMessage} tone="success" onConsumed={() => setCaseMessage("")} />
    <HoraryPanel chart={current?.chart} dateStr={request.moment.date} timeStr={request.moment.time} zone={request.moment.zone}
    initialSchool={request.school} initialCaseState={caseSeed ? caseSeed.extra : savedSettings} onCaseStateChange={setCaseSettings} onApplyCamp={applyCamp} referenceLayout active={active} globalRevision={globalRevision} layerDisabled={wheelArt !== "classic"} termRingEnabled={wheelSettings.showBounds} timeLocationControls={controls} displayControls={displayControls} wheel={wheel} mobileStageControls={mobileStageControls}
    onSchoolChange={school => { const hsys = horaryBackendFields(school).hsys ?? request.hsys; writeHoraryPageSettings({ horarySchool: school, horaryOverrides: {}, hsys });
      setSchoolClassical(schoolClassicalValues(school));
      setRequest(previous => ({ ...previous, school, hsys, tradition: horaryBackendFields(school).tradition ?? previous.tradition, revision: previous.revision + 1 })); }} /></>;
}
