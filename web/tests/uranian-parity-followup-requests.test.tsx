import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { calculateChartNative, listLocal } = vi.hoisted(() => ({
  calculateChartNative: vi.fn(), listLocal: vi.fn(),
}));
vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative, invokeUniversalBackendRpc: vi.fn(), isTauri: () => false,
}));
vi.mock("../src/archive/repository", () => ({ archiveRepository: { listLocal, getLocal: vi.fn() } }));

import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";

const birth = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 };
const natal = { params: birth, result: { chart: { objects: [
  { id: "Sun", lon: 10 }, { id: "Moon", lon: 30 }, { id: "Mars", lon: 70 },
] } } };
const result = (other: string, tnpLon: number) => ({
  midpoints: [], aspects: {}, tnp: [{ id: "Hades", lon: tnpLon }],
  houseFrames: { eastPoint: 12, vertex: 40 },
  declination: { decls: { Sun: 10, [other]: 10.5 },
    parallel: [{ a: "Sun", b: other, decA: 10, decB: 10.5, delta: 0.5 }], contraParallel: [] },
});
const dialTitles = () => Array.from(screen.queryByRole("img", { name: "量化折叠盘" })?.querySelectorAll("title") || [])
  .map(item => item.textContent || "");

beforeEach(() => { listLocal.mockResolvedValue([]); });
afterEach(() => { cleanup(); localStorage.clear(); vi.resetAllMocks(); });

it("量化数据等待或失败时仍展示真实本命星位，同时明确说明附加数据状态", async () => {
  let rejectRequest!: (reason: Error) => void;
  calculateChartNative.mockImplementation(({ name, kind }) => name === "量化盘"
    ? new Promise((_, reject) => { rejectRequest = reject; })
    : Promise.resolve(kind === "astrology" ? natal : { result: result("Moon", 20) }));
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({
    showDeclination: false, showPicture: false, synastryPeople: ["cur"],
  }));
  render(<UranianDialPanel natal={natal} quant={result("Moon", 20)} params={birth} loading={false} error="" />);
  expect(screen.getByText("正在计算量化盘…")).toHaveAttribute("role", "status");
  expect(screen.getByRole("img", { name: "量化折叠盘" })).toBeInTheDocument();
  expect(dialTitles().some(title => title.includes("本命 · 太阳"))).toBe(true);
  expect(dialTitles().some(title => /本命 · (哈迪斯|东点|宿命点)/.test(title))).toBe(false);
  await waitFor(() => expect(calculateChartNative.mock.calls.some(([request]) => request.name === "量化盘")).toBe(true));
  await act(async () => rejectRequest(new Error("计算失败")));
  expect(screen.getAllByRole("alert").some(node => node.textContent?.includes("量化盘计算失败：计算失败"))).toBe(true);
  expect(screen.getByRole("img", { name: "量化折叠盘" })).toBeInTheDocument();
  expect(dialTitles().some(title => title.includes("本命 · 太阳"))).toBe(true);
  expect(dialTitles().some(title => /本命 · (哈迪斯|东点|宿命点)/.test(title))).toBe(false);
  expect(screen.queryByText(/正在计算 当前盘/)).not.toBeInTheDocument();
});

it("没有明确来源的宿主结果即使参数看似默认，也不能在等待或失败时显示", async () => {
  let rejectRequest!: (reason: Error) => void;
  calculateChartNative.mockImplementation(() => new Promise((_, reject) => { rejectRequest = reject; }));
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({
    showEastPoint: true, showVertex: true, showPicture: false, activeRightTab: "contact", openPanels: ["parallel"],
  }));
  render(<UranianDialPanel natal={natal} quant={result("Moon", 20)} params={birth} loading={false} error="" />);

  expect(screen.queryByText(/太阳 ∥ 月亮/)).not.toBeInTheDocument();
  expect(dialTitles().some(title => /哈迪斯|东点|宿命点/.test(title))).toBe(false);
  expect(screen.getByText("正在计算赤纬接触…")).toHaveAttribute("role", "status");
  await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(1));
  await act(async () => rejectRequest(new Error("计算失败")));
  expect(screen.getAllByRole("alert").some(node => node.textContent?.includes("量化盘计算失败：计算失败"))).toBe(true);
  expect(screen.queryByText(/太阳 ∥ 月亮/)).not.toBeInTheDocument();
  expect(dialTitles().some(title => /哈迪斯|东点|宿命点/.test(title))).toBe(false);
});

