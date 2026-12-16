import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LuoPanDial } from "../src/renderers/luopan/LuoPanDial";
import { chooseSelectValue } from "./helpers/select";

let phone = true;
let mediaListeners: Array<() => void> = [];

class FakeImage {
  width = 800; height = 600; naturalWidth = 800; naturalHeight = 600; complete = true;
  onload: (() => void) | null = null;
  set src(_value: string) { this.onload?.(); }
  get src() { return "data:image/png;base64,"; }
}

beforeEach(() => {
  localStorage.clear();
  phone = true;
  mediaListeners = [];
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, get matches() { return phone && query === "(max-width: 767px)"; },
    addEventListener: (_type: string, callback: () => void) => mediaListeners.push(callback),
    removeEventListener: (_type: string, callback: () => void) => { mediaListeners = mediaListeners.filter((item) => item !== callback); } }));
  vi.stubGlobal("Image", FakeImage);
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  const ctx = new Proxy({}, { get: (_target, key) => key === "measureText" ? () => ({ width: 0 }) : () => undefined, set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as any);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("手机画布先展示，map-sheet 参数和判定可打开且保留同一画布与真实标注", async () => {
  render(<LuoPanDial />);
  const canvas = screen.getByLabelText("风水户型图画布");
  expect(canvas).toBeVisible();
  expect(screen.queryByRole("radio", { name: "2044-2124" })).toBeNull();
  const sheet = screen.getByRole("dialog", { name: "风水" });
  expect(sheet).toHaveAttribute("data-snap-point", "74px");

  fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "参数" }));
  fireEvent.click(within(sheet).getByRole("radio", { name: "2044-2124" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "收起到底部摘要" }));
  expect(sheet).toHaveAttribute("data-snap-point", "74px");

  fireEvent.change(screen.getByLabelText("上传户型图文件（纳气画布）"), { target: { files: [new File(["fake"], "plan.png", { type: "image/png" })] } });
  await waitFor(() => expect(screen.getByLabelText("画布状态")).toHaveTextContent("图片已加载"));
  fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "参数" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "框选房屋" }));
  expect(sheet).toHaveAttribute("data-snap-point", "74px");
  act(() => {
    canvas.dispatchEvent(new MouseEvent("mousedown", { clientX: 50, clientY: 50, bubbles: true, button: 0 }));
    canvas.dispatchEvent(new MouseEvent("mousemove", { clientX: 450, clientY: 450, bubbles: true, button: 0 }));
    window.dispatchEvent(new MouseEvent("mouseup", { clientX: 450, clientY: 450, bubbles: true, button: 0 }));
  });
  await waitFor(() => expect(screen.getByLabelText("画布状态")).toHaveTextContent("房屋框已完成"));
  fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "参数" }));
  fireEvent.click(within(sheet).getByRole("radio", { name: "自定义点" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "在画布设定盘心" }));
  expect(sheet).toHaveAttribute("data-snap-point", "74px");
  const touch = (type: string) => {
    const event = new MouseEvent(type, { clientX: 200, clientY: 180, bubbles: true, cancelable: true, button: 0 });
    Object.defineProperty(event, "pointerType", { value: "touch" });
    Object.defineProperty(event, "pointerId", { value: 1 });
    return event;
  };
  act(() => { canvas.dispatchEvent(touch("pointerdown")); canvas.dispatchEvent(touch("pointerup")); });
  expect(screen.getByLabelText("画布状态")).toHaveTextContent("已更新自定义盘心");
  fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "判读" }));
  expect(within(sheet).getByText("暂无标记，请先放置。")).toBeVisible();
  fireEvent.click(within(sheet).getByRole("button", { name: "参数" }));
  expect(within(sheet).getByRole("radio", { name: "2044-2124" })).toHaveAttribute("aria-checked", "true");
  fireEvent.click(within(sheet).getByRole("button", { name: "收起到底部摘要" }));
  chooseSelectValue("风水画布与理气流派", "xuankong");
  chooseSelectValue("风水画布与理气流派", "naqi");
  expect(screen.getByLabelText("风水户型图画布")).toBe(canvas);
  expect(screen.getByLabelText("画布状态")).toHaveTextContent("已更新自定义盘心");
  act(() => { phone = false; mediaListeners.forEach((callback) => callback()); });
  expect(screen.getByLabelText("风水户型图画布")).toBe(canvas);
  expect(screen.getByLabelText("画布状态")).toHaveTextContent("已更新自定义盘心");
});

