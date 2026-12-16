import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const { calculateChartNative } = vi.hoisted(() => ({ calculateChartNative: vi.fn() }));
vi.mock("../src/platform/tauriBridge", async (importOriginal) => ({ ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()), calculateChartNative }));
vi.mock("../src/renderers/astro/AstroWheel", () => ({
  AstroWheel: ({ chartData, ariaLabel }: any) => (
    <div role="img" aria-label={ariaLabel || "量化盘星盘"} data-first-cusp={chartData?.result?.chart?.houses?.[0]?.lon} data-sun-house={chartData?.result?.chart?.objects?.find((p: any) => p.id === "Sun")?.house} />
  ),
}));

import { AuxiliaryChartBoard } from "../src/renderers/auxiliary/AuxiliaryChartBoard";
import { AuxiliaryMidpointPanel } from "../src/renderers/auxiliary/AuxiliaryMidpointPanel";
import { AuxiliarySixHousePanel } from "../src/renderers/auxiliary/AuxiliarySixHousePanel";
import { saveUranianDisplay } from "../src/ai/original/astro/UranianDialStyle";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";
import { chooseSelectValue } from "./helpers/select";

const NATAL_BASIC = { result: { chart: { objects: [{ id: "Sun", lon: 1 }], houses: [{ id: "House1", lon: 10 }] } } };
const NEXT_MP = { result: { midpoints: [{ idA: "Sun", idB: "Moon", lon: 35, sign: "Taurus", signlon: 5 }], aspects: { Sun: [{ idA: "Mars", idB: "Venus", aspect: 90, delta: 0.2 }] } } };
const makeBoardChart = (paramPatch: Record<string, any> = {}, resultPatch: Record<string, any> = {}) => ({
  kind: "germany",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, ...paramPatch },
  result: { ...NATAL_BASIC.result, midpoints: [], aspects: {}, ...resultPatch },
} as any);
const stubMobile = () => vi.stubGlobal("matchMedia", (q: string) => ({
  media: q, matches: q === "(max-width: 767px)" || q === "(max-width: 1023px)",
  addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
}));
const closeDlg = (name: string) => fireEvent.click(within(screen.getByRole("dialog", { name })).getByRole("button", { name: /关闭/ }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); calculateChartNative.mockReset(); saveUranianDisplay({ mpCoord: "lon" }); });

