import { SectionHeader } from "@/components/shared/SectionHeader";
import { Button as ShadcnButton } from "@/components/ui/button";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { AcgReferenceWorkbench } from "./AcgReferenceWorkbench.jsx";
import { AcgExploreDeck, type AcgLiveState } from "./AcgExploreDeck";
import type { AcgCityItem, AcgThemeId } from "./acgThemePresets";
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import {
  AcgD3Map, AcgReferencePanel,
  getAllLines, getAsteroidLines,
  setAcgSnapshot, clearAcgSnapshot, buildAcgSectionText,
  findAcgData, findAcgPointReport, isRealAcgPointReport, acgMissingInputs, acgRequestParams, acgLineRows,
  type AcgPointReport,
} from "../../platform/acg";
import {
  ACG_LINE_SOURCE_NOTE,
  MUNDANE_EVENT_ROUTE,
  isRealMundaneEvent,
  unwrapAcgRpcResult,
  useNativeAcg,
  type AcgPanelProps,
  type MundaneEvent,
} from "./acgPanelHelpers";
import {
  AcgBirthSummary,
  AcgLineSelector,
  AcgLineTable,
  AcgMundaneEventCard,
  AcgNotice,
  AcgPointAnalysisCard,
} from "./AcgLegacySections";

export type { AcgPanelProps, MundaneEvent };

interface AcgWorkbenchController {
  selectCity: (city: AcgCityItem) => void;
  retryPoint: () => void;
  focusBirth: () => void;
}

export function AcgPanel(props: AcgPanelProps) {
  const hostData = useMemo(() => findAcgData(props.chart), [props.chart]);
  const pointReport = useMemo(() => findAcgPointReport(props.chart), [props.chart]);
  const controllerRef = useRef<AcgWorkbenchController | null>(null);
  const [userTheme, setUserTheme] = useState<AcgThemeId | null>(null);
  const [liveState, setLiveState] = useState<AcgLiveState>(() => ({
    acgData: hostData ?? null,
    acgPending: !hostData,
    visibleLineCount: 20,
    totalLineCount: 60,
    themeFilter: "core",
    userLinesSet: new Set(getAllLines()),
    clickMarker: null,
    selectedCity: null,
    pointReport: pointReport ?? null,
    pointLoading: false,
    pointError: "",
  }));

  const handleSelectCity = useCallback((city: AcgCityItem) => {
    controllerRef.current?.selectCity(city);
  }, []);

  const handleRetryPoint = useCallback(() => {
    controllerRef.current?.retryPoint();
  }, []);

  if (props.referenceLayout) {
    return (
      <DualPersonaStudioFrame
        studio="auxiliary"
        title="占星地图（ACG）"
        guideSummary="按你的真实本命角化线探索全球城市，点击地图或搜索城市即可查看当地契合度与迁移四轴。"
        commandCenter={<span className="text-xs text-xy-text-secondary">地理占星 · 全球城市探索与本命角化走线</span>}
        aiPrompt="请结合我当前占星地图的本命角化走线，分析最适合我事业发展、感情人缘与长期居住的城市方向。"
        testId="aux-acg-studio"
        plainDeck={({ setViewMode }) => (
          <AcgExploreDeck
            live={liveState}
            onSelectCity={handleSelectCity}
            onRetryPoint={handleRetryPoint}
            onSwitchToPro={() => {
              setUserTheme("all");
              setViewMode("pro");
            }}
            testId="aux-acg-plain-deck"
          />
        )}
      >
        {({ viewMode }) => {
          const activeTheme: AcgThemeId = userTheme ?? (viewMode === "pro" ? "all" : "core");
          return (
            <AcgReferenceWorkbench
              {...props}
              viewMode={viewMode}
              themeFilter={activeTheme}
              onThemeChange={setUserTheme}
              controllerRef={controllerRef}
              onLiveStateChange={setLiveState}
            />
          );
        }}
      </DualPersonaStudioFrame>
    );
  }
  return <LegacyAcgPanel {...props} />;
}

