import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AstroPrimaryDirectionTable } from "../src/direction/AstroPrimaryDirectionTable";
import { PrimaryDirSpherePanel } from "../src/direction/AstroPrimarySkyOriginalPanels";
import { PdColumnModal } from "../src/direction/components/PdModals";
import { readPdSessionApplied } from "../src/direction/pdSettingsSession";
import { clearDirectionCalculationCacheSource, setDirectionCalculationCacheSource } from "../src/direction/directionCalculationCache";
import { TechniqueVisibility } from "../src/pages/technique/TechniqueVisibility";
import { chooseSelectElementValue, chooseSelectValue } from "./helpers/select";

const native = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({ isTauri: () => true, invokeUniversalBackendRpc: native.invoke }));

const BASE_PARAMS = { date: "1990/01/01", time: "12:00:00", zone: "+08:00", lat: "30N00", lon: "120E00" };
const makeChart = (date = "1990/01/01", patch: Record<string, unknown> = {}) => ({ params: { ...BASE_PARAMS, date, ...patch }, result: { chart: { objects: [{ id: "Sun", lon: 15 }] } } });
const DEFAULT_PD = { pd: [[8.5, "N_Saturn_0", "N_Sun_0", "Z", "1998-07-01 12:00:00"]] };
const expectLastParams = (params: Record<string, unknown>) =>
  waitFor(() => expect(native.invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining(params) })));
const typeAndBlur = (input: HTMLInputElement, value: string, focusFirst = false) => {
  if (focusFirst) fireEvent.focus(input);
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};
const clickTriggerClose = (trigger: HTMLElement) => {
  fireEvent.pointerDown(trigger, { pointerType: "mouse" }); fireEvent.pointerUp(trigger, { pointerType: "mouse" }); fireEvent.click(trigger);
};
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => { resolve = r; });
  return { promise, resolve };
}
function stubMobileMatchMedia() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
}
async function waitTableRegion(expectedDate = "1998-07-01 12:00:00") {
  const region = screen.getByRole("region", { name: "主限推运数据表格" });
  await waitFor(() => expect(within(region).getByText(expectedDate)).toBeTruthy());
  return region;
}

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); native.invoke.mockReset().mockResolvedValue(DEFAULT_PD); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks(); clearDirectionCalculationCacheSource(); });

describe("direction-primary-axis-independent-v313", () => {
  it("主限天球存储的 axisYears 不触发主限表额外请求或改变年数", async () => {
    const params = { date: "1990/01/01", time: "12:00:00", zone: "+08:00", lat: "30N15", lon: "120E10" };
    const calls = () => native.invoke.mock.calls.filter(([, args]) => args?.method === "primary_direction").map(([, args]) => args.params.pdYears);
    native.invoke.mockReset().mockResolvedValue({ pdlist: [[8, "N_Sun_0", "N_Mercury_0", "Z", "1998-01-01 12:00:00"]], projection: "ptolemy" });
    const activeChart = { params, result: { chart: { objects: [{ id: "Sun", lon: 280 }] } }, calculationId: "axis-revisit" };
    setDirectionCalculationCacheSource(activeChart.calculationId);
    localStorage.setItem("horosa.pdsphere.axisYears", "200");
    render(<AstroPrimaryDirectionTable chart={activeChart} chartParams={params} />);
    await screen.findByRole("button", { name: "已同步" });
    expect(calls()).toEqual([100]);
    expect(readPdSessionApplied(params)?.options.pdYears).toBe(100);
    expect(document.querySelectorAll(".xuanyu-pd-pixel-table tbody tr")).toHaveLength(1);
    expect(screen.queryByRole("region", { name: "主限真实事件生命时间轴" })).toBeNull();
    fireEvent.change(screen.getByLabelText("主限年数"), { target: { value: "13" } });
    fireEvent.click(screen.getByRole("button", { name: "重新计算" }));
    await waitFor(() => expect(readPdSessionApplied(params)?.options.pdYears).toBe(13));
    expect(calls()).toEqual([100, 13]);
  });
});

