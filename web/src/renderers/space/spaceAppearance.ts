import * as THREE from "three";
import { useMemo, useSyncExternalStore } from "react";

export const SPACE_APPEARANCE_KEY = "xuanyu.space3d.appearance.v1";
const appearanceChange = "xuanyu:space-appearance";
let sessionAppearance: string | null = null;

export type SpaceThemeId = "ink" | "paper" | "snow";
export type SpaceCanvasTone = "theme" | "dark";
export type SpaceBadgeDensity = "core" | "all" | "none";

export type ResolvedSpacePalette = {
  themeId: SpaceThemeId;
  background: string;
  gridColor: string;
  eclipticColor: number;
  textColor: string;
  sunColor: string;
  ambientColor: string;
  equatorColor: number;
  horizonColor: number;
  meridianColor: number;
  primeVerticalColor: number;
  axesColor: number;
  aspectColors: {
    conjunction: number;
    harmonious: number;
    tense: number;
    minor: number;
  };
  starColors: {
    su28: number;
    polar: number;
    dipper: number;
    fixed: number;
  };
  zodiacColors: [string, string, string, string];
  skyColors: [string, string, string, string];
  planetColors: Record<string, number>;
  dustColor: number;
  dustOpacity: number;
  haloStroke: string;
  saturnRingColor: number;
  dipperLineColor: number;
  armillaryMetalColor: number;
  armillaryAccentColor: number;
  frontHouseOpacity: number;
  backHouseOpacity: number;
  planetRimStrength: number;
};

