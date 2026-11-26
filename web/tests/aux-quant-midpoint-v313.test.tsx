import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";

vi.mock("../src/renderers/AstroWheel", () => ({ AstroWheel: () => <div role="img" aria-label="量化盘星盘" /> }));
vi.mock("../src/platform/tauriBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()),
  calculateChartNative: vi.fn(),
}));

import { AuxiliaryChartBoard } from "../src/renderers/AuxiliaryChartBoard";
import { AuxiliaryMidpointPanel } from "../src/renderers/auxiliary/AuxiliaryMidpointPanel";
import { calculateChartNative } from "../src/platform/tauriBridge";
import { saveUranianDisplay } from "../src/ai/original/astro/UranianDialStyle";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.mocked(calculateChartNative).mockReset(); saveUranianDisplay({ mpCoord: "lon" }); });

it("有界中点工作台把轮盘与可独立滚动的设置结果放在共享画布中", () => {
  saveUranianDisplay({ school: "classic", mpCoord: "lon" });
  const natal = { result: { chart: { objects: [{ id: "Sun", lon: 1 }], houses: [{ id: "House1", lon: 10 }] } } };
  render(<AuxiliaryMidpointPanel natal={natal} quant={{ midpoints: [], aspects: {} }} params={{}} natalLoading={false} natalError="" desktopFill />);
  const workspace = screen.getByLabelText("行星中点");
  expect(workspace).toHaveAttribute("data-workbench-height", "fill");
  expect(screen.getByLabelText("量化盘星盘").closest("[data-workbench-canvas]")).toHaveAttribute("data-workbench-canvas", "square");
  expect(screen.getByLabelText("中点设置与结果")).toHaveAttribute("data-workbench-inspector", "pane");
});

it("手机以星盘为主，参数和中点结果在抽屉中操作并在切换页签后保留", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
  sessionStorage.setItem("horosa.auxiliary.topTab", "midpoints");
  saveUranianDisplay({ school: "classic", mpCoord: "lon", showHouseFrames: true });
  const natal = { result: { chart: { objects: [{ id: "Sun", lon: 1 }], houses: [{ id: "House1", lon: 10 }] } } };
  const next = { result: { midpoints: [{ idA: "Sun", idB: "Moon", lon: 35, sign: "Taurus", signlon: 5 }],
    aspects: { Sun: [{ idA: "Mars", idB: "Venus", aspect: 90, delta: 0.2 }] } } };
  vi.mocked(calculateChartNative).mockReset().mockImplementation(async ({ kind }) => kind === "germany" ? next : natal);
  render(<AuxiliaryChartBoard chart={{ kind: "germany", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
    result: { ...natal.result, midpoints: [], aspects: {} } }} variant="quant" />);

  expect(screen.getByRole("img", { name: "量化盘星盘" })).toBeVisible();
  expect(screen.getByLabelText("中点年份")).not.toBeVisible();
  expect(screen.getByLabelText("中点列表")).not.toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "行星中点参数" }));
  const settings = screen.getByRole("dialog", { name: "行星中点参数" });
  fireEvent.change(within(settings).getByLabelText("中点年份"), { target: { value: "1991" } });
  fireEvent.blur(within(settings).getByLabelText("中点年份"));
  await waitFor(() => expect(vi.mocked(calculateChartNative).mock.calls.some(([arg]) => arg.kind === "germany" && arg.params.date === "1991-01-01")).toBe(true));
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "行星中点结果" }));
  const details = screen.getByRole("dialog", { name: "行星中点结果" });
  expect(await within(details).findByText("金牛")).toBeVisible();
  fireEvent.click(within(details).getByRole("tab", { name: "相位" }));
  expect(within(details).getByLabelText("中点相位列表")).toHaveTextContent("0.2°");
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("tab", { name: "90°中点盘" }));
  expect(screen.queryByRole("group", { name: "行星中点操作" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "行星中点" }));
  fireEvent.click(screen.getByRole("button", { name: "行星中点参数" }));
  expect(screen.getByLabelText("中点年份")).toHaveValue(1991);
  fireEvent.click(within(screen.getByRole("dialog", { name: "行星中点参数" })).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "行星中点结果" }));
  expect(within(screen.getByRole("dialog", { name: "行星中点结果" })).getByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true");
});

