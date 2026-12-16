import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";
import { FengshuiEngineWorkspacePanel } from "../src/renderers/FengshuiEngineWorkspacePanel";
import { LuoPanDial } from "../src/renderers/luopan/LuoPanDial";
import { __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import FengShuiEngine, { attachPointerInteraction } from "../src/platform/fengshui/fengshuiEngine.js";

class FakeImage {
  width = 800;
  height = 600;
  naturalWidth = 800;
  naturalHeight = 600;
  complete = true;
  private currentSrc = "";
  onload: (() => void) | null = null;
  set src(value: string) { this.currentSrc = value; this.onload?.(); }
  get src() { return this.currentSrc; }
}

function installCanvasStub() {
  const ctx = new Proxy({}, {
    get: (_target, key) => (typeof key === "symbol" ? undefined : key === "measureText" ? () => ({ width: 0 }) : () => undefined),
    set: () => true,
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as any);
}

beforeEach(() => {
  localStorage.clear();
  __resetAiSnapshots();
  installCanvasStub();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("fengshui coordinate image change", () => {
  it("更换底图会清空尚未提交的原图坐标", async () => {
    vi.stubGlobal("Image", FakeImage as any);
    render(<FengshuiEngineWorkspacePanel />);
    const upload = screen.getByLabelText("上传户型图文件（纳气画布）");
    fireEvent.change(upload, { target: { files: [new File(["first"], "first.png", { type: "image/png" })] } });
    await waitFor(() => expect(screen.getByLabelText("画布状态")).toHaveTextContent("图片已加载"));
    const x = screen.getByLabelText("完整画布横向坐标") as HTMLInputElement;
    const y = screen.getByLabelText("完整画布纵向坐标") as HTMLInputElement;
    fireEvent.change(x, { target: { value: "123" } });
    fireEvent.change(y, { target: { value: "456" } });
    fireEvent.change(upload, { target: { files: [new File(["second"], "second.png", { type: "image/png" })] } });
    await waitFor(() => { expect(x).toHaveValue(null); expect(y).toHaveValue(null); });
    expect(screen.getByRole("button", { name: "按原图坐标放置" })).toBeDisabled();
  });
});

describe("风水纳气判定 · 真实输入前置", () => {
  const allButtons = (name: string) => screen.getAllByRole("button", { name }) as HTMLButtonElement[];

  beforeEach(() => { vi.stubGlobal("Image", FakeImage as any); });

  it("空盘判定页只显示「未取数」，不显示默认 100 分/吉", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    await waitFor(() => expect(document.querySelector("canvas")).toBeTruthy());
    fireEvent.click(screen.getByRole("tab", { name: "完整判定" }));
    expect(screen.getAllByText(/暂无数据：需要先完成纳气盘或门向设置/).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText("吉凶评分环")).toBeNull();
    expect(document.body.textContent).not.toMatch(/吉凶评级：吉 · 100 分/);
    expect(document.body.textContent).not.toContain("综合 100 分");
    expect(screen.getByText("暂无标记，请先放置。")).toBeTruthy();
  });

  it("房屋框 + 门向 + 标记齐全后显示真实评分环与来源", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    await waitFor(() => expect(document.querySelector("canvas")).toBeTruthy());
    fireEvent.click(screen.getByRole("tab", { name: "完整判定" }));
    fireEvent.change(screen.getByLabelText("上传户型图文件（纳气画布）"), { target: { files: [new File(["fake-png"], "plan.png", { type: "image/png" })] } });
    await waitFor(() => expect(screen.getByLabelText("画布状态").textContent).toContain("图片已加载"));
    fireEvent.click(allButtons("框选房屋")[0]);
    const canvas = screen.getByLabelText("风水户型图画布");
    const point = (type: string, x: number, y: number) => new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, button: 0 });
    act(() => { canvas.dispatchEvent(point("mousedown", 50, 50)); });
    act(() => { canvas.dispatchEvent(point("mousemove", 450, 450)); });
    act(() => { window.dispatchEvent(point("mouseup", 450, 450)); });
    await waitFor(() => expect(screen.getByLabelText("画布状态").textContent).toContain("房屋框已完成"));
    fireEvent.change(screen.getByLabelText("单元门真北角度"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("入户门方向"), { target: { value: "90" } });
    fireEvent.click(allButtons("放置标记")[0]);
    act(() => {
      canvas.dispatchEvent(point("mousedown", 250, 100));
      window.dispatchEvent(point("mouseup", 250, 100));
    });
    await waitFor(() => {
      const rings = screen.getAllByLabelText("吉凶评分环");
      expect(rings.length).toBeGreaterThan(0);
      expect(rings[0].textContent).toMatch(/\d+/);
    });
    expect(screen.getAllByText(/吉凶评级：/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/纳气盘规则综合评估/).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toContain("暂无数据：需要先完成纳气盘或门向设置");
  });
});

describe("fengshui geometry mobile workbench", () => {
  let phone = true;
  let listeners: Array<() => void> = [];

  beforeEach(() => {
    phone = true;
    listeners = [];
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query,
      get matches() { return phone && query === "(max-width: 767px)"; },
      addEventListener: (_type: string, callback: () => void) => listeners.push(callback),
      removeEventListener: (_type: string, callback: () => void) => { listeners = listeners.filter((item) => item !== callback); },
    }));
  });

  it("简化画布可输入坐标放置标记，保留精确落点", async () => {
    render(<LuoPanDial />);
    fireEvent.click(screen.getByRole("button", { name: "轻量方位标注" }));
    fireEvent.change(screen.getByLabelText("上传户型图文件"), { target: { files: [new File(["test"], "plan.png", { type: "image/png" })] } });
    await screen.findByLabelText("户型图堪舆底图");
    fireEvent.click(screen.getByRole("button", { name: "放置标记" }));
    const x = screen.getByRole("spinbutton", { name: "画布横向坐标" });
    const y = screen.getByRole("spinbutton", { name: "画布纵向坐标" });
    const place = screen.getByRole("button", { name: "按坐标放置" });
    expect(place).toBeDisabled();
    fireEvent.change(x, { target: { value: "170" } });
    fireEvent.change(y, { target: { value: "0" } });
    fireEvent.click(place);
    expect(document.querySelectorAll(".floorplan-marker-badge")).toHaveLength(1);
    const sheet = screen.getByRole("dialog", { name: "方位标注" });
    fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
    expect(within(sheet).getByText(/坐标 170,0/)).toBeVisible();
  });

  it("手机以画布为主，设置和报告保持输入，并且只在放置模式下标记真实坐标", async () => {
    render(<LuoPanDial />);
    fireEvent.click(screen.getByRole("button", { name: "轻量方位标注" }));
    expect(screen.getByLabelText("未上传户型图")).toBeVisible();
    expect(screen.getByRole("button", { name: "上传户型图" })).toBeVisible();
    expect(screen.queryByRole("textbox", { name: "单元门真北角度 (0-360°)" })).toBeNull();
    const sheet = screen.getByRole("dialog", { name: "方位标注" });
    fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "参数" }));
    fireEvent.change(within(sheet).getByLabelText("单元门真北角度 (0-360°)"), { target: { value: "30" } });
    chooseSelectValue("选择标记类型", "kitchen");
    fireEvent.click(within(sheet).getByRole("button", { name: "收起到底部摘要" }));
    fireEvent.change(screen.getByLabelText("上传户型图文件"), { target: { files: [new File(["test"], "plan.png", { type: "image/png" })] } });
    const svg = await screen.findByLabelText("户型图堪舆底图");
    Object.defineProperty(svg, "getBoundingClientRect", { value: () => ({ left: 10, top: 20, width: 170, height: 170, right: 180, bottom: 190 }) });
    fireEvent.click(svg, { clientX: 95, clientY: 20 });
    expect(document.querySelectorAll(".floorplan-marker-badge")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "放置标记" }));
    fireEvent.click(svg, { clientX: 95, clientY: 20 });
    expect(document.querySelectorAll(".floorplan-marker-badge")).toHaveLength(1);
    fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "判读" }));
    const report = within(sheet.querySelector(".fengshui-geometry-details") as HTMLElement);
    expect(report.getByText(/厨房 \(火位\)：正北 坎宫（坐标 170,0）/)).toBeVisible();
    expect(report.getByText("30")).toBeVisible();
    expect(report.getByRole("status")).toHaveTextContent("尚缺 入户门方向");
    fireEvent.click(within(sheet).getByRole("button", { name: "参数" }));
    expect(within(sheet).getByRole("combobox", { name: "选择标记类型" })).toHaveAttribute("data-value", "kitchen");
    fireEvent.click(within(sheet).getByRole("button", { name: "收起到底部摘要" }));
    fireEvent.click(screen.getByRole("radio", { name: "二十派罗盘理气" }));
    fireEvent.click(screen.getByRole("radio", { name: "三派详盘" }));
    expect(screen.queryByRole("dialog", { name: "方位标注" })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "户型纳气画布" }));
    fireEvent.click(screen.getByRole("button", { name: "轻量方位标注" }));
    expect(screen.getByLabelText("户型图堪舆底图")).toBeVisible();
    expect(document.querySelectorAll(".floorplan-marker-badge")).toHaveLength(1);
    act(() => { phone = false; listeners.forEach((callback) => callback()); });
    await waitFor(() => expect(screen.getByLabelText("户型图堪舆底图")).toBeVisible());
    expect(document.querySelectorAll(".floorplan-marker-badge")).toHaveLength(1);
  });
});

