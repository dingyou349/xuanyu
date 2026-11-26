import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { calculateChartNative, listLocal, getLocal } = vi.hoisted(() => ({ calculateChartNative: vi.fn(), listLocal: vi.fn(), getLocal: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative, isTauri: () => false }));
vi.mock("../src/archive/repository", () => ({ archiveRepository: { listLocal, getLocal } }));
vi.mock("../src/renderers/germany/uranian/UranianDial.jsx", () => ({
  default: ({ onCursorChange, rings }: { onCursorChange: (rows: unknown[]) => void; rings: unknown[] }) =>
    <button data-rings={JSON.stringify(rings)} onClick={() => onCursorChange([{ kind: "body", id: "Sun", sep: 0.1, ring: "本命" }])}>模拟指针读数</button>,
}));
vi.mock("../src/renderers/germany/uranian/UranianModulusDial.jsx", () => ({
  default: ({ onCursorChange }: { onCursorChange: (rows: unknown[]) => void }) =>
    <button onClick={() => onCursorChange([{ kind: "body", id: "Moon", sep: 0.2, ring: "本命" }])}>模拟模数盘读数</button>,
}));
import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";

const birth = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: -39.90833333333333,
  longitude: 120.34166666666667, lat: "39s54:30", lon: "120e20:30", options: { westNodeType: "true", topocentricMoon: 1, guolaoNodeType: "true", southchart: 1, ayanamsa: "raman" } };
const natal = { params: birth, result: { chart: { objects: [{ id: "Sun", lon: 10 }] } } };
const tnp = ["Cupido", "Hades", "Zeus", "Kronos", "Apollon", "Admetos", "Vulcanus", "Poseidon"]
  .map((id, i) => ({ id, lon: 100 + i }));
const quant = (rows = tnp) => ({ midpoints: [], tnp: rows, declination: { decls: {}, parallel: [], contraParallel: [] } });

beforeEach(() => { listLocal.mockResolvedValue([]); });
afterEach(() => { cleanup(); localStorage.clear(); vi.resetAllMocks(); });

it("当前盘的两次独立起盘保留本命星位选项和方向坐标的秒", async () => {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ school: "cosmo", synastryPeople: ["cur"], showPicture: false }));
  calculateChartNative.mockImplementation(({ kind }) => Promise.resolve(kind === "astrology" ? natal : { result: quant([]) }));
  render(<UranianDialPanel natal={natal} quant={quant([])} params={birth} loading={false} error="" />);
  await waitFor(() => expect(calculateChartNative.mock.calls.filter(([r]) => r.name.startsWith("量化盘叠盘人"))).toHaveLength(2));
  for (const name of ["量化盘叠盘人", "量化盘叠盘人中点"]) {
    const params = calculateChartNative.mock.calls.find(([r]) => r.name === name)![0].params;
    expect(params).toMatchObject({ lat: "39s54:30", lon: "120e20:30", westNodeType: "true", topocentricMoon: 1, guolaoNodeType: "true", southchart: 1, ayanamsa: "raman" });
  }
});

it("量化请求等待和失败时仍可读取已绘制的本命环，并保留失败提示", async () => {
  let reject!: (reason: Error) => void;
  calculateChartNative.mockImplementation(() => new Promise((_, fail) => { reject = fail; }));
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ showPicture: false, openPanels: ["readout"] }));
  render(<UranianDialPanel natal={natal} quant={quant()} params={birth} loading={false} error="" />);
  await waitFor(() => expect(calculateChartNative).toHaveBeenCalled());
  fireEvent.click(screen.getByRole("button", { name: "模拟指针读数" }));
  expect(screen.getByText("轴 = 太阳 · 0.10°")).toBeInTheDocument();
  await act(async () => reject(new Error("计算失败")));
  expect(screen.getByText("量化盘计算失败：计算失败")).toHaveAttribute("role", "alert");
  fireEvent.click(screen.getByRole("button", { name: "模拟指针读数" }));
  expect(screen.getByText("轴 = 太阳 · 0.10°")).toBeInTheDocument();
});


it("切换盘式清除旧读数，新盘式仍可显示当前指针读数", async () => {
  calculateChartNative.mockImplementation(() => new Promise(() => {}));
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ showPicture: false, openPanels: ["readout"] }));
  render(<UranianDialPanel natal={natal} quant={quant()} params={birth} loading={false} error="" />);
  fireEvent.click(screen.getByRole("button", { name: "模拟指针读数" }));
  expect(screen.getByText("轴 = 太阳 · 0.10°")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("radio", { name: "模数盘" }));
  expect(screen.queryByText("轴 = 太阳 · 0.10°")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "模拟模数盘读数" }));
  expect(screen.getByText("轴 = 月亮 · 0.20°")).toBeInTheDocument();
});

it("部分虚星仍可用于盘面，并提示量化盘缺失数量", async () => {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ school: "classic", showPicture: false }));
  calculateChartNative.mockResolvedValue({ result: quant(tnp.slice(0, 7)) });
  render(<UranianDialPanel natal={natal} quant={quant()} params={birth} loading={false} error="" />);
  expect(await screen.findByText("量化盘虚星不完整（缺少 1 项）")).toHaveAttribute("role", "status");
  expect(screen.getByRole("button", { name: "模拟指针读数" })).toBeInTheDocument();
  expect(screen.queryByText(/量化盘计算失败/)).not.toBeInTheDocument();
});