function LegacyAcgPanel({ chart, dateStr, timeStr, zone, lon, lat }: AcgPanelProps) {
  const input = useMemo(() => ({ chart, dateStr, timeStr, zone, lon, lat }), [chart, dateStr, timeStr, zone, lon, lat]);
  const hostData = useMemo(() => findAcgData(chart), [chart]);
  const realPointReport = useMemo(() => findAcgPointReport(chart), [chart]);
  const missing = useMemo(() => acgMissingInputs(input), [input]);
  const params = useMemo(() => (missing.length ? null : acgRequestParams(input)), [input, missing.length]);
  const native = useNativeAcg(hostData, params);
  const effectiveChart = useMemo(
    () => (native.data ? { kind: "acg", result: { acg: native.data } } : chart),
    [native.data, chart],
  );
  const data = useMemo(() => findAcgData(effectiveChart), [effectiveChart]);

  const [lines, setLines] = useState<string[]>(() => getAllLines());
  const [projection, setProjection] = useState<"equirect" | "mercator" | "orthographic">("equirect");
  const [showLabels, setShowLabels] = useState(true);
  const [refOpen, setRefOpen] = useState(false);
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [clickMarker, setClickMarker] = useState<{ lat: number; lon: number } | null>(null);
  const [nativePoint, setNativePoint] = useState<{ report: AcgPointReport | null; error: string | null; pending: boolean }>({
    report: null, error: null, pending: false,
  });
  const [eventKind, setEventKind] = useState<string>("");
  const [eventDirection, setEventDirection] = useState<"next" | "prev">("next");
  const [mundane, setMundane] = useState<{ data: MundaneEvent | null; error: string | null; pending: boolean }>({
    data: null, error: null, pending: false,
  });
  const effectivePointReport = realPointReport || nativePoint.report;

  const linesSet = useMemo(() => new Set(lines), [lines]);
  const rows = useMemo(() => (data ? acgLineRows(data, lines) : []), [data, lines]);

  const handleMapClick = (la: number, lo: number) => {
    setClickMarker({ lat: la, lon: lo });
    setNativePoint({ report: null, error: null, pending: false });
    if (realPointReport || !params) return;
    setNativePoint({ report: null, error: null, pending: true });
    invokeUniversalBackendRpc<unknown>("/location/acgpoint", {
      ...params, clickLat: la, clickLon: lo, orb: 2, hsys: "placidus",
    })
      .then((response) => {
        const payload = unwrapAcgRpcResult(response);
        if (isRealAcgPointReport(payload)) setNativePoint({ report: payload, error: null, pending: false });
        else setNativePoint({ report: null, error: "暂未取到落点报告", pending: false });
      })
      .catch((reason) => {
        setNativePoint({ report: null, error: reason instanceof Error ? reason.message : String(reason), pending: false });
      });
  };

  const queryMundaneEvent = (kind: string, direction: "next" | "prev") => {
    setMundane({ data: null, error: null, pending: false });
    if (!kind) return;
    const fromDate = String(dateStr || "").trim().replace(/-/g, "/");
    if (!fromDate) {
      setMundane({ data: null, error: "暂无数据：缺少出生日期。", pending: false });
      return;
    }
    setMundane({ data: null, error: null, pending: true });
    invokeUniversalBackendRpc<unknown>(MUNDANE_EVENT_ROUTE, { kind, direction, fromDate, zone: zone || "" })
      .then((response) => {
        const payload = unwrapAcgRpcResult(response);
        if (payload && typeof payload === "object" && !Array.isArray(payload) && "err" in payload && (payload as Record<string, unknown>).err !== undefined) {
          setMundane({
            data: null,
            error: `未命中：自 ${fromDate} 起「${direction === "next" ? "之后" : "之前"}」无该世运事件。`,
            pending: false,
          });
          return;
        }
        if (isRealMundaneEvent(payload)) {
          setMundane({ data: payload, error: null, pending: false });
          return;
        }
        setMundane({ data: null, error: "暂无数据：暂未查到该事件时刻。", pending: false });
      })
      .catch((reason) => {
        setMundane({
          data: null,
          error: `计算暂未完成：${reason instanceof Error ? reason.message : String(reason)}`,
          pending: false,
        });
      });
  };

  useEffect(() => {
    if (!data) return undefined;
    const detach = registerAiSnapshot("acg.map", () => {
      setAcgSnapshot(data, {
        pointReport: effectivePointReport || null,
        paranMode: "off",
        showStarParans: false,
        showLS: false,
        showGeodetic: false,
        geodeticZero: "",
      });
      const text = buildAcgSectionText();
      clearAcgSnapshot();
      return text ? { id: "acg.map", title: "占星地图（ACG）", text } : null;
    });
    return detach;
  }, [data, effectivePointReport]);

  const toggleLine = (lineId: string) => {
    setLines((prev) => (prev.includes(lineId) ? prev.filter((id) => id !== lineId) : prev.concat([lineId])));
  };

  return (
    <div className="acg-panel" style={{ display: "flex", flexDirection: "column", gap: 6, padding: "10px 12px", minHeight: 0 }}>
      <header style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <div style={{ fontWeight: 600, fontSize: 15 }}>占星地图（ACG）</div>
        <div style={{ fontSize: 11, opacity: 0.6 }}>行星线</div>
      </header>

      <AcgBirthSummary dateStr={dateStr} timeStr={timeStr} zone={zone} lon={lon} lat={lat} />

      {missing.length ? (
        <AcgNotice
          title="暂无数据"
          body={`缺 ${missing.join("、")}：占星地图需要出生日期、时刻、时区与经纬度齐全；缺任一项暂不绘图。`}
        />
      ) : null}

      <AcgMundaneEventCard
        dateStr={dateStr}
        eventKind={eventKind}
        eventDirection={eventDirection}
        mundane={mundane}
        onKindChange={(next) => {
          setEventKind(next);
          queryMundaneEvent(next, eventDirection);
        }}
        onDirectionChange={(next) => {
          setEventDirection(next);
          if (eventKind) queryMundaneEvent(eventKind, next);
        }}
      />

      {!missing.length && !data ? (
        <AcgNotice title="暂无 ACG 线数据" body={ACG_LINE_SOURCE_NOTE} extra={
          <>
            <div style={{ marginTop: 6, fontSize: 12 }}>
              ACG 线按出生时地实时计算；暂未生成时将提示暂无数据。
            </div>
            {native.pending ? <div style={{ marginTop: 6, fontSize: 12 }}>推算中…</div> : null}
            {native.error ? (
              <div style={{ marginTop: 6, fontSize: 12, color: "var(--xy-warning)" }}>
                计算暂未完成：{native.error}
              </div>
            ) : null}
          </>
        } />
      ) : null}

      {!missing.length && data ? (
        <>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {(["equirect", "mercator", "orthographic"] as const).map((p) => (
              <ShadcnButton size="xs" variant="outline" key={p} type="button" aria-pressed={projection === p} className={projection === p ? "border-xy-accent bg-xy-accent-soft text-xy-accent" : undefined} onClick={() => setProjection(p)}>
                {p === "equirect" ? "等距投影" : p === "mercator" ? "墨卡托" : "球面正射"}
              </ShadcnButton>
            ))}
            <ShadcnButton size="xs" variant="outline" type="button" aria-pressed={showLabels} className={showLabels ? "border-xy-accent bg-xy-accent-soft text-xy-accent" : undefined} onClick={() => setShowLabels((v) => !v)}>
              {showLabels ? "标注开" : "标注关"}
            </ShadcnButton>
          </div>

          <AcgD3Map
            value={data}
            lines={linesSet}
            projection={projection}
            mapStyle="classic"
            showGeo
            showLabels={showLabels}
            height={420}
            clickMarker={clickMarker}
            onMapClick={handleMapClick}
          />

          <SectionHeader title="行星线选择" className="mt-2 mb-1" />
          <AcgLineSelector
            lines={linesSet}
            selected={lines.length}
            open={selectorOpen}
            onToggleOpen={() => setSelectorOpen((v) => !v)}
            onToggle={toggleLine}
            onSelect={() => setLines(getAllLines().concat(getAsteroidLines().filter((l: string) => linesSet.has(l))))}
            onClear={() => setLines([])}
          />

          <SectionHeader title="行星线表与释义" className="mt-2 mb-1" />
          <AcgLineTable rows={rows} />

          <SectionHeader title="落点分析" className="mt-2 mb-1" />
          <AcgPointAnalysisCard
            clickMarker={clickMarker}
            effectivePointReport={effectivePointReport}
            nativePoint={nativePoint}
          />

          <div style={{ display: "flex", gap: 6 }}>
            <ShadcnButton size="xs" variant="outline" type="button" aria-expanded={refOpen} className={refOpen ? "border-xy-accent bg-xy-accent-soft text-xy-accent" : undefined} onClick={() => setRefOpen((v) => !v)}>
              {refOpen ? "收起参考表" : "参考表（含义速查）"}
            </ShadcnButton>
          </div>
          <AcgReferencePanel
            open={refOpen}
            activeLines={lines}
            planets={data.planets}
            onClose={() => setRefOpen(false)}
          />
        </>
      ) : null}
    </div>
  );
}