describe("风水 P4 · 默认工作台与分区", () => {
  it("默认落在纳气盘工作台；其余工作台保留但隐藏", async () => {
    render(<LuoPanDial />);
    expect(screen.getByRole("radio", { name: "户型纳气画布" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "二十派罗盘理气" })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByTestId("fengshui-pane-engine").hidden).toBe(false);
    expect(screen.getByTestId("fengshui-pane-three").hidden).toBe(true);
    expect(screen.getByTestId("fengshui-pane-remainder").hidden).toBe(true);
    expect(screen.getByTestId("fengshui-pane-geometry").hidden).toBe(true);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "风水画布与理气流派" })).toHaveAttribute("data-value", "naqi"));
  });

  it("简化几何画布不再预置示例角度；已移除伪禁用占位按钮且无虚假拖动提示", () => {
    render(<LuoPanDial />);
    const geometry = screen.getByTestId("fengshui-pane-geometry");
    expect((within(geometry).getByLabelText("单元门真北角度 (0-360°)") as HTMLInputElement).value).toBe("");
    expect((within(geometry).getByLabelText("入户门方向 (0-360°)") as HTMLInputElement).value).toBe("");
    const chip = geometry.querySelector(".angle-status-chip")!;
    expect(chip.textContent).toContain("单元门"); expect(chip.textContent).toContain("入户门");
    expect(chip.textContent!.match(/未设置/g)?.length).toBe(2);
    for (const name of ["八宅盘法（用完整技法页签）", "玄空飞星盘法（用引擎工作台）", "综合廿四山罗盘（用源码工作台）"]) {
      expect(within(geometry).queryByText(name)).toBeNull();
    }
    expect(within(geometry).queryByText("盘面样式")).toBeNull();
    expect(within(geometry).queryByText("点击画布放置，拖动可调整位置。")).toBeNull();
    expect(within(geometry).queryByText(/吸附 \/ 拖拽标记/)).toBeNull();
    expect(within(geometry).getByText(/坐标全部来自你的实际点击位置/)).toBeTruthy();
    expect(within(geometry).getAllByRole("button", { name: "返回纳气主画布", hidden: true }).length).toBeGreaterThan(0);
  });

  it("快捷坞直接跳转真实工作台并选定流派，不再空转", async () => {
    render(<LuoPanDial />);
    const openGeometry = () => {
      if (screen.getByRole("radio", { name: "户型纳气画布" }).getAttribute("aria-checked") !== "true") {
        fireEvent.click(screen.getByRole("radio", { name: "户型纳气画布" }));
      }
      if (screen.getByTestId("fengshui-pane-geometry").hidden) {
        fireEvent.click(screen.getByRole("button", { name: "轻量方位标注" }));
      }
    };
    openGeometry();
    fireEvent.click(screen.getByRole("button", { name: /八宅大游年/ }));
    expect(screen.getByRole("radio", { name: "二十派罗盘理气" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("fengshui-pane-engine").hidden).toBe(false);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "风水画布与理气流派" })).toHaveAttribute("data-value", "bazhai"));
    openGeometry();
    fireEvent.click(screen.getByRole("button", { name: /玄空飞星/ }));
    expect(screen.getByTestId("fengshui-pane-engine").hidden).toBe(false);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "风水画布与理气流派" })).toHaveAttribute("data-value", "xuankong"));
    openGeometry();
    fireEvent.click(screen.getByRole("button", { name: /综合罗经/ }));
    expect(screen.getByTestId("fengshui-pane-engine").hidden).toBe(false);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "风水画布与理气流派" })).toHaveAttribute("data-value", "luopan"));
  });
});