it("缺少参数时引导补录，填入后展示真实理气盘", async () => {
  render(<LuoPanDial />);
  chooseSelectValue("风水画布与理气流派", "mingli");
  expect(screen.getByText("参数不足,尚未起盘")).toBeVisible();
  const sheet = screen.getByRole("dialog", { name: "风水" });
  expect(within(sheet).queryByRole("button", { name: "判读" })).toBeNull();
  fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
  fireEvent.change(within(sheet).getByRole("spinbutton", { name: "命主年（空=未录）" }), { target: { value: "1990" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "收起到底部摘要" }));
  await waitFor(() => expect(screen.queryByText("参数不足,尚未起盘")).toBeNull());
  expect(within(sheet).getByRole("button", { name: "判读" })).toBeInTheDocument();
});

it("离开风水主盘时手机底部操作随之隐藏", () => {
  render(<LuoPanDial />);
  expect(screen.getByRole("dialog", { name: "风水" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("radio", { name: "二十派罗盘理气" }));
  fireEvent.click(screen.getByRole("radio", { name: "三派详盘" }));
  expect(screen.queryByRole("dialog", { name: "风水" })).toBeNull();
});

it("手机理气盘先显示盘面，参数变化和断事在切换流派后保留", async () => {
  render(<LuoPanDial />);
  chooseSelectValue("风水画布与理气流派", "xuankong");
  const chart = document.querySelector(".horosa-fengshui-liqi-chart")!;
  expect(chart).toBeVisible();
  expect(screen.queryByRole("combobox", { name: "元运" })).toBeNull();
  const original = chart.textContent;
  const sheet = screen.getByRole("dialog", { name: "风水" });
  fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "参数" }));
  chooseSelectValue("元运", "8");
  await waitFor(() => expect(chart.textContent).not.toBe(original));
  fireEvent.click(within(sheet).getByRole("button", { name: "判读" }));
  expect(within(sheet).getByText("坐子 向午")).toBeVisible();
  fireEvent.click(within(sheet).getByRole("button", { name: "收起到底部摘要" }));
  chooseSelectValue("风水画布与理气流派", "naqi");
  chooseSelectValue("风水画布与理气流派", "xuankong");
  const nextSheet = screen.getByRole("dialog", { name: "风水" });
  fireEvent.click(within(nextSheet).getByRole("button", { name: "展开半屏" }));
  fireEvent.click(within(nextSheet).getByRole("button", { name: "参数" }));
  expect(within(nextSheet).getByRole("combobox", { name: "元运" })).toHaveAttribute("data-value", "8");
  fireEvent.click(within(nextSheet).getByRole("button", { name: "收起到底部摘要" }));
  expect(screen.getByRole("region", { name: "理气盘面，支持缩放与拖动" })).toHaveAttribute("tabindex", "0");
  act(() => { phone = false; mediaListeners.forEach((callback) => callback()); });
  expect(document.querySelector(".horosa-fengshui-liqi-chart")).toBe(chart);
});

it("桌面判定中重新画灶口朝向时回到同一张画布", async () => {
  phone = false;
  render(<LuoPanDial />);
  const canvas = screen.getByLabelText("风水户型图画布");
  const settings = document.querySelector(".xuanyu-fengshui-canvas-left") as HTMLElement;
  fireEvent.change(screen.getByLabelText("上传户型图文件（纳气画布）"), { target: { files: [new File(["fake"], "plan.png", { type: "image/png" })] } });
  await waitFor(() => expect(screen.getByLabelText("画布状态")).toHaveTextContent("图片已加载"));
  fireEvent.click(within(settings).getByRole("button", { name: "框选房屋" }));
  act(() => {
    canvas.dispatchEvent(new MouseEvent("mousedown", { clientX: 50, clientY: 50, bubbles: true, button: 0 }));
    canvas.dispatchEvent(new MouseEvent("mousemove", { clientX: 450, clientY: 450, bubbles: true, button: 0 }));
    window.dispatchEvent(new MouseEvent("mouseup", { clientX: 450, clientY: 450, bubbles: true, button: 0 }));
  });
  fireEvent.change(screen.getByLabelText("单元门真北角度"), { target: { value: "0" } });
  fireEvent.change(screen.getByLabelText("入户门方向"), { target: { value: "90" } });
  fireEvent.change(screen.getByLabelText("标记类型"), { target: { value: "stove" } });
  fireEvent.click(within(settings).getByRole("button", { name: "放置标记" }));
  fireEvent.mouseDown(canvas, { clientX: 150, clientY: 150, button: 0 });
  fireEvent.click(screen.getByRole("tab", { name: "完整判定" }));
  fireEvent.click(screen.getByRole("button", { name: /画灶口朝向/ }));
  expect(screen.getByRole("tab", { name: "完整画布" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByLabelText("风水户型图画布")).toBe(canvas);
  expect(canvas).toBeVisible();
  expect(screen.getByLabelText("画布状态")).toHaveTextContent("标灶口朝向");
});