it("叠盘人与行运的部分虚星分别提示缺项", async () => {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ school: "classic", showTransit: true, synastryPeople: ["cur"], showPicture: false }));
  calculateChartNative.mockImplementation(({ kind, name }) => Promise.resolve(kind === "astrology" ? natal :
    { result: quant(name === "量化盘" ? tnp : tnp.slice(0, 7)) }));
  render(<UranianDialPanel natal={natal} quant={quant()} params={birth} loading={false} error="" />);
  expect(await screen.findByText("行运虚星不完整（缺少 1 项）")).toHaveAttribute("role", "status");
  expect(await screen.findByText("当前盘（当前）虚星不完整（缺少 1 项）")).toHaveAttribute("role", "status");
});

it("戴维森盘部分星历失败时显示提示，保留可用结果", async () => {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ school: "classic", synastryPeople: ["cur"], showDavison: true, showPicture: false }));
  calculateChartNative.mockImplementation(({ kind, name, params }) => Promise.resolve(kind === "astrology" ? natal : { result: {
    ...quant(), ...(name === "量化盘" && params.davison ? { davison: { points: [{ id: "Sun", lon: 1 }], angles: {}, errors: [{ id: "Moon", msg: "ephemeris unavailable" }] } } : {}),
  } }));
  render(<UranianDialPanel natal={natal} quant={quant()} params={birth} loading={false} error="" />);
  expect(await screen.findByText("戴维森盘部分数据未返回（1 项）")).toHaveAttribute("role", "status");
  expect(screen.getByRole("button", { name: "模拟指针读数" }).getAttribute("data-rings")).toContain('"key":"davison"');
  expect(screen.queryByText(/戴维森计算失败/)).not.toBeInTheDocument();
});

it("戴维森整体失败时保留有效本命虚星，只对戴维森提示错误", async () => {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ school: "classic", synastryPeople: ["cur"], showDavison: true, showPicture: false }));
  calculateChartNative.mockImplementation(({ kind, name, params }) => Promise.resolve(kind === "astrology" ? natal : { result: {
    ...quant(), ...(name === "量化盘" && params.davison ? { davisonError: "伙伴资料无效" } : {}),
  } }));
  render(<UranianDialPanel natal={natal} quant={quant()} params={birth} loading={false} error="" />);
  expect(await screen.findByText("戴维森计算失败：伙伴资料无效")).toHaveAttribute("role", "alert");
  expect(screen.getByRole("button", { name: "模拟指针读数" }).getAttribute("data-rings")).toContain('"id":"Hades"');
  expect(screen.queryByText(/量化盘计算失败/)).not.toBeInTheDocument();
  expect(calculateChartNative.mock.calls.some(([request]) => request.name === "量化盘" && request.allowPartialDavison === true)).toBe(true);
});

it("叠盘人请求失败时，独立成功的戴维森盘仍能绘制", async () => {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ school: "classic", synastryPeople: ["cur"], showDavison: true, showPicture: false }));
  calculateChartNative.mockImplementation(({ kind, name, params }) => {
    if (name === "量化盘叠盘人") return Promise.reject(new Error("叠盘人失败"));
    return Promise.resolve(kind === "astrology" ? natal : { result: {
      ...quant(), ...(name === "量化盘" && params.davison ? { davison: { points: [{ id: "Sun", lon: 1 }], angles: {} } } : {}),
    } });
  });
  render(<UranianDialPanel natal={natal} quant={quant()} params={birth} loading={false} error="" />);
  expect(await screen.findByText("当前盘（当前）：叠盘人失败")).toHaveAttribute("role", "alert");
  await waitFor(() => expect(screen.getByRole("button", { name: "模拟指针读数" }).getAttribute("data-rings")).toContain('"key":"davison"'));
});

it("命盘库叠盘失败后仍以已读取的伙伴资料显示戴维森盘", async () => {
  const partner = { date: "2000-01-01", time: "00:00:00", zone: "+08:00", latitude: 40, longitude: 120 };
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ school: "classic", synastryPeople: ["lib:other"], showDavison: true, showPicture: false }));
  listLocal.mockResolvedValue([{ id: "other", name: "样本乙", recordType: "chart", chart: {} }]);
  getLocal.mockResolvedValue({ recordType: "chart", chart: { kind: "astrology", params: partner, result: {} } });
  calculateChartNative.mockImplementation(({ kind, name, params }) => {
    if (name === "量化盘叠盘人") return Promise.reject(new Error("叠盘人失败"));
    return Promise.resolve(kind === "astrology" ? natal : { result: {
      ...quant(), ...(name === "量化盘" && params.davison ? { davison: { points: [{ id: "Sun", lon: 1 }], angles: {} } } : {}),
    } });
  });
  render(<UranianDialPanel natal={natal} quant={quant()} params={birth} loading={false} error="" />);
  expect(await screen.findByText("样本乙：叠盘人失败")).toHaveAttribute("role", "alert");
  await waitFor(() => expect(screen.getByRole("button", { name: "模拟指针读数" }).getAttribute("data-rings")).toContain('"key":"davison"'));
});

it("戴维森结果无星位且无错误明细时提示没有返回位置", async () => {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ school: "classic", synastryPeople: ["cur"], showDavison: true, showPicture: false }));
  calculateChartNative.mockImplementation(({ kind, name, params }) => Promise.resolve(kind === "astrology" ? natal : { result: {
    ...quant(), ...(name === "量化盘" && params.davison ? { davison: { points: [], angles: {} } } : {}),
  } }));
  render(<UranianDialPanel natal={natal} quant={quant()} params={birth} loading={false} error="" />);
  expect(await screen.findByText("戴维森盘没有返回星体位置。")).toHaveAttribute("role", "status");
});
