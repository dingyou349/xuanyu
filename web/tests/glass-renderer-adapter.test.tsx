import { afterEach, describe, expect, it, vi } from "vitest";
import { LiquidGlassContextManager } from "../src/components/ui/liquid-glass/context-manager";
import { mountGlassLens } from "../src/components/ui/liquid-glass/mount-glass-lens";

const gpu = vi.hoisted(() => ({ failDispose: false, failCreate: false, instances: [] as Array<{ callbacks: { onContextLost?: () => void; onError?: () => void }; disposed: boolean; draws: number }> }));
vi.mock("../src/vendor/liquid-glass-oss/LiquidGlassRenderer", () => ({
  LiquidGlassRenderer: class {
    callbacks: { onContextLost?: () => void; onError?: () => void };
    disposed = false;
    draws = 0;
    constructor(_canvas: HTMLCanvasElement, _url: string, _settings: unknown, callbacks: { onContextLost?: () => void; onError?: () => void }) {
      this.callbacks = callbacks;
      if (gpu.failCreate) throw new Error("WebGL unavailable");
      gpu.instances.push(this);
    }
    resize() {}
    setSettings() {}
    setGeometry() {}
    setBackgroundSampling() {}
    setImage() {}
    start() {}
    draw() { this.draws++; }
    dispose() { this.disposed = true; if (gpu.failDispose) throw new Error("GPU disposal failed"); }
  },
}));

function harness(useIntersection = false) {
  const frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => { frames.set(++nextFrame, callback); return nextFrame; });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => { frames.delete(id); });
  const media = new Map<string, { matches: boolean; listeners: Set<() => void> }>();
  vi.stubGlobal("matchMedia", (query: string) => {
    const state = media.get(query) ?? { matches: false, listeners: new Set<() => void>() };
    media.set(query, state);
    return {
      get matches() { return state.matches; }, media: query,
      addEventListener: (_: string, listener: () => void) => state.listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => state.listeners.delete(listener),
    };
  });
  let reportIntersection: ((entries: IntersectionObserverEntry[]) => void) | undefined;
  if (useIntersection) {
    vi.stubGlobal("IntersectionObserver", class {
      constructor(callback: (entries: IntersectionObserverEntry[]) => void) { reportIntersection = callback; }
      observe() {}
      disconnect() {}
    });
  } else vi.stubGlobal("IntersectionObserver", undefined);
  vi.stubGlobal("ResizeObserver", undefined);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  let hidden = false;
  const originalHidden = Object.getOwnPropertyDescriptor(document, "hidden");
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  const form = document.createElement("form");
  const input = document.createElement("input");
  input.name = "longitude";
  input.value = "0";
  const holder = document.createElement("span");
  form.append(holder, input);
  document.body.append(form);
  vi.spyOn(form, "getBoundingClientRect").mockReturnValue({ left: 10, top: 10, right: 310, bottom: 210, width: 300, height: 200, x: 10, y: 10, toJSON: () => ({}) });
  const manager = new LiquidGlassContextManager(1);
  const cleanup = mountGlassLens(holder, manager);
  return {
    holder, form, input, manager,
    intersect: (value: boolean) => {
      const rect = form.getBoundingClientRect();
      reportIntersection?.([{ target: form, isIntersecting: value, boundingClientRect: rect,
        intersectionRatio: value ? 1 : 0, intersectionRect: rect, rootBounds: null, time: 0 }]);
    },
    flush: () => { const work = [...frames.values()]; frames.clear(); work.forEach((callback) => callback(0)); },
    hide: (value: boolean) => { hidden = value; document.dispatchEvent(new Event("visibilitychange")); },
    preference: (query: string, value: boolean) => { const state = media.get(query)!; state.matches = value; state.listeners.forEach((listener) => listener()); },
    cleanup: () => {
      cleanup();
      form.remove();
      if (originalHidden) Object.defineProperty(document, "hidden", originalHidden);
      else Reflect.deleteProperty(document, "hidden");
    },
  };
}

