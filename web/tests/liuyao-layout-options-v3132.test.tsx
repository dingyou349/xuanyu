import { chooseSelectValue } from "./helpers/select";
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { readLiuyaoCaseSettings } from "../src/platform/liuyao/caseSettings";
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";

const params = {
  date: "2026-11-06", time: "04:42:19", zone: "+08:00", castMode: "manual" as const,
  lines: "0,0,1,1,0,0", moving: "5",
  nongli: { year: "丙午", monthGanZi: "戊戌", dayGanZi: "甲申", timeGanZi: "丙寅", monthInt: 9, dayInt: 28, time: "丙寅" },
};
const chart = { kind: "guazhan", params };
const orderedPositions = (table: HTMLElement) => within(table).getAllByRole("row").slice(1).map(row => row.getAttribute("aria-label"));
const chartLines = () => within(screen.getByRole("list", { name: "本卦六爻 雷山小过" })).getAllByRole("listitem").map(row => row.getAttribute("aria-label"));

beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); __resetTechniqueSnapshots(); });
afterEach(() => __resetTechniqueSnapshots());

it("书写方向仅改变装卦表行序，切派后与事盘回放仍保持选择", async () => {
  const save = vi.fn();
  const view = render(<LiuYaoNativeBoard chart={chart} onSaveParams={save} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  const before = chartLines();
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  const table = screen.getByRole("table", { name: "六爻装卦表" });
  expect(orderedPositions(table)).toEqual([6, 5, 4, 3, 2, 1].map(n => `第${n}爻`));
  chooseSelectValue("六爻书写方向", "topDown");
  expect(orderedPositions(table)).toEqual([1, 2, 3, 4, 5, 6].map(n => `第${n}爻`));
  expect(chartLines()).toEqual(before);
  chooseSelectValue("六爻流派预设", "zengshan");
  expect(screen.getByLabelText("六爻书写方向")).toHaveAttribute("data-value", "topDown");
  await waitFor(() => expect(JSON.parse(save.mock.lastCall?.[0].options.liuyaoSettings).settings.writeDir).toBe("topDown"));
  const saved = save.mock.lastCall?.[0].options.liuyaoSettings;
  view.unmount();
  render(<LiuYaoNativeBoard chart={{ ...chart, params: { ...params, options: { liuyaoSettings: saved } } }} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  expect(screen.getByLabelText("六爻书写方向")).toHaveAttribute("data-value", "topDown");
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  expect(orderedPositions(screen.getByRole("table", { name: "六爻装卦表" }))).toEqual([1, 2, 3, 4, 5, 6].map(n => `第${n}爻`));
});

it("旺衰列开关不会隐藏状态中的余气，藏干提示可单独关闭", async () => {
  const save = vi.fn();
  render(<LiuYaoNativeBoard chart={chart} onSaveParams={save} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByLabelText("六爻余气"));
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  const table = screen.getByRole("table", { name: "六爻装卦表" });
  expect(within(table).getByRole("columnheader", { name: "旺衰" })).toBeInTheDocument();
  expect(within(table).getByRole("columnheader", { name: "状态" })).toBeInTheDocument();
  expect(within(table).getAllByText("余气强")).toHaveLength(2);
  const tip = within(table).getAllByTitle(/^藏干 /)[0];
  const value = tip.textContent;
  fireEvent.click(screen.getByLabelText("六爻旺衰列"));
  expect(within(table).queryByRole("columnheader", { name: "旺衰" })).toBeNull();
  expect(within(table).getAllByText("余气强")).toHaveLength(2);
  fireEvent.click(screen.getByLabelText("六爻悬停提示"));
  expect(within(table).queryByTitle(/^藏干 /)).toBeNull();
  expect(within(table).getAllByText(value || "").length).toBeGreaterThan(0);
  await waitFor(() => {
    const saved = JSON.parse(save.mock.lastCall?.[0].options.liuyaoSettings).settings;
    expect(saved).toMatchObject({ wangShuaiCol: false, showTips: false, yuqi: true });
  });
});

it("盘顶信息支持居中和靠右，错误的已存选项不静默替换", async () => {
  render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  const top = screen.getByRole("group", { name: "六爻盘顶信息" });
  expect(top).toHaveStyle({ justifyContent: "center" });
  chooseSelectValue("六爻盘顶信息对齐", "right");
  expect(top).toHaveStyle({ justifyContent: "flex-end" });
  expect(readLiuyaoCaseSettings({ writeDir: "unknown" }).status).toBe("invalid");
  expect(readLiuyaoCaseSettings({ titleAlign: "unknown" }).status).toBe("invalid");
});
