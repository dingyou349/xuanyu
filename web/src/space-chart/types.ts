import type { ReactNode } from "react";
import type * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { ResolvedLabel } from "../components/observatory/resolveCollisionFreeLabels";
import type { SpaceAppearance, SpaceBadgeDensity } from "../renderers/space/spaceAppearance";
import type { SpaceHoverBody } from "../renderers/space/SpaceBodyHint";
import type { SpaceCoordinate } from "../renderers/space/spaceProjectionModel";

export type SpacePresetMode = "top" | "side" | "north" | "asc" | "vernal" | "reset";
export type SpaceActivePreset = "vernal" | "north" | "top" | "asc" | "reset" | null;
export type SpaceLayerKey = "ecliptic" | "equator" | "horizon" | "meridian" | "primeVertical";
export type SpaceLayersState = Record<SpaceLayerKey, boolean>;

/**
 * 3D 星盘 5 个明细页签（信息/相位/行星/希腊点/显示）。
 */
export type SpacePane = "info" | "aspects" | "planets" | "greek" | "display";

export const SPACE_PANES: ReadonlyArray<{ key: SpacePane; label: string }> = [
  { key: "info", label: "信息" },
  { key: "aspects", label: "相位" },
  { key: "planets", label: "行星" },
  { key: "greek", label: "希腊点" },
  { key: "display", label: "显示" },
];

export const CORE_BADGE_IDS = new Set([
  "Sun",
  "Moon",
  "Ascendant",
  "ASC",
  "Asc",
  "MC",
  "Midheaven",
  "Medium Coeli",
]);

export const NEXT_BADGE_DENSITY: Record<SpaceBadgeDensity, SpaceBadgeDensity> = {
  core: "all",
  all: "none",
  none: "core",
};

export const BADGE_DENSITY_LABEL: Record<SpaceBadgeDensity, string> = {
  core: "核心标牌",
  all: "全部标牌",
  none: "隐藏标牌",
};

/** 相位角 → 中文名（只用于译名，不生成相位）。 */
export const ASPECT_LABELS: Record<number, string> = {
  0: "合相 0°",
  30: "半六分 30°",
  45: "半刑 45°",
  60: "六分 60°",
  90: "刑相 90°",
  120: "拱相 120°",
  135: "补八分 135°",
  150: "梅花 150°",
  180: "冲相 180°",
};

export interface ProjectedBodyBadge extends ResolvedLabel {
  body: SpaceHoverBody;
  symbol: string;
  name: string;
}

export interface CelestialTelemetry {
  eclipticLonDeg: number;
  altitudeDeg: number;
  zoomPercent: number;
}

export interface SpaceAspectRow {
  aId: string;
  bId: string;
  degree: number | null;
  orb: number | null;
  type: string;
}

export interface SpaceLotRow {
  id: string;
  lon: number | null;
  house: string;
}

export interface SpacePlanetRecord {
  id?: string;
  lon: number;
  lat?: number;
  dist?: number;
  distDefined?: boolean;
  speed?: number;
  lonspeed?: number;
  house?: string;
  ra?: number;
  decl?: number;
  nodeType?: string;
  nodeSource?: unknown;
}

export interface SpaceOrbitEntry {
  id: string;
  points: SpaceCoordinate[];
}

export type SpaceDetailState =
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "ready"; result: Record<string, unknown> };

export type SpaceWorkbenchSlots = {
  stage: ReactNode;
  inspector: ReactNode;
  /** Render the single `.space-detail-tabs` inspector pane with optional extra sections inline (avoids nested inspector wrappers). */
  renderInspector: (extra?: ReactNode) => ReactNode;
  immersive: boolean;
  bodies: Array<SpaceCoordinate & { id: string; [key: string]: unknown }>;
  selectedBody: SpaceHoverBody | null;
  focusBodyById: (id: string) => void;
  clearSelectedBody: () => void;
  setCameraPreset: (mode: SpacePresetMode) => void;
  activePreset: SpacePresetMode | null;
  skyMode: boolean;
  webglReady: boolean | null;
  aspects: SpaceAspectRow[];
  compassTelemetry: CelestialTelemetry | null;
  appearance: SpaceAppearance;
  updateAppearance: (patch: Partial<SpaceAppearance>) => void;
  layers: SpaceLayersState;
  toggleLayer: (k: SpaceLayerKey) => void;
  bodyName: (id: string) => string;
  centerLabel: string;
};

export interface SpaceChartProps {
  result: Record<string, unknown>;
  params?: Record<string, unknown>;
  details?: SpaceDetailState;
  controls?: ReactNode;
  onRetryDetails?: () => void;
  heading?: string;
  chartName?: string;
  caption?: ReactNode;
  headerAction?: ReactNode;
  /** A host with its own workbench can place both panes in its existing layout and sheets. */
  renderWorkbench?: (slots: SpaceWorkbenchSlots) => ReactNode;
}

export interface SpaceCameraFlight {
  start: number;
  duration: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
}

export interface SpaceAspectLineEntry {
  a: string;
  b: string;
  line: THREE.Line;
  material: THREE.LineBasicMaterial;
}

export interface SpaceDepthFadeItem {
  material: { opacity: number };
  dir: THREE.Vector3;
  frontOpacity: number;
  backOpacity: number;
}

export interface SpaceThreeHandle {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  setRunning: (running: boolean) => void;
  flyTo: (toPos: THREE.Vector3, toTarget: THREE.Vector3, duration?: number) => void;
}
