import React from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";

vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative: vi.fn(), invokeUniversalBackendRpc: vi.fn(), isTauri: () => false,
}));
import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";
beforeEach(() => { resetStudioPreferencesForTest({ auxiliary: { mode: "pro", pinned: true } }); });

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 };
const natal = { params, result: { chart: { objects: [
  { id: "Sun", lon: 350 }, { id: "Moon", lon: 10 },
  { id: "Mars", lon: 5 }, { id: "Jupiter", lon: 0 },
] } } };
const quant = { tnp: [], declination: { decls: {}, parallel: [], contraParallel: [] } };
const mount = () => render(<UranianDialPanel natal={natal} quant={quant} params={params} loading={false} error="" />);

it("中点页按参考端求公式敏感点、筛选命中并恢复输入", () => {
  const first = mount();
  fireEvent.click(screen.getByRole("tab", { name: "中点" }));
  fireEvent.click(screen.getByText(/公式求解/));
  const formula = screen.getByLabelText("敏感点公式");
  fireEvent.change(formula, { target: { value: "日/月" } });
  const panel = screen.getByLabelText("公式求解");
  expect(within(panel).getByText("0.00°")).toBeVisible();
  expect(within(panel).getByText(/太阳\s*\/\s*月亮/)).toBeVisible();
  expect(within(panel).getByText(/木星 · 0\.00°/)).toBeVisible();

  chooseSelectValue("聚焦因子", "Jupiter");
  expect(within(panel).queryByText(/太阳\s*\/\s*月亮/)).not.toBeInTheDocument();
  expect(within(panel).getByText(/木星 · 0\.00°/)).toBeVisible();
  first.unmount();

  mount();
  expect(screen.getByRole("tab", { name: "中点" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByLabelText("敏感点公式")).toHaveValue("日/月");
  expect(screen.getByLabelText("聚焦因子")).toHaveAttribute("data-value", "Jupiter");
  expect(within(screen.getByLabelText("公式求解")).queryByText(/太阳\s*\/\s*月亮/)).not.toBeInTheDocument();
});

it("公式支持算式优先级、度分输入和错误提示", () => {
  mount();
  fireEvent.click(screen.getByRole("tab", { name: "中点" }));
  fireEvent.click(screen.getByText(/公式求解/));
  const formula = screen.getByLabelText("敏感点公式");
  fireEvent.change(formula, { target: { value: "太阳+月亮/火星−15°30′" } });
  expect(within(screen.getByLabelText("公式求解")).getByText("342.00°")).toBeVisible();
  fireEvent.change(formula, { target: { value: "太阳+天顶" } });
  expect(screen.getByRole("alert")).toHaveTextContent("盘上没有「天顶」");
  fireEvent.change(formula, { target: { value: "(太阳/月亮" } });
  expect(screen.getByRole("alert")).toHaveTextContent("括号没有配对");
});

it("刷新恢复本命盘时保留公式与聚焦选择，不显示暂时性的缺失错误", () => {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({
    activeRightTab: "midpoint", openPanels: ["formula"], formula: "日/月", focusFactor: "Sun", showProgressed: true,
  }));
  const view = render(<UranianDialPanel natal={null} quant={quant} params={params} loading={true} error="" />);
  expect(screen.getByLabelText("敏感点公式")).toHaveValue("日/月");
  expect(screen.getByLabelText("聚焦因子")).toHaveAttribute("data-value", "Sun");
  expect(screen.queryByText(/盘上没有「太阳」/)).not.toBeInTheDocument();
  expect(screen.queryByText(/次限推运计算失败/)).not.toBeInTheDocument();
  expect(screen.getByText(/等待本命盘/)).toBeVisible();

  view.rerender(<UranianDialPanel natal={natal} quant={quant} params={params} loading={false} error="" />);
  expect(screen.getByLabelText("聚焦因子")).toHaveAttribute("data-value", "Sun");
  expect(within(screen.getByLabelText("公式求解")).getByText("0.00°")).toBeVisible();
});

it("聚焦因子同时筛选完整的行星图结果", () => {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ showPlanetPicture: true }));
  const aligned = { params, result: { chart: { objects: ["Sun", "Moon", "Mars", "Jupiter", "Saturn"]
    .map(id => ({ id, lon: 0 })) } } };
  render(<UranianDialPanel natal={aligned} quant={quant} params={params} loading={false} error="" />);
  fireEvent.click(screen.getByRole("tab", { name: "中点" }));
  fireEvent.click(screen.getByText(/公式求解/));
  chooseSelectValue("聚焦因子", "Jupiter");
  const panel = screen.getByText(/行星图 ·/).closest("details")!;
  const rows = Array.from(panel.querySelectorAll("div"));
  expect(rows).toHaveLength(40);
  expect(rows.every(row => row.textContent?.includes("木星"))).toBe(true);
});
