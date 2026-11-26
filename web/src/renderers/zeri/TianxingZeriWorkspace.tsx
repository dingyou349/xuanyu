import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { CivilTimeStepper } from "@/components/time/CivilTimeControls";
import { Button } from "@/components/ui/button";
import { useEffect, useMemo, useRef, useState } from "react";
import { CityPickerModal } from "../../components/CityPickerModal";
import { XQInput, XQModal, XQSelect, XQTextArea, XQToastNotice } from "../../components/xq-ui";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { archiveRepository } from "../../archive/repository";
import { calculateTianxingSelectedChart, momentKey, type ElectionGeo } from "../../platform/election/electionNative";
import { freezeZeriSavedSearch, loadZeriCaseSearch, zeriCaseSubtab, type ZeriSavedSearchCapture } from "../../platform/zeri/zeriCase";
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from "../../platform/yizhangjing/dayBoundary.js";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS } from "../astroSettings/astroOriginalSettingsOptions";
import { shiftAstroCivilTime, type AstroCivilStep } from "../astroSettings/astroCivilStep";
import { useWheelArt, writeRingStyle, writeWheelArt, WHEEL_ART_OPTIONS } from "../astroSettings/wheelArtStore";
import { CustomAyanamsaFields, initialCustomAyanamsa } from "../horary/CustomAyanamsaFields";
import { DivinationGlossary } from "../horary/DivinationGlossary";
import { DivinationTimeField } from "../horary/DivinationTimeField";
import { divinationCaseValues, useDivinationClassical } from "../horary/useDivinationClassical";
import { AstroInfoDeck } from "../AstroInfoDeck";
import { ReferenceSingleWheel } from "../relative/ReferenceSingleWheel";
import { useRelativeWheelSettings } from "../relative/useRelativeWheelSettings";
import { TianxingZeriPanel } from "./TianxingZeriPanel";
import { defaultZeriSearchRange } from "./ZeriScanWorkbench";
import { defaultTreeFor, ZERI_CONDITION_REGISTRIES } from "./zeriRegistries";
import { zeriGeoFromChart, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import "./TianxingZeriWorkspace.css";

type Moment = { date: string; time: string; zone: string; lat: string; lon: string; pos: string };
type Settings = { hsys: number; zodiacal: number; siderealAyanamsa: string };
const SETTINGS_KEY = "horosa.zeri.tianxing.settings.v1";

function readSettings(): Settings {
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    const hsys = ASTRO_FULL_HOUSE_SYSTEMS.some(item => item.value === Number(stored.hsys)) ? Number(stored.hsys) : 0;
    const zodiacal = Number(stored.zodiacal) === 1 ? 1 : 0;
    const siderealAyanamsa = ASTRO_SIDEREAL_AYANAMSA_OPTIONS.some(item => item.value === stored.siderealAyanamsa) ? stored.siderealAyanamsa : "lahiri";
    return { hsys, zodiacal, siderealAyanamsa };
  } catch { return { hsys: 0, zodiacal: 0, siderealAyanamsa: "lahiri" }; }
}

function initialMoment(chart: any, zone?: string): Moment {
  const geo = zeriGeoFromChart(chart);
  const effectiveZone = String(zone || chart?.params?.zone || "+08:00");
  if (isTianxingCase(chart) && momentKey(chart.params?.date, chart.params?.time)) {
    return { date: chart.params.date, time: chart.params.time, zone: effectiveZone, ...geo };
  }
  let now = { date: "", time: "" };
  try { now = chartZoneCurrentCivil(new Date(), effectiveZone); } catch { /* The invalid zone is reported below. */ }
  return { ...now, zone: effectiveZone, ...geo };
}

function isTianxingCase(chart: any): boolean {
  return zeriCaseSubtab(chart) === "tianxing";
}

