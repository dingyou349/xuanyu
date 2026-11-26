import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => false,
  calculateChartNative: vi.fn(),
}));
vi.mock("../src/renderers/AstroWheel", () => ({ AstroWheel: ({ chartData }: any) =>
  <div aria-label="派生单盘轮盘">{chartData.result.chart.objects[0].lon}</div> }));
vi.mock("../src/renderers/AstroInfoDeck", () => ({ AstroInfoDeck: ({ chartData, persistNatalSnapshot, referenceTabsOnly }: any) =>
  <div aria-label="派生单盘信息">{chartData.result.chart.objects[0].lon}/{String(persistNatalSnapshot)}/{String(referenceTabsOnly)}</div> }));

import { calculateChartNative } from "../src/platform/tauriBridge";
import { SynastryBoard } from "../src/renderers/SynastryBoard";
import { RelativeDerivedSinglePanels } from "../src/renderers/relative/RelativeDerivedSinglePanels";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119,
  hsys: 1, zodiacal: 0, options: { secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00",
    secondLatitude: 26, secondLongitude: 119, orbs: { Sun: 6 } } };
const chart = { params, result: {
  inner: { params: { birth: "1990-01-01 12:00:00" }, chart: { objects: [{ id: "Sun", lon: 10 }], houses: [{ id: "House1", lon: 20 }] } },
  outer: { params: { birth: "1987-03-15 12:00:00" }, chart: { objects: [{ id: "Sun", lon: 30 }], houses: [{ id: "House1", lon: 40 }] } },
} } as any;
const response = (lon: number) => ({ result: { chart: {
  objects: [{ id: "Sun", lon }], houses: [{ id: "House1", lon: 20 }],
} } });
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe("时空中点和马克斯单盘", () => {
  it("时空中点请求完整占星盘，并以同一结果渲染轮盘与信息", async () => {
    vi.mocked(calculateChartNative).mockResolvedValueOnce(response(135) as any);
    render(<SynastryBoard chart={chart} variant="midpoint" />);
    expect(await screen.findByLabelText("派生单盘轮盘")).toHaveTextContent("135");
    expect(screen.getByLabelText("派生单盘信息")).toHaveTextContent("135/false/true");
    expect(screen.queryByText(/双盘交叉相位|盘内星位（黄经）/)).toBeNull();
    expect(vi.mocked(calculateChartNative).mock.calls[0][0]).toMatchObject({
      fullAstrology: true, chartDefaults: "relative", params: {
        date: "1988-08-08", time: "00:00:00", hsys: 1,
      },
    });
    expect(vi.mocked(calculateChartNative).mock.calls[0][0].params).toHaveProperty("orbs", { Sun: 6 });
  });

  it("马克斯盘重新计算两张双重中点盘，不把原始合盘结果当作马克斯盘", async () => {
    vi.mocked(calculateChartNative).mockResolvedValueOnce(response(11) as any).mockResolvedValueOnce(response(22) as any);
    render(<SynastryBoard chart={chart} variant="marks" />);
    expect(await screen.findByLabelText("派生单盘轮盘")).toHaveTextContent("11");
    expect(screen.getByLabelText("派生单盘信息")).toHaveTextContent("11/false/true");
    expect(vi.mocked(calculateChartNative)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(calculateChartNative).mock.calls[0][0]).toMatchObject({ fullAstrology: true, chartDefaults: "relative",
      params: { date: "1989-04-20", time: "18:00:00", hsys: 1 } });
    fireEvent.click(screen.getByRole("radio", { name: "星盘B" }));
    expect(screen.getByLabelText("派生单盘轮盘")).toHaveTextContent("22");
    expect(screen.getByLabelText("派生单盘信息")).toHaveTextContent("22/false/true");
    expect(screen.queryByText(/双盘交叉相位/)).toBeNull();
  });

  it("跨公元前后的中点与马克斯盘按派生日期起盘，不继承出生盘的纪元", async () => {
    const crossed = { params: { ...params, date: "-0044-03-15", time: "12:00:00", zone: "+00:00", ad: -1,
      options: { ...params.options, secondDate: "2000-03-15", secondTime: "12:00:00", secondZone: "+00:00", secondAd: 1 } } };
    vi.mocked(calculateChartNative).mockResolvedValue(response(135) as any);
    const view = render(<RelativeDerivedSinglePanels chart={crossed} mode="timespace" />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(1));
    expect(vi.mocked(calculateChartNative).mock.calls[0][0].params).toMatchObject({ date: "0978-09-08", ad: 1 });
    view.unmount();
    vi.mocked(calculateChartNative).mockClear();
    render(<RelativeDerivedSinglePanels chart={crossed} mode="marks" />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(2));
    expect(vi.mocked(calculateChartNative).mock.calls[0][0].params).toMatchObject({ date: "0467-12-11", ad: 1 });
    expect(vi.mocked(calculateChartNative).mock.calls[1][0].params).toMatchObject({ date: "1489-06-05", ad: 1 });
  });

  it("重算同一对资料时显示加载状态，失败不会保留旧盘", async () => {
    let reject!: (error: Error) => void;
    vi.mocked(calculateChartNative).mockResolvedValueOnce(response(135) as any)
      .mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }));
    const view = render(<RelativeDerivedSinglePanels chart={chart} mode="timespace" recalculateNonce={0} />);
    expect(await screen.findByLabelText("派生单盘轮盘")).toHaveTextContent("135");
    view.rerender(<RelativeDerivedSinglePanels chart={chart} mode="timespace" recalculateNonce={1} />);
    expect(screen.getByRole("status")).toHaveTextContent("正在计算时空中点盘");
    expect(screen.queryByLabelText("派生单盘轮盘")).toBeNull();
    await act(async () => reject(new Error("服务不可用")));
    expect(await screen.findByRole("alert")).toHaveTextContent("服务不可用");
    expect(screen.queryByLabelText("派生单盘轮盘")).toBeNull();
  });

  it("换人后旧请求迟到也不能显示旧的中点盘", async () => {
    let finish!: (value: any) => void;
    vi.mocked(calculateChartNative).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockRejectedValueOnce(new Error("计算失败"));
    const view = render(<SynastryBoard chart={chart} variant="midpoint" />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(1));
    view.rerender(<SynastryBoard chart={{ ...chart, params: { ...params, options: { ...params.options, secondDate: "1988-03-15" } } }} variant="midpoint" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("计算失败");
    await act(async () => finish(response(135)));
    expect(screen.queryByLabelText("派生单盘轮盘")).toBeNull();
  });
});
