import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { VedicStudio } from "../src/renderers/vedic/VedicStudio";
import { GLOBAL_SETUP_STORAGE_KEY } from "../src/shell/globalSettings";
import moduleResults from "./fixtures/module-results.json";

const source = (moduleResults as any).india;
const chart = { kind: "india", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00" } };
const result = { ...source, chart: { ...source.chart, objects: [
  { id: "Asc", lon: 335 }, { id: "Sun", lon: 250 }, { id: "Moon", lon: 305 },
  { id: "Pluto", lon: 200 },
] }, lots: [{ id: "Pars Venus", lon: 42 }] };

beforeEach(() => { localStorage.removeItem(GLOBAL_SETUP_STORAGE_KEY); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.removeItem(GLOBAL_SETUP_STORAGE_KEY); localStorage.removeItem("horosa.astro.visibleStars"); localStorage.removeItem("horosa.astro.visibleLots"); });

it("手机以星盘为主，参数草稿和判读页签在抽屉中保留", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const recalculate = vi.fn();
  render(<VedicStudio chart={chart} result={result} onRecalculate={recalculate} />);
  expect(screen.getByRole("region", { name: "印度星盘" })).toBeVisible();
  expect(screen.queryByRole("dialog", { name: "印占参数" })).toBeNull();
  expect(screen.queryByRole("dialog", { name: "印占判读" })).toBeNull();
  const board = screen.getByRole("region", { name: "印度星盘" });
  expect(within(board).getByRole('button', { name: /太阳/ })).toBeVisible();
  expect(within(board).queryByRole('button', { name: /冥王星/ })).toBeNull();
  expect(within(board).queryByRole('button', { name: /Pars Venus/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "放大盘面" }));
  expect(screen.getByRole("button", { name: "适合屏幕" })).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "印占参数" }));
  let settings = screen.getByRole("dialog", { name: "印占参数" });
  fireEvent.doubleClick(within(settings).getByRole("button", {name:"时间"}));
  fireEvent.change(within(settings).getByRole("textbox", {name:"印占快捷时间"}), {target:{value:"20010203040506"}});
  expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({ date: "2001-02-03", time: "04:05:06" }));
  fireEvent.click(within(settings).getByRole("radio", { name: "北印" }));
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  expect(board.querySelector(".horosa-india-north-board")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "印占参数" }));
  settings = screen.getByRole("dialog", { name: "印占参数" });
  expect(within(settings).getByRole("button", {name:"时间"})).toHaveTextContent("2001-02-03 04:05:06");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));

  fireEvent.click(screen.getByRole("button", { name: "印占判读" }));
  let details = screen.getByRole("dialog", { name: "印占判读" });
  fireEvent.click(within(details).getByRole("tab", { name: "分盘" }));
  expect(within(details).getByRole("tab", { name: "分盘" })).toHaveAttribute("aria-selected", "true");
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "印占判读" }));
  details = screen.getByRole("dialog", { name: "印占判读" });
  expect(within(details).getByRole("tab", { name: "分盘" })).toHaveAttribute("aria-selected", "true");
  fireEvent.keyDown(details, { key: "Escape" });
  expect(screen.queryByRole("dialog", { name: "印占判读" })).toBeNull();
});

it("手机可在盘面切换分盘，等待重算时保留已计算盘并可撤回选择", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const recalculate = vi.fn();
  const d1 = { ...result, params: { ...result.params, chartnum: 1 } };
  const { rerender } = render(<VedicStudio chart={chart} result={d1} onRecalculate={recalculate} />);
  const shortcuts = screen.getByRole("radiogroup", { name: "快捷分盘" });
  const stage = screen.getByRole("region", { name: "印度星盘" }).querySelector<HTMLElement>(".horosa-vedic-chart-stage")!;
  const natalBoard = stage.querySelector(".horosa-india-square-board");
  expect(natalBoard).toBeVisible();
  const natal = within(shortcuts).getByRole("radio", { name: "D1 命盘" });
  const navamsha = within(shortcuts).getByRole("radio", { name: "D9 合作" });
  expect(natal).toBeChecked();

  fireEvent.click(navamsha);
  expect(navamsha).toBeChecked();
  expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ chartnum: 9 }));
  expect(screen.getByLabelText("当前印占盘面")).toHaveTextContent("D1");
  expect(within(stage).queryByRole("status")).toBeNull();
  rerender(<VedicStudio chart={chart} result={d1} onRecalculate={recalculate} loading />);
  expect(screen.getByRole("status")).toHaveTextContent("正在计算 D9");
  expect(stage.querySelector(".horosa-india-square-board")).toBe(natalBoard);

  fireEvent.click(natal);
  expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ chartnum: 1 }));
  expect(natal).toBeChecked();
  fireEvent.click(navamsha);
  const d9 = { ...result, params: { ...result.params, chartnum: 9 } };
  rerender(<VedicStudio chart={chart} result={d9} onRecalculate={recalculate} />);
  expect(screen.getByLabelText("当前印占盘面")).toHaveTextContent("D9");
  expect(navamsha).toBeChecked();
  expect(screen.queryByRole("status")).toBeNull();
});

