import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  resolveCollisionFreeLabels,
  type LabelInput,
} from "../components/observatory/resolveCollisionFreeLabels";
import { UNICODE_FALLBACK } from "../renderers/astro/astroConstants";
import { ASTRO_STAR_CATALOG, normalizeStarId } from "../renderers/astroSettings/astroSettingsConstants";
import type { SpaceBadgeDensity } from "../renderers/space/spaceAppearance";
import type { SpaceHoverBody } from "../renderers/space/SpaceBodyHint";
import type { SpaceGeometry } from "../renderers/space/spaceGeometry";
import type { SpaceCoordinate } from "../renderers/space/spaceProjectionModel";
import type { SpaceSkyModel } from "../renderers/space/spaceSkyModel";
import { bodyName, bodyPriority } from "./spaceDataModel";
import {
  CORE_BADGE_IDS,
  type CelestialTelemetry,
  type ProjectedBodyBadge,
  type SpaceActivePreset,
  type SpaceCameraFlight,
  type SpacePresetMode,
} from "./types";

interface OverlaySourceItem {
  body: SpaceHoverBody;
  pos: THREE.Vector3;
  symbol: string;
  name: string;
  priority: number;
}

export function buildOverlaySource(
  skyMode: boolean,
  sky: SpaceSkyModel | null,
  bodies: SpaceCoordinate[],
  bodyPositions: Map<string, THREE.Vector3>,
): OverlaySourceItem[] {
  const overlaySource: OverlaySourceItem[] = [];
  const overlayList = skyMode && sky ? sky.planets : bodies;
  for (const entry of overlayList) {
    if (!entry.id) continue;
    const pos = bodyPositions.get(entry.id);
    if (!pos) continue;
    const normId = normalizeStarId(entry.id);
    const catalogItem = ASTRO_STAR_CATALOG.find((star) => star.id === normId);
    const unicodeSym = (UNICODE_FALLBACK.planets as Record<string, string | undefined>)[normId];
    const symbol = catalogItem?.symbol || (typeof unicodeSym === "string" ? unicodeSym : "");
    overlaySource.push({
      body: entry,
      pos,
      symbol,
      name: bodyName(entry.id),
      priority: bodyPriority(entry.id),
    });
  }
  return overlaySource;
}

export function createOverlaySync(args: {
  container: HTMLDivElement;
  camera: THREE.PerspectiveCamera;
  skyMode: boolean;
  sky: SpaceSkyModel | null;
  overlaySource: OverlaySourceItem[];
  isSceneActive: () => boolean;
  badgeDensityRef: MutableRefObject<SpaceBadgeDensity>;
  selectedIdRef: MutableRefObject<string | null>;
  hoveredIdRef: MutableRefObject<string | null>;
  setCompassTelemetry: Dispatch<SetStateAction<CelestialTelemetry | null>>;
  setProjectedBadges: Dispatch<SetStateAction<ProjectedBodyBadge[]>>;
}) {
  const {
    container,
    camera,
    skyMode,
    sky,
    overlaySource,
    isSceneActive,
    badgeDensityRef,
    selectedIdRef,
    hoveredIdRef,
    setCompassTelemetry,
    setProjectedBadges,
  } = args;

  let lastHudSync = 0;
  let lastCamKey = "";
  const projVec = new THREE.Vector3();

  return (force = false) => {
    if (!isSceneActive()) return;
    const viewW = container.clientWidth;
    const viewH = container.clientHeight;
    if (viewW < 40 || viewH < 40) return;
    const now = performance.now();
    const camKey = `${camera.position.x.toFixed(1)},${camera.position.y.toFixed(1)},${camera.position.z.toFixed(1)},${viewW}x${viewH},${camera.fov.toFixed(1)}`;
    if (!force && (camKey === lastCamKey || now - lastHudSync < 65)) return;
    lastCamKey = camKey;
    lastHudSync = now;

    camera.updateMatrixWorld();
    const r = camera.position.length();
    const lonRaw = (Math.atan2(-camera.position.z, camera.position.x) * 180) / Math.PI - (sky?.offset || 0);
    const eclipticLonDeg = ((lonRaw % 360) + 360) % 360;
    const altitudeDeg = r > 1e-6 ? (Math.asin(Math.max(-1, Math.min(1, camera.position.y / r))) * 180) / Math.PI : 0;
    const baseDist = skyMode ? 475 : 316;
    const zoomPercent = Math.max(25, Math.min(400, Math.round((baseDist / Math.max(40, r)) * 100)));
    setCompassTelemetry({ eclipticLonDeg, altitudeDeg, zoomPercent });

    const density = badgeDensityRef.current;
    if (density === "none") {
      setProjectedBadges((prev) => (prev.length ? [] : prev));
      return;
    }
    const activeSelId = selectedIdRef.current;
    const activeHoverId = hoveredIdRef.current;
    const inputs: LabelInput[] = [];
    const metaById = new Map<string, OverlaySourceItem>();
    for (const item of overlaySource) {
      if (!item.body.id) continue;
      if (density === "core") {
        const normId = normalizeStarId(item.body.id);
        const isCore = CORE_BADGE_IDS.has(item.body.id) || CORE_BADGE_IDS.has(normId);
        const isFocused = item.body.id === activeSelId || item.body.id === activeHoverId;
        if (!isCore && !isFocused) continue;
      }
      projVec.copy(item.pos).project(camera);
      if (projVec.z < -1 || projVec.z > 1) continue;
      const px = (projVec.x * 0.5 + 0.5) * viewW;
      const py = (-projVec.y * 0.5 + 0.5) * viewH;
      if (px < -24 || px > viewW + 24 || py < -24 || py > viewH + 24) continue;
      const estW = Math.max(46, (item.symbol ? 16 : 0) + Array.from(item.name).length * 12 + 16);
      inputs.push({ id: item.body.id, x: px, y: py, width: estW, height: 22, priority: item.priority });
      metaById.set(item.body.id, item);
    }
    const solved = resolveCollisionFreeLabels(inputs, { width: viewW, height: viewH, padding: 14 });
    setProjectedBadges(
      solved.map((s) => {
        const meta = metaById.get(s.id)!;
        return { ...s, body: meta.body, symbol: meta.symbol, name: meta.name };
      }),
    );
  };
}

