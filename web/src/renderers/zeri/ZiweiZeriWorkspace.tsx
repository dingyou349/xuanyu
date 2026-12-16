import { ResultFeedback } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { CityPickerModal } from "../../components/CityPickerModal";
import { ToastNotice } from "../../components/shared";
import { ZiWeiStudio } from "../../renderers/ziwei/ZiWeiStudio";
import type { ZiWeiChartParamsLike } from "../ziwei/ziweiTypes";
import type { Params } from "../../types";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { calcZiwei } from "../../platform/zeri/ZiweiCalc.js";
import { lateZiFollowsGlobalPillars } from "../../platform/zeri/ziweiOptions.js";
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from "../../platform/yizhangjing/dayBoundary.js";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import { ZiweiZeriPanel } from "./ZiweiZeriPanel";
import { useZeriSaveCase, ZeriSaveCaseModal } from "./ZeriSaveCaseModal";
import { ZeriSearchDialog } from "./ZeriSearchDialog";
import { isValidLatLon, parseZeriTime, resolveZeriInitialSeed, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import { asZeriRecord, chartResultRecord, type ZeriRecord, type ZeriZiweiHouseLike, type ZeriZiweiPanLike } from "./zeriTypes";
import "./tianxing-zeri-workspace.css";

interface ZiweiWorkspaceParams extends ZeriRecord {
  date: string;
  time: string;
  zone: string;
  latitude: number;
  longitude: number;
  cityName: string;
  gender: string | number;
  options: ZeriRecord;
  techniqueScope?: string;
}
type ZiweiWorkspaceResult = { chart: ZeriZiweiPanLike; houses: ZeriZiweiHouseLike[] };
type State = { params: ZiweiWorkspaceParams; result: ZiweiWorkspaceResult | null; error: string };
const DEFAULT_OPTIONS = { timeAlg: 1, lateZi: "zi_chu", yearBoundary: "lunar_1_1", ziweiLunarBasis: "calendar", lifeMasterBy: "year_branch" };

/** Full chart and search use the same Ziwei engine, time/place and options. */
function calculate(params: ZiweiWorkspaceParams): State {
  try {
    if (!parseCivilInputDate(params.date) || !parseZeriTime(params.time)) throw new Error("请选择有效的日期和时间。");
    const lat = params.latitude, lon = params.longitude;
    if (!isValidLatLon(lat, lon)) throw new Error("请选择有效的地点和经纬度。");
    chartZoneCurrentCivil(new Date(), params.zone);
    const rawOptions: ZeriRecord = { ...DEFAULT_OPTIONS, ...(params.options || {}) };
    const options: ZeriRecord = lateZiFollowsGlobalPillars(rawOptions.lateZi)
      ? {
          ...rawOptions,
          after23NewDay: rawOptions.after23NewDay ?? defaultAfter23NewDay(),
          lateZiHourUseNextDay: rawOptions.lateZiHourUseNextDay ?? defaultLateZiHourUseNextDay(),
        }
      : rawOptions;
    const birth = { date: params.date, time: params.time, zone: params.zone, lat, lon, gpsLat: lat, gpsLon: lon,
      ad: 1, gender: params.gender === "female" || params.gender === 0 ? 0 : 1 };
    const computed = calcZiwei(birth, options) as ZeriZiweiPanLike | null;
    if (!computed || !Array.isArray(computed.houses) || computed.houses.length !== 12) throw new Error("该时刻未能生成完整的紫微盘。");
    const forDisplay = (value: ZeriZiweiPanLike): ZeriZiweiPanLike => {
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
    return { params: { ...params, options }, result: { chart, houses: chart.houses ?? [] }, error: "" };
  } catch (error) {
    return { params, result: null, error: error instanceof Error ? error.message : String(error) };
  }
}

export function ZiweiZeriWorkspace({ chart, zone }: ZeriPanelProps) {
  const [state, setState] = useState<State>(() => {
    const { source, saved, geo, resolvedZone, now } = resolveZeriInitialSeed(chart, "ziweizeri", zone);
    const params: ZiweiWorkspaceParams = { ...source, date: saved ? String(source.date || "") : now.date, time: saved ? String(source.time || "") : now.time,
      zone: resolvedZone, latitude: geo.lat === "" ? Number.NaN : Number(geo.lat), longitude: geo.lon === "" ? Number.NaN : Number(geo.lon),
      cityName: geo.pos, gender: saved && (source.gender === "female" || source.gender === 0) ? "female" : "male",
      options: { ...DEFAULT_OPTIONS, ...(saved ? (asZeriRecord(source.options) ?? {}) : {}) }, techniqueScope: "ziweizeri" };
    const savedResult = chartResultRecord(chart);
    const savedInnerChart = asZeriRecord(savedResult?.chart);
    if (saved && savedResult && Array.isArray(savedInnerChart?.houses) && savedInnerChart.houses.length === 12) {
      return { params, result: savedResult as ZiweiWorkspaceResult, error: "" };
    }
    return calculate(params);
  });
  const [pickerOpen, setPickerOpen] = useState(false);
  const caseArchive = useZeriSaveCase({
    schema: "zeri-ziwei-v1",
    module: "ziweizeri",
    buildPayload: () => state.result ? { params: JSON.parse(JSON.stringify(state.params)), result: JSON.parse(JSON.stringify(state.result)) } : null,
  });

  const recalculate = (patch: ZiWeiChartParamsLike | ZeriRecord = {}) => {
    setState(previous => {
      const candidate = calculate({ ...previous.params, ...patch, techniqueScope: "ziweizeri" } as ZiweiWorkspaceParams);
      return candidate.result || !previous.result ? candidate : { ...previous, error: candidate.error };
    });
    caseArchive.clearMessage();
  };
  const updateSchool = (patch: Record<string, unknown>) => {
    setState(previous => {
      const candidate = calculate({ ...previous.params, options: { ...previous.params.options, ...patch } });
      return candidate.result || !previous.result ? candidate : { ...previous, error: candidate.error };
    });
    caseArchive.clearMessage();
  };
  const adopt = (payload: ZeriAdoptPayload, frozen: Record<string, unknown>) => {
    const { gender, ...options } = frozen;
    recalculate({ date: payload.dateStr, time: payload.timeStr, zone: payload.zone,
      latitude: payload.latitude ?? state.params.latitude, longitude: payload.longitude ?? state.params.longitude,
      cityName: payload.pos || state.params.cityName || "", gender: Number(gender) === 0 ? "female" : "male",
      options: { ...state.params.options, ...options } });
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
    <Button size="sm" disabled={!state.result} onClick={() => caseArchive.openWith(`紫微 ${state.params.date} ${state.params.time}`)} variant="outline" type="button">存为事盘</Button>
    {state.error && <ResultFeedback error={<>{state.error}</>} />}
  </div>;
  return <section className="ziwei-zeri-workspace" aria-label="紫微择日工作台">
    <ToastNotice message={caseArchive.message} tone="success" onConsumed={caseArchive.clearMessage} />
    {state.result ? <ZiWeiStudio chart={{ kind: "ziwei", name: "紫微择日", params: state.params as unknown as Params, result: state.result, coreVersion: "zeri-ziwei-v1", calculatedAt: "" }}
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
    <ZeriSaveCaseModal controller={caseArchive} idPrefix="ziwei-case" summary={`${state.params.date} ${state.params.time} · ${state.params.cityName} · ${state.params.zone}`} />
  </section>;
}
