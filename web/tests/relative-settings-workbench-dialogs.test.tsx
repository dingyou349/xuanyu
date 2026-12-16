import { chooseOpenOption, chooseSelectOption, chooseSelectValue } from "./helpers/select";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const api = vi.hoisted(() => ({ pc: vi.fn(), chart: vi.fn() }));
vi.mock("../src/platform/tauriBridge", async importOriginal => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()),
  pcOperation: api.pc, calculateChartNative: api.chart,
}));
vi.mock("../src/renderers/astro/AstroWheel", () => ({
  AstroWheel: ({ chartData, settings }: any) => (
    <div aria-label="测试轮盘" data-style={settings.wheelStyle} data-aspects={String(settings.showAspectLines)} data-planets={JSON.stringify(settings.visiblePlanets)}>
      {chartData?.result?.chart?.objects?.[0]?.lon}
    </div>
  ),
}));
vi.mock("../src/renderers/astro/AstroInfoDeck", () => ({
  AstroInfoDeck: ({ chartData }: any) => <div aria-label="测试信息">{chartData?.result?.chart?.objects?.[0]?.lon}</div>,
}));

import { SynastryBoard } from "../src/renderers/relative/SynastryBoard";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { __resetClassicalGlobalsCacheForTest } from "../src/renderers/astroClassical/classicalChartGlobals.js";

const body = (lon: number) => ({ params: {}, chart: { objects: [{ id: "Sun", lon }], houses: [{ id: "House1", lon: 30 }] } });
const baseChart = (extraParams: Record<string, unknown> = {}) => ({
  kind: "synastry",
  params: {
    date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119, hsys: 1, zodiacal: 0,
    options: { secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00", secondLatitude: 26, secondLongitude: 119 },
    ...extraParams,
  },
  result: { inner: body(40), outer: body(60) },
}) as any;

const mountComposite = async (extraParams: Record<string, unknown> = {}) => {
  const view = render(<SynastryBoard chart={baseChart(extraParams)} variant="composite" />);
  await screen.findByLabelText("测试轮盘");
  return view;
};
const openDialog = async (btnName: string, dialogName = btnName) => {
  fireEvent.click(screen.getByRole("button", { name: btnName }));
  return screen.findByRole("dialog", { name: dialogName });
};
const openSettingsSection = async (section: "样式" | "相位" | "古典" | "界表") => {
  const panel = await openDialog("星盘与古典设置", "星盘设置");
  fireEvent.click(within(panel).getByRole("button", { name: section }));
  return panel;
};
const openTermsEditor = async () => {
  const panel = await openSettingsSection("界表");
  return within(panel).getByRole("region", { name: "界表配置" });
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  __resetClassicalGlobalsCacheForTest();
  vi.clearAllMocks();
  writeStudioViewMode("relative", "pro");
  writeStudioPinnedSidebar("relative", true);
});
afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); __resetClassicalGlobalsCacheForTest(); vi.unstubAllGlobals(); });

