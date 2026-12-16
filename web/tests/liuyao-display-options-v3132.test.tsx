import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";
import { collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";
import { buildGuazhanGt, readGuazhanGtSnapshot } from "../src/ai/original/mantic/guazhanGtSnapshot";
import { buildLiuYaoExportText } from "../src/renderers/liuyao/liuyaoExport";
import { buildLiuYaoSnapshotText } from "../src/renderers/liuyao/liuyaoSnapshotText";

const params = {
  date: "2026-11-06", time: "04:42:19", zone: "+08:00", castMode: "manual" as const,
  lines: "0,0,1,1,0,0", moving: "5",
  nongli: { year: "丙午", monthGanZi: "戊戌", dayGanZi: "甲申", timeGanZi: "丙寅", monthInt: 9, dayInt: 28, time: "丙寅" },
};
const chart = { kind: "guazhan", params };
const snapshot = () => collectMountedAiSnapshots().find(item => item.id === "liuyao.hexagram")?.text || "";
beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); __resetTechniqueSnapshots(); });
afterEach(() => __resetTechniqueSnapshots());

it("余气按月建逐爻显示并与文本及结构化快照同源", async () => {
  const save = vi.fn();
  render(<LiuYaoNativeBoard chart={chart} onSaveParams={save} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "装卦" }));
  const table = screen.getByRole("table", { name: "六爻装卦表" });
  expect(within(table).queryByText("余气强")).toBeNull();
  fireEvent.click(screen.getByLabelText("六爻余气"));
  expect(within(table).getAllByText("余气强")).toHaveLength(2);
  await waitFor(() => {
    expect(snapshot()).toContain("余气强：第3爻申、第5爻申");
    const gt = readGuazhanGtSnapshot();
    if (gt.status !== "ready") throw new Error("结构化结果未就绪");
    const yaos = gt.structuredGT.elements?.yaos as Array<{ pos: number; yuqiStrong: boolean }>;
    expect(yaos.filter(y => y.yuqiStrong).map(y => y.pos)).toEqual([3, 5]);
    expect(JSON.parse(save.mock.lastCall?.[0].options.liuyaoSettings).settings.yuqi).toBe(true);
  });
  fireEvent.click(screen.getByLabelText("六爻余气"));
  expect(within(table).queryByText("余气强")).toBeNull();
  await waitFor(() => expect(snapshot()).not.toContain("余气强："));
});

it("断诀和应期分别控制实际命中及候选，切换不改变卦象", async () => {
  const save = vi.fn();
  render(<LiuYaoNativeBoard chart={chart} onSaveParams={save} />);
  const lines = await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  const before = within(lines).getAllByRole("listitem").map(row => row.getAttribute("aria-label"));
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  expect(screen.getByRole("region", { name: "应期候选" })).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("六爻断诀"));
  expect(screen.getByText("断诀命中已关闭。")).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "应期候选" })).toBeInTheDocument();
  await waitFor(() => {
    const gt = readGuazhanGtSnapshot();
    if (gt.status !== "ready") throw new Error("结构化结果未就绪");
    expect(gt.structuredGT.patterns?.duanJue).toBeNull();
    expect(gt.structuredGT.timeline?.yingqi).toBeTruthy();
  });
  fireEvent.click(screen.getByLabelText("六爻应期"));
  expect(screen.queryByRole("region", { name: "应期候选" })).toBeNull();
  expect(within(lines).getAllByRole("listitem").map(row => row.getAttribute("aria-label"))).toEqual(before);
  await waitFor(() => {
    const saved = JSON.parse(save.mock.lastCall?.[0].options.liuyaoSettings).settings;
    expect(saved).toMatchObject({ doctrine: false, yingqi: false });
    const gt = readGuazhanGtSnapshot();
    if (gt.status !== "ready") throw new Error("结构化结果未就绪");
    expect(gt.structuredGT.timeline?.yingqi).toBeNull();
  });
  fireEvent.click(screen.getByLabelText("六爻断诀"));
  fireEvent.click(screen.getByLabelText("六爻应期"));
  expect(screen.queryByText("断诀命中已关闭。")).toBeNull();
  expect(screen.getByRole("region", { name: "应期候选" })).toBeInTheDocument();
});

