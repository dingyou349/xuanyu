import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = vi.hoisted(() => ({ pc: vi.fn(), chart: vi.fn() }));
vi.mock("../src/platform/tauriBridge", async importOriginal => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()),
  pcOperation: api.pc, calculateChartNative: api.chart,
}));
vi.mock("../src/renderers/AstroWheel", () => ({ AstroWheel: () => <div>轮盘</div> }));
vi.mock("../src/renderers/deck/DeckPatternsTab", () => ({ DeckPatternsTab: () => <div>格局内容</div> }));

import { SynastryBoard } from "../src/renderers/SynastryBoard";

const body = (lon: number) => ({ params: {}, chart: {
  objects: [{ id: "Sun", lon }], houses: [{ id: "House1", lon: 30 }],
} });
const chart = { params: {
  date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119,
  hsys: 1, zodiacal: 0, options: { secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00", secondLatitude: 26, secondLongitude: 119 },
}, result: { inner: body(40), outer: body(60) } } as any;
const envelope = (result: unknown) => ({ response: { ResultCode: 0, Result: result } });

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); vi.clearAllMocks();
  api.pc.mockImplementation(async ({ params }: any) => envelope(params.relative === 1 ? body(10) : { inner: body(20), outer: body(30) }));
  api.chart.mockImplementation(async ({ params }: any) => ({ params, result: body(50) }));
});
afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); });

