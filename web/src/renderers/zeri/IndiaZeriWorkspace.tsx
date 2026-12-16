import { Button } from "@/components/ui/button";
import { useCallback, useEffect, useRef, useState } from "react";
import { publicApi } from "../../api";
import { ToastNotice } from "../../components/shared";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { indiaContractParams } from "../../platform/india/contractOptions";
import { zeriCaseSubtab } from "../../platform/zeri/zeriCase";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import { VedicStudio } from "../vedic/VedicStudio";
import { IndiaZeriSearch, type IndiaSearchOptions } from "./IndiaZeriSearch";
import { useZeriSaveCase, ZeriSaveCaseModal } from "./ZeriSaveCaseModal";
import { ZeriSearchDialog } from "./ZeriSearchDialog";
import { isValidLatLon, parseZeriTime, resolveZeriInitialSeed, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import { asZeriRecord, chartResultRecord, isZeriRecord, type ZeriChartInput, type ZeriRecord } from "./zeriTypes";
import "./tianxing-zeri-workspace.css";

type Params = ZeriRecord & {
  date: string;
  time: string;
  zone: string;
  latitude: number | "";
  longitude: number | "";
  cityName: string;
  place: string;
  indiaAyanamsa: string;
  indiaNodeType: string;
};
type ChartValue = { key: string; value: ZeriRecord };

function initialParams(chart: ZeriChartInput, zone?: string): Params {
  const { source, saved, geo, resolvedZone, now } = resolveZeriInitialSeed(chart, "indiazeri", zone, true);
  const sourceOpts = asZeriRecord(source.options);
  const latitude = geo.lat === "" ? "" : Number(geo.lat);
  const longitude = geo.lon === "" ? "" : Number(geo.lon);
  return {
    ...(saved ? source : {}),
    date: saved ? String(source.date || "") : now.date,
    time: saved ? String(source.time || "") : now.time,
    zone: resolvedZone, latitude, longitude, lat: latitude, lon: longitude, gpsLat: latitude, gpsLon: longitude,
    cityName: geo.pos, place: geo.pos,
    gender: saved ? (source.gender ?? "male") : "male", chartnum: saved ? (source.chartnum ?? 1) : 1,
    indiaAyanamsa: String(saved ? (source.indiaAyanamsa ?? sourceOpts?.indiaAyanamsa ?? "lahiri") : "lahiri"),
    indiaNodeType: String(saved ? (source.indiaNodeType ?? sourceOpts?.indiaNodeType ?? "mean") : "mean"),
    indiaHsys: saved ? (source.indiaHsys ?? sourceOpts?.indiaHsys ?? source.hsys ?? 0) : 0,
    hsys: saved ? (source.indiaHsys ?? sourceOpts?.indiaHsys ?? source.hsys ?? 0) : 0,
    techniqueScope: "indiazeri",
  };
}

function chartValid(value: unknown): value is ZeriRecord {
  const rec = asZeriRecord(value);
  const chartRec = asZeriRecord(rec?.chart);
  const objects = Array.isArray(chartRec?.objects) ? chartRec.objects : [];
  const has = (names: string[]) => objects.some((object) => isZeriRecord(object) && typeof object.id === "string" && names.includes(object.id) && Number.isFinite(object.lon));
  return has(["Sun"]) && has(["Moon"]) && has(["Asc", "Ascendant", "ASC"]);
}

function inputError(params: Params): string {
  if (!parseCivilInputDate(params.date) || !parseZeriTime(params.time)) return "请选择有效的日期和时间。";
  if (!isValidLatLon(params.latitude, params.longitude)) return "请选择有效的地点和经纬度。";
  try { chartZoneCurrentCivil(new Date(), params.zone); } catch (error) { return error instanceof Error ? error.message : String(error); }
  return "";
}

/** The election chart is independent from the natal chart and uses the frozen search basis when a row is picked. */
export function IndiaZeriWorkspace({ chart, zone }: ZeriPanelProps) {
  const [params, setParams] = useState<Params>(() => initialParams(chart, zone));
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const key = JSON.stringify(params);
  const [chartValue, setChartValue] = useState<ChartValue | null>(() => {
    const savedResult = chartResultRecord(chart);
    return zeriCaseSubtab(chart) === "indiazeri" && chartValid(savedResult) ? { key, value: savedResult } : null;
  });
  const [pendingKey, setPendingKey] = useState("");
  const [requestError, setRequestError] = useState<{ key: string; message: string } | null>(null);
  const current = chartValue?.key === key ? chartValue.value : null;
  const caseArchive = useZeriSaveCase({
    schema: "zeri-india-v1",
    module: "indiazeri",
    buildPayload: () => current ? { params: JSON.parse(key), result: JSON.parse(JSON.stringify(current)) } : null,
  });

  useEffect(() => {
    if (chartValue?.key === key) return;
    const snapshot: Params = JSON.parse(key);
    const invalid = inputError(snapshot);
    if (invalid) { setPendingKey(""); setRequestError({ key, message: invalid }); return; }
    let cancelled = false;
    const abort = new AbortController();
    setPendingKey(key);
    setRequestError(null);
    void publicApi<ZeriRecord>("/charts/calculate", "POST", {
      kind: "india", name: "印度择日", params: indiaContractParams(snapshot),
    }, abort.signal).then(data => {
      if (cancelled) return;
      const value = data?.result ?? data;
      if (!chartValid(value)) throw new Error("计算结果缺少太阳、月亮或上升点，无法显示印度盘。");
      setChartValue({ key, value });
    }).catch(error => {
      if (!cancelled) setRequestError({ key, message: error instanceof Error ? error.message : String(error) });
    }).finally(() => { if (!cancelled) setPendingKey(""); });
    return () => { cancelled = true; abort.abort(); };
    // The key fixes the exact input basis; the cached result is only used on first restore.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const recalculate = useCallback((patch: ZeriRecord) => {
    const next = { ...paramsRef.current, ...patch, techniqueScope: "indiazeri" } as Params;
    next.lat = next.gpsLat = next.latitude;
    next.lon = next.gpsLon = next.longitude;
    if (JSON.stringify(next) === JSON.stringify(paramsRef.current)) return;
    paramsRef.current = next;
    caseArchive.clearMessage();
    setParams(next);
  }, []);
  const adopt = (payload: ZeriAdoptPayload, options: IndiaSearchOptions) => {
    const changedGeo = (payload.latitude !== undefined && payload.latitude !== params.latitude) ||
      (payload.longitude !== undefined && payload.longitude !== params.longitude);
    recalculate({ date: payload.dateStr, time: payload.timeStr, zone: payload.zone,
      ...(payload.latitude !== undefined ? { latitude: payload.latitude } : {}),
      ...(payload.longitude !== undefined ? { longitude: payload.longitude } : {}),
      ...(payload.pos ? { cityName: payload.pos, place: payload.pos } : changedGeo ? { cityName: "", place: "" } : {}),
      indiaAyanamsa: options.ayanamsa, indiaNodeType: options.nodeType });
  };
  const controls = <div className="qimen-zeri-sidebar-extra">
    <strong>印度择日</strong>
    <ZeriSearchDialog label="印度择日…" title="印度择日·择时工作台">
      {(close, open) => <IndiaZeriSearch chart={{ params }} dateStr={params.date} timeStr={params.time} zone={params.zone}
        initialScanOptions={{ ayanamsa: params.indiaAyanamsa, nodeType: params.indiaNodeType }}
        onPickSearch={(payload, options) => { adopt(payload, options); close(); }} active={open} />}
    </ZeriSearchDialog>
    <Button size="sm" disabled={!current} onClick={() => caseArchive.openWith(`印度 ${params.date} ${params.time}`)} variant="outline" type="button">存为事盘</Button>
    {/* Keep dialogs inside the settings sheet so nested focus and accessibility work on phones. */}
    <ZeriSaveCaseModal controller={caseArchive} idPrefix="india-case" summary={`${params.date} ${params.time} · ${params.cityName} · ${params.zone}`} />
  </div>;
  return <section className="india-zeri-workspace" aria-label="印度择日工作台">
    <ToastNotice message={caseArchive.message} tone="success" onConsumed={caseArchive.clearMessage} />
    <VedicStudio chart={{ kind: "india", name: "印度择日", params }} result={current} zeriMode sidebarExtra={controls}
      loading={pendingKey === key} error={requestError?.key === key ? requestError.message : ""} onRecalculate={recalculate} />
  </section>;
}
