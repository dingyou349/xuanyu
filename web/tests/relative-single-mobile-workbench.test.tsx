import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

vi.mock("../src/platform/tauriBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()),
  pcOperation: vi.fn(), calculateChartNative: vi.fn(),
}));
vi.mock("../src/renderers/AstroWheel", () => ({ AstroWheel: ({ chartData }: any) =>
  <div aria-label="单轮盘">{chartData.result.chart.objects[0].lon}</div> }));
vi.mock("../src/renderers/AstroInfoDeck", () => ({ AstroInfoDeck: ({ chartData, initialTab, onTabChange }: any) => {
  const [tab, setTab] = useState(initialTab || "info");
  return <div aria-label="单盘信息">
    <span>星位 {chartData.result.chart.objects[0].lon}</span>
    <div role="tablist" aria-label="单盘判读页签">{[["info", "信息"], ["aspects", "相位"], ["planets", "行星"]].map(([id, name]) =>
      <button type="button" role="tab" key={id} aria-selected={tab === id} onClick={() => { setTab(id); onTabChange?.(id); }}>{name}</button>)}</div>
  </div>;
} }));

import { calculateChartNative, pcOperation } from "../src/platform/tauriBridge";
import { SynastryBoard } from "../src/renderers/SynastryBoard";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119,
  gender: "male", hsys: 1, zodiacal: 0, options: { secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00",
    secondLatitude: 26, secondLongitude: 119, secondGender: "female" } };
const chart = { params, result: { inner: { chart: { objects: [{ id: "Sun", lon: 4 }] } },
  outer: { chart: { objects: [{ id: "Sun", lon: 10 }] } } } } as any;
const body = (lon: number) => ({ chart: { objects: [{ id: "Sun", lon }], houses: [{ id: "House1", lon: 30 }] }, params: { hsys: 1 } });

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => { cleanup(); vi.resetAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); });

describe("合盘单轮手机工作台", () => {
  it("组合盘先显示真实轮盘，设置与判读抽屉保留选择", async () => {
    vi.mocked(pcOperation).mockResolvedValue({ response: { ResultCode: 0, Result: body(41) } } as any);
    render(<SynastryBoard chart={chart} variant="composite" />);
    expect(await screen.findByLabelText("单轮盘")).toHaveTextContent("41");
    expect(screen.queryByRole("complementary", { name: "合盘设置" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "组合盘参数" }));
    const settings = screen.getByRole("dialog", { name: "组合盘参数" });
    const degrees = within(settings).getByRole("checkbox", { name: "度数" });
    const previous = degrees.getAttribute('aria-checked')==='true';
    fireEvent.click(degrees);
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "组合盘参数" }));
    expect(within(screen.getByRole("dialog", { name: "组合盘参数" })).getByRole("checkbox", { name: "度数" }).getAttribute("aria-checked")).toBe(String(!previous));
    fireEvent.click(within(screen.getByRole("dialog", { name: "组合盘参数" })).getByRole("button", { name: "关闭" }));
    fireEvent.click(await screen.findByRole("button", { name: "组合盘判读" }));
    const details = screen.getByRole("dialog", { name: "组合盘判读" });
    expect(within(details).getByLabelText("单盘信息")).toHaveTextContent("星位 41");
    fireEvent.click(within(details).getByRole("tab", { name: "相位" }));
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "组合盘判读" }));
    expect(within(screen.getByRole("dialog", { name: "组合盘判读" })).getByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true");
    expect(pcOperation).toHaveBeenCalledTimes(1);
  });

  it("影响盘切换双方时盘面和各自判读页签保持对应", async () => {
    vi.mocked(pcOperation).mockResolvedValue({ response: { ResultCode: 0, Result: { inner: body(41), outer: body(62) } } } as any);
    render(<SynastryBoard chart={chart} variant="davison" />);
    expect(await screen.findByLabelText("单轮盘")).toHaveTextContent("41");
    fireEvent.click(await screen.findByRole("button", { name: "影响盘判读" }));
    let details = screen.getByRole("dialog", { name: "影响盘判读" });
    fireEvent.click(within(details).getByRole("tab", { name: "相位" }));
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("radio", { name: "星盘B" }));
    expect(screen.getByLabelText("单轮盘")).toHaveTextContent("62");
    fireEvent.click(await screen.findByRole("button", { name: "影响盘判读" }));
    details = screen.getByRole("dialog", { name: "影响盘判读" });
    expect(within(details).getByLabelText("单盘信息")).toHaveTextContent("星位 62");
    fireEvent.click(within(details).getByRole("tab", { name: "行星" }));
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("radio", { name: "星盘A" }));
    fireEvent.click(await screen.findByRole("button", { name: "影响盘判读" }));
    expect(within(screen.getByRole("dialog", { name: "影响盘判读" })).getByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true");
  });

  it("中点盘和马克斯盘在真实计算后提供相同的手机入口", async () => {
    vi.mocked(calculateChartNative).mockResolvedValue({ result: body(73) } as any);
    const view = render(<SynastryBoard chart={chart} variant="midpoint" />);
    expect(await screen.findByLabelText("单轮盘")).toHaveTextContent("73");
    expect(screen.getByRole("button", { name: "时空中点盘参数" })).toBeVisible();
    expect(await screen.findByRole("button", { name: "时空中点盘判读" })).toBeVisible();
    view.rerender(<SynastryBoard chart={chart} variant="marks" />);
    expect(await screen.findByRole("button", { name: "马克斯盘判读" })).toBeVisible();
    expect(screen.getByRole("button", { name: "马克斯盘参数" })).toBeVisible();
  });

  it("桌面双向盘的方向切换位于设置与轮盘之前，避免挤占主盘列", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: false,
      addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    vi.mocked(pcOperation).mockResolvedValue({ response: { ResultCode: 0, Result: { inner: body(41), outer: body(62) } } } as any);
    const { container } = render(<SynastryBoard chart={chart} variant="davison" />);
    await screen.findByLabelText("单轮盘");
    const workbench = container.querySelector(".relative-single-workbench")!;
    expect(Array.from(workbench.children).map(node => node.className)).toEqual([
      expect.stringContaining("relative-compare-person-tabs"), "relative-settings", "relative-single-content",
    ]);
  });
});
