import { chooseSelectValue } from "./helpers/select";
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { fireEvent, render, screen, within } from "@testing-library/react";
import * as computeModule from "../src/platform/liuyao/compute";
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";

// 参考端 2026-11-06 合成雷山小过：初爻动，丙午年、戊戌月、甲申日。
const params = {
  date: "2026-11-06", time: "19:01:35", zone: "+08:00", castMode: "manual" as const,
  lines: "0,0,1,1,0,0", moving: "1",
  nongli: { year: "丙午", monthGanZi: "戊戌", dayGanZi: "甲申", timeGanZi: "甲戌", monthInt: 9, dayInt: 28, time: "甲戌" },
};
const chart = { kind: "guazhan", params };
const exParams = { ...params, date: "2026-10-17", time: "12:00:00", lines: "1,1,1,0,0,0", moving: "2",
  nongli: { year: "庚子", monthGanZi: "戊寅", dayGanZi: "庚午", timeGanZi: "壬午", monthInt: 1, dayInt: 1, time: "壬午" } };
const saved = (settings: object) => JSON.stringify({ version: 1, settings });
const inputWith = (settings: object, p = params) => ({ ...chart, params: { ...p, options: { liuyaoSettings: saved(settings) } } });

beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); __resetTechniqueSnapshots(); });
afterEach(() => { vi.restoreAllMocks(); __resetTechniqueSnapshots(); });

it("参考盘十看诀以折叠次第展示空爻、动变、用神及伏神真实命中", async () => {
  render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  const card = screen.getByRole("region", { name: "盲派十看诀次第" });
  const summary = within(card).getByText(/断卦次第/);
  const details = summary.closest("details")!;
  expect(details).not.toHaveAttribute("open");
  fireEvent.click(summary);
  expect(details).toHaveAttribute("open");
  expect(within(card).getAllByRole("listitem")).toHaveLength(10);
  expect(card).toHaveTextContent("第2爻官鬼真空");
  expect(card).toHaveTextContent("第4爻官鬼真空");
  expect(card).toHaveTextContent("第1爻化绝");
  expect(card).toHaveTextContent("用神在第4爻");
  expect(card).toHaveTextContent("第2爻伏妻财");
  expect(card).toHaveTextContent("第4爻伏子孙");
  expect(card).toHaveTextContent("天乙贵人");
  expect(card).toHaveTextContent("见装卦表旺衰列");
  expect(card).toHaveTextContent("外象·程序不计");
  expect(card).toHaveTextContent("来人气色·程序不计");
});

it("盲派预设自动展开十看诀，禁用神煞后显示无命中，切回通用恢复折叠", async () => {
  render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  chooseSelectValue("六爻流派预设", "mangpai");
  const card = screen.getByRole("region", { name: "盲派十看诀次第" });
  const details = within(card).getByText(/断卦次第/).closest("details")!;
  expect(details).toHaveAttribute("open");
  expect(within(card).getByRole("listitem", { name: "五看神煞凶不凶" })).toHaveTextContent("本盘无");
  fireEvent.click(within(card).getByText(/断卦次第/));
  expect(details).not.toHaveAttribute("open");
  fireEvent.click(within(card).getByText(/断卦次第/));
  expect(details).toHaveAttribute("open");
  chooseSelectValue("六爻流派预设", "default");
  expect(details).not.toHaveAttribute("open");
});

it("关闭或损坏断诀时，二看冲说明真实状态而不伪称无命中", async () => {
  const computed = computeLiuyaoCase(params);
  vi.spyOn(computeModule, "computeLiuyaoCase").mockReturnValue({
    ...computed, analysis: { ...computed.analysis, duanJue: { ...computed.analysis!.duanJue, anDong: [6] } },
  });
  render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  const card = screen.getByRole("region", { name: "盲派十看诀次第" });
  fireEvent.click(within(card).getByText(/断卦次第/));
  const chong = within(card).getByRole("listitem", { name: "二看冲" });
  expect(chong).toHaveTextContent("断诀暂无数据或与本盘不一致");
  expect(chong).not.toHaveTextContent("第6爻暗动");
});

