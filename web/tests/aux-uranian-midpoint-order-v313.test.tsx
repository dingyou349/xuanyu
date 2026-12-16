import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";

const { calculateChartNative } = vi.hoisted(() => ({ calculateChartNative: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative, invokeUniversalBackendRpc: vi.fn(), isTauri: () => false,
}));

import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";
import { composeShort } from "../src/renderers/astroClassical/uranianMeanings.js";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";

beforeEach(() => { resetStudioPreferencesForTest({ auxiliary: { mode: "pro", pinned: true } }); });

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 };
const quant = { midpoints: [], tnp: [], declination: { decls: {}, parallel: [], contraParallel: [] } };

function midpointRows(objects: Array<{ id: string; lon: number }>) {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({
    activeRightTab: "midpoint", showMidpointList: true, openPanels: ["list"],
  }));
  render(<UranianDialPanel natal={{ params, result: { chart: { objects } } }} quant={quant}
    params={params} loading={false} error="" />);
  const summary = screen.getByText(/中点列表 ·/);
  const card = summary.closest("details")!;
  return { summary, rows: Array.from(card.querySelectorAll(":scope > div")) as HTMLElement[] };
}

afterEach(() => { cleanup(); localStorage.clear(); vi.resetAllMocks(); });

it("把两组关键中点置顶并标记，保留其数值和其他中点", () => {
  // 顺序刻意反转，保证匹配不依赖 A/B 在输入中的顺序。
  const { summary, rows } = midpointRows([
    { id: "Moon", lon: 140 }, { id: "MC", lon: 220 }, { id: "Mercury", lon: 0 },
    { id: "Sun", lon: 120 }, { id: "Asc", lon: 200 },
  ]);
  expect(summary).toHaveTextContent("中点列表 · 15");
  expect(rows[0]).toHaveTextContent("月亮 / 太阳 · 130.00°");
  expect(rows[1]).toHaveTextContent("天顶 / 上升 · 210.00°");
  expect(within(rows[0]).getByLabelText("两大最重中点")).toBeVisible();
  expect(within(rows[1]).getByLabelText("两大最重中点")).toBeVisible();
  expect(rows[0]).toHaveAttribute("title", expect.stringContaining("内在平衡"));
  expect(rows[1]).toHaveAttribute("title", expect.stringContaining("日常事务"));
  expect(rows).toHaveLength(15);
  expect(rows.filter(row => row.textContent?.includes("月亮 / 太阳"))).toHaveLength(1);
  expect(rows.some(row => row.textContent?.includes("水星 / 太阳"))).toBe(true);
});

it("缺少角点时只置顶存在的关键中点", () => {
  const { rows } = midpointRows([
    { id: "Sun", lon: 120 }, { id: "Mercury", lon: 0 }, { id: "Moon", lon: 140 },
  ]);
  expect(rows[0]).toHaveTextContent("太阳 / 月亮 · 130.00°");
  expect(within(rows[0]).getByLabelText("两大最重中点")).toBeVisible();
  expect(rows.flatMap(row => within(row).queryAllByLabelText("两大最重中点"))).toHaveLength(1);
  expect(rows).toHaveLength(6);
});

it("中点提示使用参考版的南交、暗月和紫气名称，并保留未知因子", () => {
  const { rows } = midpointRows([{ id: "South Node", lon: 20 }, { id: "Moon", lon: 140 }]);
  const southMoon = rows.find(row => row.textContent?.includes("南交 / 月亮"));
  expect(southMoon).toHaveAttribute("title", "南交/月亮 · 南交/情绪·女性·母亲·公众·容受");
  expect(composeShort("Dark Moon", "Sun")).toBe("暗月/太阳 · 暗月/自我·生命力·身体·父亲·白天·当权者");
  expect(composeShort("Purple Clouds", "Sun")).toBe("紫气/太阳 · 紫气/自我·生命力·身体·父亲·白天·当权者");
  expect(composeShort("Unknown Point")).toBe("Unknown Point");
});

it("行星图和映点接触提供对应的参考释义", () => {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({
    activeRightTab: "midpoint", showPlanetPicture: true, showAntiscia: true,
    openPanels: ["pic", "spiegel"],
  }));
  const objects = ["Sun", "Moon", "Mars", "Jupiter", "Saturn"].map(id => ({ id, lon: 0 }));
  render(<UranianDialPanel natal={{ params, result: { chart: { objects } } }} quant={quant}
    params={params} loading={false} error="" />);
  const picture = screen.getByText(/太阳 \+ 月亮 − 火星 = 木星/);
  expect(picture).toHaveAttribute("title", expect.stringContaining("木星 = 太阳/月亮"));
  const mirror = screen.getByText(/太阳 ↔ 月亮/);
  expect(mirror).toHaveAttribute("title", expect.stringContaining("太阳/月亮 · 身与魂"));
});

it("等误差的行星图按 v3.15 参考端生成顺序排列", async () => {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({
    activeRightTab: "midpoint", showPlanetPicture: true, openPanels: ["pic"],
  }));
  const objects = [{ id: "Neptune", lon: 282.0254688963013 }, { id: "Moon", lon: 328.7886292810519 }];
  const withTnp = { ...quant, tnp: [{ id: "Admetos", lon: 43.23759778450226 }] };
  calculateChartNative.mockResolvedValue({ result: withTnp });
  render(<UranianDialPanel natal={{ params, result: { chart: { objects } } }} quant={withTnp}
    params={params} loading={false} error="" />);
  const card = screen.getByText(/行星图 ·/).closest("details")!;
  await waitFor(() => expect(card.querySelectorAll(":scope > div").length).toBeGreaterThan(1));
  const rows = Array.from(card.querySelectorAll(":scope > div"));
  expect(rows[0]).toHaveTextContent("海王星 + 白羊点 − 月亮 = 阿德墨托斯 · 0.00°");
  expect(rows[1]).toHaveTextContent("海王星 + 白羊点 − 阿德墨托斯 = 月亮 · 0.00°");
});
