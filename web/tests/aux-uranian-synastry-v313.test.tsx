import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { calculateChartNative, listLocal, getLocal } = vi.hoisted(() => ({
  calculateChartNative: vi.fn(), listLocal: vi.fn(), getLocal: vi.fn(),
}));
vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative, isTauri: () => false }));
vi.mock("../src/archive/repository", () => ({ archiveRepository: { listLocal, getLocal } }));
import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";
import { partnerFromChartParams } from "../src/platform/relative/relativeMobile";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 };
const natal = { params, result: { chart: { objects: [{ id: "Sun", lon: 10 }, { id: "Moon", lon: 30 },
  { id: "Asc", lon: 5 }, { id: "MC", lon: 90 }] } } };
const quant = { tnp: [], midpoints: [], declination: { decls: {}, parallel: [], contraParallel: [] } };
const partner = { date: "2000-01-01", time: "00:00:00", zone: "-04:00", latitude: 40, longitude: -170 };
const openPeople = () => {
  const trigger = screen.getByRole("button", { name: "合盘叠加" });
  if (trigger.getAttribute("aria-expanded") !== "true") fireEvent.click(trigger);
};
const addPerson = async (name: string) => {
  openPeople();
  fireEvent.click(await screen.findByRole("checkbox", { name }));
};
const clearPeople = () => fireEvent.click(screen.getByRole("button", { name: "清空叠盘人" }));
const titles = () => Array.from(screen.getByRole("img", { name: "量化折叠盘" }).querySelectorAll("title")).map(el => el.textContent || "");
const expectDisabledSwitch = (name: string) => {
  const control = screen.getByRole("switch", { name });
  expect(control).toHaveAttribute("aria-disabled", "true");
  const checked = control.getAttribute("aria-checked");
  fireEvent.click(control);
  expect(control).toHaveAttribute("aria-checked", checked);
};
beforeEach(() => {
  calculateChartNative.mockImplementation(({ kind }) => Promise.resolve(kind === "astrology"
    ? { result: { chart: { objects: [{ id: "Sun", lon: 10 }, { id: "Moon", lon: 30 }] } } }
    : { result: quant }));
});
afterEach(() => { cleanup(); localStorage.clear(); vi.resetAllMocks(); });

it("校验叠盘人的日期、区时和坐标，保留公元前纪年与经纬秒", () => {
  expect(partnerFromChartParams({ date:"0300-04-09", ad:-1, time:"06:20", zone:"+02:00", lat:"31n12:30", lon:"29e55:30" }))
    .toMatchObject({ date:"-0300-04-09", latitude:31+12/60+30/3600, longitude:29+55/60+30/3600 });
  for (const patch of [{ latitude:"oops" }, { longitude:"40n00" }, { date:"2000-02-31" }, { time:"27:30" }, { zone:"+15:00" }]) {
    expect(partnerFromChartParams({ ...partner, ...patch })).toBeNull();
  }
});

it("从命盘库加载真实对方，组合盘和戴维森分别成环并显示合盘接触", async () => {
  listLocal.mockResolvedValue([{ id: "person-b", name: "样本乙", recordType: "chart", chart: {} }]);
  getLocal.mockResolvedValue({ id: "person-b", name: "样本乙", recordType: "chart", chart: { kind: "astrology", params: partner, result: {} } });
  calculateChartNative.mockImplementation(({ kind, params: request }) => {
    if (request.davison) return Promise.resolve({ result: { ...quant, davison: { points: [{ id: "Sun", lon: 80 }], angles: { Asc: 15, MC: 90 } } } });
    return Promise.resolve(kind === "astrology" ? { result: { chart: { objects: [{ id: "Sun", lon: 20 }, { id: "Moon", lon: 40 }], angles: [] } } } : { result: quant });
  });
  render(<UranianDialPanel natal={natal} quant={quant} params={params} loading={false} error="" />);
  expectDisabledSwitch("组合盘");
  await addPerson("样本乙");
  await waitFor(() => expect(titles().some(s => s.includes("样本乙 · 太阳"))).toBe(true));
  fireEvent.click(screen.getByRole("switch", { name: "组合盘" }));
  fireEvent.click(screen.getByRole("switch", { name: "戴维森" }));
  await waitFor(() => expect(titles().some(s => s.includes("戴维森 · 太阳"))).toBe(true));
  expect(titles().some(s => s.includes("组合盘 · 太阳"))).toBe(true);
  expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ kind: "germany", params: expect.objectContaining({ davison: expect.objectContaining({ date: "2000-01-01", longitude: -170 }) }) }));
  fireEvent.click(screen.getByRole("tab", { name: "接触" }));
  expect(screen.getByText(/样本乙.*接触/)).toBeInTheDocument();
  expect(screen.getAllByText(/太阳.*←.*太阳/).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/太阳.*←.*太阳/).some(row => row.getAttribute("title")?.includes("太阳"))).toBe(true);
  clearPeople();
  expectDisabledSwitch("组合盘");
  expect(titles().some(s => /样本乙|组合盘|戴维森/.test(s))).toBe(false);
});