describe("direction-primary-custom-key-v313", () => {
  const chart = { params: { date: "1990/01/01", time: "12:00:00", zone: "+08:00", lat: "30n00", lon: "120e00" }, result: { chart: { objects: [{ id: "Sun", lon: 15 }] } } };
  async function desktopRate() {
    render(<AstroPrimaryDirectionTable chart={chart} />);
    await screen.findByRole("button", { name: "已同步" });
    fireEvent.click(screen.getByRole("button", { name: "更多参数" }));
    chooseSelectElementValue(screen.getByRole("combobox", { name: "主限时间钥匙" }), "User");
    return screen.getByLabelText("主限自定义时钥每年度数") as HTMLInputElement;
  }

  it("可逐字输入小数，失焦时限制范围并按显示值计算", async () => {
    const input = await desktopRate();
    fireEvent.focus(input); fireEvent.change(input, { target: { value: "0" } });
    fireEvent.change(input, { target: { value: "0." } }); expect(input.value).toBe("0.");
    typeAndBlur(input, "0.25"); expect(input.value).toBe("0.25");
    fireEvent.focus(input); fireEvent.change(input, { target: { value: "31" } }); expect(input.value).toBe("31");
    fireEvent.blur(input); expect(input.value).toBe("30.00");
    fireEvent.click(screen.getByRole("button", { name: "重新计算" }));
    await expectLastParams({ pdTimeKey: "User", pdTimeKeyCustom: 30 });
    typeAndBlur(input, "0.0001", true); expect(input.value).toBe("0.001");
    fireEvent.click(screen.getByRole("button", { name: "重新计算" }));
    await expectLastParams({ pdTimeKeyCustom: 0.001 });
    typeAndBlur(input, "2.5", true);
    fireEvent.focus(input); fireEvent.keyDown(input, { key: "ArrowUp" }); expect(input.value).toBe("2.51");
    fireEvent.keyDown(input, { key: "ArrowDown" }); expect(input.value).toBe("2.50");
  });

  it("清空已指定速率时显示默认值，发送未指定；继续输入 3 得到 13", async () => {
    const input = await desktopRate();
    typeAndBlur(input, "2.5", true);
    fireEvent.focus(input); fireEvent.change(input, { target: { value: "" } }); expect(input.value).toBe("1");
    fireEvent.blur(input); expect(input.value).toBe("1.00");
    fireEvent.click(screen.getByRole("button", { name: "重新计算" }));
    await expectLastParams({ pdTimeKey: "User", pdTimeKeyCustom: undefined });
    typeAndBlur(input, "2.5", true);
    fireEvent.focus(input); fireEvent.change(input, { target: { value: "" } }); expect(input.value).toBe("1");
    typeAndBlur(input, "13"); expect(input.value).toBe("13.00");
    fireEvent.focus(input); fireEvent.change(input, { target: { value: "" } }); expect(input.value).toBe("1");
    fireEvent.change(input, { target: { value: "" } }); expect(input.value).toBe("");
    fireEvent.keyDown(input, { key: "ArrowUp" }); expect(input.value).toBe("1.01");
    fireEvent.change(input, { target: { value: "31" } }); fireEvent.keyDown(input, { key: "ArrowDown" }); expect(input.value).toBe("1.00");
    fireEvent.change(input, { target: { value: "0" } }); fireEvent.keyDown(input, { key: "ArrowUp" }); expect(input.value).toBe("1.01");
    fireEvent.change(input, { target: { value: "-" } }); fireEvent.keyDown(input, { key: "ArrowUp" }); expect(input.value).toBe("1.02");
  });

  it("桌面自定义速率紧随度数 Key，Shift 方向键以 0.1 步进", async () => {
    const input = await desktopRate();
    expect(input.closest(".pd-tool-group")?.querySelector("label")?.textContent).toBe("弧度键值");
    typeAndBlur(input, "2.5", true);
    fireEvent.focus(input); fireEvent.keyDown(input, { key: "ArrowUp", shiftKey: true }); expect(input.value).toBe("2.60");
    fireEvent.keyDown(input, { key: "ArrowDown", shiftKey: true }); expect(input.value).toBe("2.50");
    fireEvent.change(input, { target: { value: "0.02" } }); fireEvent.keyDown(input, { key: "ArrowDown", shiftKey: true }); expect(input.value).toBe("0.001");
    fireEvent.click(screen.getByRole("button", { name: "重新计算" }));
    await expectLastParams({ pdTimeKeyCustom: 0.001 });
  });

  it("鼠标步进以最后有效速率为基准，限制上下边界", async () => {
    const input = await desktopRate();
    const up = screen.getByRole("button", { name: "增加主限自定义时钥每年度数" }), down = screen.getByRole("button", { name: "减少主限自定义时钥每年度数" });
    typeAndBlur(input, "2.5", true);
    fireEvent.focus(input); fireEvent.change(input, { target: { value: "31" } });
    fireEvent.pointerDown(up, { button: 0, pointerId: 1 }); fireEvent.pointerUp(up, { button: 0, pointerId: 1 }); expect(input.value).toBe("2.51");
    fireEvent.change(input, { target: { value: "0" } });
    fireEvent.pointerDown(down, { button: 0, pointerId: 2 }); fireEvent.pointerUp(down, { button: 0, pointerId: 2 }); expect(input.value).toBe("2.50");
    typeAndBlur(input, "0.001"); expect(down).toBeDisabled();
    typeAndBlur(input, "30", true); expect(up).toBeDisabled();
  });

  it("高精度速率步进不丢弃原有小数位", async () => {
    const input = await desktopRate();
    fireEvent.focus(input); fireEvent.change(input, { target: { value: "0.123456789123" } });
    fireEvent.keyDown(input, { key: "ArrowUp" }); expect(input.value).toBe("0.133456789123");
    fireEvent.keyDown(input, { key: "ArrowUp", shiftKey: true }); expect(input.value).toBe("0.233456789123");
    const down = screen.getByRole("button", { name: "减少主限自定义时钥每年度数" });
    fireEvent.pointerDown(down, { button: 0, pointerId: 1 }); fireEvent.pointerUp(down, { button: 0, pointerId: 1 }); expect(input.value).toBe("0.223456789123");
    fireEvent.click(screen.getByRole("button", { name: "重新计算" }));
    await expectLastParams({ pdTimeKeyCustom: 0.223456789123 });
  });

  it("按住步进后松开会停止重复", async () => {
    const input = await desktopRate();
    const up = screen.getByRole("button", { name: "增加主限自定义时钥每年度数" });
    typeAndBlur(input, "2.5", true);
    vi.useFakeTimers();
    try {
      fireEvent.pointerDown(up, { button: 0, pointerId: 1 }); expect(input.value).toBe("2.51");
      act(() => vi.advanceTimersByTime(600)); expect(input.value).toBe("2.52");
      act(() => vi.advanceTimersByTime(200)); expect(input.value).toBe("2.53");
      fireEvent.pointerUp(up, { button: 0, pointerId: 1 });
      act(() => vi.advanceTimersByTime(1000)); expect(input.value).toBe("2.53");
    } finally { vi.useRealTimers(); }
  });

  it("手机参数面板按相同范围处理并提交", async () => {
    render(<AstroPrimaryDirectionTable chart={chart} />);
    await screen.findByRole("button", { name: "已同步" });
    fireEvent.click(within(document.querySelector(".mobile-pd-compact-ribbon") as HTMLElement).getByRole("button", { name: "参数" }));
    const drawer = within(screen.getByRole("dialog", { name: "主限法运算参数配置" }));
    chooseSelectElementValue(drawer.getByLabelText("手机主限时间钥匙"), "User");
    const input = drawer.getByLabelText("手机主限自定义时钥每年度数") as HTMLInputElement;
    typeAndBlur(input, "0", true); expect(input.value).toBe("0.001");
    fireEvent.click(drawer.getByRole("button", { name: "确定并计算" }));
    await expectLastParams({ pdTimeKey: "User", pdTimeKeyCustom: 0.001 });
  });
});