describe("合盘共享设置", () => {
  const response = (result: unknown) => ({ response: { ResultCode: 0, Result: result } });

  beforeEach(() => {
    api.pc.mockImplementation(async ({ params }: any) => response(params.relative === 1 ? body(params.hsys + 10) : { inner: body(params.hsys + 20), outer: body(params.hsys + 30) }));
    api.chart.mockImplementation(async ({ params }: any) => ({ params, result: body(params.hsys + 40) }));
  });

  it("各合盘页保留各自的侧栏折叠状态，重新挂载时使用最近保存的状态", async () => {
    const view = await mountComposite();
    expect(screen.getByRole("button", { name: "星盘样式" })).toHaveAttribute("aria-expanded", "true");
    view.rerender(<SynastryBoard chart={baseChart()} variant="davison" />);
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ relative: 2 }) })));
    fireEvent.click(screen.getByRole("button", { name: "星盘样式" }));
    expect(screen.getByRole("button", { name: "星盘样式" })).toHaveAttribute("aria-expanded", "false");
    view.rerender(<SynastryBoard chart={baseChart()} variant="composite" />);
    expect(screen.getByRole("button", { name: "星盘样式" })).toHaveAttribute("aria-expanded", "true");
    view.rerender(<SynastryBoard chart={baseChart()} variant="davison" />);
    expect(screen.getByRole("button", { name: "星盘样式" })).toHaveAttribute("aria-expanded", "false");
    view.unmount();
    render(<SynastryBoard chart={baseChart()} variant="composite" />);
    expect(screen.getByRole("button", { name: "星盘样式" })).toHaveAttribute("aria-expanded", "false");
  });

  it("Dykes 使用度数相位且独立于 Valens，并记住共享古典口径", async () => {
    await mountComposite();
    chooseSelectOption("合盘流派预设", "Dykes");
    expect(screen.getByLabelText("合盘流派预设")).toHaveTextContent("Dykes");
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ hsys: 0 }) })));
    expect(JSON.parse(localStorage.getItem("horosa.chart.classicalGlobals.v1") || "{}")).toMatchObject({
      termsVariant: 0, triplicity: "Dorothean", lotReversal: 1, sectBuffer: "geo", lotsDocReverse: 0,
    });
  });

  it("组合盘选择宫制、黄道及流派后用实际参数重算，按钮可重试", async () => {
    await mountComposite();
    expect(screen.getByLabelText("测试轮盘")).toHaveTextContent("11");
    expect(screen.getByRole("complementary", { name: "合盘设置" })).toBeVisible();
    chooseSelectOption("合盘宫制", "Placidus");
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ relative: 1, hsys: 3 }) })));
    expect(await screen.findByLabelText("测试轮盘")).toHaveTextContent("13");
    chooseSelectValue("合盘黄道", "sidereal:fagan_bradley");
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ zodiacal: 1, siderealAyanamsa: "fagan_bradley" }) })));
    expect(screen.getByRole("combobox", { name: "合盘流派预设" })).toHaveTextContent("自定");
    chooseSelectOption("合盘流派预设", "Ptolemy");
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({
      params: expect.objectContaining({ hsys: 9, zodiacal: 0, termsVariant: 1, triplicity: "Ptolemaic", lotReversal: 0, sectBuffer: "ptolemy5", lotsDocReverse: 1 }),
    })));
    expect(api.pc.mock.lastCall?.[0].params).toHaveProperty("orbs", { Venus: 7 });
    const before = api.pc.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "重算合盘" }));
    await waitFor(() => expect(api.pc.mock.calls.length).toBeGreaterThan(before));
    chooseSelectOption("合盘流派预设", "Brennan");
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ hsys: 1 }) })));
    expect(api.pc.mock.lastCall?.[0].params).not.toHaveProperty("orbs");
  });

  it("未知的旧宫制不会误显示为有效选项，重新选择后使用新值", async () => {
    await mountComposite({ hsys: 999 });
    expect(screen.getByRole("combobox", { name: "合盘宫制" })).toHaveTextContent("未选择");
    chooseSelectOption("合盘宫制", "Whole Sign");
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ hsys: 0 }) })));
    expect(screen.getByRole("combobox", { name: "合盘宫制" })).toHaveTextContent("Whole Sign");
  });

  it("3.14 合盘和派生盘沿用流派逐星容许度", async () => {
    const view = await mountComposite();
    chooseSelectOption("合盘流派预设", "Ptolemy");
    await waitFor(() => expect(api.pc.mock.lastCall?.[0].params.termsVariant).toBe(1));
    expect(api.pc.mock.lastCall?.[0].params).toHaveProperty("orbs", { Venus: 7 });
    view.rerender(<SynastryBoard chart={baseChart()} variant="midpoint" />);
    await waitFor(() => expect(api.chart).toHaveBeenCalled());
    expect(api.chart.mock.lastCall?.[0].params).toHaveProperty("orbs", { Venus: 7 });
    view.rerender(<SynastryBoard chart={baseChart()} variant="davison" />);
    await waitFor(() => expect(api.pc.mock.lastCall?.[0].params.relative).toBe(2));
    expect(api.pc.mock.lastCall?.[0].params).toHaveProperty("orbs", { Venus: 7 });
  });

  it("切换子页沿用盘制；影响盘和派生盘按新口径重算", async () => {
    const view = await mountComposite();
    chooseSelectOption("合盘宫制", "Regiomontanus");
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ hsys: 2 }) })));
    view.rerender(<SynastryBoard chart={baseChart()} variant="davison" />);
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ relative: 2, hsys: 2 }) })));
    expect(await screen.findByLabelText("测试轮盘")).toHaveTextContent("22");
    view.rerender(<SynastryBoard chart={baseChart()} variant="midpoint" />);
    await waitFor(() => expect(api.chart).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ hsys: 2 }) })));
    expect(await screen.findByLabelText("测试轮盘")).toHaveTextContent("42");
    view.rerender(<SynastryBoard chart={baseChart()} variant="marks" />);
    await waitFor(() => expect(api.chart.mock.calls.filter(([x]: any) => x.params.hsys === 2).length).toBeGreaterThanOrEqual(3));
  });

  it("显示与样式控件同步真实轮盘，刷新后保留当前盘的选项", async () => {
    const view = await mountComposite();
    chooseSelectOption("合盘宫制", "Regiomontanus");
    chooseSelectOption("盘面美术", "北印度盘");
    const aspects = screen.getByRole("checkbox", { name: "相位线" });
    fireEvent.click(aspects.closest("label")!);
    await waitFor(() => expect(screen.getByLabelText("测试轮盘")).toHaveAttribute("data-style", "northIndian"));
    expect(screen.getByLabelText("测试轮盘")).toHaveAttribute("data-aspects", "false");
    aspects.focus();
    fireEvent.keyDown(aspects, { key: " " });
    fireEvent.keyUp(aspects, { key: " " });
    await waitFor(() => expect(screen.getByLabelText("测试轮盘")).toHaveAttribute("data-aspects", "true"));
    fireEvent.click(aspects.closest("label")!);
    expect(screen.getByLabelText("测试轮盘")).toHaveAttribute("data-aspects", "false");
    view.unmount();
    render(<SynastryBoard chart={baseChart()} variant="composite" />);
    expect(screen.getByLabelText("合盘宫制")).toHaveTextContent("Regiomontanus");
    await screen.findByLabelText("测试轮盘");
  });

  it("连续选择时旧请求不能覆盖较新的结果", async () => {
    let finish!: (value: unknown) => void;
    api.pc.mockImplementationOnce(() => Promise.resolve(response(body(11))))
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockImplementationOnce(() => Promise.resolve(response(body(13))));
    await mountComposite();
    chooseSelectOption("合盘宫制", "Regiomontanus");
    await waitFor(() => expect(api.pc).toHaveBeenCalledTimes(2));
    chooseSelectOption("合盘宫制", "Placidus");
    expect(await screen.findByLabelText("测试轮盘")).toHaveTextContent("13");
    await act(async () => finish(response(body(12))));
    expect(screen.getByLabelText("测试轮盘")).toHaveTextContent("13");
  });

  it("自定义岁差缺少参数时不请求，填写后向原生计算传入数值", async () => {
    const view = await mountComposite();
    const before = api.pc.mock.calls.length;
    chooseSelectValue("合盘黄道", "sidereal:user");
    expect(screen.getByRole("alert")).toHaveTextContent("参考历元");
    expect(api.pc).toHaveBeenCalledTimes(before);
    fireEvent.change(screen.getByLabelText("参考历元"), { target: { value: "2451545" } });
    fireEvent.change(screen.getByLabelText("基准岁差角"), { target: { value: "23.5" } });
    await waitFor(() => expect(api.pc).toHaveBeenLastCalledWith(expect.objectContaining({
      params: expect.objectContaining({ siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5 }),
    })));
    view.rerender(<SynastryBoard chart={baseChart()} variant="midpoint" />);
    await waitFor(() => expect(api.chart).toHaveBeenCalledWith(expect.objectContaining({
      params: expect.objectContaining({ siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5 }),
    })));
    api.chart.mockClear();
    view.rerender(<SynastryBoard chart={baseChart()} variant="marks" />);
    await waitFor(() => expect(api.chart).toHaveBeenCalledTimes(2));
    for (const [request] of api.chart.mock.calls) {
      expect(request.params).toMatchObject({ siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5 });
    }
  });
});

