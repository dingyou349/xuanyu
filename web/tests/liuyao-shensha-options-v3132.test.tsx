import { chooseSelectElementValue } from "./helpers/select";
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";
import { buildGuazhanGt, readGuazhanGtSnapshot } from "../src/ai/original/mantic/guazhanGtSnapshot";
import { readLiuyaoCaseSettings } from "../src/platform/liuyao/caseSettings";

// 合成庚日、寅月的地天泰：乾下三爻有寅，坤上三爻有丑。
const params = {
  date: "2026-10-17", time: "12:00:00", zone: "+08:00",
  castMode: "manual" as const, lines: "1,1,1,0,0,0", moving: "2",
  nongli: { year: "庚子", monthGanZi: "戊寅", dayGanZi: "庚午", timeGanZi: "壬午", monthInt: 1, dayInt: 1, time: "壬午" },
};
const chart = { kind: "guazhan", params };
const settingKey = "horosa.liuyao.settings.v1";
const snapshot = () => collectMountedAiSnapshots().find(item => item.id === "liuyao.hexagram")?.text || "";

beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); __resetTechniqueSnapshots(); });
afterEach(() => __resetTechniqueSnapshots());

it("庚日贵人歌诀切换真实落爻，并保存设置与更新文本快照", async () => {
  const initial = computeLiuyaoCase(params);
  expect(initial.ok).toBe(true);
  expect(initial.analysis!.shenSha!.shaMap!["天乙贵人"]).toEqual(["丑", "未"]);
  const alternative = computeLiuyaoCase({ ...params, liuyaoSettings: { guirenFa: "geng_ma_hu" } });
  expect(alternative.analysis!.shenSha!.shaMap!["天乙贵人"]).toEqual(["寅", "午"]);
  const save = vi.fn();
  render(<LiuYaoNativeBoard chart={chart} onSaveParams={save} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  const table = screen.getByRole("table", { name: "六爻装卦表" });
  const marked = () => {
    const headers = within(table).getAllByRole("columnheader");
    const branch = headers.findIndex(header => header.textContent?.trim() === "纳甲");
    const sha = headers.findIndex(header => header.textContent?.trim() === "神煞");
    expect(branch).toBeGreaterThanOrEqual(0);
    expect(sha).toBeGreaterThanOrEqual(0);
    return within(table).getAllByRole("row").slice(1).map(row => within(row).getAllByRole("cell"))
      .filter(cells => cells[sha].textContent?.includes("天乙贵人")).map(cells => cells[branch].textContent);
  };
  expect(marked().join(" ")).toContain("丑");
  const choice = screen.getByLabelText("六爻贵人歌诀");
  chooseSelectElementValue(choice, "geng_ma_hu");
  expect(marked().join(" ")).toContain("寅");
  expect(marked().join(" ")).not.toContain("丑");
  await waitFor(() => {
    expect(JSON.parse(save.mock.lastCall?.[0].options.liuyaoSettings).settings.guirenFa).toBe("geng_ma_hu");
    expect(snapshot()).toMatch(/2爻.*神煞[^\n]*天乙贵人/);
  });
});

it("基础和扩展神煞可分开选择，结果、快照和事盘使用同一组数据", async () => {
  const save = vi.fn();
  render(<LiuYaoNativeBoard chart={chart} onSaveParams={save} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  fireEvent.click(screen.getByRole("button", { name: /神煞选项/ }));
  const dialog = screen.getByRole("dialog", { name: "神煞选项" });
  const base = within(dialog).getByRole("group", { name: "基础神煞" });
  const extended = within(dialog).getByRole("group", { name: "扩展神煞" });
  expect(within(base).getByRole("checkbox", { name: "天乙贵人" })).toBeChecked();
  const disabledExtra = within(extended).getByRole("checkbox", { name: "天医" });
  expect(disabledExtra).toHaveAttribute("aria-disabled", "true");
  expect(disabledExtra.parentElement?.querySelector('input[type="checkbox"]')).toBeDisabled();
  const disabledValue = disabledExtra.getAttribute("aria-checked");
  fireEvent.click(disabledExtra);
  expect(disabledExtra).toHaveAttribute("aria-checked", disabledValue);
  fireEvent.click(within(extended).getByRole("checkbox", { name: "启用扩展神煞" }));
  fireEvent.click(within(extended).getByRole("button", { name: "清空" }));
  fireEvent.click(within(extended).getByRole("checkbox", { name: "天医" }));
  fireEvent.click(within(dialog).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  const section = screen.getByRole("region", { name: "扩展神煞 · 月令神煞（逐爻）" });
  expect(section).toHaveTextContent("丑");
  expect(section).toHaveTextContent("天医");
  await waitFor(() => {
    const saved = JSON.parse(save.mock.lastCall?.[0].options.liuyaoSettings).settings;
    expect(saved.shenshaEx).toEqual({ on: true, set: ["天医"] });
    expect(snapshot()).toContain("扩展/月令神煞：");
    expect(snapshot()).toMatch(/扩展\/月令神煞：[^\n]*天医/);
    const gt = readGuazhanGtSnapshot();
    if (gt.status !== "ready") throw new Error("结构化结果未就绪");
    expect(JSON.stringify(gt.structuredGT.elements?.shenShaEx)).toContain("天医");
  });
  fireEvent.click(screen.getByRole("button", { name: /神煞选项/ }));
  const again = screen.getByRole("group", { name: "扩展神煞" });
  fireEvent.click(within(again).getByRole("checkbox", { name: "启用扩展神煞" }));
  expect(screen.queryByRole("region", { name: "扩展神煞 · 月令神煞（逐爻）" })).not.toBeInTheDocument();
  await waitFor(() => expect(snapshot()).not.toContain("扩展/月令神煞："));
});

it("从事盘逐项调整神煞时，仅将这一次增减叠加到本机记忆", async () => {
  localStorage.setItem(settingKey, JSON.stringify({ school: "default", shensha: { on: true, set: ["天乙贵人", "禄神"], base: "day" }, shenshaEx: { on: true, set: ["天医", "天喜(季)"] } }));
  const stored = JSON.stringify({ version: 1, settings: { school: "default", shensha: { on: true, set: ["天乙贵人"], base: "day" }, shenshaEx: { on: true, set: ["天医"] } } });
  const save = vi.fn();
  render(<LiuYaoNativeBoard chart={{ ...chart, params: { ...params, options: { liuyaoSettings: stored } } }} onSaveParams={save} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  fireEvent.click(screen.getByRole("button", { name: /神煞选项/ }));
  const dialog = screen.getByRole("dialog", { name: "神煞选项" });
  const base = within(dialog).getByRole("group", { name: "基础神煞" });
  const extended = within(dialog).getByRole("group", { name: "扩展神煞" });
  fireEvent.click(within(base).getByRole("checkbox", { name: "天乙贵人" }));
  fireEvent.click(within(extended).getByRole("checkbox", { name: "天医" }));
  await waitFor(() => {
    const remembered = JSON.parse(localStorage.getItem(settingKey)!);
    expect(remembered.shensha.set).toEqual(["禄神"]);
    expect(remembered.shenshaEx.set).toEqual(["天喜(季)"]);
    const saved = JSON.parse(save.mock.lastCall?.[0].options.liuyaoSettings).settings;
    expect(saved.shensha.set).toEqual([]);
    expect(saved.shenshaEx.set).toEqual([]);
  });
});


it("日／年起例及基础选择影响真实逐爻，清空和恢复默认正确生效", async () => {
  const input = { ...params, nongli: { ...params.nongli, year: "甲子", dayGanZi: "庚午" } };
  const onSaveParams = vi.fn();
  render(<LiuYaoNativeBoard chart={{ ...chart, params: input }} onSaveParams={onSaveParams} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  fireEvent.click(screen.getByRole("button", { name: /神煞选项/ }));
  const base = screen.getByRole("group", { name: "基础神煞" });
  const start = within(base).getByLabelText("神煞起例");
  chooseSelectElementValue(start, "year");
  await waitFor(() => expect(JSON.parse(onSaveParams.mock.lastCall?.[0].options.liuyaoSettings).settings.shensha.base).toBe("year"));
  fireEvent.click(within(base).getByRole("button", { name: "清空" }));
  expect(within(base).getByRole("checkbox", { name: "天乙贵人" })).not.toBeChecked();
  await waitFor(() => expect(JSON.parse(onSaveParams.mock.lastCall?.[0].options.liuyaoSettings).settings.shensha.set).toEqual([]));
  fireEvent.click(within(base).getByRole("button", { name: "恢复默认" }));
  expect(within(base).getByRole("checkbox", { name: "天乙贵人" })).toBeChecked();
  expect(within(base).getByRole("checkbox", { name: "文昌" })).not.toBeChecked();
  fireEvent.click(within(screen.getByRole("dialog", { name: "神煞选项" })).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  const expected = computeLiuyaoCase({ ...input, liuyaoSettings: { shensha: { on: true, base: "year" } } });
  const table = screen.getByRole("table", { name: "六爻装卦表" });
  const expectShenShaRows = () => {
    const headers = within(table).getAllByRole("columnheader");
    const index = headers.findIndex(header => header.textContent?.trim() === "神煞");
    expect(index).toBeGreaterThanOrEqual(0);
    for (const item of expected.analysis!.shenSha!.perYao!) {
      const row = within(table).getByRole("row", { name: `第${item.pos}爻` });
      const cell = within(row).getAllByRole("cell")[index];
      for (const name of item.shensha.slice(0, 4)) expect(cell).toHaveTextContent(name);
    }
  };
  expectShenShaRows();
  fireEvent.click(screen.getByRole("checkbox", { name: "六爻旺衰列" }));
  expectShenShaRows();
});

it("扩展设置缺逐爻真值时拒绝写侧车，未来事盘值保留为无效数据", () => {
  const result = computeLiuyaoCase({ ...params, liuyaoSettings: { shenshaEx: { on: true, set: ["天医"] } } });
  expect(result.ok).toBe(true);
  const built = buildGuazhanGt({ analysis: result.analysis, cast: result.cast });
  expect(built.ok).toBe(true);
  if (built.ok) expect(built.structuredGT.elements?.shenShaEx).toEqual({ perYao: result.analysis!.shenShaEx!.perYao });
  const incomplete = { ...result.analysis, shenShaEx: null };
  expect(buildGuazhanGt({ analysis: incomplete, cast: result.cast })).toEqual({ ok: false, reason: "扩展神煞已启用但引擎未产出逐爻神煞" });
  for (const settings of [
    { guirenFa: "future" }, { shensha: { on: true, base: "future" } },
    { shensha: { on: true, set: ["未来基础神煞"] } }, { shenshaEx: { on: true, set: ["未来扩展神煞"] } },
  ]) {
    const raw = JSON.stringify({ version: 1, settings });
    expect(readLiuyaoCaseSettings(raw)).toEqual({ status: "invalid", raw });
  }
});

it("切换事盘时神煞弹窗关闭，返回不会沿用旧弹窗", async () => {
  const { rerender } = render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  fireEvent.click(screen.getByRole("button", { name: /神煞选项/ }));
  expect(screen.getByRole("dialog", { name: "神煞选项" })).toBeInTheDocument();
  rerender(<LiuYaoNativeBoard chart={{ ...chart, params: { ...params, lines: "1,1,1,1,1,1" } }} />);
  await screen.findByRole("list", { name: "本卦六爻 乾为天" });
  expect(screen.queryByRole("dialog", { name: "神煞选项" })).not.toBeInTheDocument();
  rerender(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  expect(screen.queryByRole("dialog", { name: "神煞选项" })).not.toBeInTheDocument();
});


it("父工作台回传用户编辑时弹窗保持打开，事盘和本机记忆各自按增量更新", async () => {
  localStorage.setItem(settingKey, JSON.stringify({ school: "default", shenshaEx: { on: false, set: ["天喜(季)"] } }));
  const saved = JSON.stringify({ version: 1, settings: { school: "default", shenshaEx: { on: false, set: ["天医"] } } });
  let latest: any;
  function Workspace() {
    const [value, setValue] = React.useState({ ...chart, params: { ...params, options: { liuyaoSettings: saved } } });
    return <LiuYaoNativeBoard chart={value} onWorkspaceChange={next => { latest = next; setValue(previous => ({ ...previous, params: next })); }} />;
  }
  render(<Workspace />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  fireEvent.click(screen.getByRole("button", { name: /神煞选项/ }));
  let group = screen.getByRole("group", { name: "扩展神煞" });
  fireEvent.click(within(group).getByRole("checkbox", { name: "启用扩展神煞" }));
  expect(screen.getByRole("dialog", { name: "神煞选项" })).toBeInTheDocument();
  group = screen.getByRole("group", { name: "扩展神煞" });
  fireEvent.click(within(group).getByRole("checkbox", { name: "天医" }));
  expect(screen.getByRole("dialog", { name: "神煞选项" })).toBeInTheDocument();
  expect(JSON.parse(latest.options.liuyaoSettings).settings.shenshaEx).toEqual({ on: true, set: [] });
  expect(JSON.parse(localStorage.getItem(settingKey)!).shenshaEx).toEqual({ on: true, set: ["天喜(季)"] });
});

it("外部恢复之前的参数时按新事盘加载，即使内容与一次旧的回传相同", async () => {
  let firstEdit: any;
  let restore: (() => void) | undefined;
  function Workspace() {
    const [value, setValue] = React.useState(chart);
    restore = () => setValue(previous => ({ ...previous, params: structuredClone(firstEdit) }));
    return <LiuYaoNativeBoard chart={value} onWorkspaceChange={next => {
      if (!firstEdit) firstEdit = next;
      setValue(previous => ({ ...previous, params: next }));
    }} />;
  }
  render(<Workspace />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  fireEvent.click(screen.getByRole("button", { name: /神煞选项/ }));
  const base = screen.getByRole("group", { name: "基础神煞" });
  fireEvent.click(within(base).getByRole("checkbox", { name: "天乙贵人" }));
  fireEvent.click(within(base).getByRole("checkbox", { name: "禄神" }));
  expect(within(base).getByRole("checkbox", { name: "禄神" })).not.toBeChecked();
  act(() => restore?.());
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "神煞选项" })).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: /神煞选项/ }));
  const restored = screen.getByRole("group", { name: "基础神煞" });
  expect(within(restored).getByRole("checkbox", { name: "天乙贵人" })).not.toBeChecked();
  expect(within(restored).getByRole("checkbox", { name: "禄神" })).toBeChecked();
});

it("父组件复制当前等值参数重渲染时保留当前弹窗", async () => {
  const { rerender } = render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 地天泰" });
  fireEvent.click(screen.getByRole("button", { name: /神煞选项/ }));
  rerender(<LiuYaoNativeBoard chart={{ ...chart, params: structuredClone(params) }} />);
  expect(screen.getByRole("dialog", { name: "神煞选项" })).toBeInTheDocument();
});