describe("direction-primary-mobile-workbench-v3132", () => {
  it("手机默认展示事件卡片并可切换数据表，不附带冗余时间轴与事件盘 Dock", async () => {
    const params = { date: "1990/01/01", time: "12:00:00", zone: "+08:00", lat: "30n00", lon: "120e00" };
    native.invoke.mockReset().mockResolvedValue({ pdlist: [[8.4, "N_Sun_0", "N_Mercury_0", "Z", "1998-05-29 12:00:00"], [9.5, "N_Moon_0", "N_Sun_0", "Z", "1999-06-01 12:00:00"]], count: 2, projection: "ptolemy", limitations: [] });
    stubMobileMatchMedia();
    render(<AstroPrimaryDirectionTable chart={{ params, result: { chart: { objects: [{ id: "Sun", lon: 280 }] } } }} chartParams={params} />);
    const cards = await screen.findByRole("region", { name: "主限推运事件流卡片" });
    expect(within(cards).getAllByRole("article")).toHaveLength(2);
    expect(screen.queryByRole("region", { name: "主限真实事件生命时间轴" })).toBeNull();
    expect(screen.queryByRole("button", { name: "主限法时间轴" })).toBeNull();
    expect(screen.queryByRole("button", { name: "主限法事件盘" })).toBeNull();
    expect(within(cards).queryByRole("button", { name: /选择第1条主限事件法盘/ })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "数据表" }));
    const table = await screen.findByRole("region", { name: "主限推运数据表格" });
    expect(within(table).getByText("1998-05-29 12:00:00")).toBeInTheDocument();
  });
});

describe("direction-primary-sphere-mobile-v3132", () => {
  it("手机先显示天球，设置与时间轴分开，选真实事件后返回球面", async () => {
    const chart = { params: { date: "2000/01/01", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4 }, result: { chart: { objects: [{ id: "Sun", lon: 280 }, { id: "Moon", lon: 154 }] } } };
    native.invoke.mockReset().mockResolvedValue({
      frame: { armc: 276.95, phi: 39.9, eps: 23.44, epsMean: 23.44, jd: 2451545, pdMethod: "core_alchabitius", pdType: 0, pdTimeKey: "Ptolemy" },
      points: { N_Asc_0: { lon: 11, lat: 33, ra: 355, decl: 34, raZ: 10, declZ: 4, kind: "angle" }, S_Neptune_90: { lon: 110, lat: 0, ra: 112, decl: 21, raZ: 112, declZ: 21, kind: "aspect" } },
      circles: { N_Asc_0: { type: "horizon-east" } }, rows: [{ i: 0, arc: 1.12, prom: "S_Neptune_90", sig: "N_Asc_0", cat: "Z", date: "2001-02-14 01:06:59" }],
    });
    stubMobileMatchMedia();
    const view = render(<TechniqueVisibility.Provider value><PrimaryDirSpherePanel chart={chart} /></TechniqueVisibility.Provider>);
    const stage = await screen.findByLabelText("主限三维球面画布");
    expect(stage).toBeVisible(); expect(screen.queryByRole("group", { name: "主限三维控制" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "主限天球参数" }));
    let settings = screen.getByRole("dialog", { name: "主限天球参数" });
    expect(within(settings).getByRole("group", { name: "主限三维控制" })).toBeVisible();
    fireEvent.click(within(settings).getByRole("checkbox", { name: "主限三维显示赤道网格" }));
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "主限天球时间轴" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "主限天球时间轴" })).getByRole("button", { name: /主限事件 1/ }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "主限天球时间轴" })).toBeNull());
    expect(screen.getByLabelText("天球所选事件")).toHaveTextContent("2001-02-14");
    expect(screen.getByLabelText("主限三维球面画布")).toBe(stage);
    fireEvent.click(screen.getByRole("button", { name: "主限天球参数" }));
    settings = screen.getByRole("dialog", { name: "主限天球参数" });
    expect(within(settings).getByRole("checkbox", { name: "主限三维显示赤道网格" })).not.toBeChecked();
    view.rerender(<TechniqueVisibility.Provider value={false}><PrimaryDirSpherePanel chart={chart} /></TechniqueVisibility.Provider>);
    expect(screen.queryByRole("button", { name: "主限天球参数" })).toBeNull(); expect(screen.queryByRole("dialog", { name: "主限天球参数" })).toBeNull();
  });
});

