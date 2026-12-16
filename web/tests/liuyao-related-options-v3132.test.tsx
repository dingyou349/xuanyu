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
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";
import * as computeModule from "../src/platform/liuyao/compute";
import { collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";
import { readGuazhanGtSnapshot } from "../src/ai/original/mantic/guazhanGtSnapshot";
import { hasCompleteRelatedData } from "../src/renderers/liuyao/liuyaoRelatedData";
import { buildLiuYaoSnapshotText } from "../src/renderers/liuyao/liuyaoSnapshotText";

const params = {
  date: "2026-11-06", time: "04:42:19", zone: "+08:00", castMode: "manual" as const,
  lines: "0,0,1,1,0,0", moving: "5",
  nongli: { year: "丙午", monthGanZi: "戊戌", dayGanZi: "甲申", timeGanZi: "丙寅", monthInt: 9, dayInt: 28, time: "丙寅" },
};
const chart = { kind: "guazhan", params };
const names = ["之卦", "互卦", "伏神", "综卦", "错卦"];
const table = (name: string) => screen.getByRole("table", { name: `${name}装卦表` });
const row = (name: string, pos: number) => within(table(name)).getByRole("row", { name: `第${pos}爻` });
const snapshot = () => collectMountedAiSnapshots().find(item => item.id === "liuyao.hexagram")?.text || "";
const positions = (name: string) => within(table(name)).getAllByRole("row").slice(1).map(item => item.getAttribute("aria-label"));
beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); __resetTechniqueSnapshots(); });
afterEach(() => { vi.restoreAllMocks(); __resetTechniqueSnapshots(); });

it("动卦显示五张真实关联卦表，逐爻数据与参考端一致", async () => {
  const computed = computeLiuyaoCase(params);
  render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  const primary = screen.getByRole("table", { name: "六爻装卦表" });
  expect(within(primary).getByRole("columnheader", { name: "动→变" })).toBeInTheDocument();
  expect(within(primary).getByRole("row", { name: "第5爻" })).toHaveTextContent("酉金兄弟");
  expect(within(primary).getByRole("row", { name: "第5爻" })).toHaveTextContent("进神");
  for (const name of names) expect(positions(name)).toEqual([6, 5, 4, 3, 2, 1].map(n => `第${n}爻`));
  const keys = ["bian", "hu", "fu", "zong", "cuo"] as const;
  for (let i = 0; i < names.length; i++) {
    const data = computed.analysis!.related![keys[i]]!;
    expect(table(names[i]).closest("section")).toHaveTextContent(data.name!);
    for (const yao of data.yaos!) {
      const actual = row(names[i], yao.pos);
      expect(actual).toHaveTextContent(yao.zhi!);
      expect(actual).toHaveTextContent(yao.wuxing!);
      expect(actual).toHaveTextContent(yao.liuqin!);
      expect(actual).toHaveTextContent(data.gans![yao.pos - 1]);
      const marks = data.riYue!.perYao.find((entry: any) => entry.pos === yao.pos)!;
      for (const tag of [...marks.day!.tags, ...marks.month!.tags]) expect(actual).toHaveTextContent(tag.t);
    }
  }
  // 参考端同一小过卦：之卦第五爻为丁酉金兄弟，神煞桃花。
  expect(row("之卦", 5)).toHaveTextContent("丁酉");
  expect(row("之卦", 5)).toHaveTextContent("兄弟");
  expect(row("之卦", 5)).toHaveTextContent("桃花");
});