describe("aux-quant-midpoint-v313", () => {
  beforeEach(() => { resetStudioPreferencesForTest({ auxiliary: { mode: "pro", pinned: true } }); });

  it("有界中点工作台把轮盘与独立滚动画布放在 StudioWorkspaceShell 中", () => {
    saveUranianDisplay({ school: "classic", mpCoord: "lon" });
    render(<AuxiliaryMidpointPanel natal={NATAL_BASIC} quant={{ midpoints: [], aspects: {} }} params={{}} natalLoading={false} natalError="" desktopFill />);
    expect(screen.getByTestId("aux-midpoints-studio")).toHaveAttribute("data-studio-mode", "pro");
    expect(screen.getByLabelText("量化盘星盘").closest("[data-workbench-canvas]")).toHaveAttribute("data-workbench-canvas", "square");
    expect(screen.getByLabelText("中点结果区")).toBeVisible();
  });

  it("手机以星盘为主，参数在抽屉中操作、结果在线展示并在切换页签后保留", async () => {
    resetStudioPreferencesForTest();
    stubMobile();
    sessionStorage.setItem("xuanyu.auxiliary.topTab", "midpoints");
    saveUranianDisplay({ school: "classic", mpCoord: "lon", showHouseFrames: true });
    calculateChartNative.mockReset().mockImplementation(async ({ kind }) => (kind === "germany" ? NEXT_MP : NATAL_BASIC));
    render(<AuxiliaryChartBoard chart={makeBoardChart()} variant="quant" />);

    expect(screen.getByRole("img", { name: "量化盘星盘" })).toBeVisible();
    expect(screen.queryByLabelText("中点年份")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /中点参数/ }));
    const settings = screen.getByRole("dialog", { name: "时间与中点盘设" });
    fireEvent.change(within(settings).getByLabelText("中点年份"), { target: { value: "1991" } });
    fireEvent.blur(within(settings).getByLabelText("中点年份"));
    await waitFor(() => expect(calculateChartNative.mock.calls.some(([arg]) => arg.kind === "germany" && arg.params.date === "1991-01-01")).toBe(true));
    closeDlg("时间与中点盘设");

    fireEvent.click(screen.getByRole("radio", { name: /专业/ }));
    expect(await screen.findByText("金牛")).toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: "相位" }));
    expect(screen.getByLabelText("中点相位列表")).toHaveTextContent("0.2°");

    fireEvent.click(screen.getByRole("tab", { name: "90°中点盘" }));
    fireEvent.click(screen.getByRole("tab", { name: "行星中点" }));
    fireEvent.click(screen.getByRole("button", { name: /中点参数/ }));
    expect(screen.getByLabelText("中点年份")).toHaveValue(1991);
    closeDlg("时间与中点盘设");
    expect(screen.getByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true");
  });

  it("手机在重算和失败时给出状态，而不是显示空结果", async () => {
    resetStudioPreferencesForTest();
    stubMobile();
    sessionStorage.setItem("xuanyu.auxiliary.topTab", "midpoints");
    saveUranianDisplay({ school: "classic", mpCoord: "lon", showHouseFrames: true });
    const pending: Array<(value: any) => void> = [];
    calculateChartNative.mockReset().mockImplementation(() => new Promise(resolve => { pending.push(resolve); }));
    render(<AuxiliaryChartBoard chart={makeBoardChart()} variant="quant" />);
    fireEvent.click(screen.getByRole("button", { name: /中点参数/ }));
    fireEvent.click(screen.getByRole("button", { name: "中点时间前进" }));
    await waitFor(() => expect(pending).toHaveLength(2));
    closeDlg("时间与中点盘设");
    expect(within(screen.getByLabelText("中点结果区")).getByRole("status")).toHaveTextContent("正在计算中点");
    expect(screen.queryByText("没有可用的中点结果。")).not.toBeInTheDocument();
    await act(async () => { pending[0]({ result: { midpoints: NEXT_MP.result.midpoints, aspects: {} } }); pending[1](NATAL_BASIC); });
    fireEvent.click(screen.getByRole("radio", { name: /专业/ }));
    expect(screen.getByText("金牛")).toBeVisible();
    calculateChartNative.mockRejectedValue(new Error("连接失败"));
    fireEvent.click(screen.getByRole("button", { name: /中点参数/ }));
    fireEvent.click(screen.getByRole("button", { name: "中点时间前进" }));
    await waitFor(() => expect(screen.getAllByRole("alert").some(el => el.textContent?.includes("连接失败"))).toBe(true));
  });

  it("行星中点页按后端结果展示星盘、按星座分组的中点和相位", () => {
    const chart = makeBoardChart({}, {
      chart: { objects: [{ id: "Sun", lon: 280 }, { id: "Moon", lon: 170 }], houses: [{ id: "House1", lon: 100 }] },
      midpoints: [{ idA: "Sun", idB: "Moon", lon: 3.5, sign: "Aries", signlon: 3.5 }, { idA: "Mars", idB: "Venus", lon: 45.25, sign: "Taurus", signlon: 15.25 }, { idA: "Sun", idB: "Kronos", lon: 46, sign: "Taurus", signlon: 16 }],
      aspects: NEXT_MP.result.aspects, tnp: [],
    });
    render(<AuxiliaryChartBoard chart={chart} variant="quant" />);
    expect(within(screen.getByLabelText("中点参数区")).getByLabelText("中点年份")).toBeVisible();
    expect(within(screen.getByLabelText("中点结果区")).getByLabelText("中点列表")).toBeVisible();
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
    calculateChartNative.mockImplementation(async ({ kind }) => (kind === "germany" ? { result: { midpoints: NEXT_MP.result.midpoints, aspects: {} } } : NATAL_BASIC));
    render(<AuxiliaryChartBoard chart={makeBoardChart()} variant="quant" />);
    fireEvent.change(screen.getByLabelText("中点年份"), { target: { value: "1991" } });
    fireEvent.blur(screen.getByLabelText("中点年份"));
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(2));
    expect(calculateChartNative.mock.calls.map(([arg]) => arg.kind).sort()).toEqual(["astrology", "germany"]);
    expect(calculateChartNative.mock.calls[0][0].params.date).toBe("1991-01-01");
    expect(await screen.findByText("金牛")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "确定" }));
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(4));
  });

  it("切换赤经和赤纬时请求对应坐标并显示后端结果", async () => {
    calculateChartNative.mockReset().mockImplementation(async ({ kind, params }) =>
      kind === "germany" ? { result: { midpoints: [], aspects: {}, coordMidpoints: { coord: params.mpCoord, midpoints: [{ idA: "Sun", idB: "Moon", value: params.mpCoord === "ra" ? 45.5 : -12.5 }], contacts: [{ id: "Mars", idA: "Sun", idB: "Moon", aspect: params.mpCoord === "ra" ? 90 : "contraParallel", delta: 0.25 }] } } } : NATAL_BASIC,
    );
    render(<AuxiliaryChartBoard chart={makeBoardChart()} variant="quant" />);
    expect(screen.getByLabelText("南天星座")).toBeDisabled();
    chooseSelectValue("中点坐标", "ra");
    expect(await screen.findByText("30°–60°")).toBeInTheDocument();
    expect(screen.getByLabelText("中点列表")).toHaveTextContent("45°30′");
    expect(calculateChartNative.mock.calls.find(([arg]) => arg.kind === "germany")?.[0]).toMatchObject({ fullGermany: true, params: { mpCoord: "ra" } });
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
    calculateChartNative.mockReset().mockImplementation(async ({ kind }) => (kind === "germany" ? { result: { midpoints: [], aspects: {} } } : NATAL_BASIC));
    render(<AuxiliaryChartBoard chart={makeBoardChart({ latitude: -33, longitude: 151 })} variant="quant" />);
    chooseSelectValue("南天星座", "1");
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(2));
    expect(calculateChartNative.mock.calls.every(([arg]) => arg.params.southchart === 1)).toBe(true);
    chooseSelectValue("中点分宫制", "13");
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(4));
    expect(calculateChartNative.mock.calls.slice(2).every(([arg]) => arg.params.hsys === 13)).toBe(true);
  });
});