describe("direction-primary-table-filter-v312", () => {
  const chart = makeChart("1990/01/01", { pdAntiscia: 1 });
  const response = { pd: [[8.5, "N_Saturn_0", "N_Sun_0", "Z", "1998-07-01 12:00:00"], [-9, "D_Saturn_90", "N_Moon_0", "Z", "1999-07-01 12:00:00"], [10, "S_Moon_60", "N_Sun_0", "Z", "2000-07-01 12:00:00"], [11, "A_Venus_0", "N_Moon_0", "Z", "2001-07-01 12:00:00"]] };
  const table = () => screen.getByRole("region", { name: "主限推运数据表格" });
  const dates = () => Array.from(table().querySelectorAll("tbody tr")).map(row => row.textContent || "");
  const openFilter = (name: string) => { fireEvent.click(within(table()).getByRole("button", { name })); return screen.getByRole("dialog", { name }); };
  beforeEach(() => { native.invoke.mockReset().mockResolvedValue(response); });

  it("本体只显示星体，相位不重复添加前缀符号", async () => {
    render(<AstroPrimaryDirectionTable chart={chart} />);
    await waitFor(() => expect(dates()).toHaveLength(4));
    const rows = table().querySelectorAll<HTMLTableRowElement>("tbody tr");
    expect(rows[0].cells[3].querySelector(".pd-source-readable")?.textContent).toBe("♄");
    expect(rows[0].cells[4].querySelector(".pd-source-readable")?.textContent).toBe("☉");
    expect(rows[1].cells[3].querySelector(".pd-source-readable")?.textContent).toBe("♄ 的 □90 度右相位处");
    expect(rows[0].cells[3].querySelector("[data-primary-source-glyph]")).toHaveAttribute("data-primary-source-glyph", "Saturn");
    expect(rows[0].cells[4].querySelector("[data-primary-source-glyph]")).toHaveAttribute("data-primary-source-glyph", "Sun");
    expect(rows[1].cells[3].querySelector("[data-primary-source-glyph]")).toHaveAttribute("data-primary-source-glyph", "Saturn");
    expect(rows[1].cells[3].querySelector(".pd-source-aspect")?.textContent).toBe("□");
    expect(rows[1].cells[3].querySelector(".pd-source-degree")?.textContent).toBe("90");
  });

  it("迫星多选取并集，应星和日期各列再取交集，重置后恢复", async () => {
    render(<AstroPrimaryDirectionTable chart={chart} />);
    await waitFor(() => expect(dates()).toHaveLength(4));
    let popup = openFilter("迫星筛选"); fireEvent.click(within(popup).getByLabelText("♄")); fireEvent.click(within(popup).getByLabelText("✶ 六合 60°")); fireEvent.click(within(popup).getByRole("button", { name: "确定" }));
    expect(dates()).toHaveLength(3); expect(dates().join(" ")).not.toContain("2001-07-01");
    popup = openFilter("应星筛选"); fireEvent.click(within(popup).getByLabelText("☉")); fireEvent.click(within(popup).getByRole("button", { name: "确定" }));
    expect(dates()).toHaveLength(2); expect(dates().join(" ")).not.toContain("1999-07-01");
    popup = openFilter("日期筛选"); fireEvent.change(within(popup).getByPlaceholderText("输入年份"), { target: { value: "2000" } }); fireEvent.click(within(popup).getByRole("button", { name: "搜索" }));
    expect(dates()).toHaveLength(1); expect(dates()[0]).toContain("2000-07-01");
    popup = openFilter("日期筛选"); fireEvent.click(within(popup).getByRole("button", { name: "重置" })); expect(within(popup).getByPlaceholderText("输入年份")).toHaveValue(""); expect(dates()).toHaveLength(1);
    fireEvent.click(within(popup).getByRole("button", { name: "搜索" })); expect(dates()).toHaveLength(2);
    popup = openFilter("应星筛选"); fireEvent.click(within(popup).getByRole("button", { name: "重置" })); expect(dates()).toHaveLength(2);
    fireEvent.click(within(popup).getByRole("button", { name: "确定" })); expect(dates()).toHaveLength(3);
    popup = openFilter("迫星筛选"); fireEvent.click(within(popup).getByRole("button", { name: "重置" })); expect(dates()).toHaveLength(3);
    fireEvent.click(within(popup).getByRole("button", { name: "确定" })); expect(dates()).toHaveLength(4);
  });

  it("关闭星体菜单时应用草稿，关闭日期菜单时保留已提交的筛选", async () => {
    render(<AstroPrimaryDirectionTable chart={chart} />);
    await waitFor(() => expect(dates()).toHaveLength(4));
    fireEvent.click(within(openFilter("迫星筛选")).getByLabelText("♄")); fireEvent.pointerDown(document.body); expect(dates()).toHaveLength(2);
    fireEvent.change(within(openFilter("日期筛选")).getByPlaceholderText("输入年份"), { target: { value: "1998" } }); fireEvent.pointerDown(document.body); expect(dates()).toHaveLength(2);
  });
});

