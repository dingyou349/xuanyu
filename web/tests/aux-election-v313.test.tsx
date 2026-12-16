import { chooseSelectOption } from "./helpers/select";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const { calculateChartNative, runElectionSpy, listLocal, getLocal, saveLocal, fetchElectionPdHits, scanPromises } = vi.hoisted(() => ({ calculateChartNative: vi.fn(), runElectionSpy: vi.fn(), listLocal: vi.fn(), getLocal: vi.fn(), saveLocal: vi.fn(), fetchElectionPdHits: vi.fn(), scanPromises: [] as Promise<any>[] }));
const pickerMode = vi.hoisted(() => ({ real: false }));
vi.mock("../src/archive/repository", () => ({ archiveRepository: { listLocal, getLocal, saveLocal } }));
vi.mock("../src/platform/tauriBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()), calculateChartNative,
}));
vi.mock("../src/platform/election", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/platform/election")>();
  return { ...actual, fetchElectionPdHits, runElection: (...args: any[]) => { runElectionSpy(...args); return (actual.runElection as any)(...args); },
    runElectionScan: (...args: Parameters<typeof actual.runElectionScan>) => { const pending = actual.runElectionScan(...args); scanPromises.push(pending); return pending; } };
});
vi.mock("../src/renderers/astro/AstroWheel", () => ({
  AstroWheel: ({ chartData, settings }: any) => <div aria-label="择日星盘" data-ring-style={settings?.ringStyle}>{chartData?.result?.marker || chartData?.result?.params?.time}</div>,
}));
vi.mock("../src/components/CityPickerModal", async original => {
  const {CityPickerModal: RealPicker} = await original<typeof import("../src/components/CityPickerModal")>();
  return {CityPickerModal: (props: any) => pickerMode.real ? <RealPicker {...props} /> : <div role="dialog" aria-label="选地点">
    <button onClick={() => props.onConfirm({ latitude: 51.5, longitude: -0.12, zone: "+00:00", city: "伦敦", fullName: "伦敦" })}>选伦敦</button>
    <button onClick={props.onCancel}>取消</button>
  </div>};
});