export function bindThreePointerEvents(args: {
  domElement: HTMLCanvasElement;
  controls: OrbitControls;
  camera: THREE.PerspectiveCamera;
  hoverTargets: Map<THREE.Object3D, SpaceHoverBody | SpaceHoverBody[]>;
  renderSceneRef: MutableRefObject<boolean>;
  flightRef: MutableRefObject<SpaceCameraFlight | null>;
  setHoveredBody: Dispatch<SetStateAction<SpaceHoverBody | null>>;
  setSelectedBody: Dispatch<SetStateAction<SpaceHoverBody | null>>;
  setActivePreset: Dispatch<SetStateAction<SpaceActivePreset>>;
}) {
  const {
    domElement,
    controls,
    camera,
    hoverTargets,
    renderSceneRef,
    flightRef,
    setHoveredBody,
    setSelectedBody,
    setActivePreset,
  } = args;

  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  const pickables = [...hoverTargets.keys()];

  const clearHover = () => {
    setHoveredBody(null);
    domElement.style.cursor = "";
  };

  const pickBodyAt = (clientX: number, clientY: number, isTouch = false): SpaceHoverBody | null => {
    const rect = domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.params.Points = { threshold: isTouch ? 4.2 : 2.6 };
    raycaster.setFromCamera(mouse, camera);
    for (const { object, index } of raycaster.intersectObjects(pickables, false)) {
      if (!object.visible || object.parent?.visible === false) continue;
      const target = hoverTargets.get(object);
      const body = Array.isArray(target) ? target[index ?? -1] : target;
      if (body) return body;
    }
    return null;
  };

  let pointerDownPos: { x: number; y: number; pointerType: string } | null = null;
  const onPointerDown = (evt: PointerEvent) => {
    pointerDownPos = { x: evt.clientX, y: evt.clientY, pointerType: evt.pointerType };
  };
  const onPointerUp = (evt: PointerEvent) => {
    if (!pointerDownPos || !renderSceneRef.current) return;
    const distMoved = Math.hypot(evt.clientX - pointerDownPos.x, evt.clientY - pointerDownPos.y);
    const isTouch = pointerDownPos.pointerType === "touch";
    pointerDownPos = null;
    if (distMoved > 6 || (evt.button !== 0 && !isTouch)) return;
    const body = pickBodyAt(evt.clientX, evt.clientY, isTouch);
    if (body) setSelectedBody((prev) => (prev?.id === body.id ? null : body));
    else setSelectedBody(null);
  };
  const onPointerMove = (evt: PointerEvent) => {
    if (evt.pointerType === "touch" || evt.buttons || !renderSceneRef.current) return;
    const body = pickBodyAt(evt.clientX, evt.clientY, false);
    if (body) {
      domElement.style.cursor = "pointer";
      setHoveredBody(body);
      return;
    }
    clearHover();
  };
  const onControlStart = () => {
    flightRef.current = null;
    clearHover();
    setActivePreset(null);
  };

  domElement.addEventListener("pointermove", onPointerMove);
  domElement.addEventListener("pointerdown", onPointerDown);
  domElement.addEventListener("pointerup", onPointerUp);
  controls.addEventListener("start", onControlStart);

  return {
    pickBodyAt: (clientX: number, clientY: number) => pickBodyAt(clientX, clientY, false),
    unbind: () => {
      controls.removeEventListener("start", onControlStart);
      domElement.removeEventListener("pointermove", onPointerMove);
      domElement.removeEventListener("pointerdown", onPointerDown);
      domElement.removeEventListener("pointerup", onPointerUp);
    },
  };
}

export function computeOrbitPresetDestination(
  mode: SpacePresetMode,
  distance: number,
  skyMode: boolean,
  skyOffset: number,
  geometry: SpaceGeometry,
): THREE.Vector3 {
  if (mode === "top") return new THREE.Vector3(0, distance, 0.1);
  if (mode === "side") return new THREE.Vector3(0, 10, 320);
  if (mode === "north" && geometry.equator) return new THREE.Vector3(...geometry.equator).multiplyScalar(distance);
  if (mode === "asc" && geometry.ascendant) {
    return new THREE.Vector3(
      geometry.ascendant[0] * Math.cos(Math.PI / 12),
      Math.sin(Math.PI / 12),
      geometry.ascendant[2] * Math.cos(Math.PI / 12),
    ).multiplyScalar(distance);
  }
  if (mode === "vernal") {
    const longitude = (skyOffset * Math.PI) / 180;
    return new THREE.Vector3(Math.cos(longitude) * distance, 0, -Math.sin(longitude) * distance);
  }
  if (skyMode) return new THREE.Vector3(336, 336, 0);
  return new THREE.Vector3(0, 180, 260);
}
