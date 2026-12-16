import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = vi.hoisted(() => ({
  mode: "composite" as "composite" | "influence" | "midpoint",
  pc: vi.fn(),
  chart: vi.fn(),
}));

vi.mock("../src/platform/tauriBridge", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/platform/tauriBridge")>();
  return {
    ...actual,
    isTauri: () => (api.mode === "midpoint" ? false : actual.isTauri()),
    pcOperation: (...args: unknown[]) => (api.mode === "influence" ? api.pc(...args) : actual.pcOperation(...(args as [any]))),
    calculateChartNative: (...args: unknown[]) => (api.mode === "midpoint" ? api.chart(...args) : actual.calculateChartNative(...(args as [any]))),
  };
});

vi.mock("../src/renderers/astro/AstroWheel", () => ({
  AstroWheel: ({ chartData, settings }: any) => {
    if (api.mode === "influence") {
      return (
        <div aria-label="影响盘轮盘" data-wheel-style={settings.wheelStyle}>
          {chartData.result.chart.objects[0].lon}/{chartData.result.chart.houses[0].lon}
        </div>
      );
    }
    if (api.mode === "midpoint") {
      return <div aria-label="派生单盘轮盘">{chartData.result.chart.objects[0].lon}</div>;
    }
    return <div aria-label="组合轮盘">{chartData.result.chart.objects[0].lon}</div>;
  },
}));

vi.mock("../src/renderers/astro/AstroInfoDeck", () => ({
  AstroInfoDeck: ({ chartData, persistNatalSnapshot, referenceTabsOnly }: any) => {
    if (api.mode === "influence") {
      return <div aria-label="影响盘信息">{chartData.result.chart.objects[0].lon}/{String(persistNatalSnapshot)}</div>;
    }
    if (api.mode === "midpoint") {
      return <div aria-label="派生单盘信息">{chartData.result.chart.objects[0].lon}/{String(persistNatalSnapshot)}/{String(referenceTabsOnly)}</div>;
    }
    return <div aria-label="组合信息">{chartData.result.chart.objects[0].lon}/{String(persistNatalSnapshot)}</div>;
  },
}));

vi.mock("../src/renderers/relative/RelativeComparePanel", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/renderers/relative/RelativeComparePanel")>();
  return {
    ...actual,
    RelativeComparePanel: (props: any) => (api.mode === "composite" ? null : <actual.RelativeComparePanel {...props} />),
  };
});

vi.mock("../src/renderers/relative/RelativeScorePanel", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/renderers/relative/RelativeScorePanel")>();
  return {
    ...actual,
    RelativeScorePanel: (props: any) => (api.mode === "composite" ? null : <actual.RelativeScorePanel {...props} />),
  };
});

import { SynastryBoard } from "../src/renderers/relative/SynastryBoard";
import { RelativeDerivedSinglePanels } from "../src/renderers/relative/RelativeDerivedSinglePanels";
import { writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { writeWheelArt } from "../src/renderers/astroSettings/wheelArtStore";

const baseParams = {
  date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119,
  gender: "male", hsys: 1, zodiacal: 0,
  options: {
    secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00",
    secondLatitude: 26, secondLongitude: 119, secondGender: "male",
  },
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  localStorage.clear();
});

