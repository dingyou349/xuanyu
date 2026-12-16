import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  applySpaceAppearance,
  resizeSpaceCamera,
  setSpaceFieldOfView,
  type ResolvedSpacePalette,
  type SpaceAppearance,
  type SpaceBadgeDensity,
} from "../renderers/space/spaceAppearance";
import type { SpaceHoverBody } from "../renderers/space/SpaceBodyHint";
import type { SpaceGeometry } from "../renderers/space/spaceGeometry";
import type { SpaceCoordinate } from "../renderers/space/spaceProjectionModel";
import type { SpaceSkyModel } from "../renderers/space/spaceSkyModel";
import { buildBaseArmillaryScene, buildOrbitBodiesScene } from "./buildOrbitScene";
import { buildGeocentricSkyScene } from "./buildSkyScene";
import { prefersReducedMotion } from "./spaceDataModel";
import {
  bindThreePointerEvents,
  buildOverlaySource,
  createOverlaySync,
} from "./spaceThreeInteraction";
import {
  createAuraTexture,
  createStarSpriteTexture,
  disposeThreeScene,
  skyDirectionPosition,
} from "./threeTextures";
import type {
  CelestialTelemetry,
  ProjectedBodyBadge,
  SpaceActivePreset,
  SpaceAspectLineEntry,
  SpaceCameraFlight,
  SpaceDepthFadeItem,
  SpaceLayersState,
  SpaceOrbitEntry,
  SpaceThreeHandle,
} from "./types";

export interface MountSpaceThreeSceneArgs {
  container: HTMLDivElement;
  resultCenter: unknown;
  geometry: SpaceGeometry;
  skyMode: boolean;
  sky: SpaceSkyModel | null;
  bodies: SpaceCoordinate[];
  orbits: SpaceOrbitEntry[];
  maxDistance: number;
  palette: ResolvedSpacePalette;
  appearance: SpaceAppearance;
  effectiveAppearance: SpaceAppearance;
  displayFlags: number[];
  layers: SpaceLayersState;
  renderSceneRef: MutableRefObject<boolean>;
  layerGroupsRef: MutableRefObject<Record<string, THREE.Object3D>>;
  cameraViewRef: MutableRefObject<{ position: [number, number, number]; target: [number, number, number] } | null>;
  bodyPositionsRef: MutableRefObject<Map<string, THREE.Vector3>>;
  aspectLinesRef: MutableRefObject<SpaceAspectLineEntry[]>;
  depthFadeItemsRef: MutableRefObject<SpaceDepthFadeItem[]>;
  selectionRingRef: MutableRefObject<THREE.Group | null>;
  activeBodyIdRef: MutableRefObject<string | null>;
  badgeDensityRef: MutableRefObject<SpaceBadgeDensity>;
  hoveredIdRef: MutableRefObject<string | null>;
  selectedIdRef: MutableRefObject<string | null>;
  syncOverlayRef: MutableRefObject<((force?: boolean) => void) | null>;
  flightRef: MutableRefObject<SpaceCameraFlight | null>;
  pickBodyAtRef: MutableRefObject<((clientX: number, clientY: number) => SpaceHoverBody | null) | null>;
  threeStateRef: MutableRefObject<SpaceThreeHandle | null>;
  setWebglReady: Dispatch<SetStateAction<boolean | null>>;
  setHoveredBody: Dispatch<SetStateAction<SpaceHoverBody | null>>;
  setSelectedBody: Dispatch<SetStateAction<SpaceHoverBody | null>>;
  setActivePreset: Dispatch<SetStateAction<SpaceActivePreset>>;
  setCompassTelemetry: Dispatch<SetStateAction<CelestialTelemetry | null>>;
  setProjectedBadges: Dispatch<SetStateAction<ProjectedBodyBadge[]>>;
}

