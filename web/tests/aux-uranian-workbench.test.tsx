import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const { calculateChartNative, invokeAstroPredictiveNative, listLocal, getLocal } = vi.hoisted(() => ({ calculateChartNative: vi.fn(), invokeAstroPredictiveNative: vi.fn(), listLocal: vi.fn(), getLocal: vi.fn() }));
vi.mock("../src/renderers/astro/AstroWheel", () => ({ AstroWheel: () => <div role="img" aria-label="量化盘星盘" /> }));
vi.mock("../src/platform/tauriBridge", async (importOriginal) => ({ ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()), calculateChartNative, invokeUniversalBackendRpc: vi.fn(), isTauri: () => false }));
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative }));
vi.mock("../src/archive/repository", () => ({ archiveRepository: { listLocal, getLocal } }));

import { AuxiliaryChartBoard } from "../src/renderers/auxiliary/AuxiliaryChartBoard";
import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";
import { schoolComparisonRows } from "../src/ai/original/astro/UranianSchools";
import { schoolComparisonRows as helpSchoolComparisonRows } from "../src/renderers/help/helpLocalSources";
import { partnerFromChartParams } from "../src/platform/relative/relativeMobile";
import { saveUranianDisplay } from "../src/ai/original/astro/UranianDialStyle";
import { chooseSelectValue } from "./helpers/select";

const BASE_PARAMS = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 };
const BASE_QUANT = { tnp: [], midpoints: [], declination: { decls: {}, parallel: [], contraParallel: [] } };
const NATAL_178 = { kind: "germany", params: BASE_PARAMS, result: { chart: { objects: [{ id: "Sun", lon: 178 }, { id: "Moon", lon: 180 }], angles: [{ id: "Asc", lon: 12 }, { id: "MC", lon: 100 }] }, tnp: [{ id: "Cupido", lon: 42 }], midpoints: [], declination: BASE_QUANT.declination } } as any;
const svgTitles = (svg: Element) => Array.from(svg.querySelectorAll("title")).map(el => el.textContent || "");
const tab = (name: string | RegExp) => fireEvent.click(screen.getByRole("tab", { name }));
const sw = (name: string | RegExp) => fireEvent.click(screen.getByRole("switch", { name }));
const btn = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const closeDlg = (name: string) => fireEvent.click(within(screen.getByRole("dialog", { name })).getByRole("button", { name: "关闭" }));
const mountBoard = (c: any = NATAL_178) => { const v = render(<AuxiliaryChartBoard chart={c} variant="quant" />); tab("90°中点盘"); return v; };
const stubMobile = () => vi.stubGlobal("matchMedia", (q: string) => ({ media: q, matches: q === "(max-width: 767px)", addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); vi.clearAllMocks(); calculateChartNative.mockReset(); invokeAstroPredictiveNative.mockReset(); listLocal.mockReset().mockResolvedValue([]); getLocal.mockReset().mockResolvedValue(null); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("aux-uranian-collapse-v313", () => {
  const natal = { params: BASE_PARAMS, result: { chart: { objects: [{ id: "Sun", lon: 280 }, { id: "Moon", lon: 328 }, { id: "Asc", lon: 15 }, { id: "MC", lon: 279 }] } } };
  const mount = () => render(<UranianDialPanel natal={natal} quant={BASE_QUANT} params={BASE_PARAMS} loading={false} error="" />);

  it("量化设置卡片收起后重开仍保持收起，可重新展开操作", () => {
    const first = mount();
    fireEvent.click(within(screen.getByLabelText("量化盘设置")).getByText("盘式与盘基"));
    first.unmount(); mount();
    const restored = screen.getByLabelText("量化盘设置");
    expect(within(restored).queryByRole("radio", { name: "折叠盘" })).not.toBeInTheDocument();
    fireEvent.click(within(restored).getByRole("button", { name: "盘式与盘基" }));
    expect(within(restored).getByRole("radio", { name: "折叠盘" })).toBeVisible();
  });

  it("量化读数卡片的展开状态随页面切换和重开保留", async () => {
    const first = mount();
    const readout = screen.getByText(/指针读数/).closest("details")!;
    expect(readout).toHaveAttribute("open");
    fireEvent.click(screen.getByText(/指针读数/));
    await waitFor(() => expect(readout).not.toHaveAttribute("open"));
    tab("中点"); tab("读数");
    expect(screen.getByText(/指针读数/).closest("details")).not.toHaveAttribute("open");
    first.unmount(); mount();
    expect(screen.getByText(/指针读数/).closest("details")).not.toHaveAttribute("open");
  });

  it("校时与虚星卡片默认收起，按用户选择独立恢复", async () => {
    const first = mount();
    tab("校时");
    const rectify = screen.getByText(/校时 · 只读预览/).closest("details")!;
    expect(rectify).not.toHaveAttribute("open");
    fireEvent.click(screen.getByText(/校时 · 只读预览/));
    await waitFor(() => expect(rectify).toHaveAttribute("open"));
    tab("虚星");
    const ref = screen.getByLabelText("虚星参考"), lex = screen.getByLabelText("含义词典");
    expect(ref).not.toHaveAttribute("open"); expect(lex).not.toHaveAttribute("open");
    fireEvent.click(screen.getByText(/含义词典 · 检索/));
    await waitFor(() => expect(lex).toHaveAttribute("open"));
    first.unmount(); mount();
    expect(screen.getByLabelText("虚星参考")).not.toHaveAttribute("open");
    expect(screen.getByLabelText("含义词典")).toHaveAttribute("open");
    tab("校时");
    expect(screen.getByText(/校时 · 只读预览/).closest("details")).toHaveAttribute("open");
  });

  it("开启差值表或赤纬接触时会展开相应卡片", () => {
    localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ showDiffList: false, showDeclination: false, openPanels: [] }));
    mount();
    sw(/差值表/); tab("太阳弧"); expect(screen.getByText(/差值表 ·/).closest("details")).toHaveAttribute("open");
    sw(/赤纬接触/); tab("接触"); expect(screen.getByText(/赤纬接触 ·/).closest("details")).toHaveAttribute("open");
  });

  it("中点树关闭扫描后仍显示空卡片，启用时展示枢纽并默认展开前三个节点", () => {
    localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ showPicture: false, onlyPersonal: false }));
    const aligned = { params: BASE_PARAMS, result: { chart: { objects: ["Sun", "Moon", "Mercury", "Venus", "Mars", "Asc", "MC"].map(id => ({ id, lon: 0 })) } } };
    render(<UranianDialPanel natal={aligned} quant={BASE_QUANT} params={BASE_PARAMS} loading={false} error="" />);
    const readings = screen.getByLabelText("量化盘读数");
    expect(within(readings).getByText("中点树")).toBeVisible();
    expect(within(readings).getByText(/容许度内暂无中点结构/)).toBeVisible();
    sw("中点树扫描");
    const tree = within(readings).getByText("中点树").closest("details")!;
    const branches = Array.from(tree.querySelectorAll("details"));
    expect(branches.length).toBeGreaterThan(3);
    expect(branches.slice(0, 3).every(b => b.hasAttribute("open"))).toBe(true);
    expect(within(tree).getAllByText("枢纽")).toHaveLength(3);
  });
});