it("断诀关闭时保留十看诀，并标明冲断未启用", async () => {
  render(<LiuYaoNativeBoard chart={inputWith({ school: "mangpai", doctrine: false })} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  const card = screen.getByRole("region", { name: "盲派十看诀次第" });
  expect(within(card).getByRole("listitem", { name: "二看冲" })).toHaveTextContent("断诀命中已关闭");
  expect(card).toHaveTextContent("第2爻官鬼真空");
});

it("基础神煞缺失或来自另一盘时，十看诀不显示旧盘的神煞名称", async () => {
  const current = computeLiuyaoCase(params);
  const other = computeLiuyaoCase({ ...params, nongli: { ...params.nongli, dayGanZi: "乙酉" } });
  expect(other.analysis!.shenSha!.shaMap).not.toEqual(current.analysis!.shenSha!.shaMap);
  const spy = vi.spyOn(computeModule, "computeLiuyaoCase");
  spy.mockReturnValue({ ...current, analysis: { ...current.analysis, shenSha: other.analysis!.shenSha } });
  const view = render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  let card = screen.getByRole("region", { name: "盲派十看诀次第" });
  fireEvent.click(within(card).getByText(/断卦次第/));
  let sha = within(card).getByRole("listitem", { name: "五看神煞凶不凶" });
  expect(sha).toHaveTextContent("基础神煞暂无数据或与本盘不一致");
  expect(sha).not.toHaveTextContent("天乙贵人");
  view.unmount();
  spy.mockReturnValue({ ...current, analysis: { ...current.analysis, shenSha: null } });
  render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  card = screen.getByRole("region", { name: "盲派十看诀次第" });
  fireEvent.click(within(card).getByText(/断卦次第/));
  sha = within(card).getByRole("listitem", { name: "五看神煞凶不凶" });
  expect(sha).toHaveTextContent("基础神煞暂无数据或与本盘不一致");
});

it("扩展神煞在概览、装卦和断诀显示同一盘逐爻结果，关闭或无命中时隐藏", async () => {
  const settings = { shenshaEx: { on: true, set: ["天医"] } };
  const computed = computeLiuyaoCase({ ...exParams, liuyaoSettings: settings });
  const visible = computed.analysis!.shenShaEx!.perYao!.filter((row: any) => row.shensha.length);
  expect(visible.length).toBeGreaterThan(0);
  render(<LiuYaoNativeBoard chart={inputWith(settings, exParams)} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  for (const tab of ["概览", "装卦", "断诀"]) {
    fireEvent.click(screen.getByRole("tab", { name: tab }));
    const section = screen.getByRole("region", { name: "扩展神煞 · 月令神煞（逐爻）" });
    for (const row of visible) {
      expect(section).toHaveTextContent(`第${row.pos}爻`);
      expect(section).toHaveTextContent(row.zhi!);
      for (const name of row.shensha) expect(section).toHaveTextContent(name);
    }
  }
  fireEvent.click(screen.getByRole("button", { name: /神煞选项/ }));
  const group = screen.getByRole("group", { name: "扩展神煞" });
  fireEvent.click(within(group).getByRole("checkbox", { name: "启用扩展神煞" }));
  fireEvent.click(within(screen.getByRole("dialog", { name: "神煞选项" })).getByRole("button", { name: "关闭" }));
  expect(screen.queryByRole("region", { name: "扩展神煞 · 月令神煞（逐爻）" })).toBeNull();
});

it("扩展神煞缺失或来自另一月建时提示未取数，不显示旧盘数据", async () => {
  const settings = { shenshaEx: { on: true, set: ["天医"] } };
  const current = computeLiuyaoCase({ ...exParams, liuyaoSettings: settings });
  const other = computeLiuyaoCase({ ...exParams, nongli: { ...exParams.nongli, monthGanZi: "己卯", monthInt: 2 }, liuyaoSettings: settings });
  expect(other.analysis!.shenShaEx).not.toEqual(current.analysis!.shenShaEx);
  const spy = vi.spyOn(computeModule, "computeLiuyaoCase");
  spy.mockReturnValue({ ...current, analysis: { ...current.analysis, shenShaEx: other.analysis!.shenShaEx } });
  const view = render(<LiuYaoNativeBoard chart={inputWith(settings, exParams)} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  expect(screen.getByRole("status", { name: "扩展神煞结果" })).toHaveTextContent("扩展神煞暂无数据，或与当前卦盘不一致");
  expect(screen.queryByRole("region", { name: "扩展神煞 · 月令神煞（逐爻）" })).toBeNull();
  view.unmount();
  spy.mockReturnValue({ ...current, analysis: { ...current.analysis, shenShaEx: null } });
  render(<LiuYaoNativeBoard chart={inputWith(settings, exParams)} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  expect(screen.getByRole("status", { name: "扩展神煞结果" })).toHaveTextContent("扩展神煞暂无数据，或与当前卦盘不一致");
});

it("扩展神煞已启用但选中项为空时不显示空卡片", async () => {
  const settings = { shenshaEx: { on: true, set: [] } };
  render(<LiuYaoNativeBoard chart={inputWith(settings, exParams)} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  for (const tab of ["概览", "装卦", "断诀"]) {
    fireEvent.click(screen.getByRole("tab", { name: tab }));
    expect(screen.queryByRole("region", { name: "扩展神煞 · 月令神煞（逐爻）" })).toBeNull();
    expect(screen.queryByRole("status", { name: "扩展神煞结果" })).toBeNull();
  }
});
