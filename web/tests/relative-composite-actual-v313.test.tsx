import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";

vi.mock("../src/renderers/AstroWheel", () => ({ AstroWheel: ({ chartData }: any) =>
  <div aria-label="组合轮盘">{chartData.result.chart.objects[0].lon}</div> }));
vi.mock("../src/renderers/AstroInfoDeck", () => ({ AstroInfoDeck: ({ chartData, persistNatalSnapshot }: any) =>
  <div aria-label="组合信息">{chartData.result.chart.objects[0].lon}/{String(persistNatalSnapshot)}</div> }));
vi.mock("../src/renderers/relative/RelativeComparePanel", () => ({ RelativeComparePanel: () => null }));
vi.mock("../src/renderers/relative/RelativeTimeSpacePanel", () => ({ RelativeTimeSpacePanel: () => null }));
vi.mock("../src/renderers/relative/RelativeMarksPanel", () => ({ RelativeMarksPanel: () => null }));
vi.mock("../src/renderers/relative/RelativeScorePanel", () => ({ RelativeScorePanel: () => null }));

import { SynastryBoard } from "../src/renderers/SynastryBoard";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119,
  gender: "male", hsys: 1, zodiacal: 0,
  options: { secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00",
    secondLatitude: 26, secondLongitude: 119, secondGender: "male" } };
const chart = { kind: "synastry", params, result: {
  inner: { chart: { objects: [{ id: "Sun", lon: 4 }] } },
  outer: { chart: { objects: [{ id: "Sun", lon: 10 }] } },
} } as any;
const result = (lon: number) => ({ response: { ResultCode: 0, Result: {
  chart: { objects: [{ id: "Sun", lon }], houses: [{ id: "House1", lon: 30 }] },
  params: { hsys: 1 },
} } });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("组合盘真实计算", () => {
  it("使用双方资料及选择的宫制请求完整组合盘，轮盘与信息使用同一结果", async () => {
    const fetchMock = vi.fn(async () => Response.json(result(41)));
    vi.stubGlobal("fetch", fetchMock);
    render(<SynastryBoard chart={chart} variant="composite" />);
    expect(await screen.findByLabelText("组合轮盘")).toHaveTextContent("41");
    expect(screen.getByLabelText("组合信息")).toHaveTextContent("41/false");
    expect(screen.queryByText(/双盘交叉相位/)).toBeNull();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/api/v1/pc/operations");
    expect(JSON.parse(String(init.body))).toMatchObject({ operation: "astro.relative", params: {
      relative: 1, hsys: 1, inner: { date: "1990/01/01" }, outer: { date: "1987/03/15" },
    } });
  });

  it("更换第二人后拒绝旧请求的迟到结果，失败时不展示旧盘", async () => {
    let finish!: (r: Response) => void;
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; }))
      .mockRejectedValueOnce(new Error("服务失败"));
    vi.stubGlobal("fetch", fetchMock);
    const view = render(<SynastryBoard chart={chart} variant="composite" />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    view.rerender(<SynastryBoard chart={{ ...chart, params: { ...params, options: { ...params.options, secondDate: "1988-03-15" } } }} variant="composite" />);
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
