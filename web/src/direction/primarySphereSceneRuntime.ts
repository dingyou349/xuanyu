import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { DirectedEventMarker } from "./AstroPrimaryDirectedEventPanel";
import { originalPrimaryFrameScheduler } from "./astroPrimaryFrameScheduler";
import {
  originalPrimaryGroupVisibility,
  type OriginalPrimaryLayerKey,
} from "./astroPrimaryLayerVisibilityOriginal";
import {
  originalPrimaryViewTarget,
  primaryOuterViewFov,
  ORIGINAL_OUTER_FOV,
  type PrimaryCircleType,
  type OriginalPrimaryViewMode,
} from "./astroPrimarySphereGeometry";
import type { MotionEntry } from "./astroPrimaryTrueMotion";
import { resolvePrimarySpherePalette, type PrimarySphereThemeId } from "./primarySphereTheme";
import {
  createSphereSpriteFactories,
  type SphereGlyphPainters,
} from "./primarySphereCanvasSprites";
import {
  buildPrimarySphereFrame,
  createSphereGroups,
} from "./primarySphereFrameBuilder";
import {
  buildPrimarySpherePointLayer,
  type SphereVirtualToggles,
} from "./primarySpherePointLayer";
import { createPrimarySpherePlayback } from "./primarySpherePlayback";

export type { SphereVirtualToggles } from "./primarySpherePointLayer";

export interface PrimarySphereSceneHandle {
  start: () => void;
  reset: () => void;
  seek: (fraction: number) => void;
  view: (mode: OriginalPrimaryViewMode) => void;
  display: (focus: boolean, virtual: SphereVirtualToggles) => void;
  layers: (
    frame: Record<OriginalPrimaryLayerKey, boolean>,
    houses: boolean,
    stars: boolean,
    position: boolean,
  ) => void;
}

export interface MountPrimarySphereSceneOptions {
  target: HTMLDivElement;
  sphereTheme: PrimarySphereThemeId;
  natalRamc: number;
  latitude: number;
  obliquity: number;
  pointEps: number;
  labelTurn: number;
  eclipticLabelLon: number;
  arc: number;
  category: string;
  significatorId: string;
  markers: Array<Pick<DirectedEventMarker, "id" | "role" | "kind" | "natal">>;
  sampled?: Array<Array<{ ra: number; decl: number }>>;
  sourcePoints?: Array<{ id: string; kind: string; ra: number; decl: number; raZ?: number; declZ?: number }>;
  pickedBodies: Array<{ id: string; originalId: string; ra: number; decl: number; kind: string }>;
  labelObstacles: Array<{ kind?: string; ra: number; decl: number; raZ?: number; declZ?: number }>;
  originalHouseCusps: Array<number | null>;
  motionEntries: MotionEntry[];
  showTrueMotion: boolean;
  kind: PrimaryCircleType | null;
  significator: Pick<DirectedEventMarker, "id" | "role" | "kind" | "natal"> | undefined;
  encounter: { point: { x: number; y: number; z: number }; method: string; declError: number } | null;
  eventAnnotations: { prom: string; sig: string; coordinates: string; encounter: string } | null;
  staticMode: boolean;
  initialViewMode: OriginalPrimaryViewMode;
  initialFrameLayers: Record<OriginalPrimaryLayerKey, boolean>;
  initialShowHouses: boolean;
  initialShowStarfield: boolean;
  initialShowPosition: boolean;
  initialFocusMode: boolean;
  initialVirtualToggles: SphereVirtualToggles;
  glyphPainters: SphereGlyphPainters;
  onPick: (id: string) => void;
  onPlayingChange: (playing: boolean) => void;
  onScrubPercentChange: (percent: number) => void;
  onContextLostChange: (lost: boolean) => void;
  onWebglChange: (available: boolean) => void;
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (c.getContext("webgl2") || c.getContext("webgl") || c.getContext("experimental-webgl")),
    );
  } catch {
    return false;
  }
}

