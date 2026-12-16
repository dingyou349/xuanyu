import React from "react";
import { chooseSelectOption } from "./helpers/select";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const predict = vi.hoisted(() => vi.fn());
vi.mock("../src/platform/dice/index", async importOriginal => ({
  ...(await importOriginal<typeof import("../src/platform/dice/index")>()),
  predictDiceNative: predict,
}));
vi.mock("../src/renderers/astro/AstroWheel", () => ({
  AstroWheel: ({ chartData, ariaLabel }: any) => <div data-testid="dice-wheel" aria-label={ariaLabel}>{chartData.result.tag}</div>,
}));
vi.mock("../src/components/CityPickerModal", () => ({
  CityPickerModal: ({ isOpen, onConfirm }: any) => isOpen ? <button onClick={() => onConfirm({ latitude: -33.5, longitude: 151.2, zone: "+10:00" })}>选择悉尼</button> : null,
}));

import { AuxiliaryChartBoard } from "../src/renderers/auxiliary/AuxiliaryChartBoard";
import { AuxiliaryDicePanel } from "../src/renderers/auxiliary/AuxiliaryDicePanel";
import { collectMountedAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { setClassicalChartGlobal, __resetClassicalGlobalsCacheForTest } from "../src/renderers/astroClassical/classicalChartGlobals.js";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, hsys: 1, zodiacal: 1, siderealAyanamsa: "lahiri", tradition: 0 };
const host = { kind: "germany", params, result: { chart: { objects: [] } } } as any;
const oneChart = (tag: string) => ({ tag, chart: { objects: [{ id: "Sun", type: "Planet", lon: 10, sign: "Aries", signlon: 10, house: "House1" }], houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30, size: 30 })) } });
const responseFor = (p: any, suffix = "") => ({ chart: oneChart(`sky${suffix}`), diceChart: oneChart(`dice${suffix}`), planet: p.planet, sign: p.sign, house: p.house });
const stubMobile = (enabled = true) => vi.stubGlobal("matchMedia", (q: string) => ({
  media: q, matches: enabled && (q === "(max-width: 767px)" || q === "(max-width: 1023px)"), addEventListener: vi.fn(), removeEventListener: vi.fn(),
}));

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear(); resetStudioPreferencesForTest({ auxiliary: { mode: "pro", pinned: true } });
  __resetClassicalGlobalsCacheForTest(); __resetAiSnapshots(); predict.mockReset();
  vi.setSystemTime(new Date("2026-11-03T14:32:10Z")); vi.spyOn(Math, "random").mockReturnValue(0.1);
});
afterEach(() => {
  cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers();
  sessionStorage.clear(); localStorage.clear(); __resetClassicalGlobalsCacheForTest(); __resetAiSnapshots();
});

