import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Button } from "@/components/ui/button";
import { useCallback, useEffect, useRef, useState } from "react";
import { publicApi } from "../../api";
import { archiveRepository } from "../../archive/repository";
import { XQInput, XQModal, XQTextArea, XQToastNotice } from "../../components/xq-ui";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { indiaContractParams } from "../../platform/india/contractOptions";
import { zeriCaseSubtab } from "../../platform/zeri/zeriCase";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { VedicStudio } from "../vedic/VedicStudio";
import { IndiaZeriSearch, type IndiaSearchOptions } from "./IndiaZeriSearch";
import { parseZeriTime, zeriGeoFromChart, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import "./TianxingZeriWorkspace.css";

type Params = Record<string, any> & { date: string; time: string; zone: string };
type ChartValue = { key: string; value: any };

function initialParams(chart: any, zone?: string): Params {
  const source = chart?.params || {};
  const saved = zeriCaseSubtab(chart) === "indiazeri";
  const geo = zeriGeoFromChart(chart);
  const resolvedZone = String((saved ? source.zone : zone || source.zone) || "+08:00");
  let now = { date: "", time: "" };
  try { now = chartZoneCurrentCivil(new Date(), resolvedZone); } catch { /* Validation gives the user the cause. */ }
  const latitude = geo.lat === "" ? "" : Number(geo.lat);
  const longitude = geo.lon === "" ? "" : Number(geo.lon);
  return {
    ...(saved ? source : {}),
    date: saved ? String(source.date || "") : now.date,
    time: saved ? String(source.time || "") : now.time,
    zone: resolvedZone, latitude, longitude, lat: latitude, lon: longitude, gpsLat: latitude, gpsLon: longitude,
    cityName: geo.pos, place: geo.pos,
    gender: saved ? (source.gender ?? "male") : "male", chartnum: saved ? (source.chartnum ?? 1) : 1,
    indiaAyanamsa: saved ? (source.indiaAyanamsa ?? source.options?.indiaAyanamsa ?? "lahiri") : "lahiri",
    indiaNodeType: saved ? (source.indiaNodeType ?? source.options?.indiaNodeType ?? "mean") : "mean",
    indiaHsys: saved ? (source.indiaHsys ?? source.options?.indiaHsys ?? source.hsys ?? 0) : 0,
    hsys: saved ? (source.indiaHsys ?? source.options?.indiaHsys ?? source.hsys ?? 0) : 0,
    techniqueScope: "indiazeri",
  };
}

function chartValid(value: any): boolean {
  const objects = Array.isArray(value?.chart?.objects) ? value.chart.objects : [];
  const has = (names: string[]) => objects.some((object: any) => names.includes(object?.id) && Number.isFinite(object.lon));
  return has(["Sun"]) && has(["Moon"]) && has(["Asc", "Ascendant", "ASC"]);
}

function inputError(params: Params): string {
  if (!parseCivilInputDate(params.date) || !parseZeriTime(params.time)) return "请选择有效的日期和时间。";
  const lat = params.latitude, lon = params.longitude;
  if (typeof lat !== "number" || !Number.isFinite(lat) || Math.abs(lat) > 90 ||
      typeof lon !== "number" || !Number.isFinite(lon) || Math.abs(lon) > 180) return "请选择有效的地点和经纬度。";
  try { chartZoneCurrentCivil(new Date(), params.zone); } catch (error) { return error instanceof Error ? error.message : String(error); }
  return "";
}

/** The election chart is independent from the natal chart and uses the frozen search basis when a row is picked. */
export function IndiaZeriWorkspace({ chart, zone }: ZeriPanelProps) {
  const [params, setParams] = useState<Params>(() => initialParams(chart, zone));
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const key = JSON.stringify(params);
  const [chartValue, setChartValue] = useState<ChartValue | null>(() =>
    zeriCaseSubtab(chart) === "indiazeri" && chartValid(chart?.result) ? { key, value: chart.result } : null);
  const [pendingKey, setPendingKey] = useState("");
  const [requestError, setRequestError] = useState<{ key: string; message: string } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchVisited, setSearchVisited] = useState(false);
  const [caseOpen, setCaseOpen] = useState(false);
  const [caseName, setCaseName] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);
  const [caseError, setCaseError] = useState("");
  const [caseMessage, setCaseMessage] = useState("");

  useEffect(() => {
    if (chartValue?.key === key) return;
    const snapshot: Params = JSON.parse(key);
    const invalid = inputError(snapshot);
    if (invalid) { setPendingKey(""); setRequestError({ key, message: invalid }); return; }
    let cancelled = false;
    const abort = new AbortController();
    setPendingKey(key);
    setRequestError(null);
    void publicApi<any>("/charts/calculate", "POST", {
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

  const recalculate = useCallback((patch: Record<string, any>) => {
    const next = { ...paramsRef.current, ...patch, techniqueScope: "indiazeri" } as Params;
    next.lat = next.gpsLat = next.latitude;
    next.lon = next.gpsLon = next.longitude;
    if (JSON.stringify(next) === JSON.stringify(paramsRef.current)) return;
    paramsRef.current = next;
    setCaseMessage("");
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
    setSearchOpen(false);
  };
  const current = chartValue?.key === key ? chartValue.value : null;
  const saveCase = async () => {
    if (!current || caseBusy) return;
    const name = caseName.trim();
    if (!name) { setCaseError("请输入事件名称。"); return; }
    setCaseBusy(true); setCaseError("");
    try {
      await archiveRepository.saveLocal({ kind: "zeri", name, params: JSON.parse(key), result: JSON.parse(JSON.stringify(current)),
        coreVersion: "zeri-india-v1", calculatedAt: new Date().toISOString() },
        { recordType: "case", name, notes: caseNotes, settings: { schema: "zeri-india-v1", module: "indiazeri" } });
      setCaseOpen(false); setCaseMessage("事盘已保存到本地档案。");
    } catch (error) { setCaseError(error instanceof Error ? error.message : String(error)); }
    finally { setCaseBusy(false); }
  };
  const controls = <div className="qimen-zeri-sidebar-extra">
    <strong>印度择日</strong>
    <Button size="sm" onClick={() => { setSearchVisited(true); setSearchOpen(true); }} variant="outline" type="button">印度择日…</Button>
    <Button size="sm" disabled={!current} onClick={() => {
      setCaseName(`印度 ${params.date} ${params.time}`); setCaseNotes(""); setCaseError(""); setCaseMessage(""); setCaseOpen(true);
    }} variant="outline" type="button">存为事盘</Button>
    
    {/* Keep dialogs inside the settings sheet so nested focus and accessibility work on phones. */}
    <XQModal open={searchOpen} keepMounted title="印度择日·择时工作台" width="min(1200px, 96vw)" className="tianxing-search-modal" onClose={() => setSearchOpen(false)}>
      {searchVisited && <IndiaZeriSearch chart={{ params }} dateStr={params.date} timeStr={params.time} zone={params.zone}
        initialScanOptions={{ ayanamsa: params.indiaAyanamsa, nodeType: params.indiaNodeType }} onPickSearch={adopt} active={searchOpen} />}
    </XQModal>
    <XQModal open={caseOpen} title="存为事盘" width={420} closable={!caseBusy} onClose={() => { if (!caseBusy) setCaseOpen(false); }} footer={<>
      <Button disabled={caseBusy} onClick={() => setCaseOpen(false)} variant="outline" type="button">取消</Button><Button variant="default" loading={caseBusy} onClick={() => void saveCase()} type="button">保存事盘</Button>
    </>}>
      <div className="tianxing-field"><label htmlFor="india-case-name">事件名称</label><XQInput id="india-case-name" aria-label="事件名称" value={caseName} maxLength={80} onChange={event => setCaseName(event.target.value)} /></div>
      <div className="tianxing-field"><label htmlFor="india-case-notes">备注</label><XQTextArea id="india-case-notes" aria-label="备注" value={caseNotes} maxLength={20000} onChange={event => setCaseNotes(event.target.value)} /></div>
      <p>{params.date} {params.time} · {params.cityName} · {params.zone}</p>
      {caseError && <ResultFeedback  error={<>{caseError}</>} />}
    </XQModal>
  </div>;
  return <section className="india-zeri-workspace" aria-label="印度择日工作台">
    <XQToastNotice message={caseMessage} tone="success" onConsumed={() => setCaseMessage("")} />
    <VedicStudio chart={{ kind: "india", name: "印度择日", params }} result={current} zeriMode sidebarExtra={controls}
      loading={pendingKey === key} error={requestError?.key === key ? requestError.message : ""} onRecalculate={recalculate} />
  </section>;
}