afterEach(() => { gpu.failDispose = false; gpu.failCreate = false; gpu.instances.length = 0; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("decorative glass surface", () => {
  it("releases its lease when hidden and resumes without changing form values", () => {
    const h = harness();
    h.flush();
    expect(h.manager.stats().active).toBe(1);
    const firstCanvas = h.holder.querySelector("canvas");
    expect(firstCanvas).not.toBeNull();
    expect(firstCanvas?.getAttribute("aria-hidden")).toBe("true");
    expect(new FormData(h.form).get("longitude")).toBe("0");
    h.hide(true);
    expect(h.manager.stats().active).toBe(0);
    expect(gpu.instances[0].disposed).toBe(true);
    expect(firstCanvas?.isConnected).toBe(false);
    h.hide(false);
    h.flush();
    expect(h.manager.stats().active).toBe(1);
    expect(h.holder.querySelector("canvas")).not.toBe(firstCanvas);
    h.cleanup();
    expect(h.manager.stats().active).toBe(0);
  });

  it.each(["(prefers-reduced-motion: reduce)", "(prefers-reduced-transparency: reduce)", "(prefers-contrast: more)", "(forced-colors: active)"])("falls back for %s and restores when the preference clears", (query) => {
    const h = harness();
    h.flush();
    h.preference(query, true);
    expect(h.manager.stats().active).toBe(0);
    h.preference(query, false);
    h.flush();
    expect(h.manager.stats().active).toBe(1);
    h.cleanup();
  });

  it("coalesces scroll invalidations into one redraw", () => {
    const h = harness();
    h.flush();
    window.dispatchEvent(new Event("scroll"));
    window.dispatchEvent(new Event("scroll"));
    expect(gpu.instances[0].draws).toBe(0);
    h.flush();
    expect(gpu.instances[0].draws).toBe(1);
    h.cleanup();
  });

  it("recovers at most once from a lost context and ignores late callbacks after cleanup", () => {
    const h = harness();
    h.flush();
    const firstCanvas = h.holder.querySelector("canvas");
    expect(firstCanvas).not.toBeNull();
    const first = gpu.instances[0];
    first.callbacks.onContextLost?.();
    expect(h.manager.stats()).toMatchObject({ active: 0, contextLost: 1 });
    firstCanvas!.dispatchEvent(new Event("webglcontextrestored"));
    h.flush();
    expect(h.manager.stats().active).toBe(1);
    const secondCanvas = h.holder.querySelector("canvas");
    expect(secondCanvas).not.toBe(firstCanvas);
    const second = gpu.instances[1];
    second.callbacks.onContextLost?.();
    secondCanvas!.dispatchEvent(new Event("webglcontextrestored"));
    h.flush();
    expect(h.manager.stats().active).toBe(0);
    h.cleanup();
    first.callbacks.onError?.();
    h.flush();
    expect(h.manager.stats().active).toBe(0);
  });

  it("retries a visible surface when another surface releases the only lease", async () => {
    const h = harness();
    const blocker = h.manager.acquire({ priority: 2, evictable: false, onRevoke: () => {} });
    h.flush();
    expect(gpu.instances).toHaveLength(0);
    blocker?.release();
    await Promise.resolve();
    h.flush();
    expect(gpu.instances).toHaveLength(1);
    expect(h.manager.stats().active).toBe(1);
    h.cleanup();
  });

  it("releases the lease and hides the canvas even if GPU disposal throws", () => {
    const h = harness();
    h.flush();
    gpu.failDispose = true;
    expect(() => h.hide(true)).not.toThrow();
    expect(h.manager.stats().active).toBe(0);
    expect(h.holder.hidden).toBe(true);
    h.cleanup();
  });

  it("uses the fallback without an endless retry when context creation fails", () => {
    const h = harness();
    gpu.failCreate = true;
    h.flush();
    expect(h.manager.stats().active).toBe(0);
    expect(h.holder.hidden).toBe(true);
    window.dispatchEvent(new Event("scroll"));
    h.flush();
    expect(h.manager.stats().created).toBe(1);
    expect(new FormData(h.form).get("longitude")).toBe("0");
    h.cleanup();
  });

  it("ignores an asynchronous error scheduled immediately before unmount", async () => {
    const h = harness();
    h.flush();
    gpu.instances[0].callbacks.onError?.();
    h.cleanup();
    await Promise.resolve();
    h.flush();
    expect(h.manager.stats().active).toBe(0);
  });

  it("allocates only while in view and does not revive after unmount", () => {
    const h = harness(true);
    h.flush();
    expect(h.manager.stats().active).toBe(0);
    h.intersect(true);
    h.flush();
    expect(h.manager.stats().active).toBe(1);
    h.intersect(false);
    expect(h.manager.stats().active).toBe(0);
    h.intersect(true);
    h.flush();
    expect(h.manager.stats().active).toBe(1);
    h.cleanup();
    h.intersect(true);
    h.flush();
    expect(h.manager.stats().active).toBe(0);
  });

  it("moves the only context from an unfocused surface to the newly focused surface", () => {
    const h = harness();
    h.input.focus();
    h.flush();
    expect(h.manager.stats().active).toBe(1);
    const other = document.createElement("form");
    const input = document.createElement("input");
    const holder = document.createElement("span");
    other.append(holder, input);
    document.body.append(other);
    vi.spyOn(other, "getBoundingClientRect").mockReturnValue({ left: 10, top: 10, right: 310, bottom: 210, width: 300, height: 200, x: 10, y: 10, toJSON: () => ({}) });
    const cleanupOther = mountGlassLens(holder, h.manager);
    h.flush();
    expect(holder.querySelector("canvas")).toBeNull();
    input.focus();
    h.flush();
    expect(h.holder.hidden).toBe(true);
    expect(holder.querySelector("canvas")).not.toBeNull();
    expect(h.manager.stats().active).toBe(1);
    cleanupOther();
    other.remove();
    h.cleanup();
  });

  it("prioritizes a surface under the pointer without blocking the form", () => {
    const h = harness();
    h.flush();
    const other = document.createElement("form");
    const holder = document.createElement("span");
    other.append(holder);
    document.body.append(other);
    vi.spyOn(other, "getBoundingClientRect").mockReturnValue({ left: 10, top: 10, right: 310, bottom: 210, width: 300, height: 200, x: 10, y: 10, toJSON: () => ({}) });
    const cleanupOther = mountGlassLens(holder, h.manager);
    h.flush();
    other.dispatchEvent(new Event("pointerenter"));
    h.flush();
    expect(h.holder.hidden).toBe(true);
    expect(holder.querySelector("canvas")).not.toBeNull();
    expect(holder.style.pointerEvents).toBe("none");
    expect(h.manager.stats().active).toBe(1);
    cleanupOther();
    other.remove();
    h.cleanup();
  });
});
