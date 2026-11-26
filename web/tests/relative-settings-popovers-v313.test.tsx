import { chooseOpenOption, chooseSelectOption } from "./helpers/select";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const api = vi.hoisted(() => ({ pc: vi.fn() }));
vi.mock("../src/platform/tauriBridge", async importOriginal => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()), pcOperation: api.pc,
}));
vi.mock("../src/renderers/AstroWheel", () => ({ AstroWheel: ({settings}: any) =>
  <div aria-label="测试轮盘" data-aspects={String(settings.showAspectLines)} data-planets={JSON.stringify(settings.visiblePlanets)} /> }));
vi.mock("../src/renderers/AstroInfoDeck", () => ({ AstroInfoDeck: () => <div aria-label="测试信息" /> }));

import { SynastryBoard } from "../src/renderers/SynastryBoard";
import { __resetClassicalGlobalsCacheForTest } from "../src/renderers/astroClassical/classicalChartGlobals.js";
const body = { params: {}, chart: { objects: [{ id: "Sun", lon: 40 }], houses: [{ id: "House1", lon: 30 }] } };
const chart = { kind: "synastry", params: {
  date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119,
  hsys: 1, zodiacal: 0, westNodeType: "mean", termsVariant: 1, starOrb: 3,
  options: { secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00", secondLatitude: 26, secondLongitude: 119 },
}, result: { inner: body, outer: body } } as any;
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); __resetClassicalGlobalsCacheForTest(); vi.clearAllMocks();
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  api.pc.mockResolvedValue({ response: { ResultCode: 0, Result: body } });
});
afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); __resetClassicalGlobalsCacheForTest(); vi.unstubAllGlobals(); });

