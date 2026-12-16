import { Button as ShadcnButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TabNavigation } from "@/components/ui/tab-navigation";
import { Maximize2, Minimize2 } from "lucide-react";
import type { Dispatch, MutableRefObject, ReactNode, RefObject, SetStateAction } from "react";
import { ObservatoryCompassBar } from "../components/observatory/ObservatoryCompassBar";
import type { ResolvedSpacePalette, SpaceAppearance } from "../renderers/space/spaceAppearance";
import type { SpaceHoverBody } from "../renderers/space/SpaceBodyHint";
import type { SpaceGeometry } from "../renderers/space/spaceGeometry";
import { SpaceProjection } from "../renderers/space/SpaceProjection";
import type { SpaceCoordinate } from "../renderers/space/spaceProjectionModel";
import type { SpaceSkyModel } from "../renderers/space/spaceSkyModel";
import {
  SpaceActiveBodyHint,
  SpaceCanvasHud,
  SpaceProjectedLabels,
} from "./SpaceCanvasHud";
import { bodyName } from "./spaceDataModel";
import type {
  CelestialTelemetry,
  ProjectedBodyBadge,
  SpaceActivePreset,
  SpaceAspectRow,
  SpaceDetailState,
  SpaceOrbitEntry,
  SpacePresetMode,
} from "./types";

interface SpaceStageCardProps {
  tabsId: string;
  heading: string;
  caption?: ReactNode;
  center: string;
  headerAction?: ReactNode;
  activeTab: "3d" | "svg";
  onActiveTabChange: (tab: "3d" | "svg") => void;
  immersive: boolean;
  setImmersive: Dispatch<SetStateAction<boolean>>;
  enterImmersiveRef: RefObject<HTMLButtonElement | null>;
  exitImmersiveRef: RefObject<HTMLButtonElement | null>;
  threeContainerRef: RefObject<HTMLDivElement | null>;
  pickBodyAtRef: MutableRefObject<((clientX: number, clientY: number) => SpaceHoverBody | null) | null>;
  palette: ResolvedSpacePalette;
  phone: boolean;
  visible: boolean;
  skyMode: boolean;
  sky: SpaceSkyModel | null;
  details?: SpaceDetailState;
  webglReady: boolean | null;
  activePreset: SpaceActivePreset;
  geometry: SpaceGeometry;
  appearance: SpaceAppearance;
  compassTelemetry: CelestialTelemetry | null;
  projectedBadges: ProjectedBodyBadge[];
  hoveredBody: SpaceHoverBody | null;
  setHoveredBody: Dispatch<SetStateAction<SpaceHoverBody | null>>;
  selectedBody: SpaceHoverBody | null;
  setSelectedBody: Dispatch<SetStateAction<SpaceHoverBody | null>>;
  detailObjects: Record<string, unknown>[];
  aspects: SpaceAspectRow[];
  bodies: SpaceCoordinate[];
  orbits: SpaceOrbitEntry[];
  maxDistance: number;
  setCameraPreset: (mode: SpacePresetMode) => void;
  focusBody: (body: SpaceHoverBody) => void;
  zoomCamera: (factor: number) => void;
  setAutoRotate: (next: boolean | ((value: boolean) => boolean)) => void;
}