describe("aux-dice-v313", () => {
  it("有界桌面骰子盘保持方形盘面和可操作的设置栏", async () => {
    predict.mockImplementation(async p => responseFor(p));
    let phone = false;
    const listeners = new Set<(event: { matches: boolean }) => void>();
    vi.stubGlobal("matchMedia", (q: string) => ({ media: q, get matches() { return phone; },
      addEventListener: (_: string, l: (e: { matches: boolean }) => void) => listeners.add(l),
      removeEventListener: (_: string, l: (e: { matches: boolean }) => void) => listeners.delete(l),
      addListener: vi.fn(), removeListener: vi.fn() }));
    render(<AuxiliaryDicePanel params={params} desktopFill />);
    expect(screen.getByTestId("aux-dice-studio")).toBeVisible();
    expect(screen.getByLabelText("尚未投掷").closest("[data-workbench-canvas]")).toHaveAttribute("data-workbench-canvas", "square");
    fireEvent.click(screen.getByRole("button", { name: "见证奇迹" }));
    const wheel = await screen.findByTestId("dice-wheel");
    expect(wheel.closest("[data-workbench-canvas]")).toHaveAttribute("data-workbench-canvas", "square");
    act(() => { phone = true; listeners.forEach(l => l({ matches: true })); });
    expect(screen.getByTestId("dice-wheel")).toBe(wheel);
    expect(screen.getByRole("button", { name: /坐标星池/ })).toBeVisible();
  });

  it("手机在盘面填写可选问题，参数抽屉保留星池，切换子页后保留状态", async () => {
    resetStudioPreferencesForTest(); stubMobile();
    predict.mockImplementation(async p => responseFor(p));
    const view = render(<AuxiliaryChartBoard chart={host} variant="dice" />);
    expect(await screen.findByLabelText("尚未投掷")).toBeVisible();
    for (const label of ["什么力量", "如何发生", "生活领域"]) expect(screen.getByText(label)).toBeVisible();
    const question = screen.getByLabelText("所问之事（可选）");
    expect(question).toBeVisible();
    fireEvent.change(question, { target: { value: "移动端测试" } });
    fireEvent.click(screen.getByRole("button", { name: /坐标星池/ }));
    const sheet = screen.getByRole("dialog", { name: "骰子坐标与星池" });
    chooseSelectOption("掷星星池", "掷星不含三王星");
    fireEvent.click(within(sheet).getByRole("button", { name: /关闭/ }));
    fireEvent.click(screen.getByRole("button", { name: "见证奇迹" }));
    expect(await screen.findByTestId("dice-wheel")).toHaveTextContent("dice");
    expect(predict.mock.calls[0][0]).toMatchObject({ tradition: 1, lat: "30n00", lon: "120e00" });
    expect(screen.getByLabelText("骰子结果")).toHaveTextContent("移动端测试");
    const tabs = within(screen.getByRole("tablist", { name: "骰子盘面" })).getAllByRole("tab");
    for (const item of tabs) {
      const panel = document.getElementById(item.getAttribute("aria-controls") || "");
      expect(panel).toHaveAttribute("role", "tabpanel"); expect(panel).toHaveAttribute("aria-labelledby", item.id);
    }
    tabs[0].focus(); fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    await waitFor(() => expect(tabs[1]).toHaveFocus());
    expect(screen.getByTestId("dice-wheel")).toHaveTextContent("sky");
    view.rerender(<AuxiliaryChartBoard chart={host} variant="quant" />);
    view.rerender(<AuxiliaryChartBoard chart={host} variant="dice" />);
    expect(await screen.findByTestId("dice-wheel")).toHaveTextContent("sky");
    expect(screen.getByLabelText("所问之事（可选）")).toHaveValue("移动端测试");
  });

  it("手机投掷失败时在盘面显示错误并可直接重试", async () => {
    resetStudioPreferencesForTest(); stubMobile();
    predict.mockRejectedValueOnce(new Error("服务不可用")).mockImplementation(async p => responseFor(p));
    render(<AuxiliaryChartBoard chart={host} variant="dice" />);
    fireEvent.click(await screen.findByRole("button", { name: "见证奇迹" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("服务不可用");
    fireEvent.click(screen.getByRole("button", { name: "见证奇迹" }));
    expect(await screen.findByTestId("dice-wheel")).toHaveTextContent("dice");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([{ device: "桌面", phone: false, input: "" }, { device: "手机", phone: true, input: "   " }])("$device 未填问题时只显示骰面，问题输入仍清晰可用", async ({ phone, input }) => {
    stubMobile(phone); predict.mockImplementation(async p => responseFor(p));
    render(<AuxiliaryDicePanel params={params} />);
    const field = screen.getByRole("textbox", { name: "所问之事（可选）" });
    fireEvent.change(field, { target: { value: input } });
    fireEvent.click(screen.getByRole("button", { name: "见证奇迹" }));
    await screen.findByTestId("dice-wheel");
    const result = screen.getByLabelText("骰子结果");
    expect(result).not.toHaveTextContent("未填写问题");
    expect(result).toHaveTextContent(/第.+宫/);
    expect(field).toHaveAttribute("data-solid-glass", "field");
    expect(loadTechniqueSnapshot("otherbu")?.content).toContain("问题：未填写");
  });

  it("投掷后的结果和快照绑定点击时的问题，而非等待期间或之后的修改", async () => {
    const pending: Array<{ params: any; resolve: (v: any) => void }> = [];
    predict.mockImplementation(p => new Promise(resolve => pending.push({ params: p, resolve })));
    render(<AuxiliaryChartBoard chart={host} variant="dice" />);
    const input = await screen.findByLabelText("所问之事（可选）");
    fireEvent.change(input, { target: { value: "第一次的问题" } });
    fireEvent.click(screen.getByRole("button", { name: "见证奇迹" }));
    fireEvent.change(input, { target: { value: "下次的问题" } });
    await act(async () => pending[0].resolve(responseFor(pending[0].params)));
    const result = screen.getByLabelText("骰子结果");
    expect(result).toHaveTextContent("第一次的问题"); expect(result).not.toHaveTextContent("下次的问题");
    expect(loadTechniqueSnapshot("otherbu")?.content).toContain("第一次的问题");
    expect(loadTechniqueSnapshot("otherbu")?.content).not.toContain("下次的问题");
    fireEvent.change(input, { target: { value: "继续编辑" } });
    expect(result).toHaveTextContent("第一次的问题");
  });

  it("盘面页签可以使用方向键切换并显示对应盘面", async () => {
    predict.mockImplementation(async p => responseFor(p));
    render(<AuxiliaryChartBoard chart={host} variant="dice" />);
    fireEvent.click(await screen.findByRole("button", { name: "见证奇迹" }));
    await screen.findByTestId("dice-wheel");
    const dice = screen.getByRole("tab", { name: "骰子盘" });
    dice.focus(); fireEvent.keyDown(dice, { key: "ArrowRight" });
    await waitFor(() => expect(screen.getByRole("tab", { name: "天象盘" })).toHaveAttribute("aria-selected", "true"));
    expect(screen.getByTestId("dice-wheel")).toHaveTextContent("sky");
  });

  it("首次不取盘；投掷时按选择的时区和地点取此刻，生成两张可切换的盘", async () => {
    predict.mockImplementation(async p => responseFor(p));
    render(<AuxiliaryChartBoard chart={host} variant="dice" />);
    expect(await screen.findByRole("tab", { name: "骰子盘" })).toHaveAttribute("aria-selected", "true");
    expect(predict).not.toHaveBeenCalled();
    expect(screen.getByRole("combobox", { name: "掷星星池" })).toHaveTextContent("掷星含三王星");
    expect(screen.queryByTestId("dice-wheel")).toBeNull();
    chooseSelectOption("骰子时区", "西5.5"); chooseSelectOption("纬度方向", "南纬");
    fireEvent.change(screen.getByLabelText("纬度度数"), { target: { value: "31" } }); chooseSelectOption("纬度分", "14");
    chooseSelectOption("经度方向", "西经");
    fireEvent.change(screen.getByLabelText("经度度数"), { target: { value: "121" } }); chooseSelectOption("经度分", "28");
    chooseSelectOption("掷星星池", "掷星不含三王星");
    fireEvent.change(screen.getByLabelText("所问之事（可选）"), { target: { value: "测试问题" } });
    fireEvent.click(screen.getByRole("button", { name: "见证奇迹" }));
    expect(predict).toHaveBeenCalledTimes(1);
    expect(predict.mock.calls[0][0]).toMatchObject({ date: "2026-11-03", time: "09:02:10", zone: "-05:30", lat: "31s14", lon: "121w28", hsys: 1, zodiacal: 1, siderealAyanamsa: "lahiri", tradition: 1, ad: 1 });
    expect(await screen.findByTestId("dice-wheel")).toHaveTextContent("dice");
    expect(screen.getByLabelText("骰子结果")).toHaveTextContent("测试问题");
    fireEvent.click(screen.getByRole("tab", { name: "天象盘" }));
    expect(screen.getByTestId("dice-wheel")).toHaveTextContent("sky");
    expect(collectMountedAiSnapshots().some(s => s.id === "dice.cast" && s.text.includes("测试问题"))).toBe(true);
    fireEvent.change(screen.getByLabelText("纬度度数"), { target: { value: "32" } });
    expect(predict).toHaveBeenCalledTimes(1);
  });

  it("连续投掷只显示最后一次成功返回，并在切换辅盘后保留本页设置和结果", async () => {
    const pending: Array<{ params: any; resolve: (v: any) => void }> = [];
    predict.mockImplementation(p => new Promise(resolve => pending.push({ params: p, resolve })));
    const view = render(<AuxiliaryChartBoard chart={host} variant="dice" />);
    fireEvent.change(await screen.findByLabelText("所问之事（可选）"), { target: { value: "保留内容" } });
    fireEvent.click(screen.getByRole("button", { name: "见证奇迹" }));
    fireEvent.click(screen.getByRole("button", { name: "见证奇迹" }));
    expect(pending).toHaveLength(2);
    await act(async () => pending[1].resolve(responseFor(pending[1].params, "-new")));
    expect(await screen.findByTestId("dice-wheel")).toHaveTextContent("dice-new");
    await act(async () => pending[0].resolve(responseFor(pending[0].params, "-old")));
    expect(screen.getByTestId("dice-wheel")).toHaveTextContent("dice-new");
    view.rerender(<AuxiliaryChartBoard chart={host} variant="quant" />);
    await waitFor(() => expect(screen.getByLabelText("骰子结果")).not.toBeVisible());
    view.rerender(<AuxiliaryChartBoard chart={host} variant="dice" />);
    expect(await screen.findByLabelText("所问之事（可选）")).toHaveValue("保留内容");
    expect(screen.getByTestId("dice-wheel")).toHaveTextContent("dice-new");
  });

  it("选地点更新坐标与时区，请求失败后可重试", async () => {
    predict.mockRejectedValueOnce(new Error("服务不可用")).mockImplementation(async p => responseFor(p));
    render(<AuxiliaryChartBoard chart={host} variant="dice" />);
    fireEvent.click(await screen.findByRole("button", { name: "经纬度选择" }));
    fireEvent.click(screen.getByRole("button", { name: "选择悉尼" }));
    expect(screen.getByRole("combobox", { name: "骰子时区" })).toHaveTextContent("东10");
    fireEvent.click(screen.getByRole("button", { name: "见证奇迹" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("服务不可用");
    expect(predict.mock.calls[0][0]).toMatchObject({ date: "2026-11-04", time: "00:32:10", lat: "33s30", lon: "151e12" });
    fireEvent.click(screen.getByRole("button", { name: "见证奇迹" }));
    expect(await screen.findByTestId("dice-wheel")).toHaveTextContent("dice");
  });

  it("每次投掷继承当前全局宫头前移、交点和容许度设置", async () => {
    predict.mockImplementation(async p => responseFor(p));
    setClassicalChartGlobal("houseCuspAdvance", 0); setClassicalChartGlobal("westNodeType", "true"); setClassicalChartGlobal("orbSystem", "byAspect");
    setClassicalChartGlobal("termsVariant", 2); setClassicalChartGlobal("triplicity", "Ptolemaic");
    render(<AuxiliaryChartBoard chart={host} variant="dice" />);
    fireEvent.click(await screen.findByRole("button", { name: "见证奇迹" }));
    expect(predict.mock.calls[0][0]).toMatchObject({ houseCuspAdvance: 0, westNodeType: "true", orbSystem: "byAspect", termsVariant: 2, triplicity: "Ptolemaic" });
    await screen.findByTestId("dice-wheel");
    setClassicalChartGlobal("houseCuspAdvance", 3);
    fireEvent.click(screen.getByRole("button", { name: "见证奇迹" }));
    expect(predict.mock.calls[1][0]).toMatchObject({ houseCuspAdvance: 3 });
  });

  it("引擎抛出内部参数协议错误时向用户展示自然中文提示而不泄露内部键名", async () => {
    predict.mockRejectedValueOnce(new Error("dice: 未支持的参数 termsVariant（原版该键会改变盘面，本端点不静默忽略）"));
    render(<AuxiliaryChartBoard chart={host} variant="dice" />);
    fireEvent.click(await screen.findByRole("button", { name: "见证奇迹" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("当前排盘设置暂不兼容");
    expect(alert).not.toHaveTextContent("termsVariant");
    expect(alert).not.toHaveTextContent("dice:");
  });

  it("桌面端收起参数栏后顶部控制栏仍提供见证奇迹快捷按钮，右侧结果卡在简明与专业模式均可见", async () => {
    resetStudioPreferencesForTest({ auxiliary: { mode: "plain", pinned: false } });
    predict.mockImplementation(async p => responseFor(p));
    render(<AuxiliaryDicePanel params={params} desktopFill />);
    const rollBtn = screen.getByRole("button", { name: "见证奇迹" });
    expect(rollBtn).toBeVisible();
    fireEvent.click(rollBtn);
    await screen.findByTestId("dice-wheel");
    expect(screen.getByLabelText("骰子结果")).toBeVisible();
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    expect(screen.getByLabelText("骰子结果")).toBeVisible();
    expect(screen.getByTestId("aux-dice-pro-deck")).toBeVisible();
  });
});
