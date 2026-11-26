import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { calculateChartNative } = vi.hoisted(() => ({ calculateChartNative: vi.fn() }));
vi.mock("../src/platform/tauriBridge", async (original) => ({
  ...(await original<typeof import("../src/platform/tauriBridge")>()), calculateChartNative,
}));
vi.mock("../src/renderers/AstroWheel", () => ({
  AstroWheel: ({ chartData, ariaLabel }: any) => <div role="img" aria-label={ariaLabel}
    data-first-cusp={chartData.result.chart.houses[0].lon}
    data-sun-house={chartData.result.chart.objects.find((p: any) => p.id === "Sun")?.house} />,
}));

import { AuxiliarySixHousePanel } from "../src/renderers/auxiliary/AuxiliarySixHousePanel";
import { AuxiliaryChartBoard } from "../src/renderers/AuxiliaryChartBoard";
import { saveUranianDisplay } from "../src/ai/original/astro/UranianDialStyle";

const params = { date: "2000-01-01", time: "12:00:00", zone: "+08:00", lat: 39, lon: 116, hsys: 1, zodiacal: 0, tradition: 1 };
const natal = (p = params) => ({ kind: "astrology", params: p, result: { chart: {
  objects: [
    { id: "Sun", lon: 280 }, { id: "Moon", lon: 219 }, { id: "North Node", lon: 125 },
    { id: "Asc", lon: 10, ra: 6.67486782524134 }, { id: "MC", lon: 275.62626709832205 },
  ], houses: [],
} } });
const frame = (first: number) => ({ cusps: Array.from({ length: 12 }, (_, i) => (first + i * 30) % 360), equal: true });
const quant = (cupido = 10) => ({ result: { tnp: [{ id: "Cupido", lon: cupido }], houseFrames: { frames: {
  meridian: frame(20), ascendant: frame(10), sun: frame(190), moon: frame(309), node: frame(125), earth: frame(180),
} } } });
const choose = async (label: string) => {
  fireEvent.click(screen.getByRole("combobox", { name: "六宫框选择" }));
  const option = await screen.findByRole("option", { name: label });
  fireEvent.pointerDown(option, { pointerType: "mouse" });
  fireEvent.click(option);
};
const panel = (p = params) => render(<AuxiliarySixHousePanel natal={natal(p)} params={p} active />);
const deferred = () => {
  let resolve!: (value: any) => void;
  let reject!: (reason: any) => void;
  const promise = new Promise<any>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); calculateChartNative.mockReset();
  saveUranianDisplay({ school: "classic", showHouseFrames: true });
  calculateChartNative.mockImplementation(async ({ kind, params: p }: any) => kind === "germany" ? quant() : natal(p));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("量化盘六宫框工作台", () => {
  it("有界工作台的单轮与全览使用适合各自图形的画布", async () => {
    render(<AuxiliarySixHousePanel natal={natal()} params={params} active desktopFill />);
    const wheel = await screen.findByRole("img", { name: "子午局六宫框轮盘" });
    expect(screen.getByLabelText("六宫框")).toHaveAttribute("data-workbench-height", "fill");
    expect(wheel.closest("[data-workbench-canvas]")).toHaveAttribute("data-workbench-canvas", "square");
    expect(screen.getByRole("table")).toHaveAttribute("data-table-fit", "true");
    fireEvent.click(screen.getByRole("switch", { name: "缩略全览（六框小轮）" }));
    expect(screen.getByRole("img", { name: "子午局六宫框轮盘" }).closest("[data-workbench-canvas]"))
      .toHaveAttribute("data-workbench-canvas", "flow");
  });
  it("手机先显示轮盘，参数与落宫抽屉保留所选宫框及页面切换状态", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
    const view = panel();
    expect(await screen.findByRole("img", { name: "子午局六宫框轮盘" })).toBeVisible();
    expect(screen.queryByRole("combobox", { name: "六宫框选择" })).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "六宫框参数" }));
    await choose("太阳局");
    fireEvent.click(within(screen.getByRole("dialog", { name: "六宫框参数" })).getByRole("button", { name: "关闭" }));
    expect(screen.getByRole("img", { name: "太阳局六宫框轮盘" })).toHaveAttribute("data-sun-house", "4");
    fireEvent.click(screen.getByRole("button", { name: "六宫框落宫" }));
    const details = screen.getByRole("dialog", { name: "六宫框落宫" });
    expect(within(details).getByLabelText("六宫框轴点")).toHaveTextContent("地平圈");
    expect(within(details).getByText("太阳").closest("tr")!.cells[2]).toHaveTextContent("4");
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    view.rerender(<AuxiliarySixHousePanel natal={natal()} params={params} active={false} />);
    expect(screen.queryByRole("group", { name: "六宫框操作" })).not.toBeInTheDocument();
    view.rerender(<AuxiliarySixHousePanel natal={natal()} params={params} active />);
    fireEvent.click(screen.getByRole("button", { name: "六宫框参数" }));
    expect(screen.getByRole("combobox", { name: "六宫框选择" })).toHaveTextContent("太阳局");
  });

  it("独立取本命点和宫框，以返回的宫头绘制标准盘，表格包含虚星并支持切框与六轮全览", async () => {
    panel();
    expect(await screen.findByRole("img", { name: "子午局六宫框轮盘" })).toHaveAttribute("data-first-cusp", "20");
    const axes = screen.getByLabelText("六宫框轴点");
    const horizon = within(axes).getByText("地平圈").parentElement!;
    const meridian = within(axes).getByText("子午圈").parentElement!;
    expect(within(horizon).getByLabelText(/白羊座\s*10°00′/)).toBeVisible();
    expect(within(horizon).getByLabelText(/天秤座\s*10°00′/)).toBeVisible();
    expect(within(meridian).getByLabelText(/摩羯座\s*5°38′/)).toBeVisible();
    expect(within(meridian).getByLabelText(/巨蟹座\s*5°38′/)).toBeVisible();
    expect(axes).toHaveTextContent("卯酉圈");
    expect(axes).toHaveTextContent("东点");
    expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ kind: "astrology", fullAstrology: true,
      params: expect.objectContaining({ date: params.date, time: params.time, lat: 39, lon: 116, tradition: false }) }));
    expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ kind: "germany", fullGermany: true,
      params: expect.objectContaining({ date: params.date, time: params.time, lat: 39, lon: 116, school: "classic", frames: true }) }));
    const cupido = within(screen.getByRole("table")).getByText("丘比特").closest("tr")!;
    expect(cupido.cells[1]).toHaveTextContent("10°00′");
    expect(cupido.cells[2]).toHaveTextContent("12");
    await choose("太阳局");
    expect(screen.getByRole("img", { name: "太阳局六宫框轮盘" })).toHaveAttribute("data-sun-house", "4");
    expect(within(screen.getByRole("table")).getByText("太阳").closest("tr")!.cells[2]).toHaveTextContent("4");
    fireEvent.click(screen.getByRole("switch", { name: "缩略全览（六框小轮）" }));
    for (const label of ["子午局", "上升局", "太阳局", "月亮局", "交点局", "地球局"]) {
      expect(screen.getByRole("img", { name: `${label}六宫框轮盘` })).toBeVisible();
    }
    expect(within(screen.getByRole("table")).getByText("太阳").closest("tr")!.cells[2]).toHaveTextContent("4");
  });

  it("换出生资料后忽略旧请求的迟到结果", async () => {
    const old = deferred();
    calculateChartNative.mockImplementation(({ kind, params: p }: any) => kind === "astrology" ? Promise.resolve(natal(p)) :
      p.date === params.date ? old.promise : Promise.resolve(quant(40)));
    const view = panel();
    const next = { ...params, date: "2001-01-01" };
    view.rerender(<AuxiliarySixHousePanel natal={natal(next)} params={next} active />);
    expect(await within(await screen.findByRole("table")).findByText("丘比特")).toBeVisible();
    expect(within(screen.getByRole("table")).getByText("丘比特").closest("tr")!.cells[1]).toHaveTextContent("10°00′");
    await act(async () => old.resolve(quant(10)));
    expect(within(screen.getByRole("table")).getByText("丘比特").closest("tr")!.cells[1]).toHaveTextContent("10°00′");
    expect(within(screen.getByRole("table")).getByText("丘比特").closest("tr")!.cells[2]).toHaveTextContent("1");
  });

  it("失败可重试，缺少出生参数时不发送排盘请求", async () => {
    calculateChartNative.mockImplementationOnce(() => Promise.reject(new Error("连接失败")));
    const view = panel();
    expect(await screen.findByRole("alert")).toHaveTextContent("连接失败");
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(await screen.findByRole("table")).toBeVisible();
    view.unmount(); calculateChartNative.mockClear();
    render(<AuxiliarySixHousePanel natal={natal()} params={{ date: "2000-01-01" }} active />);
    expect(screen.getByRole("status")).toHaveTextContent("出生日期、时间、时区和经纬度");
    expect(calculateChartNative).not.toHaveBeenCalled();
  });

  it("工作台页签可用键盘切换，切走再返回保留所选框和全览；关闭六宫框后回到中点", async () => {
    const view = render(<AuxiliaryChartBoard chart={natal()} variant="quant" />);
    const six = screen.getByRole("tab", { name: "六宫框" });
    fireEvent.click(six);
    await screen.findByRole("img", { name: "子午局六宫框轮盘" });
    expect(within(screen.getByRole("tabpanel", { name: "六宫框" })).getByRole("table")).toBeVisible();
    await choose("太阳局");
    fireEvent.click(screen.getByRole("switch", { name: "缩略全览（六框小轮）" }));
    const count = calculateChartNative.mock.calls.filter(([request]) => request.kind === "germany").length;
    six.focus(); fireEvent.keyDown(six, { key: "Home" });
    expect(screen.getByRole("tab", { name: "行星中点" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: "六宫框" }));
    expect(screen.getByRole("combobox", { name: "六宫框选择" })).toHaveTextContent("太阳局");
    expect(screen.getByRole("switch", { name: "缩略全览（六框小轮）" })).toBeChecked();
    expect(calculateChartNative.mock.calls.filter(([request]) => request.kind === "germany")).toHaveLength(count);
    view.rerender(<AuxiliaryChartBoard chart={natal()} variant="harmonics" />);
    expect(screen.queryByRole("combobox", { name: "六宫框选择" })).not.toBeInTheDocument();
    view.rerender(<AuxiliaryChartBoard chart={natal()} variant="quant" />);
    expect(screen.getByRole("combobox", { name: "六宫框选择" })).toHaveTextContent("太阳局");
    expect(screen.getByRole("switch", { name: "缩略全览（六框小轮）" })).toBeChecked();
    act(() => { saveUranianDisplay({ showHouseFrames: false }); });
    expect(screen.queryByRole("tab", { name: "六宫框" })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "行星中点" })).toHaveAttribute("aria-selected", "true");
  });
});
