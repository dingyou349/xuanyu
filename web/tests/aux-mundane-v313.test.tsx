import { chooseSelectOption } from "./helpers/select";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const { calculateChartNative, fetchPreciseJieqiSeed, fetchMundaneEvents, solveSiderealIngress, solveVedicSolarIngress, nativeRequest } = vi.hoisted(() => ({
  calculateChartNative: vi.fn(), fetchPreciseJieqiSeed: vi.fn(), fetchMundaneEvents: vi.fn(), solveSiderealIngress: vi.fn(), solveVedicSolarIngress: vi.fn(), nativeRequest: vi.fn(),
}));
const pickerMode = vi.hoisted(() => ({ real: false }));
vi.mock("../src/platform/tauriBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()), calculateChartNative,
}));
vi.mock("../src/platform/mundane/index", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/platform/mundane/index")>()), fetchPreciseJieqiSeed, fetchMundaneEvents, solveSiderealIngress, solveVedicSolarIngress, nativeRequest,
}));
vi.mock("../src/renderers/astro/AstroWheel", () => ({
  AstroWheel: ({ chartData, settings }: any) => <div aria-label="世俗星盘" data-ring-style={settings?.ringStyle}>{chartData?.result?.marker}</div>,
}));
vi.mock("../src/components/CityPickerModal", async original => {
  const {CityPickerModal: RealPicker} = await original<typeof import("../src/components/CityPickerModal")>();
  return {CityPickerModal: (props: any) => pickerMode.real ? <RealPicker {...props} /> : <div role="dialog" aria-label="选地点">
    <button onClick={() => props.onConfirm({ latitude: 51.5, longitude: -0.12, zone: "+00:00", city: "伦敦", fullName: "伦敦" })}>选伦敦</button>
    <button onClick={props.onCancel}>取消</button>
  </div>};
});
import { MundanePanel } from "../src/renderers/mundane/MundanePanel";
import { archiveRepository } from "../src/archive/repository";
import { createArchiveRecord } from "../src/archive/types";
import { MUNDANE_TYPES, MUNDANE_RULESETS, MUNDANE_ORB_SCHEME_CN, MUNDANE_INGRESS_RULE_CN, SOLUNAR_WEIGHTS, ANGULARITY_ORBS, INGRESSES, allRegions, regionCandidates } from "../src/platform/mundane/index";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS } from "../src/renderers/astroSettings/astroOriginalSettingsOptions";
const oracle = JSON.parse(readFileSync(path.resolve(process.cwd(), "tests/fixtures/election-original-source-oracle.json"), "utf8"));
const source = oracle.charts.c1;
const host = { kind: "astrology", name: "本命", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 }, result: source };
const envelope = (params: any) => ({ kind: "astrology", params, result: { ...structuredClone(source), marker: `${params.date} ${params.time}`, params } });
const panel = () => render(<MundanePanel referenceLayout chart={host} year={1990} zone="+08:00" lon={120} lat={30} />);
const choiceLabel = (name: string, value: string): string => {
  if (name === "世俗盘类型") return MUNDANE_TYPES.find((x: any) => x.key === value)?.label;
  if (name === "世运规则集") return MUNDANE_RULESETS.find((x: any) => x.key === value)?.label;
  if (name === "入境主管制") return value === "auto" ? "随流派（默认）" : (MUNDANE_INGRESS_RULE_CN as any)[value];
  if (name === "判读容许度") return value === "auto" ? "随流派（默认）" : (MUNDANE_ORB_SCHEME_CN as any)[value];
  if (name === "强度口径") return (SOLUNAR_WEIGHTS as any)[value]?.cn;
  if (name === "角化容许") return ANGULARITY_ORBS.find((x: any) => String(x.orb) === value)?.cn;
  if (name === "大运年长口径") return value === "360" ? "360（传统）" : "365.2425（现代）";
  if (name === "世俗宫制") return ASTRO_FULL_HOUSE_SYSTEMS.find(x => String(x.value) === value)?.label || "";
  if (name === "世俗黄道") return value === "tropical" ? "回归黄道" : `恒星黄道 · ${ASTRO_SIDEREAL_AYANAMSA_OPTIONS.find(x => x.value === value.slice(9))?.label}`;
  if (name === "选择地区盘") return (allRegions() as any)[value]?.cn;
  if (name === "建置时刻候选") return regionCandidates("philadelphia_1776")?.find((x: any) => x.key === value)?.label;
  if (name === "入宫节气") return INGRESSES.find((x: any) => x.term === value)?.label;
  if (name === "首都速填" || name === "选择首都重定位") return value;
  throw new Error(`测试未定义选项: ${name} ${value}`);
};
const choose = async (name: string, value: string) => {
  fireEvent.click(screen.getByRole("combobox", { name }));
  const item = await screen.findByRole("option", { name: choiceLabel(name, value) });
  fireEvent.pointerDown(item, { pointerType: "mouse" }); fireEvent.click(item);
};
const choiceDisplayLabel = (name: string, value: string): string => {
  if (name === "世运规则集") return MUNDANE_RULESETS.find((x: any) => x.key === value)?.short;
  if ((name === "判读容许度" || name === "入境主管制") && value === "auto") return "随流派";
  return choiceLabel(name, value);
};
const quickTime = (digits: string) => {
  fireEvent.doubleClick(screen.getByRole("button", { name: "世俗时间" }));
  fireEvent.change(screen.getByLabelText("世俗快捷时间"), { target: { value: digits } });
};
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-11-03T14:24:05Z"));
  calculateChartNative.mockReset(); fetchPreciseJieqiSeed.mockReset(); fetchMundaneEvents.mockReset(); solveSiderealIngress.mockReset(); solveVedicSolarIngress.mockReset(); nativeRequest.mockReset();
  solveSiderealIngress.mockResolvedValue({ moment: "2025-01-14 12:34:56" });
  solveVedicSolarIngress.mockResolvedValue({ moment: "2024-07-16 12:34:56" });
  calculateChartNative.mockImplementation(async ({ params }: any) => envelope(params));
  fetchPreciseJieqiSeed.mockResolvedValue({ 春分: { time: "2026-03-20 10:46:14" }, 夏至: { time: "2026-06-21 16:24:00" } });
  fetchMundaneEvents.mockResolvedValue({ lunations: [{ phase: "New Moon", localTime: "2026-02-17 20:01:02", sign: "aquarius" }], eclipses: [] });
  localStorage.clear(); sessionStorage.clear();
});
afterEach(() => { cleanup(); pickerMode.real = false; vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("辅盘世俗 · 参考端起盘", () => {
  it("桌面参考布局复用有界工作台和正方形盘面", async () => {
    let phone = false;
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, get matches() { return phone && query === "(max-width: 767px)"; },
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
    const view = panel();
    const wheel = await screen.findByLabelText("世俗星盘");
    const workbench = view.container.querySelector('[data-workbench-height="fill"]');
    expect(workbench).toHaveAttribute("data-workbench-columns", "standard");
    expect(workbench?.children).toHaveLength(3);
    expect(workbench?.children[0]).toHaveAttribute("aria-label", "世俗设置");
    expect(workbench?.children[1]?.querySelector('[aria-label="世俗盘面"]') ?? workbench?.children[1]).toHaveAttribute("aria-label", "世俗盘面");
    expect(workbench?.children[2]).toHaveAttribute("aria-label", "世俗判读");
    expect(wheel.closest('[data-workbench-canvas="square"]')).toBeInTheDocument();
    act(() => { phone = true; window.dispatchEvent(new Event("resize")); });
    expect(screen.getByLabelText("世俗星盘")).toBe(wheel);
    expect(screen.getByRole("button", { name: "世俗参数" })).toBeVisible();
    act(() => { phone = false; window.dispatchEvent(new Event("resize")); });
    expect(screen.getByLabelText("世俗星盘")).toBe(wheel);
  });
  it("更改地点依事件日期更新时区并保留世俗钟面", async () => {
    pickerMode.real = true;
    panel(); await screen.findByLabelText("世俗星盘");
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
  it("手机先显示星盘，参数与判读保留选择并能从盘面按此刻起盘", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
    const view = panel();
    expect(await screen.findByLabelText("世俗星盘")).toBeVisible();
    expect(screen.getByLabelText("世俗盘类型")).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "世俗参数" }));
    let settings = await screen.findByRole("dialog", { name: "世俗参数" });
    await choose("世俗盘类型", "solecl");
    expect(within(settings).getByRole("button", { name: "扫描当年食相" })).toBeVisible();
    fireEvent.click(within(settings).getByRole("button", { name: "选择地点" }));
    fireEvent.click(screen.getByRole("button", { name: "选伦敦" }));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ zone: "+00:00", lat: "51.5", lon: "-0.12" }));
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "世俗判读" }));
    let details = await screen.findByRole("dialog", { name: "世俗判读" });
    fireEvent.click(within(details).getByRole("tab", { name: "恒星" }));
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "世俗判读" }));
    details = await screen.findByRole("dialog", { name: "世俗判读" });
    expect(within(details).getByRole("tab", { name: "恒星" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    vi.setSystemTime(new Date("2026-11-03T15:30:00Z"));
    fireEvent.click(screen.getByRole("button", { name: "此刻起盘" }));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "2026/11/03", time: "15:30:00", zone: "+00:00" }));
    view.rerender(<MundanePanel referenceLayout chart={host} year={1990} zone="+08:00" lon={120} lat={30} active={false} />);
    expect(screen.queryByRole("button", { name: "世俗参数" })).not.toBeInTheDocument();
    view.rerender(<MundanePanel referenceLayout chart={host} year={1990} zone="+08:00" lon={120} lat={30} active />);
    fireEvent.click(screen.getByRole("button", { name: "世俗参数" }));
    settings = await screen.findByRole("dialog", { name: "世俗参数" });
    expect(within(settings).getByRole("combobox", { name: "世俗盘类型" })).toHaveTextContent("日食图");
  });

  it("规则集收起态显示简称，展开仍提供完整名称", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    const control = screen.getByRole("combobox", { name: "世运规则集" });
    expect(control).toHaveTextContent("现代");
    expect(control).not.toHaveTextContent("Carter");
    fireEvent.click(control);
    expect(await screen.findByRole("option", { name: "现代(Carter–Campion)" })).toBeVisible();
  });
  it("设置分组可折叠，判读页签可用方向键切换", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    const toggle = screen.getByRole("button", { name: "世俗盘设置" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("combobox", { name: "世运规则集" })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.getByRole("combobox", { name: "世运规则集" })).toBeEnabled();
    const tablist = screen.getByRole("tablist", { name: "世俗占星页签" });
    for (const tab of within(tablist).getAllByRole("tab")) {
      const panel = document.getElementById(tab.getAttribute("aria-controls") || "");
      expect(panel).toHaveAttribute("role", "tabpanel");
      expect(panel).toHaveAttribute("aria-labelledby", tab.id);
    }
    const overview = screen.getByRole("tab", { name: "概览" });
    overview.focus(); fireEvent.keyDown(overview, { key: "ArrowRight" });
    const judgment = screen.getByRole("tab", { name: "判读" });
    expect(judgment).toHaveAttribute("aria-selected", "true");
    expect(judgment).toHaveFocus();
    expect(document.getElementById(judgment.getAttribute("aria-controls") || "")).toHaveAttribute("aria-labelledby", judgment.id);
  });
  it("切换世俗周期页签后保留输入，且每个标签关联面板", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "cycles");
    const tabs = within(screen.getByRole("tablist", { name: "世俗占星页签" })).getAllByRole("tab");
    for (const tab of tabs) {
      const panel = document.getElementById(tab.getAttribute("aria-controls") || "");
      expect(panel).toHaveAttribute("role", "tabpanel");
      expect(panel).toHaveAttribute("aria-labelledby", tab.id);
    }
    fireEvent.change(screen.getByLabelText("周期起始年"), { target: { value: "2000" } });
    fireEvent.click(screen.getByRole("tab", { name: "巴博指数（Barbault）" }));
    fireEvent.click(screen.getByRole("tab", { name: "木土纪元" }));
    expect(screen.getByLabelText("周期起始年")).toHaveValue(2000);
  });
  it("世运规则集支持键盘选择且事件对话框 Escape 恢复焦点", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    const control = screen.getByRole("combobox", { name: "世运规则集" });
    control.focus(); fireEvent.keyDown(control, { key: "ArrowDown" });
    const selected = await screen.findByRole("option", { selected: true });
    await waitFor(() => expect(selected).toHaveFocus());
    fireEvent.keyDown(selected, { key: "Escape" });
    await waitFor(() => expect(control).toHaveFocus());
    const open = screen.getByRole("button", { name: "存为事件盘" });
    open.focus(); fireEvent.click(open);
    expect(await screen.findByRole("dialog", { name: "存为事件盘" })).toBeVisible();
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "存为事件盘" })).toBeNull());
    expect(open).toHaveFocus();
  });
  it("参考布局的建国上升座选择更新 Muntha 结果", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "vedicmundane");
    fireEvent.change(screen.getByLabelText("建国年"), { target: { value: "2024" } });
    expect(screen.getByText(/Muntha 敏感点：双子/)).toBeTruthy();
    fireEvent.click(screen.getByRole("combobox", { name: "建国上升座" }));
    const option = await screen.findByRole("option", { name: "金牛" });
    fireEvent.pointerDown(option, { pointerType: "mouse" }); fireEvent.click(option);
    expect(screen.getByText(/Muntha 敏感点：巨蟹/)).toBeTruthy();
    expect(screen.getByLabelText("世俗设置")).toBeTruthy();
    expect(screen.getByLabelText("世俗判读")).toBeTruthy();
  });
  it("自定义恒星岁差必须提供历元和角度，重开后以同一口径起盘", async () => {
    const view = panel(); await screen.findByLabelText("世俗星盘");
    const count = calculateChartNative.mock.calls.length;
    await choose("世俗黄道", "sidereal:user");
    expect(await screen.findByText(/自定义岁差缺少/)).toBeTruthy();
    expect(calculateChartNative).toHaveBeenCalledTimes(count);
    fireEvent.change(screen.getByLabelText("世俗自定义岁差参考历元 JD"), { target: { value: "2451545" } });
    fireEvent.change(screen.getByLabelText("世俗自定义岁差基准角度"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "应用世俗自定义岁差" }));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 0 }));
    view.unmount(); calculateChartNative.mockClear(); panel();
    await waitFor(() => expect(calculateChartNative.mock.calls[0][0].params).toMatchObject({ siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 0 }));
  });
  it("服务未回传自定义数值时，事件档案仍保存已计算历元", async () => {
    calculateChartNative.mockImplementation(async ({ params }: any) => {
      const chart = envelope(params);
      const { userAyanT0, userAyanDeg, ...rest } = params;
      chart.result.params = { ...rest, zodiacal: Number(params.zodiacal) === 1 ? "Sidereal" : "Tropical" };
      return chart;
    });
    const save = vi.spyOn(archiveRepository, "saveLocal").mockImplementation(async (chart, metadata) => createArchiveRecord(chart, metadata));
    const view = panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗黄道", "sidereal:user");
    fireEvent.change(screen.getByLabelText("世俗自定义岁差参考历元 JD"), { target: { value: "2451545" } });
    fireEvent.change(screen.getByLabelText("世俗自定义岁差基准角度"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "应用世俗自定义岁差" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "存为事件盘" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "存为事件盘" }));
    fireEvent.change(screen.getByLabelText("事件名称"), { target: { value: "自定义世俗" } });
    fireEvent.click(screen.getByRole("button", { name: "保存事件盘" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const [savedChart, metadata] = save.mock.calls[0];
    expect(savedChart.params).toMatchObject({ zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 0 });
    view.unmount(); calculateChartNative.mockClear();
    localStorage.setItem("horosa.astro.customAyanamsa.v1", JSON.stringify({ slots: [{ name: "其他", t0: 2451545, deg: 12 }], current: 0 }));
    render(<MundanePanel referenceLayout chart={{ ...savedChart, recordType: "case", settings: metadata!.settings }} />);
    expect(screen.getByLabelText("世俗自定义岁差基准角度")).toHaveValue(0);
    expect(calculateChartNative).not.toHaveBeenCalled();
  });
  it("旧事盘缺少自定义岁差值时不能保存或执行依赖该盘的计算", async () => {
    const params = { ...host.params, zodiacal: 1, siderealAyanamsa: "user" };
    render(<MundanePanel referenceLayout chart={{ ...host, params, result: source, recordType: "case", settings: { schema: "divination-mundane-v1", module: "mundane", extra: {} } }} />);
    expect(await screen.findByText(/自定义岁差缺少/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "存为事件盘" })).toBeDisabled();
    expect(calculateChartNative).not.toHaveBeenCalled();
    let rejectChart!: (reason: Error) => void;
    calculateChartNative.mockImplementationOnce(() => new Promise((_, reject) => { rejectChart = reject; }));
    fireEvent.change(screen.getByLabelText("世俗自定义岁差参考历元 JD"), { target: { value: "2451545" } });
    fireEvent.change(screen.getByLabelText("世俗自定义岁差基准角度"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "应用世俗自定义岁差" }));
    await act(async () => rejectChart(new Error("故障")));
    expect(await screen.findByText(/故障/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "存为事件盘" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "重算星盘" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "存为事件盘" })).toBeEnabled());
  });
  it("旧事件档案的 Sidereal 黄道与自定义历元可恢复", async () => {
    const params = { ...host.params, zodiacal: "Sidereal", siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 0 };
    render(<MundanePanel referenceLayout chart={{ ...host, params, result: source, recordType: "case", settings: { schema: "divination-mundane-v1", module: "mundane", extra: {} } }} />);
    expect(await screen.findByLabelText("世俗星盘")).toBeTruthy();
    expect(screen.getByLabelText("世俗黄道")).toHaveTextContent(choiceLabel("世俗黄道", "sidereal:user"));
    expect(screen.getByLabelText("世俗自定义岁差基准角度")).toHaveValue(0);
    expect(calculateChartNative).not.toHaveBeenCalled();
  });
  it("点击周期事件按 UTC 精确时刻起地区盘，天文年零转换为公元前一年", async () => {
    nativeRequest.mockResolvedValue({ Result: { conjunctions: [{ year: 0, month: 6, day: 15, hour: 12.5, sign: 1, lon: 42 }] } });
    panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "cycles");
    fireEvent.click(await screen.findByRole("button", { name: /前1-06.*会合盘/ }));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({
      date: "-0001/06/15", time: "12:30:00", zone: "+00:00", ad: -1,
    }));
    expect(screen.getByLabelText("世俗盘类型")).toHaveTextContent(choiceLabel("世俗盘类型", "region"));
    expect(screen.getByRole("tab", { name: "判读" })).toHaveAttribute("aria-selected", "true");
  });
  it("时间栏快输和时区选择重新计算世俗盘", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    fireEvent.doubleClick(screen.getByRole("button", { name: "世俗时间" }));
    fireEvent.change(screen.getByLabelText("世俗快捷时间"), { target: { value: "20250102093000" } });
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "2025/01/02", time: "09:30:00", zone: "+08:00" }));
    fireEvent.click(screen.getByRole("button", { name: "世俗时间" }));
    chooseSelectOption("时区", "-05:00");
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "2025/01/02", time: "09:30:00", zone: "-05:00" }));
  });
  it("进入时在当前地点以此刻独立起盘，且尚未将它标为年盘", async () => {
    panel();
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(1));
    expect(calculateChartNative.mock.calls[0][0]).toMatchObject({ kind: "astrology", params: { date: "2026/11/03", time: "22:24:05", zone: "+08:00", lat: "30", lon: "120", hsys: 0, zodiacal: 0, tradition: 1 } });
    expect(await screen.findByLabelText("世俗星盘")).toHaveTextContent("2026/11/03 22:24:05");
    expect(screen.getByLabelText("世俗设置")).toBeTruthy();
    expect(screen.getByLabelText("世俗判读")).toBeTruthy();
    expect(screen.getByLabelText("入宫年份")).toHaveValue(2026);
    expect(screen.getByText(/左栏选年份与入宫节气/)).toBeTruthy();
  });

  it("只保存世俗排盘口径并在新会话中用于首次起盘", async () => {
    const view = panel(); await screen.findByLabelText("世俗星盘");
    await choose("世运规则集", "medieval");
    await choose("入境主管制", "quarterly");
    fireEvent.change(screen.getByLabelText("入宫年份"), { target: { value: "2001" } });
    await choose("世俗宫制", "3");
    await choose("世俗黄道", "sidereal:lahiri");
    await choose("世俗盘类型", "solecl");
    await choose("判读容许度", "moiety");
    await choose("世俗盘类型", "solunar");
    await choose("强度口径", "scheme_b");
    await choose("角化容许", "10");
    await choose("世俗盘类型", "vedicmundane");
    await choose("大运年长口径", "360");
    const saved = JSON.parse(localStorage.getItem("horosa.mundane.settings.v1") || "{}");
    expect(saved.values).toEqual({ mundaneRuleset: "medieval", mundaneIngressRule: "quarterly", hsys: 3,
      zodiacal: 1, siderealAyanamsa: "lahiri", mundaneOrbScheme: "moiety", solunarWeights: "scheme_b", solunarOrb: 10, vedicDashaYearLen: 360 });
    view.unmount(); calculateChartNative.mockClear(); panel();
    await waitFor(() => expect(calculateChartNative.mock.calls[0][0].params).toMatchObject({ hsys: 3, zodiacal: 1, siderealAyanamsa: "lahiri" }));
    expect(screen.getByLabelText("世俗盘类型")).toHaveTextContent(choiceLabel("世俗盘类型", "ingress"));
    expect(screen.getByLabelText("入宫年份")).toHaveValue(2026);
    expect(screen.getByLabelText("世运规则集")).toHaveTextContent(choiceDisplayLabel("世运规则集", "medieval"));
    expect(screen.getByLabelText("入境主管制")).toHaveTextContent(choiceDisplayLabel("入境主管制", "quarterly"));
    await choose("世俗盘类型", "solecl");
    expect(screen.getByLabelText("判读容许度")).toHaveTextContent(choiceDisplayLabel("判读容许度", "moiety"));
    await choose("世俗盘类型", "solunar");
    expect(screen.getByLabelText("强度口径")).toHaveTextContent(choiceLabel("强度口径", "scheme_b"));
    expect(screen.getByLabelText("角化容许")).toHaveTextContent(choiceLabel("角化容许", "10"));
    await choose("世俗盘类型", "vedicmundane");
    expect(screen.getByLabelText("大运年长口径")).toHaveTextContent(choiceLabel("大运年长口径", "360"));
  });

  it("缺失或损坏的保存值独立回退，旧事件盘不继承或覆盖本机默认", async () => {
    const key = "horosa.mundane.settings.v1";
    localStorage.setItem(key, JSON.stringify({ v: 1, values: { mundaneRuleset: "medieval", mundaneOrbScheme: "bad", hsys: "3", zodiacal: 1, siderealAyanamsa: "not-real" } }));
    let view = panel(); await screen.findByLabelText("世俗星盘");
    expect(screen.getByLabelText("世运规则集")).toHaveTextContent(choiceDisplayLabel("世运规则集", "medieval"));
    expect(screen.getByLabelText("世俗宫制")).toHaveTextContent(choiceLabel("世俗宫制", "0"));
    expect(screen.getByLabelText("世俗黄道")).toHaveTextContent(choiceLabel("世俗黄道", "sidereal:lahiri"));
    await choose("世俗盘类型", "solecl");
    expect(screen.getByLabelText("判读容许度")).toHaveTextContent(choiceDisplayLabel("判读容许度", "auto"));
    view.unmount();
    const before = localStorage.getItem(key);
    const oldCase = { ...host, kind: "germany", recordType: "case", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", lat: "30", lon: "120" }, settings: { schema: "divination-mundane-v1", module: "mundane", extra: {} } };
    view = render(<MundanePanel referenceLayout chart={oldCase} />);
    expect(await screen.findByLabelText("世俗星盘")).toBeTruthy();
    expect(screen.getByLabelText("世运规则集")).toHaveTextContent(choiceDisplayLabel("世运规则集", "modern"));
    expect(screen.getByLabelText("世俗宫制")).toHaveTextContent(choiceLabel("世俗宫制", "0"));
    expect(screen.getByLabelText("世俗黄道")).toHaveTextContent(choiceLabel("世俗黄道", "tropical"));
    expect(localStorage.getItem(key)).toBe(before);
    view.unmount();
    localStorage.setItem(key, "bad json");
    panel(); await screen.findByLabelText("世俗星盘");
    expect(screen.getByLabelText("世运规则集")).toHaveTextContent(choiceDisplayLabel("世运规则集", "modern"));
  });

  it("判读页由用户查格局，失败可重试并显示真实结果", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    fireEvent.click(screen.getByRole("tab", { name: "判读" }));
    expect(nativeRequest).not.toHaveBeenCalled();
    expect(screen.getByText(/点「查格局」检测/)).toBeTruthy();
    expect(screen.queryByText(/格局名录/)).toBeNull();
    nativeRequest.mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce({ Result: { patterns: [{ type: "grand_trine", points: ["sun", "moon", "mars"] }] } });
    fireEvent.click(screen.getByRole("button", { name: "查格局" }));
    expect(await screen.findByText("格局计算失败")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "查格局" }));
    expect(await screen.findByText("大三角")).toBeTruthy();
    const [url, init] = nativeRequest.mock.calls.at(-1)!;
    expect(String(url)).toContain("/astroextra/analysis");
    expect(JSON.parse(init.body)).toMatchObject({ date: "2026/11/03", time: "22:24:05", zone: "+08:00", lat: "30", lon: "120", hsys: 0, zodiacal: 0 });
  });

  it("换盘时立即清除旧格局并丢弃迟到响应", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    fireEvent.click(screen.getByRole("tab", { name: "判读" }));
    nativeRequest.mockResolvedValueOnce({ Result: { patterns: [{ type: "grand_trine", points: ["sun", "moon", "mars"] }] } });
    fireEvent.click(screen.getByRole("button", { name: "查格局" }));
    expect(await screen.findByText("大三角")).toBeTruthy();
    let finishPattern!: (response: any) => void;
    nativeRequest.mockImplementationOnce(() => new Promise(resolve => { finishPattern = resolve; }));
    fireEvent.click(screen.getByRole("button", { name: "查格局" }));
    let finishChart!: () => void;
    calculateChartNative.mockImplementationOnce(({ params }: any) => new Promise(resolve => { finishChart = () => resolve(envelope(params)); }));
    quickTime("20261103093000");
    expect(screen.queryByText("大三角")).toBeNull();
    expect(screen.getByRole("button", { name: "查格局" })).toBeDisabled();
    await act(async () => finishPattern({ Result: { patterns: [{ type: "grand_cross", points: ["sun", "moon", "mars", "saturn"] }] } }));
    expect(screen.queryByText("大十字")).toBeNull();
    await act(async () => finishChart());
    await waitFor(() => expect(screen.getByLabelText("世俗星盘")).toHaveTextContent("09:30:00"));
    nativeRequest.mockResolvedValueOnce({ Result: { patterns: [] } });
    fireEvent.click(screen.getByRole("button", { name: "查格局" }));
    expect(await screen.findByText("本盘无显著相位格局。")).toBeTruthy();
    expect(JSON.parse(nativeRequest.mock.calls.at(-1)![1].body).time).toBe("09:30:00");
  });

  it("食族首食日期可选公元前，按该日中午实际起盘", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "solecl");
    expect(screen.getByText("首食盘入口")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "按该日起盘" }));
    expect(screen.getByText(/请选择首食日期/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "首食时间" }));
    const picker = screen.getByRole("dialog", { name: "首食时间编辑器" });
    chooseSelectOption("纪元", "BC");
    const year = within(picker).getByLabelText("年份");
    fireEvent.focus(year); fireEvent.change(year, { target: { value: "500" } }); fireEvent.blur(year);
    chooseSelectOption("月份", "3月");
    chooseSelectOption("日期", "1");
    fireEvent.click(screen.getByRole("button", { name: "按该日起盘" }));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "-0500/03/01", time: "12:00:00", ad: -1, zone: "+08:00", lat: "30", lon: "120" }));
    expect(await screen.findByLabelText("世俗星盘")).toHaveTextContent("-0500/03/01 12:00:00");
    expect(screen.getByRole("button", { name: "世俗时间" })).toHaveTextContent("-0500-03-01 12:00:00");
  });

  it("入宫节气真实求根后起同一时刻的星盘并更新年盘概要", async () => {
    let finish!: (value: unknown) => void;
    fetchPreciseJieqiSeed.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    panel(); await screen.findByLabelText("世俗星盘");
    const stage = screen.getByRole("region", { name: "世俗盘面", busy: false });
    await choose("入宫节气", "夏至");
    fireEvent.click(screen.getByRole("button", { name: "排入宫盘" }));
    expect(stage).toHaveAttribute("aria-busy", "true");
    expect(within(stage).getByLabelText("世俗星盘")).toHaveTextContent("2026/11/03 22:24:05");
    await waitFor(() => expect(fetchPreciseJieqiSeed).toHaveBeenCalledWith(expect.objectContaining({ year: 2026, zone: "+08:00", jieqis: ["夏至"] })));
    await act(async () => finish({ 夏至: { time: "2026-06-21 16:24:00" } }));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "2026/06/21", time: "16:24:00" }));
    expect(await screen.findByLabelText("世俗星盘")).toHaveTextContent("2026/06/21 16:24:00");
    expect(stage).toHaveAttribute("aria-busy", "false");
    expect(screen.getByRole("button", { name: "世俗时间" })).toHaveTextContent("2026-06-21 16:24:00");
    expect(screen.getByText(/年份 2026 · 夏至/)).toBeTruthy();
  });

  it("扫描事件选中时刻后实际重算，地点和宫制也会触发新盘", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "newmoon");
    const settings = screen.getByLabelText("世俗设置");
    const judgment = screen.getByLabelText("世俗判读");
    expect(within(settings).getByText(/点「扫描」列出该年事件/)).toBeTruthy();
    expect(within(judgment).getByText(/左栏扫描并选取一个新月时刻起盘/)).toBeTruthy();
    fireEvent.click(within(settings).getByRole("button", { name: "扫描当年新月" }));
    const table = await within(settings).findByRole("table", { name: "2026 年新月事件表" });
    expect(within(judgment).queryByRole("table", { name: "2026 年新月事件表" })).toBeNull();
    const choice = within(table).getByRole("button", { name: /2026-02-17 20:01:02/ });
    fireEvent.click(choice);
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "2026/02/17", time: "20:01:02" }));
    expect(await screen.findByLabelText("世俗星盘")).toHaveTextContent("2026/02/17 20:01:02");
    expect(choice).toHaveAttribute("aria-pressed", "true");
    expect(within(judgment).getByText(/时刻 2026-02-17 20:01:02/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "选择地点" }));
    fireEvent.click(screen.getByRole("button", { name: "选伦敦" }));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ zone: "+00:00", lat: "51.5", lon: "-0.12" }));
    await choose("世俗宫制", "1");
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params.hsys).toBe(1));
  });

  it("扫描空结果和失败显示在设置栏，改年份后不保留旧列表", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "solecl");
    const settings = screen.getByLabelText("世俗设置");
    fireEvent.click(within(settings).getByRole("button", { name: "扫描当年食相" }));
    expect(await within(settings).findByText("该年无食相。 ".trim())).toBeTruthy();
    fireEvent.change(within(settings).getByLabelText("事件年份"), { target: { value: "2027" } });
    expect(within(settings).queryByText("该年无食相。 ".trim())).toBeNull();
    fetchMundaneEvents.mockResolvedValueOnce({ err: true });
    fireEvent.click(within(settings).getByRole("button", { name: "扫描当年食相" }));
    expect(await within(settings).findByText(/事件扫描失败/)).toBeTruthy();
  });

  it("连续选择食相时忽略迟到的旧盘和旧食时长", async () => {
    fetchMundaneEvents.mockResolvedValueOnce({ eclipses: [
      { kind: "solar", localTime: "2026-02-17 20:11:53", sign: "aquarius", eclipseType: "annular" },
      { kind: "solar", localTime: "2026-08-13 01:45:59", sign: "leo", eclipseType: "total" },
    ] });
    panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "solecl");
    fireEvent.click(screen.getByRole("button", { name: "扫描当年食相" }));
    const list = await screen.findByRole("table", { name: "2026 年食相事件表" });
    let oldChart!: () => void, oldDetail!: (result: any) => void;
    calculateChartNative.mockImplementationOnce(({ params }: any) => new Promise(resolve => { oldChart = () => resolve(envelope(params)); }));
    nativeRequest.mockImplementationOnce(() => new Promise(resolve => { oldDetail = resolve; }))
      .mockResolvedValueOnce({ Result: { durationHours: 4.2, influence: 4.2, influenceUnit: "年" } });
    fireEvent.click(within(list).getByRole("button", { name: /2026-02-17/ }));
    fireEvent.click(within(list).getByRole("button", { name: /2026-08-13/ }));
    expect(await screen.findByLabelText("世俗星盘")).toHaveTextContent("2026/08/13 01:45:59");
    expect(screen.getByLabelText("世俗判读")).toHaveTextContent("4.2 小时");
    await act(async () => { oldChart(); oldDetail({ Result: { durationHours: 9.9, influence: 9.9, influenceUnit: "年" } }); });
    expect(screen.getByLabelText("世俗星盘")).toHaveTextContent("2026/08/13 01:45:59");
    expect(screen.getByLabelText("世俗判读")).toHaveTextContent("4.2 小时");
    expect(within(list).getByRole("button", { name: /2026-08-13/ })).toHaveAttribute("aria-pressed", "true");
    expect(within(list).getByRole("button", { name: /2026-02-17/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("手动换时刻后不把旧事件判读附在新盘上", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "newmoon");
    fireEvent.click(screen.getByRole("button", { name: "扫描当年新月" }));
    const list = await screen.findByRole("table", { name: "2026 年新月事件表" });
    const selected = within(list).getByRole("button", { name: /2026-02-17/ });
    fireEvent.click(selected);
    await waitFor(() => expect(selected).toHaveAttribute("aria-pressed", "true"));
    quickTime("20261103093000");
    await waitFor(() => expect(screen.getByLabelText("世俗星盘")).toHaveTextContent("09:30:00"));
    expect(selected).toHaveAttribute("aria-pressed", "false");
    expect(within(screen.getByLabelText("世俗判读")).getByText(/左栏扫描并选取一个新月时刻起盘/)).toBeTruthy();
  });

  it("公元前年份扫描和食时长请求保留完整日期", async () => {
    fetchMundaneEvents.mockResolvedValueOnce({ eclipses: [{ kind: "solar", localTime: "-0500-03-01 10:20:30", sign: "pisces" }] });
    nativeRequest.mockResolvedValueOnce({ Result: { durationHours: 3.1, influence: 3.1, influenceUnit: "年" } });
    panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "solecl");
    fireEvent.change(screen.getByLabelText("事件年份"), { target: { value: "-500" } });
    fireEvent.click(screen.getByRole("button", { name: "扫描当年食相" }));
    expect(fetchMundaneEvents).toHaveBeenCalledWith(expect.objectContaining({ startDate: "-0500-01-01", endDate: "-0500-12-31" }));
    const list = await screen.findByRole("table", { name: "-500 年食相事件表" });
    fireEvent.click(within(list).getByRole("button", { name: /-0500-03-01/ }));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "-0500/03/01", time: "10:20:30", ad: -1 }));
    expect(JSON.parse(nativeRequest.mock.calls[0][1].body)).toMatchObject({ date: "-0500-03-01", time: "10:20:30", eclipseKind: "solar" });
  });

  it("迟到的入宫求根不能覆盖后选的手动时刻", async () => {
    let finish!: (value: any) => void;
    fetchPreciseJieqiSeed.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    panel(); await screen.findByLabelText("世俗星盘");
    fireEvent.click(screen.getByRole("button", { name: "排入宫盘" }));
    quickTime("20261103093000");
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params.time).toBe("09:30:00"));
    await act(async () => finish({ 春分: { time: "2026-03-20 10:46:14" } }));
    expect(screen.getByLabelText("世俗星盘")).toHaveTextContent("09:30:00");
    expect(calculateChartNative).toHaveBeenCalledTimes(2);
  });

  it("恒星入境求根后按 Fagan/Bradley 和 Campanus 起盘，排回归入宫时恢复原口径", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗宫制", "1");
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params.hsys).toBe(1));
    await choose("世俗盘类型", "solunar");
    fireEvent.change(screen.getByLabelText("恒星入境年份"), { target: { value: "2025" } });
    fireEvent.click(screen.getByRole("button", { name: "排恒星入境盘" }));
    await waitFor(() => expect(solveSiderealIngress).toHaveBeenCalledWith("capsolar", 2025, expect.objectContaining({ zone: "+08:00", lat: "30", lon: "120" })));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "2025/01/14", time: "12:34:56", zodiacal: 1, siderealAyanamsa: "fagan_bradley", hsys: 10, tradition: 0 }));
    expect(await screen.findByLabelText("世俗星盘")).toHaveTextContent("2025/01/14 12:34:56");
    expect(screen.getByLabelText("世俗宫制")).toHaveTextContent(choiceLabel("世俗宫制", "10"));
    await choose("世俗盘类型", "ingress");
    fireEvent.click(screen.getByRole("button", { name: "排入宫盘" }));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "2026/03/20", zodiacal: 0, hsys: 1, tradition: 1 }));
  });

  it("吠陀季盘使用 Lahiri 和整宫的真实求根时刻起盘", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "vedicmundane");
    fireEvent.change(screen.getByLabelText("吠陀年份"), { target: { value: "2024" } });
    fireEvent.click(screen.getByRole("button", { name: "夏季盘" }));
    await waitFor(() => expect(solveVedicSolarIngress).toHaveBeenCalledWith("ingress_90", 2024, expect.objectContaining({ zone: "+08:00" })));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "2024/07/16", time: "12:34:56", zodiacal: 1, siderealAyanamsa: "lahiri", hsys: 0, tradition: 0 }));
    expect(await screen.findByLabelText("世俗星盘")).toHaveTextContent("2024/07/16 12:34:56");
  });

  it("迟到的恒星入境求根不能覆盖新选择的日期与盘种", async () => {
    let finish!: (value: any) => void;
    solveSiderealIngress.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "solunar");
    fireEvent.click(screen.getByRole("button", { name: "排恒星入境盘" }));
    await waitFor(() => expect(solveSiderealIngress).toHaveBeenCalled());
    await choose("世俗盘类型", "ingress");
    quickTime("20261103093000");
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params.time).toBe("09:30:00"));
    await act(async () => finish({ moment: "2025-01-14 12:34:56" }));
    expect(screen.getByLabelText("世俗星盘")).toHaveTextContent("09:30:00");
    expect(calculateChartNative.mock.calls.at(-1)![0].params.zodiacal).toBe(0);
  });


  it("地区预置和候选时刻会以对应历史时刻、时区及坐标重排", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "region");
    await choose("选择地区盘", "philadelphia_1776");
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "1776/07/04", time: "17:10:00", zone: "-05:00", lat: "39n57", lon: "75w09" }));
    expect(await screen.findByLabelText("世俗星盘")).toHaveTextContent("1776/07/04 17:10:00");
    await choose("建置时刻候选", "b");
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "1776/07/04", time: "02:13:00", zone: "-05:00" }));
    expect(await screen.findByLabelText("世俗星盘")).toHaveTextContent("1776/07/04 02:13:00");
    fireEvent.click(screen.getByRole("tab", { name: "推运" }));
    expect(screen.getByLabelText("建置年")).toHaveValue(1776);
  });

  it("可把真实当前盘命名保存为地区盘，并在重新打开后恢复", async () => {
    const rendered = panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "region");
    fireEvent.click(screen.getByRole("button", { name: "＋ 存当前盘为地区盘" }));
    await choose("首都速填", "伦敦");
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ lat: "51n30", lon: "0w07" }));
    fireEvent.change(screen.getByLabelText("地区 / 事件名称"), { target: { value: "测试地区" } });
    await waitFor(() => expect(screen.getByRole("button", { name: "保存当前盘为地区盘" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "保存当前盘为地区盘" }));
    await waitFor(() => expect(screen.getByLabelText("选择地区盘")).toHaveTextContent(choiceLabel("选择地区盘", "user_测试地区_2026-11-03")));
    const saved = JSON.parse(localStorage.getItem("horosa.mundane.region.user.v1") || "{}");
    expect(saved["user_测试地区_2026-11-03"]).toMatchObject({ cn: "测试地区", date: "2026-11-03", time: "22:24:05", zone: "+08:00", lat: "51n30", lon: "0w07" });
    rendered.unmount(); panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "region");
    await choose("选择地区盘", "user_测试地区_2026-11-03");
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "2026/11/03", time: "22:24:05", lat: "51n30", lon: "0w07" }));
  });


  it("新时刻排盘期间不能把旧盘保存为当前地区盘", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "region");
    fireEvent.click(screen.getByRole("button", { name: "＋ 存当前盘为地区盘" }));
    fireEvent.change(screen.getByLabelText("地区 / 事件名称"), { target: { value: "测试地区" } });
    calculateChartNative.mockImplementationOnce(() => new Promise(() => {}));
    quickTime("20261103093000");
    expect(screen.getByRole("button", { name: "保存当前盘为地区盘" })).toBeDisabled();
    expect(localStorage.getItem("horosa.mundane.region.user.v1")).toBeNull();
  });

  it("切换地区候选时迟到的旧盘不会覆盖新的盘", async () => {
    let finish!: (value: any) => void;
    panel(); await screen.findByLabelText("世俗星盘");
    calculateChartNative.mockImplementationOnce(({ params }: any) => new Promise(resolve => { finish = () => resolve(envelope(params)); }));
    await choose("世俗盘类型", "region");
    await choose("选择地区盘", "philadelphia_1776");
    await choose("建置时刻候选", "b");
    await waitFor(() => expect(screen.getByRole("button", { name: "世俗时间" })).toHaveTextContent("02:13:00"));
    await act(async () => finish(undefined));
    expect(screen.getByLabelText("世俗星盘")).toHaveTextContent("02:13:00");
    expect(screen.getByLabelText("建置时刻候选")).toHaveTextContent(choiceLabel("建置时刻候选", "b"));
  });


  it("地区盘分钟微调会跨日重排，并按事件年的返照上升检验四轴", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "region");
    quickTime("20261103000020");
    await waitFor(() => expect(screen.getByLabelText("世俗星盘")).toHaveTextContent("00:00:20"));
    fireEvent.click(screen.getByRole("button", { name: "−1分" }));
    await waitFor(() => expect(calculateChartNative.mock.calls.at(-1)![0].params).toMatchObject({ date: "2026/11/02", time: "23:59:20" }));
    await waitFor(() => expect(screen.getByLabelText("世俗星盘")).toHaveTextContent("23:59:20"));
    for (const year of [1776, 1900, 2000]) {
      fireEvent.change(screen.getByLabelText("事件检验年份"), { target: { value: String(year) } });
      fireEvent.click(screen.getByRole("button", { name: "＋加入" }));
    }
    nativeRequest.mockImplementation(async (_url: string, init: any) => {
      const year = JSON.parse(init.body).startYear;
      return { Result: { rows: [{ solarAsc: { lon: ({ 1776: 15, 1900: 192, 2000: 278.9 } as any)[year] } }] } };
    });
    fireEvent.click(screen.getByRole("button", { name: "检验" }));
    expect(await screen.findByText(/收敛度 2\/3/)).toBeTruthy();
    expect(screen.getByText(/1776.*命中上升/)).toBeTruthy();
    expect(screen.getByText(/1900.*命中下降/)).toBeTruthy();
    expect(screen.getByText(/2000.*未中轴/)).toBeTruthy();
    const calls = nativeRequest.mock.calls.filter(([url]: any[]) => String(url).endsWith("/astroextra/returns"));
    expect(calls).toHaveLength(3);
    expect(JSON.parse(calls[0][1].body)).toMatchObject({ date: "2026/11/02", time: "23:59:20", lat: "30", lon: "120", startYear: 1776, count: 1 });
    fireEvent.click(screen.getByRole("button", { name: "+5分" }));
    await waitFor(() => expect(screen.queryByText(/收敛度 2\/3/)).toBeNull());
  });

  it("事件年检验期间切换时刻会丢弃迟到结果并停止后续请求，缺少上升返回错误", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "region");
    for (const year of [1776, 1900]) {
      fireEvent.change(screen.getByLabelText("事件检验年份"), { target: { value: String(year) } });
      fireEvent.click(screen.getByRole("button", { name: "＋加入" }));
    }
    let finish!: (result: any) => void;
    nativeRequest.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    fireEvent.click(screen.getByRole("button", { name: "检验" }));
    await waitFor(() => expect(nativeRequest).toHaveBeenCalledTimes(1));
    let finishChart!: () => void;
    calculateChartNative.mockImplementationOnce(({ params }: any) => new Promise(resolve => { finishChart = () => resolve(envelope(params)); }));
    quickTime("20261103093000");
    await act(async () => finish({ Result: { rows: [{ solarAsc: { lon: 12 } }] } }));
    expect(nativeRequest).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/收敛度/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "检验" }));
    expect(await screen.findByText(/请先按当前时间和地点起盘/)).toBeTruthy();
    await act(async () => finishChart());
    await waitFor(() => expect(screen.getByLabelText("世俗星盘")).toHaveTextContent("09:30:00"));
    nativeRequest.mockResolvedValueOnce({ Result: { rows: [{ solarAsc: null }] } });
    fireEvent.click(screen.getByRole("button", { name: "检验" }));
    expect(await screen.findByText(/返照上升数据不全/)).toBeTruthy();
    expect(screen.queryByText(/未中轴/)).toBeNull();
  });

  it("重定位可选择完整首都列表并显示实际计算的上升与天顶", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "region");
    fireEvent.click(screen.getByRole("combobox", { name: "选择首都重定位" }));
    expect((await screen.findAllByRole("option")).length).toBeGreaterThan(7);
    nativeRequest.mockResolvedValueOnce({ Result: { chart: source } });
    const city = screen.getByRole("option", { name: "伦敦" });
    fireEvent.pointerDown(city, { pointerType: "mouse" }); fireEvent.click(city);
    await waitFor(() => expect(nativeRequest).toHaveBeenCalledTimes(1));
    const [url, init] = nativeRequest.mock.calls[0];
    expect(String(url)).toContain("/astroextra/relocation");
    expect(JSON.parse(init.body)).toMatchObject({ relocLat: "51n30", relocLon: "0w07" });
    expect(await screen.findByText(/伦敦 上升/)).toHaveTextContent("白羊");
    expect(screen.getByText(/伦敦 天顶/)).toHaveTextContent("摩羯");
  });


  it("保存真实地区事件盘后可恢复时间、地点、盘型与世运设置且不重算", async () => {
    const save = vi.spyOn(archiveRepository, "saveLocal").mockImplementation(async (chart, metadata) => createArchiveRecord(chart, metadata));
    const view = panel(); await screen.findByLabelText("世俗星盘");
    await choose("世俗盘类型", "region");
    await choose("世运规则集", "medieval");
    await choose("选择地区盘", "philadelphia_1776");
    await waitFor(() => expect(screen.getByRole("button", { name: "世俗时间" })).toHaveTextContent("17:10:00"));
    await choose("建置时刻候选", "b");
    await waitFor(() => expect(screen.getByLabelText("世俗星盘")).toHaveTextContent("02:13:00"));
    fireEvent.click(screen.getByRole("button", { name: "存为事件盘" }));
    const dialog = screen.getByRole("dialog", { name: "存为事件盘" });
    fireEvent.change(within(dialog).getByLabelText("事件名称"), { target: { value: "测试世俗事件" } });
    fireEvent.change(within(dialog).getByLabelText("备注"), { target: { value: "地区案例" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "保存事件盘" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const [savedChart, metadata] = save.mock.calls[0];
    expect(createArchiveRecord(savedChart, metadata)).toMatchObject({ recordType: "case", name: "测试世俗事件" });
    expect(savedChart).toMatchObject({ kind: "germany", name: "测试世俗事件", params: { date: "1776-07-04", time: "02:13:00", zone: "-05:00", lat: 39.95, lon: -75.15, latitude: 39.95, longitude: -75.15 }, result: { marker: "1776/07/04 02:13:00", params: { lat: "39n57", lon: "75w09" } } });
    expect(metadata).toMatchObject({ recordType: "case", notes: "地区案例", settings: { schema: "divination-mundane-v1", module: "mundane", extra: { type: "region", rulesetKey: "medieval", regionKey: "philadelphia_1776", regionCandidate: "b" } } });
    view.unmount(); calculateChartNative.mockClear();
    render(<MundanePanel referenceLayout chart={{ ...savedChart, recordType: "case", settings: metadata!.settings }} />);
    expect(await screen.findByLabelText("世俗星盘")).toHaveTextContent("1776/07/04 02:13:00");
    expect(screen.getByRole("button", { name: "世俗时间" })).toHaveTextContent("1776-07-04 02:13:00");
    expect(screen.getByLabelText("世俗盘类型")).toHaveTextContent(choiceLabel("世俗盘类型", "region"));
    expect(screen.getByLabelText("世运规则集")).toHaveTextContent(choiceDisplayLabel("世运规则集", "medieval"));
    expect(screen.getByLabelText("选择地区盘")).toHaveTextContent(choiceLabel("选择地区盘", "philadelphia_1776"));
    expect(screen.getByLabelText("建置时刻候选")).toHaveTextContent(choiceLabel("建置时刻候选", "b"));
    expect(calculateChartNative).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("tab", { name: "推运" }));
    expect(screen.getByLabelText("建置年")).toHaveValue(1776);
  });

  it("切换盘型取消宫制重排后，旧盘不能按新宫制保存", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    let finish!: () => void;
    calculateChartNative.mockImplementationOnce(({ params }: any) => new Promise(resolve => { finish = () => resolve(envelope(params)); }));
    await choose("世俗宫制", "1");
    expect(screen.getByRole("button", { name: "存为事件盘" })).toBeDisabled();
    await choose("世俗盘类型", "region");
    expect(screen.getByRole("button", { name: "存为事件盘" })).toBeDisabled();
    await act(async () => finish());
    expect(screen.getByRole("button", { name: "存为事件盘" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "重算星盘" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "存为事件盘" })).toBeEnabled());
    expect(calculateChartNative.mock.calls.at(-1)![0].params.hsys).toBe(1);
  });

  it("新时刻起盘完成前不能保存旧事件盘", async () => {
    panel(); await screen.findByLabelText("世俗星盘");
    expect(screen.getByRole("button", { name: "存为事件盘" })).toBeEnabled();
    let finishChart!: () => void;
    calculateChartNative.mockImplementationOnce(({ params }: any) => new Promise(resolve => { finishChart = () => resolve(envelope(params)); }));
    quickTime("20261103093000");
    expect(screen.getByRole("button", { name: "存为事件盘" })).toBeDisabled();
    await act(async () => finishChart());
    await waitFor(() => expect(screen.getByRole("button", { name: "存为事件盘" })).toBeEnabled());
  });

});