it("手机结果抽屉在重算和失败时给出状态，而不是显示空结果", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
  sessionStorage.setItem("horosa.auxiliary.topTab", "midpoints");
  saveUranianDisplay({ school: "classic", mpCoord: "lon", showHouseFrames: true });
  const natal = { result: { chart: { objects: [{ id: "Sun", lon: 1 }], houses: [{ id: "House1", lon: 10 }] } } };
  const pending: Array<(value: any) => void> = [];
  vi.mocked(calculateChartNative).mockReset().mockImplementation(() => new Promise(resolve => { pending.push(resolve); }));
  render(<AuxiliaryChartBoard chart={{ kind: "germany", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
    result: { ...natal.result, midpoints: [], aspects: {} } }} variant="quant" />);
  fireEvent.click(screen.getByRole("button", { name: "行星中点参数" }));
  fireEvent.click(screen.getByRole("button", { name: "中点时间前进" }));
  await waitFor(() => expect(pending).toHaveLength(2));
  fireEvent.click(within(screen.getByRole("dialog", { name: "行星中点参数" })).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "行星中点结果" }));
  let details = screen.getByRole("dialog", { name: "行星中点结果" });
  expect(within(details).getByRole("status")).toHaveTextContent("正在计算中点");
  expect(within(details).queryByText("没有可用的中点结果。")).not.toBeInTheDocument();
  await act(async () => {
    pending[0]({ result: { midpoints: [{ idA: "Sun", idB: "Moon", lon: 35, sign: "Taurus", signlon: 5 }], aspects: {} } });
    pending[1](natal);
  });
  expect(within(details).getByText("金牛")).toBeVisible();
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  vi.mocked(calculateChartNative).mockRejectedValue(new Error("连接失败"));
  fireEvent.click(screen.getByRole("button", { name: "行星中点参数" }));
  fireEvent.click(screen.getByRole("button", { name: "中点时间前进" }));
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("连接失败"));
  fireEvent.click(within(screen.getByRole("dialog", { name: "行星中点参数" })).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "行星中点结果" }));
  details = screen.getByRole("dialog", { name: "行星中点结果" });
  expect(within(details).getByRole("alert")).toHaveTextContent("连接失败");
});

it("行星中点页按后端结果展示星盘、按星座分组的中点和相位", () => {
  const chart = {
    kind: "germany",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
    result: {
      chart: { objects: [{ id: "Sun", lon: 280 }, { id: "Moon", lon: 170 }], houses: [{ id: "House1", lon: 100 }] },
      midpoints: [
        { idA: "Sun", idB: "Moon", lon: 3.5, sign: "Aries", signlon: 3.5 },
        { idA: "Mars", idB: "Venus", lon: 45.25, sign: "Taurus", signlon: 15.25 },
        { idA: "Sun", idB: "Kronos", lon: 46, sign: "Taurus", signlon: 16 },
      ],
      aspects: { Sun: [{ idA: "Mars", idB: "Venus", aspect: 90, delta: 0.2 }] },
      tnp: [],
    },
  } as any;
  render(<AuxiliaryChartBoard chart={chart} variant="quant" />);
  const workspace = screen.getByRole("tabpanel", { name: "行星中点" }).querySelector(".xy-workbench");
  expect(workspace).toHaveAttribute("data-workbench-columns", "chart-side");
  const settings = screen.getByLabelText("中点参数区");
  const results = screen.getByLabelText("中点结果区");
  expect(settings.parentElement).toBe(results.parentElement);
  expect(settings.parentElement?.parentElement).toBe(workspace);
  expect(workspace!.children).toHaveLength(2);
  expect(workspace!.children[0]).toHaveClass("quant-midpoint-wheel");
  expect(workspace!.children[1]).toHaveClass("quant-midpoint-side");
  expect(within(settings).getByLabelText("中点年份")).toBeVisible();
  expect(within(results).getByLabelText("中点列表")).toBeVisible();
  expect(screen.getByLabelText("量化盘星盘")).toBeInTheDocument();
  const list = screen.getByLabelText("中点列表");
  expect(within(list).getByText("白羊")).toBeInTheDocument();
  expect(within(list).getByText("金牛")).toBeInTheDocument();
  const rows = within(list).getAllByTestId("quant-midpoint-row");
  expect(within(rows[0]).getByRole("group", { name: "太阳 / 月亮" })).toBeInTheDocument();
  expect(within(rows[1]).getByRole("group", { name: "火星 / 金星" })).toBeInTheDocument();
  expect(rows[0]).toHaveAttribute("title", expect.stringContaining("太阳/月亮"));
  expect(within(rows[2]).getByRole("group", { name: "太阳 / 克洛诺斯" }).querySelector("svg path")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "相位" }));
  const aspects = screen.getByLabelText("中点相位列表");
  expect(aspects).toHaveTextContent("太阳");
  expect(within(aspects).getByRole("group", { name: "火星 / 金星" })).toBeInTheDocument();
  expect(aspects).toHaveTextContent("0.2°");
});

