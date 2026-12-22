import { ResultFeedback } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { CityPickerModal } from "../../components/CityPickerModal";
import { ToastNotice } from "../../components/shared";
import { BaZiStudio } from "../bazi/BaZiStudio";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { buildLocalBaziResult } from "../../platform/zeri/baziLunarLocal.js";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import { buildBaZiNativeRecalculateParams, type BaZiNativeRecalculateParams } from "../bazi/settings/baziCalculationInput";
import { loadSavedBaZiOpt, type BaZiOpt } from "../bazi/settings/baziSettingsConstants";
import type { BaZiFourColumns, BaZiResultInput } from "../bazi/baziTypes";
import { BaziZeriPanel } from "./BaziZeriPanel";
import { useZeriSaveCase, ZeriSaveCaseModal } from "./ZeriSaveCaseModal";
import { ZeriSearchDialog } from "./ZeriSearchDialog";
import { isValidLatLon, parseZeriTime, resolveZeriInitialSeed, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import { asZeriRecord, chartResultRecord, type ZeriRecord } from "./zeriTypes";
import "./tianxing-zeri-workspace.css";

type BaziWorkspaceParams = BaZiNativeRecalculateParams & { techniqueScope?: string; lonDms?: string };
type BaziWorkspaceResult = { bazi: BaZiResultInput & { fourColumns: BaZiFourColumns }; [key: string]: unknown };
type State = { params: BaziWorkspaceParams; result: BaziWorkspaceResult | null; error: string };

function calculate(params: BaziWorkspaceParams): State {
  try {
    if (!parseCivilInputDate(params.date) || !parseZeriTime(params.time)) throw new Error("请选择有效的日期和时间。");
    if (!isValidLatLon(params.latitude, params.longitude)) throw new Error("请选择有效的地点和经纬度。");
    chartZoneCurrentCivil(new Date(), params.zone);
    const result = buildLocalBaziResult({ ...params, lon: params.lonDms || params.lon }) as BaziWorkspaceResult | null;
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
    const { source, saved, geo, resolvedZone, now } = resolveZeriInitialSeed(chart, "bazizeri", zone);
    const opt: BaZiOpt = { ...loadSavedBaZiOpt(), ...(saved && source.options ? source.options : {}) };
    const fields = {
      date: saved ? String(source.date || "") : now.date,
      time: saved ? String(source.time || "") : now.time,
      latitude: geo.lat === "" ? Number.NaN : Number(geo.lat),
      longitude: geo.lon === "" ? Number.NaN : Number(geo.lon),
      zone: resolvedZone, cityName: geo.pos,
    };
    const params: BaziWorkspaceParams = { ...buildBaZiNativeRecalculateParams(source, fields, opt), techniqueScope: "bazizeri" };
    const savedResult = chartResultRecord(chart);
    const savedBazi = asZeriRecord(savedResult?.bazi);
    const restored: State = saved && savedResult && savedBazi?.fourColumns
      ? { params, result: savedResult as BaziWorkspaceResult, error: "" }
      : calculate(params);
    return { opt, state: restored };
  });
  const [state, setState] = useState<State>(initial.state);
  const [opt, setOpt] = useState<BaZiOpt>(initial.opt);
  const [style, setStyle] = useState<"fine" | "simple" | "ancient">("simple");
  const [pickerOpen, setPickerOpen] = useState(false);
  const caseArchive = useZeriSaveCase({
    schema: "zeri-bazi-v1",
    module: "bazizeri",
    buildPayload: () => state.result ? {
      params: JSON.parse(JSON.stringify({ ...state.params, options: { ...state.params.options, ...opt } })),
      result: JSON.parse(JSON.stringify(state.result)),
    } : null,
  });

  const recalculate = (patch: ZeriRecord) => {
    setState(previous => {
      const candidate = calculate({ ...previous.params, ...patch, techniqueScope: "bazizeri" } as BaziWorkspaceParams);
      return candidate.result || !previous.result ? candidate : { ...previous, error: candidate.error };
    });
    caseArchive.clearMessage();
  };
  const adopt = (payload: ZeriAdoptPayload, frozen: Record<string, unknown>) => {
    const nextOpt: BaZiOpt = { ...opt,
      ...(frozen.timeAlg !== undefined ? { timeAlg: Number(frozen.timeAlg) } : {}),
      ...(frozen.phaseType !== undefined ? { phaseType: Number(frozen.phaseType) } : {}),
      ...(frozen.godKeyPos === "年" || frozen.godKeyPos === "日" || frozen.godKeyPos === "年日" ? { godKeyPos: frozen.godKeyPos } : {}),
      ...(frozen.tianyiSchool === "ziping" || frozen.tianyiSchool === "xieji" ? { tianyiSchool: frozen.tianyiSchool } : {}),
      ...(frozen.southMonth === "none" || frozen.southMonth === "chong" ? { southMonth: frozen.southMonth } : {}),
      ...(frozen.jieqiFrame === "apparent" || frozen.jieqiFrame === "absolute" ? { jieqiFrame: frozen.jieqiFrame } : {}),
      ...(frozen.minggongMethod === "tongxing" || frozen.minggongMethod === "shufa" || frozen.minggongMethod === "fengyou" ? { minggongMethod: frozen.minggongMethod } : {}),
      ...(frozen.luRenGe === "luren" || frozen.luRenGe === "benqi" ? { luRenGe: frozen.luRenGe } : {}),
      ...(frozen.guaScheme === "najia" || frozen.guaScheme === "fangwei" ? { guaScheme: frozen.guaScheme } : {}),
      ...(frozen.adjustJieqi === 0 || frozen.adjustJieqi === 1 ? { adjustJieqi: frozen.adjustJieqi } : {}),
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
  const controls = <div className="qimen-zeri-sidebar-extra">
    <strong>八字择日</strong>
    <ZeriSearchDialog label="八字择日…" title="八字择日·择时工作台">
      {close => <BaziZeriPanel compact chart={{ params: state.params }} dateStr={state.params.date} timeStr={state.params.time}
        zone={state.params.zone} initialScanOptions={state.params.options} onPickSearch={(payload, options) => {
          adopt(payload, options);
          close();
        }} />}
    </ZeriSearchDialog>
    <Button size="sm" disabled={!state.result} onClick={() => caseArchive.openWith(`八字 ${state.params.date} ${state.params.time}`)} variant="outline" type="button">存为事盘</Button>
    {state.error && <ResultFeedback error={<>{state.error}</>} />}
  </div>;
  return <section className="bazi-zeri-workspace" aria-label="八字择日工作台">
    <ToastNotice message={caseArchive.message} tone="success" onConsumed={caseArchive.clearMessage} />
    {state.result ? <BaZiStudio baziResult={state.result.bazi} columns={state.result.bazi.fourColumns}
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
    <ZeriSaveCaseModal controller={caseArchive} idPrefix="bazi-case" summary={`${state.params.date} ${state.params.time} · ${state.params.cityName} · ${state.params.zone}`} />
  </section>;
}
