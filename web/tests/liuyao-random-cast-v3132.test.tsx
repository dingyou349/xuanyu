import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); stubLiuyaoDesktop(); });
import { TechniqueQuickFunctionsProvider } from "../src/components/workbench/TechniqueQuickFunctions";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { LiuYaoRandomCastPad, type LiuYaoRandomCastHandle } from "../src/renderers/liuyao/LiuYaoRandomCastPad";
import { readLiuyaoCaseSettings, writeLiuyaoCaseSettings } from "../src/platform/liuyao/caseSettings";

const rolls = vi.hoisted(() => ({ coins: vi.fn(() => ({ value: 1, change: false })), yarrow: vi.fn(() => ({ value: 0, change: true })) }));
vi.mock("../src/platform/liuyao/GuaConst.js", async (load) => ({ ...await load<object>(), randYao: rolls.coins }));
vi.mock("../src/platform/liuyao/LiuYaoConst.js", async (load) => ({ ...await load<object>(), yarrowYaoFromRoll: rolls.yarrow }));

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); rolls.coins.mockReset(); rolls.yarrow.mockReset(); });
const base = { castMode: "time", castSignature: "one", timeSignature: "time", randomAlgo: "coins" as const, randomConfirm: false };
const chart = { kind: "guazhan", params: {
  date: "2026-10-17", time: "12:00:00", zone: "+08:00", castMode: "manual", lines: "1,1,1,0,0,0", moving: "2",
} };