describe("direction-primary-table-lens-v312", () => {
  const events = { pd: [[8.5, "D_Saturn_60", "N_Sun_0", "Z", "1998-07-01 12:00:00"]] };
  const points = { D_Saturn_60: { lon: 123.5, lat: -1.25, ra: 121.75, decl: 19.5, raZ: 122.25, declZ: 20 }, N_Sun_0: { lon: 270.25, lat: 0, ra: 271.5, decl: -23.5, raZ: 271.5, declZ: -23.5 } };
  async function firstCell() { return (await waitTableRegion()).querySelector(".promittor-cell-hoverable") as HTMLElement; }

  it("悬停 350 毫秒后按当前本命与主限设置取天球点表，显示两点和投影坐标", async () => {
    const sky = deferred<unknown>();
    native.invoke.mockImplementation((_e, p) => (p.method === "primary_direction" ? Promise.resolve(events) : sky.promise));
    render(<AstroPrimaryDirectionTable chart={makeChart()} />);
    const cell = await firstCell();
    expect(native.invoke.mock.calls.filter(([, p]) => p.method === "pd_sky_geometry")).toHaveLength(0);
    fireEvent.mouseEnter(cell); expect(screen.queryByRole("tooltip")).toBeNull();
    await waitFor(() => expect(screen.getByRole("tooltip").textContent).toContain("坐标载入中"), { timeout: 4000 });
    expect(native.invoke.mock.calls.find(([, p]) => p.method === "pd_sky_geometry")?.[1].params).toMatchObject({ date: "1990/01/01", lat: "30N00", lon: "120E00", pdProjection: "ptolemy" });
    sky.resolve({ points });
    await waitFor(() => expect(screen.getByRole("tooltip").textContent).toContain("λ=123°30′ β=-1°15′ · α=121°45′ δ=19°30′ · 投影α=122°15′ δ=20°00′"));
    expect(screen.getByRole("tooltip").textContent).toContain("λ=270°15′ β=0°00′");
    fireEvent.mouseLeave(cell); expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.mouseEnter(cell); await waitFor(() => expect(screen.getByRole("tooltip").textContent).toContain("λ=123°30′"));
    expect(native.invoke.mock.calls.filter(([, p]) => p.method === "pd_sky_geometry")).toHaveLength(1);
  });

  it("切换出生盘后丢弃旧请求的迟到结果，并为新盘重新取数", async () => {
    const oldSky = deferred<unknown>(), newSky = deferred<unknown>();
    native.invoke.mockImplementation((_e, p) => (p.method === "primary_direction" ? Promise.resolve(events) : p.params.date === "1990/01/01" ? oldSky.promise : newSky.promise));
    const view = render(<AstroPrimaryDirectionTable chart={makeChart()} />);
    fireEvent.mouseEnter(await firstCell());
    await waitFor(() => expect(native.invoke.mock.calls.some(([, p]) => p.method === "pd_sky_geometry")).toBe(true), { timeout: 4000 });
    view.rerender(<AstroPrimaryDirectionTable chart={makeChart("1991/01/01")} />);
    await waitFor(() => expect(native.invoke.mock.calls.filter(([, p]) => p.method === "primary_direction")).toHaveLength(2), { timeout: 4000 });
    await screen.findByRole("button", { name: "已同步" });
    fireEvent.mouseEnter(await firstCell());
    await waitFor(() => expect(native.invoke.mock.calls.filter(([, p]) => p.method === "pd_sky_geometry")).toHaveLength(2), { timeout: 4000 });
    oldSky.resolve({ points }); await waitFor(() => expect(screen.getByRole("tooltip").textContent).toContain("坐标载入中"), { timeout: 4000 });
    newSky.resolve({ points: { ...points, D_Saturn_60: { ...points.D_Saturn_60, lon: 42 } } });
    await waitFor(() => expect(screen.getByRole("tooltip").textContent).toContain("λ=42°00′"), { timeout: 4000 });
    expect(screen.getByRole("tooltip").textContent).not.toContain("λ=123°30′");
  });

  it("点表缺少某个 id 时明确显示，不伪造坐标", async () => {
    native.invoke.mockImplementation((_e, p) => (p.method === "primary_direction" ? Promise.resolve(events) : Promise.resolve({ points: {} })));
    render(<AstroPrimaryDirectionTable chart={makeChart()} />);
    fireEvent.mouseEnter(await firstCell());
    await waitFor(() => expect(screen.getByRole("tooltip").textContent).toContain("引擎点表无此 id"), { timeout: 4000 });
    expect(screen.getByRole("tooltip").textContent).not.toContain("λ=");
  });

  it("请求失败时显示原因，重新悬停可以重试", async () => {
    let calls = 0;
    native.invoke.mockImplementation((_e, p) => (p.method === "primary_direction" ? Promise.resolve(events) : ++calls === 1 ? Promise.reject(Error("服务暂不可用")) : Promise.resolve({ points })));
    render(<AstroPrimaryDirectionTable chart={makeChart()} />);
    const cell = await firstCell(); fireEvent.mouseEnter(cell);
    await waitFor(() => expect(screen.getByRole("tooltip").textContent).toContain("坐标加载失败：服务暂不可用"), { timeout: 4000 });
    fireEvent.mouseLeave(cell); fireEvent.mouseEnter(cell);
    await waitFor(() => expect(screen.getByRole("tooltip").textContent).toContain("λ=123°30′"), { timeout: 4000 });
    expect(calls).toBe(2);
  });
});

