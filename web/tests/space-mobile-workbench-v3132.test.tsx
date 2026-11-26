import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Chart } from "../src/types";
import { TechniqueVisibility } from "../src/pages/technique/TechniqueVisibility";
import { SpaceChartWorkspace } from "../src/renderers/space/SpaceChartWorkspace";
import { chooseSelectOption } from "./helpers/select";

const calculate = vi.hoisted(() => vi.fn());
vi.mock("../src/platform/tauriBridge", () => ({ isTauri: () => false, calculateChartNative: calculate }));
vi.mock("../src/components/CityPickerModal", () => ({
  CityPickerModal: ({ onConfirm }: any) => <button onClick={() => onConfirm({
    latitude: 51.5, longitude: -0.12, zone: "+00:00", city: "伦敦",
  })}>更改三维地点</button>,
}));

const jd = 2447892.6666666665;
const chart = {
  kind: "chart3d", name: "样本", coreVersion: "test", calculatedAt: "2026-01-01",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
    gender: "male", hsys: 1, zodiacal: 0, options: { center: "geo" } },
  result: { center: "geo", jd, eps: 23.44, bodies: [{ id: "Sun", lon: 280, lat: 0, dist: 1 }], orbits: {} },
} as Chart;
const natal = { result: { chart: { date: { jd }, geo: { lat: 30, lon: 120 }, objects: [
  { id: "Sun", lon: 280, lat: 0, lonspeed: 1, house: "House10" },
  { id: "MC", lon: 279, lat: 0 }, { id: "Asc", lon: 15, lat: 0 },
] }, aspects: { normalAsp: { Sun: { Applicative: [{ id: "Saturn", asp: 0, orb: 1.2 }], Exact: [], Separative: [], None: [] } } },
  lots: [{ id: "Pars Spirit", lon: 326.92, house: "House11" }] } };

beforeEach(() => {
  localStorage.clear();
  calculate.mockReset().mockResolvedValue(natal);
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("手机先显示天球，参数与明细分开，操作面板时保留天球和选项", async () => {
  const recalculate = vi.fn();
  const view = render(<TechniqueVisibility.Provider value><SpaceChartWorkspace chart={chart} onRecalculate={recalculate} /></TechniqueVisibility.Provider>);
  await waitFor(() => expect(calculate).toHaveBeenCalled());
  const holder = document.querySelector(".three-canvas-holder");
  expect(holder).toBeTruthy();
  expect(screen.queryByRole("button", { name: "三维星盘时间" })).toBeNull();
  expect(screen.queryByRole("tablist", { name: "3D 星盘页签" })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "三维星图参数" }));
  const settings = screen.getByRole("dialog", { name: "三维星图参数" });
  fireEvent.click(within(settings).getByRole("button", { name: "三维星盘时间" }));
  const editor = screen.getByRole("dialog", { name: "三维星盘时间编辑器" });
  await waitFor(() => expect(editor).toBeVisible());
  chooseSelectOption("月份", "2月");
  expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ date: "1990-02-01" }));
  fireEvent.keyDown(editor, { key: "Escape" });
  fireEvent.click(within(settings).getByRole("button", { name: "三维星盘选择地点" }));
  fireEvent.click(screen.getByText("更改三维地点"));
  expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ latitude: 51.5, longitude: -0.12, zone: "+00:00" }));
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));

  fireEvent.click(screen.getByRole("button", { name: "三维星图资料" }));
  let details = screen.getByRole("dialog", { name: "三维星图资料" });
  const tabs = within(details).getByRole("tablist", { name: "3D 星盘页签" });
  const aspectTab = within(tabs).getByRole("tab", { name: "相位" });
  fireEvent.click(aspectTab);
  const aspectPanel = document.getElementById(aspectTab.getAttribute("aria-controls")!);
  expect(aspectPanel).toHaveAttribute("role", "tabpanel");
  expect(aspectPanel).toHaveAttribute("aria-labelledby", aspectTab.id);
  expect(within(details).getByRole("table", { name: "3D 星盘相位表" }).textContent).toContain("土星");
  expect(within(details).getByRole("table", { name: "天体空间坐标" }).textContent).toContain("Sun");
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "三维星图资料" }));
  details = screen.getByRole("dialog", { name: "三维星图资料" });
  expect(within(details).getByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true");
  expect(document.querySelector(".three-canvas-holder")).toBe(holder);
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("tab", { name: /正交投影/ }));
  expect(document.querySelector(".three-canvas-holder")).toBe(holder);
  view.rerender(<TechniqueVisibility.Provider value={false}><SpaceChartWorkspace chart={chart} onRecalculate={recalculate} /></TechniqueVisibility.Provider>);
  expect(screen.queryByRole("button", { name: "三维星图参数" })).toBeNull();
});