it("修改时间后同时重算中点和星盘，重复确认可重试", async () => {
  const natal = { result: { chart: { objects: [{ id: "Sun", lon: 1 }], houses: [{ id: "House1", lon: 10 }] } } };
  const next = { result: { midpoints: [{ idA: "Sun", idB: "Moon", lon: 35, sign: "Taurus", signlon: 5 }], aspects: {} } };
  vi.mocked(calculateChartNative).mockImplementation(async ({ kind }) => kind === "germany" ? next : natal);
  render(<AuxiliaryChartBoard chart={{ kind: "germany", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
    result: { ...natal.result, midpoints: [], aspects: {} } }} variant="quant" />);
  fireEvent.change(screen.getByLabelText("中点年份"), { target: { value: "1991" } });
  fireEvent.blur(screen.getByLabelText("中点年份"));
  await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(2));
  expect(vi.mocked(calculateChartNative).mock.calls.map(([arg]) => arg.kind).sort()).toEqual(["astrology", "germany"]);
  expect(vi.mocked(calculateChartNative).mock.calls[0][0].params.date).toBe("1991-01-01");
  expect(await screen.findByText("金牛")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "确定" }));
  await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(4));
});

it("切换赤经和赤纬时请求对应坐标并显示后端结果", async () => {
  vi.mocked(calculateChartNative).mockReset();
  const natal = { result: { chart: { objects: [{ id: "Sun", lon: 1 }], houses: [{ id: "House1", lon: 10 }] } } };
  vi.mocked(calculateChartNative).mockImplementation(async ({ kind, params }) => kind === "germany"
    ? { result: { midpoints: [], aspects: {}, coordMidpoints: { coord: params.mpCoord,
        midpoints: [{ idA: "Sun", idB: "Moon", value: params.mpCoord === "ra" ? 45.5 : -12.5 }],
        contacts: [{ id: "Mars", idA: "Sun", idB: "Moon", aspect: params.mpCoord === "ra" ? 90 : "contraParallel", delta: 0.25 }] } } }
    : natal);
  render(<AuxiliaryChartBoard chart={{ kind: "germany", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
    result: { ...natal.result, midpoints: [], aspects: {} } }} variant="quant" />);
  expect(screen.getByLabelText("南天星座")).toBeDisabled();
  chooseSelectValue("中点坐标", "ra");
  expect(await screen.findByText("30°–60°")).toBeInTheDocument();
  expect(screen.getByLabelText("中点列表")).toHaveTextContent("45°30′");
  expect(vi.mocked(calculateChartNative).mock.calls.find(([arg]) => arg.kind === "germany")?.[0]).toMatchObject({ fullGermany: true, params: { mpCoord: "ra" } });
  fireEvent.click(screen.getByRole("tab", { name: "相位" }));
  expect(screen.getByLabelText("中点相位列表")).toHaveTextContent("火星");
  expect(screen.getByLabelText("中点相位列表")).toHaveTextContent("0.25°");
  chooseSelectValue("中点坐标", "decl");
  expect(await screen.findByText("⥮")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "中点" }));
  expect(screen.getByLabelText("中点列表")).toHaveTextContent("南赤纬");
  expect(screen.getByLabelText("中点列表")).toHaveTextContent("南 12°30′");
});

it("南半球的南天星座与完整宫制选项参与两条重算", async () => {
  vi.mocked(calculateChartNative).mockReset();
  const natal = { result: { chart: { objects: [{ id: "Sun", lon: 1 }], houses: [{ id: "House1", lon: 10 }] } } };
  vi.mocked(calculateChartNative).mockImplementation(async ({ kind }) => kind === "germany" ? { result: { midpoints: [], aspects: {} } } : natal);
  render(<AuxiliaryChartBoard chart={{ kind: "germany", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: -33, longitude: 151 },
    result: { ...natal.result, midpoints: [], aspects: {} } }} variant="quant" />);
  chooseSelectValue("南天星座", "1");
  await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(2));
  expect(vi.mocked(calculateChartNative).mock.calls.every(([arg]) => arg.params.southchart === 1)).toBe(true);
  chooseSelectValue("中点分宫制", "13");
  await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(4));
  expect(vi.mocked(calculateChartNative).mock.calls.slice(2).every(([arg]) => arg.params.hsys === 13)).toBe(true);
});