describe("风水原版引擎 · 触屏 pointer 接线", () => {
  function pointerEvent(type: string, opts: { pointerId?: number; pointerType?: string; x?: number; y?: number } = {}) {
    const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: opts.x ?? 12, clientY: opts.y ?? 34, button: 0 });
    Object.defineProperty(e, "pointerId", { value: opts.pointerId ?? 7 });
    Object.defineProperty(e, "pointerType", { value: opts.pointerType ?? "touch" });
    return e;
  }

  function makeEngine() {
    const canvas = document.createElement("canvas");
    Object.defineProperty(canvas, "setPointerCapture", { value: vi.fn() });
    Object.defineProperty(canvas, "releasePointerCapture", { value: vi.fn() });
    const engine: any = { canvas, panMode: false, isDragging: false, mode: "none", _onMouseDown: vi.fn(), _onMouseMove: vi.fn(), _onMouseUp: vi.fn(), drawAll: vi.fn(), emit: vi.fn() };
    return { canvas, engine };
  }

  function makeRealEngine(mode = "none", panMode = false) {
    const { canvas } = makeEngine();
    Object.defineProperty(canvas, "getBoundingClientRect", {
      value: () => ({ left: 0, top: 0, width: 340, height: 340, right: 340, bottom: 340, x: 0, y: 0, toJSON: () => ({}) }),
    });
    const ctx = new Proxy({}, { get: (_t, key) => (key === "measureText" ? () => ({ width: 0 }) : typeof key === "symbol" ? undefined : () => undefined), set: () => true });
    const engine: any = Object.create(FengShuiEngine.prototype);
    Object.assign(engine, {
      canvas, ctx, imgLoaded: true, img: { width: 800, height: 600 }, scale: 1, viewScale: 1, viewOffset: { x: 0, y: 0 },
      rect: { x: 100, y: 100, w: 300, h: 300, rotation: 0, active: true },
      markers: [{ id: 1, type: "bed", label: "床", short: "床", category: "wind", x: 250, y: 250, mode: "naqi", color: "#000" }],
      selectedMarkerId: null, dragMarkerId: null, markerIdSeed: 2, mode, isDragging: false, startPoint: { x: 0, y: 0 }, panMode, panStart: null,
      snapEnabled: false, diskCenterMode: "house", customCenter: null, periodMode: "current", techMode: "naqi", baguaOrient: null, diskSkin: "draw", status: "",
      historyStack: [], redoStack: [], historyLocked: false, historyTimer: null, currentFilter: "all", markerType: "entryDoor", facingMarkerId: null, onChange: vi.fn(),
    });
    return { canvas, engine };
  }

  it("触摸 pointerdown/move/up 转发到同一状态机，并阻止默认滚动", () => {
    const { canvas, engine } = makeEngine();
    const detach = attachPointerInteraction(engine);
    const down = pointerEvent("pointerdown");
    canvas.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true); expect(engine._onMouseDown).toHaveBeenCalledTimes(1);
    expect(canvas.setPointerCapture).toHaveBeenCalledWith(7); expect(canvas.style.touchAction).toBe("none");
    canvas.dispatchEvent(pointerEvent("pointermove", { x: 40, y: 50 })); expect(engine._onMouseMove).toHaveBeenCalledTimes(1);
    canvas.dispatchEvent(pointerEvent("pointerup")); expect(engine._onMouseUp).toHaveBeenCalledTimes(1);
    expect(canvas.releasePointerCapture).toHaveBeenCalledWith(7);
    detach();
  });

  it("鼠标 pointer 事件不重复接管（鼠标路径仍由 mousedown 处理）", () => {
    const { canvas, engine } = makeEngine();
    const detach = attachPointerInteraction(engine);
    canvas.dispatchEvent(pointerEvent("pointerdown", { pointerType: "mouse" })); expect(engine._onMouseDown).not.toHaveBeenCalled();
    canvas.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })); expect(engine._onMouseDown).not.toHaveBeenCalled();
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
    expect(engine.isDragging).toBe(false); expect(engine.mode).toBe("none");
    expect(engine.drawAll).toHaveBeenCalled(); expect(engine.emit).toHaveBeenCalled();
    detach();
  });

  it("detach 移除全部监听并恢复 touchAction", () => {
    const { canvas, engine } = makeEngine();
    canvas.style.touchAction = "pan-y";
    const detach = attachPointerInteraction(engine);
    expect(canvas.style.touchAction).toBe("none");
    detach();
    expect(canvas.style.touchAction).toBe("pan-y");
    canvas.dispatchEvent(pointerEvent("pointerdown")); expect(engine._onMouseDown).not.toHaveBeenCalled();
  });

  it("真实引擎：触摸 pointer 拖动标记更新坐标（320/375 同款状态机）", () => {
    const { canvas, engine } = makeRealEngine();
    const detach = attachPointerInteraction(engine);
    canvas.dispatchEvent(pointerEvent("pointerdown", { x: 250, y: 250 })); expect(engine.mode).toBe("dragMarker");
    canvas.dispatchEvent(pointerEvent("pointermove", { x: 280, y: 265 }));
    canvas.dispatchEvent(pointerEvent("pointerup", { x: 280, y: 265 }));
    expect(engine.markers[0].x).toBeCloseTo(280, 0); expect(engine.markers[0].y).toBeCloseTo(265, 0); expect(engine.mode).toBe("none");
    detach();
  });

  it("真实引擎：触摸 pointer 平移画布", () => {
    const { canvas, engine } = makeRealEngine("none", true);
    const detach = attachPointerInteraction(engine);
    canvas.dispatchEvent(pointerEvent("pointerdown", { x: 100, y: 100 })); expect(engine.mode).toBe("panning");
    canvas.dispatchEvent(pointerEvent("pointermove", { x: 130, y: 140 }));
    expect(engine.viewOffset.x).toBeCloseTo(30, 0); expect(engine.viewOffset.y).toBeCloseTo(40, 0);
    canvas.dispatchEvent(pointerEvent("pointerup", { x: 130, y: 140 })); expect(engine.mode).toBe("none");
    detach();
  });

  it("真实引擎：触摸 pointer 框选房屋生成有效矩形", () => {
    const { canvas, engine } = makeRealEngine("drawRect");
    engine.rect = { x: 0, y: 0, w: 0, h: 0, rotation: 0, active: false };
    const detach = attachPointerInteraction(engine);
    canvas.dispatchEvent(pointerEvent("pointerdown", { x: 40, y: 60 }));
    canvas.dispatchEvent(pointerEvent("pointermove", { x: 240, y: 260 }));
    canvas.dispatchEvent(pointerEvent("pointerup", { x: 240, y: 260 }));
    expect(engine.rect.active).toBe(true); expect(Math.round(engine.rect.w)).toBe(200); expect(Math.round(engine.rect.h)).toBe(200);
    detach();
  });
});