describe("组合盘真实计算", () => {
  const chart = {
    kind: "synastry",
    params: baseParams,
    result: {
      inner: { chart: { objects: [{ id: "Sun", lon: 4 }] } },
      outer: { chart: { objects: [{ id: "Sun", lon: 10 }] } },
    },
  } as any;
  const result = (lon: number) => ({
    response: {
      ResultCode: 0,
      Result: { chart: { objects: [{ id: "Sun", lon }], houses: [{ id: "House1", lon: 30 }] }, params: { hsys: 1 } },
    },
  });

  beforeEach(() => {
    api.mode = "composite";
  });

  it("使用双方资料及选择的宫制请求完整组合盘，轮盘与信息使用同一结果", async () => {
    writeStudioViewMode("relative", "pro");
    const fetchMock = vi.fn(async () => Response.json(result(41)));
    vi.stubGlobal("fetch", fetchMock);
    render(<SynastryBoard chart={chart} variant="composite" />);
    expect(await screen.findByLabelText("组合轮盘")).toHaveTextContent("41");
    expect(screen.getByLabelText("组合信息")).toHaveTextContent("41/false");
    expect(screen.queryByText(/双盘交叉相位/)).toBeNull();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/api/v1/pc/operations");
    expect(JSON.parse(String(init.body))).toMatchObject({
      operation: "astro.relative",
      params: { relative: 1, hsys: 1, inner: { date: "1990/01/01" }, outer: { date: "1987/03/15" } },
    });
  });

  it("更换第二人后拒绝旧请求的迟到结果，失败时不展示旧盘", async () => {
    let finish!: (r: Response) => void;
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { finish = resolve; }))
      .mockRejectedValueOnce(new Error("服务失败"));
    vi.stubGlobal("fetch", fetchMock);
    const view = render(<SynastryBoard chart={chart} variant="composite" />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    view.rerender(<SynastryBoard chart={{ ...chart, params: { ...baseParams, options: { ...baseParams.options, secondDate: "1988-03-15" } } }} variant="composite" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("服务失败");
    await act(async () => finish(Response.json(result(41))));
    expect(screen.queryByLabelText("组合轮盘")).toBeNull();
  });

  it("同一工作台切换至组合盘时立即使用新页面", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(result(41))));
    const view = render(<SynastryBoard chart={chart} variant="synastry" />);
    view.rerender(<SynastryBoard chart={chart} variant="composite" />);
    expect(await screen.findByLabelText("组合轮盘")).toHaveTextContent("41");
  });
});

describe("影响盘真实计算与盘式切换", () => {
  beforeEach(() => {
    api.mode = "influence";
  });

  it("影响盘显示双方交换星体后的完整单盘，切换方向保持各自宫位", async () => {
    writeStudioViewMode("relative", "pro");
    const chart = {
      params: {
        date: "1990-01-01", time: "12:00", zone: "+08:00", latitude: 26, longitude: 119,
        options: { secondDate: "1987-03-15", secondTime: "12:00", secondZone: "+08:00", secondLatitude: 26, secondLongitude: 119 },
      },
      result: {
        inner: { params: { birth: "1990-01-01 12:00" }, chart: { objects: [{ id: "Sun", lon: 354 }], houses: [{ id: "House1", lon: 13 }] } },
        outer: { params: { birth: "1987-03-15 12:00" }, chart: { objects: [{ id: "Sun", lon: 280 }], houses: [{ id: "House1", lon: 3 }] } },
      },
    } as any;
    api.pc.mockResolvedValue({ response: { ResultCode: 0, Result: chart.result } });
    render(<SynastryBoard chart={chart} variant="davison" />);
    expect(await screen.findByLabelText("影响盘轮盘")).toHaveTextContent("354/13");
    expect(screen.getByLabelText("影响盘信息")).toHaveTextContent("354/false");
    expect(screen.queryByText(/双盘交叉相位/)).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "星盘B" }));
    expect(screen.getByLabelText("影响盘轮盘")).toHaveTextContent("280/3");
    expect(screen.getByLabelText("影响盘信息")).toHaveTextContent("280/false");
    act(() => writeWheelArt("northIndian"));
    expect(screen.getByLabelText("影响盘轮盘")).toHaveAttribute("data-wheel-style", "northIndian");
    act(() => writeWheelArt("classic"));
  });
});