export function mountSpaceThreeScene(args: MountSpaceThreeSceneArgs): () => void {
  const {
    container,
    resultCenter,
    geometry,
    skyMode,
    sky,
    bodies,
    orbits,
    maxDistance,
    palette,
    appearance,
    effectiveAppearance,
    displayFlags,
    layers,
    renderSceneRef,
    layerGroupsRef,
    cameraViewRef,
    bodyPositionsRef,
    aspectLinesRef,
    depthFadeItemsRef,
    selectionRingRef,
    activeBodyIdRef,
    badgeDensityRef,
    hoveredIdRef,
    selectedIdRef,
    syncOverlayRef,
    flightRef,
    pickBodyAtRef,
    threeStateRef,
    setWebglReady,
    setHoveredBody,
    setSelectedBody,
    setActivePreset,
    setCompassTelemetry,
    setProjectedBadges,
  } = args;

  const { autoRotate, showEarth, showEarthAxis, virtual28, hide28, hidePolar, hideFixed, showDipperLine } = appearance;
  setHoveredBody(null);

  let glSupported = false;
  try {
    const testCanvas = document.createElement("canvas");
    glSupported = !!(
      window.WebGLRenderingContext &&
      (testCanvas.getContext("webgl") || testCanvas.getContext("experimental-webgl"))
    );
  } catch {
    glSupported = false;
  }

  if (!glSupported) {
    setWebglReady(false);
    return () => {};
  }

  const width = container.clientWidth || 560;
  const height = container.clientHeight || 440;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(palette.background);

  const camera = new THREE.PerspectiveCamera(skyMode ? appearance.fov : 45, width / height, 0.1, 2000);
  setSpaceFieldOfView(camera, skyMode ? appearance.fov : 45);
  if (cameraViewRef.current) camera.position.set(...cameraViewRef.current.position);
  else if (skyMode) {
    camera.position.copy(skyDirectionPosition(appearance.longitude + (sky?.offset || 0), appearance.latitude, 475));
  } else {
    camera.position.set(0, 180, 260);
  }

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.replaceChildren(renderer.domElement);
    setWebglReady(true);
  } catch {
    setWebglReady(false);
    return () => {};
  }

  const resizeScene = () => {
    const nextWidth = container.clientWidth;
    const nextHeight = container.clientHeight;
    if (nextWidth < 1 || nextHeight < 1) return;
    resizeSpaceCamera(camera, nextWidth / nextHeight);
    renderer.setSize(nextWidth, nextHeight);
  };
  const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resizeScene) : null;
  resizeObserver?.observe(container);
  window.addEventListener("resize", resizeScene);

  const controls = new OrbitControls(camera, renderer.domElement);
  if (cameraViewRef.current) controls.target.set(...cameraViewRef.current.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.autoRotate = autoRotate;
  controls.autoRotateSpeed = 0.72;
  controls.maxDistance = skyMode ? 900 : 600;
  controls.minDistance = 40;

  const isPaper = palette.themeId !== "ink";
  const starTexture = createStarSpriteTexture(isPaper);
  const planetAuraTexture = createAuraTexture(palette.eclipticColor, isPaper ? 0.32 : 0.48);
  const hoverTargets = new Map<THREE.Object3D, SpaceHoverBody | SpaceHoverBody[]>();
  bodyPositionsRef.current = new Map();
  aspectLinesRef.current = [];
  depthFadeItemsRef.current = [];
  flightRef.current = null;

  const { sunLight, layerGroups, selectionRing } = buildBaseArmillaryScene({
    scene,
    palette,
    isPaper,
    skyMode,
    center: resultCenter,
    showEarth,
    showEarthAxis,
    geometry,
    layers,
    hoverTargets,
    bodyPositions: bodyPositionsRef.current,
  });
  layerGroupsRef.current = layerGroups;
  selectionRingRef.current = selectionRing;

  let sceneActive = true;
  if (skyMode && sky) {
    buildGeocentricSkyScene({
      scene,
      sky,
      palette,
      isPaper,
      sunLight,
      starTexture,
      planetAuraTexture,
      displayFlags,
      virtual28,
      hide28,
      hidePolar,
      hideFixed,
      showDipperLine,
      hoverTargets,
      bodyPositions: bodyPositionsRef.current,
      aspectLines: aspectLinesRef.current,
      depthFadeItems: depthFadeItemsRef.current,
    });
  } else {
    buildOrbitBodiesScene({
      scene,
      palette,
      isPaper,
      starTexture,
      planetAuraTexture,
      bodies,
      orbits,
      maxDistance,
      hoverTargets,
      bodyPositions: bodyPositionsRef.current,
    });
  }

  const pointerBinding = bindThreePointerEvents({
    domElement: renderer.domElement,
    controls,
    camera,
    hoverTargets,
    renderSceneRef,
    flightRef,
    setHoveredBody,
    setSelectedBody,
    setActivePreset,
  });
  pickBodyAtRef.current = pointerBinding.pickBodyAt;

  const overlaySource = buildOverlaySource(skyMode, sky, bodies, bodyPositionsRef.current);
  const syncOverlayAndCompass = createOverlaySync({
    container,
    camera,
    skyMode,
    sky,
    overlaySource,
    isSceneActive: () => sceneActive,
    badgeDensityRef,
    selectedIdRef,
    hoveredIdRef,
    setCompassTelemetry,
    setProjectedBadges,
  });
  syncOverlayRef.current = syncOverlayAndCompass;

  let reqId: number | null = null;
  let setRunningRef = (_running: boolean) => {};
  const flyTo = (toPos: THREE.Vector3, toTarget: THREE.Vector3, duration = 420) => {
    if (prefersReducedMotion() || duration <= 0) {
      flightRef.current = null;
      camera.position.copy(toPos);
      controls.target.copy(toTarget);
      controls.update();
      renderer.render(scene, camera);
      syncOverlayAndCompass(true);
      return;
    }
    flightRef.current = {
      start: performance.now(),
      duration,
      fromPos: camera.position.clone(),
      toPos: toPos.clone(),
      fromTarget: controls.target.clone(),
      toTarget: toTarget.clone(),
    };
    setRunningRef(true);
  };

  const animate = () => {
    reqId = requestAnimationFrame(animate);
    const now = performance.now();
    const flight = flightRef.current;
    if (flight) {
      const raw = Math.min(1, (now - flight.start) / flight.duration);
      const eased = 1 - Math.pow(1 - raw, 3);
      camera.position.lerpVectors(flight.fromPos, flight.toPos, eased);
      controls.target.lerpVectors(flight.fromTarget, flight.toTarget, eased);
      if (raw >= 1) flightRef.current = null;
    }
    const ring = selectionRingRef.current;
    const activeId = activeBodyIdRef.current;
    const activePos = activeId ? bodyPositionsRef.current.get(activeId) : null;
    if (ring && activePos) {
      ring.visible = true;
      ring.position.copy(activePos);
      ring.quaternion.copy(camera.quaternion);
      const pulse = prefersReducedMotion() ? 1 : 1 + 0.12 * Math.sin(now * 0.0045);
      ring.scale.setScalar(pulse);
    } else if (ring) {
      ring.visible = false;
    }
    if (depthFadeItemsRef.current.length) {
      const camDir = camera.position.clone().normalize();
      for (const item of depthFadeItemsRef.current) {
        const dot = item.dir.dot(camDir);
        const t = Math.max(0, Math.min(1, (dot + 0.12) / 0.45));
        const smooth = t * t * (3 - 2 * t);
        item.material.opacity = item.backOpacity + (item.frontOpacity - item.backOpacity) * smooth;
      }
    }
    controls.update();
    renderer.render(scene, camera);
    syncOverlayAndCompass(false);
  };
  const setRunning = (running: boolean) => {
    if (running && reqId === null) reqId = requestAnimationFrame(animate);
    if (!running && reqId !== null) {
      cancelAnimationFrame(reqId);
      reqId = null;
    }
  };
  setRunningRef = setRunning;
  setRunning(renderSceneRef.current);

  threeStateRef.current = { scene, camera, renderer, controls, setRunning, flyTo };
  if (skyMode) applySpaceAppearance(scene, camera, effectiveAppearance);
  syncOverlayAndCompass(true);

  return () => {
    sceneActive = false;
    syncOverlayRef.current = null;
    flightRef.current = null;
    pickBodyAtRef.current = null;
    selectionRingRef.current = null;
    aspectLinesRef.current = [];
    depthFadeItemsRef.current = [];
    setProjectedBadges([]);
    setCompassTelemetry(null);
    cameraViewRef.current = {
      position: [camera.position.x, camera.position.y, camera.position.z],
      target: [controls.target.x, controls.target.y, controls.target.z],
    };
    setRunning(false);
    resizeObserver?.disconnect();
    window.removeEventListener("resize", resizeScene);
    pointerBinding.unbind();
    controls.dispose();
    disposeThreeScene(scene);
    renderer.dispose();
    renderer.forceContextLoss();
    if (container.contains(renderer.domElement)) container.removeChild(renderer.domElement);
    threeStateRef.current = null;
  };
}