describe("六爻随机起卦", () => {
  it("整卦停摇抽到零轮时保留眼前的六爻", () => {
    const onCast = vi.fn();
    rolls.coins.mockReturnValue({ value: 1, change: true });
    render(<LiuYaoRandomCastPad {...base} cast={null} onCast={onCast} />);
    fireEvent.click(screen.getByRole("button", { name: "整卦随机" }));
    rolls.coins.mockReturnValue({ value: 0, change: false });
    vi.stubGlobal("crypto", { getRandomValues: (words: Uint32Array) => words.fill(0) });
    fireEvent.click(screen.getByRole("button", { name: "停止随机" }));
    expect(onCast).toHaveBeenCalledWith({ lines: [1, 1, 1, 1, 1, 1], moving: [1, 2, 3, 4, 5, 6] });
    expect(rolls.coins).toHaveBeenCalledTimes(6);
  });

  it("四盘与右侧判读使用同一随机帧，停卦时沿用同一爻线并只提交一次", () => {
    vi.useFakeTimers();
    const save = vi.fn(), update = vi.fn();
    const view = render(<TechniqueQuickFunctionsProvider kind="guazhan" onSave={vi.fn()}>
      <LiuYaoNativeBoard chart={chart} onSaveParams={save} onWorkspaceChange={update} />
    </TechniqueQuickFunctionsProvider>);
    try {
      const actions = within(screen.getByRole("group", { name: "易卦快捷功能" }));
      const stage = within(screen.getByTestId("liuyao-stage"));
      const overview = () => screen.getByTestId("liuyao-panel-overview");
      const firstLine = () => stage.getByTestId("liuyao-hex-ben").querySelector('[data-pos="1"] .xy-ly-bar i');
      const originalGlyph = firstLine();
      expect(originalGlyph).not.toBeNull();
      const reroll = actions.getByRole("button", { name: "再摇一卦" });
      reroll.focus();
      rolls.coins.mockReturnValue({ value: 0, change: true });
      fireEvent.click(reroll);
      expect(actions.getByRole("button", { name: "停止随机" })).toHaveFocus();
      expect(stage.getByTestId("liuyao-hex-ben")).toHaveTextContent("坤为地");
      expect(stage.getByTestId("liuyao-hex-bian")).toHaveTextContent("乾为天");
      expect(stage.getByTestId("liuyao-hex-fu")).toHaveTextContent("坤为地");
      expect(stage.getByTestId("liuyao-hex-hu")).toHaveTextContent("坤为地");
      expect(overview()).toHaveTextContent("坤为地");
      expect(within(overview()).getByLabelText("六爻概览汇总")).toHaveTextContent("世在 6 爻");
      expect(firstLine()).toBe(originalGlyph);
      expect(save).toHaveBeenLastCalledWith(null);
      expect(update).not.toHaveBeenCalled();
      rolls.coins.mockReturnValue({ value: 1, change: true });
      act(() => vi.advanceTimersByTime(200));
      expect(stage.getByTestId("liuyao-hex-ben")).toHaveTextContent("乾为天");
      expect(stage.getByTestId("liuyao-hex-bian")).toHaveTextContent("坤为地");
      expect(overview()).toHaveTextContent("乾为天");
      expect(firstLine()).toBe(originalGlyph);
      expect(update).not.toHaveBeenCalled();
      // Force a different last draw so the landing has a real shape change.
      vi.stubGlobal("crypto", { getRandomValues: (words: Uint32Array) => words.fill(1) });
      rolls.coins.mockReturnValue({ value: 0, change: true });
      fireEvent.click(actions.getByRole("button", { name: "停止随机" }));
      expect(update).toHaveBeenCalledTimes(1);
      expect(stage.getByRole("list", { name: "本卦六爻 坤为地" })).toBeVisible();
      expect(overview()).toHaveTextContent("坤为地");
      expect(firstLine()).toBe(originalGlyph);
      expect(actions.getByRole("button", { name: "保存" })).toBeEnabled();
      act(() => vi.advanceTimersByTime(600));
      expect(stage.getByRole("list", { name: "本卦六爻 坤为地" })).toBeVisible();
      expect(update).toHaveBeenCalledOnce();
    } finally { view.unmount(); }
  });

  it("手机逐爻起卦时收起参数抽屉，并可在卦盘上停爻", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(max-width: 767px)", addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const update = vi.fn();
    const view = render(<LiuYaoNativeBoard chart={{ ...chart, params: { ...chart.params, castMode: "empty" } }} onWorkspaceChange={update} />);
    try {
      fireEvent.click(screen.getByRole("button", { name: "六爻参数" }));
      fireEvent.click(within(screen.getByRole("dialog", { name: "六爻参数" })).getByRole("button", { name: "随机初爻" }));
      expect(screen.queryByRole("dialog", { name: "六爻参数" })).toBeNull();
      const stage = within(screen.getByTestId("liuyao-stage"));
      expect(stage.getByTestId("liuyao-hex-ben").querySelector('[data-pos="1"]')).toHaveAttribute("data-yin", "0");
      fireEvent.click(stage.getByRole("button", { name: "停止初爻" }));
      expect(stage.getByTestId("liuyao-hex-ben").querySelector('[data-pos="1"]')).toHaveAttribute("data-yin", "0");
      expect(update).not.toHaveBeenCalled();
      const reroll = stage.getByRole("button", { name: "再摇一卦" });
      reroll.focus();
      fireEvent.click(reroll);
      expect(stage.getByRole("button", { name: "停止随机" })).toHaveFocus();
      fireEvent.click(screen.getByRole("button", { name: "六爻判读" }));
      const details = within(screen.getByRole("dialog", { name: "六爻判读" }));
      expect(details.getByTestId("liuyao-panel-overview")).toHaveTextContent("乾为天");
      fireEvent.click(details.getByRole("tab", { name: "装卦" }));
      const zhuang = within(details.getByRole("table", { name: "六爻装卦表" }));
      expect(zhuang.getByRole("row", { name: "第1爻" })).toHaveTextContent("甲子");
      fireEvent.click(details.getByRole("button", { name: "关闭" }));
      stage.getByRole("button", { name: "停止随机" }).focus();
      fireEvent.click(stage.getByRole("button", { name: "停止随机" }));
      expect(update).toHaveBeenCalledOnce();
      expect(stage.getByRole("button", { name: "再摇一卦" })).toHaveFocus();
    } finally { view.unmount(); }
  });

  it("快捷入口可取消正在预览的卦且不会提交迟到的随机帧", () => {
    vi.useFakeTimers();
    const ref = createRef<LiuYaoRandomCastHandle>();
    const onCast = vi.fn(), running = vi.fn();
    const view = render(<LiuYaoRandomCastPad {...base} ref={ref} cast={null} onCast={onCast} onRunningChange={running} />);
    act(() => ref.current!.toggleAll());
    expect(running).toHaveBeenLastCalledWith(true);
    act(() => ref.current!.cancel());
    act(() => vi.advanceTimersByTime(1000));
    expect(running).toHaveBeenLastCalledWith(false);
    expect(screen.queryByLabelText("随机爻预览")).toBeNull();
    expect(onCast).not.toHaveBeenCalled();
    act(() => ref.current!.toggleAll());
    act(() => ref.current!.toggleAll());
    expect(onCast).toHaveBeenCalledOnce();
    expect(onCast).toHaveBeenCalledWith({lines:[1,1,1,1,1,1], moving:[]});
    view.unmount();
    expect(running).toHaveBeenLastCalledWith(false);
  });
  it("commits only a complete stopped cast and uses the selected probability source", () => {
    vi.useFakeTimers();
    const onCast = vi.fn();
    render(<LiuYaoRandomCastPad {...base} cast={null} randomAlgo="yarrow" onCast={onCast} />);
    fireEvent.click(screen.getByRole("button", { name: "整卦随机" }));
    act(() => { vi.advanceTimersByTime(400); });
    expect(onCast).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "停止随机" }));
    expect(onCast).toHaveBeenCalledWith({ lines: [0, 0, 0, 0, 0, 0], moving: [1, 2, 3, 4, 5, 6] });
    expect(rolls.yarrow).toHaveBeenCalled();
    expect(rolls.coins).not.toHaveBeenCalled();
  });

  it("减少动态效果时保持六爻预览静止，仍可手动落定", () => {
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)", addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const onCast = vi.fn();
    render(<LiuYaoRandomCastPad {...base} cast={null} onCast={onCast} />);
    fireEvent.click(screen.getByRole("button", { name: "整卦随机" }));
    expect(rolls.coins).toHaveBeenCalledTimes(6);
    act(() => vi.advanceTimersByTime(1000));
    expect(rolls.coins).toHaveBeenCalledTimes(6);
    expect(onCast).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "停止随机" }));
    expect(onCast).toHaveBeenCalledTimes(1);
  });

  it("holds partial single lines until all six have stopped", () => {
    const onCast = vi.fn();
    render(<LiuYaoRandomCastPad {...base} cast={null} onCast={onCast} />);
    for (const name of ["初", "二", "三", "四", "五", "上"]) {
      fireEvent.click(screen.getByRole("button", { name: `随机${name}爻` }));
      fireEvent.click(screen.getByRole("button", { name: `停止${name}爻` }));
      if (name !== "上") expect(onCast).not.toHaveBeenCalled();
    }
    expect(onCast).toHaveBeenCalledWith({ lines: [1, 1, 1, 1, 1, 1], moving: [] });
  });

  it("asks before overwriting a manual cast and cancels on a new source", () => {
    vi.useFakeTimers();
    const onCast = vi.fn();
    const cast = { lines: [1, 0, 1, 0, 1, 0], moving: [1] };
    const view = render(<LiuYaoRandomCastPad {...base} castMode="manual" cast={cast} randomConfirm onCast={onCast} />);
    fireEvent.click(screen.getByRole("button", { name: "整卦随机" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("覆盖当前卦象");
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(onCast).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "整卦随机" }));
    fireEvent.click(screen.getByRole("button", { name: "覆盖并随机" }));
    expect(screen.getByRole("button", { name: "停止随机" })).toBeInTheDocument();
    view.rerender(<LiuYaoRandomCastPad {...base} castSignature="another" castMode="manual" cast={cast} randomConfirm onCast={onCast} />);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByRole("button", { name: "整卦随机" })).toBeInTheDocument();
    expect(onCast).not.toHaveBeenCalled();
  });

  it("preserves the year branch and random settings in case records", () => {
    const saved = writeLiuyaoCaseSettings({ benming: "子", randomAlgo: "yarrow", randomConfirm: true });
    expect(readLiuyaoCaseSettings(saved)).toMatchObject({ status: "valid", settings: { benming: "子", randomAlgo: "yarrow", randomConfirm: true } });
    expect(readLiuyaoCaseSettings({ benming: "无效" })).toMatchObject({ status: "invalid" });
  });
});