const SPACE_THEME_PALETTES: Record<SpaceThemeId, Omit<ResolvedSpacePalette, "themeId">> = {
  ink: {
    background: "#080B12",
    gridColor: "#4A5263",
    eclipticColor: 0xE3C17A,
    textColor: "#F3EEE6",
    sunColor: "#E3C17A",
    ambientColor: "#F3EEE6",
    equatorColor: 0x6EB5E8,
    horizonColor: 0x6DC79E,
    meridianColor: 0xB898CE,
    primeVerticalColor: 0x72C2B8,
    axesColor: 0x7FA8D4,
    aspectColors: {
      conjunction: 0xE3C17A,
      harmonious: 0x6DC79E,
      tense: 0xEA715E,
      minor: 0x9AA8B8,
    },
    starColors: {
      su28: 0xCFE6D8,
      polar: 0xFFD97A,
      dipper: 0xF2F7FF,
      fixed: 0xE8DFCA,
    },
    zodiacColors: ["#E3C17A", "#C8C2B6", "#6EB5E8", "#EA715E"],
    skyColors: ["#E3C17A", "#C9B96E", "#B58EE0", "#6EB5E8"],
    planetColors: {
      Sun: 0xF5B942,
      Earth: 0x6EB5E8,
      Moon: 0xE4ECF5,
      Mercury: 0xF2A65A,
      Venus: 0x6DC79E,
      Mars: 0xEA715E,
      Jupiter: 0xE89B4C,
      Saturn: 0xD4AF6A,
      Uranus: 0x5EC2BA,
      Neptune: 0x8BA4E8,
      Pluto: 0xB58EE0,
      Chiron: 0x4CD4A0,
      "North Node": 0x6EB5E8,
      "South Node": 0xE0809C,
    },
    dustColor: 0x9EB4D8,
    dustOpacity: 0.24,
    haloStroke: "rgba(8, 11, 18, 0.88)",
    saturnRingColor: 0xD9B97E,
    dipperLineColor: 0x6EB5E8,
    armillaryMetalColor: 0xD6AE5E,
    armillaryAccentColor: 0xE3C17A,
    frontHouseOpacity: 0.5,
    backHouseOpacity: 0.14,
    planetRimStrength: 0.4,
  },
  paper: {
    background: "#EFECE4",
    gridColor: "#7C7468",
    eclipticColor: 0x755218,
    textColor: "#182320",
    sunColor: "#9A6C1E",
    ambientColor: "#FCFAF6",
    equatorColor: 0x1B5685,
    horizonColor: 0x0B4D40,
    meridianColor: 0x6A4D85,
    primeVerticalColor: 0x1A6B6E,
    axesColor: 0x0B4D40,
    aspectColors: {
      conjunction: 0x7E591E,
      harmonious: 0x1D6644,
      tense: 0xA63426,
      minor: 0x525D58,
    },
    starColors: {
      su28: 0x185C3E,
      polar: 0x755218,
      dipper: 0x141A18,
      fixed: 0x44534E,
    },
    zodiacColors: ["#A03022", "#755218", "#0B4D40", "#1B5685"],
    skyColors: ["#755218", "#6B5E22", "#6A4D85", "#1B5685"],
    planetColors: {
      Sun: 0xA86E14,
      Earth: 0x1B5685,
      Moon: 0x4A5B6B,
      Mercury: 0x9E5718,
      Venus: 0x185C3E,
      Mars: 0xA63426,
      Jupiter: 0x8A4E16,
      Saturn: 0x694E22,
      Uranus: 0x1A6B6E,
      Neptune: 0x2B4F8A,
      Pluto: 0x6A4D85,
      Chiron: 0x0B4D40,
      "North Node": 0x1B5685,
      "South Node": 0x8C3A5E,
    },
    dustColor: 0x7C7468,
    dustOpacity: 0.15,
    haloStroke: "rgba(239, 236, 228, 0.92)",
    saturnRingColor: 0x8F6B32,
    dipperLineColor: 0x1B5685,
    armillaryMetalColor: 0x8C6726,
    armillaryAccentColor: 0x0B4D40,
    frontHouseOpacity: 0.46,
    backHouseOpacity: 0.12,
    planetRimStrength: 0.24,
  },
  snow: {
    background: "#F5F7FA",
    gridColor: "#7B8494",
    eclipticColor: 0x7B591B,
    textColor: "#1D1D1F",
    sunColor: "#9A6E18",
    ambientColor: "#FFFFFF",
    equatorColor: 0x17528A,
    horizonColor: 0x0B5245,
    meridianColor: 0x65488A,
    primeVerticalColor: 0x0F5D56,
    axesColor: 0x0B5245,
    aspectColors: {
      conjunction: 0x7F5B18,
      harmonious: 0x176644,
      tense: 0xB83227,
      minor: 0x5C636E,
    },
    starColors: {
      su28: 0x0B5245,
      polar: 0x7B591B,
      dipper: 0x1D1D1F,
      fixed: 0x424245,
    },
    zodiacColors: ["#C0392B", "#7B591B", "#0B5245", "#17528A"],
    skyColors: ["#7B591B", "#5E6330", "#65488A", "#17528A"],
    planetColors: {
      Sun: 0xA87212,
      Earth: 0x17528A,
      Moon: 0x4B5563,
      Mercury: 0xA35318,
      Venus: 0x0B5245,
      Mars: 0xC0392B,
      Jupiter: 0x8C4B16,
      Saturn: 0x6A501F,
      Uranus: 0x0F5D56,
      Neptune: 0x264B8C,
      Pluto: 0x65488A,
      Chiron: 0x165E43,
      "North Node": 0x17528A,
      "South Node": 0x943461,
    },
    dustColor: 0x7B8494,
    dustOpacity: 0.14,
    haloStroke: "rgba(245, 247, 250, 0.94)",
    saturnRingColor: 0x856630,
    dipperLineColor: 0x17528A,
    armillaryMetalColor: 0x826328,
    armillaryAccentColor: 0x0B5245,
    frontHouseOpacity: 0.48,
    backHouseOpacity: 0.13,
    planetRimStrength: 0.24,
  },
};

const LEGACY_GRID_SENTINEL = "#ff0000";