describe("direction-primary-table-poles-v312", () => {
  const events = { pd: [[8.5, "N_Saturn_0", "N_Sun_0", "Z", "1998-07-01 12:00:00"], [9.5, "N_Sun_0", "N_Asc_0", "Z", "1999-07-01 12:00:00"], [10, "N_Sun_0", "N_Vertex_0", "Z", "2000-07-01 12:00:00"]] };
  function showPole() {
    fireEvent.click(screen.getByRole("button", { name: "列" }));
    const modal = screen.getByText("显示列").closest(".pd-modal-dialog") as HTMLElement;
    fireEvent.click(within(modal).getByRole("checkbox", { name: "极点 Pole" })); fireEvent.click(within(modal).getByRole("button", { name: "关闭显示列" }));
  }

  it("仅在开列后请求真实极点，按应星关联并保留原版两位显示", async () => {
    const answer = deferred<unknown>();
    native.invoke.mockImplementation((_e, p) => (p.method === "primary_direction" ? Promise.resolve(events) : answer.promise));
    render(<AstroPrimaryDirectionTable chart={makeChart()} />);
    const region = await waitTableRegion();
    expect(native.invoke.mock.calls.filter(([, p]) => p.method === "pd_poles")).toHaveLength(0);
    showPole();
    await waitFor(() => expect(native.invoke.mock.calls.filter(([, p]) => p.method === "pd_poles")).toHaveLength(1));
    expect(native.invoke.mock.calls.find(([, p]) => p.method === "pd_poles")?.[1].params).toMatchObject({ date: "1990/01/01", lat: "30N00", lon: "120E00", pdProjection: "ptolemy", pdtype: 0 });
    expect(within(region).getAllByText("—").length).toBeGreaterThan(0);
    answer.resolve({ projection: "ptolemy", poles: { Sun: -12.3456, Asc: 30 } });
    await waitFor(() => expect(within(region).getByText("-12.35°")).toBeTruthy());
    expect(within(region).getByText("30.00°")).toBeTruthy();
    expect(within(region).getByText("2000-07-01 12:00:00").closest("tr")!.querySelector('[data-col="pole"]')?.textContent).toBe("—");
  });

  it("切换出生盘后旧极点迟到不覆盖新盘", async () => {
    const old = deferred<unknown>(), next = deferred<unknown>();
    native.invoke.mockImplementation((_e, p) => (p.method === "primary_direction" ? Promise.resolve(events) : p.params.date === "1990/01/01" ? old.promise : next.promise));
    const view = render(<AstroPrimaryDirectionTable chart={makeChart()} />);
    await waitTableRegion(); showPole();
    await waitFor(() => expect(native.invoke.mock.calls.filter(([, p]) => p.method === "pd_poles")).toHaveLength(1));
    view.rerender(<AstroPrimaryDirectionTable chart={makeChart("1991/01/01")} />);
    const region = await waitTableRegion();
    await waitFor(() => expect(native.invoke.mock.calls.filter(([, p]) => p.method === "pd_poles")).toHaveLength(2));
    old.resolve({ poles: { Sun: 11 } }); next.resolve({ poles: { Sun: 22 } });
    await waitFor(() => expect(within(region).getByText("22.00°")).toBeTruthy());
    expect(within(region).queryByText("11.00°")).toBeNull();
  });
});