import { ElectionPanel } from "../src/renderers/election/ElectionPanel";
import { createArchiveRecord } from "../src/archive/types";
import { setClassicalChartGlobal } from "../src/renderers/astroClassical/classicalChartGlobals.js";
const oracle = JSON.parse(readFileSync(path.resolve(process.cwd(), "tests/fixtures/election-original-source-oracle.json"), "utf8"));
const source = oracle.charts.c1;
const host = { kind: "astrology", name: "本命样本", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 }, result: source };
const envelope = (params: any, marker = params.time) => ({ kind: "astrology", params, result: { ...structuredClone(source), marker, params } });
const panel = () => render(<ElectionPanel referenceLayout chart={host} dateStr="1990-01-01" timeStr="12:00:00" zone="+08:00" lon={120} lat={30} />);
const choose = async (label: string, option: string | RegExp) => {
  fireEvent.click(screen.getByRole("combobox", { name: label }));
  const item = await screen.findByRole("option", { name: option });
  fireEvent.pointerDown(item, { pointerType: "mouse" });
  fireEvent.click(item);
};
const quickTime = (digits: string) => {
  fireEvent.doubleClick(screen.getByRole("button", { name: "择日时间" }));
  fireEvent.change(screen.getByLabelText("择日快捷时间"), { target: { value: digits } });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-03T14:24:05Z"));
  calculateChartNative.mockReset(); runElectionSpy.mockReset(); listLocal.mockReset(); getLocal.mockReset(); saveLocal.mockReset(); fetchElectionPdHits.mockReset(); scanPromises.length = 0;
  listLocal.mockResolvedValue([]);
  saveLocal.mockImplementation(async (chart, metadata) => ({ id: "saved-case", name: metadata.name, chart, ...metadata }));
  calculateChartNative.mockImplementation(async ({ params }: any) => envelope(params));
  localStorage.clear(); sessionStorage.clear();
});
afterEach(() => { cleanup(); pickerMode.real = false; vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("辅盘择日 · 参考端时间和判读", () => {
  it("桌面参考布局复用有界工作台和正方形盘面", async () => {
    let phone = false;
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, get matches() { return phone && query === "(max-width: 767px)"; },
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
    const view = panel();
    const wheel = await screen.findByLabelText("择日星盘");
    const workbench = view.container.querySelector('[data-workbench-height="fill"]');
    expect(workbench).toHaveAttribute("data-workbench-columns", "standard");
    expect(workbench?.children).toHaveLength(3);
    expect(workbench?.children[0]).toHaveAttribute("aria-label", "择日设置");
    expect(workbench?.children[1]?.querySelector('[aria-label="择日盘面"]') ?? workbench?.children[1]).toHaveAttribute("aria-label", "择日盘面");
    expect(workbench?.children[2]).toHaveAttribute("aria-label", "择日判读");
    expect(wheel.closest('[data-workbench-canvas="square"]')).toBeInTheDocument();
    expect(workbench?.children[2]).not.toHaveTextContent(/取数完整性|selfDignity\/dignities/);
    act(() => { phone = true; window.dispatchEvent(new Event("resize")); });
    expect(screen.getByLabelText("择日星盘")).toBe(wheel);
    expect(screen.getByRole("button", { name: "择日参数" })).toBeVisible();
    act(() => { phone = false; window.dispatchEvent(new Event("resize")); });
    expect(screen.getByLabelText("择日星盘")).toBe(wheel);
  });
  it("更改地点依事件日期更新时区并保留择日钟面", async () => {
    pickerMode.real = true;
    panel(); await screen.findByLabelText("择日星盘");
    quickTime("20200701123456");
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)?.[0].params).toMatchObject({date:"2020/07/01", time:"12:34:56"}));
    calculateChartNative.mockClear();
    fireEvent.click(screen.getByRole("button", {name:"选择地点"}));
    fireEvent.change(screen.getByLabelText("手输经度"), {target:{value:"-74"}});
    fireEvent.change(screen.getByLabelText("手输纬度"), {target:{value:"40.71"}});
    fireEvent.click(screen.getByRole("button", {name:"应用"}));
    expect(calculateChartNative).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", {name:"确定"}));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)?.[0].params).toMatchObject({
      date:"2020/07/01", time:"12:34:56", zone:"-04:00", lat:"40.71", lon:"-74",
    }));
  });
  it("手机先显示星盘，抽屉保留用事和判读页签，并可按此刻重排", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
    const view = panel();
    expect(await screen.findByLabelText("择日星盘")).toBeVisible();
    expect(screen.getByLabelText("择日用事类型")).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "择日参数" }));
    let settings = await screen.findByRole("dialog", { name: "择日参数" });
    await choose("择日用事类型", "出行");
    fireEvent.click(within(settings).getByRole("button", { name: "选择地点" }));
    fireEvent.click(screen.getByRole("button", { name: "选伦敦" }));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ zone: "+00:00", lat: "51.5", lon: "-0.12" }));
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "择日判读" }));
    let details = await screen.findByRole("dialog", { name: "择日判读" });
    expect(details).not.toHaveTextContent(/取数完整性|selfDignity\/dignities/);
    fireEvent.click(within(details).getByRole("tab", { name: "红线" }));
    expect(within(details).getByLabelText("择日红线")).toBeVisible();
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "择日判读" }));
    details = await screen.findByRole("dialog", { name: "择日判读" });
    expect(within(details).getByRole("tab", { name: "红线" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    vi.setSystemTime(new Date("2026-11-03T15:30:00Z"));
    fireEvent.click(screen.getByRole("button", { name: "此刻起盘" }));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "2026/11/03", time: "15:30:00", zone: "+00:00" }));
    view.rerender(<ElectionPanel referenceLayout chart={host} dateStr="1990-01-01" timeStr="12:00:00" zone="+08:00" lon={120} lat={30} active={false} />);
    expect(screen.queryByRole("button", { name: "择日参数" })).not.toBeInTheDocument();
    view.rerender(<ElectionPanel referenceLayout chart={host} dateStr="1990-01-01" timeStr="12:00:00" zone="+08:00" lon={120} lat={30} active />);
    fireEvent.click(screen.getByRole("button", { name: "择日参数" }));
    settings = await screen.findByRole("dialog", { name: "择日参数" });
    expect(within(settings).getByLabelText("择日用事类型")).toHaveTextContent("出行");
  });

  it("手机从参数打开表格速查，结果直接进入判读抽屉", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
    panel(); await screen.findByLabelText("择日星盘");
    fireEvent.click(screen.getByRole("button", { name: "择日参数" }));
    const settings = await screen.findByRole("dialog", { name: "择日参数" });
    fireEvent.click(within(settings).getByRole("button", { name: "表格速查" }));
    const details = await screen.findByRole("dialog", { name: "择日判读" });
    expect(within(details).getByLabelText("择日表格速查")).toBeVisible();
    fireEvent.click(within(details).getByRole("button", { name: "关闭表格速查" }));
    expect(within(details).queryByLabelText("择日表格速查")).not.toBeInTheDocument();
  });

  it("手机从参数开始扫描后可在判读抽屉查看进度并取消", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
    const pending: Array<() => void> = [];
    calculateChartNative.mockImplementation(async ({ name, params }: any) => name === "择日·合参时刻盘"
      ? new Promise(resolve => pending.push(() => resolve(envelope(params)))) : envelope(params));
    panel(); await screen.findByLabelText("择日星盘");
    fireEvent.click(screen.getByRole("button", { name: "择日参数" }));
    const settings = await screen.findByRole("dialog", { name: "择日参数" });
    fireEvent.click(within(settings).getByRole("button", { name: "本日逐时择优" }));
    const details = await screen.findByRole("dialog", { name: "择日判读" });
    expect(await within(details).findByLabelText("择优扫描进度")).toBeVisible();
    await waitFor(() => expect(pending).toHaveLength(3));
    fireEvent.click(within(details).getByRole("button", { name: "取消择优扫描" }));
    await act(async () => { pending.forEach(finish => finish()); await scanPromises[0]; });
    expect(within(details).getByLabelText("择日择优扫描")).toHaveTextContent("已取消：完成 0/17");
    expect(within(details).queryByRole("button", { name: /用此刻/ })).not.toBeInTheDocument();
  });

  it("流派口径默认折叠，可通过键盘展开、折叠并恢复设置", async () => {
    panel(); await screen.findByLabelText("择日星盘");
    const toggle = screen.getByRole("button", { name: "流派口径" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("combobox", { name: "界系（判读层）" })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("combobox", { name: "界系（判读层）" })).toBeEnabled();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("combobox", { name: "界系（判读层）" })).not.toBeInTheDocument();
  });
  it("流派口径支持键盘选取数值零并把焦点送回选择器", async () => {
    panel(); await screen.findByLabelText("择日星盘");
    fireEvent.click(screen.getByRole("button", { name: "流派口径" }));
    const control = screen.getByRole("combobox", { name: "界系（判读层）" });
    control.focus();
    fireEvent.keyDown(control, { key: "ArrowDown" });
    const first = await screen.findByRole("option", { name: "随流派" });
    await waitFor(() => expect(first).toHaveFocus());
    fireEvent.keyDown(first, { key: "ArrowDown" });
    const egyptian = screen.getByRole("option", { name: "埃及界" });
    await waitFor(() => expect(egyptian).toHaveFocus());
    fireEvent.keyDown(egyptian, { key: "Enter" });
    fireEvent.keyUp(egyptian, { key: "Enter" });
    await waitFor(() => expect(runElectionSpy).toHaveBeenLastCalledWith(expect.anything(), "marriage", null, null, expect.objectContaining({ electionParams: expect.objectContaining({ termsVariant: 0 }) })));
    await waitFor(() => expect(control).toHaveFocus());
  });

  it("事件弹窗可按 Escape 关闭并返回入口", async () => {
    panel(); await screen.findByLabelText("择日星盘");
    const open = screen.getByRole("button", { name: "存为事件盘" });
    open.focus(); fireEvent.click(open);
    expect(screen.getByRole("dialog", { name: "存为事件盘" })).toBeVisible();
    fireEvent.keyDown(document.activeElement || document.body, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "存为事件盘" })).not.toBeInTheDocument());
    await waitFor(() => expect(open).toHaveFocus());
  });

  it("术语速查可按 Escape 关闭并返回入口", async () => {
    panel(); await screen.findByLabelText("择日星盘");
    const open = screen.getByRole("button", { name: "术语速查" });
    open.focus(); fireEvent.click(open);
    expect(screen.getByRole("dialog", { name: "术语速查（西洋卜卦/择日）" })).toBeVisible();
    fireEvent.keyDown(document.activeElement || document.body, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "术语速查（西洋卜卦/择日）" })).not.toBeInTheDocument());
    await waitFor(() => expect(open).toHaveFocus());
  });

  it("自定义恒星岁差有效后才起盘，重开时保留参数", async () => {
    const view = panel(); await screen.findByLabelText("择日星盘");
    const count = calculateChartNative.mock.calls.length;
    await choose("择日黄道", /恒星黄道 · User/);
    expect(await screen.findByText(/自定义岁差缺少/)).toBeTruthy();
    expect(calculateChartNative).toHaveBeenCalledTimes(count);
    fireEvent.change(screen.getByLabelText("择日自定义岁差参考历元 JD"), { target: { value: "2451545" } });
    fireEvent.change(screen.getByLabelText("择日自定义岁差基准角度"), { target: { value: "23.5" } });
    fireEvent.click(screen.getByRole("button", { name: "应用择日自定义岁差" }));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5 }));
    view.unmount(); calculateChartNative.mockClear(); panel();
    await waitFor(() => expect(calculateChartNative.mock.calls[0][0].params).toMatchObject({ siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5 }));
  });
  it("自定义岁差事件档案保存并恢复真实服务的黄道格式", async () => {
    calculateChartNative.mockImplementation(async ({ params }: any) => {
      const chart = envelope(params);
      chart.result.params = { ...params, zodiacal: Number(params.zodiacal) === 1 ? "Sidereal" : "Tropical" };
      return chart;
    });
    const view = panel(); await screen.findByLabelText("择日星盘");
    await choose("择日黄道", /恒星黄道 · User/);
    fireEvent.change(screen.getByLabelText("择日自定义岁差参考历元 JD"), { target: { value: "2451545" } });
    fireEvent.change(screen.getByLabelText("择日自定义岁差基准角度"), { target: { value: "23.5" } });
    fireEvent.click(screen.getByRole("button", { name: "应用择日自定义岁差" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "存为事件盘" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "存为事件盘" }));
    fireEvent.change(screen.getByLabelText("事件名称"), { target: { value: "自定义择日" } });
    fireEvent.click(screen.getByRole("button", { name: "保存事件盘" }));
    await waitFor(() => expect(saveLocal).toHaveBeenCalledTimes(1));
    const [savedChart, metadata] = saveLocal.mock.calls[0];
    expect(savedChart.params).toMatchObject({ zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5 });
    view.unmount(); calculateChartNative.mockClear();
    localStorage.setItem("horosa.astro.customAyanamsa.v1", JSON.stringify({ slots: [{ name: "其他", t0: 2451545, deg: 12 }], current: 0 }));
    render(<ElectionPanel referenceLayout chart={{ ...savedChart, params: { ...savedChart.params, zodiacal: "Sidereal" }, recordType: "case", settings: metadata.settings }} />);
    expect(screen.getByLabelText("择日黄道")).toHaveTextContent("User");
    expect(screen.getByLabelText("择日自定义岁差基准角度")).toHaveValue(23.5);
    expect(calculateChartNative).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "时间向后" }));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5 }));
  });
  it("旧事盘缺少自定义岁差值时不能保存，重算后可用", async () => {
    const params = { ...host.params, lat: "30n00", lon: "120e00", hsys: 0, zodiacal: 1, siderealAyanamsa: "user" };
    render(<ElectionPanel referenceLayout chart={{ ...host, params, result: { ...source, params }, recordType: "case", settings: { schema: "divination-election-v1", module: "election", extra: {} } }} />);
    expect(await screen.findByText(/自定义岁差缺少/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "存为事件盘" })).toBeDisabled();
    expect(calculateChartNative).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("择日自定义岁差参考历元 JD"), { target: { value: "2451545" } });
    fireEvent.change(screen.getByLabelText("择日自定义岁差基准角度"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "应用择日自定义岁差" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "存为事件盘" })).toBeEnabled());
  });
  it("时间栏快输和时区选择重新计算择日盘", async () => {
    panel(); await screen.findByLabelText("择日星盘");
    fireEvent.doubleClick(screen.getByRole("button", { name: "择日时间" }));
    fireEvent.change(screen.getByLabelText("择日快捷时间"), { target: { value: "20250102093000" } });
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "2025/01/02", time: "09:30:00", zone: "+08:00" }));
    fireEvent.click(screen.getByRole("button", { name: "择日时间" }));
    chooseSelectOption("时区", "-05:00");
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "2025/01/02", time: "09:30:00", zone: "-05:00" }));
  });
  it("进入时以地点时区的此刻独立起盘，中央盘和判读使用同一结果，本命合参默认关闭", async () => {
    panel();
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(1));
    expect(calculateChartNative.mock.calls[0][0]).toMatchObject({ kind: "astrology", fullAstrology: true, chartDefaults: "derived", params: {
      date: "2026/11/03", time: "22:24:05", zone: "+08:00", lat: "30", lon: "120", hsys: 0, zodiacal: 0, tradition: 1,
    } });
    expect(await screen.findByLabelText("择日星盘")).toHaveTextContent("22:24:05");
    expect(runElectionSpy).toHaveBeenLastCalledWith(expect.objectContaining({ marker: "22:24:05" }), "marriage", null, null, expect.anything());
    expect(screen.getByLabelText("择日设置")).toBeTruthy();
    expect(screen.getByLabelText("择日判读")).toBeTruthy();
    expect(screen.getByRole("button", { name: "选本命盘" })).toBeTruthy();
    expect(screen.queryByText("辅盘 · 原生结果")).toBeNull();
  });

  it("全部流派口径和宫制/黄道可操作，数字零作为显式覆盖传入判读", async () => {
    panel();
    await screen.findByLabelText("择日星盘");
    fireEvent.click(screen.getByRole("button", { name: "流派口径" }));
    const scope = screen.getByLabelText("流派口径");
    expect(within(scope).getAllByRole("combobox")).toHaveLength(13);
    await choose("界系（判读层）", "埃及界");
    await choose("婚点视角", "女方");
    await waitFor(() => expect(runElectionSpy).toHaveBeenLastCalledWith(expect.anything(), "marriage", null, null,
      expect.objectContaining({ electionParams: expect.objectContaining({ termsVariant: 0, querentGender: "female" }) })));
    await choose("择日宫制", /Alcabitus/);
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params.hsys).toBe(1));
    await choose("择日黄道", "恒星黄道 · lahiri");
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ zodiacal: 1, siderealAyanamsa: "lahiri" }));
  });

  it("调时和地点变更产生真实新盘，过期请求不会覆盖当前盘", async () => {
    let finishOld!: (value: any) => void;
    calculateChartNative.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }))
      .mockImplementation(async ({ params }: any) => envelope(params, "新盘"));
    panel();
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(1));
    quickTime("20261104093000");
    await screen.findByText("新盘");
    expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "2026/11/04", time: "09:30:00" });
    await act(async () => finishOld(envelope({ time: "22:24:05" }, "过期盘")));
    expect(screen.getByLabelText("择日星盘")).toHaveTextContent("新盘");
    expect(screen.queryByText("过期盘")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "选择地点" }));
    fireEvent.click(screen.getByRole("button", { name: "选伦敦" }));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ lat: "51.5", lon: "-0.12", zone: "+00:00" }));
  });

  it("本命合参只在选中命盘后起盘，清除后恢复独立判读", async () => {
    const storedParams = { date: "1988-04-10", time: "08:15:00", zone: "+00:00", latitude: 51.5, longitude: -0.12 };
    const stored = { ...structuredClone(source), params: storedParams };
    listLocal.mockResolvedValue([{ id: "saved", name: "测试命盘", recordType: "chart", chart: { params: storedParams, result: stored } }]);
    getLocal.mockResolvedValue({ id: "saved", name: "测试命盘", recordType: "chart", chart: { params: storedParams, result: stored } });
    panel();
    await screen.findByLabelText("择日星盘");
    expect(runElectionSpy).toHaveBeenLastCalledWith(expect.anything(), "marriage", null, null, expect.anything());
    fireEvent.click(screen.getByRole("button", { name: "选本命盘" }));
    fireEvent.click(await screen.findByRole("button", { name: "测试命盘" }));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({
      date: "1988/04/10", time: "08:15:00", zone: "+00:00", lat: 51.5, lon: -0.12,
    }));
    await waitFor(() => expect(runElectionSpy).toHaveBeenLastCalledWith(expect.anything(), "marriage", expect.objectContaining({ planets: expect.anything() }), null, expect.anything()));
    fireEvent.click(screen.getByRole("button", { name: "清除本命" }));
    await waitFor(() => expect(runElectionSpy).toHaveBeenLastCalledWith(expect.anything(), "marriage", null, null, expect.anything()));
  });

  it("病始日期取数期间清除日期，会取消加载状态并忽略迟到结果", async () => {
    panel();
    await screen.findByLabelText("择日星盘");
    await choose("择日用事类型", "手术");
    let finish!: (value: any) => void;
    calculateChartNative.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    fireEvent.change(screen.getByLabelText("择日病始日期"), { target: { value: "2026-10-25" } });
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "2026/10/25", time: "12:00:00" }));
    expect(screen.getByText(/取病始月位/)).toBeVisible();
    fireEvent.change(screen.getByLabelText("择日病始日期"), { target: { value: "" } });
    expect(screen.queryByText(/取病始月位/)).toBeNull();
    await act(async () => finish(envelope({ date: "2026/10/25", time: "12:00:00" })));
    expect(screen.queryByText(/取病始月位/)).toBeNull();
    expect(runElectionSpy).toHaveBeenLastCalledWith(expect.anything(), "surgery", null, null, expect.objectContaining({ crisisBase: null }));
  });

  it("选择与择日同刻但地点不同的本命盘时仍参与合参", async () => {
    const storedParams = { date: "2026-11-03", time: "22:24:05", zone: "+08:00", latitude: 31.2, longitude: 121.5 };
    const stored = { ...structuredClone(source), params: storedParams };
    listLocal.mockResolvedValue([{ id: "same-time", name: "同刻异地命盘", recordType: "chart", chart: { params: storedParams, result: stored } }]);
    getLocal.mockResolvedValue({ id: "same-time", name: "同刻异地命盘", recordType: "chart", chart: { params: storedParams, result: stored } });
    panel(); await screen.findByLabelText("择日星盘");
    fireEvent.click(screen.getByRole("button", { name: "选本命盘" }));
    fireEvent.click(await screen.findByRole("button", { name: "同刻异地命盘" }));
    await waitFor(() => expect(runElectionSpy).toHaveBeenLastCalledWith(expect.anything(), "marriage", expect.objectContaining({ planets: expect.anything() }), null, expect.anything()));
    expect(screen.queryByText(/本命与择日同刻/)).toBeNull();
  });

  it("主限时间钥匙改变时丢弃旧命中和迟到请求", async () => {
    const storedParams = { date: "1988-04-10", time: "08:15:00", zone: "+00:00", latitude: 51.5, longitude: -0.12 };
    const stored = { ...structuredClone(source), params: storedParams };
    const record = { id: "saved", name: "测试命盘", recordType: "chart", chart: { params: storedParams, result: stored } };
    listLocal.mockResolvedValue([record]); getLocal.mockResolvedValue(record);
    let finish!: (value: any) => void;
    fetchElectionPdHits.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    panel(); await screen.findByLabelText("择日星盘");
    fireEvent.click(screen.getByRole("button", { name: "选本命盘" }));
    fireEvent.click(await screen.findByRole("button", { name: "测试命盘" }));
    await screen.findByRole("button", { name: "清除本命" });
    fireEvent.click(screen.getByRole("tab", { name: "合参" }));
    fireEvent.click(screen.getByRole("button", { name: "拉主限命中" }));
    expect(fetchElectionPdHits).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "流派口径" }));
    await choose("主限时间钥匙", "0°59′08″（日均行）");
    await act(async () => finish([{ date: "2026-11-01", deltaDays: -2, significator: "旧星", promissor: "旧命中" }]));
    expect(screen.queryByText(/旧命中/)).toBeNull();
    expect(screen.getByRole("button", { name: "拉主限命中" })).toBeEnabled();
  });

  it("重新选择择日宫制和黄道后主限请求采用当前盘面参数及本命地点", async () => {
    const storedParams = { date: "1988-04-10", time: "08:15:00", zone: "+00:00", latitude: 51.5, longitude: -0.12 };
    const stored = { ...structuredClone(source), params: storedParams };
    const record = { id: "saved", name: "测试命盘", recordType: "chart", chart: { params: storedParams, result: stored } };
    listLocal.mockResolvedValue([record]); getLocal.mockResolvedValue(record); fetchElectionPdHits.mockResolvedValue([]);
    panel(); await screen.findByLabelText("择日星盘");
    fireEvent.click(screen.getByRole("button", { name: "选本命盘" }));
    fireEvent.click(await screen.findByRole("button", { name: "测试命盘" }));
    await screen.findByRole("button", { name: "清除本命" });
    await choose("择日宫制", /Alcabitus/);
    await choose("择日黄道", "恒星黄道 · lahiri");
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ hsys: 1, zodiacal: 1, siderealAyanamsa: "lahiri" }));
    fireEvent.click(screen.getByRole("tab", { name: "合参" }));
    fireEvent.click(screen.getByRole("button", { name: "拉主限命中" }));
    await waitFor(() => expect(fetchElectionPdHits).toHaveBeenCalledWith(expect.objectContaining({
      date: "1988/04/10", time: "08:15:00", zone: "+00:00", lat: 51.5, lon: -0.12,
      hsys: 1, zodiacal: 1, siderealAyanamsa: "lahiri",
    }), "2026-11-03", expect.anything()));
  });

  it("择日主限采用当前自定义岁差，切回回归黄道时移除旧自定义值", async () => {
    const storedParams = { date: "1988-04-10", time: "08:15:00", zone: "+00:00", latitude: 51.5, longitude: -0.12 };
    const stored = { ...structuredClone(source), params: storedParams };
    const record = { id: "saved", name: "测试命盘", recordType: "chart", chart: { params: storedParams, result: stored } };
    listLocal.mockResolvedValue([record]); getLocal.mockResolvedValue(record); fetchElectionPdHits.mockResolvedValue([]);
    panel(); await screen.findByLabelText("择日星盘");
    await choose("择日黄道", /恒星黄道 · User/);
    expect(fetchElectionPdHits).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("择日自定义岁差参考历元 JD"), { target: { value: "2451545" } });
    fireEvent.change(screen.getByLabelText("择日自定义岁差基准角度"), { target: { value: "23.5" } });
    fireEvent.click(screen.getByRole("button", { name: "应用择日自定义岁差" }));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ userAyanT0: 2451545, userAyanDeg: 23.5 }));
    fireEvent.click(screen.getByRole("button", { name: "选本命盘" }));
    fireEvent.click(await screen.findByRole("button", { name: "测试命盘" }));
    await screen.findByRole("button", { name: "清除本命" });
    fireEvent.click(await screen.findByRole("tab", { name: "合参" }));
    fireEvent.click(screen.getByRole("button", { name: "拉主限命中" }));
    await waitFor(() => expect(fetchElectionPdHits).toHaveBeenLastCalledWith(expect.objectContaining({
      zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5,
    }), "2026-11-03", expect.anything()));
    await choose("择日黄道", "回归黄道");
    await waitFor(() => expect(screen.getByRole("button", { name: "拉主限命中" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "拉主限命中" }));
    await waitFor(() => expect(fetchElectionPdHits).toHaveBeenCalledTimes(2));
    expect(fetchElectionPdHits.mock.calls[1][0]).toMatchObject({ zodiacal: 0, siderealAyanamsa: "" });
    expect(fetchElectionPdHits.mock.calls[1][0]).not.toHaveProperty("userAyanT0");
    expect(fetchElectionPdHits.mock.calls[1][0]).not.toHaveProperty("userAyanDeg");
  });

  it("主限请求期间更换本命与盘面口径后，迟到旧命中不能覆盖新结果", async () => {
    const paramsA = { date: "1988-04-10", time: "08:15:00", zone: "+00:00", latitude: 51.5, longitude: -0.12 };
    const paramsB = { date: "1992-07-08", time: "16:45:00", zone: "+05:30", latitude: 19.1, longitude: 72.8 };
    const recordOf = (id: string, name: string, params: typeof paramsA) => ({ id, name, recordType: "chart", chart: { params, result: { ...structuredClone(source), params } } });
    const first = recordOf("a", "甲", paramsA), second = recordOf("b", "乙", paramsB);
    listLocal.mockResolvedValue([first, second]); getLocal.mockImplementation(async (id: string) => id === "a" ? first : second);
    let finishOld!: (value: any) => void;
    fetchElectionPdHits.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }))
      .mockResolvedValueOnce([{ date: "2026-11-04", deltaDays: 1, significator: "新星", promissor: "新命中" }]);
    panel(); await screen.findByLabelText("择日星盘");
    fireEvent.click(screen.getByRole("button", { name: "选本命盘" }));
    fireEvent.click(await screen.findByRole("button", { name: "甲" }));
    await screen.findByRole("button", { name: "清除本命" });
    fireEvent.click(screen.getByRole("tab", { name: "合参" }));
    fireEvent.click(screen.getByRole("button", { name: "拉主限命中" }));
    await waitFor(() => expect(fetchElectionPdHits).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "清除本命" }));
    fireEvent.click(screen.getByRole("button", { name: "选本命盘" }));
    fireEvent.click(await screen.findByRole("button", { name: "乙" }));
    await screen.findByRole("button", { name: "清除本命" });
    await choose("择日宫制", /Alcabitus/);
    await choose("择日黄道", "恒星黄道 · lahiri");
    await waitFor(() => expect(screen.getByRole("button", { name: "拉主限命中" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "拉主限命中" }));
    expect(await screen.findByText(/新命中/)).toBeVisible();
    expect(fetchElectionPdHits.mock.calls[1][0]).toMatchObject({
      date: "1992/07/08", time: "16:45:00", zone: "+05:30", lat: 19.1, lon: 72.8,
      hsys: 1, zodiacal: 1, siderealAyanamsa: "lahiri",
    });
    await act(async () => finishOld([{ date: "2026-11-01", deltaDays: -2, significator: "旧星", promissor: "旧命中" }]));
    expect(screen.getByText(/新命中/)).toBeVisible();
    expect(screen.queryByText(/旧命中/)).toBeNull();
  });

  it("流派口径和盘面参数跨重新进入保留，婚点视角不作为默认值保存", async () => {
    const view = panel();
    await screen.findByLabelText("择日星盘");
    fireEvent.click(screen.getByRole("button", { name: "流派口径" }));
    await choose("界系（判读层）", "埃及界");
    await choose("婚点视角", "女方");
    await choose("择日宫制", /Alcabitus/);
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params.hsys).toBe(1));
    view.unmount();
    panel();
    await screen.findByLabelText("择日星盘");
    expect(screen.getByLabelText("界系（判读层）")).toHaveTextContent("埃及界");
    expect(screen.getByLabelText("婚点视角")).toHaveTextContent("随流派");
    expect(screen.getByLabelText("择日宫制")).toHaveTextContent("Alcabitus");
    expect(calculateChartNative.mock.calls.at(-1)![0].params.hsys).toBe(1);
  });

  it("外环样式改变盘面并跨页面保存，方形盘置灰；术语可查看", async () => {
    const view = panel();
    await screen.findByLabelText("择日星盘");
    const calls = calculateChartNative.mock.calls.length;
    const ring = screen.getByLabelText("择日外环样式");
    expect(ring).toHaveTextContent("清简");
    await choose("择日外环样式", "经典");
    expect(screen.getByLabelText("择日星盘")).toHaveAttribute("data-ring-style", "original");
    expect(calculateChartNative).toHaveBeenCalledTimes(calls);
    fireEvent.click(screen.getByRole("button", { name: "术语速查" }));
    expect(within(screen.getByRole("dialog", { name: "术语速查（西洋卜卦/择日）" })).getByText("空亡(VOC)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "关闭术语速查" }));
    await choose("择日盘面美术", "中世纪盘");
    expect(ring).toBeDisabled();
    view.unmount();
    panel();
    await screen.findByLabelText("择日星盘");
    expect(screen.getByLabelText("择日外环样式")).toHaveTextContent("经典");
    expect(screen.getByLabelText("择日外环样式")).toBeDisabled();
  });

  it("事件盘保存当前结果和择日选项，重新打开时还原而不改成此刻", async () => {
    const view = panel();
    await screen.findByLabelText("择日星盘");
    await choose("择日用事类型", "买卖交易");
    await choose("择日买卖方向", "购入");
    fireEvent.click(screen.getByRole("button", { name: "流派口径" }));
    await choose("界系（判读层）", "埃及界");
    fireEvent.click(screen.getByRole("button", { name: "存为事件盘" }));
    const dialog = screen.getByRole("dialog", { name: "存为事件盘" });
    fireEvent.change(within(dialog).getByLabelText("事件名称"), { target: { value: "测试择日" } });
    fireEvent.change(within(dialog).getByLabelText("备注"), { target: { value: "验证案例" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "保存事件盘" }));
    await waitFor(() => expect(saveLocal).toHaveBeenCalledTimes(1));
    const [savedChart, metadata] = saveLocal.mock.calls[0];
    expect(createArchiveRecord(savedChart, metadata)).toMatchObject({ recordType: "case", name: "测试择日" });
    expect(savedChart).toMatchObject({ kind: "germany", name: "测试择日", params: { date: "2026-11-03", time: "22:24:05", zone: "+08:00", latitude: 30, longitude: 120 }, result: { marker: "22:24:05" } });
    expect(metadata).toMatchObject({ recordType: "case", notes: "验证案例", settings: { schema: "divination-election-v1", module: "election", extra: { topicId: "trade", tradeSide: "buy", electionParams: { termsVariant: 0 } } } });
    view.unmount();
    calculateChartNative.mockClear();
    render(<ElectionPanel referenceLayout chart={{ ...savedChart, recordType: "case", settings: metadata.settings }} />);
    expect(await screen.findByLabelText("择日星盘")).toHaveTextContent("22:24:05");
    expect(screen.getByRole("button", { name: "择日时间" })).toHaveTextContent("2026-11-03 22:24:05");
    expect(screen.getByLabelText("择日用事类型")).toHaveTextContent("买卖交易");
    expect(screen.getByLabelText("择日买卖方向")).toHaveTextContent("购入");
    expect(screen.getByLabelText("界系（判读层）")).toHaveTextContent("埃及界");
    expect(calculateChartNative).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "时间向后" }));
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(1));
  });

  it("输入已改变或正在起盘时不保存过期事件盘", async () => {
    panel();
    await screen.findByLabelText("择日星盘");
    calculateChartNative.mockImplementationOnce(() => new Promise(() => {}));
    quickTime("20261103093000");
    expect(screen.getByRole("button", { name: "存为事件盘" })).toBeDisabled();
    expect(saveLocal).not.toHaveBeenCalled();
  });

  it("用事变化后清除旧用事的择优结果", async () => {
    panel(); await screen.findByLabelText("择日星盘");
    fireEvent.click(within(screen.getByLabelText("择日设置")).getByRole("button", { name: "本日逐时择优" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: /用此刻/ })).toHaveLength(17), { timeout: 10000 });
    await choose("择日用事类型", "出行");
    expect(screen.queryByLabelText("择日择优扫描")).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByLabelText("择日设置")).getByRole("button", { name: "本日逐时择优" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: /用此刻/ })).toHaveLength(17), { timeout: 10000 });
    fireEvent.click(screen.getByRole("button", { name: "流派口径" }));
    await choose("界系（判读层）", "埃及界");
    expect(screen.queryByLabelText("择日择优扫描")).not.toBeInTheDocument();
  }, 20000);

  it("旧扫描在新时间扫描完成后返回，也不能覆盖新结果", async () => {
    const oldPending: Array<() => void> = [];
    let holdOld = true;
    calculateChartNative.mockImplementation(async ({ name, params }: any) => {
      if (holdOld && name === "择日·合参时刻盘" && params.date === "2026/11/03") {
        return new Promise(resolve => oldPending.push(() => resolve(envelope(params))));
      }
      return envelope(params);
    });
    panel(); await screen.findByLabelText("择日星盘");
    const settings = screen.getByLabelText("择日设置");
    fireEvent.click(within(settings).getByRole("button", { name: "本日逐时择优" }));
    await waitFor(() => expect(oldPending).toHaveLength(3));
    quickTime("20261104093000");
    await waitFor(() => expect(screen.getByLabelText("择日星盘")).toHaveTextContent("09:30:00"));
    fireEvent.click(within(settings).getByRole("button", { name: "本日逐时择优" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: /用此刻 2026-11-04/ })).toHaveLength(17), { timeout: 10000 });
    await act(async () => { holdOld = false; oldPending.forEach(finish => finish()); await scanPromises[0]; });
    expect(screen.getAllByRole("button", { name: /用此刻 2026-11-04/ })).toHaveLength(17);
    expect(screen.queryByRole("button", { name: /用此刻 2026-11-03/ })).not.toBeInTheDocument();
  }, 20000);

  it("地点变化后丢弃已发出的旧地点扫描结果", async () => {
    const pending: Array<() => void> = [];
    calculateChartNative.mockImplementation(async ({ name, params }: any) => {
      if (name === "择日·合参时刻盘") return new Promise(resolve => pending.push(() => resolve(envelope(params))));
      return envelope(params);
    });
    panel(); await screen.findByLabelText("择日星盘");
    fireEvent.click(within(screen.getByLabelText("择日设置")).getByRole("button", { name: "本日逐时择优" }));
    await waitFor(() => expect(pending).toHaveLength(3));
    fireEvent.click(screen.getByRole("button", { name: "选择地点" }));
    fireEvent.click(screen.getByRole("button", { name: "选伦敦" }));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ zone: "+00:00", lat: "51.5", lon: "-0.12" }));
    await act(async () => { pending.forEach(finish => finish()); await scanPromises[0]; });
    expect(screen.queryByLabelText("择日择优扫描")).not.toBeInTheDocument();
  });

  it("主动取消保留已经完成的扫描结果，不再排后续候选", async () => {
    const pending: Array<(error?: Error) => void> = [];
    calculateChartNative.mockImplementation(async ({ name, params }: any) => {
      if (name === "择日·合参时刻盘") {
        return new Promise((resolve, reject) => pending.push(error => {
          if (error) reject(error);
          else resolve(envelope(params));
        }));
      }
      return envelope(params);
    });
    panel(); await screen.findByLabelText("择日星盘");
    fireEvent.click(within(screen.getByLabelText("择日设置")).getByRole("button", { name: "本日逐时择优" }));
    await waitFor(() => expect(pending).toHaveLength(3));
    await act(async () => { pending[0](); });
    await waitFor(() => expect(pending).toHaveLength(4));
    fireEvent.click(screen.getByRole("button", { name: "取消择优扫描" }));
    await act(async () => {
      pending[1]();
      pending[2](new Error("取消后才返回的错误"));
      pending[3]();
      await scanPromises[0];
    });
    const scan = screen.getByLabelText("择日择优扫描");
    expect(scan).toHaveTextContent("已取消：完成 1/17");
    expect(within(scan).getAllByRole("button", { name: /用此刻/ })).toHaveLength(1);
    expect(scan).not.toHaveTextContent("取消后才返回的错误");
    expect(pending).toHaveLength(4);
  });

  it("全局排盘参数变化后重算当前事件盘，重算期间不能保存旧结果", async () => {
    setClassicalChartGlobal("fixedStarOrb", 1);
    const view = panel();
    await screen.findByLabelText("择日星盘");
    let finish!: (value: any) => void;
    calculateChartNative.mockImplementationOnce(({ params }: any) => new Promise(resolve => { finish = () => resolve(envelope(params, "更新后的盘")); }));
    act(() => setClassicalChartGlobal("fixedStarOrb", 3));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params.starOrb).toBe(3));
    expect(screen.getByRole("button", { name: "存为事件盘" })).toBeDisabled();
    await act(async () => finish(null));
    expect(await screen.findByLabelText("择日星盘")).toHaveTextContent("更新后的盘");
    expect(screen.getByRole("button", { name: "存为事件盘" })).toBeEnabled();
    view.unmount();
    setClassicalChartGlobal("fixedStarOrb", 1);
  });

});