it("关联卦选择控制表和文本快照，原始结构化结果仍可回放", async () => {
  const save = vi.fn();
  render(<LiuYaoNativeBoard chart={chart} onSaveParams={save} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  for (const name of names) expect(screen.getByLabelText(`六爻关联${name}`)).toBeChecked();
  fireEvent.click(screen.getByLabelText("六爻关联互卦").closest("label")!);
  expect(screen.queryByRole("table", { name: "互卦装卦表" })).toBeNull();
  expect(screen.getByTestId("liuyao-hex-hu")).toBeVisible();
  await waitFor(() => {
    expect(snapshot()).not.toContain("互卦逐爻（初→上）");
    expect(snapshot()).toContain("综卦逐爻（初→上）");
    const gt = readGuazhanGtSnapshot();
    if (gt.status !== "ready") throw new Error("结构化结果未就绪");
    expect((gt.structuredGT.elements?.related as any).hu.yaos).toHaveLength(6);
    expect(JSON.parse(save.mock.lastCall?.[0].options.liuyaoSettings).settings.relatedCards).toEqual(["bian", "fu", "zong", "cuo"]);
  });
  fireEvent.click(screen.getByLabelText("六爻关联互卦"));
  await waitFor(() => expect(JSON.parse(save.mock.lastCall?.[0].options.liuyaoSettings).settings.relatedCards).toBeNull());
  expect(table("互卦")).toBeInTheDocument();
});

it("之卦简显只保留非动爻的爻象与地支，仅装变爻和静卦禁用之卦选项", async () => {
  const view = render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  const nonmoving = row("之卦", 6);
  expect(nonmoving).toHaveTextContent("丁未");
  expect(nonmoving).toHaveTextContent("父母");
  fireEvent.click(screen.getByLabelText("六爻之卦简显"));
  expect(row("之卦", 6)).toHaveTextContent("未");
  expect(row("之卦", 6)).not.toHaveTextContent("丁未");
  expect(row("之卦", 6)).not.toHaveTextContent("父母");
  expect(row("之卦", 5)).toHaveTextContent("丁酉");
  expect(row("之卦", 5)).toHaveTextContent("兄弟");
  chooseSelectValue("六爻变卦装法", "movingOnly");
  expect(screen.queryByRole("table", { name: "之卦装卦表" })).toBeNull();
  expect(screen.getByTestId("liuyao-hex-bian")).toBeVisible();
  expect(screen.getByLabelText("六爻之卦简显")).toHaveAttribute("aria-disabled", "true");
  expect(screen.getByLabelText("六爻关联之卦")).toHaveAttribute("aria-disabled", "true");
  const disabledState = screen.getByLabelText("六爻之卦简显").getAttribute("aria-checked");
  fireEvent.click(screen.getByLabelText("六爻之卦简显"));
  expect(screen.getByLabelText("六爻之卦简显")).toHaveAttribute("aria-checked", disabledState);
  expect(table("互卦")).toBeInTheDocument();
  view.unmount();
  localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true);
  render(<LiuYaoNativeBoard chart={{ ...chart, params: { ...params, moving: "" } }} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  expect(screen.queryByRole("table", { name: "之卦装卦表" })).toBeNull();
  expect(screen.getByLabelText("六爻关联之卦")).toHaveAttribute("aria-disabled", "true");
  expect(screen.getByLabelText("六爻之卦简显")).toHaveAttribute("aria-disabled", "true");
});

it("事盘单项选择仅增量写入本机记忆，恢复、流派切换和表格选项保持一致", async () => {
  localStorage.setItem("horosa.liuyao.settings.v1", JSON.stringify({ school: "default", relatedCards: ["bian", "cuo"] }));
  const stored = JSON.stringify({ version: 1, settings: { relatedCards: ["bian", "hu"], bianguaSimplify: true } });
  const save = vi.fn();
  const view = render(<LiuYaoNativeBoard chart={{ ...chart, params: { ...params, options: { liuyaoSettings: stored } } }} onSaveParams={save} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByLabelText("六爻关联伏神"));
  await waitFor(() => {
    expect(JSON.parse(save.mock.lastCall?.[0].options.liuyaoSettings).settings.relatedCards).toEqual(["bian", "hu", "fu"]);
    expect(JSON.parse(localStorage.getItem("horosa.liuyao.settings.v1")!).relatedCards).toEqual(["bian", "fu", "cuo"]);
  });
  chooseSelectValue("六爻流派预设", "zengshan");
  expect(screen.getByLabelText("六爻关联伏神")).toBeChecked();
  expect(screen.getByLabelText("六爻关联错卦")).not.toBeChecked();
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  chooseSelectValue("六爻书写方向", "topDown");
  fireEvent.click(screen.getByLabelText("六爻旺衰列"));
  fireEvent.click(screen.getByLabelText("六爻悬停提示"));
  expect(positions("互卦")).toEqual([1, 2, 3, 4, 5, 6].map(n => `第${n}爻`));
  expect(within(table("互卦")).queryByRole("columnheader", { name: "旺衰" })).toBeNull();
  expect(within(table("互卦")).queryByTitle(/^藏干 /)).toBeNull();
  const saved = JSON.parse(save.mock.lastCall?.[0].options.liuyaoSettings);
  view.unmount();
  render(<LiuYaoNativeBoard chart={{ ...chart, params: { ...params, options: { liuyaoSettings: JSON.stringify(saved) } } }} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  expect(table("伏神")).toBeInTheDocument();
  expect(screen.queryByRole("table", { name: "错卦装卦表" })).toBeNull();
  expect(positions("互卦")).toEqual([1, 2, 3, 4, 5, 6].map(n => `第${n}爻`));
  expect(readLiuyaoCaseSettings({ relatedCards: ["future"] }).status).toBe("invalid");
  expect(readLiuyaoCaseSettings({ biangua: "future" }).status).toBe("invalid");
});

it("六神和神煞列随开关同时作用于本卦与关联卦，空选择不显示关联表", async () => {
  render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  const primary = screen.getByRole("table", { name: "六爻装卦表" });
  for (const current of [primary, ...names.map(table)]) {
    expect(within(current).getByRole("columnheader", { name: "六神" })).toBeInTheDocument();
    expect(within(current).getByRole("columnheader", { name: "神煞" })).toBeInTheDocument();
  }
  fireEvent.click(screen.getByLabelText("六爻显示六神"));
  fireEvent.click(screen.getByLabelText("六爻启用神煞"));
  for (const current of [primary, ...names.map(table)]) {
    expect(within(current).queryByRole("columnheader", { name: "六神" })).toBeNull();
    expect(within(current).queryByRole("columnheader", { name: "神煞" })).toBeNull();
  }
  for (const name of names) fireEvent.click(screen.getByLabelText(`六爻关联${name}`));
  for (const name of names) expect(screen.queryByRole("table", { name: `${name}装卦表` })).toBeNull();
  expect(JSON.parse(localStorage.getItem("horosa.liuyao.settings.v1")!).relatedCards).toEqual([]);
});

it("缺失或重复逐爻数据时拒绝显示完整关联卦表", async () => {
  const computed = computeLiuyaoCase(params);
  const hu = computed.analysis!.related!.hu!;
  expect(hasCompleteRelatedData(hu, computed.analysis!.settings)).toBe(true);
  expect(hasCompleteRelatedData({ ...hu, yaos: [...hu.yaos!.slice(0, 5), hu.yaos![0]] }, computed.analysis!.settings)).toBe(false);
  const sparse = [...hu.gans!]; delete sparse[2];
  expect(hasCompleteRelatedData({ ...hu, gans: sparse }, computed.analysis!.settings)).toBe(false);
  expect(hasCompleteRelatedData({ ...hu, riYue: { perYao: [] } }, computed.analysis!.settings)).toBe(false);
  vi.spyOn(computeModule, "computeLiuyaoCase").mockReturnValue({
    ...computed, analysis: { ...computed.analysis, related: { ...computed.analysis!.related, hu: { ...hu, yaos: [] } } },
  });
  render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  expect(within(screen.getByRole("region", { name: "互卦关联卦" })).getByRole("status")).toHaveTextContent("互卦逐爻数据不完整，未显示。");
  expect(screen.queryByRole("table", { name: "互卦装卦表" })).toBeNull();
  expect(table("综卦")).toBeInTheDocument();
});

it("显式全选覆盖旧计算结果的子集，未提供设置时仍读取结果中的选择", () => {
  const computed = computeLiuyaoCase(params);
  const stale = { ...computed.analysis, settings: { ...computed.analysis!.settings, relatedCards: ["bian"] } };
  const input = { result: stale, cast: computed.cast, nongli: computed.nongli, params };
  expect(buildLiuYaoSnapshotText({ ...input, settings: { ...stale.settings, relatedCards: null } })).toContain("互卦逐爻（初→上）");
  expect(buildLiuYaoSnapshotText({ ...input, settings: {} })).not.toContain("互卦逐爻（初→上）");
  expect(readLiuyaoCaseSettings({ relatedCards: ["bian", , "hu"] }).status).toBe("invalid");
});

it("缺少宫位元数据时不向用户显示 undefined", async () => {
  const computed = computeLiuyaoCase(params);
  vi.spyOn(computeModule, "computeLiuyaoCase").mockReturnValue({
    ...computed,
    analysis: { ...computed.analysis, related: { ...computed.analysis!.related,
      hu: { ...computed.analysis!.related!.hu, palaceType: { palace: "坎" } },
    } },
  });
  render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  const section = screen.getByRole("region", { name: "互卦关联卦" });
  expect(within(section).getByRole("table", { name: "互卦装卦表" })).toBeInTheDocument();
  expect(section).not.toHaveTextContent("undefined");
});

it("六十四卦的静卦和动卦关联结果均通过完整性校验", () => {
  for (let bits = 0; bits < 64; bits++) {
    const lines = Array.from({ length: 6 }, (_, pos) => (bits >> pos) & 1);
    for (const moving of ["", "5"]) {
      const computed = computeLiuyaoCase({ ...params, lines, moving });
      expect(computed.ok, `卦 ${bits}，动爻 ${moving || "无"}`).toBe(true);
      const keys = moving ? (["bian", "hu", "fu", "zong", "cuo"] as const) : (["hu", "fu", "zong", "cuo"] as const);
      for (const key of keys) {
        expect(hasCompleteRelatedData(computed.analysis!.related![key], computed.analysis!.settings),
          `卦 ${bits}，动爻 ${moving || "无"}，${key}`).toBe(true);
      }
    }
  }
});
