import React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const native = vi.hoisted(() => vi.fn());
const judge = vi.hoisted(() => vi.fn());
const pickerMode = vi.hoisted(() => ({ real: false }));
vi.mock("../src/platform/tauriBridge", async (original) => ({
  ...(await original<typeof import("../src/platform/tauriBridge")>()), calculateChartNative: native,
}));
vi.mock("../src/platform/horary/horaryEngine.js", async (original) => {
  const actual = await original<typeof import("../src/platform/horary/horaryEngine.js")>();
  judge.mockImplementation(actual.runHorary);
  return { ...actual, runHorary: judge };
});
vi.mock("../src/components/CityPickerModal", async (original) => {
  const {CityPickerModal: RealPicker} = await original<typeof import("../src/components/CityPickerModal")>();
  return { CityPickerModal: (props: any) => pickerMode.real ? <RealPicker {...props} /> : props.isOpen
    ? <button onClick={() => props.onConfirm({ latitude: 51.5, longitude: -0.12, zone: "+00:00", fullName: "伦敦" })}>选择伦敦</button> : null };
});
vi.mock("../src/renderers/astro/AstroWheel", () => ({ AstroWheel: ({ chartData, settings }: any) =>
  <div role="img" aria-label="卜卦星盘" data-date={chartData.params.date} data-house={chartData.params.hsys} data-style={settings.wheelStyle}
    data-ring={settings.ringStyle} data-focus={JSON.stringify(settings.keyPlanets)} data-overlay={JSON.stringify(settings.horaryOverlay)} /> }));

import { AuxiliaryHoraryPanel } from "../src/renderers/auxiliary/AuxiliaryHoraryPanel";
import { archiveRepository } from "../src/archive/repository";
import { createArchiveRecord } from "../src/archive/types";
import { writeChartDisplay } from "../src/renderers/astroSettings/chartDisplayStore";
import { setClassicalChartGlobal, __resetClassicalGlobalsCacheForTest } from "../src/renderers/astroClassical/classicalChartGlobals.js";
import { setDivinationJudgeGlobal, __resetDivinationJudgeCacheForTest } from "../src/platform/horary/divinationJudgeGlobals.js";
import { chooseOpenOption, chooseSelectOption } from "./helpers/select";
const oracle = JSON.parse(readFileSync(path.resolve(process.cwd(), "tests/fixtures/horary-original-source-oracle.json"), "utf8"));
const result = oracle.inputs.find((item: any) => item.kind === "real").result;
const birth = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gpsLat: 30, gpsLon: 120 };