it("不把不同容许度的宿主结果当作默认请求，且迟到响应不能覆盖当前结果", async () => {
  const pending: Array<{ params: any; resolve: (value: any) => void }> = [];
  calculateChartNative.mockImplementation(({ params }) => new Promise(resolve => pending.push({ params, resolve })));
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({
    showEastPoint: true, showVertex: true, showPicture: false, activeRightTab: "contact", openPanels: ["parallel"],
  }));
  render(<UranianDialPanel natal={natal} quant={result("Moon", 20)} params={{ ...birth, orb: 0.5 }} loading={false} error="" />);

  expect(screen.queryByText(/太阳 ∥ 月亮/)).not.toBeInTheDocument();
  expect(dialTitles().some(title => /哈迪斯|东点|宿命点/.test(title))).toBe(false);
  await waitFor(() => expect(pending).toHaveLength(1));
  expect(pending[0].params).toMatchObject({ school: "classic", orb: 1, frames: true });

  fireEvent.change(screen.getByRole("slider", { name: "容许度" }), { target: { value: "0.5" } });
  await waitFor(() => expect(pending).toHaveLength(2));
  fireEvent.change(screen.getByRole("slider", { name: "容许度" }), { target: { value: "1" } });
  await waitFor(() => expect(pending).toHaveLength(3));
  await act(async () => pending[2].resolve({ result: result("Mars", 50) }));
  expect(screen.getByText(/太阳 ∥ 火星/)).toBeInTheDocument();
  await act(async () => {
    pending[0].resolve({ result: result("Moon", 20) });
    pending[1].resolve({ result: result("Moon", 20) });
  });
  expect(screen.getByText(/太阳 ∥ 火星/)).toBeInTheDocument();
  expect(screen.queryByText(/太阳 ∥ 月亮/)).not.toBeInTheDocument();
});

it.each(["top", "options"])("量化盘和行运中点请求不继承宿主 %s 中关闭的量化选项", async (location) => {
  const obsolete = { strictFactors: true, mpCoord: "ra", davison: { ...birth }, termsVariant: "egyptian" };
  const params = location === "top" ? { ...birth, ...obsolete } : { ...birth, options: obsolete };
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({
    school: "pure", orb: 0.5, orbPersonal: 1, showHouseFrames: false,
    showTransit: true, showPicture: false,
  }));
  calculateChartNative.mockImplementation(({ kind }) => Promise.resolve(kind === "astrology" ? natal : { result: result("Moon", 20) }));
  render(<UranianDialPanel natal={natal} quant={result("Moon", 20)} params={params} loading={false} error="" />);

  await waitFor(() => {
    const names = calculateChartNative.mock.calls.map(([request]) => request.name);
    expect(names).toContain("量化盘");
    expect(names).toContain("量化盘行运中点");
  });
  for (const name of ["量化盘", "量化盘行运中点"]) {
    const request = calculateChartNative.mock.calls.find(([value]) => value.name === name)![0];
    // Match the bridge's real precedence: nested options first, top-level values second.
    const effective = { ...(request.params.options || {}), ...request.params };
    expect(effective).toMatchObject({ school: "pure", orb: 0.5, frames: false, termsVariant: "egyptian" });
    expect(effective.strictFactors).toBeUndefined();
    expect(effective.mpCoord).toBeUndefined();
    expect(effective.davison).toBeUndefined();
  }
});