describe("aux-six-house-workbench", () => {
  const params = { date: "2000-01-01", time: "12:00:00", zone: "+08:00", lat: 39, lon: 116, hsys: 1, zodiacal: 0, tradition: 1 };
  const natal = (p = params) => ({ kind: "astrology", params: p, result: { chart: { objects: [{ id: "Sun", lon: 280 }, { id: "Moon", lon: 219 }, { id: "North Node", lon: 125 }, { id: "Asc", lon: 10, ra: 6.67486782524134 }, { id: "MC", lon: 275.62626709832205 }], houses: [] } } });
  const frame = (first: number) => ({ cusps: Array.from({ length: 12 }, (_, i) => (first + i * 30) % 360), equal: true });
  const quant = (cupido = 10) => ({ result: { tnp: [{ id: "Cupido", lon: cupido }], houseFrames: { frames: { meridian: frame(20), ascendant: frame(10), sun: frame(190), moon: frame(309), node: frame(125), earth: frame(180) } } } });
  const choose = async (label: string) => {
    fireEvent.click(screen.getByRole("combobox", { name: "六宫框选择" }));
    const option = await screen.findByRole("option", { name: label });
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
  };
  const panel = (p = params) => render(<AuxiliarySixHousePanel natal={natal(p)} params={p} active />);
  const deferred = () => {
    let resolve!: (v: any) => void, reject!: (r: any) => void;
    return { promise: new Promise<any>((y, n) => { resolve = y; reject = n; }), resolve, reject };
  };

  beforeEach(() => {
    localStorage.clear(); sessionStorage.clear(); calculateChartNative.mockReset();
    resetStudioPreferencesForTest({ auxiliary: { mode: "pro", pinned: true } });
    saveUranianDisplay({ school: "classic", showHouseFrames: true });
    calculateChartNative.mockImplementation(async ({ kind, params: p }: any) => (kind === "germany" ? quant() : natal(p)));
  });

  it("有界工作台的单轮与全览使用适合各自图形的画布", async () => {
    render(<AuxiliarySixHousePanel natal={natal()} params={params} active desktopFill />);
    const wheel = await screen.findByRole("img", { name: "子午局六宫框轮盘" });
    expect(screen.getByTestId("aux-sixhouses-studio")).toHaveAttribute("data-studio-mode", "pro");
    expect(wheel.closest("[data-workbench-canvas]")).toHaveAttribute("data-workbench-canvas", "square");
    expect(screen.getByRole("table")).toHaveAttribute("data-table-fit", "true");
    fireEvent.click(screen.getByRole("switch", { name: "缩略全览（六框小轮）" }));
    expect(screen.getByRole("img", { name: "子午局六宫框轮盘" }).closest("[data-workbench-canvas]")).toHaveAttribute("data-workbench-canvas", "flow");
  });

  it("手机先显示轮盘，设置抽屉与双模式判读保留所选宫框及页面切换状态", async () => {
    resetStudioPreferencesForTest();
    stubMobile();
    const view = panel();
    expect(await screen.findByRole("img", { name: "子午局六宫框轮盘" })).toBeVisible();
    expect(screen.getByTestId("aux-sixhouses-plain-deck")).toBeVisible();
    expect(screen.queryByRole("dialog", { name: "六宫框设置" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /宫框选择/ }));
    await choose("太阳局");
    closeDlg("六宫框设置");
    expect(screen.getByRole("img", { name: "太阳局六宫框轮盘" })).toHaveAttribute("data-sun-house", "4");
    expect(screen.getByLabelText("六宫框轴点")).toHaveTextContent("地平圈");
    fireEvent.click(screen.getByRole("radio", { name: /专业/ }));
    expect(within(screen.getByRole("table")).getByText("太阳").closest("tr")!.cells[2]).toHaveTextContent("4");
    view.rerender(<AuxiliarySixHousePanel natal={natal()} params={params} active={false} />);
    view.rerender(<AuxiliarySixHousePanel natal={natal()} params={params} active />);
    fireEvent.click(screen.getByRole("button", { name: /宫框选择/ }));
    expect(screen.getByRole("combobox", { name: "六宫框选择" })).toHaveTextContent("太阳局");
  });

  it("独立取本命点和宫框，以返回的宫头绘制标准盘，表格包含虚星并支持切框与六轮全览", async () => {
    panel();
    expect(await screen.findByRole("img", { name: "子午局六宫框轮盘" })).toHaveAttribute("data-first-cusp", "20");
    const axes = screen.getByLabelText("六宫框轴点");
    const horizon = within(axes).getByText("地平圈").parentElement!, meridian = within(axes).getByText("子午圈").parentElement!;
    expect(within(horizon).getByLabelText(/白羊座\s*10°00′/)).toBeVisible();
    expect(within(horizon).getByLabelText(/天秤座\s*10°00′/)).toBeVisible();
    expect(within(meridian).getByLabelText(/摩羯座\s*5°38′/)).toBeVisible();
    expect(within(meridian).getByLabelText(/巨蟹座\s*5°38′/)).toBeVisible();
    expect(axes).toHaveTextContent("卯酉圈");
    expect(axes).toHaveTextContent("东点");
    expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ kind: "astrology", fullAstrology: true, params: expect.objectContaining({ date: params.date, time: params.time, lat: 39, lon: 116, tradition: false }) }));
    expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ kind: "germany", fullGermany: true, params: expect.objectContaining({ date: params.date, time: params.time, lat: 39, lon: 116, school: "classic", frames: true }) }));
    const cupido = within(screen.getByRole("table")).getByText("丘比特").closest("tr")!;
    expect(cupido.cells[1]).toHaveTextContent("10°00′");
    expect(cupido.cells[2]).toHaveTextContent("12");
    await choose("太阳局");
    expect(screen.getByRole("img", { name: "太阳局六宫框轮盘" })).toHaveAttribute("data-sun-house", "4");
    expect(within(screen.getByRole("table")).getByText("太阳").closest("tr")!.cells[2]).toHaveTextContent("4");
    fireEvent.click(screen.getByRole("switch", { name: "缩略全览（六框小轮）" }));
    for (const label of ["子午局", "上升局", "太阳局", "月亮局", "交点局", "地球局"]) expect(screen.getByRole("img", { name: `${label}六宫框轮盘` })).toBeVisible();
    expect(within(screen.getByRole("table")).getByText("太阳").closest("tr")!.cells[2]).toHaveTextContent("4");
  });

  it("换出生资料后忽略旧请求的迟到结果", async () => {
    const old = deferred();
    calculateChartNative.mockImplementation(({ kind, params: p }: any) => kind === "astrology" ? Promise.resolve(natal(p)) : p.date === params.date ? old.promise : Promise.resolve(quant(40)));
    const view = panel(), next = { ...params, date: "2001-01-01" };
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
    view.unmount();
    calculateChartNative.mockClear();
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
    const count = calculateChartNative.mock.calls.filter(([r]) => r.kind === "germany").length;
    const sixNow = screen.getByRole("tab", { name: "六宫框" });
    sixNow.focus();
    fireEvent.keyDown(sixNow, { key: "Home" });
    expect(screen.getByRole("tab", { name: "行星中点" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: "六宫框" }));
    expect(screen.getByRole("combobox", { name: "六宫框选择" })).toHaveTextContent("太阳局");
    expect(screen.getByRole("switch", { name: "缩略全览（六框小轮）" })).toBeChecked();
    expect(calculateChartNative.mock.calls.filter(([r]) => r.kind === "germany")).toHaveLength(count);
    view.rerender(<AuxiliaryChartBoard chart={natal()} variant="harmonics" />);
    expect(screen.queryByRole("combobox", { name: "六宫框选择" })).not.toBeInTheDocument();
    view.rerender(<AuxiliaryChartBoard chart={natal()} variant="quant" />);
    expect(screen.getByRole("combobox", { name: "六宫框选择" })).toHaveTextContent("太阳局");
    expect(screen.getByRole("switch", { name: "缩略全览（六框小轮）" })).toBeChecked();
    act(() => { saveUranianDisplay({ showHouseFrames: false }); });
    expect(screen.getByRole("tab", { name: "六宫框" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("combobox", { name: "六宫框选择" })).toHaveTextContent("太阳局");
  });
});