describe("合盘参考设置弹层", () => {
  it("弹层内的宫制选择支持键盘打开，Escape 只关闭选项并返回焦点", async () => {
    render(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByLabelText("测试轮盘");
    fireEvent.click(screen.getByRole("button", { name: "宫位与黄道" }));
    const panel = await screen.findByRole("dialog", { name: "宫位制与黄道" });
    const control = within(panel).getByRole("combobox", { name: "弹层宫制" });
    control.focus();
    fireEvent.keyDown(control, { key: "ArrowDown" });
    await screen.findByRole("listbox");
    fireEvent.keyDown(document.activeElement || control, { key: "Escape" });
    await waitFor(() => expect(control).toHaveFocus());
    expect(screen.getByRole("dialog", { name: "宫位制与黄道" })).toBeVisible();
  });

  it("古典设置的选择器支持键盘打开并保留数值", async () => {
    render(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByLabelText("测试轮盘");
    fireEvent.click(screen.getByRole("button", { name: "显示与样式" }));
    const panel = await screen.findByRole("dialog", { name: "显示与样式" });
    const control = within(panel).getByRole("combobox", { name: "恒星平轨值" });
    control.focus();
    fireEvent.keyDown(control, { key: "ArrowDown" });
    await screen.findByRole("listbox");
    chooseOpenOption("1.5°");
    await waitFor(() => expect(api.pc.mock.lastCall?.[0].params.starOrb).toBe(1.5));
    expect(control).toHaveTextContent("1.5°");
  });

  it("自定义界表的星体选择在嵌套弹层中可操作并保存", async () => {
    render(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByLabelText("测试轮盘");
    fireEvent.click(screen.getByRole("button", { name: "显示与样式" }));
    const panel = await screen.findByRole("dialog", { name: "显示与样式" });
    fireEvent.click(within(panel).getByRole("button", { name: "编辑界表…" }));
    const editor = await screen.findByRole("dialog", { name: "自定义界表" });
    const control = within(editor).getByRole("combobox", { name: "白羊第1界星体" });
    control.focus();
    expect(control).toHaveFocus();
    // 界表使用原生 select；浏览器原生菜单不渲染到文档内。
    fireEvent.change(control, { target: { value: "mars" } });
    expect(control).toHaveValue("mars");
    fireEvent.click(within(editor).getByRole("button", { name: "保存并生效" }));
    await waitFor(() => expect(api.pc.mock.lastCall?.[0].params.customTermsDay[0][0]).toEqual(["mars", 6]));
    expect(JSON.parse(localStorage.getItem("horosa.astro.customTerms.v1") || "{}").day[0][0]).toEqual(["mars", 6]);
  });

  it("四个入口打开对应设置，星体、宫制和快捷相位操作影响当前盘", async () => {
    render(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByLabelText("测试轮盘");
    for (const name of ["显示星体", "宫位与黄道", "显示与样式", "快捷切换"]) expect(screen.getByRole("button", { name })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "显示星体" }));
    const stars = await screen.findByRole("dialog", { name: "显示星体" });
    expect(within(stars).getByRole("tab", { name: "行星" })).toBeVisible();
    fireEvent.click(within(stars).getByRole("tab", { name: "希腊点" }));
    expect(within(stars).getByRole("tabpanel", { name: "希腊点" })).toBeVisible();
    fireEvent.keyDown(stars, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "宫位与黄道" }));
    const houses = await screen.findByRole("dialog", { name: "宫位制与黄道" });
    chooseSelectOption("弹层宫制", "Placidus");
    await waitFor(() => expect(api.pc.mock.lastCall?.[0].params.hsys).toBe(3));
    expect(screen.getByLabelText("合盘宫制")).toHaveTextContent("Placidus");
    fireEvent.keyDown(houses, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "快捷切换" }));
    const quick = await screen.findByRole("dialog", { name: "快捷切换" });
    fireEvent.click(within(quick).getByRole("checkbox", { name: "相位线" }));
    expect(screen.getByLabelText("测试轮盘")).toHaveAttribute("data-aspects", "false");
    fireEvent.click(within(quick).getByRole("checkbox", { name: "45º" }));
    expect(JSON.parse(localStorage.getItem("aspects") || "[]")).toContain("Asp45");
  });

  it("界表逐格校验、保存并随合盘请求重排", async () => {
    const view = render(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByLabelText("测试轮盘");
    fireEvent.click(screen.getByRole("button", { name: "显示与样式" }));
    const panel = await screen.findByRole("dialog", { name: "显示与样式" });
    fireEvent.click(within(panel).getByRole("button", { name: "编辑界表…" }));
    let editor = await screen.findByRole("dialog", { name: "自定义界表" });
    fireEvent.change(within(editor).getByLabelText("白羊第1界宽度"), { target: { value: "5" } });
    expect(within(editor).getByText("29° ✗")).toBeVisible();
    expect(within(editor).getByRole("button", { name: "保存并生效" })).toBeDisabled();
    fireEvent.change(within(editor).getByLabelText("白羊第2界宽度"), { target: { value: "7" } });
    fireEvent.click(within(editor).getByRole("button", { name: "保存并生效" }));
    await waitFor(() => expect(api.pc.mock.lastCall?.[0].params).toMatchObject({ termsVariant: 4,
      customTermsDay: expect.arrayContaining([expect.arrayContaining([["jupiter", 5], ["venus", 7]])]) }));
    expect(JSON.parse(localStorage.getItem("horosa.astro.customTerms.v1") || "{}").day[0][0]).toEqual(["jupiter", 5]);
    view.unmount();
    render(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByLabelText("测试轮盘");
    fireEvent.click(screen.getByRole("button", { name: "显示与样式" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "显示与样式" })).getByRole("button", { name: "编辑界表…" }));
    editor = await screen.findByRole("dialog", { name: "自定义界表" });
    expect(within(editor).getByLabelText("白羊第1界宽度")).toHaveValue(5);
    expect(api.pc.mock.lastCall?.[0].params.termsVariant).toBe(4);
  });

  it("古典设置覆盖旧盘参数，回到默认后移除旧值并跨页恢复", async () => {
    const view = render(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByLabelText("测试轮盘");
    fireEvent.click(screen.getByRole("button", { name: "显示与样式" }));
    let panel = await screen.findByRole("dialog", { name: "显示与样式" });
    fireEvent.click(within(within(panel).getByRole("radiogroup", { name: "月交点（真 / 平 · 全盘随动）" })).getByRole("radio", { name: "真交点" }));
    await waitFor(() => expect(api.pc.mock.lastCall?.[0].params.westNodeType).toBe("true"));
    chooseSelectOption("恒星平轨值", "1.5°");
    await waitFor(() => expect(api.pc.mock.lastCall?.[0].params.starOrb).toBe(1.5));
    fireEvent.click(within(within(panel).getByRole("radiogroup", { name: "月交点（真 / 平 · 全盘随动）" })).getByRole("radio", { name: "平交点" }));
    chooseSelectOption("恒星平轨值", "1°");
    await waitFor(() => {
      expect(api.pc.mock.lastCall?.[0].params).not.toHaveProperty("westNodeType");
      expect(api.pc.mock.lastCall?.[0].params).not.toHaveProperty("starOrb");
    });
    view.unmount();
    render(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByLabelText("测试轮盘");
    fireEvent.click(screen.getByRole("button", { name: "显示与样式" }));
    panel = await screen.findByRole("dialog", { name: "显示与样式" });
    expect(within(within(panel).getByRole("radiogroup", { name: "月交点（真 / 平 · 全盘随动）" })).getByRole("radio", { name: "平交点" })).toBeChecked();
    expect(within(panel).getByRole("combobox", { name: "恒星平轨值" })).toHaveTextContent("1°");
    expect(api.pc.mock.lastCall?.[0].params).not.toHaveProperty("starOrb");
  });
});
