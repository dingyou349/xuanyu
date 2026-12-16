import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import * as THREE from "three";
import { normalizeStarId } from "../renderers/astroSettings/astroSettingsConstants";
import {
  applySpaceAppearance,
  updateSpaceAppearance,
  type ResolvedSpacePalette,
  type SpaceAppearance,
  type SpaceBadgeDensity,
} from "../renderers/space/spaceAppearance";
import type { SpaceHoverBody } from "../renderers/space/SpaceBodyHint";
import type { SpaceGeometry } from "../renderers/space/spaceGeometry";
import type { SpaceCoordinate } from "../renderers/space/spaceProjectionModel";
import type { SpaceSkyModel } from "../renderers/space/spaceSkyModel";
import { computeOrbitPresetDestination } from "./spaceThreeInteraction";
import { mountSpaceThreeScene } from "./spaceThreeMount";
import { orientSkyCamera, skyDirectionPosition } from "./threeTextures";
import type {
  CelestialTelemetry,
  ProjectedBodyBadge,
  SpaceActivePreset,
  SpaceAspectLineEntry,
  SpaceCameraFlight,
  SpaceDepthFadeItem,
  SpaceLayerKey,
  SpaceLayersState,
  SpaceOrbitEntry,
  SpacePresetMode,
  SpaceThreeHandle,
} from "./types";

interface UseSpaceThreeSceneArgs {
  result: Record<string, unknown>;
  geometry: SpaceGeometry;
  skyMode: boolean;
  sky: SpaceSkyModel | null;
  bodies: SpaceCoordinate[];
  orbits: SpaceOrbitEntry[];
  maxDistance: number;
  navigableBodies: SpaceHoverBody[];
  visible: boolean;
  renderScene: boolean;
  activeTab: "3d" | "svg";
  immersive: boolean;
  setImmersive: Dispatch<SetStateAction<boolean>>;
  palette: ResolvedSpacePalette;
  appearance: SpaceAppearance;
  effectiveAppearance: SpaceAppearance;
  displayFlags: number[];
  layers: SpaceLayersState;
  selectedBody: SpaceHoverBody | null;
  setSelectedBody: Dispatch<SetStateAction<SpaceHoverBody | null>>;
  hoveredBody: SpaceHoverBody | null;
  setHoveredBody: Dispatch<SetStateAction<SpaceHoverBody | null>>;
}