beforeEach(async () => {
  const actual = await vi.importActual<typeof import("../src/platform/horary/horaryEngine.js")>("../src/platform/horary/horaryEngine.js");
  judge.mockImplementation(actual.runHorary);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-03T13:24:05Z"));
  localStorage.clear(); __resetClassicalGlobalsCacheForTest(); __resetDivinationJudgeCacheForTest(); native.mockReset(); judge.mockClear();
  native.mockImplementation(async ({ params }: any) => ({ kind: "astrology", name: "卜卦盘", params, result: { ...result, params } }));
});
afterEach(() => { cleanup(); pickerMode.real = false; vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("卜卦参考工作台", () => {
  it("桌面参考布局复用有界工作台和正方形盘面，设置与判读各自占一栏", async () => {
    let phone = false;
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, get matches() { return phone && query === "(max-width: 767px)"; },
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
    const view = render(<AuxiliaryHoraryPanel params={birth} />);
    const wheel = await screen.findByRole("img", { name: "卜卦星盘" });
    const workbench = view.container.querySelector('[data-workbench-height="fill"]');
    expect(workbench).toHaveAttribute("data-workbench-columns", "standard");
    expect(workbench?.children).toHaveLength(3);
    expect(workbench?.children[0]).toHaveAttribute("aria-label", "卜卦设置栏");
    expect(workbench?.children[1]?.querySelector('[aria-label="卜卦盘面"]') ?? workbench?.children[1]).toHaveAttribute("aria-label", "卜卦盘面");
    expect(workbench?.children[2]).toHaveAttribute("aria-label", "卜卦判读栏");
    expect(wheel.closest('[data-workbench-canvas="square"]')).toBeInTheDocument();
    act(() => { phone = true; window.dispatchEvent(new Event("resize")); });
    expect(screen.getByRole("img", { name: "卜卦星盘" })).toBe(wheel);
    expect(screen.getByRole("button", { name: "卜卦参数" })).toBeVisible();
    act(() => { phone = false; window.dispatchEvent(new Event("resize")); });
    expect(screen.getByRole("img", { name: "卜卦星盘" })).toBe(wheel);
  });
  it("选异地时按卜卦日期选择时区并保留当地钟面重排", async () => {
    pickerMode.real = true;
    render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", {name:"卜卦星盘"});
    native.mockClear();
    fireEvent.click(screen.getByRole("button", {name:"选择地点"}));
    fireEvent.change(screen.getByLabelText("手输经度"), {target:{value:"-74"}});
    fireEvent.change(screen.getByLabelText("手输纬度"), {target:{value:"40.71"}});
    fireEvent.click(screen.getByRole("button", {name:"应用"}));
    expect(native).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", {name:"确定"}));
    await waitFor(() => expect(native).toHaveBeenLastCalledWith(expect.objectContaining({params:expect.objectContaining({
      date:"2026-11-03", time:"21:24:05", zone:"-05:00", gpsLat:40.71, gpsLon:-74,
    })})));
  });
  it("手机优先显示星盘，参数与判读抽屉保留选择并支持此刻起盘", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
    const view = render(<AuxiliaryHoraryPanel params={birth} active />);
    expect(await screen.findByRole("img", { name: "卜卦星盘" })).toBeVisible();
    expect(screen.getByLabelText("所问之事")).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "卜卦参数" }));
    const settings = await screen.findByRole("dialog", { name: "卜卦参数" });
    fireEvent.change(within(settings).getByLabelText("所问之事"), { target: { value: "移动问事" } });
    fireEvent.click(within(settings).getByRole("button", { name: "选择地点" }));
    fireEvent.click(screen.getByRole("button", { name: "选择伦敦" }));
    await waitFor(() => expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ gpsLat: 51.5, gpsLon: -0.12, zone: "+00:00" }) })));
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "卜卦判读" }));
    let details = await screen.findByRole("dialog", { name: "卜卦判读" });
    fireEvent.click(within(details).getByRole("tab", { name: "定盘" }));
    expect(within(details).getByRole("region", { name: "卜卦定盘" })).toBeVisible();
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "卜卦判读" }));
    details = await screen.findByRole("dialog", { name: "卜卦判读" });
    expect(within(details).getByRole("tab", { name: "定盘" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    vi.setSystemTime(new Date("2026-11-03T14:30:00Z"));
    fireEvent.click(screen.getByRole("button", { name: "此刻起盘" }));
    await waitFor(() => expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ date: "2026-11-03", time: "14:30:00", zone: "+00:00" }) })));
    view.rerender(<AuxiliaryHoraryPanel params={birth} active={false} />);
    expect(screen.queryByRole("button", { name: "卜卦参数" })).not.toBeInTheDocument();
    view.rerender(<AuxiliaryHoraryPanel params={birth} active />);
    fireEvent.click(screen.getByRole("button", { name: "卜卦参数" }));
    expect(within(await screen.findByRole("dialog", { name: "卜卦参数" })).getByLabelText("所问之事")).toHaveValue("移动问事");
  });

  it("手机起盘失败时在星盘附近显示错误并可重试", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
    native.mockRejectedValueOnce(new Error("连接失败"));
    render(<AuxiliaryHoraryPanel params={birth} />);
    const stage = await screen.findByRole("region", { name: "卜卦盘面" });
    expect(await within(stage).findByRole("alert")).toHaveTextContent("连接失败");
    fireEvent.click(within(stage).getByRole("button", { name: "此刻起盘" }));
    expect(await within(stage).findByRole("img", { name: "卜卦星盘" })).toBeVisible();
  });

  it("事件盘保存中保持窗口和草稿，完成后才关闭", async () => {
    let finish!: (value: any) => void;
    const save = vi.spyOn(archiveRepository, "saveLocal").mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    const trigger = screen.getByRole("button", { name: "存为事件盘" });
    await waitFor(() => expect(trigger).toBeEnabled()); fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "存为事件盘" });
    fireEvent.change(within(dialog).getByLabelText("事件名称"), { target: { value: "待保存事件" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "保存事件盘" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(within(dialog).getByRole("button", { name: "保存事件盘" })).toBeDisabled();
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.getByRole("dialog", { name: "存为事件盘" })).toBeVisible();
    expect(within(dialog).getByLabelText("事件名称")).toHaveValue("待保存事件");
    await act(async () => { finish({}); });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "存为事件盘" })).not.toBeInTheDocument());
  });

  it("事件盘窗口支持 Escape 取消、恢复焦点且不保存", async () => {
    const save = vi.spyOn(archiveRepository, "saveLocal");
    render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    const trigger = screen.getByRole("button", { name: "存为事件盘" });
    await waitFor(() => expect(trigger).toBeEnabled());
    trigger.focus(); fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "存为事件盘" });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.change(within(dialog).getByLabelText("事件名称"), { target: { value: "未保存的事件" } });
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "存为事件盘" })).not.toBeInTheDocument());
    expect(trigger).toHaveFocus(); expect(document.body.style.overflow).not.toBe("hidden");
    expect(save).not.toHaveBeenCalled();
  });

  it("判读参数选择器用方向键和 Enter 选择数字，并支持 Escape 关闭", async () => {
    render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    const advanced = screen.getByRole("region", { name: "卜卦判读参数" });
    const control = within(advanced).getByRole("combobox", { name: "命度过早阈值" });
    control.focus();
    fireEvent.keyDown(control, { key: "ArrowDown" });
    const option = await screen.findByRole("option", { name: "5°" });
    fireEvent.keyDown(document.activeElement || option, { key: "Escape" });
    await waitFor(() => expect(control).toHaveFocus());
    expect(screen.queryByRole("option", { name: "5°" })).not.toBeInTheDocument();
    expect(within(advanced).getByRole("button", { name: "判读参数（卜卦专属）" })).toHaveAttribute("aria-expanded", "true");
    expect(judge).toHaveBeenLastCalledWith(expect.anything(), "general", expect.objectContaining({ ascEarlyDeg: 3 }));
    fireEvent.keyDown(control, { key: "ArrowDown" });
    const current = await screen.findByRole("option", { name: "3°" });
    await waitFor(() => expect(current).toHaveFocus());
    fireEvent.keyDown(current, { key: "ArrowDown" });
    const selected = screen.getByRole("option", { name: "5°" });
    await waitFor(() => expect(selected).toHaveFocus());
    fireEvent.keyDown(selected, { key: "Enter" });
    fireEvent.keyUp(selected, { key: "Enter" });
    await waitFor(() => expect(judge).toHaveBeenLastCalledWith(expect.anything(), "general", expect.objectContaining({ ascEarlyDeg: 5 })));
    await waitFor(() => expect(control).toHaveFocus());
    expect(control).toHaveTextContent("5°");
  });

  it("时间步长选择控制实际重新排盘时刻", async () => {
    render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    chooseSelectOption("卜卦时间步长", "一小时");
    fireEvent.click(screen.getByRole("button", { name: "卜卦时间向后" }));
    await waitFor(() => expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ date: "2026-11-03", time: "22:24:05" }) })));
  });

  it("盘面参数的可见标签可打开对应选择器", async () => {
    render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    const display = screen.getByRole("region", { name: "卜卦盘面参数" });
    fireEvent.click(within(display).getByText("宫制", { selector: "label" }));
    chooseOpenOption("Whole Sign");
    await waitFor(() => expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ hsys: 0 }) })));
  });

  it("自定义恒星岁差有效后才起盘，重开时保留参数", async () => {
    const view = render(<AuxiliaryHoraryPanel params={birth} />); await screen.findByRole("img", { name: "卜卦星盘" });
    const count = native.mock.calls.length;
    chooseSelectOption("卜卦黄道", "恒星黄道 · User · 自定义历元和岁差角");
    expect(await screen.findByText(/自定义岁差缺少/)).toBeTruthy();
    expect(native).toHaveBeenCalledTimes(count);
    fireEvent.change(screen.getByLabelText("卜卦自定义岁差参考历元 JD"), { target: { value: "2451545" } });
    fireEvent.change(screen.getByLabelText("卜卦自定义岁差基准角度"), { target: { value: "23.5" } });
    fireEvent.click(screen.getByRole("button", { name: "应用卜卦自定义岁差" }));
    await waitFor(() => expect(native.mock.calls.at(-1)![0].params).toMatchObject({ zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5 }));
    view.unmount(); native.mockClear(); render(<AuxiliaryHoraryPanel params={birth} />);
    await waitFor(() => expect(native.mock.calls[0][0].params).toMatchObject({ siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5 }));
  });
  it("旧卦盘缺少自定义岁差值时不能保存，重算后可用", async () => {
    const params = { ...birth, hsys: 2, zodiacal: 1, siderealAyanamsa: "user" };
    const chart = { kind: "germany", name: "旧案", params, result, recordType: "case", settings: { schema: "divination-horary-v1", module: "horary", extra: {} } };
    render(<AuxiliaryHoraryPanel params={params} chart={chart} />);
    expect(await screen.findByText(/自定义岁差缺少/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "存为事件盘" })).toBeDisabled();
    expect(native).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("卜卦自定义岁差参考历元 JD"), { target: { value: "2451545" } });
    fireEvent.change(screen.getByLabelText("卜卦自定义岁差基准角度"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "应用卜卦自定义岁差" }));
    await waitFor(() => expect(native).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ userAyanT0: 2451545, userAyanDeg: 0 }) })));
    await waitFor(() => expect(screen.getByRole("button", { name: "存为事件盘" })).toBeEnabled());
  });
  it("旧事件档案的 Sidereal 黄道与自定义历元可恢复", async () => {
    const params = { ...birth, zodiacal: "Sidereal", siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5 };
    const chart = { kind: "germany", name: "旧案", params, result, recordType: "case", settings: { schema: "divination-horary-v1", module: "horary", extra: {} } };
    render(<AuxiliaryHoraryPanel params={params} chart={chart} />);
    expect(await screen.findByRole("img", { name: "卜卦星盘" })).toBeTruthy();
    expect(screen.getByLabelText("卜卦黄道")).toHaveTextContent("恒星黄道 · User · 自定义历元和岁差角");
    expect(screen.getByLabelText("卜卦自定义岁差基准角度")).toHaveValue(23.5);
    expect(native).not.toHaveBeenCalled();
  });
  it("参考侧栏分区可折叠并记住状态，高级选项平铺且共享问者设置", async () => {
    const mounted = render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    const setup = screen.getByRole("region", { name: "卜卦问事信息" });
    const advanced = screen.getByRole("region", { name: "卜卦判读参数" });
    const display = screen.getByRole("region", { name: "卜卦盘面参数" });
    expect(within(setup).getByRole("button", { name: "卜卦设置" })).toHaveAttribute("aria-expanded", "true");
    expect(within(advanced).queryByText("尊贵计分", { exact: true })).not.toBeInTheDocument();
    expect(within(advanced).getByLabelText("偶然尊贵计分")).toBeEnabled();
    const dependent = within(advanced).getByRole("checkbox", { name: "撤回含换座变体" });
    expect(dependent).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(within(advanced).getByRole("checkbox", { name: "撤回作独立破坏" }));
    expect(dependent).not.toHaveAttribute("aria-disabled", "true");
    chooseSelectOption("判读参数：问谁的事", "朋友（11 起）");
    expect(within(setup).getByLabelText("问谁的事")).toHaveTextContent("朋友（11 起）");
    fireEvent.change(within(setup).getByLabelText("所问之事"), { target: { value: "合作能否顺利" } });
    fireEvent.click(within(setup).getByRole("button", { name: "卜卦设置" }));
    fireEvent.click(within(advanced).getByRole("button", { name: "判读参数（卜卦专属）" }));
    fireEvent.click(within(display).getByRole("button", { name: "盘面参数" }));
    expect(within(setup).getByRole("button", { name: "卜卦设置" })).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(within(setup).getByRole("button", { name: "卜卦设置" }));
    expect(within(setup).getByLabelText("所问之事")).toHaveValue("合作能否顺利");
    mounted.unmount();
    render(<AuxiliaryHoraryPanel params={birth} />);
    expect(within(screen.getByRole("region", { name: "卜卦判读参数" })).getByRole("button", { name: "判读参数（卜卦专属）" })).toHaveAttribute("aria-expanded", "false");
    expect(within(screen.getByRole("region", { name: "卜卦盘面参数" })).getByRole("button", { name: "盘面参数" })).toHaveAttribute("aria-expanded", "false");
  });

  it("参考侧栏以分段按钮选择起盘阵营", async () => {
    render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    const camp = screen.getByRole("radiogroup", { name: "起盘阵营" });
    expect(within(camp).getByRole("radio", { name: "占星师" })).toBeChecked();
    fireEvent.click(within(camp).getByRole("radio", { name: "问卜者" }));
    expect(within(camp).getByRole("radio", { name: "问卜者" })).toBeChecked();
    expect(screen.getByLabelText("问卜者日期")).toBeInTheDocument();
  });

  it("时间栏快输和时区选择会按新时刻重排卦盘", async () => {
    render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    fireEvent.doubleClick(screen.getByRole("button", { name: "卜卦时间" }));
    fireEvent.change(screen.getByLabelText("卜卦快捷时间"), { target: { value: "20250102093000" } });
    await waitFor(() => expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ date: "2025-01-02", time: "09:30:00", zone: "+08:00" }) })));
    fireEvent.click(screen.getByRole("button", { name: "卜卦时间" }));
    chooseSelectOption("时区", "-05:00");
    await waitFor(() => expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ date: "2025-01-02", time: "09:30:00", zone: "-05:00" }) })));
  });
  it("裁决展示随问题类别变化的断法要点及分组证词", async () => {
    render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    const verdict = screen.getByRole("region", { name: "卜卦裁决" });
    expect(verdict).toHaveTextContent("断法要点 · 综合占");
    expect(verdict).toHaveTextContent("偏成之征：征象星互成吉相/接纳");
    expect(verdict).toHaveTextContent("有利证词（");
    expect(verdict).toHaveTextContent("不利证词（");
    chooseSelectOption("问题类别", "财物 · 借贷（二宫）");
    expect(verdict).toHaveTextContent("断法要点 · 财物占（2宫）");
    expect(verdict).toHaveTextContent("看 2 宫主与福点");
  });

  it("完成页显示实盘映点表，并随判读设置关闭", async () => {
    render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    fireEvent.click(screen.getByRole("tab", { name: "完成" }));
    const table = screen.getByRole("table", { name: "映点与对映点" });
    expect(table).toHaveTextContent("太阳");
    expect(table).toHaveTextContent("巨蟹 6.2°");
    expect(table).toHaveTextContent("摩羯 6.2°");
    expect(table.querySelectorAll("tbody tr")).toHaveLength(7);
    act(() => setDivinationJudgeGlobal("antiscia", false));
    await waitFor(() => expect(screen.queryByRole("table", { name: "映点与对映点" })).not.toBeInTheDocument());
  });

  it("征象页按题型展示自然象征的具体人物和事物", async () => {
    render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    chooseSelectOption("问题类别", "婚姻 · 感情（七宫）");
    fireEvent.click(screen.getByRole("tab", { name: "征象" }));
    const sig = screen.getByRole("region", { name: "卜卦征象" });
    expect(sig).toHaveTextContent("自然象征 · 金星");
    expect(sig).toHaveTextContent("人物：伴侣、年轻女性");
    expect(sig).toHaveTextContent("事物：珠宝、金钱、美物、礼物、艺术、爱情/婚姻");
  });

  it("定盘保留所问之事和起盘阵营", async () => {
    render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    fireEvent.change(screen.getByLabelText("所问之事"), { target: { value: "合作能否顺利" } });
    expect(within(screen.getByRole("radiogroup", { name: "起盘阵营" })).getByRole("radio", { name: "问卜者" })).toHaveAttribute("data-slot", "radio-group-item");
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "起盘阵营" })).getByRole("radio", { name: "问卜者" }));
    fireEvent.click(screen.getByRole("tab", { name: "定盘" }));
    const grounding = screen.getByRole("region", { name: "卜卦定盘" });
    expect(grounding).toHaveTextContent("所问之事");
    expect(grounding).toHaveTextContent("合作能否顺利");
    expect(grounding).toHaveTextContent("起盘阵营：问卜者中心（Ⅱ）");
    fireEvent.change(screen.getByLabelText("所问之事"), { target: { value: "" } });
    expect(grounding).not.toHaveTextContent("起盘阵营：问卜者中心（Ⅱ）");
  });

  it("时间微调和地点选择重新计算同一张卦盘", async () => {
    render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    fireEvent.click(screen.getByRole("button", { name: "卜卦时间向后" }));
    await waitFor(() => expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ date: "2026-11-03", time: "21:28:05" }) })));
    fireEvent.click(screen.getByRole("button", { name: "选择地点" }));
    fireEvent.click(screen.getByRole("button", { name: "选择伦敦" }));
    await waitFor(() => expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ zone: "+00:00", latitude: 51.5, longitude: -0.12, gpsLat: 51.5, gpsLon: -0.12 }) })));
    expect(screen.getByRole("img", { name: "卜卦星盘" })).toHaveAttribute("data-date", "2026-11-03");
  });

  it("盘面聚焦与叠层开关驱动实际轮盘数据", async () => {
    render(<AuxiliaryHoraryPanel params={birth} />);
    const wheel = await screen.findByRole("img", { name: "卜卦星盘" });
    expect(screen.getByRole("checkbox", { name: "盘面聚焦征象宫" })).toHaveAttribute("data-slot", "checkbox");
    expect(screen.getByRole("checkbox", { name: "撤回作独立破坏" })).toHaveAttribute("data-slot", "checkbox");
    expect(JSON.parse(wheel.getAttribute("data-focus") || "[]")).toContain("Moon");
    expect(JSON.parse(wheel.getAttribute("data-overlay") || "{}").antiscia.length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("checkbox", { name: "盘面映点标记" }));
    expect(JSON.parse(wheel.getAttribute("data-overlay") || "{}").antiscia).toBeUndefined();
    fireEvent.click(screen.getByRole("checkbox", { name: "盘面聚焦征象宫" }));
    expect(JSON.parse(wheel.getAttribute("data-focus") || "[]")).toEqual([]);
  });

  it("方形盘禁用圆盘叠层，界限着色仅在界环显示时可用", async () => {
    render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    const focus = screen.getByRole("checkbox", { name: "盘面聚焦征象宫" });
    const terms = screen.getByRole("checkbox", { name: "界限环按界主着色" });
    expect(focus).not.toHaveAttribute("aria-disabled", "true");
    expect(terms).toHaveAttribute("aria-disabled", "true");
    expect(terms).toHaveAttribute("title", expect.stringContaining("界"));
    act(() => writeChartDisplay([1, 2, 1024]));
    expect(terms).not.toHaveAttribute("aria-disabled", "true");
    chooseSelectOption("卜卦盘面美术", "希腊盘");
    for (const label of ["盘面聚焦征象宫", "盘面完成法连线", "盘面映点标记", "界限环按界主着色", "恒星命中轮缘标注"]) {
      expect(screen.getByRole("checkbox", { name: label })).toHaveAttribute("aria-disabled", "true");
      expect(screen.getByRole("checkbox", { name: label })).toHaveAttribute("title", expect.stringContaining("方形盘"));
    }
    chooseSelectOption("卜卦盘面美术", "经典圆盘");
    expect(focus).not.toHaveAttribute("aria-disabled", "true");
    expect(terms).not.toHaveAttribute("aria-disabled", "true");
  });

  it("宫制与黄道变更送入实际请求，外环与盘面美术作用于轮盘", async () => {
    render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    chooseSelectOption("卜卦外环样式", "经典");
    expect(screen.getByRole("img", { name: "卜卦星盘" })).toHaveAttribute("data-ring", "original");
    chooseSelectOption("卜卦宫制", "Whole Sign");
    await waitFor(() => expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ hsys: 0 }) })));
    chooseSelectOption("卜卦黄道", "恒星黄道 · lahiri");
    await waitFor(() => expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ hsys: 0, zodiacal: 1, siderealAyanamsa: "lahiri" }) })));
    chooseSelectOption("卜卦盘面美术", "希腊盘");
    expect(screen.getByRole("img", { name: "卜卦星盘" })).toHaveAttribute("data-style", "hellenistic");
    expect(screen.getByLabelText("卜卦外环样式")).toBeDisabled();
    fireEvent.click(screen.getByLabelText("卜卦外环样式"));
    expect(screen.queryByRole("option", { name: "清简" })).not.toBeInTheDocument();
  });

  it("问谁与问者性别影响判读，换流派保留这两项", async () => {
    render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    chooseSelectOption("问题类别", "婚姻 · 感情（七宫）");
    chooseSelectOption("问谁的事", "配偶（7 起）");
    chooseSelectOption("问者性别", "女");
    expect(judge).toHaveBeenLastCalledWith(expect.anything(), "marriage", expect.objectContaining({ personScope: "spouse", querentGender: "female" }));
    chooseSelectOption("判读流派", "希腊化");
    await waitFor(() => expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ hsys: 0 }) })));
    expect(screen.getByRole("combobox", { name: "问谁的事" })).toHaveTextContent("配偶（7 起）");
    expect(screen.getByRole("combobox", { name: "问者性别" })).toHaveTextContent("女");
  });

  it("盘内参数初始保留，随后同步全局变化并移除默认值", async () => {
    setClassicalChartGlobal("fixedStarOrb", 3);
    render(<AuxiliaryHoraryPanel params={{ ...birth, starOrb: 5 }} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ starOrb: 5 }) }));
    act(() => setDivinationJudgeGlobal("antiscia", false));
    await waitFor(() => expect(judge).toHaveBeenLastCalledWith(expect.anything(), "general", expect.objectContaining({ antiscia: false })));
    act(() => setClassicalChartGlobal("fixedStarOrb", 5));
    await waitFor(() => expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ starOrb: 5 }) })));
    act(() => setClassicalChartGlobal("fixedStarOrb", 3));
    await waitFor(() => expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ starOrb: 3 }) })));
    act(() => setClassicalChartGlobal("fixedStarOrb", 1));
    await waitFor(() => expect(native.mock.calls.at(-1)![0].params.starOrb).toBeUndefined());
  });

  it("恢复流派默认保留问事对象，并约束撤回变体的依赖", async () => {
    render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    chooseSelectOption("问谁的事", "朋友（11 起）");
    chooseSelectOption("卜卦宫制", "Whole Sign");
    chooseSelectOption("考量硬度", "严格");
    expect(screen.getByRole("checkbox", { name: "撤回含换座变体" })).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(screen.getByRole("checkbox", { name: "撤回作独立破坏" }));
    expect(screen.getByRole("checkbox", { name: "撤回含换座变体" })).not.toHaveAttribute("aria-disabled", "true");
    fireEvent.click(screen.getByRole("button", { name: "恢复本档默认" }));
    await waitFor(() => expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ hsys: 2 }) })));
    expect(screen.getByRole("combobox", { name: "问谁的事" })).toHaveTextContent("朋友（11 起）");
    expect(screen.getByLabelText("考量硬度")).toHaveTextContent("警示");
    expect(screen.getByRole("checkbox", { name: "撤回含换座变体" })).toHaveAttribute("aria-disabled", "true");
  });

  it("按问卜者阵营把其时地写入实际排盘，时空中点采用民用历与球面中点", async () => {
    render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "起盘阵营" })).getByRole("radio", { name: "时空中点" }));
    fireEvent.change(screen.getByLabelText("问卜者日期"), { target: { value: "2026-11-04" } });
    fireEvent.change(screen.getByLabelText("问卜者时刻"), { target: { value: "01:24:05" } });
    fireEvent.change(screen.getByLabelText("问卜者纬度"), { target: { value: "40" } });
    fireEvent.change(screen.getByLabelText("问卜者经度"), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "按阵营写入起盘时地" }));
    await waitFor(() => expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ date: "2026-11-03", time: "23:24:05", zone: "+08:00" }) })));
    const midpoint = native.mock.calls.at(-1)![0].params;
    expect(midpoint.gpsLat).toBeCloseTo(35.411605, 4);
    expect(midpoint.gpsLon).toBeCloseTo(110.6192, 3);
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "起盘阵营" })).getByRole("radio", { name: "问卜者" }));
    fireEvent.change(screen.getByLabelText("问卜者时区"), { target: { value: "+00:00" } });
    fireEvent.click(screen.getByRole("button", { name: "按阵营写入起盘时地" }));
    await waitFor(() => expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ date: "2026-11-04", time: "01:24:05", zone: "+00:00", gpsLat: 40, gpsLon: 100 }) })));
  });

  it("只持久化流派及判读设置，不把单次问事写成默认；打开旧事件不改变默认", async () => {
    const first = render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    chooseSelectOption("判读流派", "希腊化");
    await waitFor(() => expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ hsys: 0 }) })));
    chooseSelectOption("考量硬度", "严格");
    chooseSelectOption("卜卦黄道", "恒星黄道 · lahiri");
    fireEvent.change(screen.getByLabelText("所问之事"), { target: { value: "一次性的问句" } });
    chooseSelectOption("问谁的事", "朋友（11 起）");
    first.unmount();
    const second = render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    expect(screen.getByLabelText("判读流派")).toHaveTextContent("希腊化");
    expect(screen.getByLabelText("考量硬度")).toHaveTextContent("严格");
    expect(screen.getByLabelText("卜卦黄道")).toHaveTextContent("恒星黄道 · lahiri");
    expect(screen.getByLabelText("卜卦宫制")).toHaveTextContent("Whole Sign");
    expect(screen.getByLabelText("所问之事")).toHaveValue("");
    expect(screen.getByRole("combobox", { name: "问谁的事" })).toHaveTextContent("自己（默认）");
    expect(native).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({ hsys: 0, zodiacal: 1, siderealAyanamsa: "lahiri" }) }));
    second.unmount();
    const old = { kind: "germany", name: "旧案", coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z", params: { ...birth, hsys: 2, zodiacal: 0 }, result: { ...result, params: birth }, recordType: "case", settings: { schema: "divination-horary-v1", module: "horary", extra: { horarySchool: "classical" } } };
    const oldView = render(<AuxiliaryHoraryPanel params={old.params} chart={old} />);
    expect(await screen.findByLabelText("判读流派")).toHaveTextContent("经典主流");
    oldView.unmount();
    render(<AuxiliaryHoraryPanel params={birth} />);
    expect(await screen.findByLabelText("判读流派")).toHaveTextContent("希腊化");
    expect(screen.getByLabelText("考量硬度")).toHaveTextContent("严格");
  });

  it("保存当前真实卦盘和判读设置，从事件档案恢复且不自动重算", async () => {
    const save = vi.spyOn(archiveRepository, "saveLocal").mockImplementation(async (chart: any, metadata: any) => createArchiveRecord(chart, metadata) as any);
    const view = render(<AuxiliaryHoraryPanel params={birth} />);
    await screen.findByRole("img", { name: "卜卦星盘" });
    fireEvent.change(screen.getByLabelText("所问之事"), { target: { value: "这次旅行顺利吗" } });
    chooseSelectOption("问题类别", "旅行 · 远行 · 学问（九宫）");
    chooseSelectOption("问谁的事", "朋友（11 起）");
    fireEvent.click(screen.getByRole("button", { name: "存为事件盘" }));
    fireEvent.change(screen.getByLabelText("事件名称"), { target: { value: "旅行问事" } });
    fireEvent.click(screen.getByRole("button", { name: "保存事件盘" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const record: any = await save.mock.results[0].value;
    expect(record).toMatchObject({ name: "旅行问事", recordType: "case", settings: { schema: "divination-horary-v1", module: "horary",
      extra: { questionText: "这次旅行顺利吗", questionCategory: "travel", horaryOverrides: { personScope: "friend" } } },
      chart: { params: { date: "2026-11-03", time: "21:24:05", hsys: 2 }, result: { chart: expect.any(Object) } } });
    view.unmount(); native.mockClear();
    render(<AuxiliaryHoraryPanel params={record.chart.params} chart={{ ...record.chart, recordType: record.recordType, settings: record.settings }} />);
    expect(await screen.findByRole("img", { name: "卜卦星盘" })).toHaveAttribute("data-date", "2026-11-03");
    expect(screen.getByLabelText("所问之事")).toHaveValue("这次旅行顺利吗");
    expect(screen.getByLabelText("问题类别")).toHaveTextContent("旅行 · 远行 · 学问（九宫）");
    expect(screen.getByRole("combobox", { name: "问谁的事" })).toHaveTextContent("朋友（11 起）");
    expect(native).not.toHaveBeenCalled();
    native.mockImplementationOnce(() => new Promise(() => {}));
    fireEvent.doubleClick(screen.getByRole("button", { name: "卜卦时间" }));
    fireEvent.change(screen.getByLabelText("卜卦快捷时间"), { target: { value: "20261104212405" } });
    expect(screen.getByRole("button", { name: "存为事件盘" })).toBeDisabled();
  });
});