describe("aux-uranian-dial-layers-v313", () => {
  it("把真实角点和虚星画入本命盘，并让太阳弧和虚星开关作用于盘面", async () => {
    calculateChartNative.mockResolvedValue({ result: NATAL_178.result });
    mountBoard();
    const dial = screen.getByRole("img", { name: "量化折叠盘" });
    expect(svgTitles(dial).some(s => s.includes("上升"))).toBe(true);
    await waitFor(() => expect(svgTitles(dial).some(s => s.includes("丘比特"))).toBe(true));
    sw("太阳弧"); expect(svgTitles(dial).some(s => s.includes("太阳弧 · 太阳"))).toBe(true);
    sw("TNP 虚星"); expect(svgTitles(dial).some(s => s.includes("丘比特"))).toBe(false);
  });

  it("行运以选定时刻请求真实盘，旧请求晚到不会覆盖新环", async () => {
    const delayed: Array<(value: any) => void> = [];
    calculateChartNative.mockImplementation(({ kind, name, params }) => name === "量化盘" ? Promise.resolve({ result: NATAL_178.result }) : params.date !== "2024-01-02" ? new Promise(r => delayed.push(r)) : Promise.resolve(kind === "astrology" ? { result: { chart: { objects: [{ id: "Sun", lon: 45 }], angles: [] } } } : { result: { tnp: [] } }));
    mountBoard();
    sw("行运");
    await waitFor(() => expect(delayed).toHaveLength(2));
    fireEvent.doubleClick(screen.getByRole("button", { name: "行运时刻" }));
    fireEvent.change(screen.getByLabelText("行运时刻快捷时间"), { target: { value: "20240102123400" } });
    const transitCalls = () => calculateChartNative.mock.calls.filter(([p]) => p.name === "量化盘行运" || p.name === "量化盘行运中点");
    await waitFor(() => expect(transitCalls()).toHaveLength(4));
    const dial = screen.getByRole("img", { name: "量化折叠盘" });
    await waitFor(() => expect(svgTitles(dial).some(s => s.includes("行运 · 太阳"))).toBe(true));
    const dot = () => { const c = Array.from(dial.querySelectorAll("title")).find(el => el.textContent?.includes("行运 · 太阳"))?.parentElement?.previousElementSibling; return [c?.getAttribute("cx"), c?.getAttribute("cy")]; };
    const newPosition = dot();
    expect(transitCalls().slice(-2).every(([p]) => p.params.date === "2024-01-02" && p.params.time === "12:34:00")).toBe(true);
    await act(async () => { delayed[0]({ result: { chart: { objects: [{ id: "Sun", lon: 10 }] } } }); delayed[1]({ result: { tnp: [] } }); });
    expect(dot()).toEqual(newPosition);
  });

  it("东点、宿命点和赤纬接触使用后端数据，容许度调整会更新接触", async () => {
    const withExtras = { ...NATAL_178, result: { ...NATAL_178.result, houseFrames: { eastPoint: 12, vertex: 30 }, declination: { decls: { Sun: 10, Moon: 10.5, Mars: -10.8 }, parallel: [{ a: "Sun", b: "Moon", decA: 10, decB: 10.5, delta: 0.5 }], contraParallel: [{ a: "Sun", b: "Mars", decA: 10, decB: -10.8, delta: 0.8 }] } } };
    calculateChartNative.mockImplementation(({ params }) => Promise.resolve({ result: params.orb === 0.5 ? { ...withExtras.result, declination: { ...withExtras.result.declination, contraParallel: [] } } : withExtras.result }));
    mountBoard(withExtras);
    const dial = screen.getByRole("img", { name: "量化折叠盘" });
    expect(svgTitles(dial).some(s => s.includes("东点"))).toBe(false);
    sw("东点 赤道上升"); sw("宿命点 Vertex");
    await waitFor(() => expect(svgTitles(dial).some(s => s.includes("东点"))).toBe(true));
    expect(svgTitles(dial).some(s => s.includes("宿命点"))).toBe(true);
    tab("接触");
    expect(screen.getByText(/太阳 ∥ 月亮/)).toBeInTheDocument();
    expect(screen.getByText(/太阳 ⥮ 火星/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("slider", { name: "容许度" }), { target: { value: "0.5" } });
    await waitFor(() => expect(screen.getByText(/太阳 ∥ 月亮/)).toBeInTheDocument());
    expect(screen.queryByText(/太阳 ⥮ 火星/)).not.toBeInTheDocument();
  });

  it("次限推运按目标时刻请求真实位置，并丢弃迟到的旧结果", async () => {
    const delayed: Array<(value: any) => void> = [];
    invokeAstroPredictiveNative.mockImplementation((_ep, req) => req.params.targetDate !== "2024-01-02" ? new Promise(r => delayed.push(r)) : Promise.resolve({ methods: [{ method: "secondary", positions: [{ id: "Sun", lon: 45 }] }] }));
    mountBoard();
    sw("次限推运");
    await waitFor(() => expect(delayed.length).toBeGreaterThan(0));
    fireEvent.doubleClick(screen.getByRole("button", { name: "推运目标时刻" }));
    fireEvent.change(screen.getByLabelText("推运目标时刻快捷时间"), { target: { value: "20240102030400" } });
    await waitFor(() => expect(invokeAstroPredictiveNative).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({ method: "progressions", params: expect.objectContaining({ targetDate: "2024-01-02", targetTime: "03:04:00" }) })));
    const dial = screen.getByRole("img", { name: "量化折叠盘" });
    await waitFor(() => expect(svgTitles(dial).some(s => s.includes("次限推运 · 太阳"))).toBe(true));
    await act(async () => { delayed.forEach(r => r({ methods: [{ method: "secondary", positions: [{ id: "Moon", lon: 20 }] }] })); });
    expect(svgTitles(dial).some(s => s.includes("次限推运 · 月亮"))).toBe(false);
  });

  it("行运地点仅在经纬度同时填写时覆盖两种请求，清空或更换本命后恢复本命地点", async () => {
    calculateChartNative.mockImplementation(({ kind }) => Promise.resolve(kind === "astrology" ? { result: { chart: { objects: [{ id: "Sun", lon: 45 }], angles: [] } } } : { result: { tnp: [] } }));
    const view = mountBoard();
    sw("行运");
    const transitCalls = () => calculateChartNative.mock.calls.filter(([p]) => p.name === "量化盘行运" || p.name === "量化盘行运中点");
    const expectLatest = async (min: number, expected: Record<string, unknown>) => waitFor(() => {
      const calls = transitCalls();
      expect(calls.length).toBeGreaterThanOrEqual(min);
      const latest = calls.slice(-2).map(([r]) => r);
      expect(latest.map(r => r.name).sort()).toEqual(["量化盘行运", "量化盘行运中点"].sort());
      for (const r of latest) expect(r.params).toMatchObject(expected);
    });
    await expectLatest(2, { latitude: 30, longitude: 120 });
    const lat = screen.getByLabelText("行运纬度"), lon = screen.getByLabelText("行运经度");
    fireEvent.change(lat, { target: { value: "0" } }); await expectLatest(4, { latitude: 30, longitude: 120 });
    fireEvent.change(lon, { target: { value: "-73.985" } }); await expectLatest(6, { latitude: 0, longitude: -73.985, lat: "0n00:00", lon: "73w59:06" });
    fireEvent.change(lat, { target: { value: "" } }); await expectLatest(8, { latitude: 30, longitude: 120 });
    fireEvent.change(lat, { target: { value: "40.75" } }); await expectLatest(10, { latitude: 40.75, longitude: -73.985 });
    view.rerender(<AuxiliaryChartBoard chart={{ ...NATAL_178, params: { ...NATAL_178.params, date: "1991-01-01", latitude: 35, longitude: 139 } }} variant="quant" />);
    await expectLatest(12, { latitude: 35, longitude: 139 });
    await waitFor(() => expect(calculateChartNative.mock.calls.some(([r]) => r.name === "量化盘" && r.params.date === "1991-01-01")).toBe(true));
    expect(screen.getByLabelText("行运纬度")).toHaveValue(null);
    expect(screen.getByLabelText("行运经度")).toHaveValue(null);
  });
});

