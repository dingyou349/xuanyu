import { afterEach, expect, it, vi } from "vitest";
import { LiquidGlassContextManager } from "../src/components/ui/liquid-glass/context-manager";
import { mountGlassLens } from "../src/components/ui/liquid-glass/mount-glass-lens";

const gpu = vi.hoisted(() => ({ draw: vi.fn() }));
vi.mock("../src/vendor/liquid-glass-oss/LiquidGlassRenderer", () => ({ LiquidGlassRenderer: class {
  resize() {} setSettings() {} setGeometry() {} setBackgroundSampling() {} start() {} setImage() {} dispose() {}
  draw() { gpu.draw(); }
} }));
afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks(); vi.unstubAllGlobals(); gpu.draw.mockClear(); });

it("背景容器在镜片本身未变时改变大小，仍重新计算采样坐标", () => {
  let callback!: ResizeObserverCallback;
  const observe = vi.fn(), disconnect = vi.fn();
  vi.stubGlobal("ResizeObserver", class { constructor(cb: ResizeObserverCallback) { callback = cb; } observe = observe; disconnect = disconnect; });
  vi.stubGlobal("IntersectionObserver", undefined);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const frames = new Map<number, FrameRequestCallback>();
  let next = 0;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation(fn => { frames.set(++next, fn); return next; });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(id => { frames.delete(id); });
  const flush = () => { const work = [...frames.values()]; frames.clear(); work.forEach(fn => fn(0)); };
  const scene = document.createElement("div"), surface = document.createElement("section"), holder = document.createElement("span");
  scene.setAttribute("data-liquid-glass-background", "");
  scene.append(surface); surface.append(holder); document.body.append(scene);
  vi.spyOn(surface, "getBoundingClientRect").mockReturnValue({ left: 10, top: 10, right: 310, bottom: 210, width: 300, height: 200, x: 10, y: 10, toJSON: () => ({}) });
  const manager = new LiquidGlassContextManager(1);
  const dispose = mountGlassLens(holder, manager);
  expect(observe).toHaveBeenCalledWith(scene);
  flush();
  expect(manager.stats().active).toBe(1);
  const entry: ResizeObserverEntry = { target: scene, contentRect: scene.getBoundingClientRect(),
    borderBoxSize: [], contentBoxSize: [], devicePixelContentBoxSize: [] };
  callback([entry], {} as ResizeObserver);
  flush();
  expect(gpu.draw).toHaveBeenCalledOnce();
  dispose();
  expect(disconnect).toHaveBeenCalledOnce();
  expect(manager.stats().active).toBe(0);
});
