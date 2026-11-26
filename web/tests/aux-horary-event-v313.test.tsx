import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { calculateChartNative } = vi.hoisted(() => ({ calculateChartNative: vi.fn() }));
vi.mock("../src/platform/tauriBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()),
  calculateChartNative,
}));
vi.mock("../src/renderers/horary/HoraryPanel", () => ({
  HoraryPanel: ({ dateStr, chart, onSchoolChange, timeLocationControls, wheel }: any) => <>
    {timeLocationControls}
    {wheel}
    <button onClick={() => onSchoolChange?.("hellenistic")}>选希腊化流派</button>
    {chart ? <div>卜卦结果 {dateStr} {chart.result.marker}</div> : null}
  </>,
}));

import { AuxiliaryChartBoard } from "../src/renderers/AuxiliaryChartBoard";

const birthChart = {
  kind: "astrology",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26.0666667, longitude: 119.3166667, hsys: 1, gender: "male" },
  result: { chart: { objects: [{ id: "Sun" }], houses: [] } },
} as any;
const quickTime = (digits: string) => {
  fireEvent.doubleClick(screen.getByRole("button", { name: "卜卦时间" }));
  fireEvent.change(screen.getByLabelText("卜卦快捷时间"), { target: { value: digits } });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-03T13:24:05Z"));
  calculateChartNative.mockReset();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("卜卦以当前时刻和所选地点重新起盘，而不是判读出生盘", async () => {
  calculateChartNative.mockResolvedValue({ result: { marker: "当下" } });
  render(<AuxiliaryChartBoard chart={birthChart} variant="horary" />);
  await waitFor(() => expect(calculateChartNative).toHaveBeenCalled());
  expect(calculateChartNative.mock.calls[0][0]).toMatchObject({
    kind: "astrology", fullAstrology: true,
    params: { date: "2026-11-03", time: "21:24:05", zone: "+08:00", latitude: 26.0666667, longitude: 119.3166667,
      hsys: 2, termsVariant: 2, triplicity: "Ptolemaic", lotReversal: 0 },
  });
  expect(await screen.findByText("卜卦结果 2026-11-03 当下")).toBeTruthy();
});

it("切换判读流派时用对应宫制和尊贵规则重新排盘", async () => {
  calculateChartNative.mockResolvedValue({ result: { marker: "已计算" } });
  render(<AuxiliaryChartBoard chart={birthChart} variant="horary" />);
  await screen.findByText("卜卦结果 2026-11-03 已计算");
  fireEvent.click(screen.getByRole("button", { name: "选希腊化流派" }));
  await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(2));
  const params = calculateChartNative.mock.calls[1][0].params;
  expect(params).toMatchObject({ hsys: 0 });
  // 希腊化的三个值与排盘默认值相同，参照请求口径省略，而非继续沿用上一流派的非默认值。
  expect(params).not.toHaveProperty("termsVariant");
  expect(params).not.toHaveProperty("triplicity");
  expect(params).not.toHaveProperty("lotReversal");
});

it("修改时地重算时，失败或迟到的旧结果不会被当成新卦盘", async () => {
  let finishOld!: (value: any) => void;
  calculateChartNative.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }))
    .mockRejectedValueOnce(new Error("服务不可用"));
  render(<AuxiliaryChartBoard chart={birthChart} variant="horary" />);
  await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(1));
  fireEvent.change(screen.getByLabelText("卜卦纬度"), { target: { value: "30.5" } });
  fireEvent.change(screen.getByLabelText("卜卦经度"), { target: { value: "120.5" } });
  quickTime("20250102093000");
  await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(2));
  expect(calculateChartNative.mock.calls[1][0].params).toMatchObject({ date: "2025-01-02", time: "09:30:00", latitude: "30.5", longitude: "120.5" });
  expect(await screen.findByRole("alert")).toHaveTextContent("服务不可用");
  await act(async () => finishOld({ result: { marker: "过期" } }));
  expect(screen.queryByText(/卜卦结果/)).toBeNull();
});

it("切换辅盘后返回时保留卦盘的时地与结果，不自动重新起盘", async () => {
  calculateChartNative.mockResolvedValue({ result: { marker: "已计算" } });
  const view = render(<AuxiliaryChartBoard chart={birthChart} variant="horary" />);
  await screen.findByText("卜卦结果 2026-11-03 已计算");
  quickTime("20250102212405");
  await screen.findByText("卜卦结果 2025-01-02 已计算");
  const calls = calculateChartNative.mock.calls.filter(([arg]) => arg.name === "卜卦盘").length;
  view.rerender(<AuxiliaryChartBoard chart={birthChart} variant="twelve" />);
  await waitFor(() => expect(screen.getByLabelText("卜卦时间与地点")).not.toBeVisible());
  view.rerender(<AuxiliaryChartBoard chart={birthChart} variant="horary" />);
  expect(await screen.findByText("卜卦结果 2025-01-02 已计算")).toBeVisible();
  expect(screen.getByRole("button", { name: "卜卦时间" })).toHaveTextContent("2025-01-02 21:24:05");
  expect(calculateChartNative.mock.calls.filter(([arg]) => arg.name === "卜卦盘")).toHaveLength(calls);
});