describe("direction-primary-table-settings-v312", () => {
  const chart = makeChart();

  it("桌面年数取整并限制范围，显示与实际计算一致", async () => {
    render(<AstroPrimaryDirectionTable chart={chart} />);
    await screen.findByRole("button", { name: "已同步" });
    const input = document.querySelector(".xuanyu-pd-toolbar .pd-number-input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "12.5" } }); expect(input.value).toBe("13");
    fireEvent.click(screen.getByRole("button", { name: "重新计算" })); await expectLastParams({ pdYears: 13 });
    typeAndBlur(input, "0"); expect(input.value).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: "重新计算" })); await expectLastParams({ pdYears: 1 });
  });

  it("桌面自定义时钥在失焦后收敛到参考端范围并按显示值计算", async () => {
    render(<AstroPrimaryDirectionTable chart={chart} />);
    await screen.findByRole("button", { name: "已同步" });
    fireEvent.click(screen.getByRole("button", { name: "更多参数" }));
    chooseSelectElementValue(screen.getByRole("combobox", { name: "主限时间钥匙" }), "User");
    const input = screen.getByLabelText("主限自定义时钥每年度数") as HTMLInputElement;
    fireEvent.focus(input); fireEvent.change(input, { target: { value: "31" } }); expect(input.value).toBe("31");
    fireEvent.blur(input); expect(input.value).toBe("30.00");
    fireEvent.click(screen.getByRole("button", { name: "重新计算" })); await expectLastParams({ pdTimeKey: "User", pdTimeKeyCustom: 30 });
    typeAndBlur(input, "0.0001", true); expect(input.value).toBe("0.001");
    fireEvent.click(screen.getByRole("button", { name: "重新计算" })); await expectLastParams({ pdTimeKeyCustom: 0.001 });
    typeAndBlur(input, "", true); expect(input.value).toBe("1.00");
    fireEvent.click(screen.getByRole("button", { name: "重新计算" })); await expectLastParams({ pdTimeKeyCustom: undefined });
  });

  it("列、影响期和每页条数切换后能在重新进入时恢复，并允许原版最大 10 年", async () => {
    const view = render(<AstroPrimaryDirectionTable chart={chart} />);
    await waitTableRegion();
    fireEvent.click(screen.getByRole("button", { name: "列" }));
    const modal = screen.getByText("显示列").closest(".pd-modal-dialog") as HTMLElement;
    fireEvent.click(within(modal).getByRole("checkbox", { name: "影响期" }));
    const orb = within(modal).getByRole("spinbutton");
    fireEvent.change(orb, { target: { value: "7.5" } }); expect((orb as HTMLInputElement).value).toBe("7.5");
    fireEvent.click(within(modal).getByRole("button", { name: "关闭显示列" }));
    chooseSelectValue("每页显示条数", "100");
    expect(within(screen.getByRole("region", { name: "主限推运数据表格" })).getByText("影响期(±7.5年)")).toBeTruthy();
    view.unmount(); render(<AstroPrimaryDirectionTable chart={chart} />);
    await waitTableRegion();
    expect(screen.getByRole("combobox", { name: "每页显示条数" })).toHaveAttribute("data-value", "100");
    expect(within(screen.getByRole("region", { name: "主限推运数据表格" })).getByText("影响期(±7.5年)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "列" }));
    expect((within(screen.getByText("显示列").closest(".pd-modal-dialog") as HTMLElement).getByRole("spinbutton") as HTMLInputElement).value).toBe("7.5");
  });

  it("桌面和手机都不能关闭最后一个向运方向", async () => {
    render(<AstroPrimaryDirectionTable chart={chart} />);
    await waitTableRegion();
    const direct = screen.getByRole("checkbox", { name: "顺" }), converse = screen.getByRole("checkbox", { name: "逆" });
    fireEvent.click(converse); fireEvent.click(direct);
    expect(direct).toBeChecked(); expect(converse).not.toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "参数" }));
    const mobileDirect = screen.getByRole("checkbox", { name: "手机主限顺推" });
    fireEvent.click(mobileDirect); expect(mobileDirect).toBeChecked();
  });

  it("影响期小数可逐字编辑，失焦时才将越界或空值收敛至允许范围", () => {
    function Controls() {
      const [orb, setOrb] = React.useState(2.5);
      return <><output aria-label="已应用影响期">{orb}</output><PdColumnModal isOpen onClose={() => {}} visibleCols={["orb"]} setVisibleCols={() => {}} orbYears={orb} setOrbYears={setOrb} /></>;
    }
    render(<Controls />);
    const input = screen.getByRole("spinbutton") as HTMLInputElement, applied = screen.getByLabelText("已应用影响期");
    fireEvent.change(input, { target: { value: "0" } }); expect(input.value).toBe("0"); expect(applied.textContent).toBe("2.5");
    fireEvent.change(input, { target: { value: "0.5" } }); expect(input.value).toBe("0.5"); expect(applied.textContent).toBe("0.5");
    fireEvent.change(input, { target: { value: "11" } }); expect(input.value).toBe("11"); expect(applied.textContent).toBe("0.5");
    fireEvent.blur(input); expect(input.value).toBe("10"); expect(applied.textContent).toBe("10");
    typeAndBlur(input, ""); expect(input.value).toBe("0.25"); expect(applied.textContent).toBe("0.25");
  });

  it("桌面列设置依附按钮，重复点击、点击外部和 Escape 都能收起", async () => {
    render(<AstroPrimaryDirectionTable chart={chart} />);
    await waitTableRegion();
    const trigger = screen.getByRole("button", { name: "列" });
    vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue({ x: 600, y: 100, left: 600, top: 100, right: 652, bottom: 132, width: 52, height: 32, toJSON() {} });
    fireEvent.click(trigger);
    const panel = screen.getByRole("dialog", { name: "显示列" });
    expect(panel.closest(".pd-column-desktop")).toBeTruthy(); expect(panel.style.left).toBe("447px"); expect(panel.style.top).toBe("151px");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    clickTriggerClose(trigger); expect(screen.queryByRole("dialog", { name: "显示列" })).toBeNull();
    fireEvent.click(trigger); clickTriggerClose(document.body); expect(screen.queryByRole("dialog", { name: "显示列" })).toBeNull();
    fireEvent.click(trigger); screen.getByRole("dialog", { name: "显示列" });
    fireEvent.keyDown(document, { key: "Escape" }); expect(screen.queryByRole("dialog", { name: "显示列" })).toBeNull();
  });

  it("桌面扩展面板依附按钮，修改草稿不自动重算并可收起", async () => {
    render(<AstroPrimaryDirectionTable chart={chart} />);
    await waitTableRegion();
    const trigger = screen.getByRole("button", { name: /^扩展/ });
    vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue({ x: 600, y: 100, left: 600, top: 100, right: 652, bottom: 132, width: 52, height: 32, toJSON() {} });
    fireEvent.click(trigger);
    const panel = screen.getByRole("dialog", { name: "主限应星与迫星扩展" });
    expect(within(panel).getAllByRole("button", { name: "全选" })).toHaveLength(2);
    expect(within(panel).getAllByRole("button", { name: "清空" })).toHaveLength(2);
    expect(panel.closest(".pd-extension-desktop")).toBeTruthy(); expect(panel.style.left).toBe("266px"); expect(panel.style.top).toBe("151px");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(within(panel).getByRole("checkbox", { name: "下降 DSC" }));
    expect(screen.getByRole("button", { name: "重新计算" })).toBeEnabled();
    expect(within(screen.getByRole("region", { name: "主限推运数据表格" })).getByText("1998-07-01 12:00:00")).toBeTruthy();
    expect(native.invoke).toHaveBeenCalledTimes(1);
    clickTriggerClose(trigger); expect(screen.queryByRole("dialog", { name: "主限应星与迫星扩展" })).toBeNull();
    fireEvent.click(trigger); clickTriggerClose(document.body); expect(screen.queryByRole("dialog", { name: "主限应星与迫星扩展" })).toBeNull();
    fireEvent.click(trigger); screen.getByRole("dialog", { name: "主限应星与迫星扩展" });
    fireEvent.keyDown(document, { key: "Escape" }); expect(screen.queryByRole("dialog", { name: "主限应星与迫星扩展" })).toBeNull();
  });
});

