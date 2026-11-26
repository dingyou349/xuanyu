import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => false,
  invokeUniversalBackendRpc: vi.fn(),
}));
import { invokeUniversalBackendRpc } from "../src/platform/tauriBridge";
import { SynastryBoard } from "../src/renderers/SynastryBoard";

const chart = { params: { date: "1990-01-01", time: "12:00", zone: "+08:00", latitude: 26, longitude: 119,
  options: { secondDate: "1987-03-15", secondTime: "12:00", secondZone: "+08:00", secondLatitude: 26, secondLongitude: 119 } },
  result: { inner: { chart: { objects: [{ id: "Sun", lon: 1 }] } }, outer: { chart: { objects: [{ id: "Sun", lon: 2 }] } } } } as any;
const scored = (score: number) => ({ ResultCode: 0, Result: { score, highlights: [{ a: "Mars", b: "Saturn", aspect: 120, orb: 0.1579, impact: 3.921 }], challenges: [], aspects: [] } });
afterEach(() => { cleanup(); vi.resetAllMocks(); vi.unstubAllGlobals(); });

it("关系量化呈现参考端的分数与权重表，重新计算使用新结果", async () => {
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValueOnce(scored(82.5)).mockResolvedValueOnce(scored(83));
  render(<SynastryBoard chart={chart} variant="scoring" />);
  expect(await screen.findByText("82.5")).toBeVisible();
  expect(screen.getByText("0.158")).toBeVisible();
  expect(screen.getByText("3.92")).toBeVisible();
  expect(screen.getByRole("region", { name: "关系量化" }).querySelectorAll(".relative-score-card")).toHaveLength(4);
  expect(screen.getByRole("table", { name: "顺畅连接权重明细" }).querySelector('[title="火"]')).toBeInTheDocument();
  expect(screen.queryByText(/双盘交叉相位|六维量化模型/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "重新计算" }));
  await waitFor(() => expect(screen.getByText("83")).toBeVisible());
  expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(2);
});

it("切换第二人时不展示先前分数或迟到的旧结果", async () => {
  let finish!: (value: any) => void;
  vi.mocked(invokeUniversalBackendRpc).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockRejectedValueOnce(new Error("计算失败"));
  const view = render(<SynastryBoard chart={chart} variant="scoring" />);
  await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(1));
  view.rerender(<SynastryBoard chart={{ ...chart, params: { ...chart.params, options: { ...chart.params.options, secondDate: "1988-03-15" } } }} variant="scoring" />);
  expect(await screen.findByRole("alert")).toHaveTextContent("计算失败");
  await act(async () => finish(scored(82.5)));
  expect(screen.queryByText("82.5")).toBeNull();
});

it("手机优先显示分数，权重表由判读抽屉打开并使用同一份结果", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValueOnce(scored(82.5));
  render(<SynastryBoard chart={chart} variant="scoring" />);
  expect(await screen.findByText("82.5")).toBeVisible();
  expect(screen.queryByRole("table", { name: "顺畅连接权重明细" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "关系量化判读" }));
  const details = screen.getByRole("dialog", { name: "关系量化判读" });
  expect(within(details).getByRole("table", { name: "顺畅连接权重明细" })).toHaveTextContent("3.92");
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  expect(screen.getByText("82.5")).toBeVisible();
  expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(1);
});
