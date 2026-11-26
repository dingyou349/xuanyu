import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QiZhengStudio } from "../src/renderers/qizheng/QiZhengStudio";
import { QiMenJinhanNativeBoard } from "../src/renderers/qimen/QiMenJinhanNativeBoard";
import { QiMenNinePalaceBoard } from "../src/renderers/QiMenNinePalaceBoard";
import * as bridge from "../src/platform/tauriBridge";
import { guolaoFullFixture, guolaoTestBasis } from "./fixtures/qizheng-full-v3132-fixture";
import sourceBirth from "../../rust/horosa-qimen/test-data/qimen-jinhan-birth-original-source-oracle.json";

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: query === "(max-width: 1023px)" || query === "(max-width: 1024px)" || query === "(max-width: 1280px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); });

async function checkNextTab(list: HTMLElement, firstName: string, nextName: string) {
  const first = within(list).getByRole("tab", { name: firstName });
  const next = within(list).getByRole("tab", { name: nextName });
  first.focus(); fireEvent.keyDown(first, { key: "ArrowRight" });
  await waitFor(() => expect(next).toHaveAttribute("aria-selected", "true"));
  expect(document.activeElement).toBe(next);
  await waitFor(() => expect(document.getElementById(next.getAttribute("aria-controls") || "")).toHaveAttribute("role", "tabpanel"));
  const target = document.getElementById(next.getAttribute("aria-controls") || "");
  expect(target).toHaveAttribute("aria-labelledby", next.id);
}

describe("中等屏幕工作台页签", () => {
  it("七政方向键切换并关联真实甲板", async () => {
    render(<QiZhengStudio chart={{ kind: "qizhengkin", params: { chartStyle: "qizhengkin" } }} result={{}} />);
    await checkNextTab(screen.getByRole("tablist", { name: "七政四余移动端视图切换" }), "轮盘天象", "研学甲板");
  });

  it("金函方向键切换真实工作区而非虚构面板", async () => {
    const source = sourceBirth.cases.find(item => item.nativeInput.options.jinhanMenPai === "book")!;
    const chart = { params: { ...source.nativeInput, options: source.nativeInput.options }, result: { pan: source.expected } } as any;
    render(<QiMenJinhanNativeBoard chart={chart} />);
    await checkNextTab(screen.getByRole("tablist", { name: "奇门移动端视图切换" }), "✦ 全景视图", "☯ 九宫盘面");
    expect(screen.getByLabelText("金函日家奇门九宫")).toBeTruthy();
  });

  it("时家奇门方向键切换九宫工作区", async () => {
    const chart = { params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", lon: 120, lat: 30, options: { paiPanType: 3 } },
      result: { selected: { 排局: "阳遁一局", 神: { 坎: "值符" }, 星: { 坎: "天蓬" }, 門: { 坎: "休门" }, 天盤: { 坎: "戊" }, 地盤: { 坎: "戊" } } } };
    render(<QiMenNinePalaceBoard chart={chart} />);
    await checkNextTab(screen.getByRole("tablist", { name: "奇门移动端视图切换" }), "✦ 全景视图", "☯ 九宫盘面");
    expect(screen.getByRole("grid", { name: "奇门九宫方阵盘" })).toBeTruthy();
  });
});

it("七政 Moira 盘可键入流年年份并调用本地星盘计算", async () => {
  vi.setSystemTime(new Date("2026-10-08T04:00:00Z"));
  const calculate = vi.spyOn(bridge, "calculateChartNative").mockResolvedValue({ result: guolaoFullFixture() } as any);
  render(<QiZhengStudio chart={{ kind: "qizhengkin", params: { ...guolaoTestBasis, chartStyle: "moira" } }} result={{}} />);
  await waitFor(() => expect(calculate).toHaveBeenCalledWith(expect.objectContaining({
    kind: "astrology", fullAstrology: true, params: expect.objectContaining({ date: "2026-10-08", predictive: 1 }),
  })));
  const year = screen.getByRole("spinbutton", { name: "流年年份" });
  fireEvent.change(year, { target: { value: "2032" } });
  fireEvent.keyDown(year, { key: "Enter" });
  await waitFor(() => expect(calculate).toHaveBeenLastCalledWith(expect.objectContaining({
    kind: "astrology", fullAstrology: true, params: expect.objectContaining({ date: "2032-10-08", predictive: 1 }),
  })));
  fireEvent.change(year, { target: { value: "10000" } });
  expect(screen.getByRole("button", { name: "应用流年" })).toBeDisabled();
});
