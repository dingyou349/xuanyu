import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { InspectorTabStrip } from "@/components/workbench/InspectorTabStrip";
import { Maximize2, Minimize2 } from "lucide-react";
import { useContext, useRef, useState, useEffect, useId, useMemo, type ReactNode } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { spaceGeometry } from "./renderers/space/spaceGeometry";
import { spaceSkyModel } from "./renderers/space/spaceSkyModel";
import { SpaceDisplayControls } from "./renderers/space/SpaceDisplayControls";
import { SpaceBodyHint, type SpaceHoverBody } from "./renderers/space/SpaceBodyHint";
import { SpaceProjection } from "./renderers/space/SpaceProjection";
import { isDirectionOnly, type SpaceCoordinate } from "./renderers/space/spaceProjectionModel";
import { applySpaceAppearance, resizeSpaceCamera, setSpaceFieldOfView, updateSpaceAppearance, useSpaceAppearance } from "./renderers/space/spaceAppearance";
import { SPACE_CENTERS } from "./platform/spaceCenters";
import { useAstroChartDisplay } from "./direction/useAstroChartDisplay";
import { ASTRO_STAR_CATALOG, normalizeStarId } from "./renderers/astroSettings/astroSettingsConstants";
import { AstroInfoDeck } from "./renderers/AstroInfoDeck";
import { AstroTxtMsg } from "./renderers/astroClassical/astroText.js";
import { PLANET_ZH, ZODIAC_GLYPH_FONT, ZODIAC_SIGNS } from "./renderers/astro/astroConstants";
import { ZodiacGlyph } from "./renderers/astro/ZodiacGlyph";

import { TabNavigation } from "@/components/ui/tab-navigation";
import { ResponsiveWorkbench } from "./components/workbench/ResponsiveWorkbench";
import { useCompactViewport } from "./pages/home/useCompactViewport";
import { TechniqueVisibility } from "./pages/technique/TechniqueVisibility";
import { RESPONSIVE_QUERIES } from "./design/breakpoints";
import "./renderers/space/space-workbench.css";

const valid = (v: unknown): v is SpaceCoordinate =>
  !!v &&
  typeof v === "object" &&
  ["lon", "lat", "dist"].every(
    (k) => typeof (v as any)[k] === "number" && Number.isFinite((v as any)[k]),
  ) &&
  Math.abs((v as SpaceCoordinate).lat) <= 90 &&
  (v as SpaceCoordinate).dist >= 0 &&
  (v as SpaceCoordinate).dist <= 1e6;

const PLANET_HEX_COLORS: Record<string, number> = {
  Sun: 0xf59e0b,
  Earth: 0x38bdf8,
  Moon: 0xe0f2fe,
  Mercury: 0xfb923c,
  Venus: 0x2dd4bf,
  Mars: 0xef4444,
  Jupiter: 0xf97316,
  Saturn: 0xdc2626,
  Uranus: 0x06b6d4,
  Neptune: 0x818cf8,
  Pluto: 0xa855f7,
  Chiron: 0x10b981,
  "North Node": 0x38bdf8,
  "South Node": 0xf43f5e,
};

const SKY_COLORS = ["#ffff00", "#c7bd52", "#ad8bf1", "#788bff"];

/**
 * 原版 `AstroChartMain3D.js` 的 5 个 TabPane（key=1..5）：信息/相位/行星/希腊点/显示。
 * 移动端此前只有 3D / SVG 两个视图，这四个明细页签没有入口（parity 报告 §2.25、§3 Top5）。
 */
type SpacePane = "info" | "aspects" | "planets" | "greek" | "display";

const SPACE_PANES: ReadonlyArray<{ key: SpacePane; label: string }> = [
  { key: "info", label: "信息" },
  { key: "aspects", label: "相位" },
  { key: "planets", label: "行星" },
  { key: "greek", label: "希腊点" },
  { key: "display", label: "显示" },
];

/** 相位角 → 原版中文名（只用于译名，不生成相位）。 */
const ASPECT_LABELS: Record<number, string> = {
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

const fin = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const bodyName = (id: string) => id === "Earth" ? "地球" : PLANET_ZH[id] || AstroTxtMsg[id] || id;

function orientSkyCamera(camera: THREE.PerspectiveCamera, controls: OrbitControls, longitude: number, latitude: number) {
  const distance = Math.max(300, camera.position.distanceTo(controls.target));
  const lon = longitude * Math.PI / 180;
  const lat = latitude * Math.PI / 180;
  camera.position.set(distance * Math.cos(lat) * Math.cos(lon), distance * Math.sin(lat), -distance * Math.cos(lat) * Math.sin(lon));
  controls.target.set(0, 0, 0);
  controls.update();
}

/** 由真实黄经推导星座与座内度数（换算，不是新读数）。 */
function zodiacOf(lon: number) {
  const norm = ((lon % 360) + 360) % 360;
  const index = Math.min(11, Math.floor(norm / 30));
  const degree = norm - index * 30;
  const deg = Math.floor(degree);
  const minute = Math.floor((degree - deg) * 60);
  const sign = ZODIAC_SIGNS[index];
  return <><ZodiacGlyph sign={sign.id} /> {sign.zh} {deg}°{String(minute).padStart(2, "0")}′</>;
}

/** 从既有结果里取数组字段（支持 result.x 与 result.chart.x 两种既有形状）。 */
function pickArray(source: Record<string, unknown>, keys: string[]): any[] {
  const chart = (source as any)?.chart;
  for (const key of keys) {
    const direct = (source as any)?.[key];
    if (Array.isArray(direct)) return direct;
    const nested = chart?.[key];
    if (Array.isArray(nested)) return nested;
  }
  return [];
}

/**
 * 相位行：只做字段名归一（原版 `normalAsp` / 平铺数组两种既有形状），
 * 不在这里计算相位角、不设默认容许度——没有就是没有。
 */
function aspectRows(source: Record<string, unknown>) {
  const raw = (source as any)?.aspects ?? (source as any)?.chart?.aspects;
  const normal = raw?.normalAsp;
  const list: any[] = Array.isArray(raw)
    ? raw
    : Array.isArray(normal)
      ? normal
      : normal && typeof normal === "object"
        ? Object.entries(normal).flatMap(([p1, buckets]: [string, any]) => {
            const hits = ["Applicative", "Exact", "Separative", "None"].flatMap(bucket =>
              Array.isArray(buckets?.[bucket]) ? buckets[bucket] : []);
            const rows = hits.length ? hits : Array.isArray(buckets?.Obvious) ? buckets.Obvious : [];
            return rows.map((item: any) => ({ p1, ...item }));
          })
        : [];
  return list
    .map((a) => {
      const aId = String(a?.p1 ?? a?.a ?? "");
      const bId = String(a?.p2 ?? a?.b ?? a?.id ?? "");
      const rawDegree = a?.aspectDeg ?? a?.aspect ?? a?.asp;
      const degree = rawDegree == null ? NaN : Number(rawDegree);
      const orb = a?.orb == null ? NaN : Number(a.orb);
      return {
        aId,
        bId,
        degree: Number.isFinite(degree) ? degree : null,
        orb: Number.isFinite(orb) ? orb : null,
        type: typeof a?.type === "string" ? a.type : "",
      };
    })
    .filter((row) => row.aId && row.bId);
}

/** 希腊点/阿拉伯点行：同样只归一既有字段。 */
function lotRows(source: Record<string, unknown>) {
  const raw = [...pickArray(source, ["lots"]), ...pickArray(source, ["pars"])];
  const objects = (source as any)?.chart?.objects;
  if (Array.isArray(objects)) raw.push(...objects.filter((item: any) => item?.id === "Pars Fortuna"));
  const seen = new Set<string>();
  return raw
    .map((lot) => ({
      id: String(lot?.id ?? lot?.name ?? ""),
      lon: fin(lot?.lon) ? lot.lon : null,
      house: typeof lot?.house === "string" ? lot.house : "",
    }))
    .filter((lot) => {
      if (!lot.id || seen.has(lot.id)) return false;
      seen.add(lot.id);
      return true;
    });
}

export type SpaceDetailState =
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "ready"; result: Record<string, any> };

