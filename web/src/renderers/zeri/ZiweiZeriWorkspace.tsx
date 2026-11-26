import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { CityPickerModal } from "../../components/CityPickerModal";
import { XQInput, XQModal, XQTextArea, XQToastNotice } from "../../components/xq-ui";
import { ZiWeiStudio } from "../../components/result/ZiWeiStudio";
import { archiveRepository } from "../../archive/repository";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { calcZiwei } from "../../platform/zeri/ZiweiCalc.js";
import { zeriCaseSubtab } from "../../platform/zeri/zeriCase";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { ZiweiZeriPanel } from "./ZiweiZeriPanel";
import { ZeriSearchDialog } from "./ZeriSearchDialog";
import { parseZeriTime, zeriGeoFromChart, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import "./TianxingZeriWorkspace.css";

type State = { params: Record<string, any>; result: any | null; error: string };
const DEFAULT_OPTIONS = { timeAlg: 1, lateZi: "zi_chu", yearBoundary: "lunar_1_1", ziweiLunarBasis: "calendar", lifeMasterBy: "year_branch" };

/** Full chart and search use the same Ziwei engine, time/place and options. */
function calculate(params: Record<string, any>): State {
  try {
    if (!parseCivilInputDate(params.date) || !parseZeriTime(params.time)) throw new Error("请选择有效的日期和时间。");
    const lat = params.latitude, lon = params.longitude;
    if (typeof lat !== "number" || !Number.isFinite(lat) || Math.abs(lat) > 90 ||
        typeof lon !== "number" || !Number.isFinite(lon) || Math.abs(lon) > 180) throw new Error("请选择有效的地点和经纬度。");
    chartZoneCurrentCivil(new Date(), params.zone);
    const options = { ...DEFAULT_OPTIONS, ...(params.options || {}) };
    const birth = { date: params.date, time: params.time, zone: params.zone, lat, lon, gpsLat: lat, gpsLon: lon,
      ad: 1, gender: params.gender === "female" || params.gender === 0 ? 0 : 1 };
    const computed = calcZiwei(birth, options);
    if (!computed || !Array.isArray(computed.houses) || computed.houses.length !== 12) throw new Error("该时刻未能生成完整的紫微盘。");
    const forDisplay = (value: any): any => {
      const columns = value.fourColumns || {};
      const pillar = (key: string) => columns[key]?.ganzi || columns[key]?.ganZhi || "";
      const yearGan = String(value.yearGan || "");
      return { ...value, gender: birth.gender === 0 ? "female" : "male",
        yearPolar: "甲丙戊庚壬".includes(yearGan) && yearGan ? "positive" : "negative",
        zone: birth.zone, lon, lat, timeAlg: options.timeAlg, birth: `${birth.date} ${birth.time}`,
        nongli: { ...value.nongli, yearGanZi: value.nongli?.yearGZByLunar || pillar("year"), time: pillar("time") },
        fourPillars: { year: pillar("year"), month: pillar("month"), day: pillar("day"), time: pillar("time") },
        ...(value.dualAlt ? { dualAlt: forDisplay(value.dualAlt) } : {}) };
    };
    const chart = forDisplay(computed);
    return { params: { ...params, options }, result: { chart, houses: chart.houses }, error: "" };
  } catch (error) {
    return { params, result: null, error: error instanceof Error ? error.message : String(error) };
  }
}

export function ZiweiZeriWorkspace({ chart, zone }: ZeriPanelProps) {
  const [state, setState] = useState<State>(() => {
    const source = chart?.params || {};
    const saved = zeriCaseSubtab(chart) === "ziweizeri";
    const geo = zeriGeoFromChart(chart);
    const resolvedZone = String(zone || source.zone || "+08:00");
    let now = { date: "", time: "" };
    try { now = chartZoneCurrentCivil(new Date(), resolvedZone); } catch { /* calculate reports an invalid zone. */ }
    const params = { ...source, date: saved ? String(source.date || "") : now.date, time: saved ? String(source.time || "") : now.time,
      zone: resolvedZone, latitude: geo.lat === "" ? Number.NaN : Number(geo.lat), longitude: geo.lon === "" ? Number.NaN : Number(geo.lon),
      cityName: geo.pos, gender: saved && (source.gender === "female" || source.gender === 0) ? "female" : "male",
      options: { ...DEFAULT_OPTIONS, ...(saved ? source.options || {} : {}) }, techniqueScope: "ziweizeri" };
    if (saved && Array.isArray(chart?.result?.chart?.houses) && chart.result.chart.houses.length === 12) return { params, result: chart.result, error: "" };
    return calculate(params);
  });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [caseOpen, setCaseOpen] = useState(false);
  const [caseName, setCaseName] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [caseError, setCaseError] = useState("");
  const [caseMessage, setCaseMessage] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);

  const recalculate = (patch: Record<string, any>) => {
    setState(previous => {
      const candidate = calculate({ ...previous.params, ...patch, techniqueScope: "ziweizeri" });
      return candidate.result || !previous.result ? candidate : { ...previous, error: candidate.error };
    });
    setCaseMessage("");
  };
  const updateSchool = (patch: Record<string, unknown>) => {
    setState(previous => {
      const candidate = calculate({ ...previous.params, options: { ...previous.params.options, ...patch } });
      return candidate.result || !previous.result ? candidate : { ...previous, error: candidate.error };
    });
    setCaseMessage("");
  };
  const adopt = (payload: ZeriAdoptPayload, frozen: Record<string, unknown>) => {
    const { gender, ...options } = frozen;
    recalculate({ date: payload.dateStr, time: payload.timeStr, zone: payload.zone,
      latitude: payload.latitude ?? state.params.latitude, longitude: payload.longitude ?? state.params.longitude,
      cityName: payload.pos || state.params.cityName || "", gender: Number(gender) === 0 ? "female" : "male",
      options: { ...state.params.options, ...options } });
  };
  const saveCase = async () => {
    if (!state.result || caseBusy) return;
    const name = caseName.trim();
    if (!name) { setCaseError("请输入事件名称。"); return; }
    setCaseBusy(true); setCaseError("");
    try {
      const params = JSON.parse(JSON.stringify(state.params));
      const result = JSON.parse(JSON.stringify(state.result));
      await archiveRepository.saveLocal({ kind: "zeri", name, params, result, coreVersion: "zeri-ziwei-v1", calculatedAt: new Date().toISOString() },
        { recordType: "case", name, notes: caseNotes, settings: { schema: "zeri-ziwei-v1", module: "ziweizeri" } });
      setCaseOpen(false); setCaseMessage("事盘已保存到本地档案。");
    } catch (error) { setCaseError(error instanceof Error ? error.message : String(error)); }
    finally { setCaseBusy(false); }
  };
  const controls = <div className="qimen-zeri-sidebar-extra">
    <strong>紫微择日</strong>
    <ZeriSearchDialog label="紫微择日…" title="紫微择日·择时工作台">
      {close => <ZiweiZeriPanel compact chart={{ params: state.params }} dateStr={state.params.date} timeStr={state.params.time}
        zone={state.params.zone} initialScanOptions={{ ...state.params.options, gender: state.params.gender === "female" ? 0 : 1 }}
        onPickSearch={(payload, options) => {
          adopt(payload, options);
          close();
        }} />}
    </ZeriSearchDialog>
    <Button size="sm" disabled={!state.result} onClick={() => { setCaseName(`紫微 ${state.params.date} ${state.params.time}`); setCaseNotes(""); setCaseError(""); setCaseMessage(""); setCaseOpen(true); }} variant="outline" type="button">存为事盘</Button>
    
    {state.error && <ResultFeedback  error={<>{state.error}</>} />}
  </div>;
  return <section className="ziwei-zeri-workspace" aria-label="紫微择日工作台">
    <XQToastNotice message={caseMessage} tone="success" onConsumed={() => setCaseMessage("")} />
    {state.result ? <ZiWeiStudio chart={{ kind: "ziwei", name: "紫微择日", params: state.params, result: state.result, coreVersion: "zeri-ziwei-v1", calculatedAt: "" } as any}
      zeriMode sidebarExtra={controls} onRecalculate={recalculate} onSchoolOptionsChange={updateSchool}
      onChooseLocation={() => setPickerOpen(true)} onNow={() => {
        try { recalculate(chartZoneCurrentCivil(new Date(), state.params.zone)); } catch { recalculate({ date: "", time: "" }); }
      }} /> : <div className="qimen-zeri-unavailable">{controls}<Button onClick={() => setPickerOpen(true)} variant="outline" type="button">选择地点</Button></div>}
    <CityPickerModal staged isOpen={pickerOpen} resetOnReopen initialCityName={state.params.cityName || ""}
      initialLatitude={state.params.latitude} initialLongitude={state.params.longitude} initialZone={state.params.zone}
      onCancel={() => setPickerOpen(false)} onConfirm={location => { setPickerOpen(false); recalculate({
        latitude: location.latitude, lat: location.latitude, longitude: location.longitude, lon: location.longitude,
        zone: location.zone || state.params.zone, cityName: location.fullName || location.city,
      }); }} />
    <XQModal open={caseOpen} title="存为事盘" width={420} closable={!caseBusy} onClose={() => { if (!caseBusy) setCaseOpen(false); }} footer={<>
      <Button disabled={caseBusy} onClick={() => setCaseOpen(false)} variant="outline" type="button">取消</Button><Button variant="default" loading={caseBusy} onClick={() => void saveCase()} type="button">保存事盘</Button>
    </>}>
      <div className="tianxing-field"><label htmlFor="ziwei-case-name">事件名称</label><XQInput id="ziwei-case-name" aria-label="事件名称" value={caseName} maxLength={80} onChange={event => setCaseName(event.target.value)} /></div>
      <div className="tianxing-field"><label htmlFor="ziwei-case-notes">备注</label><XQTextArea id="ziwei-case-notes" aria-label="备注" value={caseNotes} maxLength={20000} onChange={event => setCaseNotes(event.target.value)} /></div>
      <p>{state.params.date} {state.params.time} · {state.params.cityName} · {state.params.zone}</p>
      {caseError && <ResultFeedback  error={<>{caseError}</>} />}
    </XQModal>
  </section>;
}
