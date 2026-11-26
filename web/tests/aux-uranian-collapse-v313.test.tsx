import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative: vi.fn(), invokeUniversalBackendRpc: vi.fn(), isTauri: () => false,
}));
import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 };
const natal = { params, result: { chart: { objects: [{ id: "Sun", lon: 280 }, { id: "Moon", lon: 328 }, { id: "Asc", lon: 15 }, { id: "MC", lon: 279 }] } } };
const quant = { tnp: [], declination: { decls: {}, parallel: [], contraParallel: [] } };
const mount = () => render(<UranianDialPanel natal={natal} quant={quant} params={params} loading={false} error="" />);
afterEach(() => { cleanup(); localStorage.clear(); });

it("量化设置卡片收起后重开仍保持收起，可重新展开操作", () => {
  const first = mount();
  const settings = screen.getByLabelText("量化盘设置");
  fireEvent.click(within(settings).getByText("盘式与盘基"));
  first.unmount();
  mount();
  const restored = screen.getByLabelText("量化盘设置");
  expect(within(restored).queryByRole("radio", { name: "折叠盘" })).not.toBeInTheDocument();
  fireEvent.click(within(restored).getByRole("button", { name: "盘式与盘基" }));
  expect(within(restored).getByRole("radio", { name: "折叠盘" })).toBeVisible();
});

it("量化读数卡片的展开状态随页面切换和重开保留", async () => {
  const first = mount();
  let readout = screen.getByText(/指针读数/).closest("details")!;
  expect(readout).toHaveAttribute("open");
  fireEvent.click(screen.getByText(/指针读数/));
  await waitFor(() => expect(readout).not.toHaveAttribute("open"));
  fireEvent.click(screen.getByRole("tab", { name: "中点" }));
  fireEvent.click(screen.getByRole("tab", { name: "读数" }));
  readout = screen.getByText(/指针读数/).closest("details")!;
  expect(readout).not.toHaveAttribute("open");
  first.unmount();
  mount();
  expect(screen.getByText(/指针读数/).closest("details")).not.toHaveAttribute("open");
});

it("校时与虚星卡片默认收起，按用户选择独立恢复", async () => {
  const first = mount();
  fireEvent.click(screen.getByRole("tab", { name: "校时" }));
  const rectify = screen.getByText(/校时 · 只读预览/).closest("details")!;
  expect(rectify).not.toHaveAttribute("open");
  fireEvent.click(screen.getByText(/校时 · 只读预览/));
  await waitFor(() => expect(rectify).toHaveAttribute("open"));
  fireEvent.click(screen.getByRole("tab", { name: "虚星" }));
  const reference = screen.getByLabelText("虚星参考");
  const lexicon = screen.getByLabelText("含义词典");
  expect(reference).not.toHaveAttribute("open");
  expect(lexicon).not.toHaveAttribute("open");
  fireEvent.click(screen.getByText(/含义词典 · 检索/));
  await waitFor(() => expect(lexicon).toHaveAttribute("open"));
  first.unmount();
  mount();
  expect(screen.getByLabelText("虚星参考")).not.toHaveAttribute("open");
  expect(screen.getByLabelText("含义词典")).toHaveAttribute("open");
  fireEvent.click(screen.getByRole("tab", { name: "校时" }));
  expect(screen.getByText(/校时 · 只读预览/).closest("details")).toHaveAttribute("open");
});

it("开启差值表或赤纬接触时会展开相应卡片", async () => {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ showDiffList: false, showDeclination: false, openPanels: [] }));
  mount();
  fireEvent.click(screen.getByRole("switch", { name: /差值表/ }));
  fireEvent.click(screen.getByRole("tab", { name: "太阳弧" }));
  expect(screen.getByText(/差值表 ·/).closest("details")).toHaveAttribute("open");
  fireEvent.click(screen.getByRole("switch", { name: /赤纬接触/ }));
  fireEvent.click(screen.getByRole("tab", { name: "接触" }));
  expect(screen.getByText(/赤纬接触 ·/).closest("details")).toHaveAttribute("open");
});

it("中点树关闭扫描后仍显示空卡片，启用时展示枢纽并默认展开前三个节点", () => {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ showPicture: false, onlyPersonal: false }));
  const aligned = { params, result: { chart: { objects: ["Sun", "Moon", "Mercury", "Venus", "Mars", "Asc", "MC"]
    .map(id => ({ id, lon: 0 })) } } };
  render(<UranianDialPanel natal={aligned} quant={quant} params={params} loading={false} error="" />);
  const readings = screen.getByLabelText("量化盘读数");
  expect(within(readings).getByText("中点树")).toBeVisible();
  expect(within(readings).getByText(/容许度内暂无中点结构/)).toBeVisible();
  fireEvent.click(screen.getByRole("switch", { name: "中点树扫描" }));
  const tree = within(readings).getByText("中点树").closest("details")!;
  const branches = Array.from(tree.querySelectorAll("details"));
  expect(branches.length).toBeGreaterThan(3);
  expect(branches.slice(0, 3).every(branch => branch.hasAttribute("open"))).toBe(true);
  expect(within(tree).getAllByText("枢纽")).toHaveLength(3);
});