describe("aux-uranian-dial-options-v313", () => {
  const chart = { kind: "germany", params: BASE_PARAMS, result: { chart: { objects: [{ id: "Sun", lon: 178 }, { id: "Moon", lon: 180 }] }, tnp: [], midpoints: [] } };

  it("90度盘的盘基改变实际星位投影，三种盘式各自绘制对应盘面", () => {
    mountBoard(chart);
    const folded = screen.getByRole("img", { name: "量化折叠盘" });
    const sunDot = () => { const d = Array.from(folded.querySelectorAll("title")).find(el => el.textContent?.includes("本命 · 太阳"))?.parentElement?.previousElementSibling; return [d?.getAttribute("cx"), d?.getAttribute("cy")]; };
    const h4 = sunDot(); expect(h4.every(Boolean)).toBe(true);
    btn("H8 45°"); expect(sunDot()).not.toEqual(h4);
    fireEvent.click(screen.getByRole("radio", { name: "模数盘" })); expect(screen.getByRole("img", { name: "量化模数盘" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "宇宙图" })); expect(within(screen.getByRole("img", { name: "量化宇宙图" })).getAllByText(/太阳/).length).toBeGreaterThan(0);
  });

  it("新盘基在修改其他设置并重新打开后仍保留，结果区不显示错误的未取数工具条", () => {
    const first = mountBoard(chart);
    chooseSelectValue("盘基（模数）", "72");
    sw("TNP 虚星");
    expect(screen.queryByRole("toolbar", { name: "结果工具条" })).not.toBeInTheDocument();
    first.unmount(); mountBoard(chart);
    expect(screen.getByRole("combobox", { name: "盘基（模数）" })).toHaveAttribute("data-value", "72");
  });

  it("流派对照展示实际预设，帮助页使用同一数据并可关闭对照", () => {
    mountBoard(chart); btn("流派对照");
    const table = within(screen.getByRole("dialog", { name: "四流派设置对照（随预设实值派生）" })).getByRole("table");
    for (const row of schoolComparisonRows()) expect(within(table).getByRole("row", { name: [row.k, row.classic, row.pure, row.uranian, row.cosmo].join(" ") })).toBeVisible();
    expect(helpSchoolComparisonRows()).toEqual(schoolComparisonRows());
    expect(schoolComparisonRows().find((row: any) => row.k === "图形星历盘基")?.classic).toBe("90°");
    closeDlg("四流派设置对照（随预设实值派生）");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("aux-uranian-mobile-workbench", () => {
  it("有界桌面中点盘使用共享方形画布并保留参数和读数", async () => {
    saveUranianDisplay({ school: "classic", dialStyle: "folded", activeRightTab: "reading", showTransit: false, synastryPeople: [] });
    const natal = { result: { chart: { objects: [{ id: "Sun", lon: 178 }, { id: "Moon", lon: 180 }], houses: [] } } };
    calculateChartNative.mockImplementation(async ({ kind }) => (kind === "germany" ? { result: { tnp: [], midpoints: [] } } : natal));
    const { container } = render(<UranianDialPanel natal={natal} quant={{}} params={BASE_PARAMS} loading={false} error="" desktopFill />);
    const wheel = await screen.findByRole("img", { name: "量化折叠盘" });
    expect(container.querySelector(".uranian-workbench")).toHaveAttribute("data-workbench-height", "fill");
    expect(wheel.closest("[data-workbench-canvas]")).toHaveAttribute("data-workbench-canvas", "square");
    expect(screen.getByLabelText("量化盘读数")).toBeVisible();
  });

  it("手机优先显示中点盘，并保留抽屉、嵌套对照与切换视图后的设置", async () => {
    stubMobile();
    sessionStorage.setItem("xuanyu.auxiliary.topTab", "dial90");
    saveUranianDisplay({ school: "classic", dialStyle: "folded", activeRightTab: "reading", showTransit: false, showDeclination: false, synastryPeople: [] });
    const natal = { result: { chart: { objects: [{ id: "Sun", lon: 178 }, { id: "Moon", lon: 180 }], houses: [] } } };
    calculateChartNative.mockImplementation(async ({ kind }) => (kind === "germany" ? { result: { tnp: [], midpoints: [] } } : natal));
    render(<AuxiliaryChartBoard chart={{ kind: "germany", params: BASE_PARAMS, result: { ...natal.result, tnp: [], midpoints: [] } }} variant="quant" />);

    expect(screen.getByRole("img", { name: "量化折叠盘" })).toBeVisible();
    btn("90°中点盘参数");
    let settings = screen.getByRole("dialog", { name: "90°中点盘参数" });
    fireEvent.click(within(settings).getByRole("radio", { name: "模数盘" }));
    expect(screen.getByRole("img", { name: "量化模数盘", hidden: true })).toBeInTheDocument();
    fireEvent.click(within(settings).getByRole("button", { name: "流派对照" }));
    expect(within(screen.getByRole("dialog", { name: "四流派设置对照（随预设实值派生）" })).getByRole("table")).toBeVisible();
    closeDlg("四流派设置对照（随预设实值派生）");
    settings = screen.getByRole("dialog", { name: "90°中点盘参数" });
    fireEvent.click(within(settings).getByRole("switch", { name: "行运" }));
    fireEvent.doubleClick(within(settings).getByRole("button", { name: "行运时刻" }));
    fireEvent.change(screen.getByLabelText("行运时刻快捷时间"), { target: { value: "20261107103000" } });
    closeDlg("90°中点盘参数");

    btn("90°中点盘读数");
    let readings = screen.getByRole("dialog", { name: "90°中点盘读数" });
    const tabs = within(within(readings).getByRole("tablist", { name: "量化盘读数页签" })).getAllByRole("tab");
    for (const t of tabs) {
      const panel = document.getElementById(t.getAttribute("aria-controls") || "");
      expect(panel).toHaveAttribute("role", "tabpanel"); expect(panel).toHaveAttribute("aria-labelledby", t.id);
    }
    tabs[0].focus(); fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    expect(tabs[1]).toHaveFocus(); expect(tabs[1]).toHaveAttribute("aria-selected", "true");
    fireEvent.change(within(readings).getByLabelText("敏感点公式"), { target: { value: "日/月" } });
    closeDlg("90°中点盘读数");
    tab("行星中点"); expect(screen.queryByRole("group", { name: "90°中点盘操作" })).not.toBeInTheDocument();
    tab("90°中点盘"); expect(screen.getByRole("img", { name: "量化模数盘" })).toBeVisible();
    btn("90°中点盘参数");
    expect(within(screen.getByRole("dialog", { name: "90°中点盘参数" })).getByRole("button", { name: "行运时刻" })).toHaveTextContent("2026-11-07 10:30");
    closeDlg("90°中点盘参数");
    btn("90°中点盘读数");
    readings = screen.getByRole("dialog", { name: "90°中点盘读数" });
    expect(within(readings).getByRole("tab", { name: "中点" })).toHaveAttribute("aria-selected", "true");
    expect(within(readings).getByLabelText("敏感点公式")).toHaveValue("日/月");
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalled());
  });
});

describe("aux-uranian-reference-rectify-v313", () => {
  const natal = { params: BASE_PARAMS, result: { chart: { objects: [{ id: "Sun", lon: 280.47 }, { id: "Moon", lon: 328.78 }, { id: "Asc", lon: 15.24 }, { id: "MC", lon: 279.70 }] } } };
  const quant = { ...BASE_QUANT, midpoints: [], tnp: [{ id: "Poseidon", lon: 209.75 }] };
  const mount = () => render(<UranianDialPanel natal={natal} quant={quant} params={BASE_PARAMS} loading={false} error="" />);

  it("事件日期产生参考端的太阳弧与轴命中；切页保留微调，重开保留事件", async () => {
    calculateChartNative.mockResolvedValue({ result: quant });
    const first = mount();
    tab("校时"); fireEvent.click(screen.getByText(/校时 · 只读预览/)); btn("+ 事件");
    fireEvent.change(screen.getByLabelText("事件日期 1"), { target: { value: "2010-01-01" } });
    fireEvent.change(screen.getByLabelText("事件备注 1"), { target: { value: "对照事件" } });
    chooseSelectValue("事件类型 1", "career");
    const row = within(screen.getByRole("table")).getByText("对照事件").closest("tr")!;
    expect(row.cells[1]).toHaveTextContent("19.71");
    await waitFor(() => expect(row.cells[2]).toHaveTextContent("MC → 波塞冬"));
    fireEvent.change(screen.getByRole("slider", { name: "Asc 微调" }), { target: { value: "1" } });
    expect(screen.getByText(/约 4\.0 分钟/)).toBeVisible();
    expect(BASE_PARAMS.time).toBe("12:00:00");
    tab("读数"); tab("校时");
    expect(screen.getByRole("slider", { name: "Asc 微调" })).toHaveValue("1");
    first.unmount(); mount();
    expect(screen.getByRole("tab", { name: "校时" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("事件日期 1")).toHaveValue("2010-01-01");
    expect(screen.getByLabelText("事件备注 1")).toHaveValue("对照事件");
    expect(screen.getByLabelText("事件类型 1")).toHaveAttribute("data-value", "career");
    expect(screen.getByRole("slider", { name: "Asc 微调" })).toHaveValue("0");
  });

  it("展示八颗虚星参考及可检索的原版含义词典", () => {
    mount(); tab("虚星");
    fireEvent.click(screen.getByText(/虚星参考 · 三套周期并列/));
    expect(screen.getByText(/位置计算采用现代精算值/)).toBeVisible();
    const ref = screen.getByLabelText("虚星参考");
    expect(within(ref).getAllByTestId("tnp-reference-row")).toHaveLength(8);
    expect(within(ref).getByText(/765\.3/)).toBeVisible();
    fireEvent.click(screen.getByText(/含义词典/));
    fireEvent.change(screen.getByPlaceholderText("检索因子 / 判语关键词"), { target: { value: "波塞冬" } });
    const lex = screen.getByLabelText("含义词典");
    expect(within(lex).getAllByText(/波塞冬/).length).toBeGreaterThan(0);
    expect(within(lex).queryByText("无匹配词条")).not.toBeInTheDocument();
    tab("读数"); tab("虚星");
    expect(screen.getByPlaceholderText("检索因子 / 判语关键词")).toHaveValue("波塞冬");
  });
});

describe("aux-uranian-solararc-v313", () => {
  const natal = { params: BASE_PARAMS, result: { chart: { objects: [{ id: "Sun", lon: 0 }, { id: "Moon", lon: 30 }] } } };
  const mount = (p: typeof BASE_PARAMS = BASE_PARAMS) => { localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ activeRightTab: "solararc", showDiffList: true, openPanels: ["diff"], diffTargetAge: 30 })); return render(<UranianDialPanel natal={{ ...natal, params: p }} quant={BASE_QUANT} params={p} loading={false} error="" />); };

  it("区分全、半、倍弧与折叠，并随目标年龄标记命中项", () => {
    mount();
    const table = screen.getByRole("table", { name: "太阳弧到期差值表" });
    const pairRows = () => within(table).getAllByRole("row").filter(r => within(r).queryByText("太阳") && within(r).queryByText("月亮"));
    const mainRow = (label: string) => pairRows().find(r => within(r).queryByText(label) && !within(r).queryByLabelText("对侧折叠"))!;
    const full = mainRow("全"), half = mainRow("半"), doubled = mainRow("倍");
    expect(full).toHaveTextContent("30.00"); expect(full).toHaveTextContent("30.4");
    expect(within(full).getByLabelText("命中目标年龄")).toBeVisible();
    expect(within(half).getByLabelText("未命中目标年龄")).toBeVisible();
    expect(within(doubled).getByLabelText("未命中目标年龄")).toBeVisible();
    expect(pairRows().some(r => within(r).queryByLabelText("对侧折叠"))).toBe(true);
    fireEvent.change(screen.getByRole("spinbutton", { name: "目标年龄" }), { target: { value: "61" } });
    expect(within(full).getByLabelText("未命中目标年龄")).toBeVisible();
    expect(within(doubled).getByLabelText("命中目标年龄")).toBeVisible();
  });

  it("可按当前年龄填充并按弧或到期年龄排序", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-11-04T13:30:00Z"));
    mount(); btn(/按当前年龄填充/);
    expect(screen.getByRole("spinbutton", { name: "目标年龄" })).toHaveValue(36.8);
    const table = screen.getByRole("table", { name: "太阳弧到期差值表" });
    const numCol = (col: number) => within(table).getAllByRole("row").slice(1).map(r => Number(within(r).getAllByRole("cell")[col].textContent));
    fireEvent.click(within(table).getByRole("button", { name: "按弧度排序" }));
    const arcs = numCol(2); expect(arcs).toEqual([...arcs].sort((a, b) => a - b));
    fireEvent.click(within(table).getByRole("button", { name: "按到期年龄排序" }));
    const ages = numCol(4); expect(ages).toEqual([...ages].sort((a, b) => a - b));
  });

  it("当前年龄按出生时区折算，缺失或无效出生资料时不填充", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("1990-01-19T00:00:00Z"));
    for (const [patch, text] of [[{ time: "00:00:00", zone: "+14:00" }, "（0.1）"], [{ time: "00:00:00", zone: "-12:00" }, "（0.0）"]] as const) {
      mount({ ...BASE_PARAMS, ...patch });
      expect(screen.getByRole("button", { name: /按当前年龄填充/ })).toHaveTextContent(text);
      cleanup(); localStorage.clear();
    }
    for (const patch of [{ time: "" }, { zone: "invalid" }]) {
      mount({ ...BASE_PARAMS, ...patch });
      expect(screen.getByRole("button", { name: /按当前年龄填充/ })).toBeDisabled();
      cleanup(); localStorage.clear();
    }
  });
});

