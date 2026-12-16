import { chooseSelectValue, chooseSelectElementValue } from "./helpers/select";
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
import { readLiuyaoCaseSettings } from "../src/platform/liuyao/caseSettings";
import { buildLiuYaoSnapshotText } from "../src/renderers/liuyao/liuyaoSnapshotText";
import { buildGuazhanGt, readGuazhanGtSnapshot } from "../src/ai/original/mantic/guazhanGtSnapshot";
import { collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";
import { readTianshi } from "../src/platform/liuyao/tianshiResult";
import { LiuYaoTianshi } from "../src/renderers/liuyao/LiuYaoTianshi";

// 3.13.2 参考端：雷山小过，五爻动，甲申日、戊戌月；四家命中，保留相互冲突的晴雨。
const params = {
  date: "2026-11-06", time: "04:42:19", zone: "+08:00", castMode: "manual" as const,
  lines: "0,0,1,1,0,0", moving: "5",
  nongli: { year: "丙午", monthGanZi: "戊戌", dayGanZi: "甲申", timeGanZi: "丙寅", monthInt: 9, dayInt: 28, time: "丙寅" },
};
const chart = { kind: "guazhan", params };
const snapshot = () => collectMountedAiSnapshots().find(item => item.id === "liuyao.hexagram")?.text || "";
beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); __resetTechniqueSnapshots(); });
afterEach(() => __resetTechniqueSnapshots());

it("天时占法切换展示真实各家依据并同步快照和事盘，不改变本卦", async () => {
  const onSaveParams = vi.fn();
  render(<LiuYaoNativeBoard chart={chart} onSaveParams={onSaveParams} />);
  const lines = await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  const before = within(lines).getAllByRole("listitem").map(row => row.getAttribute("aria-label"));
  fireEvent.click(screen.getByRole("tab", { name: "占类" }));
  expect(screen.queryByRole("region", { name: "占天时晴雨·古法分列" })).not.toBeInTheDocument();
  const select = screen.getByLabelText("六爻天时占法");
  expect(select).toHaveAttribute("data-value", "fumu");
  chooseSelectElementValue(select, "ancient");
  const section = screen.getByRole("region", { name: "占天时晴雨·古法分列" });
  expect(section).toHaveTextContent("4 家命中");
  expect(section).toHaveTextContent("各家自成体系、彼此多有冲突");
  expect(section).toHaveTextContent("《孙膑歌诀》1 条");
  expect(section).toHaveTextContent("世从火出乌轮灿");
  expect(section).toHaveTextContent("《天玄赋》4 条");
  expect(section).toHaveTextContent("占雨·5爻旺 → 滂沱大雨");
  expect(section).toHaveTextContent("占晴·5爻旺 → 大明中照");
  expect(section).toHaveTextContent("《洞林秘诀》2 条");
  expect(section).toHaveTextContent("《海底眼》6 条");
  expect(section).toHaveTextContent("仅 5 爻独发,变卦外卦 兑");
  expect(section).toHaveTextContent("未采:鬼谷辨爻法(爻位表)");
  expect(within(lines).getAllByRole("listitem").map(row => row.getAttribute("aria-label"))).toEqual(before);
  await waitFor(() => {
    const saved = onSaveParams.mock.lastCall?.[0];
    expect(JSON.parse(saved.options.liuyaoSettings).settings.tianshiSchool).toBe("ancient");
    expect(JSON.parse(saved.options.liuyaoFrozenCast)).toMatchObject({ lines: [0, 0, 1, 1, 0, 0], moving: [5] });
    expect(JSON.parse(localStorage.getItem("horosa.liuyao.settings.v1")!).tianshiSchool).toBe("ancient");
    expect(snapshot()).toContain("天时·古法分列(4 家;各家自成体系、彼此有冲突,不可合成单一结论)");
    expect(snapshot()).toContain("天时·天玄赋：占雨·5爻旺 → 滂沱大雨(5爻动)");
    expect(snapshot()).toContain("天时·天玄赋：占晴·5爻旺 → 大明中照(5爻动)");
    expect(snapshot()).toContain("天时·未采:鬼谷辨爻法(爻位表)");
    const gt = readGuazhanGtSnapshot();
    if (gt.status !== "ready") throw new Error("结构化结果未就绪");
    expect(gt.structuredGT.patterns?.tianshi).toMatchObject({ houses: [
      { source: "孙膑歌诀" }, { source: "天玄赋" }, { source: "洞林秘诀" }, { source: "海底眼" },
    ] });
  });
  chooseSelectElementValue(select, "fumu");
  expect(screen.queryByRole("region", { name: "占天时晴雨·古法分列" })).not.toBeInTheDocument();
  await waitFor(() => {
    expect(snapshot()).not.toContain("天时·古法分列");
    const gt = readGuazhanGtSnapshot();
    if (gt.status !== "ready") throw new Error("结构化结果未就绪");
    expect(gt.structuredGT.patterns?.tianshi).toBeNull();
  });
});