export function SpaceStageCard({
  tabsId,
  heading,
  caption,
  center,
  headerAction,
  activeTab,
  onActiveTabChange,
  immersive,
  setImmersive,
  enterImmersiveRef,
  exitImmersiveRef,
  threeContainerRef,
  pickBodyAtRef,
  palette,
  phone,
  visible,
  skyMode,
  sky,
  details,
  webglReady,
  activePreset,
  geometry,
  appearance,
  compassTelemetry,
  projectedBadges,
  hoveredBody,
  setHoveredBody,
  selectedBody,
  setSelectedBody,
  detailObjects,
  aspects,
  bodies,
  orbits,
  maxDistance,
  setCameraPreset,
  focusBody,
  zoomCamera,
  setAutoRotate,
}: SpaceStageCardProps) {
  const primaryCanvasHud =
    skyMode || !immersive ? (
      <SpaceCanvasHud
        skyMode={skyMode}
        webglReady={webglReady}
        activePreset={activePreset}
        geometry={geometry}
        sky={sky}
        appearance={appearance}
        onPreset={setCameraPreset}
        onToggleAutoRotate={() => setAutoRotate((a) => !a)}
        onZoom={zoomCamera}
      />
    ) : null;

  return (
    <Card className="space-stage min-w-0 gap-2 p-2" variant="default">
      <header className="space-chart-header" hidden={immersive}>
        <div className="min-w-0">
          <h3>{heading}</h3>
          <p className="space-subtitle">{caption ?? center}</p>
        </div>
        <div className="space-view-switch">
          <TabNavigation
            variant="segmented"
            shape="pill"
            fill={false}
            aria-label="观测维度选择"
            value={activeTab}
            onValueChange={onActiveTabChange}
            items={[
              {
                value: "3d",
                label: "3D 天球",
                id: `${tabsId}-view-3d-tab`,
                controlsId: `${tabsId}-view-3d-panel`,
              },
              {
                value: "svg",
                label: "正交投影",
                id: `${tabsId}-view-svg-tab`,
                controlsId: `${tabsId}-view-svg-panel`,
              },
            ]}
          />
          {activeTab === "3d" && (
            <ShadcnButton
              ref={enterImmersiveRef}
              size="icon-sm"
              aria-label="展开 3D 星盘"
              title="展开 3D 星盘 · 双击画布也可展开"
              onClick={() => setImmersive(true)}
              variant="outline"
              type="button"
            >
              <Maximize2 aria-hidden="true" />
            </ShadcnButton>
          )}
          {headerAction}
        </div>
      </header>

      <div
        className={`three-view-box ${activeTab === "3d" ? "view-visible" : "view-hidden"}`}
        data-canvas-tone={palette.themeId === "ink" ? "dark" : "light"}
        id={`${tabsId}-view-3d-panel`}
        role="tabpanel"
        aria-labelledby={`${tabsId}-view-3d-tab`}
        tabIndex={activeTab === "3d" ? 0 : -1}
      >
        <div
          ref={threeContainerRef}
          className="three-canvas-holder"
          aria-label="3D 星盘画布"
          onPointerLeave={() => setHoveredBody(null)}
          onDoubleClick={(event) => {
            const hit = pickBodyAtRef.current?.(event.clientX, event.clientY) ?? null;
            if (hit) {
              setSelectedBody(hit);
              focusBody(hit);
            } else {
              setImmersive((value) => !value);
            }
          }}
        />
        <div className="space-canvas-top-stack">
          {phone && primaryCanvasHud}
          {webglReady && compassTelemetry && (
            <ObservatoryCompassBar
              mode="celestial"
              eclipticLonDeg={compassTelemetry.eclipticLonDeg}
              altitudeDeg={compassTelemetry.altitudeDeg}
              zoomPercent={compassTelemetry.zoomPercent}
            />
          )}
        </div>
        {webglReady && (
          <SpaceProjectedLabels
            projectedBadges={projectedBadges}
            selectedBody={selectedBody}
            onHoverBody={setHoveredBody}
            onSelectAndFocus={(body) => {
              setSelectedBody(body);
              focusBody(body);
            }}
          />
        )}
        {!phone && primaryCanvasHud}

        <SpaceActiveBodyHint
          hoveredBody={hoveredBody}
          selectedBody={selectedBody}
          detailObjects={detailObjects}
          skyMode={skyMode}
          sky={sky}
          aspects={aspects}
          webglReady={webglReady}
          onFocusSelected={() => {
            if (selectedBody) focusBody(selectedBody);
          }}
          onClearSelected={() => setSelectedBody(null)}
        />

        {immersive && (
          <ShadcnButton
            ref={exitImmersiveRef}
            size="sm"
            className="space-immersive-exit"
            aria-label="退出 3D 星盘展开"
            onClick={() => setImmersive(false)}
            variant="outline"
            type="button"
          >
            <Minimize2 aria-hidden="true" />
            退出展开
          </ShadcnButton>
        )}
        {webglReady === false && (
          <div className="space-canvas-fallback">
            <p role="status">当前设备暂不支持三维视图。</p>
            {!immersive && (
              <ShadcnButton size="sm" variant="outline" type="button" onClick={() => onActiveTabChange("svg")}>
                查看正交投影
              </ShadcnButton>
            )}
          </div>
        )}
        {webglReady && skyMode && !sky && (
          <p className="space-sky-status" role="status">
            {details?.status === "loading" ? "正在读取天球数据…" : "缺少同一时刻的命盘位置，无法对齐三维天球。"}
          </p>
        )}
      </div>

      <SpaceProjection
        active={activeTab === "svg" && visible}
        panelId={`${tabsId}-view-svg-panel`}
        tabId={`${tabsId}-view-svg-tab`}
        center={center}
        bodies={bodies}
        orbits={orbits}
        maxDistance={maxDistance}
        bodyName={bodyName}
      />

      {!bodies.length && (
        <p className="space-empty-state" role="status">
          未提供有效天体空间坐标。
        </p>
      )}
    </Card>
  );
}