export type SpaceWorkbenchSlots = { stage: ReactNode; inspector: ReactNode; immersive: boolean };

export function SpaceChart({ result, params, details, controls, onRetryDetails, heading = "3D 星盘", chartName, caption, headerAction, renderWorkbench }: {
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
}) {
  const tabsId = useId();
  const [activeTab, setActiveTab] = useState<"3d" | "svg">("3d");
  const [immersive, setImmersive] = useState(false);
  const visible = useContext(TechniqueVisibility);
  const renderScene = visible && activeTab === "3d";
  const renderSceneRef = useRef(renderScene);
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
    if (!immersive) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) setImmersive(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [immersive, visible]);
  // 原版 5 个明细页签（信息/相位/行星/希腊点/显示）；默认「信息」（原版 key=1）。
  const [activePane, setActivePane] = useState<SpacePane>("info");
  const [hoveredBody, setHoveredBody] = useState<SpaceHoverBody | null>(null);
  const appearance = useSpaceAppearance();
  const { autoRotate, showEarth, showEarthAxis, virtual28, hide28, hidePolar, hideFixed, showDipperLine } = appearance;
  const setAutoRotate = (next: boolean | ((value: boolean) => boolean)) => updateSpaceAppearance(previous => ({
    ...previous, autoRotate: typeof next === "function" ? next(previous.autoRotate) : next,
  }));
  const [webglReady, setWebglReady] = useState<boolean | null>(null);
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const display = useAstroChartDisplay();

  // Five Great Circles of Celestial Sphere visibility states
  const [layers, setLayers] = useState(() => ({
    ecliptic: !details, equator: !details, horizon: !details,
    meridian: !details, primeVertical: !details,
  }));


  const threeContainerRef = useRef<HTMLDivElement | null>(null);
  const layerGroupsRef = useRef<Record<string, THREE.Object3D>>({});
  const cameraViewRef = useRef<{ position: [number, number, number]; target: [number, number, number] } | null>(null);
  const threeStateRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    setRunning: (running: boolean) => void;
  } | null>(null);

  const { bodies, orbits, maxDistance } = useMemo(() => {
    const bodies = (Array.isArray(result.bodies) ? result.bodies : []).filter(valid).slice(0, 40);
    const orbitEntries = Object.entries(result.orbits && typeof result.orbits === "object" ? result.orbits : {}).slice(0, 20);
    const orbits = orbitEntries.map(([id, orbit]) => {
      const samples = (orbit as { samples?: unknown } | null)?.samples;
      return { id, points: (Array.isArray(samples) ? samples : []).filter(valid).slice(0, 360) };
    });
    const maxDistance = Math.max(1, ...bodies.map(body => body.dist), ...orbits.flatMap(orbit => orbit.points.map(point => point.dist)));
    return { bodies, orbits, maxDistance };
  }, [result.bodies, result.orbits]);

  const radialRatio = (p: SpaceCoordinate): number => isDirectionOnly(p) ? 1 : p.dist / maxDistance;

  const center = SPACE_CENTERS.find(item => item.value === result.center)?.label || String(result.center ?? "未提供");

  // ── 原版 5 页签的真实数据（只归一既有字段；缺字段一律显式未取数）──
  const nodesMeta = (result as any).nodes as Record<string, any> | undefined;
  const detailResult = details?.status === "ready" ? details.result : details ? null : result;
  const aspects = detailResult ? aspectRows(detailResult) : [];
  const lots = detailResult ? lotRows(detailResult) : [];
  const detailObjects = (detailResult as any)?.chart?.objects;
  const planets: any[] = Array.isArray(detailObjects)
    ? detailObjects.filter((item: any) => typeof item?.id === "string" && fin(item.lon))
    : details ? [] : bodies;
  const skyCoordinates = result.center === "geo" ? new Map(bodies.map(body => [body.id, body])) : null;
  const geometry = useMemo(() => spaceGeometry(result, details?.status === "ready" ? details.result : null), [result, details?.status === "ready" ? details.result : null]);
  const skyMode = Boolean(details && result.center === "geo");
  const sky = useMemo(() => skyMode && details?.status === "ready"
    ? spaceSkyModel(result, details.result, display.flags.includes(1) ? display.planets : [], display.flags.includes(2) ? display.aspects : [])
    : null, [result, details?.status === "ready" ? details.result : null, skyMode, display.planets, display.aspects, display.flags]);
  const sourceLabel = typeof result.source === "string" && result.source ? result.source : "";
  const jdValue = fin((result as any).jd) ? (result as any).jd : null;

  // Three.js 3D Celestial Sphere Scene Lifecycle
  useEffect(() => {
    const container = threeContainerRef.current;
    if (!container) return;
    setHoveredBody(null);

    // Defensive check: does environment support WebGL?
    let glSupported = false;
    try {
      const testCanvas = document.createElement("canvas");
      glSupported = !!(
        window.WebGLRenderingContext &&
        (testCanvas.getContext("webgl") ||
          testCanvas.getContext("experimental-webgl"))
      );
    } catch {
      glSupported = false;
    }

    if (!glSupported) {
      setWebglReady(false);
      return;
    }

    const width = container.clientWidth || 560;
    const height = container.clientHeight || 440;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(skyMode ? 0x000000 : 0x060912);

    const camera = new THREE.PerspectiveCamera(skyMode ? appearance.fov : 45, width / height, 0.1, 2000);
    setSpaceFieldOfView(camera, skyMode ? appearance.fov : 45);
    if (cameraViewRef.current) camera.position.set(...cameraViewRef.current.position);
    else if (skyMode) {
      const lon = (appearance.longitude + (sky?.offset || 0)) * Math.PI / 180;
      const lat = appearance.latitude * Math.PI / 180;
      camera.position.set(475 * Math.cos(lat) * Math.cos(lon), 475 * Math.sin(lat), -475 * Math.cos(lat) * Math.sin(lon));
    }
    else camera.position.set(0, 180, 260);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      container.innerHTML = "";
      container.appendChild(renderer.domElement);
      setWebglReady(true);
    } catch {
      setWebglReady(false);
      return;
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
    controls.dampingFactor = 0.05;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 0.8;
    controls.maxDistance = skyMode ? 900 : 600;
    controls.minDistance = 40;

    // Ambient and Directional Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    ambientLight.name = "space-ambient";
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xfff8e7, 1.3);
    sunLight.name = "space-sun-light";
    sunLight.position.set(120, 200, 150);
    scene.add(sunLight);

    const SPHERE_RADIUS = 135;
    const hoverTargets = new Map<THREE.Object3D, SpaceHoverBody | SpaceHoverBody[]>();
    // Center Sphere (Earth or Sun)
    const centerRadius = skyMode ? 3 : result.center === "helio" ? 14 : 10;
    const centerIds: Record<string, string> = { geo: "Earth", helio: "Sun", moon: "Moon", mercury: "Mercury",
      venus: "Venus", mars: "Mars", jupiter: "Jupiter", saturn: "Saturn", uranus: "Uranus", neptune: "Neptune", pluto: "Pluto" };
    const centerId = centerIds[String(result.center)];
    const centerColor = PLANET_HEX_COLORS[centerId || "Earth"] || 0x38bdf8;
    const centerMesh = new THREE.Mesh(
      new THREE.SphereGeometry(centerRadius, 32, 32),
      new THREE.MeshStandardMaterial({
        color: centerColor,
        emissive: centerColor,
        emissiveIntensity: 0.25,
        roughness: 0.3,
        metalness: 0.2,
      }),
    );
    centerMesh.visible = !skyMode || showEarth;
    scene.add(centerMesh);
    if (centerId) hoverTargets.set(centerMesh, { id: centerId, center: true });

    // The axis is drawn only when the ephemeris supplies the true obliquity.
    if (geometry.equator && result.center === "geo" && (!skyMode || showEarthAxis)) {
      const axisDir = new THREE.Vector3(...geometry.equator);
      const axisRadius = skyMode ? SPHERE_RADIUS + 30 : centerRadius * 1.8;
      scene.add(new THREE.ArrowHelper(axisDir, axisDir.clone().multiplyScalar(-axisRadius),
        axisRadius * 2, 0xd4af37, 3, 2));
    }

    // Helper to generate a 3D circle line in XZ plane
    const createCircleMesh = (radius: number, color: number, opacity = 0.85) => {
      const curve = new THREE.EllipseCurve(0, 0, radius, radius, 0, 2 * Math.PI, false, 0);
      const pts = curve.getPoints(96).map((p) => new THREE.Vector3(p.x, 0, p.y));
      const geom = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
      return new THREE.Line(geom, mat);
    };

    // 1. Ecliptic Ring (黄道圈 - 金色)
    const eclipticGroup = new THREE.Group();
    const eclipticLine = createCircleMesh(SPHERE_RADIUS, 0xd8ab52, 0.9);
    eclipticGroup.add(eclipticLine);
    // 12 Zodiac 30° division rays
    for (let i = 0; i < 12; i++) {
      const rad = (i * 30 * Math.PI) / 180;
      const x1 = (SPHERE_RADIUS - 5) * Math.cos(rad);
      const z1 = -(SPHERE_RADIUS - 5) * Math.sin(rad);
      const x2 = (SPHERE_RADIUS + 5) * Math.cos(rad);
      const z2 = -(SPHERE_RADIUS + 5) * Math.sin(rad);
      const rayGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x1, 0, z1),
        new THREE.Vector3(x2, 0, z2),
      ]);
      const rayMat = new THREE.LineBasicMaterial({ color: 0xd8ab52, transparent: true, opacity: 0.65 });
      eclipticGroup.add(new THREE.Line(rayGeom, rayMat));
    }
    scene.add(eclipticGroup);
    eclipticGroup.visible = layers.ecliptic;
    layerGroupsRef.current.ecliptic = eclipticGroup;

    // 2. Celestial Equator Ring (天赤道圈 - 蓝色，赤黄交角 23.44°)
    const equatorGroup = new THREE.Group();
    const equatorLine = createCircleMesh(SPHERE_RADIUS, 0x3f6f9e, 0.85);
    equatorGroup.add(equatorLine);
    if (geometry.equator) equatorGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...geometry.equator));
    equatorGroup.visible = layers.equator && Boolean(geometry.equator);
    scene.add(equatorGroup);
    layerGroupsRef.current.equator = equatorGroup;

    // 3. True Horizon Circle (真地平圈 - 绿色，连接 ASC / DSC)
    const horizonGroup = new THREE.Group();
    const horizonLine = createCircleMesh(SPHERE_RADIUS, 0x59a86c, 0.85);
    horizonGroup.add(horizonLine);
    if (geometry.horizon) horizonGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...geometry.horizon));
    horizonGroup.visible = layers.horizon && Boolean(geometry.horizon);
    scene.add(horizonGroup);
    layerGroupsRef.current.horizon = horizonGroup;

    // 4. Meridian Circle (子午圈 - 紫色，连接 MC 与 IC)
    const meridianGroup = new THREE.Group();
    const meridianLine = createCircleMesh(SPHERE_RADIUS, 0xa06bc4, 0.85);
    meridianGroup.add(meridianLine);
    if (geometry.meridian) meridianGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...geometry.meridian));
    meridianGroup.visible = layers.meridian && Boolean(geometry.meridian);
    scene.add(meridianGroup);
    layerGroupsRef.current.meridian = meridianGroup;

    // 5. Prime Vertical Circle (卯酉圈 - 青绿色，与子午垂直)
    const primeVerticalGroup = new THREE.Group();
    const pvLine = createCircleMesh(SPHERE_RADIUS, 0x3e9d94, 0.85);
    primeVerticalGroup.add(pvLine);
    if (geometry.primeVertical) primeVerticalGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...geometry.primeVertical));
    primeVerticalGroup.visible = layers.primeVertical && Boolean(geometry.primeVertical);
    scene.add(primeVerticalGroup);
    layerGroupsRef.current.primeVertical = primeVerticalGroup;

    // The workspace uses the real geocentric sky chart; the standalone view and
    // other centers retain the actual sampled-distance orbit representation.
    let sceneActive = true;
    if (skyMode && sky) {
      const zodiacFont = `84px ${ZODIAC_GLYPH_FONT}`;
      const zodiacFontReady = document.fonts?.load(zodiacFont).catch(() => []);
      const at = (lon: number, lat: number, radius = SPHERE_RADIUS) => {
        const a = lon * Math.PI / 180, b = lat * Math.PI / 180;
        return new THREE.Vector3(radius * Math.cos(b) * Math.cos(a), radius * Math.sin(b), -radius * Math.cos(b) * Math.sin(a));
      };
      const sprite = (text: string, color: string, size: number, zodiacGlyph?: string) => {
        const canvas = document.createElement("canvas");
        canvas.width = 128; canvas.height = 128;
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;
        const draw = (glyph: string, font: string) => {
          ctx.clearRect(0, 0, 128, 128);
          ctx.font = font;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillStyle = color; ctx.fillText(glyph, 64, 67);
        };
        draw(text, "bold 84px 'Segoe UI Symbol', sans-serif");
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        if (zodiacGlyph) void zodiacFontReady?.then(faces => {
          if (!sceneActive || !faces.length) return;
          draw(zodiacGlyph, zodiacFont);
          texture.needsUpdate = true;
        });
        const item = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
        item.scale.set(size, size, 1);
        return item;
      };
      const red = new THREE.LineBasicMaterial({ color: 0xff0000 });
      const zodiacCircle = createCircleMesh(SPHERE_RADIUS, 0xff0000);
      zodiacCircle.userData.spaceGrid = true;
      scene.add(zodiacCircle);
      // Degree ticks and the twelve signs share the selected zodiac's offset.
      const ticks: number[] = [];
      for (let degree = 0; degree < 360; degree++) {
        const half = degree % 10 === 0 ? 1.5 : degree % 5 === 0 ? 1 : .5;
        const a = at(degree + sky.offset, -half), b = at(degree + sky.offset, half);
        ticks.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
      const tickGeometry = new THREE.BufferGeometry();
      tickGeometry.setAttribute("position", new THREE.Float32BufferAttribute(ticks, 3));
      const tickLines = new THREE.LineSegments(tickGeometry, red);
      tickLines.userData.spaceGrid = true;
      scene.add(tickLines);
      ZODIAC_SIGNS.forEach((sign, index) => {
        const label = sprite(`${sign.sym}\uFE0E`, SKY_COLORS[index % 4], 13, sign.glyph);
        if (label) { label.position.copy(at(index * 30 + 15 + sky.offset, -5, SPHERE_RADIUS + 2)); scene.add(label); }
      });
      for (const house of sky.houses) {
        const housePlane = new THREE.Group();
        const circle = createCircleMesh(SPHERE_RADIUS, 0xff0000);
        circle.userData.spaceGrid = true;
        circle.rotation.x = Math.PI / 2;
        housePlane.rotation.y = house.sceneLon * Math.PI / 180;
        housePlane.add(circle);
        scene.add(housePlane);
        const label = sprite(house.id.slice(5), "#ffffff", 8);
        if (label) { label.userData.spaceText = true; label.position.copy(at(house.sceneLon + (house.size ?? 0) / 2, 30, SPHERE_RADIUS - 30)); scene.add(label); }
      }
      const positions = new Map<string, THREE.Vector3>();
      const nearbyGroup = new THREE.Group();
      nearbyGroup.userData.spaceNearby = true;
      scene.add(nearbyGroup);
      for (const body of sky.planets) {
        const position = at(body.sceneLon, body.lat);
        positions.set(body.id, position);
        if (body.id === "Sun") {
          sunLight.position.copy(position);
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 128;
          const context = canvas.getContext("2d");
          if (context) {
            const glow = context.createRadialGradient(64, 64, 2, 64, 64, 64);
            glow.addColorStop(0, "rgba(255,255,200,.95)"); glow.addColorStop(.2, "rgba(255,220,70,.65)");
            glow.addColorStop(1, "rgba(255,180,20,0)");
            context.fillStyle = glow; context.fillRect(0, 0, 128, 128);
            const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false }));
            halo.userData.spaceSunHalo = true; halo.scale.set(32, 32, 1); halo.position.copy(position); scene.add(halo);
          }
        }
        const item = ASTRO_STAR_CATALOG.find(star => star.id === normalizeStarId(body.id));
        const signIndex = ZODIAC_SIGNS.findIndex(sign => sign.id === body.sign);
        const color = display.flags.includes(16) && signIndex >= 0 ? SKY_COLORS[signIndex % 4] : (item?.color || "#ffff00");
        const glyph = sprite(item?.symbol || body.id, color, 14);
        if (glyph) {
          glyph.position.copy(position); scene.add(glyph);
          hoverTargets.set(glyph, body);
        }
        const nearby = sprite(item?.symbol || body.id, color, 9);
        if (nearby) {
          nearby.position.copy(at(body.sceneLon, body.lat, SPHERE_RADIUS - 20));
          nearbyGroup.add(nearby);
          hoverTargets.set(nearby, body);
        }
      }
      for (const aspect of sky.aspects) {
        const a = positions.get(aspect.a), b = positions.get(aspect.b);
        if (!a || !b) continue;
        const line = new THREE.BufferGeometry().setFromPoints([a, b]);
        scene.add(new THREE.Line(line, new THREE.LineBasicMaterial({ color: 0xffff00 })));
      }
      if (display.flags.includes(128)) {
        const axes = new Map(sky.axes.map(point => [point.id, at(point.sceneLon, point.lat)]));
        for (const [a, b] of [["Asc", "Desc"], ["MC", "IC"]]) {
          const start = axes.get(a), end = axes.get(b);
          if (!start || !end) continue;
          const line = new THREE.BufferGeometry().setFromPoints([start, end]);
          scene.add(new THREE.Line(line, new THREE.LineBasicMaterial({ color: 0x00ffff })));
        }
      }
      const usedStars = new Set<string>();
      const starGroup = new THREE.Group();
      starGroup.userData.spaceStarGroup = true;
      scene.add(starGroup);
      const groups = [
        { layer: "su28", entries: virtual28 && sky.stars.virtual28.length ? sky.stars.virtual28 : sky.stars.su28, hidden: hide28, color: 0xcfe6d8, size: 2.4 },
        { layer: "polar", entries: sky.stars.polar, hidden: hidePolar, color: 0xffd97a, size: 3 },
        { layer: "dipper", entries: sky.stars.dipper, hidden: hidePolar, color: 0xf2f7ff, size: 2.6 },
        { layer: "fixed", entries: sky.stars.fixed, hidden: hideFixed, color: 0xfff4d8, size: 1.8 },
      ] as const;
      for (const group of groups) {
        const vertices: number[] = [];
        const targets: SpaceHoverBody[] = [];
        for (const star of group.entries) {
          if (usedStars.has(star.id)) continue;
          usedStars.add(star.id);
          if (group.hidden) continue;
          const p = at(star.sceneLon, star.lat, SPHERE_RADIUS + 50);
          vertices.push(p.x, p.y, p.z);
          targets.push({ ...star, layer: group.layer });
        }
        if (vertices.length) {
          const stars = new THREE.BufferGeometry();
          stars.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
          const points = new THREE.Points(stars, new THREE.PointsMaterial({ color: group.color, size: group.size }));
          points.userData.spaceStar = true;
          points.userData.baseColor = group.color;
          points.userData.baseSize = group.size;
          starGroup.add(points);
          hoverTargets.set(points, targets);
        }
      }
      if (showDipperLine) {
        const a = sky.stars.dipper.find(star => star.id === "Mizar");
        const b = sky.stars.dipper.find(star => star.id === "Alkaid");
        if (a && b) {
          const u = at(a.sceneLon, a.lat, 1).normalize();
          const v = at(b.sceneLon, b.lat, 1).normalize();
          const normal = new THREE.Vector3().crossVectors(u, v).normalize();
          if (normal.lengthSq() > 0) {
            const tangent = new THREE.Vector3().crossVectors(normal, u).normalize();
            const points = Array.from({ length: 73 }, (_, i) => u.clone().multiplyScalar(Math.cos(i * Math.PI / 36))
              .addScaledVector(tangent, Math.sin(i * Math.PI / 36)).multiplyScalar(SPHERE_RADIUS + 50));
            starGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0x547ef1 })));
          }
        }
      }
    }
    if (!skyMode) bodies.forEach((body) => {
      const lonRad = (body.lon * Math.PI) / 180;
      const latRad = (body.lat * Math.PI) / 180;
      // Normalise distance radius between 40 and 180；交点无地心距（dist=0）时走最外层天球
      // 半径（radialRatio=1 → 180），避免被画到中心球上。与 SVG 投影同一套判定。
      const scaledDist = 40 + Math.min(150, radialRatio(body) * 140);
      const x = scaledDist * Math.cos(latRad) * Math.cos(lonRad);
      const y = scaledDist * Math.sin(latRad);
      const z = -scaledDist * Math.cos(latRad) * Math.sin(lonRad);

      const col = PLANET_HEX_COLORS[body.id || ""] || 0x38bdf8;
      const planetMesh = new THREE.Mesh(
        new THREE.SphereGeometry(3.8, 20, 20),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.4,
          roughness: 0.2,
          metalness: 0.3,
        }),
      );
      planetMesh.position.set(x, y, z);
      scene.add(planetMesh);
      hoverTargets.set(planetMesh, body);

      // Connecting Ray to Ecliptic Plane
      const projGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x, 0, z),
        new THREE.Vector3(x, y, z),
      ]);
      const projMat = new THREE.LineDashedMaterial({
        color: 0x94a3b8,
        dashSize: 2,
        gapSize: 2,
        transparent: true,
        opacity: 0.35,
      });
      const projLine = new THREE.Line(projGeom, projMat);
      projLine.computeLineDistances();
      scene.add(projLine);
    });

    // Orbits in 3D
    if (!skyMode) orbits.forEach((orbit) => {
      if (orbit.points.length < 2) return;
      const orbitPts = orbit.points.map((p) => {
        const lonRad = (p.lon * Math.PI) / 180;
        const latRad = (p.lat * Math.PI) / 180;
        const scaledDist =
          40 + Math.min(150, (p.dist / Math.max(1, maxDistance)) * 140);
        return new THREE.Vector3(
          scaledDist * Math.cos(latRad) * Math.cos(lonRad),
          scaledDist * Math.sin(latRad),
          -scaledDist * Math.cos(latRad) * Math.sin(lonRad),
        );
      });
      const orbitGeom = new THREE.BufferGeometry().setFromPoints(orbitPts);
      const orbitMat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.3,
      });
      scene.add(new THREE.Line(orbitGeom, orbitMat));
    });

    // The index from a Points hit resolves to the same star that supplied the plotted vertex.
    const raycaster = new THREE.Raycaster();
    raycaster.params.Points = { threshold: 2.5 };
    const mouse = new THREE.Vector2();
    const pickables = [...hoverTargets.keys()];
    const clearHover = () => setHoveredBody(null);

    const onPointerMove = (evt: PointerEvent) => {
      if (evt.pointerType === "touch" || evt.buttons || !renderSceneRef.current) return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      mouse.x = ((evt.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((evt.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      for (const { object, index } of raycaster.intersectObjects(pickables, false)) {
        if (!object.visible || object.parent?.visible === false) continue;
        const target = hoverTargets.get(object);
        const body = Array.isArray(target) ? target[index ?? -1] : target;
        if (body) {
          setHoveredBody(body);
          return;
        }
      }
      clearHover();
    };

    renderer.domElement.addEventListener("pointermove", onPointerMove);
    controls.addEventListener("start", clearHover);

    // Animation Render Loop
    let reqId: number | null = null;
    const animate = () => {
      reqId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    const setRunning = (running: boolean) => {
      if (running && reqId === null) reqId = requestAnimationFrame(animate);
      if (!running && reqId !== null) {
        cancelAnimationFrame(reqId);
        reqId = null;
      }
    };
    setRunning(renderSceneRef.current);

    threeStateRef.current = {
      scene,
      camera,
      renderer,
      controls,
      setRunning,
    };
    if (skyMode) applySpaceAppearance(scene, camera, appearance);

    return () => {
      sceneActive = false;
      cameraViewRef.current = {
        position: [camera.position.x, camera.position.y, camera.position.z],
        target: [controls.target.x, controls.target.y, controls.target.z],
      };
      setRunning(false);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resizeScene);
      controls.removeEventListener("start", clearHover);
      controls.dispose();
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      scene.traverse((item: any) => {
        item.geometry?.dispose?.();
        const materials = Array.isArray(item.material) ? item.material : [item.material];
        materials.forEach((material: any) => { material?.map?.dispose?.(); material?.dispose?.(); });
      });
      renderer.dispose();
      renderer.forceContextLoss();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      threeStateRef.current = null;
    };
  }, [result, geometry, skyMode, sky, showEarth, showEarthAxis, virtual28, hide28, hidePolar, hideFixed, showDipperLine, display.flags]);

  useEffect(() => {
    renderSceneRef.current = renderScene;
    threeStateRef.current?.setRunning(renderScene);
    if (!renderScene) setHoveredBody(null);
  }, [renderScene]);

  useEffect(() => { if (threeStateRef.current) threeStateRef.current.controls.autoRotate = autoRotate; }, [autoRotate]);
  useEffect(() => {
    if (skyMode && threeStateRef.current) applySpaceAppearance(threeStateRef.current.scene, threeStateRef.current.camera, appearance);
  }, [appearance, skyMode]);
  useEffect(() => {
    if (!skyMode || !threeStateRef.current) return;
    const { camera, controls } = threeStateRef.current;
    orientSkyCamera(camera, controls, appearance.longitude + (sky?.offset ?? 0), appearance.latitude);
  }, [skyMode, sky?.offset, appearance.longitude, appearance.latitude]);

  // Sync Great Circles visibility with user preferences
  useEffect(() => {
    Object.entries(layers).forEach(([k, v]) => {
      if (layerGroupsRef.current[k]) {
        const available = k === "ecliptic" || Boolean((geometry as any)[k]);
        layerGroupsRef.current[k].visible = v && available;
      }
    });
  }, [layers, geometry]);

  // View Preset Controls for 3D Camera (对齐 PC Astro3D / AstroPDSphere)
  const setCameraPreset = (mode: "top" | "side" | "north" | "asc" | "vernal" | "reset") => {
    if (!threeStateRef.current) return;
    const { camera, controls } = threeStateRef.current;
    if (skyMode && mode !== "side") {
      let longitude = 0, latitude = 0;
      if (mode === "top") latitude = 89.9;
      else if (mode === "reset") latitude = 45;
      else if (mode === "north" && geometry.equator) {
        const [x, y, z] = geometry.equator;
        longitude = ((Math.atan2(-z, x) * 180 / Math.PI - (sky?.offset || 0)) % 360 + 360) % 360;
        latitude = Math.asin(Math.max(-1, Math.min(1, y))) * 180 / Math.PI;
      } else if (mode === "asc" && geometry.ascendant) {
        longitude = ((Math.atan2(-geometry.ascendant[2], geometry.ascendant[0]) * 180 / Math.PI - (sky?.offset || 0)) % 360 + 360) % 360;
        latitude = 15;
      }
      const direction = { longitude: Math.round(longitude), latitude: Math.round(latitude * 10) / 10 };
      if (appearance.longitude === direction.longitude && appearance.latitude === direction.latitude) {
        // The saved preset can already be selected even after a manual drag.
        orientSkyCamera(camera, controls, direction.longitude + (sky?.offset ?? 0), direction.latitude);
      } else {
        updateSpaceAppearance(previous => ({ ...previous, ...direction }));
      }
      return;
    }
    const distance = Math.max(300, camera.position.length());
    if (mode === "top") {
      camera.position.set(0, distance, 0.1);
      camera.lookAt(0, 0, 0);
    } else if (mode === "side") {
      camera.position.set(0, 10, 320);
      camera.lookAt(0, 0, 0);
    } else if (mode === "north" && geometry.equator) {
      camera.position.set(...geometry.equator).multiplyScalar(distance);
      camera.lookAt(0, 0, 0);
    } else if (mode === "asc" && geometry.ascendant) {
      camera.position.set(geometry.ascendant[0] * Math.cos(Math.PI / 12), Math.sin(Math.PI / 12), geometry.ascendant[2] * Math.cos(Math.PI / 12)).multiplyScalar(distance);
      camera.lookAt(0, 0, 0);
    } else if (mode === "vernal") {
      const longitude = (sky?.offset || 0) * Math.PI / 180;
      camera.position.set(Math.cos(longitude) * distance, 0, -Math.sin(longitude) * distance);
      camera.lookAt(0, 0, 0);
    } else {
      if (skyMode) camera.position.set(336, 336, 0);
      else camera.position.set(0, 180, 260);
      camera.lookAt(0, 0, 0);
    }
    controls.update();
  };

  const toggleLayer = (k: keyof typeof layers) => {
    setLayers((prev) => ({ ...prev, [k]: !prev[k] }));
  };

  const coordinateTable = (
      
        <SharedTable density="compact" containerProps={{"className":"table-scroll","role":"region","aria-label":"天体空间坐标横向滚动","tabIndex":0}} aria-label="天体空间坐标">
          <thead>
            <tr>
              <th scope="col">天体</th>
              <th scope="col">黄经 °</th>
              <th scope="col">黄纬 °</th>
              <th scope="col">距离 AU</th>
            </tr>
          </thead>
          <tbody>
            {bodies.map((b, i) => (
              <tr key={i}>
                <th scope="row">{b.id}</th>
                <td>{b.lon.toFixed(4)}</td>
                <td>{b.lat.toFixed(4)}</td>
                <td>{b.dist.toFixed(6)}</td>
              </tr>
            ))}
          </tbody>
        </SharedTable>
      
  );
  const detailContent = (<>
        {details && result.center !== "geo" && <p role="note">球体与轨道使用所选中心；下方信息、相位、行星和希腊点来自同一时地的地心命盘。</p>}
        <InspectorTabStrip className="space-inspector-tabs" aria-label="3D 星盘页签" value={activePane} onValueChange={setActivePane}
          items={SPACE_PANES.map(({ key, label }) => ({ value: key, label,
            id: `${tabsId}-pane-${key}-tab`, controlsId: `${tabsId}-pane-${key}-panel` }))} />

        <section
          role="tabpanel"
          id={`${tabsId}-pane-${activePane}-panel`}
          aria-labelledby={`${tabsId}-pane-${activePane}-tab`}
          tabIndex={0}
          aria-label={`3D 星盘 · ${
            SPACE_PANES.find((pane) => pane.key === activePane)?.label ?? ""
          }页签`}
          data-space-pane={activePane}
          className="space-detail-pane"
        >
          {details && details.status !== "ready" && activePane !== "display" && <ResultFeedback
            loading={details.status === "loading"} loadingText="正在读取同一时地的命盘明细…"
            error={details.status === "error" && `命盘明细未取到：${details.error}`}
            action={onRetryDetails && <ShadcnButton type="button" variant="outline" size="sm" onClick={onRetryDetails}>重试明细</ShadcnButton>} />}
          {activePane === "info" && details?.status === "ready" && (
            <div className="space-natal-info">
              <AstroInfoDeck chartData={{ result: details.result, params, name: chartName ?? heading }} settings={{ visibleStars: display.planets, visibleLots: display.lots }}
                persistNatalSnapshot={false} natalLayout hideTabBar />
            </div>
          )}
          {activePane === "info" && (!details || details.status === "ready") && (
            <InspectorSection title="空间数据">
              <dl className="m-0">
                <KeyValueRow as="div" label="坐标中心" value={center} />
                <KeyValueRow as="div" label="数据来源" value={sourceLabel || "未取数（结果未带 source 字段）"} />
                <KeyValueRow as="div" label="计算时刻" value={jdValue !== null ? `儒略日 JD ${jdValue.toFixed(6)}` : "未取数（结果未带 jd）"} />
                {!details && <>
                  <KeyValueRow as="div" label="时间与时区" value={params?.date && params.time && params.zone
                    ? `${String(params.date)} ${String(params.time)} ${String(params.zone)}` : "未提供"} />
                  {params && <KeyValueRow as="div" label="地点" value={String(params.cityName || params.place ||
                    (params.latitude != null && params.longitude != null ? `${params.latitude}, ${params.longitude}` : "未提供"))} />}
                </>}
                <KeyValueRow as="div" label="天体数" value={`${bodies.length} 项`} />
                <KeyValueRow as="div" label="轨道" value={orbits.length ? `${orbits.length} 条真实星历采样轨道` : "未取数（结果未带 orbits）"} />
                <KeyValueRow as="div" label="南北交点" value={nodesMeta
                  ? nodesMeta.included
                    ? `${String(nodesMeta.nodeType ?? "未取数")} · 来源 ${String(nodesMeta.source ?? "未取数")}${nodesMeta.distDefined === false ? " · 地心距无定义（交点无此量）" : ""}`
                    : `未纳入（${String(nodesMeta.reason ?? "未说明原因")}）`
                  : "未取数（结果未带 nodes 元信息）"} />
              </dl>
            </InspectorSection>
          )}

          {activePane === "aspects" && (!details || details.status === "ready") &&
            (aspects.length ? (
              <>
              {phone && <p className="space-scroll-hint">左右滑动查看完整表格</p>}
              
                <SharedTable density="compact" containerProps={{"className":"table-scroll","role":"region","aria-label":"3D 星盘相位表横向滚动","tabIndex":0}} aria-label="3D 星盘相位表">
                  <thead>
                    <tr>
                      <th scope="col">星体 A</th>
                      <th scope="col">相位</th>
                      <th scope="col">星体 B</th>
                      <th scope="col">容许度</th>
                    </tr>
                  </thead>
                  <tbody>
                    {aspects.map((row, i) => (
                      <tr key={`${row.aId}-${row.bId}-${row.degree ?? "na"}-${i}`}>
                        <th scope="row">{bodyName(row.aId)}</th>
                        <td>
                          {row.degree !== null
                            ? ASPECT_LABELS[row.degree] || `${row.degree}°`
                            : row.type || "未取数"}
                        </td>
                        <td>{bodyName(row.bId)}</td>
                        <td>{row.orb !== null ? `${row.orb.toFixed(2)}°` : "未取数"}</td>
                      </tr>
                    ))}
                  </tbody>
                </SharedTable>
              
              </>
            ) : (
              <p role="status" className="space-empty-state">
                {details ? "当前命盘没有返回相位。" : <>相位：未取数。3D 星盘端点（原生 chart3d）只回传天体黄经／黄纬／距离与轨道，
                不带 aspects 字段；本页不按默认容许度自行生成相位。真实相位请在「命盘 · 相位」
                或「星运」页查看。</>}
              </p>
            ))}

          {activePane === "planets" && (!details || details.status === "ready") &&
            (planets.length ? (
              <div className="space-planet-grid">
                {planets.map((body, i) => {
                  const raw = body;
                  const coordinates = skyCoordinates?.get(raw.id);
                  const distance = fin(body.dist) ? body.dist : coordinates?.dist;
                  const label = raw.id ? bodyName(raw.id) : `天体${i + 1}`;
                  const speed = fin(raw.speed)
                    ? raw.speed
                    : fin(raw.lonspeed)
                      ? raw.lonspeed
                      : null;
                  return (
                    <Card as="article" variant="default"
                      key={body.id || i}
                      aria-label={`行星卡 ${body.id || `天体${i + 1}`}`}
                      className="space-planet-card"
                    >
                      <header className="space-planet-card-heading">
                        <strong>
                          {label}
                        </strong>
                        {body.id && body.id !== label && <small>{body.id}</small>}
                      </header>
                      <div>
                        黄经 {body.lon.toFixed(4)}° · {zodiacOf(body.lon)}
                      </div>
                      <div>
                        黄纬 {fin(body.lat) ? body.lat.toFixed(4) : "未取数"}°（
                        {!fin(body.lat) ? "未取数" : typeof raw.nodeType === "string"
                          ? "交点恒在黄道上"
                          : body.lat >= 0
                            ? "北黄纬"
                            : "南黄纬"}
                        ）
                      </div>
                      <div>
                        距离{" "}
                        {raw.distDefined === false || coordinates?.distDefined === false
                          ? "未定义（交点无地心距，不以任意半径顶替）"
                          : fin(distance) ? `${distance.toFixed(6)} AU` : "未取数"}
                      </div>
                      {typeof raw.house === "string" && <div>宫位 {raw.house}</div>}
                      <div>
                        日速度{" "}
                        {speed !== null
                          ? `${speed.toFixed(4)}°/日${speed < 0 ? " · 逆行 ℞" : ""}`
                          : "未取数（结果未带 speed）"}
                      </div>
                      {fin(raw.ra) && fin(raw.decl) ? (
                        <div>
                          赤经 {raw.ra.toFixed(4)}° · 赤纬 {raw.decl.toFixed(4)}°
                        </div>
                      ) : null}
                      {typeof raw.nodeType === "string" ? (
                        <div>
                          交点口径 {raw.nodeType} · 来源{" "}
                          {String(raw.nodeSource ?? "未取数")}
                        </div>
                      ) : null}
                    </Card>
                  );
                })}
              </div>
            ) : (
              <p role="status" className="space-empty-state">
                行星：未取数（结果未带 bodies）。
              </p>
            ))}

          {activePane === "greek" && (!details || details.status === "ready") &&
            (lots.length ? (
              <>
              {phone && <p className="space-scroll-hint">左右滑动查看完整表格</p>}
              
                <SharedTable density="compact" containerProps={{"className":"table-scroll","role":"region","aria-label":"3D 星盘希腊点表横向滚动","tabIndex":0}} aria-label="3D 星盘希腊点表">
                  <thead>
                    <tr>
                      <th scope="col">希腊点</th>
                      <th scope="col">黄经 °</th>
                      <th scope="col">所在星座</th>
                      <th scope="col">宫位</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lots.map((lot, i) => (
                      <tr key={`${lot.id}-${i}`}>
                        <th scope="row">{lot.id}</th>
                        <td>{lot.lon !== null ? lot.lon.toFixed(4) : "未取数"}</td>
                        <td>{lot.lon !== null ? zodiacOf(lot.lon) : "未取数"}</td>
                        <td>{lot.house || "未取数"}</td>
                      </tr>
                    ))}
                  </tbody>
                </SharedTable>
              
              </>
            ) : (
              <p role="status" className="space-empty-state">
                {details ? "当前命盘没有返回希腊点。" : <>希腊点（福点／精神点／阿拉伯点）：未取数。3D 星盘端点（原生 chart3d）
                只回传天体坐标与轨道，不带 lots／pars 字段；真实来源是命盘
                （astrology）结果里的 lots，本页未收到该字段，不以固定表或公式填补。</>}
              </p>
            ))}

          {activePane === "display" && (
            <div className="space-display-stack">
              {skyMode && <SpaceDisplayControls value={appearance} onChange={patch => updateSpaceAppearance(previous => ({ ...previous, ...patch }))}
                onPreset={setCameraPreset} available={{ webgl: Boolean(webglReady), equator: Boolean(geometry.equator), ascendant: Boolean(geometry.ascendant),
                  virtual28: Boolean(sky?.stars.virtual28.length), su28: Boolean(sky?.stars.su28.length || sky?.stars.virtual28.length),
                  polar: Boolean(sky?.stars.polar.length || sky?.stars.dipper.length), fixed: Boolean(sky?.stars.fixed.length),
                  dipperLine: Boolean(sky?.stars.dipper.some(star => star.id === "Mizar") && sky?.stars.dipper.some(star => star.id === "Alkaid")) }} />}
              {!skyMode && <>
              <div
                className="three-toolbar-row three-toolbar-wrap"
              >
                {(
                  [
                    { key: "ecliptic", label: "显示 黄道圈（Ecliptic）" },
                    { key: "equator", label: "显示 天赤道圈（Equator）" },
                    { key: "horizon", label: "显示 真地平圈（Horizon）" },
                    { key: "meridian", label: "显示 子午圈（Meridian）" },
                    { key: "primeVertical", label: "显示 卯酉圈（Prime Vertical）" },
                  ] as ReadonlyArray<{ key: keyof typeof layers; label: string }>
                ).map((item) => (
                  <ShadcnButton size="sm" variant={layers[item.key] ? "default" : "outline"} key={item.key} type="button" aria-label={item.label} aria-pressed={layers[item.key]} onClick={() => toggleLayer(item.key)}>
                    {layers[item.key] ? "◉" : "○"} {item.label.replace("显示 ", "")}
                  </ShadcnButton>
                ))}
              </div>

              <div
                className="three-toolbar-row three-toolbar-wrap"
              >
                <ShadcnButton size="sm" type="button" aria-label="显示 黄道北极俯视" disabled={!webglReady} onClick={() => setCameraPreset("top")} variant="outline">
                  黄道极
                </ShadcnButton>
                <ShadcnButton size="sm" type="button" aria-label="显示 天赤道正北轴向视" disabled={!webglReady || !geometry.equator} onClick={() => setCameraPreset("north")} variant="outline">
                  北天极
                </ShadcnButton>
                <ShadcnButton size="sm" type="button" aria-label="显示 地平东升平视" disabled={!webglReady || !geometry.ascendant} onClick={() => setCameraPreset("asc")} variant="outline">
                  出生地地平
                </ShadcnButton>
                <ShadcnButton size="sm" type="button" aria-label="显示 复位视角" disabled={!webglReady} onClick={() => setCameraPreset("reset")} variant="outline">
                  复位
                </ShadcnButton>
                <ShadcnButton size="sm" variant={autoRotate ? "default" : "outline"} type="button" aria-label="显示 星空自动漫游" aria-pressed={autoRotate} onClick={() => setAutoRotate((value) => !value)}>
                  {autoRotate ? "⏹ 停止漫游" : "▶ 漫游巡航"}
                </ShadcnButton>
              </div>

              <p role="note" className="space-control-note">
                {webglReady
                  ? "圈层开关与视角预设直接作用于上方 3D 天球场景（与画布上的快捷按钮同一状态）。"
                  : "当前运行环境没有 WebGL：3D 天球与视角预设不可用（圈层状态仍会保留，3D 可用时即生效）；SVG 正交投影的视角可用下方滑块调节。"}
              </p>
              {!geometry.horizon && <p>缺少同一时地的地心盘或黄赤交角时，地平圈、子午圈和卯酉圈不会绘出。</p>}
              </>}
            </div>
          )}
        </section>
        {SPACE_PANES.filter((pane) => pane.key !== activePane).map((pane) => <section key={pane.key}
          id={`${tabsId}-pane-${pane.key}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-pane-${pane.key}-tab`}
          hidden tabIndex={-1} />)}
  </>);
  // Keep the scene mounted across the breakpoint so the WebGL camera and canvas survive.
  const stage = <Card className="space-stage min-w-0 gap-2 p-2" variant="default">
      <header className="space-chart-header" hidden={immersive}>
        <div className="min-w-0">
          <h3>{heading}</h3>
          <p className="space-subtitle">{caption ?? center}</p>
        </div>
        <div className="space-view-switch">
          <TabNavigation aria-label="观测维度选择" value={activeTab} onValueChange={setActiveTab}
            items={[{ value: "3d", label: "3D 天球", id: `${tabsId}-view-3d-tab`, controlsId: `${tabsId}-view-3d-panel` },
              { value: "svg", label: "正交投影", id: `${tabsId}-view-svg-tab`, controlsId: `${tabsId}-view-svg-panel` }]} />
          {activeTab === "3d" && <ShadcnButton ref={enterImmersiveRef} size="icon-sm" aria-label="展开 3D 星盘" title="展开 3D 星盘 · 双击画布也可展开" onClick={() => setImmersive(true)} variant="outline" type="button"><Maximize2 aria-hidden="true" /></ShadcnButton>}
          {headerAction}
        </div>
      </header>

      {/* 3D WebGL Observatory Container */}
      <div
        className={`three-view-box ${activeTab === "3d" ? "view-visible" : "view-hidden"}`}
        id={`${tabsId}-view-3d-panel`} role="tabpanel" aria-labelledby={`${tabsId}-view-3d-tab`}
        tabIndex={activeTab === "3d" ? 0 : -1}
      >
        <div ref={threeContainerRef} className="three-canvas-holder" aria-label="3D 星盘画布" onPointerLeave={() => setHoveredBody(null)}
          onDoubleClick={() => setImmersive(value => !value)} />
        {!skyMode && !immersive && <div className="three-toolbar" role="toolbar" aria-label="3D观测控制"
          data-canvas-glass={webglReady ? "standard" : "solid"}>
          {/* Great Circles Layer Toggles */}
          <div className="three-toolbar-row three-toolbar-scroll">
            <ShadcnButton size="field" variant="ghost"
              type="button"
              className={`three-tool-btn ${layers.ecliptic ? "active" : ""}`}
              aria-pressed={layers.ecliptic}
              onClick={() => toggleLayer("ecliptic")}
              title="切换黄道圈 (Ecliptic)"
            >
              黄道
            </ShadcnButton>
            <ShadcnButton size="field" variant="ghost"
              type="button"
              className={`three-tool-btn ${layers.equator ? "active" : ""}`}
              aria-pressed={layers.equator}
              onClick={() => toggleLayer("equator")}
              title="切换天赤道圈 (Celestial Equator)"
            >
              赤道
            </ShadcnButton>
            <ShadcnButton size="field" variant="ghost"
              type="button"
              className={`three-tool-btn ${layers.horizon ? "active" : ""}`}
              aria-pressed={layers.horizon}
              onClick={() => toggleLayer("horizon")}
              title="切换真地平圈 (Horizon)"
            >
              地平
            </ShadcnButton>
            <ShadcnButton size="field" variant="ghost"
              type="button"
              className={`three-tool-btn ${layers.meridian ? "active" : ""}`}
              aria-pressed={layers.meridian}
              onClick={() => toggleLayer("meridian")}
              title="切换子午圈 (Meridian)"
            >
              子午
            </ShadcnButton>
            <ShadcnButton size="field" variant="ghost"
              type="button"
              className={`three-tool-btn ${layers.primeVertical ? "active" : ""}`}
              aria-pressed={layers.primeVertical}
              onClick={() => toggleLayer("primeVertical")}
              title="切换卯酉圈 (Prime Vertical)"
            >
              卯酉
            </ShadcnButton>
          </div>

          {/* Camera Viewpoints and Roaming */}
          <div className="three-toolbar-row three-toolbar-scroll">
            <ShadcnButton size="field" variant="ghost"
              type="button"
              className="three-tool-btn"
              onClick={() => setCameraPreset("top")}
              disabled={!webglReady}
              title="黄道北极俯视"
            >
              ⤓ 黄道俯视
            </ShadcnButton>
            <ShadcnButton size="field" variant="ghost"
              type="button"
              className="three-tool-btn"
              onClick={() => setCameraPreset("north")}
              disabled={!webglReady || !geometry.equator}
              title="天赤道正北轴向视"
            >
              赤道北向
            </ShadcnButton>
            <ShadcnButton size="field" variant="ghost"
              type="button"
              className="three-tool-btn"
              onClick={() => setCameraPreset("asc")}
              disabled={!webglReady || !geometry.ascendant}
              title="地平东升平视"
            >
              ⤠ 东升地平
            </ShadcnButton>
            <ShadcnButton size="field" variant="ghost"
              type="button"
              className="three-tool-btn"
              onClick={() => setCameraPreset("reset")}
              disabled={!webglReady}
              title="复位视角"
            >
              ⤢ 复位
            </ShadcnButton>
            <ShadcnButton size="field" variant="ghost"
              type="button"
              className={`three-tool-btn ${autoRotate ? "active" : ""}`}
              aria-pressed={autoRotate}
              onClick={() => setAutoRotate((a) => !a)}
              title="切换星空自动漫游"
            >
              {autoRotate ? "⏹ 停止漫游" : "▶ 漫游巡航"}
            </ShadcnButton>
          </div>
        </div>}

        {hoveredBody && <SpaceBodyHint body={hoveredBody} bodyName={bodyName} />}

        {immersive && <ShadcnButton ref={exitImmersiveRef} size="sm" className="space-immersive-exit" aria-label="退出 3D 星盘展开" onClick={() => setImmersive(false)} variant="outline" type="button"><Minimize2 aria-hidden="true" />退出展开</ShadcnButton>}
        {webglReady === false && <div className="space-canvas-fallback">
          <p role="status">当前无法使用 WebGL。</p>
          {!immersive && <ShadcnButton size="sm" variant="outline" type="button" onClick={() => setActiveTab("svg")}>查看正交投影</ShadcnButton>}
        </div>}
        {webglReady && skyMode && !sky && <p className="space-sky-status" role="status">{details?.status === "loading" ? "正在读取天球数据…" : "缺少同一时刻的命盘位置，无法对齐三维天球。"}</p>}
      </div>

      <SpaceProjection active={activeTab === "svg" && visible} panelId={`${tabsId}-view-svg-panel`} tabId={`${tabsId}-view-svg-tab`}
        center={center} bodies={bodies} orbits={orbits} maxDistance={maxDistance} bodyName={bodyName} />

      {!bodies.length && <p className="space-empty-state" role="status">未提供有效天体空间坐标。</p>}
    </Card>;

  const inspector = <div className="space-detail-tabs" data-workbench-inspector={phone ? undefined : "pane"} hidden={immersive}>
    {detailContent}
    <InspectorSection title="天体空间坐标">
      {phone && <p className="space-scroll-hint">左右滑动查看完整表格</p>}
      {coordinateTable}
    </InspectorSection>
  </div>;
  if (renderWorkbench) return renderWorkbench({ stage, inspector, immersive });

  const settingsPane = controls && !immersive ? <aside className="space-chart-settings" data-workbench-settings="pane">{controls}</aside> : null;
  return <ResponsiveWorkbench title="三维星图"
    className={`space-chart${immersive ? " is-immersive" : ""}`}
    overlayClassName="space-mobile-overlay" preserveStage
    settings={phone ? controls : settingsPane} showSettings={Boolean(controls)} showMobileActions={!immersive}
    desktopColumns={immersive ? undefined : controls ? "standard" : "chart-side"} desktopFill
    workspaceLayout="space-chart" workspaceLabel="3D 星盘工作台"
    stage={stage} detailsLabel="资料"
    details={inspector}
  />;
}