export function useSpaceThreeScene({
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
  displayFlags,
  layers,
  selectedBody,
  setSelectedBody,
  hoveredBody,
  setHoveredBody,
}: UseSpaceThreeSceneArgs) {
  const { autoRotate, showEarth, showEarthAxis, virtual28, hide28, hidePolar, hideFixed, showDipperLine } = appearance;
  const setAutoRotate = (next: boolean | ((value: boolean) => boolean)) =>
    updateSpaceAppearance((previous) => ({
      ...previous,
      autoRotate: typeof next === "function" ? next(previous.autoRotate) : next,
    }));

  const [activePreset, setActivePreset] = useState<SpaceActivePreset>(null);
  const [projectedBadges, setProjectedBadges] = useState<ProjectedBodyBadge[]>([]);
  const [compassTelemetry, setCompassTelemetry] = useState<CelestialTelemetry | null>(null);
  const [webglReady, setWebglReady] = useState<boolean | null>(null);

  const threeContainerRef = useRef<HTMLDivElement | null>(null);
  const renderSceneRef = useRef(renderScene);
  const layerGroupsRef = useRef<Record<string, THREE.Object3D>>({});
  const cameraViewRef = useRef<{ position: [number, number, number]; target: [number, number, number] } | null>(null);
  const bodyPositionsRef = useRef<Map<string, THREE.Vector3>>(new Map());
  const aspectLinesRef = useRef<SpaceAspectLineEntry[]>([]);
  const depthFadeItemsRef = useRef<SpaceDepthFadeItem[]>([]);
  const selectionRingRef = useRef<THREE.Group | null>(null);
  const activeBodyIdRef = useRef<string | null>(null);
  const badgeDensityRef = useRef<SpaceBadgeDensity>(appearance.badgeDensity);
  badgeDensityRef.current = appearance.badgeDensity;
  const hoveredIdRef = useRef<string | null>(null);
  hoveredIdRef.current = hoveredBody?.id ?? null;
  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedBody?.id ?? null;
  const syncOverlayRef = useRef<((force?: boolean) => void) | null>(null);
  const flightRef = useRef<SpaceCameraFlight | null>(null);
  const pendingPresetFlightRef = useRef(false);
  const pickBodyAtRef = useRef<((clientX: number, clientY: number) => SpaceHoverBody | null) | null>(null);
  const threeStateRef = useRef<SpaceThreeHandle | null>(null);
  const navigableRef = useRef(navigableBodies);
  navigableRef.current = navigableBodies;

  useEffect(() => {
    const container = threeContainerRef.current;
    if (!container) return;
    return mountSpaceThreeScene({
      container,
      resultCenter: result.center,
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
    });
  }, [result, geometry, skyMode, sky, palette.themeId, appearance.canvasTone, showEarth, showEarthAxis, virtual28, hide28, hidePolar, hideFixed, showDipperLine, displayFlags]);

  useEffect(() => {
    syncOverlayRef.current?.(true);
  }, [appearance.badgeDensity, selectedBody, hoveredBody]);

  useEffect(() => {
    renderSceneRef.current = renderScene;
    threeStateRef.current?.setRunning(renderScene);
    if (!renderScene) setHoveredBody(null);
  }, [renderScene]);

  useEffect(() => {
    if (threeStateRef.current) threeStateRef.current.controls.autoRotate = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    if (skyMode && threeStateRef.current) {
      applySpaceAppearance(threeStateRef.current.scene, threeStateRef.current.camera, effectiveAppearance);
    }
  }, [effectiveAppearance, skyMode]);

  useEffect(() => {
    if (!skyMode || !threeStateRef.current) return;
    const { camera, controls, flyTo } = threeStateRef.current;
    const targetLon = appearance.longitude + (sky?.offset ?? 0);
    if (pendingPresetFlightRef.current) {
      pendingPresetFlightRef.current = false;
      const distance = Math.max(300, camera.position.distanceTo(controls.target));
      flyTo(skyDirectionPosition(targetLon, appearance.latitude, distance), new THREE.Vector3(0, 0, 0));
    } else {
      orientSkyCamera(camera, controls, targetLon, appearance.latitude);
    }
  }, [skyMode, sky?.offset, appearance.longitude, appearance.latitude]);

  useEffect(() => {
    const layerAvailable: Record<SpaceLayerKey, boolean> = {
      ecliptic: true,
      equator: Boolean(geometry.equator),
      horizon: Boolean(geometry.horizon),
      meridian: Boolean(geometry.meridian),
      primeVertical: Boolean(geometry.primeVertical),
    };
    Object.entries(layers).forEach(([k, v]) => {
      if (layerGroupsRef.current[k]) {
        const available = layerAvailable[k as SpaceLayerKey] ?? false;
        layerGroupsRef.current[k].visible = v && available;
      }
    });
  }, [layers, geometry]);

  useEffect(() => {
    const activeId = (hoveredBody ?? selectedBody)?.id ?? null;
    activeBodyIdRef.current = activeId;
    for (const item of aspectLinesRef.current) {
      if (!activeId) item.material.opacity = 0.42;
      else item.material.opacity = item.a === activeId || item.b === activeId ? 0.94 : 0.1;
    }
  }, [hoveredBody, selectedBody, skyMode]);

  const setCameraPreset = (mode: SpacePresetMode) => {
    if (mode !== "side") setActivePreset(mode);
    if (!threeStateRef.current) return;
    const { camera, controls, flyTo } = threeStateRef.current;
    if (skyMode && mode !== "side") {
      let longitude = 0;
      let latitude = 0;
      if (mode === "top") latitude = 89.9;
      else if (mode === "reset") latitude = 45;
      else if (mode === "north" && geometry.equator) {
        const [x, y, z] = geometry.equator;
        longitude = (((Math.atan2(-z, x) * 180) / Math.PI - (sky?.offset || 0)) % 360 + 360) % 360;
        latitude = (Math.asin(Math.max(-1, Math.min(1, y))) * 180) / Math.PI;
      } else if (mode === "asc" && geometry.ascendant) {
        longitude =
          (((Math.atan2(-geometry.ascendant[2], geometry.ascendant[0]) * 180) / Math.PI - (sky?.offset || 0)) % 360 +
            360) %
          360;
        latitude = 15;
      }
      const direction = { longitude: Math.round(longitude), latitude: Math.round(latitude * 10) / 10 };
      if (appearance.longitude === direction.longitude && appearance.latitude === direction.latitude) {
        const distance = Math.max(300, camera.position.distanceTo(controls.target));
        flyTo(
          skyDirectionPosition(direction.longitude + (sky?.offset ?? 0), direction.latitude, distance),
          new THREE.Vector3(0, 0, 0),
        );
      } else {
        pendingPresetFlightRef.current = true;
        updateSpaceAppearance((previous) => ({ ...previous, ...direction }));
      }
      return;
    }
    const distance = Math.max(300, camera.position.length());
    const dest = computeOrbitPresetDestination(mode, distance, skyMode, sky?.offset || 0, geometry);
    flyTo(dest, new THREE.Vector3(0, 0, 0));
  };

  const focusBody = (body: SpaceHoverBody) => {
    if (!threeStateRef.current) return;
    const { camera, controls, flyTo } = threeStateRef.current;
    const pos = body.id ? bodyPositionsRef.current.get(body.id) : undefined;
    if (body.center || !pos || pos.lengthSq() < 1e-6) {
      setCameraPreset("reset");
      return;
    }
    const currentDist = Math.max(220, Math.min(skyMode ? 520 : 400, camera.position.distanceTo(controls.target) * 0.85));
    const dir = pos.clone().normalize();
    const toPos = dir.multiplyScalar(currentDist).add(new THREE.Vector3(0, 24, 0));
    setActivePreset(null);
    flyTo(toPos, new THREE.Vector3(0, 0, 0), 420);
  };

  const zoomCamera = (factor: number) => {
    if (!threeStateRef.current) return;
    const { camera, controls, flyTo } = threeStateRef.current;
    const offset = camera.position.clone().sub(controls.target);
    const len = offset.length();
    if (len < 1e-6) return;
    const nextLen = Math.max(controls.minDistance, Math.min(controls.maxDistance, len * factor));
    const toPos = controls.target.clone().add(offset.normalize().multiplyScalar(nextLen));
    flyTo(toPos, controls.target.clone(), 220);
  };

  const setCameraPresetRef = useRef(setCameraPreset);
  setCameraPresetRef.current = setCameraPreset;
  const focusBodyRef = useRef(focusBody);
  focusBodyRef.current = focusBody;

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (event.key === "Escape") {
        if (immersive) setImmersive(false);
        else if (selectedBody) setSelectedBody(null);
        return;
      }
      if (activeTab !== "3d") return;
      if (target?.closest?.('[role="tablist"], [role="slider"]')) return;
      const lower = event.key.toLowerCase();
      if (lower === "f") {
        event.preventDefault();
        setImmersive((value) => !value);
      } else if (event.key === " " && !target?.closest?.("button")) {
        event.preventDefault();
        setAutoRotate((value) => !value);
      } else if (lower === "r" && webglReady) {
        event.preventDefault();
        setCameraPresetRef.current("reset");
      } else if (webglReady && event.key === "1") {
        event.preventDefault();
        setCameraPresetRef.current("vernal");
      } else if (webglReady && event.key === "2" && geometry.equator) {
        event.preventDefault();
        setCameraPresetRef.current("north");
      } else if (webglReady && event.key === "3") {
        event.preventDefault();
        setCameraPresetRef.current("top");
      } else if (webglReady && event.key === "4" && geometry.ascendant) {
        event.preventDefault();
        setCameraPresetRef.current("asc");
      } else if ((event.key === "ArrowRight" || event.key === "ArrowLeft") && navigableRef.current.length) {
        event.preventDefault();
        const list = navigableRef.current;
        const currentIndex = selectedIdRef.current ? list.findIndex((item) => item.id === selectedIdRef.current) : -1;
        const step = event.key === "ArrowRight" ? 1 : -1;
        const nextIndex =
          currentIndex === -1 ? (step > 0 ? 0 : list.length - 1) : (currentIndex + step + list.length) % list.length;
        const nextBody = list[nextIndex];
        setSelectedBody(nextBody);
        focusBodyRef.current(nextBody);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible, immersive, activeTab, webglReady, selectedBody, geometry.equator, geometry.ascendant]);

  const focusBodyById = (id: string) => {
    const norm = normalizeStarId(id);
    const match =
      navigableBodies.find((item) => item.id === id || (item.id && normalizeStarId(item.id) === norm)) ??
      bodies.find((item) => item.id === id || (item.id ? normalizeStarId(item.id) === norm : false));
    if (!match) return;
    setSelectedBody(match);
    focusBody(match);
  };

  return {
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
  };
}
