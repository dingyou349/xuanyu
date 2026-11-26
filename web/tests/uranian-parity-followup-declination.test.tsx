import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { calculateChartNative, listLocal } = vi.hoisted(() => ({ calculateChartNative: vi.fn(), listLocal: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative, isTauri: () => false }));
vi.mock("../src/archive/repository", () => ({ archiveRepository: { listLocal, getLocal: vi.fn() } }));

import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 };
const natal = { params, result: { chart: { objects: [{ id: "Sun", lon: 10 }] } } };
const quant = { tnp: [], midpoints: [], aspects: {}, declination: {
  decls: { Sun: 10.0049, Moon: -11, Mercury: 10.0041, Venus: 0, Mars: -1, Jupiter: 10.0041 },
  parallel: [{ a: "Sun", b: "Mercury", decA: 10.0049, decB: 10.0041, delta: 0.0008 }],
  contraParallel: [{ a: "Moon", b: "Sun", decA: -11, decB: 10.0049, delta: 0.9951 }],
} };

beforeEach(() => { listLocal.mockResolvedValue([]); calculateChartNative.mockResolvedValue({ result: quant }); });
afterEach(() => { cleanup(); localStorage.clear(); vi.resetAllMocks(); });

it("各点赤纬从源顺序依次切换为数值升序、降序和源顺序，接触列表不变", async () => {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({
    showPicture: false, activeRightTab: "contact", openPanels: ["parallel"],
  }));
  render(<UranianDialPanel natal={natal} quant={quant} params={params} loading={false} error="" />);

  const table = await screen.findByRole("table", { name: "各点赤纬" });
  expect(screen.getByText("各点赤纬")).toBeInTheDocument();
  const button = within(table).getByRole("button", { name: "按赤纬排序" });
  const header = button.closest("th");
  const points = () => within(table).getAllByRole("row").slice(1)
    .map(row => within(row).getAllByRole("cell")[0].textContent);
  const contactRows = () => [screen.getByText(/太阳 ∥ 水星/).textContent, screen.getByText(/月亮 ⥮ 太阳/).textContent];
  const contacts = contactRows();

  expect(button.tagName).toBe("BUTTON");
  button.focus();
  expect(button).toHaveFocus();
  expect(header).toHaveAttribute("aria-sort", "none");
  expect(points()).toEqual(["太阳", "月亮", "水星", "金星", "火星", "木星"]);
  fireEvent.click(button);
  expect(header).toHaveAttribute("aria-sort", "ascending");
  expect(points()).toEqual(["月亮", "火星", "金星", "水星", "木星", "太阳"]);
  fireEvent.click(button);
  expect(header).toHaveAttribute("aria-sort", "descending");
  expect(points()).toEqual(["太阳", "水星", "木星", "金星", "火星", "月亮"]);
  fireEvent.click(button);
  expect(header).toHaveAttribute("aria-sort", "none");
  expect(points()).toEqual(["太阳", "月亮", "水星", "金星", "火星", "木星"]);
  expect(contactRows()).toEqual(contacts);
});
