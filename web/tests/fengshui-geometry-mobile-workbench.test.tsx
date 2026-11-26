import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LuoPanDial } from "../src/renderers/LuoPanDial";
import { chooseSelectValue } from "./helpers/select";

let phone = true;
let listeners: Array<() => void> = [];

beforeEach(() => {
  phone = true;
  listeners = [];
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, get matches() { return phone && query === "(max-width: 767px)"; },
    addEventListener: (_type: string, callback: () => void) => listeners.push(callback),
    removeEventListener: (_type: string, callback: () => void) => { listeners = listeners.filter((item) => item !== callback); } }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  const ctx = new Proxy({}, { get: (_target, key) => key === "measureText" ? () => ({ width: 0 }) : () => undefined, set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as any);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("简化画布可输入坐标放置标记，保留精确落点", async () => {
  render(<LuoPanDial />);
  chooseSelectValue("风水工作台", "geometry");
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
  fireEvent.click(screen.getByRole("button", { name: "罗盘标注判读" }));
  expect(within(screen.getByRole("dialog", { name: "罗盘标注判读" })).getByText(/坐标 170,0/)).toBeVisible();
});

it("手机以画布为主，设置和报告保持输入，并且只在放置模式下标记真实坐标", async () => {
  render(<LuoPanDial />);
  chooseSelectValue("风水工作台", "geometry");
  expect(screen.getByLabelText("未上传户型图")).toBeVisible();
  expect(screen.getByRole("button", { name: "上传户型图" })).toBeVisible();
  expect(screen.queryByRole("textbox", { name: "单元门真北角度 (0-360°)" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "罗盘标注参数" }));
  let settings = screen.getByRole("dialog", { name: "罗盘标注参数" });
  fireEvent.change(within(settings).getByLabelText("单元门真北角度 (0-360°)"), { target: { value: "30" } });
  chooseSelectValue("选择标记类型", "kitchen");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.change(screen.getByLabelText("上传户型图文件"), { target: { files: [new File(["test"], "plan.png", { type: "image/png" })] } });
  const svg = await screen.findByLabelText("户型图堪舆底图");
  Object.defineProperty(svg, "getBoundingClientRect", { value: () => ({ left: 10, top: 20, width: 170, height: 170, right: 180, bottom: 190 }) });
  fireEvent.click(svg, { clientX: 95, clientY: 20 });
  expect(document.querySelectorAll(".floorplan-marker-badge")).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "放置标记" }));
  fireEvent.click(svg, { clientX: 95, clientY: 20 });
  expect(document.querySelectorAll(".floorplan-marker-badge")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "罗盘标注判读" }));
  const report = screen.getByRole("dialog", { name: "罗盘标注判读" });
  expect(within(report).getByText(/厨房 \(火位\)：正北 坎宫（坐标 170,0）/)).toBeVisible();
  expect(within(report).getByText("30")).toBeVisible();
  expect(within(report).getByRole("status")).toHaveTextContent("尚缺 入户门方向");
  fireEvent.click(within(report).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "罗盘标注参数" }));
  settings = screen.getByRole("dialog", { name: "罗盘标注参数" });
  expect(within(settings).getByRole("combobox", { name: "选择标记类型" })).toHaveAttribute("data-value", "kitchen");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  chooseSelectValue("风水工作台", "three");
  expect(screen.queryByRole("button", { name: "罗盘标注参数" })).toBeNull();
  chooseSelectValue("风水工作台", "geometry");
  expect(screen.getByLabelText("户型图堪舆底图")).toBeVisible();
  expect(document.querySelectorAll(".floorplan-marker-badge")).toHaveLength(1);
  act(() => { phone = false; listeners.forEach((callback) => callback()); });
  await waitFor(() => expect(screen.getByLabelText("户型图堪舆底图")).toBeVisible());
  expect(document.querySelectorAll(".floorplan-marker-badge")).toHaveLength(1);
});
