import { useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import "./components/observatory/observatory-hud.css";
import { ResponsiveWorkbench } from "./components/workbench/ResponsiveWorkbench";
import { RESPONSIVE_QUERIES } from "./design/breakpoints";
import { useAstroChartDisplay } from "./direction/useAstroChartDisplay";
import { useCompactViewport } from "./hooks/useCompactViewport";
import { TechniqueVisibility } from "./pages/technique/TechniqueVisibility";
import { SPACE_CENTERS } from "./platform/spaceCenters";
import {
  resolveEffectiveSpaceAppearance,
  resolveSpacePalette,
  updateSpaceAppearance,
  useDocumentSpaceTheme,
  useSpaceAppearance,
} from "./renderers/space/spaceAppearance";
import type { SpaceHoverBody } from "./renderers/space/SpaceBodyHint";
import { spaceGeometry } from "./renderers/space/spaceGeometry";
import type { SpaceCoordinate } from "./renderers/space/spaceProjectionModel";
import { spaceSkyModel } from "./renderers/space/spaceSkyModel";
import "./renderers/space/space-workbench.css";
import { SpaceDetailPane } from "./space-chart/SpaceDetailPane";
import { SpaceStageCard } from "./space-chart/SpaceStageCard";
import {
  aspectRows,
  asRecord,
  bodyName,
  extractSpacePlanets,
  fin,
  lotRows,
  parseSpaceBodiesAndOrbits,
  recordList,
} from "./space-chart/spaceDataModel";
import type {
  SpaceChartProps,
  SpaceDetailState,
  SpaceLayerKey,
  SpaceLayersState,
  SpacePane,
  SpacePresetMode,
  SpaceWorkbenchSlots,
} from "./space-chart/types";
import { useSpaceThreeScene } from "./space-chart/useSpaceThreeScene";

export type { SpaceDetailState, SpacePresetMode, SpaceWorkbenchSlots };

export function SpaceChart({
  result,
  params,
  details,
  controls,
  onRetryDetails,
  heading = "3D 星盘",
  chartName,
  caption,
  headerAction,
  renderWorkbench,
}: SpaceChartProps) {
  const tabsId = useId();
  const [activeTab, setActiveTab] = useState<"3d" | "svg">("3d");
  const [immersive, setImmersive] = useState(false);
  const visible = useContext(TechniqueVisibility);
  const renderScene = visible && activeTab === "3d";
  const enterImmersiveRef = useRef<HTMLButtonElement>(null);
  const exitImmersiveRef = useRef<HTMLButtonElement>(null);
  const wasImmersive = useRef(false);

  useEffect(() => {
    if (!visible) {
      wasImmersive.current = false;
      if (immersive) setImmersive(false);
      return;
    }
    if (immersive) exitImmersiveRef.current?.focus();
    else if (wasImmersive.current) enterImmersiveRef.current?.focus();
    wasImmersive.current = immersive;
  }, [immersive, visible]);

  // 原版 5 个明细页签（信息/相位/行星/希腊点/显示）；默认「信息」。
  const [activePane, setActivePane] = useState<SpacePane>("info");
  const [hoveredBody, setHoveredBody] = useState<SpaceHoverBody | null>(null);
  const [selectedBody, setSelectedBody] = useState<SpaceHoverBody | null>(null);
  const appearance = useSpaceAppearance();
  const themeId = useDocumentSpaceTheme();
  const palette = useMemo(() => resolveSpacePalette(appearance, themeId), [appearance, themeId]);
  const effectiveAppearance = useMemo(
    () => resolveEffectiveSpaceAppearance(appearance, themeId),
    [appearance, themeId],
  );
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const display = useAstroChartDisplay();

  const [layers, setLayers] = useState<SpaceLayersState>(() => ({
    ecliptic: !details,
    equator: !details,
    horizon: !details,
    meridian: !details,
    primeVertical: !details,
  }));

  useEffect(() => {
    setSelectedBody(null);
    setHoveredBody(null);
  }, [result]);

  const { bodies, orbits, maxDistance } = useMemo(
    () => parseSpaceBodiesAndOrbits(result),
    [result],
  );
  const center =
    SPACE_CENTERS.find((item) => item.value === result.center)?.label ||
    String(result.center ?? "未提供");

  const nodesMeta = asRecord(result.nodes);
  const detailResult = details?.status === "ready" ? details.result : details ? null : result;
  const aspects = detailResult ? aspectRows(detailResult) : [];
  const lots = detailResult ? lotRows(detailResult) : [];
  const rawDetailObjects = asRecord(detailResult?.chart)?.objects;
  const detailObjects = recordList(rawDetailObjects);
  const planets = extractSpacePlanets(
    detailObjects,
    Array.isArray(rawDetailObjects),
    details,
    bodies,
  );
  const skyCoordinates =
    result.center === "geo" ? new Map(bodies.map((body) => [body.id ?? "", body])) : null;
  const readyDetailResult = details?.status === "ready" ? details.result : null;
  const geometry = useMemo(
    () => spaceGeometry(result, readyDetailResult),
    [result, readyDetailResult],
  );
  const skyMode = Boolean(details && result.center === "geo");
  const sky = useMemo(
    () =>
      skyMode && details?.status === "ready"
        ? spaceSkyModel(
            result,
            details.result,
            display.flags.includes(1) ? display.planets : [],
            display.flags.includes(2) ? display.aspects : [],
          )
        : null,
    [result, details, skyMode, display.planets, display.aspects, display.flags],
  );
  const sourceLabel = typeof result.source === "string" && result.source ? result.source : "";
  const jdValue = fin(result.jd) ? result.jd : null;

  const navigableBodies = useMemo<SpaceHoverBody[]>(() => {
    if (skyMode && sky?.planets.length) return sky.planets;
    return bodies;
  }, [skyMode, sky, bodies]);

  const {
    threeContainerRef,
    pickBodyAtRef,
    webglReady,
    activePreset,
    setActivePreset,
    projectedBadges,
    compassTelemetry,
    setCameraPreset,
    focusBody,
    focusBodyById,
    zoomCamera,
    setAutoRotate,
  } = useSpaceThreeScene({
    result,
    geometry,
    skyMode,
    sky,
    bodies,
    orbits,
    maxDistance,
    navigableBodies,
    visible,
    renderScene,
    activeTab,
    immersive,
    setImmersive,
    palette,
    appearance,
    effectiveAppearance,
    displayFlags: display.flags,
    layers,
    selectedBody,
    setSelectedBody,
    hoveredBody,
    setHoveredBody,
  });

  const toggleLayer = (k: SpaceLayerKey) => {
    setLayers((prev) => ({ ...prev, [k]: !prev[k] }));
  };

  const stage = (
    <SpaceStageCard
      tabsId={tabsId}
      heading={heading}
      caption={caption}
      center={center}
      headerAction={headerAction}
      activeTab={activeTab}
      onActiveTabChange={setActiveTab}
      immersive={immersive}
      setImmersive={setImmersive}
      enterImmersiveRef={enterImmersiveRef}
      exitImmersiveRef={exitImmersiveRef}
      threeContainerRef={threeContainerRef}
      pickBodyAtRef={pickBodyAtRef}
      palette={palette}
      phone={phone}
      visible={visible}
      skyMode={skyMode}
      sky={sky}
      details={details}
      webglReady={webglReady}
      activePreset={activePreset}
      geometry={geometry}
      appearance={appearance}
      compassTelemetry={compassTelemetry}
      projectedBadges={projectedBadges}
      hoveredBody={hoveredBody}
      setHoveredBody={setHoveredBody}
      selectedBody={selectedBody}
      setSelectedBody={setSelectedBody}
      detailObjects={detailObjects}
      aspects={aspects}
      bodies={bodies}
      orbits={orbits}
      maxDistance={maxDistance}
      setCameraPreset={setCameraPreset}
      focusBody={focusBody}
      zoomCamera={zoomCamera}
      setAutoRotate={setAutoRotate}
    />
  );

  const renderInspector = (extra?: ReactNode) => (
    <SpaceDetailPane
      tabsId={tabsId}
      activePane={activePane}
      onActivePaneChange={setActivePane}
      result={result}
      params={params}
      details={details}
      onRetryDetails={onRetryDetails}
      heading={heading}
      chartName={chartName}
      center={center}
      sourceLabel={sourceLabel}
      jdValue={jdValue}
      nodesMeta={nodesMeta}
      bodies={bodies}
      orbits={orbits}
      aspects={aspects}
      planets={planets}
      lots={lots}
      skyCoordinates={skyCoordinates}
      displayPlanets={display.planets}
      displayLots={display.lots}
      phone={phone}
      skyMode={skyMode}
      sky={sky}
      geometry={geometry}
      webglReady={webglReady}
      appearance={appearance}
      setActivePreset={setActivePreset}
      layers={layers}
      toggleLayer={toggleLayer}
      selectedBody={selectedBody}
      focusBodyById={focusBodyById}
      immersive={immersive}
      extra={extra}
    />
  );

  const inspector = renderInspector();
  if (renderWorkbench) {
    return renderWorkbench({
      stage,
      inspector,
      renderInspector,
      immersive,
      bodies: bodies as unknown as Array<SpaceCoordinate & { id: string; [key: string]: unknown }>,
      selectedBody,
      focusBodyById,
      clearSelectedBody: () => setSelectedBody(null),
      setCameraPreset,
      activePreset,
      skyMode,
      webglReady,
      aspects,
      compassTelemetry,
      appearance,
      updateAppearance: (patch) => updateSpaceAppearance((previous) => ({ ...previous, ...patch })),
      layers,
      toggleLayer,
      bodyName,
      centerLabel: center,
    });
  }

  const settingsPane = controls && !immersive ? (
    <aside className="space-chart-settings" data-workbench-settings="pane">
      {controls}
    </aside>
  ) : null;

  return (
    <ResponsiveWorkbench
      title="三维星图"
      className={`space-chart${immersive ? " is-immersive" : ""}`}
      overlayClassName="space-mobile-overlay"
      preserveStage
      settings={phone ? controls : settingsPane}
      showSettings={Boolean(controls)}
      showMobileActions={!immersive}
      desktopColumns={immersive ? undefined : controls ? "standard" : "chart-side"}
      desktopFill
      workspaceLayout="space-chart"
      workspaceLabel="3D 星盘工作台"
      stage={stage}
      detailsLabel="资料"
      details={inspector}
    />
  );
}