describe("时空中点和马克斯单盘", () => {
  const params = {
    date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119, hsys: 1, zodiacal: 0,
    options: { secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00", secondLatitude: 26, secondLongitude: 119, orbs: { Sun: 6 } },
  };
  const chart = {
    params,
    result: {
      inner: { params: { birth: "1990-01-01 12:00:00" }, chart: { objects: [{ id: "Sun", lon: 10 }], houses: [{ id: "House1", lon: 20 }] } },
      outer: { params: { birth: "1987-03-15 12:00:00" }, chart: { objects: [{ id: "Sun", lon: 30 }], houses: [{ id: "House1", lon: 40 }] } },
    },
  } as any;
  const response = (lon: number) => ({ result: { chart: { objects: [{ id: "Sun", lon }], houses: [{ id: "House1", lon: 20 }] } } });

  beforeEach(() => {
    api.mode = "midpoint";
  });

  it("时空中点请求完整占星盘，并以同一结果渲染轮盘与信息", async () => {
    writeStudioViewMode("relative", "pro");
    api.chart.mockResolvedValueOnce(response(135) as any);
    render(<SynastryBoard chart={chart} variant="midpoint" />);
    expect(await screen.findByLabelText("派生单盘轮盘")).toHaveTextContent("135");
    expect(screen.getByLabelText("派生单盘信息")).toHaveTextContent("135/false/true");
    expect(screen.queryByText(/双盘交叉相位|盘内星位（黄经）/)).toBeNull();
    expect(api.chart.mock.calls[0][0]).toMatchObject({
      fullAstrology: true,
      chartDefaults: "relative",
      params: { date: "1988-08-08", time: "00:00:00", hsys: 1 },
    });
    expect(api.chart.mock.calls[0][0].params).toHaveProperty("orbs", { Sun: 6 });
  });

  it("马克斯盘重新计算两张双重中点盘，不把原始合盘结果当作马克斯盘", async () => {
    writeStudioViewMode("relative", "pro");
    api.chart.mockResolvedValueOnce(response(11) as any).mockResolvedValueOnce(response(22) as any);
    render(<SynastryBoard chart={chart} variant="marks" />);
    expect(await screen.findByLabelText("派生单盘轮盘")).toHaveTextContent("11");
    expect(screen.getByLabelText("派生单盘信息")).toHaveTextContent("11/false/true");
    expect(api.chart).toHaveBeenCalledTimes(2);
    expect(api.chart.mock.calls[0][0]).toMatchObject({
      fullAstrology: true,
      chartDefaults: "relative",
      params: { date: "1989-04-20", time: "18:00:00", hsys: 1 },
    });
    fireEvent.click(screen.getByRole("radio", { name: "星盘B" }));
    expect(screen.getByLabelText("派生单盘轮盘")).toHaveTextContent("22");
    expect(screen.getByLabelText("派生单盘信息")).toHaveTextContent("22/false/true");
    expect(screen.queryByText(/双盘交叉相位/)).toBeNull();
  });

  it("跨公元前后的中点与马克斯盘按派生日期起盘，不继承出生盘的纪元", async () => {
    const crossed = {
      params: {
        ...params,
        date: "-0044-03-15", time: "12:00:00", zone: "+00:00", ad: -1,
        options: { ...params.options, secondDate: "2000-03-15", secondTime: "12:00:00", secondZone: "+00:00", secondAd: 1 },
      },
    };
    api.chart.mockResolvedValue(response(135) as any);
    const view = render(<RelativeDerivedSinglePanels chart={crossed} mode="timespace" />);
    await waitFor(() => expect(api.chart).toHaveBeenCalledTimes(1));
    expect(api.chart.mock.calls[0][0].params).toMatchObject({ date: "0978-09-08", ad: 1 });
    view.unmount();
    api.chart.mockClear();
    render(<RelativeDerivedSinglePanels chart={crossed} mode="marks" />);
    await waitFor(() => expect(api.chart).toHaveBeenCalledTimes(2));
    expect(api.chart.mock.calls[0][0].params).toMatchObject({ date: "0467-12-11", ad: 1 });
    expect(api.chart.mock.calls[1][0].params).toMatchObject({ date: "1489-06-05", ad: 1 });
  });

  it("重算同一对资料时显示加载状态，失败不会保留旧盘", async () => {
    let reject!: (error: Error) => void;
    api.chart.mockResolvedValueOnce(response(135) as any)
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
    api.chart.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
      .mockRejectedValueOnce(new Error("计算失败"));
    const view = render(<SynastryBoard chart={chart} variant="midpoint" />);
    await waitFor(() => expect(api.chart).toHaveBeenCalledTimes(1));
    view.rerender(<SynastryBoard chart={{ ...chart, params: { ...params, options: { ...params.options, secondDate: "1988-03-15" } } }} variant="midpoint" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("计算失败");
    await act(async () => finish(response(135)));
    expect(screen.queryByLabelText("派生单盘轮盘")).toBeNull();
  });
});
