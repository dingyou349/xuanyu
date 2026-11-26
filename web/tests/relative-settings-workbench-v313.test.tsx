import { chooseSelectOption, chooseSelectValue } from "./helpers/select";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = vi.hoisted(() => ({ pc: vi.fn(), chart: vi.fn() }));
vi.mock("../src/platform/tauriBridge", async importOriginal => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()),
  pcOperation: api.pc, calculateChartNative: api.chart,
}));
vi.mock("../src/renderers/AstroWheel", () => ({ AstroWheel: ({ chartData, settings }: any) =>
  <div aria-label="测试轮盘" data-style={settings.wheelStyle} data-aspects={String(settings.showAspectLines)}>{chartData.result.chart.objects[0].lon}</div> }));
vi.mock("../src/renderers/AstroInfoDeck", () => ({ AstroInfoDeck: ({ chartData }: any) =>
  <div aria-label="测试信息">{chartData.result.chart.objects[0].lon}</div> }));

import { SynastryBoard } from "../src/renderers/SynastryBoard";
const body = (lon: number) => ({ params: {}, chart: { objects: [{ id: "Sun", lon }], houses: [{ id: "House1", lon: 30 }] } });
const chart = { kind: "synastry", params: {
  date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119,
  hsys: 1, zodiacal: 0, options: { secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00", secondLatitude: 26, secondLongitude: 119 },
}, result: { inner: body(40), outer: body(60) } } as any;
const response = (result: unknown) => ({ response: { ResultCode: 0, Result: result } });
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); vi.clearAllMocks();
  api.pc.mockImplementation(async ({ params }: any) => response(params.relative === 1 ? body(params.hsys + 10) : { inner: body(params.hsys + 20), outer: body(params.hsys + 30) }));
  api.chart.mockImplementation(async ({ params }: any) => ({ params, result: body(params.hsys + 40) }));
});
afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); });

