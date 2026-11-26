import { chooseSelectOption } from "./helpers/select";
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = vi.hoisted(() => ({ pc: vi.fn(), rpc: vi.fn() }));
vi.mock("../src/platform/tauriBridge", async importOriginal => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()),
  pcOperation: api.pc, invokeUniversalBackendRpc: api.rpc, isTauri: () => false,
}));
vi.mock("../src/renderers/AstroWheel", () => ({ AstroWheel: () => <div aria-label="组合盘轮盘" /> }));
vi.mock("../src/renderers/AstroInfoDeck", () => ({ AstroInfoDeck: () => null }));

import { SynastryBoard } from "../src/renderers/SynastryBoard";
import { RelativeComparePanel } from "../src/renderers/relative/RelativeComparePanel";
import { partnersFromChartParams } from "../src/platform/relative/relativeMobile";

const body = (lon: number) => ({ chart: { objects: [{ id: "Sun", lon }, { id: "Moon", lon: lon + 20 }],
  houses: [{ id: "House1", lon: 30 }] } });
const raw = (lon: number) => ({ inner: body(lon), outer: body(60),
  inToOutAsp: [{ id: "Sun", objects: [] }], outToInAsp: [{ id: "Sun", objects: [] }],
  inToOutAnti: [], outToInAnti: [], inToOutCAnti: [], outToInCAnti: [], inToOutMidpoint: {}, outToInMidpoint: {} });
const chart = { kind: "synastry", params: {
  date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119,
  hsys: 1, zodiacal: 0, westNodeType: "true", termsVariant: 1,
  options: { secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00", secondLatitude: 26, secondLongitude: 119 },
}, result: { inner: body(40), outer: body(60) } } as any;

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); vi.clearAllMocks();
  api.pc.mockResolvedValue({ response: { ResultCode: 0, Result: body(40) } });
  api.rpc.mockImplementation(async (_endpoint, req) => ({ ResultCode: 0, Result: req.method === "relative_compare" ? raw(42) : { score: 71, aspects: [], highlights: [], challenges: [] } }));
});
afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); });

it("比较盘取原版比较数据并沿用侧栏口径，关系量化仍走独立评分", async () => {
  const view = render(<SynastryBoard chart={chart} variant="composite" />);
  await screen.findByLabelText("组合盘轮盘");
  chooseSelectOption("合盘宫制", "Placidus");
  chooseSelectOption("合盘黄道", "恒星黄道 · fagan bradley");
  view.rerender(<SynastryBoard chart={chart} variant="synastry" />);
  await waitFor(() => expect(api.rpc).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({
    method: "relative_compare", params: expect.objectContaining({ hsys: 3, zodiacal: 1, siderealAyanamsa: "fagan_bradley", westNodeType: "true", termsVariant: 1,
      inner: expect.objectContaining({ date: "1990/01/01" }), outer: expect.objectContaining({ date: "1987/03/15" }) }),
  })));
  expect(await screen.findByRole("img", { name: /比较盘/ })).toBeInTheDocument();
  view.rerender(<SynastryBoard chart={chart} variant="scoring" />);
  await waitFor(() => expect(api.rpc).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({
    method: "relative_score_auto", params: expect.objectContaining({ hsys: 3, zodiacal: 1 }),
  })));
  expect(await screen.findByText("71")).toBeVisible();
});

it("选项改变时不展示过时的比较盘或迟到结果", async () => {
  let finish!: (value: unknown) => void;
  api.rpc.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce({ ResultCode: 0, Result: raw(80) });
  const view = render(<RelativeComparePanel chart={chart} referenceLayout />);
  await waitFor(() => expect(api.rpc).toHaveBeenCalledTimes(1));
  view.rerender(<RelativeComparePanel chart={{ ...chart, params: { ...chart.params, zodiacal: 1, siderealAyanamsa: "fagan_bradley" } }} referenceLayout />);
  const wheel = await screen.findByRole("img", { name: /比较盘/ });
  expect(wheel.querySelector('[data-body="Sun"][data-longitude="80.000000"]')).toBeTruthy();
  await act(async () => finish({ ResultCode: 0, Result: raw(20) }));
  expect(wheel.querySelector('[data-body="Sun"][data-longitude="80.000000"]')).toBeTruthy();
  expect(wheel.querySelector('[data-body="Sun"][data-longitude="20.000000"]')).toBeNull();
});

it("独立纪元与带负号的出生日期都保留公元前年份", () => {
  const pair = partnersFromChartParams({ ...chart.params, date: "0044-03-15", ad: -1,
    options: { ...chart.params.options, secondDate: "0030-01-05", secondAd: -1 } });
  expect(pair?.a.date).toBe("-0044-03-15");
  expect(pair?.b.date).toBe("-0030-01-05");
});