/** Independent event chart; search results feed this same time and location. */
export function TianxingZeriWorkspace({ chart, zone }: ZeriPanelProps) {
  const [moment, setMoment] = useState(() => initialMoment(chart, zone));
  const [caseSeed] = useState(() => isTianxingCase(chart) && Array.isArray(chart?.result?.chart?.objects) ? chart : null);
  const [settings, setSettings] = useState<Settings>(() => caseSeed ? {
    hsys: Number(caseSeed.params.hsys ?? 0), zodiacal: Number(caseSeed.params.zodiacal ?? 0),
    siderealAyanamsa: String(caseSeed.params.siderealAyanamsa || "lahiri"),
  } : readSettings());
  const [customAyanamsa, setCustomAyanamsa] = useState(() => initialCustomAyanamsa(chart?.params, Boolean(caseSeed)));
  const [step, setStep] = useState<AstroCivilStep>("4m");
  const [revision, setRevision] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchVisited, setSearchVisited] = useState(false);
  const [initialSearch] = useState(() => loadZeriCaseSearch(caseSeed, "tianxing"));
  const savedSearch = useRef<ZeriSavedSearchCapture | null>(initialSearch && { search: initialSearch });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [caseOpen, setCaseOpen] = useState(false);
  const [caseName, setCaseName] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);
  const [caseMessage, setCaseMessage] = useState("");
  const [caseError, setCaseError] = useState("");
  const [inputError, setInputError] = useState("");
  const [state, setState] = useState<{ key: string; result?: any; error?: string } | null>(null);
  const wheelSettings = useRelativeWheelSettings();
  const wheelArt = useWheelArt();
  const classical = useDivinationClassical(caseSeed?.params);
  const [frozenClassical, setFrozenClassical] = useState<Record<string, unknown> | null>(null);
  const globalClassicalKey = JSON.stringify(classical.backendOverrides);
  const previousGlobalClassicalKey = useRef(globalClassicalKey);
  useEffect(() => {
    if (previousGlobalClassicalKey.current !== globalClassicalKey) {
      previousGlobalClassicalKey.current = globalClassicalKey;
      setFrozenClassical(null);
    }
  }, [globalClassicalKey]);
  const after23NewDay = caseSeed?.params.after23NewDay ?? caseSeed?.params.options?.after23NewDay ?? defaultAfter23NewDay();
  const lateZiHourUseNextDay = caseSeed?.params.lateZiHourUseNextDay ?? caseSeed?.params.options?.lateZiHourUseNextDay ?? defaultLateZiHourUseNextDay();
  const geo = useMemo<ElectionGeo>(() => ({
    zone: moment.zone, lat: moment.lat, lon: moment.lon, gpsLat: moment.lat, gpsLon: moment.lon,
    hsys: settings.hsys, zodiacal: settings.zodiacal,
    siderealAyanamsa: settings.zodiacal ? settings.siderealAyanamsa : "",
    backendOverrides: { after23NewDay, lateZiHourUseNextDay, ...(frozenClassical ?? classical.backendOverrides) },
    ...(settings.zodiacal && settings.siderealAyanamsa === "user" && customAyanamsa ? customAyanamsa : {}),
  }), [moment.zone, moment.lat, moment.lon, settings, classical.backendOverrides, frozenClassical, customAyanamsa, after23NewDay, lateZiHourUseNextDay]);
  const requestKey = JSON.stringify([moment.date, moment.time, geo, revision]);
  const savedRequestKey = useRef(requestKey);

  useEffect(() => {
    let cancelled = false;
    if (caseSeed && requestKey === savedRequestKey.current) {
      setState({ key: requestKey, result: caseSeed.result });
      return () => { cancelled = true; };
    }
    const lat = moment.lat.trim(), lon = moment.lon.trim();
    if (!momentKey(moment.date, moment.time) || !moment.zone || !lat || !lon ||
      !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon)) || Math.abs(Number(lat)) > 90 || Math.abs(Number(lon)) > 180) {
      setState({ key: requestKey, error: "请选择有效的时间、时区和经纬度。" });
      return () => { cancelled = true; };
    }
    try { chartZoneCurrentCivil(new Date(), moment.zone); }
    catch (error) {
      setState({ key: requestKey, error: error instanceof Error ? error.message : String(error) });
      return () => { cancelled = true; };
    }
    calculateTianxingSelectedChart(moment.date, moment.time, geo)
      .then(result => { if (!cancelled) setState({ key: requestKey, result }); })
      .catch(error => { if (!cancelled) setState({ key: requestKey, error: error instanceof Error ? error.message : String(error) }); });
    return () => { cancelled = true; };
    // The key contains every value sent to the backend.
  }, [requestKey]);

  const current = state?.key === requestKey ? state : null;
  const chartData = current?.result ? {
    kind: "astrology", name: "天星择日", params: { ...current.result.params, date: moment.date, time: moment.time, zone: moment.zone, latitude: moment.lat, longitude: moment.lon, cityName: moment.pos },
    result: { ...current.result, params: { ...current.result.params, name: "天星择日", pos: moment.pos } },
  } : null;
  const applySettings = (patch: Partial<Settings>) => {
    setSettings(previous => {
      const next = { ...previous, ...patch };
      try {
        const previousStored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
        localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...previousStored, ...next }));
      } catch { /* The session still retains the selected values. */ }
      return next;
    });
  };
  const useNow = () => {
    try { setMoment(previous => ({ ...previous, ...chartZoneCurrentCivil(new Date(), previous.zone) })); setInputError(""); }
    catch (error) { setInputError(error instanceof Error ? error.message : String(error)); }
  };
  const shift = (direction: 1 | -1) => {
    try { setMoment(previous => ({ ...previous, ...shiftAstroCivilTime(previous.date, previous.time, step, direction) })); setInputError(""); }
    catch (error) { setInputError(error instanceof Error ? error.message : String(error)); }
  };
  const adopt = (payload: ZeriAdoptPayload, options: Record<string, unknown>) => {
    const hsys = Number(options.hsys), zodiacal = Number(options.zodiacal);
    applySettings({ ...(ASTRO_FULL_HOUSE_SYSTEMS.some(item => item.value === hsys) ? { hsys } : {}),
      ...(zodiacal === 0 || zodiacal === 1 ? { zodiacal } : {}),
      ...(typeof options.siderealAyanamsa === "string" && options.siderealAyanamsa ? { siderealAyanamsa: options.siderealAyanamsa } : {}) });
    const { hsys: _house, zodiacal: _zodiac, siderealAyanamsa: _ayan, userAyanT0, userAyanDeg, ...overrides } = options;
    setFrozenClassical(overrides);
    if (Number.isFinite(Number(userAyanT0)) && Number.isFinite(Number(userAyanDeg)) && Number(userAyanT0) > 0) {
      setCustomAyanamsa({ userAyanT0: Number(userAyanT0), userAyanDeg: Number(userAyanDeg) });
    }
    setMoment(previous => ({ ...previous, date: payload.dateStr, time: payload.timeStr, zone: payload.zone,
      lat: payload.latitude === undefined ? previous.lat : String(payload.latitude),
      lon: payload.longitude === undefined ? previous.lon : String(payload.longitude), pos: payload.pos || previous.pos }));
    setSearchOpen(false);
  };
  const saveCase = async () => {
    if (!current?.result || caseBusy) return;
    const name = caseName.trim();
    if (!name) { setCaseError("请输入事件名称。"); return; }
    setCaseBusy(true); setCaseError("");
    try {
      const params = { ...current.result.params, ...divinationCaseValues(frozenClassical ?? classical.backendOverrides), date: moment.date, time: moment.time, zone: moment.zone,
        latitude: Number(moment.lat), longitude: Number(moment.lon), lat: Number(moment.lat), lon: Number(moment.lon),
        hsys: settings.hsys, zodiacal: settings.zodiacal, siderealAyanamsa: settings.zodiacal ? settings.siderealAyanamsa : "",
        ...(settings.zodiacal && settings.siderealAyanamsa === "user" && customAyanamsa ? customAyanamsa : {}),
        after23NewDay: geo.backendOverrides?.after23NewDay, lateZiHourUseNextDay: geo.backendOverrides?.lateZiHourUseNextDay,
        gender: "unknown", ...(moment.pos ? { cityName: moment.pos, pos: moment.pos } : {}) };
      const capture = savedSearch.current;
      const search = (capture?.finish ? await capture.finish() : capture?.search) ?? freezeZeriSavedSearch({
        cfg: defaultZeriSearchRange(moment.date, 31),
        geo: { gpsLat: Number(moment.lat), gpsLon: Number(moment.lon), zone: moment.zone, pos: moment.pos },
        options: scanOptions, tree: defaultTreeFor(ZERI_CONDITION_REGISTRIES.tianxing), results: null, truncated: false,
      });
      await archiveRepository.saveLocal({ kind: "zeri", name, params, result: current.result, coreVersion: "zeri-tianxing-v1", calculatedAt: new Date().toISOString() },
        { recordType: "case", name, notes: caseNotes, settings: { schema: "zeri-tianxing-v1", module: "tianxing", search } });
      setCaseOpen(false); setCaseMessage("事件盘已保存到本地档案。");
    } catch (error) { setCaseError(error instanceof Error ? error.message : String(error)); }
    finally { setCaseBusy(false); }
  };
  const placeholder = current?.error ? <ResultFeedback  error={<>{current.error}</>} /> : <ResultFeedback  status={<>正在计算天星盘…</>} />;
  const scanOptions = { hsys: settings.hsys, zodiacal: settings.zodiacal,
    siderealAyanamsa: settings.zodiacal ? settings.siderealAyanamsa : "", after23NewDay, lateZiHourUseNextDay, ...classical.backendOverrides,
    ...(settings.zodiacal && settings.siderealAyanamsa === "user" && customAyanamsa ? customAyanamsa : {}) };

  const settingsPanel = <aside data-workbench-settings="" className="tianxing-settings" aria-label="择日搜索设置">
      <h2>择日搜索</h2>
      <details open><summary>时间与地点</summary>
        <div className="tianxing-field"><span>时间</span><DivinationTimeField label="天星" value={moment} step={step} onStepChange={setStep} onShift={shift} onNow={useNow}
          onCommit={next => { setInputError(""); setMoment(previous => ({ ...previous, ...next })); }} /></div>
        <CivilTimeStepper step={step} onStepChange={setStep} onShift={shift} onNow={useNow} onApply={() => setRevision(value => value + 1)} />
        <div className="tianxing-field"><span>地点</span><Button size="sm" onClick={() => setPickerOpen(true)} variant="outline" type="button">{moment.pos || "选择地点"} · {moment.lon || "—"} / {moment.lat || "—"} · {moment.zone}</Button></div>
      </details>
      <details open><summary>征象搜索</summary>
        <Button size="sm" onClick={() => { setSearchVisited(true); setSearchOpen(true); }} variant="outline" type="button">征象搜索</Button>
        <p>在工作台选择时间、地点、盘面和征象条件。</p>
      </details>
      <details open><summary>盘面参数</summary>
        <div className="tianxing-field"><span>黄道</span><XQSelect ariaLabel="天星黄道" value={settings.zodiacal ? `sidereal:${settings.siderealAyanamsa}` : "tropical"}
          onChange={value => applySettings(value === "tropical" ? { zodiacal: 0 } : { zodiacal: 1, siderealAyanamsa: value.slice(9) })}
          options={[{ value: "tropical", label: "回归黄道" }, ...ASTRO_SIDEREAL_AYANAMSA_OPTIONS.map(item => ({ value: `sidereal:${item.value}`, label: `恒星黄道 · ${item.label}` }))]} /></div>
        {settings.zodiacal === 1 && settings.siderealAyanamsa === "user" && <CustomAyanamsaFields label="天星" value={customAyanamsa} onApply={setCustomAyanamsa} />}
        <div className="tianxing-field"><span>宫制</span><XQSelect ariaLabel="天星宫制" value={settings.hsys} onChange={value => applySettings({ hsys: value })} options={ASTRO_FULL_HOUSE_SYSTEMS.map(item => ({ value: item.value, label: item.label }))} /></div>
        <div className="tianxing-field"><span>外环样式</span><XQSelect ariaLabel="天星外环样式" value={wheelSettings.ringStyle} disabled={wheelArt !== "classic"} onChange={writeRingStyle} options={[{ value: "current", label: "清简" }, { value: "original", label: "经典" }]} /></div>
        <div className="tianxing-field"><span>盘面美术</span><XQSelect ariaLabel="天星盘面美术" value={wheelArt} onChange={writeWheelArt} options={WHEEL_ART_OPTIONS.map(item => ({ value: item.value, label: item.label }))} /></div>
        <div className="tianxing-actions"><Button size="sm" onClick={() => setRevision(value => value + 1)} variant="outline" type="button">重算星盘</Button><Button size="sm" onClick={() => setGlossaryOpen(true)} variant="outline" type="button">术语速查</Button>
          <Button size="sm" disabled={!current?.result} onClick={() => { setCaseName(`天星 ${moment.date} ${moment.time}`); setCaseNotes(""); setCaseError(""); setCaseMessage(""); setCaseOpen(true); }} variant="outline" type="button">存为事件盘</Button></div>
        
      </details>
      {inputError && <ResultFeedback  error={<>{inputError}</>} />}
    <CityPickerModal staged isOpen={pickerOpen} resetOnReopen initialCityName={moment.pos} initialLatitude={moment.lat ? Number(moment.lat) : undefined} initialLongitude={moment.lon ? Number(moment.lon) : undefined} initialZone={moment.zone}
      onCancel={() => setPickerOpen(false)} onConfirm={location => { setPickerOpen(false); setMoment(previous => ({ ...previous, lat: String(location.latitude), lon: String(location.longitude), zone: location.zone || previous.zone, pos: location.fullName || location.city })); }} />
    {glossaryOpen && <DivinationGlossary onClose={() => setGlossaryOpen(false)} />}
    <XQModal open={caseOpen} title="存为事件盘" width={420} closable={!caseBusy} onClose={() => { if (!caseBusy) setCaseOpen(false); }} footer={<>
      <Button disabled={caseBusy} onClick={() => setCaseOpen(false)} variant="outline" type="button">取消</Button><Button variant="default" loading={caseBusy} onClick={() => void saveCase()} type="button">保存事件盘</Button>
    </>}>
      <div className="tianxing-field"><label htmlFor="tianxing-case-name">事件名称</label><XQInput id="tianxing-case-name" aria-label="事件名称" value={caseName} maxLength={80} onChange={event => setCaseName(event.target.value)} /></div>
      <div className="tianxing-field"><label htmlFor="tianxing-case-notes">备注</label><XQTextArea id="tianxing-case-notes" aria-label="备注" value={caseNotes} maxLength={20000} onChange={event => setCaseNotes(event.target.value)} /></div>
      <p>{moment.date} {moment.time} · {moment.pos || `${moment.lon} / ${moment.lat}`} · {moment.zone}</p>{caseError && <ResultFeedback  error={<>{caseError}</>} />}
    </XQModal>
    <XQModal open={searchOpen} keepMounted title="天星择日·征象搜索" width="min(1200px, 96vw)" className="tianxing-search-modal" onClose={() => setSearchOpen(false)}>
      {searchVisited && <TianxingZeriPanel compact chart={{ params: { latitude: moment.lat, longitude: moment.lon, cityName: moment.pos } }}
        dateStr={moment.date} timeStr={moment.time} zone={moment.zone} initialScanOptions={scanOptions}
        initialSavedSearch={initialSearch} onSavedSearchChange={capture => { savedSearch.current = capture; }} onPickSearch={adopt} />}
    </XQModal>
    </aside>;
  const stage = <div className="tianxing-wheel"><ReferenceSingleWheel chartData={chartData} settings={wheelSettings} placeholder={placeholder} /></div>;
  const details = <div className="tianxing-inspector">{chartData ? <AstroInfoDeck chartData={chartData} settings={wheelSettings} persistNatalSnapshot={false} referenceTabsOnly /> : placeholder}</div>;

  return <>
    <XQToastNotice message={caseMessage} tone="success" onConsumed={() => setCaseMessage("")} />
    <ResponsiveWorkbench desktopColumns="standard" title="天星择日" className="tianxing-workspace" workspaceLabel="天星择日工作台"
      overlayClassName="tianxing-mobile-overlay" preserveStage settings={settingsPanel} stage={stage} details={details} />

  </>;
}
