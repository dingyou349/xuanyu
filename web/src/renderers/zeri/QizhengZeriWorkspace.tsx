import { Button } from "@/components/ui/button";
import { useCallback, useEffect, useRef, useState } from "react";
import { ToastNotice } from "../../components/shared";
import { calculateChartNative } from "../../platform/tauriBridge";
import { QiZhengStudio } from "../qizheng/QiZhengStudio";
import { qizhengKinDayBoundaryOptions } from "../qizheng/qizhengGlobalSettings";
import { QizhengZeriPanel } from "./QizhengZeriPanel";
import { normalizeQizhengNodeMode, type QizhengSearchOptions } from "./QizhengZeriSearch";
import { useZeriSaveCase, ZeriSaveCaseModal } from "./ZeriSaveCaseModal";
import { ZeriSearchDialog } from "./ZeriSearchDialog";
import { resolveZeriInitialSeed, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import { asZeriRecord, type ZeriChartInput, type ZeriNativeChartResponse, type ZeriRecord } from "./zeriTypes";
import "./tianxing-zeri-workspace.css";

type Params = ZeriRecord & {
  date: string;
  time: string;
  zone: string;
  latitude: number | "";
  longitude: number | "";
  cityName: string;
  place: string;
  doubingSu28: number | string;
  guolaoNodeType: string;
  guolaoNodeMode: string;
  guolaoLilithType: string;
  chartStyle: string;
  options?: ZeriRecord;
};

function initialParams(chart: ZeriChartInput, zone?: string): Params {
  const { source, saved, geo, resolvedZone, now } = resolveZeriInitialSeed(chart, "qizhengzeri", zone);
  return {
    ...(saved ? source : {}),
    date: saved && source.date ? String(source.date) : now.date,
    time: saved && source.time ? String(source.time) : now.time,
    zone: resolvedZone,
    latitude: geo.lat === "" ? "" : Number(geo.lat), longitude: geo.lon === "" ? "" : Number(geo.lon),
    cityName: geo.pos, place: geo.pos,
    gender: saved ? (source.gender ?? "male") : "male",
    doubingSu28: saved ? (source.doubingSu28 ?? 2) : 2,
    guolaoNodeType: String(saved ? (source.guolaoNodeType || "mean") : "mean"),
    guolaoNodeMode: saved && normalizeQizhengNodeMode(source.guolaoNodeMode) === "northRahuSouthKetu" ? "north_rahu" : "north_ketu",
    guolaoLilithType: String(saved ? (source.guolaoLilithType || "mean") : "mean"),
    chartStyle: String(saved ? (source.chartStyle || "moira") : "moira"),
  };
}

/** An independent election chart; a picked scan row restores its frozen calculation basis. */
export function QizhengZeriWorkspace({ chart, zone }: ZeriPanelProps) {
  const [params, setParams] = useState<Params>(() => initialParams(chart, zone));
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const [currentResult, setCurrentResult] = useState<unknown>(null);
  const [legacyResult, setLegacyResult] = useState<{ key: string; value: unknown } | null>(null);
  const caseArchive = useZeriSaveCase({
    schema: "zeri-qizheng-v1",
    module: "qizhengzeri",
    buildPayload: () => currentResult ? { params: JSON.parse(JSON.stringify(params)), result: JSON.parse(JSON.stringify(currentResult)) } : null,
  });
  const legacy = params.chartStyle === "qizhengkin" || params.chartStyle === "vertical";
  const legacyKey = JSON.stringify(params);
  useEffect(() => {
    if (!legacy || !params.date || !params.time || !params.zone || params.latitude === "" || params.longitude === "") return;
    let cancelled = false;
    const request: Params = JSON.parse(legacyKey);
    void calculateChartNative<ZeriNativeChartResponse>({ kind: "qizhengkin", name: "七政择日", params: {
      ...request, hsys: typeof request.hsys === "number" ? request.hsys : undefined,
      options: { ...(asZeriRecord(request.options) ?? {}), ...qizhengKinDayBoundaryOptions(request) },
    } })
      .then(data => { if (!cancelled) setLegacyResult({ key: legacyKey, value: data?.result || null }); })
      .catch(() => { if (!cancelled) setLegacyResult(null); });
    return () => { cancelled = true; };
  }, [legacy, legacyKey]);
  const result = legacy && legacyResult?.key === legacyKey ? legacyResult.value : null;
  const chartReady = useCallback((value: unknown) => setCurrentResult((previous: unknown) => previous === value ? previous : value), []);
  const recalculate = useCallback((patch: ZeriRecord) => {
    const next = { ...paramsRef.current, ...patch };
    if (JSON.stringify(next) === JSON.stringify(paramsRef.current)) return;
    paramsRef.current = next;
    setCurrentResult(null);
    caseArchive.clearMessage();
    setParams(next);
  }, []);
  const adopt = (payload: ZeriAdoptPayload, options: QizhengSearchOptions) => {
    recalculate({ date: payload.dateStr, time: payload.timeStr, zone: payload.zone,
      ...(payload.latitude !== undefined ? { latitude: payload.latitude } : {}),
      ...(payload.longitude !== undefined ? { longitude: payload.longitude } : {}),
      ...(payload.pos ? { cityName: payload.pos, place: payload.pos }
        : ((payload.latitude !== undefined && payload.latitude !== Number(params.latitude)) ||
          (payload.longitude !== undefined && payload.longitude !== Number(params.longitude))) ? { cityName: "", place: "" } : {}),
      doubingSu28: options.su28Mode, guolaoNodeType: options.nodeType,
      guolaoNodeMode: options.nodeMode === "northRahuSouthKetu" ? "north_rahu" : "north_ketu", guolaoLilithType: options.lilithType });
  };
  const controls = <div className="qimen-zeri-sidebar-extra">
    <strong>七政择日</strong>
    <ZeriSearchDialog label="七政择日…" title="七政择日·择时工作台">
      {close => <QizhengZeriPanel compact chart={{ params }} dateStr={params.date} timeStr={params.time} zone={params.zone}
        initialScanOptions={{ su28Mode: Number(params.doubingSu28), nodeType: params.guolaoNodeType, nodeMode: normalizeQizhengNodeMode(params.guolaoNodeMode), lilithType: params.guolaoLilithType }}
        onPickSearch={(payload, options) => { adopt(payload, options); close(); }} />}
    </ZeriSearchDialog>
    <Button size="sm" disabled={!currentResult} onClick={() => caseArchive.openWith(`七政 ${params.date} ${params.time}`)} variant="outline" type="button">存为事盘</Button>
    {/* Keep dialogs inside the settings sheet so nested focus and accessibility work on phones. */}
    <ZeriSaveCaseModal controller={caseArchive} idPrefix="qizheng-case" summary={`${params.date} ${params.time} · ${params.cityName || ""} · ${params.zone}`} />
  </div>;
  return <section className="qizheng-fullscreen-card qizheng-zeri-workspace" aria-label="七政择日工作台">
    <ToastNotice message={caseArchive.message} tone="success" onConsumed={caseArchive.clearMessage} />
    <QiZhengStudio chart={{ kind: "qizhengkin", name: "七政择日", params }} result={result}
      onRecalculate={recalculate} onChartReady={chartReady} sidebarExtra={controls} zeriMode />
  </section>;
}
