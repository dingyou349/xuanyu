import { describe, expect, it, vi } from "vitest";
import FengShuiEngine, { attachPointerInteraction } from "../src/platform/fengshui/fengshuiEngine.js";

/**
 * P4 触屏画布交互层：
 *  - pointerType !== 'mouse' 的 pointer 事件转发到引擎既有鼠标状态机；
 *  - 鼠标事件路径不变（本层不注册 mousedown/mousemove/mouseup）；
 *  - canvas 设置 touch-action:none，pointerdown preventDefault 抑制滚动/兼容鼠标事件；
 *  - detach 后监听全部移除并恢复 touchAction。
 */

function pointerEvent(type: string, opts: { pointerId?: number; pointerType?: string; x?: number; y?: number } = {}) {
  const e = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: opts.x ?? 12,
    clientY: opts.y ?? 34,
    button: 0,
  });
  Object.defineProperty(e, "pointerId", { value: opts.pointerId ?? 7 });
  Object.defineProperty(e, "pointerType", { value: opts.pointerType ?? "touch" });
  return e;
}

function makeEngine() {
  const canvas = document.createElement("canvas");
  Object.defineProperty(canvas, "setPointerCapture", { value: vi.fn() });
  Object.defineProperty(canvas, "releasePointerCapture", { value: vi.fn() });
  const engine: any = {
    canvas,
    panMode: false,
    isDragging: false,
    mode: "none",
    _onMouseDown: vi.fn(),
    _onMouseMove: vi.fn(),
    _onMouseUp: vi.fn(),
    drawAll: vi.fn(),
    emit: vi.fn(),
  };
  return { canvas, engine };
}

/** 真实引擎（原型法）——验证 pointer 转发后拖动/平移/框选状态机确实生效。 */
function makeRealEngine(mode = "none", panMode = false) {
  const canvas = document.createElement("canvas");
  Object.defineProperty(canvas, "setPointerCapture", { value: vi.fn() });
  Object.defineProperty(canvas, "releasePointerCapture", { value: vi.fn() });
  Object.defineProperty(canvas, "getBoundingClientRect", {
    value: () => ({ left: 0, top: 0, width: 340, height: 340, right: 340, bottom: 340, x: 0, y: 0, toJSON: () => ({}) }),
  });
  const ctx = new Proxy({}, {
    get(_t, key) {
      if (key === "measureText") return () => ({ width: 0 });
      if (typeof key === "symbol") return undefined;
      return () => undefined;
    },
    set() { return true; },
  });
  const engine: any = Object.create(FengShuiEngine.prototype);
  Object.assign(engine, {
    canvas, ctx,
    imgLoaded: true, img: { width: 800, height: 600 },
    scale: 1, viewScale: 1, viewOffset: { x: 0, y: 0 },
    rect: { x: 100, y: 100, w: 300, h: 300, rotation: 0, active: true },
    markers: [{ id: 1, type: "bed", label: "床", short: "床", category: "wind", x: 250, y: 250, mode: "naqi", color: "#000" }],
    selectedMarkerId: null, dragMarkerId: null, markerIdSeed: 2,
    mode, isDragging: false, startPoint: { x: 0, y: 0 }, panMode, panStart: null,
    snapEnabled: false, diskCenterMode: "house", customCenter: null, periodMode: "current",
    techMode: "naqi", baguaOrient: null, diskSkin: "draw", status: "",
    historyStack: [], redoStack: [], historyLocked: false, historyTimer: null,
    currentFilter: "all", markerType: "entryDoor", facingMarkerId: null,
    onChange: vi.fn(),
  });
  return { canvas, engine };
}

