import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { CityPickerModal } from "../../components/CityPickerModal";
import { XQInput, XQModal, XQTextArea, XQToastNotice } from "../../components/xq-ui";
import { BaZiResultSection } from "../../components/result/BaZiResultSection";
import { archiveRepository } from "../../archive/repository";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { buildLocalBaziResult } from "../../platform/zeri/baziLunarLocal.js";
import { zeriCaseSubtab } from "../../platform/zeri/zeriCase";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { buildBaZiNativeRecalculateParams } from "../baziSettings/baziCalculationInput";
import { loadSavedBaZiOpt, type BaZiOpt } from "../baziSettings/baziSettingsConstants";
import { BaziZeriPanel } from "./BaziZeriPanel";
import { ZeriSearchDialog } from "./ZeriSearchDialog";
import { parseZeriTime, zeriGeoFromChart, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import "./TianxingZeriWorkspace.css";

type State = { params: Record<string, any>; result: any | null; error: string };

function calculate(params: Record<string, any>): State {
  try {
    if (!parseCivilInputDate(params.date) || !parseZeriTime(params.time)) throw new Error("请选择有效的日期和时间。");
    if (typeof params.latitude !== "number" || !Number.isFinite(params.latitude) || Math.abs(params.latitude) > 90 ||
        typeof params.longitude !== "number" || !Number.isFinite(params.longitude) || Math.abs(params.longitude) > 180) {
      throw new Error("请选择有效的地点和经纬度。");
    }
    chartZoneCurrentCivil(new Date(), params.zone);
    const result = buildLocalBaziResult({ ...params, lon: params.lonDms || params.lon });
    if (!result?.bazi?.fourColumns) throw new Error("该时刻未能生成完整的八字盘。");
    return { params, result, error: "" };
  } catch (error) {
    return { params, result: null, error: error instanceof Error ? error.message : String(error) };
  }
}

function modeFromBoundaries(after: unknown, late: unknown): NonNullable<BaZiOpt["ziHourMode"]> {
  return Number(after) === 1 ? (Number(late) === 1 ? "zichu" : "zichuToday") : (Number(late) === 1 ? "yezi" : "zizheng");
}

/** The full board and the search use the same event time, location and calculation settings. */
export function BaziZeriWorkspace({ chart, zone }: ZeriPanelProps) {
  const [initial] = useState(() => {
    const saved = zeriCaseSubtab(chart) === "bazizeri";
    const source = chart?.params || {};
    const geo = zeriGeoFromChart(chart);
    const resolvedZone = String(zone || source.zone || "+08:00");
    let current = { date: "", time: "" };
    try { current = chartZoneCurrentCivil(new Date(), resolvedZone); } catch { /* calculate reports invalid zone. */ }
    const opt: BaZiOpt = { ...loadSavedBaZiOpt(), ...(saved && source.options ? source.options : {}) };
    const fields = {
      date: saved ? String(source.date || "") : current.date,
      time: saved ? String(source.time || "") : current.time,
      latitude: geo.lat === "" ? Number.NaN : Number(geo.lat),
      longitude: geo.lon === "" ? Number.NaN : Number(geo.lon),
      zone: resolvedZone, cityName: geo.pos,
    };
    const params = { ...buildBaZiNativeRecalculateParams(source, fields, opt), techniqueScope: "bazizeri" };
    const restored = saved && chart?.result?.bazi?.fourColumns ? { params, result: chart.result, error: "" } : calculate(params);
    return { opt, state: restored };
  });
  const [state, setState] = useState<State>(initial.state);
  const [opt, setOpt] = useState<BaZiOpt>(initial.opt);
  const [style, setStyle] = useState<"fine" | "simple" | "ancient">("simple");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [caseOpen, setCaseOpen] = useState(false);
  const [caseName, setCaseName] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [caseError, setCaseError] = useState("");
  const [caseMessage, setCaseMessage] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);

  const recalculate = (patch: Record<string, any>) => {
    setState(previous => {
      const candidate = calculate({ ...previous.params, ...patch, techniqueScope: "bazizeri" });
      return candidate.result || !previous.result ? candidate : { ...previous, error: candidate.error };
    });
    setCaseMessage("");
  };
  const adopt = (payload: ZeriAdoptPayload, frozen: Record<string, unknown>) => {
    const nextOpt: BaZiOpt = { ...opt,
      ...(frozen.timeAlg !== undefined ? { timeAlg: Number(frozen.timeAlg) } : {}),
      ...(frozen.phaseType !== undefined ? { phaseType: Number(frozen.phaseType) } : {}),
      ...(frozen.godKeyPos === "年" || frozen.godKeyPos === "日" || frozen.godKeyPos === "年日" ? { godKeyPos: frozen.godKeyPos } : {}),
      ...(frozen.tianyiSchool === "ziping" || frozen.tianyiSchool === "xieji" ? { tianyiSchool: frozen.tianyiSchool } : {}),
      ...(frozen.southMonth === "none" || frozen.southMonth === "chong" ? { southMonth: frozen.southMonth } : {}),
      ...(frozen.minggongMethod === "tongxing" || frozen.minggongMethod === "shufa" ? { minggongMethod: frozen.minggongMethod } : {}),
      ...(frozen.fenyeVersion === "common" || frozen.fenyeVersion === "fajue" ? { fenyeVersion: frozen.fenyeVersion } : {}),
      ...(frozen.dayunPrecision === "precise" || frozen.dayunPrecision === "integer" ? { dayunPrecision: frozen.dayunPrecision } : {}),
      ...(frozen.cangVersion === "common" || frozen.cangVersion === "fenye" ? { cangVersion: frozen.cangVersion } : {}),
      ...(frozen.zodiacBoundary === "lichun" || frozen.zodiacBoundary === "lunar" ? { zodiacBoundary: frozen.zodiacBoundary } : {}),
      ...(frozen.gender === 0 || frozen.gender === 1 || frozen.gender === -1 ? { gender: frozen.gender } : {}),
      ...(frozen.after23NewDay !== undefined && frozen.lateZiHourUseNextDay !== undefined ? { ziHourMode: modeFromBoundaries(frozen.after23NewDay, frozen.lateZiHourUseNextDay) } : {}),
    };
    const fields = { date: payload.dateStr, time: payload.timeStr, zone: payload.zone,
      latitude: payload.latitude ?? state.params.latitude, longitude: payload.longitude ?? state.params.longitude,
      cityName: payload.pos || state.params.cityName || "" };
    setOpt(nextOpt);
    recalculate({ ...buildBaZiNativeRecalculateParams(state.params, fields, nextOpt), lonDms: payload.lonDms });
  };
  const saveCase = async () => {
    if (!state.result || caseBusy) return;
    const name = caseName.trim();
    if (!name) { setCaseError("请输入事件名称。"); return; }
    setCaseBusy(true); setCaseError("");
    try {
      const params = JSON.parse(JSON.stringify({ ...state.params, options: { ...state.params.options, ...opt } }));
      const result = JSON.parse(JSON.stringify(state.result));
      await archiveRepository.saveLocal({ kind: "zeri", name, params, result, coreVersion: "zeri-bazi-v1", calculatedAt: new Date().toISOString() },
        { recordType: "case", name, notes: caseNotes, settings: { schema: "zeri-bazi-v1", module: "bazizeri" } });
      setCaseOpen(false); setCaseMessage("事盘已保存到本地档案。");
    } catch (error) { setCaseError(error instanceof Error ? error.message : String(error)); }
    finally { setCaseBusy(false); }
  };
  const controls = <div className="qimen-zeri-sidebar-extra">
    <strong>八字择日</strong>
    <ZeriSearchDialog label="八字择日…" title="八字择日·择时工作台">
      {close => <BaziZeriPanel compact chart={{ params: state.params }} dateStr={state.params.date} timeStr={state.params.time}
        zone={state.params.zone} initialScanOptions={state.params.options} onPickSearch={(payload, options) => {
          adopt(payload, options);
          close();
        }} />}
    </ZeriSearchDialog>
    <Button size="sm" disabled={!state.result} onClick={() => { setCaseName(`八字 ${state.params.date} ${state.params.time}`); setCaseNotes(""); setCaseError(""); setCaseMessage(""); setCaseOpen(true); }} variant="outline" type="button">存为事盘</Button>
    
    {state.error && <ResultFeedback  error={<>{state.error}</>} />}
  </div>;
  return <section className="bazi-zeri-workspace" aria-label="八字择日工作台">
    <XQToastNotice message={caseMessage} tone="success" onConsumed={() => setCaseMessage("")} />
    {state.result ? <BaZiResultSection baziResult={state.result.bazi} columns={state.result.bazi.fourColumns}
      chartName="八字择日" chartParams={state.params} baziChartStyle={style} setBaziChartStyle={setStyle}
      baziOpt={opt} setBaziOpt={setOpt} onRecalculate={recalculate} sidebarExtra={controls} onChooseLocation={() => setPickerOpen(true)} /> : <div className="qimen-zeri-unavailable">
      {controls}<Button onClick={() => setPickerOpen(true)} variant="outline" type="button">选择地点</Button>
    </div>}
    <CityPickerModal staged isOpen={pickerOpen} resetOnReopen initialCityName={state.params.cityName || ""}
      initialLatitude={state.params.latitude} initialLongitude={state.params.longitude} initialZone={state.params.zone}
      onCancel={() => setPickerOpen(false)} onConfirm={location => { setPickerOpen(false); recalculate({
        latitude: location.latitude, lat: location.latitude, longitude: location.longitude, lon: location.longitude, lonDms: undefined,
        zone: location.zone || state.params.zone, cityName: location.fullName || location.city,
      }); }} />
    <XQModal open={caseOpen} title="存为事盘" width={420} closable={!caseBusy} onClose={() => { if (!caseBusy) setCaseOpen(false); }} footer={<>
      <Button disabled={caseBusy} onClick={() => setCaseOpen(false)} variant="outline" type="button">取消</Button><Button variant="default" loading={caseBusy} onClick={() => void saveCase()} type="button">保存事盘</Button>
    </>}>
      <div className="tianxing-field"><label htmlFor="bazi-case-name">事件名称</label><XQInput id="bazi-case-name" aria-label="事件名称" value={caseName} maxLength={80} onChange={event => setCaseName(event.target.value)} /></div>
      <div className="tianxing-field"><label htmlFor="bazi-case-notes">备注</label><XQTextArea id="bazi-case-notes" aria-label="备注" value={caseNotes} maxLength={20000} onChange={event => setCaseNotes(event.target.value)} /></div>
      <p>{state.params.date} {state.params.time} · {state.params.cityName} · {state.params.zone}</p>
      {caseError && <ResultFeedback  error={<>{caseError}</>} />}
    </XQModal>
  </section>;
}
