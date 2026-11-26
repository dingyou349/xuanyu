import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Button } from "@/components/ui/button";
import { useCallback, useRef, useState } from "react";
import { XQInput, XQModal, XQTextArea, XQToastNotice } from "../../components/xq-ui";
import { archiveRepository } from "../../archive/repository";
import { zeriCaseSubtab } from "../../platform/zeri/zeriCase";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { SanShiUnitedPanel } from "../sanshi/SanShiUnitedPanel";
import { SanshiZeriPanel } from "./SanshiZeriPanel";
import { zeriGeoFromChart, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import "./TianxingZeriWorkspace.css";

type Values = Record<string, any>;
const fixedOptions = { taiyiStyle: 3, taiyiTimeBasis: "direct", gameTheory: 0 };

function initialChart(chart: any, zone?: string) {
  const input = chart?.params || {};
  const saved = zeriCaseSubtab(chart) === "sanshizeri";
  const geo = zeriGeoFromChart(chart);
  const selectedZone = String(zone || input.zone || "+08:00");
  let current = { date: "", time: "" };
  try { current = chartZoneCurrentCivil(new Date(), selectedZone); } catch { /* the panel reports invalid inputs */ }
  const params: Values = {
    date: saved ? String(input.date || "") : current.date,
    time: saved ? String(input.time || "") : current.time,
    zone: selectedZone,
    ...(geo.lat !== "" ? { latitude: Number(geo.lat), lat: Number(geo.lat) } : {}),
    ...(geo.lon !== "" ? { longitude: Number(geo.lon), lon: Number(geo.lon) } : {}),
    ...(geo.pos ? { cityName: geo.pos, place: geo.pos } : {}),
    gender: input.gender || "male",
    options: { ...(saved && input.options && typeof input.options === "object" ? input.options : {}), ...fixedOptions },
  };
  return { kind: "sanshi", params };
}

function scanOptions(options: Values) {
  return { ...options, guirengType: options.guireng ?? 2,
    yueMode: options.yueJiangMethod === "jieqi" ? "jieqi" : "zhongqi" };
}

/** Three-style chart and the search dialog share the selected cast and scan settings. */
export function SanshiZeriWorkspace({ chart, zone }: ZeriPanelProps) {
  const [source, setSource] = useState(() => initialChart(chart, zone));
  const sourceRef = useRef(source);
  const [workspace, setWorkspace] = useState<Values>(source.params);
  const workspaceRef = useRef<Values>(source.params);
  const [options, setOptions] = useState<Values>(source.params.options);
  const optionsRef = useRef<Values>(source.params.options);
  const [snapshot, setSnapshot] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchVisited, setSearchVisited] = useState(false);
  const [caseOpen, setCaseOpen] = useState(false);
  const [caseName, setCaseName] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [caseError, setCaseError] = useState("");
  const [caseMessage, setCaseMessage] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);

  const changeWorkspace = useCallback((origin: any, patch: Record<string, string | number>) => {
    if (origin !== sourceRef.current) return;
    const next = { ...workspaceRef.current, ...patch };
    workspaceRef.current = next;
    setWorkspace(next); setSnapshot(""); setCaseMessage("");
  }, []);
  const changeOptions = useCallback((origin: any, values: Record<string, string | number | boolean>) => {
    if (origin !== sourceRef.current) return;
    const next = { ...values, ...fixedOptions };
    if (JSON.stringify(next) === JSON.stringify(optionsRef.current)) return;
    optionsRef.current = next;
    setOptions(next); setSnapshot(""); setCaseMessage("");
  }, []);
  const changeSnapshot = useCallback((origin: any, value: string) => {
    if (origin === sourceRef.current) setSnapshot(value);
  }, []);
  const adopt = (payload: ZeriAdoptPayload, frozen: Values) => {
    const nextOptions = { ...optionsRef.current, ...frozen,
      guireng: frozen.guirengType ?? optionsRef.current.guireng,
      yueJiangMethod: frozen.yueMode ?? optionsRef.current.yueJiangMethod,
      ...fixedOptions };
    const nextParams = { ...workspaceRef.current, date: payload.dateStr, time: payload.timeStr, zone: payload.zone,
      ...(payload.latitude !== undefined ? { latitude: payload.latitude, lat: payload.latitude } : {}),
      ...(payload.longitude !== undefined ? { longitude: payload.longitude, lon: payload.longitude } : {}),
      ...(payload.pos ? { cityName: payload.pos, place: payload.pos } : {}), options: nextOptions };
    const nextSource = { kind: "sanshi", params: nextParams };
    sourceRef.current = nextSource; workspaceRef.current = nextParams; optionsRef.current = nextOptions;
    setSnapshot(""); setWorkspace(nextParams); setOptions(nextOptions); setSource(nextSource); setCaseMessage(""); setSearchOpen(false);
  };
  const validLocation = Number.isFinite(Number(workspace.latitude)) && Number.isFinite(Number(workspace.longitude))
    && workspace.latitude !== undefined && workspace.longitude !== undefined
    && Math.abs(Number(workspace.latitude)) <= 90 && Math.abs(Number(workspace.longitude)) <= 180;
  const saveCase = async () => {
    if (!snapshot || !validLocation || caseBusy) return;
    const name = caseName.trim();
    if (!name) { setCaseError("请输入事件名称。"); return; }
    setCaseBusy(true); setCaseError("");
    try {
      const params = JSON.parse(JSON.stringify({ ...workspaceRef.current, options: optionsRef.current }));
      await archiveRepository.saveLocal({ kind: "zeri", name, params, result: { snapshot },
        coreVersion: "zeri-sanshi-v1", calculatedAt: new Date().toISOString() },
        { recordType: "case", name, notes: caseNotes, settings: { schema: "zeri-sanshi-v1", module: "sanshizeri" } });
      setCaseOpen(false); setCaseMessage("事盘已保存到本地档案。");
    } catch (error) { setCaseError(error instanceof Error ? error.message : String(error)); }
    finally { setCaseBusy(false); }
  };
  const controls = <div className="qimen-zeri-sidebar-extra"><strong>三式择日</strong>
    <Button size="sm" onClick={() => { setSearchVisited(true); setSearchOpen(true); }} variant="outline" type="button">三式择日…</Button>
    <Button size="sm" disabled={!snapshot || !validLocation} onClick={() => {
      setCaseName(`三式 ${workspaceRef.current.date} ${workspaceRef.current.time}`); setCaseNotes(""); setCaseError(""); setCaseMessage(""); setCaseOpen(true);
    }} variant="outline" type="button">存为事盘</Button>
    
    {/* Keep dialogs inside the settings sheet so nested focus and accessibility work on phones. */}
    <XQModal open={searchOpen} keepMounted title="三式择日·择时工作台" width="min(1200px, 96vw)" className="tianxing-search-modal" onClose={() => setSearchOpen(false)}>
      {searchVisited && <SanshiZeriPanel compact chart={{ params: workspace }} dateStr={workspace.date} timeStr={workspace.time}
        zone={workspace.zone} initialScanOptions={scanOptions(options)} onPickSearch={adopt} />}
    </XQModal>
    <XQModal open={caseOpen} title="存为事盘" width={420} closable={!caseBusy} onClose={() => { if (!caseBusy) setCaseOpen(false); }} footer={<>
      <Button disabled={caseBusy} onClick={() => setCaseOpen(false)} variant="outline" type="button">取消</Button><Button variant="default" loading={caseBusy} onClick={() => void saveCase()} type="button">保存事盘</Button>
    </>}>
      <div className="tianxing-field"><label htmlFor="sanshi-case-name">事件名称</label><XQInput id="sanshi-case-name" aria-label="事件名称" value={caseName} maxLength={80} onChange={event => setCaseName(event.target.value)} /></div>
      <div className="tianxing-field"><label htmlFor="sanshi-case-notes">备注</label><XQTextArea id="sanshi-case-notes" aria-label="备注" value={caseNotes} maxLength={20000} onChange={event => setCaseNotes(event.target.value)} /></div>
      <p>{workspace.date} {workspace.time} · {workspace.cityName || workspace.place || ""} · {workspace.zone}</p>
      {caseError && <ResultFeedback  error={<>{caseError}</>} />}
    </XQModal>
  </div>;
  return <section aria-label="三式择日工作台">
    <XQToastNotice message={caseMessage} tone="success" onConsumed={() => setCaseMessage("")} />
    <SanShiUnitedPanel chart={source} dateStr={source.params.date} timeStr={source.params.time} zone={source.params.zone}
      lat={source.params.latitude} lon={source.params.longitude} question={source.params.question}
      onWorkspaceChange={changeWorkspace} onOptionsChange={changeOptions} onSnapshotChange={changeSnapshot}
      sidebarExtra={controls} zeriMode />
  </section>;
}
