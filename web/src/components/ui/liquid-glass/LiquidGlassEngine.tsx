import { useEffect } from "react";
import { LiquidGlassAmbientCanvas } from "./LiquidGlassAmbientCanvas";

export const GLASS_FROST_DEFAULT = 32;
const GLASS_FROST_KEY = "xuanyu.glass.frost";
const GLASS_FROST_EVENT = "xuanyu:glass-frost-updated";

function clampFrost(value: number): number {
  if (!Number.isFinite(value)) return GLASS_FROST_DEFAULT;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function readGlassFrost(): number {
  if (typeof window === "undefined") return GLASS_FROST_DEFAULT;
  try {
    const raw = window.localStorage.getItem(GLASS_FROST_KEY);
    if (raw === null || raw === "") return GLASS_FROST_DEFAULT;
    return clampFrost(Number(raw));
  } catch {
    return GLASS_FROST_DEFAULT;
  }
}

export function formatGlassFrostLabel(value: number): string {
  const v = clampFrost(value);
  if (v <= 20) return `${v}% · 极透`;
  if (v <= 55) return `${v}% · 通透`;
  return `${v}% · 雾化`;
}

export function applyGlassFrost(value: number): number {
  const v = clampFrost(value);
  if (typeof document === "undefined") return v;
  const t = v / 100;
  const root = document.documentElement;
  root.style.setProperty("--xy-glass-frost", t.toFixed(2));
  root.style.setProperty("--xy-glass-blur", `${(8 + t * 20).toFixed(1)}px`);
  return v;
}

export function saveGlassFrost(value: number): number {
  const v = applyGlassFrost(value);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(GLASS_FROST_KEY, String(v));
    } catch {
      /* 隐私模式：内存态仍生效 */
    }
    window.dispatchEvent(new CustomEvent<number>(GLASS_FROST_EVENT, { detail: v }));
  }
  return v;
}

export function subscribeGlassFrost(listener: (value: number) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onEvent = (ev: Event) => listener(clampFrost((ev as CustomEvent<number>).detail));
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === GLASS_FROST_KEY) listener(readGlassFrost());
  };
  window.addEventListener(GLASS_FROST_EVENT, onEvent);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(GLASS_FROST_EVENT, onEvent);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * 全局 iOS 27 统一 WebGL 液态环境宿主（随 AppShell 挂载一次）。
 * 已撤除高开销的 Chromium SVG feDisplacementMap 像素回读路径，改为单张低分辨率 WebGL 液态环境画布
 * 与纯 CSS 雾化/菲涅尔高光边协作，实现 60/120fps 合成性能与零卡片级 backdrop-filter 开销。
 */
export function LiquidGlassDefs() {
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.removeAttribute("data-ios-svg-lens");
    applyGlassFrost(readGlassFrost());
  }, []);

  return <LiquidGlassAmbientCanvas />;
}
