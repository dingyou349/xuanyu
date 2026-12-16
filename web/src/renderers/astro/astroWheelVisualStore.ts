import { useSyncExternalStore } from "react";
import {
  dispatchWindowEvent,
  readStringStorage,
  writeJsonStorage,
  writeStringStorage,
} from "../shared/rendererStorage";
import {
  GLOBAL_SETTINGS_EVENT,
  GLOBAL_SETUP_STORAGE_KEY,
  LEGACY_WHEEL_VISUAL_KEY,
  WHEEL_VISUAL_EVENT,
  normalizeWheelVisualStyle,
  readRawGlobalSetup,
  type GlobalWheelVisualStyle,
} from "../../shell/globalSettings";

export type AstroWheelVisualStyle = GlobalWheelVisualStyle;
export const ASTRO_WHEEL_VISUAL_STORAGE_KEY = LEGACY_WHEEL_VISUAL_KEY;

export interface AstroWheelVisualPreset {
  key: AstroWheelVisualStyle;
  shortLabel: string;
  label: string;
  hint: string;
  swatches: readonly [string, string, string];
}

export const ASTRO_WHEEL_VISUAL_PRESETS: readonly AstroWheelVisualPreset[] = [
  {
    key: "astrolabe",
    shortLabel: "天球仪",
    label: "天球仪",
    hint: "跟随当前外观配色，清爽易读",
    swatches: ["#FCFBF7", "#155E4E", "#A63426"],
  },
  {
    key: "celestial_dark",
    shortLabel: "星曜暗盘",
    label: "星曜暗盘",
    hint: "固定深蓝星空与金线，不随浅色变化",
    swatches: ["#0B1324", "#E8C680", "#62D2DC"],
  },
  {
    key: "classical",
    shortLabel: "古典细线",
    label: "古典细线",
    hint: "传统细线排布，完整呈现古典界限与宿度",
    swatches: ["#FAF8F3", "#3B4A45", "#8D631C"],
  },
];

export function astroWheelVisualShortLabel(style: AstroWheelVisualStyle): string {
  return ASTRO_WHEEL_VISUAL_PRESETS.find((item) => item.key === style)?.shortLabel ?? "天球仪";
}

let cachedVisual: AstroWheelVisualStyle | null = null;

export function readAstroWheelVisualStyle(): AstroWheelVisualStyle {
  if (typeof window !== "undefined") {
    try {
      const rawGlobal = readRawGlobalSetup();
      if (rawGlobal.wheelVisualStyle !== undefined) {
        cachedVisual = normalizeWheelVisualStyle(rawGlobal.wheelVisualStyle);
        return cachedVisual;
      }
      const legacyRaw = readStringStorage(LEGACY_WHEEL_VISUAL_KEY);
      if (legacyRaw) {
        cachedVisual = normalizeWheelVisualStyle(legacyRaw);
        return cachedVisual;
      }
      // Automatically reset cached state if localStorage was cleared (e.g., in tests)
      cachedVisual = null;
      return "astrolabe";
    } catch {
      /* ignore storage errors */
    }
  }
  return cachedVisual ?? "astrolabe";
}

export function writeAstroWheelVisualStyle(style: AstroWheelVisualStyle): void {
  const normalized = normalizeWheelVisualStyle(style);
  cachedVisual = normalized;
  writeJsonStorage(GLOBAL_SETUP_STORAGE_KEY, { ...readRawGlobalSetup(), wheelVisualStyle: normalized });
  writeStringStorage(LEGACY_WHEEL_VISUAL_KEY, normalized);
  dispatchWindowEvent(WHEEL_VISUAL_EVENT);
  dispatchWindowEvent(GLOBAL_SETTINGS_EVENT);
}

function subscribe(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onUpdate = () => {
    cachedVisual = null;
    listener();
  };
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key === LEGACY_WHEEL_VISUAL_KEY || event.key === GLOBAL_SETUP_STORAGE_KEY) {
      cachedVisual = null;
      listener();
    }
  };
  window.addEventListener(WHEEL_VISUAL_EVENT, onUpdate);
  window.addEventListener(GLOBAL_SETTINGS_EVENT, onUpdate);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(WHEEL_VISUAL_EVENT, onUpdate);
    window.removeEventListener(GLOBAL_SETTINGS_EVENT, onUpdate);
    window.removeEventListener("storage", onStorage);
  };
}

export function useAstroWheelVisualStyle(): [
  AstroWheelVisualStyle,
  (style: AstroWheelVisualStyle) => void,
] {
  const style = useSyncExternalStore<AstroWheelVisualStyle>(
    subscribe,
    readAstroWheelVisualStyle,
    () => "astrolabe",
  );
  return [style, writeAstroWheelVisualStyle];
}

export type MobileWheelDensity = "clean" | "detailed";
export const MOBILE_WHEEL_DENSITY_STORAGE_KEY = "xuanyu.astro.mobileWheelDensity";
const MOBILE_WHEEL_DENSITY_EVENT = "xuanyu:astro-mobile-density";

function normalizeMobileWheelDensity(raw: unknown): MobileWheelDensity {
  return raw === "detailed" ? "detailed" : "clean";
}

let cachedMobileDensity: MobileWheelDensity | null = null;

export function readMobileWheelDensity(): MobileWheelDensity {
  const raw = readStringStorage(MOBILE_WHEEL_DENSITY_STORAGE_KEY);
  if (raw) {
    cachedMobileDensity = normalizeMobileWheelDensity(raw);
    return cachedMobileDensity;
  }
  if (typeof window !== "undefined") {
    cachedMobileDensity = null;
    return "clean";
  }
  return cachedMobileDensity ?? "clean";
}

export function writeMobileWheelDensity(density: MobileWheelDensity): void {
  const normalized = normalizeMobileWheelDensity(density);
  cachedMobileDensity = normalized;
  writeStringStorage(MOBILE_WHEEL_DENSITY_STORAGE_KEY, normalized);
  dispatchWindowEvent(MOBILE_WHEEL_DENSITY_EVENT);
}

function subscribeMobileDensity(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onUpdate = () => {
    cachedMobileDensity = null;
    listener();
  };
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key === MOBILE_WHEEL_DENSITY_STORAGE_KEY) {
      cachedMobileDensity = null;
      listener();
    }
  };
  window.addEventListener(MOBILE_WHEEL_DENSITY_EVENT, onUpdate);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(MOBILE_WHEEL_DENSITY_EVENT, onUpdate);
    window.removeEventListener("storage", onStorage);
  };
}

export function useMobileWheelDensity(): [
  MobileWheelDensity,
  (density: MobileWheelDensity) => void,
] {
  const density = useSyncExternalStore<MobileWheelDensity>(
    subscribeMobileDensity,
    readMobileWheelDensity,
    () => "clean",
  );
  return [density, writeMobileWheelDensity];
}