describe("aux-uranian-synastry-v313", () => {
  const natal = { params: BASE_PARAMS, result: { chart: { objects: [{ id: "Sun", lon: 10 }, { id: "Moon", lon: 30 }, { id: "Asc", lon: 5 }, { id: "MC", lon: 90 }] } } };
  const partner = { date: "2000-01-01", time: "00:00:00", zone: "-04:00", latitude: 40, longitude: -170 };
  const openPeople = () => { const t = screen.getByRole("button", { name: "合盘叠加" }); if (t.getAttribute("aria-expanded") !== "true") fireEvent.click(t); };
  const addPerson = async (name: string) => { openPeople(); fireEvent.click(await screen.findByRole("checkbox", { name })); };
  const clearPeople = () => btn("清空叠盘人");
  const titles = () => svgTitles(screen.getByRole("img", { name: "量化折叠盘" }));
  const expectDisabledSwitch = (name: string) => { const c = screen.getByRole("switch", { name }); expect(c).toHaveAttribute("aria-disabled", "true"); const checked = c.getAttribute("aria-checked"); fireEvent.click(c); expect(c).toHaveAttribute("aria-checked", checked); };

  beforeEach(() => { calculateChartNative.mockImplementation(({ kind }) => Promise.resolve(kind === "astrology" ? { result: { chart: { objects: [{ id: "Sun", lon: 10 }, { id: "Moon", lon: 30 }] } } } : { result: BASE_QUANT })); });

  it("校验叠盘人的日期、区时和坐标，保留公元前纪年与经纬秒", () => {
    expect(partnerFromChartParams({ date: "0300-04-09", ad: -1, time: "06:20", zone: "+02:00", lat: "31n12:30", lon: "29e55:30" })).toMatchObject({ date: "-0300-04-09", latitude: 31 + 12 / 60 + 30 / 3600, longitude: 29 + 55 / 60 + 30 / 3600 });
    for (const patch of [{ latitude: "oops" }, { longitude: "40n00" }, { date: "2000-02-31" }, { time: "27:30" }, { zone: "+15:00" }]) expect(partnerFromChartParams({ ...partner, ...patch })).toBeNull();
  });

  it("从命盘库加载真实对方，组合盘和戴维森分别成环并显示合盘接触", async () => {
    listLocal.mockResolvedValue([{ id: "person-b", name: "样本乙", recordType: "chart", chart: {} }]);
    getLocal.mockResolvedValue({ id: "person-b", name: "样本乙", recordType: "chart", chart: { kind: "astrology", params: partner, result: {} } });
    calculateChartNative.mockImplementation(({ kind, params: req }) =>
      req.davison ? Promise.resolve({ result: { ...BASE_QUANT, davison: { points: [{ id: "Sun", lon: 80 }], angles: { Asc: 15, MC: 90 } } } }) : Promise.resolve(kind === "astrology" ? { result: { chart: { objects: [{ id: "Sun", lon: 20 }, { id: "Moon", lon: 40 }], angles: [] } } } : { result: BASE_QUANT }),
    );
    render(<UranianDialPanel natal={natal} quant={BASE_QUANT} params={BASE_PARAMS} loading={false} error="" />);
    expectDisabledSwitch("组合盘");
    await addPerson("样本乙");
    await waitFor(() => expect(titles().some(s => s.includes("样本乙 · 太阳"))).toBe(true));
    sw("组合盘"); sw("戴维森");
    await waitFor(() => expect(titles().some(s => s.includes("戴维森 · 太阳"))).toBe(true));
    expect(titles().some(s => s.includes("组合盘 · 太阳"))).toBe(true);
    expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ kind: "germany", params: expect.objectContaining({ davison: expect.objectContaining({ date: "2000-01-01", longitude: -170 }) }) }));
    tab("接触");
    expect(screen.getByText(/样本乙.*接触/)).toBeInTheDocument();
    expect(screen.getAllByText(/太阳.*←.*太阳/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/太阳.*←.*太阳/).some(row => row.getAttribute("title")?.includes("太阳"))).toBe(true);
    clearPeople(); expectDisabledSwitch("组合盘");
    expect(titles().some(s => /样本乙|组合盘|戴维森/.test(s))).toBe(false);
  });

  it("取消选择后迟到的盘不得重新出现，重复名称仍以档案 ID 区分", async () => {
    listLocal.mockResolvedValue([{ id: "one", name: "同名", recordType: "chart", chart: {} }, { id: "two", name: "同名", recordType: "chart", chart: {} }]);
    let finish!: (value: any) => void;
    getLocal.mockImplementation(() => new Promise(r => { finish = r; }));
    render(<UranianDialPanel natal={natal} quant={BASE_QUANT} params={BASE_PARAMS} loading={false} error="" />);
    await addPerson("同名");
    expect(screen.getByRole("checkbox", { name: "同名 ·2" })).toBeInTheDocument();
    await waitFor(() => expect(getLocal).toHaveBeenCalledWith("one"));
    clearPeople();
    await act(async () => finish({ recordType: "chart", chart: { params: partner } }));
    expect(calculateChartNative.mock.calls.filter(([r]) => r.name === "量化盘叠盘人" || r.name === "量化盘叠盘人中点")).toHaveLength(0);
    expect(titles().some(s => s.includes("同名"))).toBe(false);
  });

  it("叠盘人加载完成前及加载失败时，组合盘和戴维森不能启用", async () => {
    listLocal.mockResolvedValue([{ id: "bad", name: "缺失档案", recordType: "chart", chart: {} }]);
    let rejectLoad!: (reason: Error) => void;
    getLocal.mockImplementation(() => new Promise((_r, rej) => { rejectLoad = rej; }));
    render(<UranianDialPanel natal={natal} quant={BASE_QUANT} params={BASE_PARAMS} loading={false} error="" />);
    await addPerson("缺失档案");
    await waitFor(() => expect(getLocal).toHaveBeenCalledWith("bad"));
    expectDisabledSwitch("组合盘"); expectDisabledSwitch("戴维森");
    await act(async () => rejectLoad(new Error("档案读取失败")));
    expect(await screen.findByText("缺失档案：档案读取失败")).toHaveAttribute("role", "alert");
    expectDisabledSwitch("组合盘"); expectDisabledSwitch("戴维森");
    clearPeople();
    await addPerson("当前盘");
    await waitFor(() => expect(screen.getByRole("switch", { name: "组合盘" })).not.toHaveAttribute("aria-disabled", "true"));
    expect(screen.getByRole("switch", { name: "戴维森" })).not.toHaveAttribute("aria-disabled", "true");
  });

  it("叠盘人可搜索、逐个移除并限制最多四人", async () => {
    listLocal.mockResolvedValue(["甲", "乙", "丙", "丁", "戊"].map((name, i) => ({ id: String(i), name, recordType: "chart", chart: {} })));
    getLocal.mockResolvedValue({ recordType: "chart", chart: { params: partner } });
    calculateChartNative.mockImplementation(({ kind }) => Promise.resolve(kind === "astrology" ? { result: { chart: { objects: [{ id: "Sun", lon: 20 }] } } } : { result: BASE_QUANT }));
    render(<UranianDialPanel natal={natal} quant={BASE_QUANT} params={BASE_PARAMS} loading={false} error="" />);
    await waitFor(() => expect(listLocal).toHaveBeenCalled());
    openPeople();
    for (const name of ["甲", "乙", "丙", "丁"]) fireEvent.click(await screen.findByRole("checkbox", { name }));
    expect(screen.getByRole("checkbox", { name: "戊" })).toHaveAttribute("aria-disabled", "true");
    btn("移除叠盘人乙"); openPeople();
    expect(screen.getByRole("checkbox", { name: "戊" })).not.toHaveAttribute("aria-disabled", "true");
    fireEvent.change(screen.getByRole("searchbox", { name: "查找叠盘人" }), { target: { value: "戊" } });
    expect(screen.queryByRole("checkbox", { name: "甲" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "戊" }));
    expect(screen.getByRole("button", { name: "移除叠盘人戊" })).toBeInTheDocument();
    btn("清空叠盘人");
    expect(screen.queryByRole("button", { name: "移除叠盘人戊" })).not.toBeInTheDocument();
  });
});
