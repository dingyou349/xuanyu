import React from "react";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { calculateChartNative, listLocal } = vi.hoisted(() => ({ calculateChartNative: vi.fn(), listLocal: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative, isTauri: () => false }));
vi.mock("../src/archive/repository", () => ({ archiveRepository: { listLocal, getLocal: vi.fn() } }));
import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";

const birth = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 };
const natal = { params: birth, result: { chart: { objects: [{ id: "Sun", lon: 10 }] } } };
const quant = { midpoints: [], tnp: [{ id: "Hades", lon: 25 }],
  declination: { decls: {}, parallel: [], contraParallel: [] } };
const titles = () => Array.from(screen.getByRole("img", { name: "量化折叠盘" }).querySelectorAll("title"))
  .map(node => node.textContent || "");

beforeEach(() => {
  listLocal.mockResolvedValue([]);
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({
    synastryPeople: ["cur"], showComposite: true, showPicture: false,
  }));
});
afterEach(() => { cleanup(); localStorage.clear(); vi.resetAllMocks(); });

it("当前盘叠加独立起盘，主量化请求失败时仍显示本命和已成功的叠盘", async () => {
  calculateChartNative.mockImplementation(({ name }) => {
    if (name === "量化盘") return Promise.reject(new Error("主量化请求失败"));
    if (name === "量化盘叠盘人") return Promise.resolve({ result: { chart: { objects: [{ id: "Sun", lon: 20 }] } } });
    return Promise.resolve({ result: quant });
  });
  render(<UranianDialPanel natal={natal} quant={quant} params={birth} loading={false} error="" />);
  expect(await screen.findByText("量化盘计算失败：主量化请求失败")).toHaveAttribute("role", "alert");
  await waitFor(() => expect(titles().some(title => title.includes("当前盘（当前） · 太阳"))).toBe(true));
  expect(titles().some(title => title.includes("本命 · 太阳"))).toBe(true);
  expect(titles().some(title => title.includes("组合盘 · 太阳"))).toBe(true);
  expect(titles().some(title => title.includes("本命 · 哈迪斯"))).toBe(false);
});

it("更换本命参数后，迟到的旧当前盘叠加结果不能覆盖新环", async () => {
  const pending: Array<{ name: string; date: string; resolve: (value: any) => void }> = [];
  calculateChartNative.mockImplementation(({ name, params }) => name === "量化盘"
    ? Promise.resolve({ result: quant })
    : new Promise(resolve => pending.push({ name, date: params.date, resolve })));
  const view = render(<UranianDialPanel natal={natal} quant={quant} params={birth} loading={false} error="" />);
  await waitFor(() => expect(pending.filter(request => request.date === birth.date)).toHaveLength(2));
  const nextBirth = { ...birth, date: "1991-01-01" };
  view.rerender(<UranianDialPanel natal={natal} quant={quant} params={nextBirth} loading={false} error="" />);
  await waitFor(() => expect(pending.filter(request => request.date === nextBirth.date)).toHaveLength(2));
  await act(async () => {
    for (const request of pending.filter(item => item.date === nextBirth.date)) request.resolve(request.name === "量化盘叠盘人"
      ? { result: { chart: { objects: [{ id: "Moon", lon: 40 }] } } } : { result: quant });
  });
  expect(titles().some(title => title.includes("当前盘（当前） · 月亮"))).toBe(true);
  await act(async () => {
    for (const request of pending.filter(item => item.date === birth.date)) request.resolve(request.name === "量化盘叠盘人"
      ? { result: { chart: { objects: [{ id: "Sun", lon: 20 }] } } } : { result: quant });
  });
  expect(titles().some(title => title.includes("当前盘（当前） · 月亮"))).toBe(true);
  expect(titles().some(title => title.includes("当前盘（当前） · 太阳"))).toBe(false);
});
