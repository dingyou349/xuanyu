import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const { calculateChartNative } = vi.hoisted(() => ({ calculateChartNative: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative, invokeUniversalBackendRpc: vi.fn(), isTauri: () => false }));
vi.mock("../src/renderers/astro/AstroWheel", () => ({ AstroWheel: () => null }));

import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";
import { AuxiliaryMidpointPanel } from "../src/renderers/auxiliary/AuxiliaryMidpointPanel";
import { saveUranianDisplay } from "../src/ai/original/astro/UranianDialStyle";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";

afterEach(() => { cleanup(); localStorage.clear(); vi.resetAllMocks(); });

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 };
const natal = { result: { chart: { objects: [{ id: "Sun", lon: 1 }, { id: "Moon", lon: 30 }], houses: [{ id: "House1", lon: 12 }] } } };
const quant = { midpoints: [], aspects: {}, tnp: [{ id: "Cupido", lon: 42 }],
  houseFrames: { eastPoint: 12, vertex: 30 },
  declination: { decls: { Sun: 10, Moon: 10.5 }, parallel: [{ a: "Sun", b: "Moon", decA: 10, decB: 10.5, delta: 0.5 }], contraParallel: [] } };

it("出生资料缺失时提示而不请求，补齐后可计算", async () => {
  calculateChartNative.mockResolvedValue({ result: quant });
  const { rerender } = render(<UranianDialPanel natal={null} quant={null} params={{}} loading={false} error="" />);
  expect(screen.getByText(/没有可用的本命星体位置/)).toBeInTheDocument();
  expect(screen.getByText(/请先补全出生日期、时间、时区和经纬度/)).toBeInTheDocument();
  expect(calculateChartNative).not.toHaveBeenCalled();

  rerender(<UranianDialPanel natal={natal} quant={null} params={params} loading={false} error="" />);
  await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ kind: "germany", fullGermany: true })));
  await waitFor(() => expect(screen.queryByText(/请先补全出生日期/)).not.toBeInTheDocument());
});

it("量化盘用后端结果判断赤纬边界，并在选项变动时丢弃旧响应", async () => {
  const pending: Array<{ params: any; resolve: (value: any) => void }> = [];
  calculateChartNative.mockImplementation(({ params: request }) => new Promise(resolve => pending.push({ params: request, resolve })));
  render(<UranianDialPanel natal={natal} quant={quant} params={params} loading={false} error="" />);
  fireEvent.click(screen.getByRole("tab", { name: "接触" }));
  await waitFor(() => expect(pending).toHaveLength(1));
  await act(async () => pending[0].resolve({ result: quant }));
  expect(screen.getByText(/太阳 ∥ 月亮/)).toBeInTheDocument();
  fireEvent.change(screen.getByRole("slider", { name: "容许度" }), { target: { value: "0.5" } });
  await waitFor(() => expect(pending.length).toBe(2));
  expect(pending[1].params).toMatchObject({ school: "classic", orb: 0.5, personalOrb: 1, declination: true });
  expect(screen.queryByText(/太阳 ∥ 月亮/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("switch", { name: "严格因子集 剔黑月/紫气" }));
  await waitFor(() => expect(pending.length).toBe(3));
  expect(pending[2].params).toMatchObject({ strictFactors: true, orb: 0.5 });
  await act(async () => pending[2].resolve({ result: { ...quant,
    declination: { decls: { Sun: 10, Moon: 10.5 }, parallel: [], contraParallel: [] } } }));
  expect(screen.queryByText(/太阳 ∥ 月亮/)).not.toBeInTheDocument();
  expect(screen.getByText("容许度内暂无平行。")).toBeInTheDocument();
  await act(async () => pending[1].resolve({ result: quant }));
  expect(screen.queryByText(/太阳 ∥ 月亮/)).not.toBeInTheDocument();
});

it("行星中点页重用保存的流派、容许度和严格因子选项", async () => {
  resetStudioPreferencesForTest({ auxiliary: { mode: "pro", pinned: true } });
  saveUranianDisplay({ school: "cosmo", orb: 2, orbPersonal: 3, strictFactors: true });
  calculateChartNative.mockImplementation(async ({ kind }) => kind === "germany"
    ? { result: { midpoints: [{ idA: "Sun", idB: "Moon", lon: 2, sign: "Aries", signlon: 2 }], aspects: {}, tnp: [] } }
    : natal);
  render(<AuxiliaryMidpointPanel natal={natal} quant={quant} params={params} natalLoading={false} natalError="" />);
  await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
    kind: "germany", fullGermany: true,
    params: expect.objectContaining({ school: "cosmo", orb: 2, personalOrb: 3, strictFactors: true }),
  })));
  expect(await screen.findByText("白羊")).toBeInTheDocument();
});
