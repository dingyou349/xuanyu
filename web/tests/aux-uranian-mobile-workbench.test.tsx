import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("../src/renderers/AstroWheel", () => ({ AstroWheel: () => <div role="img" aria-label="量化盘星盘" /> }));
vi.mock("../src/platform/tauriBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()),
  calculateChartNative: vi.fn(),
}));

import { AuxiliaryChartBoard } from "../src/renderers/AuxiliaryChartBoard";
import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";
import { calculateChartNative } from "../src/platform/tauriBridge";
import { saveUranianDisplay } from "../src/ai/original/astro/UranianDialStyle";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.mocked(calculateChartNative).mockReset();
  localStorage.clear();
  sessionStorage.removeItem("horosa.auxiliary.topTab");
});

it("有界桌面中点盘使用共享方形画布并保留参数和读数", async () => {
  saveUranianDisplay({ school: "classic", dialStyle: "folded", activeRightTab: "reading", showTransit: false, synastryPeople: [] });
  const natal = { result: { chart: { objects: [{ id: "Sun", lon: 178 }, { id: "Moon", lon: 180 }], houses: [] } } };
  vi.mocked(calculateChartNative).mockImplementation(async ({ kind }) => kind === "germany" ? { result: { tnp: [], midpoints: [] } } : natal);
  const { container } = render(<UranianDialPanel natal={natal} quant={{}} params={{ date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 }} loading={false} error="" desktopFill />);
  const wheel = await screen.findByRole("img", { name: "量化折叠盘" });
  expect(container.querySelector(".uranian-workbench")).toHaveAttribute("data-workbench-height", "fill");
  expect(wheel.closest("[data-workbench-canvas]")).toHaveAttribute("data-workbench-canvas", "square");
  expect(screen.getByLabelText("量化盘读数")).toBeVisible();
});

it("手机优先显示中点盘，并保留抽屉、嵌套对照与切换视图后的设置", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
  sessionStorage.setItem("horosa.auxiliary.topTab", "dial90");
  saveUranianDisplay({ school: "classic", dialStyle: "folded", activeRightTab: "reading", showTransit: false,
    showDeclination: false, synastryPeople: [] });
  const natal = { result: { chart: { objects: [{ id: "Sun", lon: 178 }, { id: "Moon", lon: 180 }], houses: [] } } };
  vi.mocked(calculateChartNative).mockImplementation(async ({ kind }) => kind === "germany"
    ? { result: { tnp: [], midpoints: [] } } : natal);
  render(<AuxiliaryChartBoard chart={{ kind: "germany", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
    result: { ...natal.result, tnp: [], midpoints: [] } }} variant="quant" />);

  expect(screen.getByRole("img", { name: "量化折叠盘" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "90°中点盘参数" }));
  let settings = screen.getByRole("dialog", { name: "90°中点盘参数" });
  fireEvent.click(within(settings).getByRole("radio", { name: "模数盘" }));
  expect(screen.getByRole("img", { name: "量化模数盘", hidden: true })).toBeInTheDocument();
  fireEvent.click(within(settings).getByRole("button", { name: "流派对照" }));
  const comparison = screen.getByRole("dialog", { name: "四流派设置对照（随预设实值派生）" });
  expect(within(comparison).getByRole("table")).toBeVisible();
  fireEvent.click(within(comparison).getByRole("button", { name: "关闭" }));
  settings = screen.getByRole("dialog", { name: "90°中点盘参数" });
  fireEvent.click(within(settings).getByRole("switch", { name: "行运" }));
  fireEvent.doubleClick(within(settings).getByRole("button", { name: "行运时刻" }));
  fireEvent.change(screen.getByLabelText("行运时刻快捷时间"), { target: { value: "20261107103000" } });
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));

  fireEvent.click(screen.getByRole("button", { name: "90°中点盘读数" }));
  let readings = screen.getByRole("dialog", { name: "90°中点盘读数" });
  const readingTabs = within(within(readings).getByRole("tablist", { name: "量化盘读数页签" })).getAllByRole("tab");
  for (const tab of readingTabs) {
    const panel = document.getElementById(tab.getAttribute("aria-controls") || "");
    expect(panel).toHaveAttribute("role", "tabpanel");
    expect(panel).toHaveAttribute("aria-labelledby", tab.id);
  }
  readingTabs[0].focus();
  fireEvent.keyDown(readingTabs[0], { key: "ArrowRight" });
  expect(readingTabs[1]).toHaveFocus();
  expect(readingTabs[1]).toHaveAttribute("aria-selected", "true");
  fireEvent.change(within(readings).getByLabelText("敏感点公式"), { target: { value: "日/月" } });
  fireEvent.click(within(readings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("tab", { name: "行星中点" }));
  expect(screen.queryByRole("group", { name: "90°中点盘操作" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "90°中点盘" }));
  expect(screen.getByRole("img", { name: "量化模数盘" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "90°中点盘参数" }));
  settings = screen.getByRole("dialog", { name: "90°中点盘参数" });
  expect(within(settings).getByRole("button", { name: "行运时刻" })).toHaveTextContent("2026-11-07 10:30");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "90°中点盘读数" }));
  readings = screen.getByRole("dialog", { name: "90°中点盘读数" });
  expect(within(readings).getByRole("tab", { name: "中点" })).toHaveAttribute("aria-selected", "true");
  expect(within(readings).getByLabelText("敏感点公式")).toHaveValue("日/月");
  await waitFor(() => expect(vi.mocked(calculateChartNative)).toHaveBeenCalled());
});