describe("合盘信息页会话状态", () => {
  it.each([
    { variant: "composite", both: false },
    { variant: "davison", both: true },
    { variant: "midpoint", both: false },
    { variant: "marks", both: true },
  ] as const)("$variant 的行星页保留逐星信息但不另占希腊点区域", async ({ variant, both }) => {
    const withLots = (lon: number) => ({ ...body(lon), lots: [
      { id: "Pars Spirit", lon: 85, sign: "Gemini", signlon: 25, house: "House3" },
    ] });
    api.pc.mockImplementation(async ({ params }: any) => envelope(params.relative === 1 ? withLots(10) : { inner: withLots(20), outer: withLots(30) }));
    api.chart.mockImplementation(async ({ params }: any) => ({ params, result: withLots(50) }));
    render(<SynastryBoard chart={chart} variant={variant} />);

    fireEvent.click(await screen.findByRole("tab", { name: "行星" }));
    expect(screen.getByRole("region", { name: "行星信息列表" })).toHaveTextContent("(日)");
    expect(screen.queryByRole("region", { name: "希腊点列表" })).toBeNull();
    if (both) {
      fireEvent.click(screen.getByRole("radio", { name: "星盘B" }));
      fireEvent.click(await screen.findByRole("tab", { name: "行星" }));
      expect(screen.getByRole("region", { name: "行星信息列表" })).toHaveTextContent("(日)");
      expect(screen.queryByRole("region", { name: "希腊点列表" })).toBeNull();
    }
  });

  it("影响盘和马克斯盘的人物页签横跨工作区并显示双方名称", async () => {
    const namedChart = { ...chart, name: "对照样例A", params: { ...chart.params,
      options: { ...chart.params.options, secondName: "对照样例B" } } };
    const view = render(<SynastryBoard chart={namedChart} variant="davison" />);
    const tabs = screen.getByRole("radiogroup", { name: "双盘切换" });
    const workbench = tabs.closest(".relative-single-workbench");
    expect(tabs.parentElement).toBe(workbench);
    expect(tabs).toHaveClass("relative-compare-person-tabs");
    expect(workbench?.querySelector(":scope > .relative-settings")).not.toBeNull();
    expect(workbench?.querySelector(":scope > .relative-single-content")).not.toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "对照样例B" }));
    expect(screen.getByRole("radio", { name: "对照样例B" })).toHaveAttribute("aria-checked", "true");
    view.rerender(<SynastryBoard chart={namedChart} variant="marks" />);
    expect(screen.getByRole("radiogroup", { name: "双盘切换" }).parentElement).toBe(screen.getByRole("radiogroup", { name: "双盘切换" }).closest(".relative-single-workbench"));
    fireEvent.click(screen.getByRole("radio", { name: "对照样例B" }));
    expect(screen.getByRole("radio", { name: "对照样例B" })).toHaveAttribute("aria-checked", "true");
  });

  it("各盘型分别保留所选信息页", async () => {
    const view = render(<SynastryBoard chart={chart} variant="composite" />);
    fireEvent.click(await screen.findByRole("tab", { name: "相位" }));
    view.rerender(<SynastryBoard chart={chart} variant="midpoint" />);
    fireEvent.click(await screen.findByRole("tab", { name: "格局" }));
    view.rerender(<SynastryBoard chart={chart} variant="composite" />);
    expect(await screen.findByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true");
    view.rerender(<SynastryBoard chart={chart} variant="midpoint" />);
    expect(await screen.findByRole("tab", { name: "格局" })).toHaveAttribute("aria-selected", "true");
  });

  it("影响盘双方分别保留信息页、侧栏和当前选中人", async () => {
    const view = render(<SynastryBoard chart={chart} variant="davison" />);
    fireEvent.click(await screen.findByRole("tab", { name: "古典" }));
    fireEvent.click(screen.getByRole("radio", { name: "星盘B" }));
    fireEvent.click(screen.getByRole("tab", { name: "相位" }));
    fireEvent.click(screen.getByRole("button", { name: "星盘样式" }));
    expect(screen.getByRole("button", { name: "星盘样式" })).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(screen.getByRole("radio", { name: "星盘A" }));
    expect(screen.getByRole("tab", { name: "古典" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "星盘样式" })).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(screen.getByRole("radio", { name: "星盘B" }));
    view.rerender(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByRole("tab", { name: "信息" });
    view.rerender(<SynastryBoard chart={chart} variant="davison" />);
    expect(await screen.findByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("radio", { name: "星盘B" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("button", { name: "星盘样式" })).toHaveAttribute("aria-expanded", "false");
  });

  it("影响盘双方和切换盘型后分别保留埃及子页及输入", async () => {
    const detailed = (lon: number) => ({ ...body(lon), chart: {
      ...body(lon).chart, geo: { lat: 26, lon: 119 }, date: { jd: 2447892.5, utcoffset: { value: 8 } },
    } });
    api.pc.mockImplementation(async ({ params }: any) => envelope(params.relative === 1 ? detailed(10) : { inner: detailed(20), outer: detailed(30) }));
    const view = render(<SynastryBoard chart={chart} variant="davison" />);
    fireEvent.click(await screen.findByRole("tab", { name: /^埃及$/ }));
    fireEvent.click(screen.getByRole("tab", { name: "数字占" }));
    fireEvent.change(screen.getByLabelText("希腊名字"), { target: { value: "αβ" } });
    fireEvent.change(screen.getByLabelText("Petosiris月日"), { target: { value: "31" } });
    fireEvent.click(screen.getByRole("radio", { name: "星盘B" }));
    fireEvent.click(await screen.findByRole("tab", { name: /^埃及$/ }));
    fireEvent.click(screen.getByRole("tab", { name: "共升星" }));
    fireEvent.change(screen.getByLabelText("埃及共升星容许度"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("radio", { name: "星盘A" }));
    expect(screen.getByRole("tab", { name: "数字占" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("希腊名字")).toHaveValue("αβ");
    expect(screen.getByLabelText("Petosiris月日")).toHaveValue(31);
    view.rerender(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByRole("tab", { name: "信息" });
    view.rerender(<SynastryBoard chart={chart} variant="davison" />);
    fireEvent.click(await screen.findByRole("radio", { name: "星盘B" }));
    expect(await screen.findByRole("tab", { name: "共升星" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("埃及共升星容许度")).toHaveValue("3");
  });

  it("马克斯盘双方与时空中点盘分别保留信息页", async () => {
    const view = render(<SynastryBoard chart={chart} variant="marks" />);
    fireEvent.click(await screen.findByRole("tab", { name: "格局" }));
    fireEvent.click(screen.getByRole("radio", { name: "星盘B" }));
    fireEvent.click(screen.getByRole("tab", { name: "相位" }));
    fireEvent.click(screen.getByRole("radio", { name: "星盘A" }));
    expect(screen.getByRole("tab", { name: "格局" })).toHaveAttribute("aria-selected", "true");
    view.rerender(<SynastryBoard chart={chart} variant="midpoint" />);
    fireEvent.click(await screen.findByRole("tab", { name: "古典" }));
    view.rerender(<SynastryBoard chart={chart} variant="marks" />);
    expect(await screen.findByRole("tab", { name: "格局" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("radio", { name: "星盘B" }));
    expect(screen.getByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true");
    view.rerender(<SynastryBoard chart={chart} variant="midpoint" />);
    expect(await screen.findByRole("tab", { name: "古典" })).toHaveAttribute("aria-selected", "true");
  });

  it("重算隐藏旧结果后保留当前信息页", async () => {
    let finish!: (value: unknown) => void;
    api.pc.mockResolvedValueOnce(envelope(body(10))).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<SynastryBoard chart={chart} variant="composite" />);
    fireEvent.click(await screen.findByRole("tab", { name: "格局" }));
    fireEvent.click(screen.getByRole("button", { name: "重算合盘" }));
    await waitFor(() => expect(api.pc).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("格局内容")).toBeNull();
    await act(async () => finish(envelope(body(11))));
    expect(await screen.findByRole("tab", { name: "格局" })).toHaveAttribute("aria-selected", "true");
  });
});

it("合盘信息使用当前结果参数，不把 A 方名称地点带入 B 方或组合盘", async () => {
  const named = { ...chart, name: "对照样例A", params: { ...chart.params, cityName: "杭州",
    options: { ...chart.params.options, secondName: "对照样例B" } } };
  const a = { ...body(20), params: { birth: "1990-01-01 12:00:00", zone: "+08:00" } };
  const b = { ...body(30), params: { birth: "1987-03-15 12:00:00", zone: "+08:00" } };
  api.pc.mockImplementation(async ({ params }: any) => envelope(params.relative === 1 ? a : { inner: a, outer: b }));
  const view = render(<SynastryBoard chart={named} variant="composite" />);
  let info = await screen.findByRole("region", { name: "PC端星盘全量信息矩阵" });
  expect(info).toHaveTextContent("名称本命盘");
  expect(info).toHaveTextContent("地点未命名地点");
  expect(info).not.toHaveTextContent("杭州");
  view.rerender(<SynastryBoard chart={named} variant="davison" />);
  fireEvent.click(await screen.findByRole("radio", { name: "对照样例B" }));
  info = await screen.findByRole("region", { name: "PC端星盘全量信息矩阵" });
  expect(info).toHaveTextContent("名称本命盘");
  expect(info).toHaveTextContent("1987-03-15 12:00:00");
  expect(info).toHaveTextContent("地点未命名地点");
  expect(info).not.toHaveTextContent("对照样例A");
});
