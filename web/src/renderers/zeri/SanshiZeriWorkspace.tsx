import { Button } from "@/components/ui/button";
import { useCallback, useRef, useState } from "react";
import { ToastNotice } from "../../components/shared";
import { SanShiUnitedPanel } from "../sanshi/SanShiUnitedPanel";
import { SanshiZeriPanel } from "./SanshiZeriPanel";
import { useZeriSaveCase, ZeriSaveCaseModal } from "./ZeriSaveCaseModal";
import { ZeriSearchDialog } from "./ZeriSearchDialog";
import { resolveZeriInitialSeed, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import { asZeriRecord, type ZeriChartInput, type ZeriRecord } from "./zeriTypes";
import "./tianxing-zeri-workspace.css";

type Values = ZeriRecord;
interface SanshiWorkspaceParams extends ZeriRecord {
  date: string;
  time: string;
  zone: string;
  latitude?: number;
  longitude?: number;
  cityName?: string;
  place?: string;
  question?: string;
  options: Values;
}
type SanshiSource = { kind: string; params: SanshiWorkspaceParams };
const fixedOptions = { taiyiStyle: 3, taiyiTimeBasis: "direct", gameTheory: 0 };

function initialChart(chart: ZeriChartInput, zone?: string): SanshiSource {
  const { source: input, saved, geo, resolvedZone, now } = resolveZeriInitialSeed(chart, "sanshizeri", zone);
  const params: SanshiWorkspaceParams = {
    date: saved ? String(input.date || "") : now.date,
    time: saved ? String(input.time || "") : now.time,
    zone: resolvedZone,
    ...(geo.lat !== "" ? { latitude: Number(geo.lat), lat: Number(geo.lat) } : {}),
    ...(geo.lon !== "" ? { longitude: Number(geo.lon), lon: Number(geo.lon) } : {}),
    ...(geo.pos ? { cityName: geo.pos, place: geo.pos } : {}),
    gender: input.gender || "male",
    options: { ...(saved ? (asZeriRecord(input.options) ?? {}) : {}), ...fixedOptions },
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
  const [workspace, setWorkspace] = useState<SanshiWorkspaceParams>(source.params);
  const workspaceRef = useRef<SanshiWorkspaceParams>(source.params);
  const [options, setOptions] = useState<Values>(source.params.options);
  const optionsRef = useRef<Values>(source.params.options);
  const [snapshot, setSnapshot] = useState("");
  const validLocation = Number.isFinite(Number(workspace.latitude)) && Number.isFinite(Number(workspace.longitude))
    && workspace.latitude !== undefined && workspace.longitude !== undefined
    && Math.abs(Number(workspace.latitude)) <= 90 && Math.abs(Number(workspace.longitude)) <= 180;
  const caseArchive = useZeriSaveCase({
    schema: "zeri-sanshi-v1",
    module: "sanshizeri",
    buildPayload: () => snapshot && validLocation ? {
      params: JSON.parse(JSON.stringify({ ...workspaceRef.current, options: optionsRef.current })),
      result: { snapshot },
    } : null,
  });

  const changeWorkspace = useCallback((origin: unknown, patch: Record<string, string | number>) => {
    if (origin !== sourceRef.current) return;
    const next: SanshiWorkspaceParams = { ...workspaceRef.current, ...patch };
    workspaceRef.current = next;
    setWorkspace(next); setSnapshot(""); caseArchive.clearMessage();
  }, []);
  const changeOptions = useCallback((origin: unknown, values: Record<string, string | number | boolean>) => {
    if (origin !== sourceRef.current) return;
    const next = { ...values, ...fixedOptions };
    if (JSON.stringify(next) === JSON.stringify(optionsRef.current)) return;
    optionsRef.current = next;
    setOptions(next); setSnapshot(""); caseArchive.clearMessage();
  }, []);
  const changeSnapshot = useCallback((origin: unknown, value: string) => {
    if (origin === sourceRef.current) setSnapshot(value);
  }, []);
  const adopt = (payload: ZeriAdoptPayload, frozen: Values) => {
    const nextOptions: Values = { ...optionsRef.current, ...frozen,
      guireng: frozen.guirengType ?? optionsRef.current.guireng,
      yueJiangMethod: frozen.yueMode ?? optionsRef.current.yueJiangMethod,
      ...fixedOptions };
    const nextParams: SanshiWorkspaceParams = { ...workspaceRef.current, date: payload.dateStr, time: payload.timeStr, zone: payload.zone,
      ...(payload.latitude !== undefined ? { latitude: payload.latitude, lat: payload.latitude } : {}),
      ...(payload.longitude !== undefined ? { longitude: payload.longitude, lon: payload.longitude } : {}),
      ...(payload.pos ? { cityName: payload.pos, place: payload.pos } : {}), options: nextOptions };
    const nextSource: SanshiSource = { kind: "sanshi", params: nextParams };
    sourceRef.current = nextSource; workspaceRef.current = nextParams; optionsRef.current = nextOptions;
    setSnapshot(""); setWorkspace(nextParams); setOptions(nextOptions); setSource(nextSource); caseArchive.clearMessage();
  };
  const controls = <div className="qimen-zeri-sidebar-extra"><strong>三式择日</strong>
    <ZeriSearchDialog label="三式择日…" title="三式择日·择时工作台">
      {close => <SanshiZeriPanel compact chart={{ params: workspace }} dateStr={workspace.date} timeStr={workspace.time}
        zone={workspace.zone} initialScanOptions={scanOptions(options)} onPickSearch={(payload, pickedOptions) => {
          adopt(payload, pickedOptions);
          close();
        }} />}
    </ZeriSearchDialog>
    <Button size="sm" disabled={!snapshot || !validLocation} onClick={() => caseArchive.openWith(`三式 ${workspaceRef.current.date} ${workspaceRef.current.time}`)} variant="outline" type="button">存为事盘</Button>
    {/* Keep dialogs inside the settings sheet so nested focus and accessibility work on phones. */}
    <ZeriSaveCaseModal controller={caseArchive} idPrefix="sanshi-case" summary={`${workspace.date} ${workspace.time} · ${workspace.cityName || workspace.place || ""} · ${workspace.zone}`} />
  </div>;
  return <section aria-label="三式择日工作台">
    <ToastNotice message={caseArchive.message} tone="success" onConsumed={caseArchive.clearMessage} />
    <SanShiUnitedPanel chart={source} dateStr={source.params.date} timeStr={source.params.time} zone={source.params.zone}
      lat={source.params.latitude} lon={source.params.longitude} question={source.params.question}
      onWorkspaceChange={changeWorkspace} onOptionsChange={changeOptions} onSnapshotChange={changeSnapshot}
      sidebarExtra={controls} zeriMode />
  </section>;
}