describe("合盘共享设置", () => {
  it("各合盘页保留各自的侧栏折叠状态，重新挂载时使用最近保存的状态", async () => {
    const view = render(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByLabelText("测试轮盘");
    expect(screen.getByRole("button", { name: "星盘样式" })).toHaveAttribute("aria-expanded", "true");
    view.rerender(<SynastryBoard chart={chart} variant="davison" />);
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ relative: 2 }) })));
    fireEvent.click(screen.getByRole("button", { name: "星盘样式" }));
    expect(screen.getByRole("button", { name: "星盘样式" })).toHaveAttribute("aria-expanded", "false");
    view.rerender(<SynastryBoard chart={chart} variant="composite" />);
    expect(screen.getByRole("button", { name: "星盘样式" })).toHaveAttribute("aria-expanded", "true");
    view.rerender(<SynastryBoard chart={chart} variant="davison" />);
    expect(screen.getByRole("button", { name: "星盘样式" })).toHaveAttribute("aria-expanded", "false");
    view.unmount();
    render(<SynastryBoard chart={chart} variant="composite" />);
    expect(screen.getByRole("button", { name: "星盘样式" })).toHaveAttribute("aria-expanded", "false");
  });
  it("Dykes 使用度数相位且独立于 Valens，并记住共享古典口径", async () => {
    render(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByLabelText("测试轮盘");
    chooseSelectOption("合盘流派预设", "Dykes");
    expect(screen.getByLabelText("合盘流派预设")).toHaveTextContent("Dykes");
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({
      params: expect.objectContaining({ hsys: 0 }),
    })));
    const globals = JSON.parse(localStorage.getItem("horosa.chart.classicalGlobals.v1") || "{}");
    expect(globals).toMatchObject({ termsVariant: 0, triplicity: "Dorothean", lotReversal: 1, sectBuffer: "geo", lotsDocReverse: 0 });
  });
  it("组合盘选择宫制、黄道及流派后用实际参数重算，按钮可重试", async () => {
    render(<SynastryBoard chart={chart} variant="composite" />);
    expect(await screen.findByLabelText("测试轮盘")).toHaveTextContent("11");
    expect(screen.getByRole("complementary", { name: "合盘设置" })).toBeVisible();
    chooseSelectOption("合盘宫制", "Placidus");
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ relative: 1, hsys: 3 }) })));
    expect(await screen.findByLabelText("测试轮盘")).toHaveTextContent("13");
    chooseSelectValue("合盘黄道", "sidereal:fagan_bradley");
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ zodiacal: 1, siderealAyanamsa: "fagan_bradley" }) })));
    expect(screen.getByRole("combobox", { name: "合盘流派预设" })).toHaveTextContent("自定");
    chooseSelectOption("合盘流派预设", "Ptolemy");
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({
      hsys: 9, zodiacal: 0, termsVariant: 1, triplicity: "Ptolemaic", lotReversal: 0, sectBuffer: "ptolemy5", lotsDocReverse: 1,
    }) })));
    expect(api.pc.mock.lastCall?.[0].params).toHaveProperty("orbs", { Venus: 7 });
    const before = api.pc.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "重算合盘" }));
    await waitFor(() => expect(api.pc.mock.calls.length).toBeGreaterThan(before));
    chooseSelectOption("合盘流派预设", "Brennan");
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ hsys: 1 }) })));
    expect(api.pc.mock.lastCall?.[0].params).not.toHaveProperty("orbs");
  });

  it("未知的旧宫制不会误显示为有效选项，重新选择后使用新值", async () => {
    render(<SynastryBoard chart={{ ...chart, params: { ...chart.params, hsys: 999 } }} variant="composite" />);
    await screen.findByLabelText("测试轮盘");
    expect(screen.getByRole("combobox", { name: "合盘宫制" })).toHaveTextContent("未选择");
    chooseSelectOption("合盘宫制", "Whole Sign");
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ hsys: 0 }) })));
    expect(screen.getByRole("combobox", { name: "合盘宫制" })).toHaveTextContent("Whole Sign");
  });

  it("3.14 合盘和派生盘沿用流派逐星容许度", async () => {
    const view = render(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByLabelText("测试轮盘");
    chooseSelectOption("合盘流派预设", "Ptolemy");
    await waitFor(() => expect(api.pc.mock.lastCall?.[0].params.termsVariant).toBe(1));
    expect(api.pc.mock.lastCall?.[0].params).toHaveProperty("orbs", { Venus: 7 });
    view.rerender(<SynastryBoard chart={chart} variant="midpoint" />);
    await waitFor(() => expect(api.chart).toHaveBeenCalled());
    expect(api.chart.mock.lastCall?.[0].params).toHaveProperty("orbs", { Venus: 7 });
    view.rerender(<SynastryBoard chart={chart} variant="davison" />);
    await waitFor(() => expect(api.pc.mock.lastCall?.[0].params.relative).toBe(2));
    expect(api.pc.mock.lastCall?.[0].params).toHaveProperty("orbs", { Venus: 7 });
  });

  it("切换子页沿用盘制；影响盘和派生盘按新口径重算", async () => {
    const view = render(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByLabelText("测试轮盘");
    chooseSelectOption("合盘宫制", "Regiomontanus");
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ hsys: 2 }) })));
    view.rerender(<SynastryBoard chart={chart} variant="davison" />);
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ relative: 2, hsys: 2 }) })));
    expect(await screen.findByLabelText("测试轮盘")).toHaveTextContent("22");
    view.rerender(<SynastryBoard chart={chart} variant="midpoint" />);
    await waitFor(() => expect(api.chart).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ hsys: 2 }) })));
    expect(await screen.findByLabelText("测试轮盘")).toHaveTextContent("42");
    view.rerender(<SynastryBoard chart={chart} variant="marks" />);
    await waitFor(() => expect(api.chart.mock.calls.filter(([x]: any) => x.params.hsys === 2).length).toBeGreaterThanOrEqual(3));
  });

  it("显示与样式控件同步真实轮盘，刷新后保留当前盘的选项", async () => {
    const view = render(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByLabelText("测试轮盘");
    chooseSelectOption("合盘宫制", "Regiomontanus");
    chooseSelectOption("盘面美术", "北印度盘");
    const aspects = screen.getByRole("checkbox", { name: "相位线" });
    fireEvent.click(aspects.closest("label")!);
    await waitFor(() => expect(screen.getByLabelText("测试轮盘")).toHaveAttribute("data-style", "northIndian"));
    expect(screen.getByLabelText("测试轮盘")).toHaveAttribute("data-aspects", "false");
    aspects.focus();
    fireEvent.keyDown(aspects, { key: " " }); fireEvent.keyUp(aspects, { key: " " });
    await waitFor(() => expect(screen.getByLabelText("测试轮盘")).toHaveAttribute("data-aspects", "true"));
    fireEvent.click(aspects.closest("label")!);
    expect(screen.getByLabelText("测试轮盘")).toHaveAttribute("data-aspects", "false");
    view.unmount();
    render(<SynastryBoard chart={chart} variant="composite" />);
    expect(screen.getByLabelText("合盘宫制")).toHaveTextContent("Regiomontanus");
    await screen.findByLabelText("测试轮盘");
  });

  it("连续选择时旧请求不能覆盖较新的结果", async () => {
    let finish!: (value: unknown) => void;
    api.pc.mockImplementationOnce(() => Promise.resolve(response(body(11))))
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockImplementationOnce(() => Promise.resolve(response(body(13))));
    render(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByLabelText("测试轮盘");
    chooseSelectOption("合盘宫制", "Regiomontanus");
    await waitFor(() => expect(api.pc).toHaveBeenCalledTimes(2));
    chooseSelectOption("合盘宫制", "Placidus");
    expect(await screen.findByLabelText("测试轮盘")).toHaveTextContent("13");
    await act(async () => finish(response(body(12))));
    expect(screen.getByLabelText("测试轮盘")).toHaveTextContent("13");
  });

  it("自定义岁差缺少参数时不请求，填写后向原生计算传入数值", async () => {
    const view = render(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByLabelText("测试轮盘");
    const before = api.pc.mock.calls.length;
    chooseSelectValue("合盘黄道", "sidereal:user");
    expect(screen.getByRole("alert")).toHaveTextContent("参考历元");
    expect(api.pc).toHaveBeenCalledTimes(before);
    fireEvent.change(screen.getByLabelText("参考历元 JD"), { target: { value: "2451545" } });
    fireEvent.change(screen.getByLabelText("基准岁差角"), { target: { value: "23.5" } });
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({
      siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5,
    }) })));
    view.rerender(<SynastryBoard chart={chart} variant="midpoint" />);
    await waitFor(() => expect(api.chart).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({
      siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5,
    }) })));
    api.chart.mockClear();
    view.rerender(<SynastryBoard chart={chart} variant="marks" />);
    await waitFor(() => expect(api.chart).toHaveBeenCalledTimes(2));
    for (const [request] of api.chart.mock.calls) expect(request.params).toMatchObject({
      siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5,
    });
  });
});