it("用神不上卦时应期可为空，已定位用神的盘仍拒绝缺失应期", () => {
  let missing: ReturnType<typeof computeLiuyaoCase> | undefined;
  for (let bits = 0; bits < 64 && !missing; bits++) {
    const lines = Array.from({ length: 6 }, (_, pos) => (bits >> pos) & 1).join(",");
    for (const yongOverride of ["父母", "兄弟", "子孙", "妻财", "官鬼"]) {
      const candidate = computeLiuyaoCase({ ...params, lines, liuyaoSettings: { yongOverride } });
      if (candidate.ok && !candidate.analysis?.yongShen?.located?.yong?.primary && candidate.analysis?.yingqi === null) {
        missing = candidate;
        break;
      }
    }
  }
  expect(missing).toBeDefined();
  const allowed = buildGuazhanGt({ analysis: missing!.analysis, cast: missing!.cast });
  expect(allowed.ok).toBe(true);
  if (allowed.ok) expect(allowed.structuredGT.timeline?.yingqi).toBeNull();
  if (allowed.ok) {
    const yong = allowed.structuredGT.elements?.yongShen as any;
    expect(yong.located.yong.primary).toBeNull();
  }
  const complete = computeLiuyaoCase(params);
  expect(complete.analysis!.yongShen!.located!.yong!.primary).toBeTruthy();
  const broken = buildGuazhanGt({ analysis: { ...complete.analysis, yingqi: null }, cast: complete.cast });
  expect(broken.ok).toBe(false);
  const noLocation = { ...missing!.analysis, yongShen: { ...missing!.analysis!.yongShen, located: {} } };
  expect(buildGuazhanGt({ analysis: noLocation, cast: missing!.cast }).ok).toBe(false);
  const noRelations = { ...missing!.analysis, yaos: missing!.analysis!.yaos!.map((y: any) => ({ ...y, liuqin: undefined })) };
  expect(buildGuazhanGt({ analysis: noRelations, cast: missing!.cast }).ok).toBe(false);
  const forgedAbsent = { ...complete.analysis, yingqi: null, yongShen: { ...complete.analysis!.yongShen, located: {
    ...complete.analysis!.yongShen!.located, yong: { ...complete.analysis!.yongShen!.located!.yong, primary: null, candidates: [] },
  } } };
  expect(buildGuazhanGt({ analysis: forgedAbsent, cast: complete.cast }).ok).toBe(false);
  for (const target of ["世", "应"]) {
    const missingMarker = { ...complete.analysis, yingqi: null,
      yaos: complete.analysis!.yaos!.map((yao: any) => yao.shiYing === target ? { ...yao, shiYing: "" } : yao),
      yongShen: { ...complete.analysis!.yongShen, yong: target, located: {
        ...complete.analysis!.yongShen!.located, yong: { target, primary: null, candidates: [] },
      } },
    };
    expect(buildGuazhanGt({ analysis: missingMarker, cast: complete.cast }).ok).toBe(false);
  }
});

it("事盘恢复余气、断诀和应期设置，导出读取同一次分析", async () => {
  const settings = { yuqi: true, doctrine: false, yingqi: false };
  const saved = JSON.stringify({ version: 1, settings });
  render(<LiuYaoNativeBoard chart={{ ...chart, params: { ...params, options: { liuyaoSettings: saved } } }} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  expect(screen.getByLabelText("六爻余气")).toBeChecked();
  expect(screen.getByLabelText("六爻断诀")).not.toBeChecked();
  expect(screen.getByLabelText("六爻应期")).not.toBeChecked();
  const result = computeLiuyaoCase({ ...params, liuyaoSettings: settings });
  const output = buildLiuYaoExportText({ result: result.analysis, cast: result.cast, nongli: result.nongli, params });
  expect(output.match(/余气强/g)).toHaveLength(2);
  expect(output).toContain("【断诀】\n断诀命中已关闭。");
  expect(output).toContain("【应期】\n暂无数据");
});

it("应期完整展示通行和占类规则、范围、来源与提示", async () => {
  const settings = { askType: "wealth", yongOverride: "世" };
  const saved = JSON.stringify({ version: 1, settings });
  const result = computeLiuyaoCase({ ...params, liuyaoSettings: settings });
  const rules = [...result.analysis!.yingqi!.rules!, ...result.analysis!.yingqi!.byAsk!];
  expect(result.analysis!.yingqi!.byAsk!.length).toBeGreaterThan(0);
  render(<LiuYaoNativeBoard chart={{ ...chart, params: { ...params, options: { liuyaoSettings: saved } } }} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  const panel = screen.getByRole("region", { name: "应期候选" });
  const text = buildLiuYaoSnapshotText({ result: result.analysis, cast: result.cast, nongli: result.nongli, params, settings: result.analysis!.settings });
  for (const rule of rules) {
    expect(panel).toHaveTextContent(rule.rule!);
    expect(panel).toHaveTextContent(rule.source!);
    expect(text).toContain(rule.rule!);
    expect(text).toContain(`[${rule.scope}·${rule.source}]`);
    if (rule.hint) expect(text).toContain(rule.hint);
  }
});