describe("direction-primary-year-board-v313", () => {
  const params = { date: "1990/01/01", time: "12:00:00", zone: "+08:00", lat: "30N15", lon: "120E10" };
  const chart = { params, result: { chart: { objects: [{ id: "Sun", lon: 280 }] } } };
  beforeEach(() => { native.invoke.mockReset().mockResolvedValue({ pdlist: [[8.4, "N_Sun_0", "N_Mercury_0", "Z", "1998-05-29 12:00:00"]], count: 1, projection: "ptolemy", limitations: [] }); });

  it("桌面清空年数并继续输入后按实际显示值请求", async () => {
    render(<AstroPrimaryDirectionTable chart={chart} chartParams={params} />);
    await screen.findByRole("button", { name: "已同步" });
    const input = document.querySelector(".xuanyu-pd-toolbar .pd-number-input") as HTMLInputElement;
    fireEvent.focus(input); fireEvent.change(input, { target: { value: "" } }); expect(input.value).toBe("1");
    fireEvent.change(input, { target: { value: "12.5" } }); expect(input.value).toBe("13");
    fireEvent.click(screen.getByRole("button", { name: "重新计算" })); await expectLastParams({ pdYears: 13 });
  });

  it("手机年数与桌面一致归一化并发送显示值", async () => {
    render(<AstroPrimaryDirectionTable chart={chart} chartParams={params} />);
    await screen.findByRole("button", { name: "已同步" });
    fireEvent.click(within(document.querySelector(".mobile-pd-compact-ribbon") as HTMLElement).getByRole("button", { name: /参数/ }));
    const drawer = within(screen.getByRole("dialog", { name: "主限法运算参数配置" }));
    const input = drawer.getByLabelText("手机主限年数") as HTMLInputElement;
    fireEvent.focus(input); fireEvent.change(input, { target: { value: "" } }); expect(input.value).toBe("1");
    fireEvent.change(input, { target: { value: "12.5" } }); expect(input.value).toBe("13");
    fireEvent.click(drawer.getByRole("button", { name: "确定并计算" })); await expectLastParams({ pdYears: 13 });
  });
});