it("取消选择后迟到的盘不得重新出现，重复名称仍以档案 ID 区分", async () => {
  listLocal.mockResolvedValue([{ id: "one", name: "同名", recordType: "chart", chart: {} }, { id: "two", name: "同名", recordType: "chart", chart: {} }]);
  let finish!: (value: any) => void;
  getLocal.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  render(<UranianDialPanel natal={natal} quant={quant} params={params} loading={false} error="" />);
  await addPerson("同名");
  expect(screen.getByRole("checkbox", { name: "同名 ·2" })).toBeInTheDocument();
  await waitFor(() => expect(getLocal).toHaveBeenCalledWith("one"));
  clearPeople();
  await act(async () => finish({ recordType: "chart", chart: { params: partner } }));
  expect(calculateChartNative.mock.calls.filter(([request]) => request.name === "量化盘叠盘人" ||
    request.name === "量化盘叠盘人中点")).toHaveLength(0);
  expect(titles().some(s => s.includes("同名"))).toBe(false);
});

it("叠盘人加载完成前及加载失败时，组合盘和戴维森不能启用", async () => {
  listLocal.mockResolvedValue([{ id: "bad", name: "缺失档案", recordType: "chart", chart: {} }]);
  let rejectLoad!: (reason: Error) => void;
  getLocal.mockImplementation(() => new Promise((_resolve, reject) => { rejectLoad = reject; }));
  render(<UranianDialPanel natal={natal} quant={quant} params={params} loading={false} error="" />);
  await addPerson("缺失档案");
  await waitFor(() => expect(getLocal).toHaveBeenCalledWith("bad"));
  expectDisabledSwitch("组合盘");
  expectDisabledSwitch("戴维森");
  await act(async () => rejectLoad(new Error("档案读取失败")));
  expect(await screen.findByText("缺失档案：档案读取失败")).toHaveAttribute("role", "alert");
  expectDisabledSwitch("组合盘");
  expectDisabledSwitch("戴维森");
  clearPeople();
  await addPerson("当前盘");
  await waitFor(() => expect(screen.getByRole("switch", { name: "组合盘" })).not.toHaveAttribute("aria-disabled", "true"));
  expect(screen.getByRole("switch", { name: "戴维森" })).not.toHaveAttribute("aria-disabled", "true");
});

it("叠盘人可搜索、逐个移除并限制最多四人", async () => {
  const people = ["甲", "乙", "丙", "丁", "戊"].map((name, i) => ({
    id: String(i), name, recordType: "chart", chart: {},
  }));
  listLocal.mockResolvedValue(people);
  getLocal.mockResolvedValue({ recordType: "chart", chart: { params: partner } });
  calculateChartNative.mockImplementation(({ kind }) => Promise.resolve(kind === "astrology"
    ? { result: { chart: { objects: [{ id: "Sun", lon: 20 }] } } } : { result: quant }));
  render(<UranianDialPanel natal={natal} quant={quant} params={params} loading={false} error="" />);
  await waitFor(() => expect(listLocal).toHaveBeenCalled());
  openPeople();
  for (const name of ["甲", "乙", "丙", "丁"]) fireEvent.click(await screen.findByRole("checkbox", { name }));
  expect(screen.getByRole("checkbox", { name: "戊" })).toHaveAttribute("aria-disabled", "true");
  fireEvent.click(screen.getByRole("button", { name: "移除叠盘人乙" }));
  openPeople();
  expect(screen.getByRole("checkbox", { name: "戊" })).not.toHaveAttribute("aria-disabled", "true");
  fireEvent.change(screen.getByRole("searchbox", { name: "查找叠盘人" }), { target: { value: "戊" } });
  expect(screen.queryByRole("checkbox", { name: "甲" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox", { name: "戊" }));
  expect(screen.getByRole("button", { name: "移除叠盘人戊" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "清空叠盘人" }));
  expect(screen.queryByRole("button", { name: "移除叠盘人戊" })).not.toBeInTheDocument();
});
