import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const { calculateChartNative, invokeAstroPredictiveNative } = vi.hoisted(() => ({
  calculateChartNative: vi.fn(), invokeAstroPredictiveNative: vi.fn(),
}));
vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative, invokeUniversalBackendRpc: vi.fn(), isTauri: () => false,
}));
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative }));
vi.mock("../src/renderers/germany/uranian/UranianDial.jsx", () => ({
  default: ({ rings }: any) => <div aria-label="量化环">{rings.map((ring: any) => `${ring.label}:${ring.points[0]?.lon}`).join("|")}</div>,
}));

import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 };
const natal = { kind: "astrology", params, result: { chart: { objects: [{ id: "Sun", lon: 178 }], houses: [{ id: "House1", lon: 0 }] } } };
const quant = { tnp: [], midpoints: [], declination: { decls: {}, parallel: [], contraParallel: [] } };

afterEach(() => { cleanup(); localStorage.clear(); vi.resetAllMocks(); vi.useRealTimers(); });

it("未选时刻或清空时回到本命时区的此刻，并展示实际叠盘时刻", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-04T00:42:00Z"));
  calculateChartNative.mockImplementation(({ kind }) => Promise.resolve(kind === "astrology"
    ? { result: { chart: { objects: [{ id: "Sun", lon: 45 }] } } }
    : { result: { tnp: [] } }));
  invokeAstroPredictiveNative.mockResolvedValue({ methods: [{ method: "secondary", progressedDate: { date: "1990-02-07" }, positions: [{ id: "Sun", lon: 46 }] }] });
  render(<UranianDialPanel natal={natal} quant={quant} params={params} loading={false} error="" />);

  expect(screen.getByText(/出生 1990-01-01 12:00/)).toBeVisible();
  expect(screen.getByText(/弧 0\.0° → 约 0\.0 岁（均日弧）/)).toBeVisible();
  fireEvent.click(screen.getByRole("switch", { name: "行运" }));
  fireEvent.click(screen.getByRole("switch", { name: "次限推运" }));
  expect(screen.getByRole("button", { name: "行运时刻" })).toHaveTextContent("此刻");
  expect(screen.getByRole("button", { name: "推运目标时刻" })).toHaveTextContent("此刻");
  await waitFor(() => expect(screen.getByLabelText("量化环")).toHaveTextContent("行运:45|次限推运:46"));
  expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ date: "2026-11-04", time: "08:42:00" }) }));
  expect(invokeAstroPredictiveNative).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({
    params: expect.objectContaining({ targetDate: "2026-11-04", targetTime: "08:42:00" }),
  }));
  expect(screen.getByText(/推至 此刻 2026-11-04 08:42 · 推运日 1990-02-07/)).toBeVisible();

  fireEvent.doubleClick(screen.getByRole("button", { name: "行运时刻" }));
  fireEvent.change(screen.getByLabelText("行运时刻快捷时间"), { target: { value: "20240102123400" } });
  fireEvent.doubleClick(screen.getByRole("button", { name: "推运目标时刻" }));
  fireEvent.change(screen.getByLabelText("推运目标时刻快捷时间"), { target: { value: "20240102030400" } });
  await waitFor(() => expect(invokeAstroPredictiveNative).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({
    params: expect.objectContaining({ targetDate: "2024-01-02", targetTime: "03:04:00" }),
  })));
  act(() => vi.setSystemTime(new Date("2026-11-04T01:12:00Z")));
  fireEvent.click(screen.getByRole("button", { name: "行运时刻恢复此刻" }));
  fireEvent.click(screen.getByRole("button", { name: "推运目标时刻恢复此刻" }));
  await waitFor(() => expect(invokeAstroPredictiveNative).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({
    params: expect.objectContaining({ targetDate: "2026-11-04", targetTime: "09:12:00" }),
  })));
  expect(calculateChartNative.mock.calls.slice(-2).every(([request]) => request.params.date === "2026-11-04" && request.params.time === "09:12:00")).toBe(true);
  await waitFor(() => expect(screen.getByLabelText("量化环")).toHaveTextContent("行运:45|次限推运:46"));
  expect(screen.getByText(/推至 此刻 2026-11-04 09:12 · 推运日 1990-02-07/)).toBeVisible();
});