describe("合盘参考设置弹层", () => {
  const extra = { westNodeType: "mean", termsVariant: 1, starOrb: 3 };
  beforeEach(() => { api.pc.mockResolvedValue({ response: { ResultCode: 0, Result: body(40) } }); });

  it("侧栏的宫制选择支持键盘打开，Escape 只关闭选项并返回焦点", async () => {
    await mountComposite(extra);
    const control = screen.getByRole("combobox", { name: "合盘宫制" });
    control.focus();
    fireEvent.keyDown(control, { key: "ArrowDown" });
    await screen.findByRole("listbox");
    fireEvent.keyDown(document.activeElement || control, { key: "Escape" });
    await waitFor(() => expect(control).toHaveFocus());
    expect(screen.getByRole("complementary", { name: "合盘设置" })).toBeVisible();
  });

  it("古典设置的选择器支持键盘打开并保留数值", async () => {
    await mountComposite(extra);
    const panel = await openSettingsSection("古典");
    const control = within(panel).getByRole("combobox", { name: "恒星平轨值" });
    control.focus();
    fireEvent.keyDown(control, { key: "ArrowDown" });
    await screen.findByRole("listbox");
    chooseOpenOption("1.5°");
    await waitFor(() => expect(api.pc.mock.lastCall?.[0].params.starOrb).toBe(1.5));
    expect(control).toHaveTextContent("1.5°");
  });

  it("自定义界表的星体选择在统一设置抽屉中可操作并保存", async () => {
    await mountComposite(extra);
    const editor = await openTermsEditor();
    const control = within(editor).getByRole("combobox", { name: "白羊第1界星体" });
    control.focus();
    expect(control).toHaveFocus();
    fireEvent.change(control, { target: { value: "mars" } });
    expect(control).toHaveValue("mars");
    fireEvent.click(within(editor).getByRole("button", { name: "保存并生效" }));
    await waitFor(() => expect(api.pc.mock.lastCall?.[0].params.customTermsDay[0][0]).toEqual(["mars", 6]));
    expect(JSON.parse(localStorage.getItem("horosa.astro.customTerms.v1") || "{}").day[0][0]).toEqual(["mars", 6]);
  });

  it("合并入口与侧栏快捷控件联动，星体、宫制和相位操作影响当前盘", async () => {
    await mountComposite(extra);
    for (const name of ["显示星体", "星盘与古典设置"]) expect(screen.getByRole("button", { name })).toBeVisible();
    const stars = await openDialog("显示星体");
    expect(within(stars).getByRole("tab", { name: "行星" })).toBeVisible();
    fireEvent.click(within(stars).getByRole("tab", { name: "希腊点" }));
    expect(within(stars).getByRole("tabpanel", { name: "希腊点" })).toBeVisible();
    fireEvent.keyDown(stars, { key: "Escape" });
    chooseSelectOption("合盘宫制", "Placidus");
    await waitFor(() => expect(api.pc.mock.lastCall?.[0].params.hsys).toBe(3));
    expect(screen.getByLabelText("合盘宫制")).toHaveTextContent("Placidus");
    fireEvent.click(screen.getByRole("checkbox", { name: "相位线" }));
    expect(screen.getByLabelText("测试轮盘")).toHaveAttribute("data-aspects", "false");
    fireEvent.click(screen.getByRole("checkbox", { name: "45°" }));
    expect(JSON.parse(localStorage.getItem("aspects") || "[]")).toContain("Asp45");
  });

  it("界表逐格校验、保存并随合盘请求重排", async () => {
    const view = await mountComposite(extra);
    let editor = await openTermsEditor();
    fireEvent.change(within(editor).getByLabelText("白羊第1界宽度"), { target: { value: "5" } });
    expect(within(editor).getByText("29° ✗")).toBeVisible();
    expect(within(editor).getByRole("button", { name: "保存并生效" })).toBeDisabled();
    fireEvent.change(within(editor).getByLabelText("白羊第2界宽度"), { target: { value: "7" } });
    fireEvent.click(within(editor).getByRole("button", { name: "保存并生效" }));
    await waitFor(() => expect(api.pc.mock.lastCall?.[0].params).toMatchObject({
      termsVariant: 4, customTermsDay: expect.arrayContaining([expect.arrayContaining([["jupiter", 5], ["venus", 7]])]),
    }));
    expect(JSON.parse(localStorage.getItem("horosa.astro.customTerms.v1") || "{}").day[0][0]).toEqual(["jupiter", 5]);
    view.unmount();
    await mountComposite(extra);
    editor = await openTermsEditor();
    expect(within(editor).getByLabelText("白羊第1界宽度")).toHaveValue(5);
    expect(api.pc.mock.lastCall?.[0].params.termsVariant).toBe(4);
  });

  it("古典设置覆盖旧盘参数，回到默认后移除旧值并跨页恢复", async () => {
    const view = await mountComposite(extra);
    let panel = await openSettingsSection("古典");
    const nodeGroup = () => within(within(panel).getByRole("radiogroup", { name: "月交点（真 / 平 · 全盘随动）" }));
    fireEvent.click(nodeGroup().getByRole("radio", { name: "真交点" }));
    await waitFor(() => expect(api.pc.mock.lastCall?.[0].params.westNodeType).toBe("true"));
    chooseSelectOption("恒星平轨值", "1.5°");
    await waitFor(() => expect(api.pc.mock.lastCall?.[0].params.starOrb).toBe(1.5));
    fireEvent.click(nodeGroup().getByRole("radio", { name: "平交点" }));
    chooseSelectOption("恒星平轨值", "1°");
    await waitFor(() => {
      expect(api.pc.mock.lastCall?.[0].params).not.toHaveProperty("westNodeType");
      expect(api.pc.mock.lastCall?.[0].params).not.toHaveProperty("starOrb");
    });
    view.unmount();
    await mountComposite(extra);
    panel = await openSettingsSection("古典");
    expect(nodeGroup().getByRole("radio", { name: "平交点" })).toBeChecked();
    expect(within(panel).getByRole("combobox", { name: "恒星平轨值" })).toHaveTextContent("1°");
    expect(api.pc.mock.lastCall?.[0].params).not.toHaveProperty("starOrb");
  });
});