describe("风水原版引擎 · 触屏 pointer 接线", () => {
  it("触摸 pointerdown/move/up 转发到同一状态机，并阻止默认滚动", () => {
    const { canvas, engine } = makeEngine();
    const detach = attachPointerInteraction(engine);

    const down = pointerEvent("pointerdown");
    canvas.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    expect(engine._onMouseDown).toHaveBeenCalledTimes(1);
    expect(canvas.setPointerCapture).toHaveBeenCalledWith(7);
    expect(canvas.style.touchAction).toBe("none");

    canvas.dispatchEvent(pointerEvent("pointermove", { x: 40, y: 50 }));
    expect(engine._onMouseMove).toHaveBeenCalledTimes(1);

    canvas.dispatchEvent(pointerEvent("pointerup"));
    expect(engine._onMouseUp).toHaveBeenCalledTimes(1);
    expect(canvas.releasePointerCapture).toHaveBeenCalledWith(7);

    detach();
  });

  it("鼠标 pointer 事件不重复接管（鼠标路径仍由 mousedown 处理）", () => {
    const { canvas, engine } = makeEngine();
    const detach = attachPointerInteraction(engine);

    canvas.dispatchEvent(pointerEvent("pointerdown", { pointerType: "mouse" }));
    expect(engine._onMouseDown).not.toHaveBeenCalled();
    // 本层没有注册 mouse 事件：触发 mousedown 也不会被它转发
    canvas.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
    expect(engine._onMouseDown).not.toHaveBeenCalled();

    detach();
  });

  it("多点触控只跟踪首个 pointer；pointercancel 安全复位拖拽状态", () => {
    const { canvas, engine } = makeEngine();
    const detach = attachPointerInteraction(engine);

    canvas.dispatchEvent(pointerEvent("pointerdown", { pointerId: 1 }));
    canvas.dispatchEvent(pointerEvent("pointerdown", { pointerId: 2 }));
    expect(engine._onMouseDown).toHaveBeenCalledTimes(1);

    engine.isDragging = true;
    canvas.dispatchEvent(pointerEvent("pointercancel", { pointerId: 1 }));
    expect(engine.isDragging).toBe(false);
    expect(engine.mode).toBe("none");
    expect(engine.drawAll).toHaveBeenCalled();
    expect(engine.emit).toHaveBeenCalled();

    detach();
  });

  it("detach 移除全部监听并恢复 touchAction", () => {
    const { canvas, engine } = makeEngine();
    canvas.style.touchAction = "pan-y";
    const detach = attachPointerInteraction(engine);
    expect(canvas.style.touchAction).toBe("none");

    detach();
    expect(canvas.style.touchAction).toBe("pan-y");
    canvas.dispatchEvent(pointerEvent("pointerdown"));
    expect(engine._onMouseDown).not.toHaveBeenCalled();
  });

  it("真实引擎：触摸 pointer 拖动标记更新坐标（320/375 同款状态机）", () => {
    const { canvas, engine } = makeRealEngine();
    const detach = attachPointerInteraction(engine);

    canvas.dispatchEvent(pointerEvent("pointerdown", { x: 250, y: 250 }));
    expect(engine.mode).toBe("dragMarker");
    canvas.dispatchEvent(pointerEvent("pointermove", { x: 280, y: 265 }));
    canvas.dispatchEvent(pointerEvent("pointerup", { x: 280, y: 265 }));

    expect(engine.markers[0].x).toBeCloseTo(280, 0);
    expect(engine.markers[0].y).toBeCloseTo(265, 0);
    expect(engine.mode).toBe("none");
    detach();
  });

  it("真实引擎：触摸 pointer 平移画布", () => {
    const { canvas, engine } = makeRealEngine("none", true);
    const detach = attachPointerInteraction(engine);

    canvas.dispatchEvent(pointerEvent("pointerdown", { x: 100, y: 100 }));
    expect(engine.mode).toBe("panning");
    canvas.dispatchEvent(pointerEvent("pointermove", { x: 130, y: 140 }));
    expect(engine.viewOffset.x).toBeCloseTo(30, 0);
    expect(engine.viewOffset.y).toBeCloseTo(40, 0);
    canvas.dispatchEvent(pointerEvent("pointerup", { x: 130, y: 140 }));
    expect(engine.mode).toBe("none");
    detach();
  });

  it("真实引擎：触摸 pointer 框选房屋生成有效矩形", () => {
    const { canvas, engine } = makeRealEngine("drawRect");
    engine.rect = { x: 0, y: 0, w: 0, h: 0, rotation: 0, active: false };
    const detach = attachPointerInteraction(engine);

    canvas.dispatchEvent(pointerEvent("pointerdown", { x: 40, y: 60 }));
    canvas.dispatchEvent(pointerEvent("pointermove", { x: 240, y: 260 }));
    canvas.dispatchEvent(pointerEvent("pointerup", { x: 240, y: 260 }));

    expect(engine.rect.active).toBe(true);
    expect(Math.round(engine.rect.w)).toBe(200);
    expect(Math.round(engine.rect.h)).toBe(200);
    detach();
  });
});