it("分盘计算失败后可以重新选择并重试", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const recalculate = vi.fn();
  const d1 = { ...result, params: { ...result.params, chartnum: 1 } };
  const view = render(<VedicStudio chart={chart} result={d1} onRecalculate={recalculate} loading={false} />);
  const navamsha = screen.getByRole("radio", { name: "D9 合作" });
  fireEvent.click(navamsha);
  view.rerender(<VedicStudio chart={chart} result={d1} onRecalculate={recalculate} loading />);
  view.rerender(<VedicStudio chart={chart} result={d1} onRecalculate={recalculate} loading={false} />);
  expect(screen.getByRole("radio", { name: "D1 命盘" })).toBeChecked();
  expect(screen.queryByRole("status")).toBeNull();
  fireEvent.click(navamsha);
  expect(recalculate).toHaveBeenCalledTimes(2);
  expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ chartnum: 9 }));
});

it("星盘使用共享的显示星体与虚点选择，不更改判读数据", () => {
  localStorage.setItem("horosa.astro.visibleStars", JSON.stringify(["Asc", "Sun", "Pluto"]));
  localStorage.setItem("horosa.astro.visibleLots", JSON.stringify(["Pars Venus"]));
  const view = render(<VedicStudio chart={chart} result={result} />);
  const board = view.container.querySelector(".horosa-vedic-chart-stage")!;
  expect(within(board as HTMLElement).getByRole('button', { name: /冥王星/ })).toBeInTheDocument();
  expect(within(board as HTMLElement).getByRole('button', { name: /Pars Venus/ })).toBeInTheDocument();
  expect(within(board as HTMLElement).queryByRole('button', { name: /月亮/ })).toBeNull();
  expect(screen.getByText(/Vimshottari 原生大运/)).toBeInTheDocument();
});

it("隐藏月亮或上升点不会改变以月亮为参照的宫位", () => {
  localStorage.setItem("horosa.astro.visibleStars", JSON.stringify(["Sun"]));
  const view = render(<VedicStudio chart={{ ...chart, params: { ...chart.params, indiaLagnaRef: "moon" } }} result={result} />);
  const board = view.container.querySelector(".horosa-vedic-chart-stage")! as HTMLElement;
  expect(within(board).queryByRole('button', { name: /月亮/ })).toBeNull();
  expect(within(board).getByRole('group', { name: '双鱼座 · 第 2 宫' })).toBeInTheDocument();
});

it("平板视图选择暴露当前模式并支持方向键", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: false,
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const { container } = render(<VedicStudio chart={chart} result={result} />);
  const views = screen.getByRole("radiogroup", { name: "印占平板视图" });
  const current = within(views).getByRole("radio", { name: /星盘/, checked: true });
  current.focus(); fireEvent.keyDown(current, { key: "ArrowRight" });
  const details = within(views).getByRole("radio", { name: "大运/分析" });
  await waitFor(() => expect(details).toHaveFocus());
  expect(details).toBeChecked();
  expect(container.querySelector(".vedic-column-center")).toHaveClass("mob-hidden");
  expect(container.querySelector(".vedic-column-right")).not.toHaveClass("mob-hidden");
});


it("桌面和手机之间切换时保留印占判读的当前页签", () => {
  let phone = false;
  const listeners = new Map<string, Set<() => void>>();
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, get matches() { return query === "(max-width: 767px)" && phone; },
    addEventListener: (_: string, listener: () => void) => {
      if (!listeners.has(query)) listeners.set(query, new Set());
      listeners.get(query)!.add(listener);
    },
    removeEventListener: (_: string, listener: () => void) => listeners.get(query)?.delete(listener),
  }));
  const resize = (next: boolean) => act(() => {
    phone = next;
    for (const callbacks of listeners.values()) for (const listener of callbacks) listener();
  });
  render(<VedicStudio chart={chart} result={result} />);
  fireEvent.click(screen.getByRole("tab", { name: "五支" }));
  resize(true);
  fireEvent.click(screen.getByRole("button", { name: "印占判读" }));
  const details = screen.getByRole("dialog", { name: "印占判读" });
  expect(within(details).getByRole("tab", { name: "五支" })).toHaveAttribute("aria-selected", "true");
  fireEvent.click(within(details).getByRole("tab", { name: "分盘" }));
  resize(false);
  expect(screen.queryByRole("dialog", { name: "印占判读" })).toBeNull();
  expect(screen.getByRole("tab", { name: "分盘" })).toHaveAttribute("aria-selected", "true");
});
