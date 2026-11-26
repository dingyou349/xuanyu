import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { calculateChartNative, listLocal } = vi.hoisted(() => ({ calculateChartNative: vi.fn(), listLocal: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative, isTauri: () => false }));
vi.mock("../src/archive/repository", () => ({ archiveRepository: { listLocal, getLocal: vi.fn() } }));
import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 };
const natal = { params, result: { chart: { objects: [{ id: "Sun", lon: 10 }] } } };
const good = { midpoints: [], tnp: [], declination: { decls: {}, parallel: [], contraParallel: [] } };

beforeEach(() => {
  listLocal.mockResolvedValue([]);
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({
    activeRightTab: "contact", openPanels: ["parallel"], showPicture: false,
  }));
});
afterEach(() => { cleanup(); localStorage.clear(); vi.resetAllMocks(); });

it.each([
  ["虚星字段缺失", { ...good, tnp: undefined }],
  ["赤纬接触值无效", { ...good, declination: { ...good.declination,
    parallel: [{ a: "Sun", b: "Moon", decA: "bad", decB: 10, delta: 1 }] } }],
])("%s时提示计算结果异常，并保留本命星位", async (_label, result) => {
  calculateChartNative.mockResolvedValue({ result });
  render(<UranianDialPanel natal={natal} quant={good} params={params} loading={false} error="" />);
  const error = await screen.findAllByText(/量化盘计算失败：结果缺少或包含无效/);
  expect(error.some(node => node.getAttribute("role") === "alert")).toBe(true);
  const dial = screen.getByRole("img", { name: "量化折叠盘" });
  expect(Array.from(dial.querySelectorAll("title")).some(node => node.textContent?.includes("本命 · 太阳"))).toBe(true);
});

it.each([
  ["行运", { showTransit: true }, "行运计算失败：行运中点结果缺少有效虚星", "行运 · 太阳"],
  ["当前盘叠加", { synastryPeople: ["cur"] }, "当前盘（当前）：叠盘人中点结果缺少有效虚星", "当前盘（当前） · 太阳"],
])("%s的中点响应缺失虚星时显示错误，不画出不完整的环", async (_label, display, message, ring) => {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ ...display, showPicture: false }));
  calculateChartNative.mockImplementation(({ name, kind }) => Promise.resolve(kind === "astrology" ? natal
    : name === "量化盘" ? { result: good } : { result: { midpoints: [] } }));
  render(<UranianDialPanel natal={natal} quant={good} params={params} loading={false} error="" />);
  expect(await screen.findByText(message)).toHaveAttribute("role", "alert");
  const titles = Array.from(screen.getByRole("img", { name: "量化折叠盘" }).querySelectorAll("title"))
    .map(node => node.textContent || "");
  expect(titles.some(title => title.includes("本命 · 太阳"))).toBe(true);
  expect(titles.some(title => title.includes(ring))).toBe(false);
});
