import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Button } from "@/components/ui/button";
import { useCallback, useEffect, useRef, useState } from "react";
import { XQInput, XQModal, XQTextArea, XQToastNotice } from "../../components/xq-ui";
import { archiveRepository } from "../../archive/repository";
import { calculateChartNative } from "../../platform/tauriBridge";
import { zeriCaseSubtab } from "../../platform/zeri/zeriCase";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { QiZhengStudio } from "../qizheng/QiZhengStudio";
import { qizhengKinDayBoundaryOptions } from "../qizheng/qizhengGlobalSettings";
import { QizhengZeriPanel } from "./QizhengZeriPanel";
import { zeriGeoFromChart, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import "./TianxingZeriWorkspace.css";

type Params = Record<string, any> & { date: string; time: string; zone: string };

function initialParams(chart: any, zone?: string): Params {
  const source = chart?.params || {};
  const geo = zeriGeoFromChart(chart);
  const resolvedZone = String(zone || source.zone || "+08:00");
  let moment = { date: "", time: "" };
  try { moment = chartZoneCurrentCivil(new Date(), resolvedZone); } catch { /* The editor will report an invalid zone. */ }
  const saved = zeriCaseSubtab(chart) === "qizhengzeri";
  return {
    ...(saved ? source : {}),
    date: saved && source.date ? String(source.date) : moment.date,
    time: saved && source.time ? String(source.time) : moment.time,
    zone: resolvedZone,
    latitude: geo.lat === "" ? "" : Number(geo.lat), longitude: geo.lon === "" ? "" : Number(geo.lon),
    cityName: geo.pos, place: geo.pos,
    gender: saved ? (source.gender ?? "male") : "male",
    doubingSu28: saved ? (source.doubingSu28 ?? 2) : 2,
    guolaoNodeType: saved ? (source.guolaoNodeType || "mean") : "mean",
    guolaoLilithType: saved ? (source.guolaoLilithType || "mean") : "mean",
    chartStyle: saved ? (source.chartStyle || "moira") : "moira",
  };
}

/** An independent election chart; a picked scan row restores its frozen calculation basis. */
export function QizhengZeriWorkspace({ chart, zone }: ZeriPanelProps) {
  const [params, setParams] = useState<Params>(() => initialParams(chart, zone));
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const [currentResult, setCurrentResult] = useState<any | null>(null);
  const [legacyResult, setLegacyResult] = useState<{ key: string; value: any } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchVisited, setSearchVisited] = useState(false);
  const [caseOpen, setCaseOpen] = useState(false);
  const [caseName, setCaseName] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);
  const [caseError, setCaseError] = useState("");
  const [caseMessage, setCaseMessage] = useState("");
  const legacy = params.chartStyle === "qizhengkin" || params.chartStyle === "vertical";
  const legacyKey = JSON.stringify(params);
  useEffect(() => {
    if (!legacy || !params.date || !params.time || !params.zone || params.latitude === "" || params.longitude === "") return;
    let cancelled = false;
    const request: Params = JSON.parse(legacyKey);
    void calculateChartNative<any>({ kind: "qizhengkin", name: "七政择日", params: {
      ...request, hsys: typeof request.hsys === "number" ? request.hsys : undefined,
      options: { ...request.options, ...qizhengKinDayBoundaryOptions(request) },
    } })
      .then(data => { if (!cancelled) setLegacyResult({ key: legacyKey, value: data?.result || null }); })
      .catch(() => { if (!cancelled) setLegacyResult(null); });
    return () => { cancelled = true; };
  }, [legacy, legacyKey]);
  const result = legacy && legacyResult?.key === legacyKey ? legacyResult.value : null;
  const chartReady = useCallback((value: any | null) => setCurrentResult((previous: any | null) => previous === value ? previous : value), []);
  const recalculate = useCallback((patch: Record<string, any>) => {
    const next = { ...paramsRef.current, ...patch };
    if (JSON.stringify(next) === JSON.stringify(paramsRef.current)) return;
    paramsRef.current = next;
    setCurrentResult(null);
    setCaseMessage("");
    setParams(next);
  }, []);
  const adopt = (payload: ZeriAdoptPayload, options: { su28Mode: number; nodeType: string; lilithType: string }) => {
    recalculate({ date: payload.dateStr, time: payload.timeStr, zone: payload.zone,
      ...(payload.latitude !== undefined ? { latitude: payload.latitude } : {}),
      ...(payload.longitude !== undefined ? { longitude: payload.longitude } : {}),
      ...(payload.pos ? { cityName: payload.pos, place: payload.pos }
        : ((payload.latitude !== undefined && payload.latitude !== Number(params.latitude)) ||
          (payload.longitude !== undefined && payload.longitude !== Number(params.longitude))) ? { cityName: "", place: "" } : {}),
      doubingSu28: options.su28Mode, guolaoNodeType: options.nodeType, guolaoLilithType: options.lilithType });
    setSearchOpen(false);
  };
  const saveCase = async () => {
    if (!currentResult || caseBusy) return;
    const name = caseName.trim();
    if (!name) { setCaseError("请输入事件名称。"); return; }
    setCaseBusy(true); setCaseError("");
    try {
      await archiveRepository.saveLocal({ kind: "zeri", name, params: JSON.parse(JSON.stringify(params)),
        result: JSON.parse(JSON.stringify(currentResult)), coreVersion: "zeri-qizheng-v1", calculatedAt: new Date().toISOString() },
        { recordType: "case", name, notes: caseNotes, settings: { schema: "zeri-qizheng-v1", module: "qizhengzeri" } });
      setCaseOpen(false); setCaseMessage("事盘已保存到本地档案。");
    } catch (error) { setCaseError(error instanceof Error ? error.message : String(error)); }
    finally { setCaseBusy(false); }
  };
  const controls = <div className="qimen-zeri-sidebar-extra">
    <strong>七政择日</strong>
    <Button size="sm" onClick={() => { setSearchVisited(true); setSearchOpen(true); }} variant="outline" type="button">七政择日…</Button>
    <Button size="sm" disabled={!currentResult} onClick={() => {
      setCaseName(`七政 ${params.date} ${params.time}`); setCaseNotes(""); setCaseError(""); setCaseMessage(""); setCaseOpen(true);
    }} variant="outline" type="button">存为事盘</Button>
    
    {/* Keep dialogs inside the settings sheet so nested focus and accessibility work on phones. */}
    <XQModal open={searchOpen} keepMounted title="七政择日·择时工作台" width="min(1200px, 96vw)" className="tianxing-search-modal" onClose={() => setSearchOpen(false)}>
      {searchVisited && <QizhengZeriPanel compact chart={{ params }} dateStr={params.date} timeStr={params.time} zone={params.zone}
        initialScanOptions={{ su28Mode: Number(params.doubingSu28), nodeType: params.guolaoNodeType, lilithType: params.guolaoLilithType }} onPickSearch={adopt} />}
    </XQModal>
    <XQModal open={caseOpen} title="存为事盘" width={420} closable={!caseBusy} onClose={() => { if (!caseBusy) setCaseOpen(false); }} footer={<>
      <Button disabled={caseBusy} onClick={() => setCaseOpen(false)} variant="outline" type="button">取消</Button><Button variant="default" loading={caseBusy} onClick={() => void saveCase()} type="button">保存事盘</Button>
    </>}>
      <div className="tianxing-field"><label htmlFor="qizheng-case-name">事件名称</label><XQInput id="qizheng-case-name" aria-label="事件名称" value={caseName} maxLength={80} onChange={event => setCaseName(event.target.value)} /></div>
      <div className="tianxing-field"><label htmlFor="qizheng-case-notes">备注</label><XQTextArea id="qizheng-case-notes" aria-label="备注" value={caseNotes} maxLength={20000} onChange={event => setCaseNotes(event.target.value)} /></div>
      <p>{params.date} {params.time} · {params.cityName || ""} · {params.zone}</p>
      {caseError && <ResultFeedback  error={<>{caseError}</>} />}
    </XQModal>
  </div>;
  return <section className="qizheng-fullscreen-card qizheng-zeri-workspace" aria-label="七政择日工作台">
    <XQToastNotice message={caseMessage} tone="success" onConsumed={() => setCaseMessage("")} />
    <QiZhengStudio chart={{ kind: "qizhengkin", name: "七政择日", params }} result={result}
      onRecalculate={recalculate} onChartReady={chartReady} sidebarExtra={controls} zeriMode />
  </section>;
}