export function mountPrimarySphereScene(
  opts: MountPrimarySphereSceneOptions,
): { handle: PrimarySphereSceneHandle; dispose: () => void } | null {
  if (!hasWebGL()) {
    opts.onWebglChange(false);
    return null;
  }
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    opts.onWebglChange(false);
    return null;
  }
  opts.onWebglChange(true);

  const { target } = opts;
  const width = target.clientWidth || 540;
  const height = target.clientHeight || 390;
  const palette = resolvePrimarySpherePalette(opts.sphereTheme);
  const laneHex = opts.arc < 0 ? palette.converseLane : palette.directLane;
  const laneColor = new THREE.Color(laneHex).getHex();
  const originalRadius = Math.max(60, Math.min(width, height) / 2 - 42);
  renderer.setClearColor(new THREE.Color(palette.clearColor), 1);
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  target.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(ORIGINAL_OUTER_FOV, width / height, 0.01, 35);
  camera.position.set(2.4, 1.6, 2.75);
  const orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enableDamping = true;
  orbit.minDistance = 1.55;
  orbit.maxDistance = 9;
  scene.add(new THREE.AmbientLight(0xffffff, 0.9));

  const radius = 1.1;
  const all: THREE.Object3D[] = [];
  const spriteBase = new Map<THREE.Sprite, { x: number; y: number }>();
  let activeView: OriginalPrimaryViewMode = opts.initialViewMode;
  let viewWidth = width;
  let viewHeight = height;

  const scheduler = originalPrimaryFrameScheduler(
    (cb) => requestAnimationFrame(cb),
    (id) => cancelAnimationFrame(id),
    () => {
      if (activeView !== "center") orbit.update();
      renderer.render(scene, camera);
    },
  );
  const wake = scheduler.wake;
  let syncSpriteView = () => {};

  const applyView = (mode: OriginalPrimaryViewMode) => {
    activeView = mode;
    const vt = originalPrimaryViewTarget(mode, opts.natalRamc, opts.latitude, radius);
    orbit.enabled = mode !== "center";
    camera.fov = mode === "center" ? vt.fov : primaryOuterViewFov(vt.fov, viewWidth, viewHeight);
    camera.updateProjectionMatrix();
    camera.position.set(vt.pos.x, vt.pos.y, vt.pos.z);
    camera.up.set(vt.up.x, vt.up.y, vt.up.z);
    camera.lookAt(vt.look.x, vt.look.y, vt.look.z);
    if (mode !== "center") {
      orbit.target.set(0, 0, 0);
      orbit.update();
    }
    syncSpriteView();
    wake(3);
  };
  applyView(opts.initialViewMode);

  let centerDrag: { x: number; y: number; moved: number } | null = null;
  let suppressCenterClick = false;
  const onCenterDown = (ev: PointerEvent) => {
    if (activeView === "center") centerDrag = { x: ev.clientX, y: ev.clientY, moved: 0 };
  };
  const onCenterMove = (ev: PointerEvent) => {
    if (activeView !== "center" || !centerDrag) return;
    const dx = ev.clientX - centerDrag.x;
    const dy = ev.clientY - centerDrag.y;
    centerDrag = { x: ev.clientX, y: ev.clientY, moved: centerDrag.moved + Math.abs(dx) + Math.abs(dy) };
    const qYaw = new THREE.Quaternion().setFromAxisAngle(camera.up, -dx * 0.0045);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const qPitch = new THREE.Quaternion().setFromAxisAngle(right, -dy * 0.0045);
    camera.quaternion.premultiply(qYaw).premultiply(qPitch);
    wake(2);
  };
  const onCenterUp = () => {
    if (centerDrag && centerDrag.moved > 6) suppressCenterClick = true;
    centerDrag = null;
  };
  const onCenterWheel = (ev: WheelEvent) => {
    if (activeView !== "center") return;
    ev.preventDefault();
    camera.fov = Math.max(40, Math.min(100, camera.fov + ev.deltaY * 0.03));
    camera.updateProjectionMatrix();
    wake(2);
  };
  renderer.domElement.addEventListener("pointerdown", onCenterDown);
  renderer.domElement.addEventListener("pointermove", onCenterMove);
  renderer.domElement.addEventListener("pointerup", onCenterUp);
  renderer.domElement.addEventListener("pointerleave", onCenterUp);
  renderer.domElement.addEventListener("wheel", onCenterWheel, { passive: false });

  const groups = createSphereGroups(scene);
  let activeGroup: THREE.Group | null = null;
  const withGroup = (group: THREE.Group, create: () => void) => {
    const previous = activeGroup;
    activeGroup = group;
    try {
      create();
    } finally {
      activeGroup = previous;
    }
  };
  const add = (object: THREE.Object3D) => {
    (activeGroup ?? scene).add(object);
    all.push(object);
    if (object instanceof THREE.Sprite) spriteBase.set(object, { x: object.scale.x, y: object.scale.y });
  };
  const setLayerVisibility = (
    frame: Record<OriginalPrimaryLayerKey, boolean>,
    houses: boolean,
    stars: boolean,
    position: boolean,
  ) => {
    const visible = originalPrimaryGroupVisibility(frame, houses, stars, position);
    for (const key of Object.keys(visible) as Array<keyof typeof visible>) groups[key].visible = visible[key];
    wake(3);
  };

  const sprites = createSphereSpriteFactories({
    radius,
    originalRadius,
    palette,
    glyphPainters: opts.glyphPainters,
    add,
  });
  const { beacons, pulseTargets } = buildPrimarySphereFrame(groups, {
    scene,
    radius,
    originalRadius,
    palette,
    obliquity: opts.obliquity,
    pointEps: opts.pointEps,
    natalRamc: opts.natalRamc,
    latitude: opts.latitude,
    labelTurn: opts.labelTurn,
    eclipticLabelLon: opts.eclipticLabelLon,
    laneColor,
    kind: opts.kind,
    significatorNatal: opts.significator
      ? { ra: opts.significator.natal.ra, decl: opts.significator.natal.decl }
      : null,
    sampled: opts.sampled,
    originalHouseCusps: opts.originalHouseCusps,
    labelObstacles: opts.labelObstacles,
    withGroup,
    add,
    label: sprites.label,
    zodiacSpriteLabel: sprites.zodiacSpriteLabel,
  });
  setLayerVisibility(
    opts.initialFrameLayers,
    opts.initialShowHouses,
    opts.initialShowStarfield,
    opts.initialShowPosition,
  );

  const pointLayer = buildPrimarySpherePointLayer({
    radius,
    originalRadius,
    palette,
    sphereTheme: opts.sphereTheme,
    laneHex,
    laneColor,
    arc: opts.arc,
    category: opts.category,
    significatorId: opts.significatorId,
    markers: opts.markers,
    sourcePoints: opts.sourcePoints,
    pickedBodies: opts.pickedBodies,
    significator: opts.significator,
    encounter: opts.encounter,
    eventAnnotations: opts.eventAnnotations,
    staticMode: opts.staticMode,
    initialFocusMode: opts.initialFocusMode,
    initialVirtualToggles: opts.initialVirtualToggles,
    getActiveView: () => activeView,
    withGroup,
    add,
    sprites,
    pulseTargets,
    wake,
  });

  const onPickMove = (ev: PointerEvent) => {
    if (centerDrag) return;
    const next = pointLayer.pickAt(ev, renderer.domElement, camera, width, height);
    if (!pointLayer.setHovered(next)) return;
    renderer.domElement.style.cursor = next ? "pointer" : "";
    wake(2);
  };
  const onPickClick = (ev: MouseEvent) => {
    if (suppressCenterClick) {
      suppressCenterClick = false;
      return;
    }
    const picked = pointLayer.pickAt(ev, renderer.domElement, camera, width, height);
    if (picked) opts.onPick(picked);
  };
  renderer.domElement.addEventListener("pointermove", onPickMove);
  renderer.domElement.addEventListener("click", onPickClick);

  const playback = createPrimarySpherePlayback({
    radius,
    obliquity: opts.obliquity,
    arc: opts.arc,
    category: opts.category,
    significatorId: opts.significatorId,
    laneColor,
    palette,
    sphereTheme: opts.sphereTheme,
    promKind: pointLayer.prom?.kind,
    promEq: pointLayer.promEq,
    moving: pointLayer.moving,
    virtualPromSide: pointLayer.virtualPromSide,
    promCard: pointLayer.promCard,
    coordinateCard: pointLayer.coordinateCard,
    progress: pointLayer.progress,
    beacons,
    pulseTargets,
    motionEntries: opts.motionEntries,
    showTrueMotion: opts.showTrueMotion,
    sprites,
    add,
    wake,
    onPlayingChange: opts.onPlayingChange,
    onScrubPercentChange: opts.onScrubPercentChange,
    onResetView: () => applyView(activeView),
  });

  const onOrbitChange = () => wake(3);
  const onOrbitStart = () => wake(3);
  orbit.addEventListener("change", onOrbitChange);
  orbit.addEventListener("start", onOrbitStart);

  const onContextLost = (ev: Event) => {
    ev.preventDefault();
    scheduler.pause();
    opts.onContextLostChange(true);
    opts.onWebglChange(false);
  };
  const onContextRestored = () => {
    opts.onContextLostChange(false);
    opts.onWebglChange(true);
    scheduler.resume();
  };
  renderer.domElement.addEventListener("webglcontextlost", onContextLost);
  renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);

  syncSpriteView = () => {
    const k = activeView === "center" ? 1.35 : 1;
    for (const [sprite, base] of spriteBase) {
      sprite.scale.set(
        base.x * (sprite.userData.keepTrueMotionSize ? 1 : k),
        base.y * (sprite.userData.keepTrueMotionSize ? 1 : k),
        1,
      );
    }
    pointLayer.refreshDisplay();
  };
  syncSpriteView();
  wake(3);

  const resize =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver((entries) => {
          const newWidth = entries[0]?.contentRect.width || width;
          const newHeight = entries[0]?.contentRect.height || height;
          if (newWidth < 10 || newHeight < 10) return;
          viewWidth = newWidth;
          viewHeight = newHeight;
          renderer.setSize(newWidth, newHeight);
          camera.aspect = newWidth / newHeight;
          if (activeView !== "center") {
            camera.fov = primaryOuterViewFov(ORIGINAL_OUTER_FOV, newWidth, newHeight);
          }
          camera.updateProjectionMatrix();
          wake(3);
        });
  resize?.observe(target);

  const dispose = () => {
    scheduler.dispose();
    playback.dispose();
    resize?.disconnect();
    renderer.domElement.removeEventListener("pointermove", onPickMove);
    renderer.domElement.removeEventListener("click", onPickClick);
    renderer.domElement.style.cursor = "";
    renderer.domElement.removeEventListener("pointerdown", onCenterDown);
    renderer.domElement.removeEventListener("pointermove", onCenterMove);
    renderer.domElement.removeEventListener("pointerup", onCenterUp);
    renderer.domElement.removeEventListener("pointerleave", onCenterUp);
    renderer.domElement.removeEventListener("wheel", onCenterWheel);
    orbit.removeEventListener("change", onOrbitChange);
    orbit.removeEventListener("start", onOrbitStart);
    renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
    renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored);
    orbit.dispose();
    for (const obj of all) {
      if (obj instanceof THREE.Sprite) {
        obj.material.map?.dispose();
        obj.material.dispose();
      } else if (obj instanceof THREE.Line || obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        const mat = obj.material;
        (Array.isArray(mat) ? mat : [mat]).forEach((m) => m.dispose());
      }
    }
    renderer.dispose();
    renderer.forceContextLoss();
    if (target.contains(renderer.domElement)) target.removeChild(renderer.domElement);
  };

  return {
    handle: {
      start: playback.start,
      reset: playback.reset,
      seek: playback.seek,
      view: applyView,
      layers: setLayerVisibility,
      display: pointLayer.display,
    },
    dispose,
  };
}
