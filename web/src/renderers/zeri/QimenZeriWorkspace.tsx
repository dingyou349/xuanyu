import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Button } from "@/components/ui/button";
import { useEffect, useRef, useState } from "react";
import { CityPickerModal } from "../../components/CityPickerModal";
import { XQInput, XQModal, XQTextArea, XQToastNotice } from "../../components/xq-ui";
import { archiveRepository } from "../../archive/repository";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { qimenResultFromPan, type ComputeQimenParams } from "../../platform/qimen/qimenAdapter";
import { calculateQimenZeriSelectedChart } from "../../platform/qimen/qimenWorkspace";
import { freezeZeriSavedSearch, loadZeriCaseSearch, zeriCaseSubtab, type ZeriSavedSearchCapture } from "../../platform/zeri/zeriCase";
import type { Chart } from "../../types";
import { buildQimenScanSeeds, computeQimenScanPan } from "../../platform/zeri/qimenScanEngine.js";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { QiMenNinePalaceBoard } from "../QiMenNinePalaceBoard";
import { QimenZeriPanel } from "./QimenZeriPanel";
import { ZeriSearchDialog } from "./ZeriSearchDialog";
import { defaultZeriSearchRange } from "./ZeriScanWorkbench";
import { defaultTreeFor, ZERI_CONDITION_REGISTRIES } from "./zeriRegistries";
import { parseZeriTime, zeriGeoFromChart, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import "./TianxingZeriWorkspace.css";

type Params = ComputeQimenParams & { date: string; time: string; zone: string; options: Record<string, any> };
type WorkspaceState = { params: Params; result: any | null; error: string; pinned?: boolean };
const DEFAULT_OPTIONS = { paiPanType: 3, qijuMethod: "zhirun", school: "转盘", timeAlg: 0, after23NewDay: 1, lateZiHourUseNextDay: 1 };

function initialParams(chart: any, dateStr?: string, timeStr?: string, zone?: string): Params {
  const source = chart?.params || {};
  const geo = zeriGeoFromChart(chart);
  const resolvedZone = String(zone || source.zone || "+08:00");
  let current = { date: "", time: "" };
  try { current = chartZoneCurrentCivil(new Date(), resolvedZone); } catch { /* Validation reports the bad zone. */ }
  const options = { ...DEFAULT_OPTIONS, ...(source.options && typeof source.options === "object" ? source.options : {}) };
  return {
    ...source, date: String(source.date || dateStr || current.date), time: String(source.time || timeStr || current.time), zone: resolvedZone,
    gender: typeof source.gender === "string" ? source.gender : source.gender === 0 || options.sex === 0 ? "female" : "male",
    ...(geo.lat !== "" ? { latitude: Number(geo.lat), lat: Number(geo.lat) } : { latitude: undefined, lat: undefined }),
    ...(geo.lon !== "" ? { longitude: Number(geo.lon), lon: Number(geo.lon) } : { longitude: undefined, lon: undefined }),
    ...(geo.pos ? { cityName: geo.pos, place: geo.pos } : {}),
    options, paiPanType: options.paiPanType, qijuMethod: options.qijuMethod, school: options.school,
  };
}

function calculate(params: Params): WorkspaceState {
  try {
    const date = parseCivilInputDate(params.date);
    const time = parseZeriTime(params.time);
    const lat = params.latitude, lon = params.longitude;
    if (!date || !time) throw new Error("请选择有效的日期和时间。");
    if (typeof lat !== "number" || !Number.isFinite(lat) || Math.abs(lat) > 90 ||
        typeof lon !== "number" || !Number.isFinite(lon) || Math.abs(lon) > 180) throw new Error("请选择有效的地点和经纬度。");
    chartZoneCurrentCivil(new Date(), params.zone);
    const options = { ...DEFAULT_OPTIONS, ...params.options };
    const geo = { zone: params.zone, lat, lon, gpsLat: lat, gpsLon: lon, ad: 1, gender: params.gender === "female" ? 0 : 1 };
    const seeds = buildQimenScanSeeds(date.year, date.year, params.zone);
    const pan = computeQimenScanPan(geo, options, seeds, params.date, params.time);
    if (!pan || !Array.isArray(pan.cells) || pan.cells.length !== 9) throw new Error("该时刻未能生成完整的奇门盘。");
    return { params, result: qimenResultFromPan(params, pan, options), error: "" };
  } catch (error) {
    return { params, result: null, error: error instanceof Error ? error.message : String(error) };
  }
}

/** A local chart provides immediate viewing, with the selected result enriched by the native calendar. */
export function QimenZeriWorkspace({ chart, dateStr, timeStr, zone }: ZeriPanelProps) {
  const [state, setState] = useState<WorkspaceState>(() => {
    const params = initialParams(chart, dateStr, timeStr, zone);
    if (zeriCaseSubtab(chart) === "qimenzeri" && Array.isArray(chart?.result?.pan?.cells) && chart.result.pan.cells.length === 9) {
      return { params, result: chart.result, error: "", pinned: true };
    }
    return calculate(params);
  });
  const nativeResult = useRef<{ params: Params; request: Promise<Chart | null> } | null>(null);
  const [initialSearch] = useState(() => loadZeriCaseSearch(chart, "qimenzeri"));
  const savedSearch = useRef<ZeriSavedSearchCapture | null>(initialSearch && { search: initialSearch });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [caseOpen, setCaseOpen] = useState(false);
  const [caseName, setCaseName] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);
  const [caseError, setCaseError] = useState("");
  const [caseMessage, setCaseMessage] = useState("");

  useEffect(() => {
    if (!state.result || state.pinned) return;
    const params = state.params;
    const request = calculateQimenZeriSelectedChart(params).catch(() => null);
    nativeResult.current = { params, request };
    let current = true;
    void request.then(selected => {
      if (!current || !selected) return;
      setState(previous => previous.params === params
        ? { params: { ...params, ...selected.params }, result: selected.result, error: "", pinned: true }
        : previous);
    });
    return () => { current = false; };
  }, [state.params, state.result, state.pinned]);

  const recalculate = (patch: Record<string, any> = {}) => {
    setState(previous => {
      const options = { ...previous.params.options, ...(patch.options || {}) };
      const params: Params = { ...previous.params, ...patch, options,
        paiPanType: patch.paiPanType ?? options.paiPanType,
        qijuMethod: patch.qijuMethod ?? options.qijuMethod,
        school: patch.school ?? options.school };
      return calculate(params);
    });
    setCaseMessage("");
  };
  const adopt = (payload: ZeriAdoptPayload, options: Record<string, unknown>) => {
    recalculate({ date: payload.dateStr, time: payload.timeStr, zone: payload.zone,
      ...(payload.latitude !== undefined ? { latitude: payload.latitude, lat: payload.latitude } : {}),
      ...(payload.longitude !== undefined ? { longitude: payload.longitude, lon: payload.longitude } : {}),
      ...(payload.pos ? { place: payload.pos, cityName: payload.pos } : {}),
      options, paiPanType: options.paiPanType, qijuMethod: options.qijuMethod, school: options.school });
  };
  const saveCase = async () => {
    if (!state.result || caseBusy) return;
    const name = caseName.trim();
    if (!name) { setCaseError("请输入事件名称。"); return; }
    setCaseBusy(true); setCaseError("");
    const capture = savedSearch.current;
    try {
      const search = (capture?.finish ? await capture.finish() : capture?.search) ?? freezeZeriSavedSearch({
        cfg: defaultZeriSearchRange(), geo: null, options: null, tree: defaultTreeFor(ZERI_CONDITION_REGISTRIES.qimen),
        results: null, truncated: false,
      });
      const pending = nativeResult.current;
      const selected = !state.pinned && pending?.params === state.params ? await pending.request : null;
      // Freeze the selected chart and draft at the time the archive was requested.
      const params = JSON.parse(JSON.stringify(selected?.params ?? state.params));
      const result = JSON.parse(JSON.stringify(selected?.result ?? state.result));
      await archiveRepository.saveLocal({ kind: "zeri", name, params, result,
        coreVersion: "zeri-qimen-v1", calculatedAt: new Date().toISOString() },
        { recordType: "case", name, notes: caseNotes, settings: { schema: "zeri-qimen-v1", module: "qimenzeri", search } });
      setCaseOpen(false); setCaseMessage("事件盘已保存到本地档案。");
    } catch (error) { setCaseError(error instanceof Error ? error.message : String(error)); }
    finally { setCaseBusy(false); }
  };
  const searchControl = <div className="qimen-zeri-sidebar-extra">
    <strong>择日</strong>
    <ZeriSearchDialog label="奇门择日…" title="奇门择日·找局工作台">
      {close => <QimenZeriPanel compact chart={{ params: state.params }} dateStr={state.params.date} timeStr={state.params.time}
        zone={state.params.zone} initialScanOptions={state.params.options}
        initialSavedSearch={savedSearch.current?.search} onSavedSearchChange={capture => { savedSearch.current = capture; }}
        onPickSearch={(payload, options) => {
          adopt(payload, options);
          close();
        }} />}
    </ZeriSearchDialog>
    <p>选择时间范围、地点和盘面条件，点击结果即可起盘。</p>
    
  </div>;
  const openSave = () => {
    if (!state.result) return;
    setCaseName(`奇门 ${state.params.date} ${state.params.time}`); setCaseNotes(""); setCaseError(""); setCaseMessage(""); setCaseOpen(true);
  };

  return <section className="qimen-zeri-workspace" aria-label="奇门择日工作台">
    <XQToastNotice message={caseMessage} tone="success" onConsumed={() => setCaseMessage("")} />
    {state.result ? <QiMenNinePalaceBoard chart={{ kind: "qimen", params: state.params, result: state.result }}
      onRecalculate={recalculate} onSave={openSave} sidebarExtra={searchControl} /> : <div className="qimen-zeri-unavailable">
      <ResultFeedback  error={<>{state.error}</>} /><Button onClick={() => setPickerOpen(true)} variant="outline" type="button">选择地点</Button>
      {searchControl}
    </div>}
    <CityPickerModal staged isOpen={pickerOpen} resetOnReopen initialCityName={state.params.cityName || state.params.place || ""}
      initialLatitude={state.params.latitude} initialLongitude={state.params.longitude} initialZone={state.params.zone}
      onCancel={() => setPickerOpen(false)} onConfirm={location => { setPickerOpen(false); recalculate({
        latitude: location.latitude, lat: location.latitude, longitude: location.longitude, lon: location.longitude,
        zone: location.zone || state.params.zone, cityName: location.fullName || location.city, place: location.fullName || location.city,
      }); }} />
    <XQModal open={caseOpen} title="存为事件盘" width={420} closable={!caseBusy} onClose={() => { if (!caseBusy) setCaseOpen(false); }} footer={<>
      <Button disabled={caseBusy} onClick={() => setCaseOpen(false)} variant="outline" type="button">取消</Button><Button variant="default" loading={caseBusy} onClick={() => void saveCase()} type="button">保存事件盘</Button>
    </>}>
      <div className="tianxing-field"><label htmlFor="qimen-zeri-case-name">事件名称</label><XQInput id="qimen-zeri-case-name" aria-label="事件名称" value={caseName} maxLength={80} onChange={event => setCaseName(event.target.value)} /></div>
      <div className="tianxing-field"><label htmlFor="qimen-zeri-case-notes">备注</label><XQTextArea id="qimen-zeri-case-notes" aria-label="备注" value={caseNotes} maxLength={20000} onChange={event => setCaseNotes(event.target.value)} /></div>
      <p>{state.params.date} {state.params.time} · {state.params.place || state.params.cityName || ""} · {state.params.zone}</p>
      {caseError && <ResultFeedback  error={<>{caseError}</>} />}
    </XQModal>
  </section>;
}
