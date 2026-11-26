import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { calculateChartNative, listLocal } = vi.hoisted(() => ({ calculateChartNative: vi.fn(), listLocal: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative, isTauri: () => false }));
vi.mock("../src/archive/repository", () => ({ archiveRepository: { listLocal, getLocal: vi.fn() } }));

import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 };
const natal = { params, result: { chart: { objects: [{ id: "Sun", lon: 10 }, { id: "Moon", lon: 30 }] } } };
const quant = { midpoints: [], aspects: {}, tnp: [{ id: "Hades", lon: 25 }],
  houseFrames: { eastPoint: 10, vertex: 30 }, declination: { decls: {}, parallel: [], contraParallel: [] } };
const titles = () => Array.from(screen.getByRole("img", { name: "量化折叠盘" }).querySelectorAll("title"))
  .map(item => item.textContent || "");

beforeEach(() => {
  listLocal.mockResolvedValue([]);
  calculateChartNative.mockImplementation(({ kind }) => Promise.resolve(kind === "astrology" ? natal : { result: quant }));
});
afterEach(() => { cleanup(); localStorage.clear(); vi.resetAllMocks(); });

it("当前人及其组合盘只含叠盘允许的点，本命侧仍可使用东点和宿命点", async () => {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({
    showEastPoint: true, showVertex: true, showComposite: true, showPicture: false,
    synastryPeople: ["cur"], activeRightTab: "contact", openPanels: ["contact"],
  }));
  render(<UranianDialPanel natal={natal} quant={quant} params={params} loading={false} error="" />);
  await screen.findByText(/^东点 ← 太阳/);

  for (const label of ["东点", "宿命点"]) {
    expect(titles().some(title => title.includes(`本命 · ${label}`))).toBe(true);
    expect(titles().some(title => title.includes(`当前盘（当前） · ${label}`))).toBe(false);
    expect(titles().some(title => title.includes(`组合盘 · ${label}`))).toBe(false);
  }
  for (const ring of ["当前盘（当前）", "组合盘"]) {
    expect(titles().some(title => title.includes(`${ring} · 太阳`))).toBe(true);
    expect(titles().some(title => title.includes(`${ring} · 哈迪斯`))).toBe(true);
    expect(titles().some(title => title.includes(`${ring} · 白羊点`))).toBe(false);
  }
  expect(screen.getByText(/^东点 ← 太阳/)).toBeInTheDocument();
  expect(screen.getByText(/^宿命点 ← 月亮/)).toBeInTheDocument();
  expect(screen.queryByText(/← 东点/)).not.toBeInTheDocument();
  expect(screen.queryByText(/← 宿命点/)).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("switch", { name: "TNP 虚星" }));
  expect(titles().some(title => title.includes("哈迪斯"))).toBe(false);
});