it("断易天机预设与事盘恢复天时口径，未知口径拒绝保存", async () => {
  expect(readLiuyaoCaseSettings({ version: 1, settings: { tianshiSchool: "unknown" } }).status).toBe("invalid");
  const saved = JSON.stringify({ version: 1, settings: { school: "default", tianshiSchool: "ancient" } });
  const onSaveParams = vi.fn();
  render(<LiuYaoNativeBoard chart={{ ...chart, params: { ...params, options: { liuyaoSettings: saved } } }} onSaveParams={onSaveParams} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  expect(screen.getByLabelText("六爻天时占法")).toHaveAttribute("data-value", "ancient");
  expect(localStorage.getItem("horosa.liuyao.settings.v1")).toBeNull();
  chooseSelectValue("六爻天时占法", "fumu");
  await waitFor(() => expect(JSON.parse(onSaveParams.mock.lastCall?.[0].options.liuyaoSettings).settings.tianshiSchool).toBe("fumu"));
  chooseSelectValue("六爻流派预设", "tianji");
  expect(screen.getByLabelText("六爻天时占法")).toHaveAttribute("data-value", "ancient");
});

it("古法结果缺项或混入其他盘时，页面和快照不能使用旧数据", () => {
  const current = computeLiuyaoCase({ ...params, liuyaoSettings: { tianshiSchool: "ancient" } });
  const other = computeLiuyaoCase({ ...params, lines: "1,1,1,0,0,0", moving: "2", liuyaoSettings: { tianshiSchool: "ancient" } });
  expect(current.ok && other.ok).toBe(true);
  const broken = [
    { ...current.analysis, tianshi: null },
    { ...current.analysis, tianshi: { ...current.analysis!.tianshi, houses: [{ source: "天玄赋", hits: [{ rule: "缺失依据" }] }] } },
    { ...current.analysis, tianshi: other.analysis!.tianshi },
    { ...current.analysis, liuShen: [null] },
    { ...current.analysis, liuShen: null },
  ];
  for (const analysis of broken) {
    expect(buildLiuYaoSnapshotText({ result: analysis, cast: current.cast, nongli: current.nongli, settings: analysis.settings })).toBe("");
    const gt = buildGuazhanGt({ analysis, cast: current.cast, settings: analysis.settings });
    expect(gt.ok).toBe(false);
    if (!gt.ok) expect(gt.reason).toContain("天时");
  }
});

it("六十四卦与不同动爻、六神及卦身开关可按同盘复核", () => {
  for (let bits = 0; bits < 64; bits++) {
    const lines = Array.from({ length: 6 }, (_, pos) => (bits >> pos) & 1).join(",");
    for (const [moving, sixGods, guashen] of [["", true, true], ["1", false, false], ["6", true, false], ["2,5", false, true]] as const) {
      const result = computeLiuyaoCase({ ...params, lines, moving, liuyaoSettings: { tianshiSchool: "ancient", sixGods, guashen } });
      expect(result.ok, `卦线 ${lines} 动爻 ${moving}`).toBe(true);
      expect(readTianshi(result.analysis).status, `卦线 ${lines} 动爻 ${moving}`).toBe("valid");
    }
  }
});

it("古法条目损坏时提示，通行口径忽略残留古法数据", () => {
  const computed = computeLiuyaoCase({ ...params, liuyaoSettings: { tianshiSchool: "ancient" } });
  const broken = { ...computed.analysis, tianshi: null };
  const { rerender } = render(<LiuYaoTianshi analysis={broken} />);
  expect(screen.getByRole("status")).toHaveTextContent("天时古法结果暂无数据，或与当前卦盘不一致");
  rerender(<LiuYaoTianshi analysis={{ ...computed.analysis, settings: { ...computed.analysis!.settings, tianshiSchool: "fumu" } }} />);
  expect(screen.queryByRole("region", { name: "占天时晴雨·古法分列" })).not.toBeInTheDocument();
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("文本摘要每家至多三条、总计至多十二条，侧车保留完整各家结果", () => {
  let found: ReturnType<typeof computeLiuyaoCase> | undefined;
  for (let bits = 0; bits < 64; bits++) {
    const lines = Array.from({ length: 6 }, (_, pos) => (bits >> pos) & 1).join(",");
    const candidate = computeLiuyaoCase({ ...params, lines, moving: "1,2,3,4,5,6", liuyaoSettings: { tianshiSchool: "ancient" } });
    const houses = (candidate.analysis?.tianshi?.houses || []) as Array<{ source: string; hits: unknown[] }>;
    if (houses.reduce((n: number, h: { hits: unknown[] }) => n + Math.min(h.hits.length, 3), 0) > 12) { found = candidate; break; }
  }
  expect(found).toBeDefined();
  const analysis = found!.analysis!;
  const text = buildLiuYaoSnapshotText({ result: analysis, cast: found!.cast, nongli: found!.nongli, settings: analysis.settings });
  const entries = text.split("\n").filter(line => /^天时·[^古未]/.test(line));
  expect(entries).toHaveLength(12);
  for (const house of (analysis.tianshi as { houses: Array<{ source: string }> }).houses) {
    expect(entries.filter(line => line.startsWith(`天时·${house.source}：`)).length).toBeLessThanOrEqual(3);
  }
  const gt = buildGuazhanGt({ analysis, cast: found!.cast });
  expect(gt.ok).toBe(true);
  if (gt.ok) expect(gt.structuredGT.patterns?.tianshi).toEqual(analysis.tianshi);
});
