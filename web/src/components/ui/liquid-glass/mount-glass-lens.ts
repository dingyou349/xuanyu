import ink from "../../../assets/liquid-glass/ink.svg?no-inline";
import xuan from "../../../assets/liquid-glass/xuan.svg?no-inline";
import snow from "../../../assets/liquid-glass/snow.svg?no-inline";
import { LiquidGlassRenderer } from "../../../vendor/liquid-glass-oss/LiquidGlassRenderer";
import { defaultLiquidGlassSettings } from "../../../vendor/liquid-glass-oss/types";
import { getGlassContextManager, type GlassLease, type LiquidGlassContextManager } from "./context-manager";

const preferenceQueries = [
  "(prefers-reduced-motion: reduce)",
  "(prefers-reduced-transparency: reduce)",
  "(prefers-contrast: more)",
  "(forced-colors: active)",
];

/** Hosts can apply these same Vite-packaged assets to their own background layer. */
export const glassBackgrounds = Object.freeze({ ink, xuan, snow });

export function glassBackgroundFor(root: HTMLElement) {
  if (root.dataset.theme !== "paper") return glassBackgrounds.ink;
  return root.dataset.horosaTone === "snow" ? glassBackgrounds.snow : glassBackgrounds.xuan;
}

/** Attach a purely decorative lens to its parent. All controls remain in the DOM above it. */
export function mountGlassLens(holder: HTMLElement, manager: LiquidGlassContextManager = getGlassContextManager()): () => void {
  const parentNode = holder.parentElement;
  if (!parentNode) return () => {};
  const parent: HTMLElement = parentNode;
  const doc = holder.ownerDocument;
  const view = doc.defaultView;
  if (!view) return () => {};

  holder.setAttribute("aria-hidden", "true");
  holder.style.pointerEvents = "none";
  holder.hidden = true;
  const media = preferenceQueries.map((query) => view.matchMedia?.(query)).filter((entry): entry is MediaQueryList => Boolean(entry));
  let renderer: LiquidGlassRenderer | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let lostCanvas: HTMLCanvasElement | null = null;
  let lease: GlassLease | null = null;
  let generation = 0;
  let frame = 0;
  let destroyed = false;
  let failed = false;
  let lost = false;
  let restoredOnce = false;
  let pointerInside = false;
  let intersects = typeof IntersectionObserver === "undefined";
  let lastSource = "";
  let lastWidth = 0;
  let lastHeight = 0;

  const release = (contextLost = false) => {
    generation++;
    const oldRenderer = renderer;
    const oldLease = lease;
    const oldCanvas = canvas;
    renderer = null;
    lease = null;
    canvas = null;
    try { oldRenderer?.dispose(); } catch { /* always release the lease and expose the fallback */ }
    if (contextLost) oldLease?.contextLost();
    else oldLease?.release();
    if (oldCanvas && contextLost && !restoredOnce) {
      lostCanvas = oldCanvas;
    } else if (oldCanvas) {
      oldCanvas.removeEventListener("webglcontextrestored", onRestored);
      oldCanvas.remove();
    }
    holder.hidden = true;
    lastSource = "";
    lastWidth = 0;
    lastHeight = 0;
  };
  const schedule = () => {
    if (!destroyed && !frame) frame = view.requestAnimationFrame(refresh);
  };
  const gate = () => {
    if (doc.hidden || media.some((item) => item.matches)) {
      if (frame) view.cancelAnimationFrame(frame);
      frame = 0;
      if (renderer || lease) release();
    } else {
      schedule();
    }
  };
  const isVisible = (rect: DOMRect) => intersects && rect.width > 0 && rect.height > 0 &&
    rect.right > 0 && rect.bottom > 0 && rect.left < view.innerWidth && rect.top < view.innerHeight;

  function refresh() {
    frame = 0;
    if (destroyed) return;
    const rect = parent.getBoundingClientRect();
    if (doc.hidden || media.some((item) => item.matches) || !isVisible(rect)) {
      if (renderer || lease) release();
      return;
    }
    if (failed || lost) return;
    const source = glassBackgroundFor(doc.documentElement);
    const focused = parent.contains(doc.activeElement);
    const priority = focused ? 3 : pointerInside ? 2 : 1;
    if (!renderer) {
      const requested = manager.acquire({ priority, evictable: !focused, onRevoke: () => release() });
      if (!requested) return;
      lease = requested;
      const nextCanvas = doc.createElement("canvas");
      nextCanvas.className = "xy-glass-lens-canvas";
      nextCanvas.setAttribute("aria-hidden", "true");
      nextCanvas.style.pointerEvents = "none";
      nextCanvas.addEventListener("webglcontextrestored", onRestored);
      holder.append(nextCanvas);
      canvas = nextCanvas;
      holder.hidden = false;
      const token = ++generation;
      try {
        renderer = new LiquidGlassRenderer(nextCanvas, source, defaultLiquidGlassSettings, {
          onContextLost: () => {
            if (!destroyed && token === generation) { lost = true; release(true); }
          },
          onError: () => {
            // An already cached image can fail during construction, before assignment.
            queueMicrotask(() => {
              if (!destroyed && token === generation) { failed = true; release(); }
            });
          },
        });
        lastSource = source;
        renderer.setBackgroundSampling(true);
        renderer.start();
      } catch {
        failed = true;
        release();
        return;
      }
    }
    lease?.setEvictable(!focused);
    lease?.setPriority(priority);
    const active = renderer;
    try {
      if (source !== lastSource) { active.setImage(source); lastSource = source; }
      if (rect.width !== lastWidth || rect.height !== lastHeight) {
        lastWidth = rect.width;
        lastHeight = rect.height;
        active.resize(rect.width, rect.height);
        active.setSettings({ ...defaultLiquidGlassSettings, lensWidth: rect.width, lensHeight: rect.height, radius: 16, opacity: 0.35, chromaticAberration: 0.012, shadow: 0, tintColor: [1, 0.98, 0.95] });
        active.setGeometry(rect.width / 2, rect.height / 2, 0, false);
      } else {
        active.draw();
      }
    } catch {
      failed = true;
      release();
    }
  }

  function onPointer(event: Event) {
    pointerInside = event.type === "pointerenter";
    schedule();
  }

  function onRestored(event: Event) {
    if (!lost || restoredOnce || destroyed || !lostCanvas || event.target !== lostCanvas) return;
    restoredOnce = true;
    lost = false;
    failed = false;
    const restored = lostCanvas;
    lostCanvas = null;
    restored.removeEventListener("webglcontextrestored", onRestored);
    // The restored old canvas will not be reused; explicitly retire its context.
    try { restored.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext(); } catch { /* already unavailable */ }
    restored.remove();
    schedule();
  }
  const unsubscribeAvailability = manager.subscribeAvailability(schedule);
  const intersection = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver((entries) => {
    intersects = entries.some((entry) => entry.target === parent && entry.isIntersecting);
    if (!intersects) {
      if (frame) view.cancelAnimationFrame(frame);
      frame = 0;
      if (renderer || lease) release();
    } else schedule();
  });
  const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
  const theme = new MutationObserver(schedule);
  intersection?.observe(parent);
  resize?.observe(parent);
  const background = doc.querySelector<HTMLElement>("[data-liquid-glass-background]");
  if (background && background !== parent) resize?.observe(background);
  theme.observe(doc.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-horosa-tone"] });
  media.forEach((item) => item.addEventListener?.("change", gate));
  view.addEventListener("resize", schedule);
  view.addEventListener("scroll", schedule, true);
  doc.addEventListener("visibilitychange", gate);
  parent.addEventListener("pointerenter", onPointer);
  parent.addEventListener("pointerleave", onPointer);
  parent.addEventListener("focusin", schedule);
  parent.addEventListener("focusout", schedule);
  schedule();

  return () => {
    if (destroyed) return;
    destroyed = true;
    if (frame) view.cancelAnimationFrame(frame);
    intersection?.disconnect();
    resize?.disconnect();
    theme.disconnect();
    media.forEach((item) => item.removeEventListener?.("change", gate));
    view.removeEventListener("resize", schedule);
    view.removeEventListener("scroll", schedule, true);
    doc.removeEventListener("visibilitychange", gate);
    parent.removeEventListener("pointerenter", onPointer);
    parent.removeEventListener("pointerleave", onPointer);
    parent.removeEventListener("focusin", schedule);
    parent.removeEventListener("focusout", schedule);
    unsubscribeAvailability();
    release();
    if (lostCanvas) {
      lostCanvas.removeEventListener("webglcontextrestored", onRestored);
      lostCanvas.remove();
      lostCanvas = null;
    }
  };
}