export const defaultSpaceAppearance = {
  autoRotate: false, showEarth: true, showEarthAxis: false, hideNearby: true,
  virtual28: false, hide28: false, hidePolar: false, hideFixed: false, showDipperLine: false,
  canvasTone: "theme" as SpaceCanvasTone,
  badgeDensity: "core" as SpaceBadgeDensity,
  fov: 45, longitude: 0, latitude: 45, sunIntensity: 6.5, ambientIntensity: 0.3,
  starDistance: 50, starRadius: 1.5, encoding: "sRGB" as "sRGB" | "Linear",
  background: "#080B12", gridColor: "#4A5263", sunColor: "#E3C17A",
  ambientColor: "#F3EEE6", textColor: "#F3EEE6",
};
export type SpaceAppearance = typeof defaultSpaceAppearance;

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
    const raw = JSON.parse(source || "null") as unknown;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return result;
    const rawMap = raw as Record<string, unknown>;
    const resultMap = result as unknown as Record<string, unknown>;
    for (const key of Object.keys(result) as (keyof SpaceAppearance)[]) {
      const value = rawMap[key];
      const original = defaultSpaceAppearance[key];
      if (typeof original === "boolean" && typeof value === "boolean") resultMap[key] = value;
      else if (typeof original === "number" && typeof value === "number" && Number.isFinite(value)) {
        const range = limits[key];
        if (range && value >= range[0] && value <= range[1]) resultMap[key] = value;
      } else if (key === "encoding" && (value === "sRGB" || value === "Linear")) result.encoding = value;
      else if (key === "canvasTone" && (value === "theme" || value === "dark")) result.canvasTone = value;
      else if (key === "badgeDensity" && (value === "core" || value === "all" || value === "none")) result.badgeDensity = value;
      else if (typeof original === "string" && key !== "encoding" && key !== "canvasTone" && key !== "badgeDensity" && typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) {
        if (key === "gridColor" && value.toLowerCase() === LEGACY_GRID_SENTINEL) {
          result.gridColor = defaultSpaceAppearance.gridColor;
        } else {
          resultMap[key] = value;
        }
      }
    }
  } catch { /* Storage can be unavailable; use the defaults for this session. */ }
  return result;
}

function saveSpaceAppearance(value: SpaceAppearance): void {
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

export function resetSpaceAppearanceColors(): void {
  updateSpaceAppearance(previous => ({
    ...previous,
    background: defaultSpaceAppearance.background,
    gridColor: defaultSpaceAppearance.gridColor,
    sunColor: defaultSpaceAppearance.sunColor,
    ambientColor: defaultSpaceAppearance.ambientColor,
    textColor: defaultSpaceAppearance.textColor,
  }));
}

function readDocumentSpaceTheme(): SpaceThemeId {
  if (typeof document === "undefined") return "ink";
  const root = document.documentElement;
  const theme = root.getAttribute("data-theme");
  const tone = root.getAttribute("data-xuanyu-tone");
  if (theme === "paper") {
    return tone === "snow" ? "snow" : "paper";
  }
  return "ink";
}

function subscribeDocumentSpaceTheme(update: () => void) {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return () => {};
  const observer = new MutationObserver(update);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-xuanyu-tone"] });
  return () => observer.disconnect();
}

export function useDocumentSpaceTheme(): SpaceThemeId {
  return useSyncExternalStore(subscribeDocumentSpaceTheme, readDocumentSpaceTheme, () => "ink");
}

const sameHex = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function resolveSpacePalette(appearance: SpaceAppearance, themeId: SpaceThemeId = "ink"): ResolvedSpacePalette {
  const normalizedTheme: SpaceThemeId = themeId === "paper" || themeId === "snow" ? themeId : "ink";
  const effectiveThemeId: SpaceThemeId = appearance.canvasTone === "dark" ? "ink" : normalizedTheme;
  const base = SPACE_THEME_PALETTES[effectiveThemeId];
  return {
    themeId: effectiveThemeId,
    ...base,
    background: sameHex(appearance.background, defaultSpaceAppearance.background) ? base.background : appearance.background,
    gridColor: sameHex(appearance.gridColor, defaultSpaceAppearance.gridColor) || sameHex(appearance.gridColor, LEGACY_GRID_SENTINEL) ? base.gridColor : appearance.gridColor,
    sunColor: sameHex(appearance.sunColor, defaultSpaceAppearance.sunColor) ? base.sunColor : appearance.sunColor,
    ambientColor: sameHex(appearance.ambientColor, defaultSpaceAppearance.ambientColor) ? base.ambientColor : appearance.ambientColor,
    textColor: sameHex(appearance.textColor, defaultSpaceAppearance.textColor) ? base.textColor : appearance.textColor,
  };
}

export function resolveEffectiveSpaceAppearance(appearance: SpaceAppearance, themeId: SpaceThemeId = "ink"): SpaceAppearance {
  const palette = resolveSpacePalette(appearance, themeId);
  return {
    ...appearance,
    background: palette.background,
    gridColor: palette.gridColor,
    sunColor: palette.sunColor,
    ambientColor: palette.ambientColor,
    textColor: palette.textColor,
  };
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
