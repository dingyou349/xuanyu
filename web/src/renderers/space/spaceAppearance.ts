import * as THREE from "three";
import { useMemo, useSyncExternalStore } from "react";

export const SPACE_APPEARANCE_KEY = "horosa.space3d.appearance.v1";
const appearanceChange = "horosa:space-appearance";
let sessionAppearance: string | null = null;

export const defaultSpaceAppearance = {
  autoRotate: false, showEarth: true, showEarthAxis: false, hideNearby: true,
  virtual28: false, hide28: false, hidePolar: false, hideFixed: false, showDipperLine: false,
  fov: 45, longitude: 0, latitude: 45, sunIntensity: 6.5, ambientIntensity: 0.3,
  starDistance: 50, starRadius: 1.5, encoding: "sRGB" as "sRGB" | "Linear",
  background: "#000000", gridColor: "#ff0000", sunColor: "#ffffff",
  ambientColor: "#ffffff", textColor: "#ffffff",
};
export type SpaceAppearance = typeof defaultSpaceAppearance;
export type SpaceBooleanKey = { [K in keyof SpaceAppearance]: SpaceAppearance[K] extends boolean ? K : never }[keyof SpaceAppearance];

const limits: Partial<Record<keyof SpaceAppearance, [number, number]>> = {
  fov: [30, 120], longitude: [0, 360], latitude: [-90, 90],
  sunIntensity: [0, 6.5], ambientIntensity: [0, 0.3], starDistance: [0, 500], starRadius: [0.5, 8],
};

/** Ignore corrupt or future settings rather than applying invalid WebGL values. */
export function readSpaceAppearance(): SpaceAppearance {
  return parseAppearance(appearanceSnapshot());
}

function appearanceSnapshot(): string | null {
  try { return sessionAppearance ?? localStorage.getItem(SPACE_APPEARANCE_KEY); }
  catch { return sessionAppearance; }
}

function parseAppearance(source: string | null): SpaceAppearance {
  const result: SpaceAppearance = { ...defaultSpaceAppearance };
  try {
    const raw = JSON.parse(source || "null");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return result;
    for (const key of Object.keys(result) as (keyof SpaceAppearance)[]) {
      const value = raw[key];
      const original = defaultSpaceAppearance[key];
      if (typeof original === "boolean" && typeof value === "boolean") (result as any)[key] = value;
      else if (typeof original === "number" && typeof value === "number" && Number.isFinite(value)) {
        const range = limits[key];
        if (range && value >= range[0] && value <= range[1]) (result as any)[key] = value;
      } else if (key === "encoding" && (value === "sRGB" || value === "Linear")) result.encoding = value;
      else if (typeof original === "string" && key !== "encoding" && typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) (result as any)[key] = value;
    }
  } catch { /* Storage can be unavailable; use the defaults for this session. */ }
  return result;
}

export function saveSpaceAppearance(value: SpaceAppearance): void {
  const source = JSON.stringify(value);
  try {
    localStorage.setItem(SPACE_APPEARANCE_KEY, source);
    sessionAppearance = null;
  } catch { sessionAppearance = source; }
  window.dispatchEvent(new Event(appearanceChange));
}

function subscribeAppearance(update: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === SPACE_APPEARANCE_KEY || event.key === null) update();
  };
  window.addEventListener(appearanceChange, update);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(appearanceChange, update);
    window.removeEventListener("storage", onStorage);
  };
}

/** Standalone and embedded charts can stay mounted at the same time. */
export function useSpaceAppearance(): SpaceAppearance {
  const source = useSyncExternalStore(subscribeAppearance, appearanceSnapshot, () => null);
  return useMemo(() => parseAppearance(source), [source]);
}

export function updateSpaceAppearance(update: (previous: SpaceAppearance) => SpaceAppearance): void {
  saveSpaceAppearance(update(readSpaceAppearance()));
}

const selectedFieldsOfView = new WeakMap<THREE.PerspectiveCamera, number>();

/** Keep the selected field visible across the narrower dimension on portrait screens. */
function updateSpaceProjection(camera: THREE.PerspectiveCamera): void {
  const selected = selectedFieldsOfView.get(camera) ?? camera.fov;
  const aspect = camera.aspect;
  camera.fov = aspect < 1
    ? Math.min(179, 2 * Math.atan(Math.tan(selected * Math.PI / 360) / aspect) * 180 / Math.PI)
    : selected;
  camera.updateProjectionMatrix();
}

export function setSpaceFieldOfView(camera: THREE.PerspectiveCamera, fov: number): void {
  selectedFieldsOfView.set(camera, fov);
  updateSpaceProjection(camera);
}

export function resizeSpaceCamera(camera: THREE.PerspectiveCamera, aspect: number): void {
  if (!Number.isFinite(aspect) || aspect <= 0) return;
  camera.aspect = aspect;
  updateSpaceProjection(camera);
}

/** Update existing scene objects without rebuilding the WebGL context while a slider is dragged. */
export function applySpaceAppearance(scene: THREE.Scene, camera: THREE.PerspectiveCamera, options: SpaceAppearance): void {
  scene.background = new THREE.Color(options.background);
  setSpaceFieldOfView(camera, options.fov);
  scene.traverse((object) => {
    if (object.name === "space-ambient" && object instanceof THREE.AmbientLight) {
      object.color.set(options.ambientColor); object.intensity = options.ambientIntensity;
    }
    if (object.name === "space-sun-light" && object instanceof THREE.DirectionalLight) {
      object.color.set(options.sunColor); object.intensity = options.sunIntensity;
    }
    if (object.userData.spaceStarGroup) object.scale.setScalar((135 + options.starDistance) / 185);
    if (object.userData.spaceNearby) object.visible = !options.hideNearby;
    const material = (object as THREE.Mesh).material;
    for (const item of Array.isArray(material) ? material : material ? [material] : []) {
      if (object.userData.spaceGrid && "color" in item) (item as THREE.LineBasicMaterial).color.set(options.gridColor);
      if (object.userData.spaceText && "color" in item) (item as THREE.SpriteMaterial).color.set(options.textColor);
      if (object.userData.spaceSunHalo && item instanceof THREE.SpriteMaterial) {
        item.color.set(options.sunColor); item.opacity = options.sunIntensity / 6.5;
      }
      if (object.userData.spaceStar && item instanceof THREE.PointsMaterial) {
        item.color.set(object.userData.baseColor).multiply(new THREE.Color(options.ambientColor));
        item.size = object.userData.baseSize * options.starRadius / 1.5;
        item.transparent = true; item.opacity = options.ambientIntensity / 0.3;
      }
      const texture = (item as THREE.SpriteMaterial).map;
      if (texture) {
        texture.colorSpace = options.encoding === "sRGB" ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace;
        texture.needsUpdate = true;
      }
    }
  });
}
