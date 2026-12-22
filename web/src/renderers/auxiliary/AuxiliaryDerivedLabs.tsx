import { ResultFeedback } from "@/components/ui/feedback";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { MapPin } from "lucide-react";
import { useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { invokeAstroPredictiveNative } from "../../direction/astroPredictiveNativeRpc";
import { buildVerifiedAstroRadix } from "../astro/astroOriginalRadixParams";
import { AstroWheel } from "../astro/AstroWheel";
import type { AstroInfoDeckTab } from "../deck/astroDeckConstants";
import { useRelativeWheelSettings, toggleRelativeAspectLines } from "../relative/useRelativeWheelSettings";
import { CityPickerModal } from "../../components/CityPickerModal";
import { convertLatToStr, convertLonToStr } from "../../platform/horary/astroHelper.js";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { loadRelocationChart } from "../../ai/relocationMountComputation";
import { appendRelocationExtras } from "../../ai/relocationExtras";
import { relocationExtrasFingerprint, subscribeRelocationSettings } from "../../ai/relocationSettings";
import { TECHNIQUE_SNAPSHOT_PREPARE_EVENT, type TechniqueSnapshotPreparation } from "../../ai/prepareTechniqueSnapshot";
import { saveDerivedAstroSnapshot } from "../../ai/original/astro/derivedAstroSnapshot";
import { buildTransformedSnapshotLines } from "../../ai/original/astro/derivedAstroSpecialty";
import { sourceSignature } from "../../ai/sourceIdentity";
import { readDraconicHouseMode, type DraconicHouseMode } from "../../direction/draconicHouseSettings";
import { StudioCommandBar, StudioModeSwitch } from "../../components/workbench/StudioCommandBar";
import { StudioProActions } from "../../components/workbench/StudioProActions";
import { StudioWorkspaceShell } from "../../components/workbench/StudioWorkspaceShell";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import { useChartCrossHighlight } from "../../hooks/useChartCrossHighlight";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { useStudioPreferences } from "../../hooks/useStudioPreferences";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import { asRecord } from "../astro/astroTypes";
import { ACG_OPEN_RELOCATION_EVENT, consumePendingRelocationPlace, type AcgRelocationHandoff } from "../acg/acgRelocationBridge";
import {
  analyzeRelocationData,
  buildDraconicPlainModel,
  buildHarmonicPlainModel,
  buildRelocationPlainModel,
  buildRelocationProSummary,
} from "./auxPlainInsights";
import { AuxiliaryPlainDeck } from "./AuxiliaryPlainDeck";
import {
  QUICK_HARMONICS,
  clampHarmonic,
  formatLabNumber,
  parseLabCoordinate,
  type DerivedLabMethod,
  type DerivedLabPoint,
  type DerivedLabResult,
} from "./AuxiliaryDerivedLabsColumns";
import { AuxiliaryDerivedLabProDeck, AuxiliaryDerivedLabSettings } from "./AuxiliaryDerivedLabsViews";
import "./auxiliary-labs.css";

export function AuxiliaryDerivedLabs({
  method,
  chart,
  chartParams,
  sourceChart,
  active = true,
}: {
  method: DerivedLabMethod;
  chart: unknown;
  chartParams: Record<string, unknown>;
  sourceChart: unknown;
  active?: boolean;
  desktopFill?: boolean;
}) {
  const parentVisible = useContext(TechniqueVisibility);
  const phone = useCompactViewport("(max-width: 1023px)");
  const { viewMode, setViewMode, pinnedSidebar, togglePinnedSidebar } = useStudioPreferences("auxiliary");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const harmonicInputId = useId();
  const radix = useMemo(() => buildVerifiedAstroRadix(chart, chartParams), [chart, chartParams]);
  const [harmonic, setHarmonic] = useState("9");
  const [houseMode, setHouseMode] = useState<DraconicHouseMode>(readDraconicHouseMode);
  const [place, setPlace] = useState<{ lat: number; lon: number; name: string } | null>(() =>
    method === "relocation" ? consumePendingRelocationPlace() : null,
  );
  useEffect(() => {
    if (method !== "relocation") return undefined;
    if (active) {
      const pending = consumePendingRelocationPlace();
      if (pending) setPlace(pending);
    }
    const onHandoff = (ev: Event) => {
      const detail = (ev as CustomEvent<AcgRelocationHandoff>).detail;
      if (detail && Number.isFinite(detail.lat) && Number.isFinite(detail.lon)) {
        consumePendingRelocationPlace();
        setPlace(detail);
      }
    };
    window.addEventListener(ACG_OPEN_RELOCATION_EVENT, onHandoff);
    return () => window.removeEventListener(ACG_OPEN_RELOCATION_EVENT, onHandoff);
  }, [method, active]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [reload, setReload] = useState(0);
  const [extrasReload, setExtrasReload] = useState(0);
  const [, refreshExtrasSettings] = useState(0);
  const [inspectorTab, setInspectorTab] = useState<AstroInfoDeckTab>("info");
  const [relocProTab, setRelocProTab] = useState<"compare" | "houses" | "deck">("compare");
  const settings = useRelativeWheelSettings();

  const birthLat = parseLabCoordinate(radix.params.lat, "lat");
  const birthLon = parseLabCoordinate(radix.params.lon, "lon");
  const targetLat = place?.lat ?? birthLat;
  const targetLon = place?.lon ?? birthLon;
  const relocLat = targetLat === null ? null : convertLatToStr(Number(targetLat.toFixed(4)));
  const relocLon = targetLon === null ? null : convertLonToStr(Number(targetLon.toFixed(4)));
  const h = clampHarmonic(harmonic);
  const params = useMemo<Record<string, unknown>>(() => {
    const p = radix.params;
    return {
      ...(p.options && typeof p.options === "object" ? p.options : {}),
      ...Object.fromEntries(Object.entries(p).filter(([, value]) => value !== undefined)),
      ...(method === "harmonic"
        ? { harmonic: h, orb: 2 }
        : method === "draconic"
          ? { orb: 2, draconicHouses: houseMode }
          : { relocLat, relocLon }),
    };
  }, [radix.params, method, h, houseMode, relocLat, relocLon]);

  const source = sourceSignature(sourceChart);
  const requestKey = `${method}:${JSON.stringify(params)}:${source}:${reload}`;
  const highlight = useChartCrossHighlight(requestKey);

  type RelocationLoaded = Awaited<ReturnType<typeof loadRelocationChart>>;
  type RelocationSnapshot = Awaited<ReturnType<typeof appendRelocationExtras>>;
  const [state, setState] = useState<{
    key: string;
    result?: DerivedLabResult;
    loaded?: RelocationLoaded;
    snapshot?: RelocationSnapshot;
    error?: string;
  } | null>(null);
  const [extrasStatus, setExtrasStatus] = useState<"pending" | "complete" | "partial">("pending");
  const valid = radix.hasBirth && (method !== "relocation" || (relocLat !== null && relocLon !== null));
  const visible = active && parentVisible;
  const extrasFingerprint = method === "relocation" ? relocationExtrasFingerprint(params) : "";
  const effectKey = `${requestKey}:${extrasFingerprint}:${extrasReload}:${visible}`;
  const latestEffect = useRef(effectKey);
  latestEffect.current = effectKey;

  useEffect(
    () => (method === "relocation" && visible ? subscribeRelocationSettings(() => refreshExtrasSettings((value) => value + 1)) : undefined),
    [method, visible],
  );

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const current = () => !cancelled && latestEffect.current === effectKey;
    if (!visible) return () => { cancelled = true; controller.abort(); };
    const publish = (res: DerivedLabResult) => {
      if (method === "relocation") return;
      saveDerivedAstroSnapshot(method, res.chart, params, () => buildTransformedSnapshotLines(method, res, params), source);
    };
    if (!valid) {
      invalidateTechniqueSnapshot(method);
      return () => { cancelled = true; };
    }
    if (method === "relocation") {
      invalidateTechniqueSnapshot(method);
      setExtrasStatus("pending");
      const work = (async () => {
        const loaded =
          state?.key === requestKey && state.loaded
            ? state.loaded
            : await loadRelocationChart(asRecord(chart), params, { signal: controller.signal });
        if (!current()) throw Error("重置盘来源或地点已变化");
        setState({ key: requestKey, result: loaded.result as DerivedLabResult, loaded });
        const fingerprint = relocationExtrasFingerprint(loaded.params);
        const snapshot =
          state?.key === requestKey && state.snapshot?.complete && state.snapshot.fingerprint === fingerprint
            ? state.snapshot
            : await appendRelocationExtras(loaded.buildContent(), loaded.params, controller.signal);
        if (!current()) throw Error("重置盘来源、地点或口径已变化");
        saveTechniqueSnapshot("relocation", snapshot.content, {
          sourceSignature: source,
          relocationParams: loaded.params,
          relocationExtrasFingerprint: snapshot.fingerprint,
          partial: !snapshot.complete,
        });
        setState({ key: requestKey, result: loaded.result as DerivedLabResult, loaded, snapshot });
        setExtrasStatus(snapshot.complete ? "complete" : "partial");
      })();
      void work.catch((error) => {
        if (current()) {
          setState((previous) => ({
            ...(previous?.key === requestKey ? previous : {}),
            key: requestKey,
            error: error instanceof Error ? error.message : String(error),
          }));
        }
      });
      const prepare = (event: Event) => {
        const detail = (event as CustomEvent<TechniqueSnapshotPreparation>).detail;
        if (current() && detail?.module === "relocation" && detail.sourceSignature === source) detail.pending.push(work);
      };
      window.addEventListener(TECHNIQUE_SNAPSHOT_PREPARE_EVENT, prepare);
      return () => {
        cancelled = true;
        controller.abort();
        window.removeEventListener(TECHNIQUE_SNAPSHOT_PREPARE_EVENT, prepare);
      };
    }
    if (state?.key === requestKey && state.result) {
      publish(state.result);
      return () => { cancelled = true; };
    }
    invalidateTechniqueSnapshot(method);
    invokeAstroPredictiveNative<DerivedLabResult>("astro_predictive_native", { method, params })
      .then((res) => {
        if (!current()) return;
        const body = res?.chart?.chart;
        if (!Array.isArray(body?.objects) || !body.objects.length || !Array.isArray(body?.houses) || !body.houses.length) {
          throw new Error("派生盘结果缺少星体或宫位");
        }
        setState({ key: requestKey, result: res });
        publish(res);
      })
      .catch((error) => {
        if (current()) setState({ key: requestKey, error: error instanceof Error ? error.message : String(error) });
      });
    return () => { cancelled = true; };
  }, [effectKey, valid, visible]);

  const current = state?.key === requestKey ? state : null;
  const result = current?.result;
  const chartRecord = asRecord(chart);
  const sourceRecord = asRecord(sourceChart);
  const derivedChart = result ? { ...chartRecord, name: String(sourceRecord.name || "本命盘"), result: result.chart } : null;
  const houses: DerivedLabPoint[] = useMemo(
    () => (result?.chart?.chart?.houses || []).toSorted((a, b) => Number(a.id.replace(/\D/g, "")) - Number(b.id.replace(/\D/g, ""))),
    [result],
  );
  const title = method === "harmonic" ? "调波盘" : method === "draconic" ? "龙盘" : "重置盘";
  const isTrueNode = params.westNodeType === "true" || params.westNodeType === true;

  const relocationAnalysis = useMemo(
    () =>
      method === "relocation" && result?.chart
        ? analyzeRelocationData({
            natalChart: chart, relocChart: result.chart, birthLat, birthLon, targetLat, targetLon, placeName: place?.name,
          })
        : null,
    [method, result, chart, birthLat, birthLon, targetLat, targetLon, place?.name],
  );

  const plainModel = useMemo(() => {
    if (!result) return null;
    if (method === "relocation") {
      return buildRelocationPlainModel({
        natalChart: chart, relocChart: result.chart, birthLat, birthLon, targetLat, targetLon, placeName: place?.name,
      });
    }
    if (method === "harmonic") {
      return buildHarmonicPlainModel({
        harmonic: result.harmonic ?? h, positions: result.positions || [], conjunctions: result.conjunctions || [],
      });
    }
    return buildDraconicPlainModel({
      nodeLon: result.nodeLon, isTrueNode, houseMode, natalChart: chart,
      positions: result.positions || [], conjunctions: result.conjunctions || [],
    });
  }, [result, method, chart, birthLat, birthLon, targetLat, targetLon, place?.name, h, isTrueNode, houseMode]);

  const getSummaryText = useMemo(() => {
    if (!result) return undefined;
    return () => {
      if (method === "relocation") {
        return buildRelocationProSummary({
          natalChart: chart, relocChart: result.chart, birthLat, birthLon, targetLat, targetLon, placeName: place?.name,
        });
      }
      return buildTransformedSnapshotLines(method, result, params).join("\n");
    };
  }, [result, method, chart, birthLat, birthLon, targetLat, targetLon, place?.name, params]);

  const wheel = (
    <WorkbenchCanvas fit="square" aria-label={`${title}盘面`}>
      {!valid ? (
        <ResultFeedback compact error={radix.reason || "缺少有效出生地坐标"} />
      ) : current?.error ? (
        <ResultFeedback
          compact
          error={`${title}计算失败：${current.error}`}
          action={<ShadcnButton size="sm" variant="outline" type="button" onClick={() => setReload((v) => v + 1)}>重试</ShadcnButton>}
        />
      ) : derivedChart ? (
        <AstroWheel
          onToggleAspectLines={toggleRelativeAspectLines}
          chartData={derivedChart}
          settings={settings}
          selectedId={highlight.selectedId}
          hoveredId={highlight.hoveredId}
          highlightedAspectPair={highlight.highlightedPair}
          onSelectObject={(obj) => { if (obj?.id) highlight.toggleSelect(String(obj.id)); }}
          showToolbar={false}
          showLegend={false}
          panZoomEnabled
        />
      ) : (
        <ResultFeedback status={`正在计算${title}${method === "harmonic" ? ` H${h}` : ""}…`} />
      )}
    </WorkbenchCanvas>
  );

  const deck =
    viewMode === "plain" && plainModel ? (
      <AuxiliaryPlainDeck
        model={plainModel}
        onSwitchToPro={() => setViewMode("pro")}
        onPrimaryAction={method === "relocation" ? () => setPickerOpen(true) : undefined}
        onFocusPoint={(id) => highlight.toggleSelect(id)}
        selectedFocusId={highlight.selectedId}
        testId={`aux-${method}-plain-deck`}
      />
    ) : (
      <AuxiliaryDerivedLabProDeck
        method={method} h={h} result={result} houses={houses} derivedChart={derivedChart}
        relocationAnalysis={relocationAnalysis} relocProTab={relocProTab} setRelocProTab={setRelocProTab}
        placeName={place?.name} extrasStatus={extrasStatus} onExtrasReload={() => setExtrasReload((v) => v + 1)}
        settings={settings} inspectorTab={inspectorTab} setInspectorTab={setInspectorTab} highlight={highlight}
      />
    );

  const commandBar = (
    <StudioCommandBar
      ariaLabel={`${title}工作台控制栏`}
      left={<StudioModeSwitch value={viewMode} onChange={setViewMode} compact={phone} ariaLabel={`${title}视图模式`} />}
      center={
        method === "relocation" ? (
          <ShadcnButton type="button" size="xs" variant="outline" onClick={() => setPickerOpen(true)}>
            <MapPin size={13} aria-hidden="true" />
            <span>{place ? place.name : "出生地 · 选目标城市"}</span>
          </ShadcnButton>
        ) : method === "harmonic" ? (
          result && typeof result.harmonic === "number" ? (
            <span aria-label="当前调波结果" className="xy-telemetry-num text-xs text-xy-text-secondary">
              当前 H{result.harmonic} · 折合 {(360 / result.harmonic).toFixed(1)}°
            </span>
          ) : (
            <span className="xy-telemetry-num text-xs text-xy-text-secondary">
              {current?.error ? "计算失败" : `正在计算 H${h}…`}
            </span>
          )
        ) : (
          <span className="xy-telemetry-num text-xs text-xy-text-secondary">
            北交归零 {formatLabNumber(result?.nodeLon)}° · {houseMode === "whole" ? "整宫" : "宫头平移"}
          </span>
        )
      }
      actions={<StudioProActions compact={phone} disabled={!result} getSummaryText={getSummaryText} aiPrompt={plainModel?.aiPrompts[0]?.prompt} />}
      sidebarControl={{
        canPin: !phone, pinned: pinnedSidebar, onTogglePin: togglePinnedSidebar, drawerOpen,
        onOpenDrawer: () => setDrawerOpen(true),
        settingsLabel: method === "relocation" ? "重置地点" : "盘面参数",
      }}
    />
  );

  const cityModal = method === "relocation" ? (
    <CityPickerModal
      staged
      isOpen={pickerOpen}
      resetOnReopen
      initialCityName={place?.name || "出生地"}
      initialLatitude={targetLat ?? undefined}
      initialLongitude={targetLon ?? undefined}
      initialZone={String(radix.params.zone || "")}
      onCancel={() => setPickerOpen(false)}
      onConfirm={(location) => {
        if (Number.isFinite(location.latitude) && Math.abs(location.latitude) <= 90 &&
          Number.isFinite(location.longitude) && Math.abs(location.longitude) <= 180) {
          setPlace({ lat: location.latitude, lon: location.longitude, name: location.fullName || location.city || "重置地点" });
        }
        setPickerOpen(false);
      }}
    />
  ) : null;

  return (
    <TechniqueVisibility.Provider value={parentVisible && active}>
      <StudioWorkspaceShell
        className={`aux-derived-studio aux-derived-studio--${method}`}
        dataMode={viewMode}
        dataTestId={`aux-${method}-studio`}
        commandBar={commandBar}
        settings={
          <AuxiliaryDerivedLabSettings
            method={method} harmonicInputId={harmonicInputId} harmonic={harmonic} setHarmonic={setHarmonic}
            h={h} valid={valid} result={result} currentError={current?.error} onReload={() => setReload((v) => v + 1)}
            isTrueNode={isTrueNode} houseMode={houseMode} setHouseMode={setHouseMode}
            place={place} setPlace={setPlace} targetLat={targetLat} targetLon={targetLon}
            onOpenCityPicker={() => { setDrawerOpen(false); setPickerOpen(true); }}
          />
        }
        pinnedSidebar={!phone && pinnedSidebar}
        settingsDrawerOpen={drawerOpen}
        onSettingsDrawerClose={() => setDrawerOpen(false)}
        settingsDrawerTitle={`${title}参数`}
        stage={
          <div className="aux-lab-stage-wrap">
            {wheel}
            {method === "harmonic" ? (
              <div className="aux-lab-quick-harmonics aux-lab-quick-harmonics--stage">
                <div className="aux-lab-quick-caption">
                  <span>快捷调波数</span>
                  <span>更多谐波数 (1–360) 请在参数栏调整</span>
                </div>
                <RadioGroup<string>
                  className="aux-lab-shortcuts flex flex-wrap gap-1.5"
                  aria-label="快捷调波数"
                  value={String(h)}
                  onValueChange={setHarmonic}
                >
                  {QUICK_HARMONICS.map((value) => (
                    <RadioGroupItem
                      variant="segment"
                      nativeButton
                      render={<button type="button" />}
                      key={value}
                      value={value}
                      disabled={!valid}
                    >
                      H{value}
                    </RadioGroupItem>
                  ))}
                </RadioGroup>
              </div>
            ) : null}
          </div>
        }
        deck={deck}
        overlays={cityModal}
      />
    </TechniqueVisibility.Provider>
  );
}
