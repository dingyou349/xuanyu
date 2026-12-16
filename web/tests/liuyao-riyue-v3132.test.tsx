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
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";
import * as computeModule from "../src/platform/liuyao/compute";
import { buildGuazhanGt, readGuazhanGtSnapshot } from "../src/ai/original/mantic/guazhanGtSnapshot";
import { collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";
import { buildLiuYaoSnapshotText } from "../src/renderers/liuyao/liuyaoSnapshotText";
import { buildLiuYaoExportText } from "../src/renderers/liuyao/liuyaoExport";
import { readRiYue } from "../src/platform/liuyao/riYueResult";
import { riYueYinDong } from "../src/platform/liuyao/liuyaoDuanJue.js";

// 参考端雷山小过五爻动，丙午年、戊戌月、甲申日。
const params = {
  date: "2026-11-06", time: "04:42:19", zone: "+08:00", castMode: "manual" as const,
  lines: "0,0,1,1,0,0", moving: "5",
  nongli: { year: "丙午", monthGanZi: "戊戌", dayGanZi: "甲申", timeGanZi: "丙寅", monthInt: 9, dayInt: 28, time: "丙寅" },
};
const chart = { kind: "guazhan", params };
const snapshot = () => collectMountedAiSnapshots().find(item => item.id === "liuyao.hexagram")?.text || "";
beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); __resetTechniqueSnapshots(); });
afterEach(() => { vi.restoreAllMocks(); __resetTechniqueSnapshots(); });

it("三层环境、日辰纳音和逐爻日月引动在概览与断诀同源", async () => {
  render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  const overview = screen.getByRole("region", { name: "日辰月建逐爻引动" });
  expect(overview).toHaveTextContent("日辰甲申");
  expect(overview).toHaveTextContent("月建戊戌");
  const rows = within(overview).getAllByRole("listitem");
  expect(rows).toHaveLength(6);
  expect(rows[0]).toHaveTextContent("上爻 庚戌 父母");
  expect(rows[0]).toHaveTextContent("日辰 泄气");
  expect(rows[0]).toHaveTextContent("月建 临月建 比和");
  expect(rows[0]).toHaveTextContent("月建临爻(力极旺)");
  expect(rows[2]).toHaveTextContent("四爻 庚午 官鬼");
  expect(rows[2]).toHaveTextContent("日辰 不生不克(平)");
  expect(rows[2]).toHaveTextContent("月建 泄气 入月墓");
  const overviewText = overview.textContent;
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  expect(screen.getByRole("region", { name: "日辰月建逐爻引动" }).textContent).toBe(overviewText);
  const opening = screen.getByRole("region", { name: "开局信息（三层环境）" });
  expect(opening).toHaveTextContent("太岁 一年之主 午 岁破 子");
  expect(opening).toHaveTextContent("月建 一月司令 戌 月破 辰");
  expect(opening).toHaveTextContent("日建 一日之君 申 日破 寅");
  expect(opening).toHaveTextContent("日辰纳音 泉中水(水)");
  await waitFor(() => {
    expect(snapshot()).toContain("三层环境：太岁午(岁破子)");
    expect(snapshot()).toContain("日辰纳音：泉中水(水)");
    expect(snapshot()).toContain("第6爻庚戌父母[日:泄气·月:临月建比和]");
    const gt = readGuazhanGtSnapshot();
    if (gt.status !== "ready") throw new Error("结构化结果未就绪");
    expect(gt.structuredGT.keyFactors?.env).toMatchObject({ taiSui: "午", suiPo: "子", yueJian: "戌", yuePo: "辰", riZhi: "申", riPo: "寅" });
    expect(gt.structuredGT.elements?.riYue).toMatchObject({ perYao: expect.arrayContaining([expect.objectContaining({ pos: 6, zhi: "戌" })]) });
    expect(gt.structuredGT.elements?.nayinDay).toEqual({ name: "泉中水", wuxing: "水" });
  });
});

it("土长生口径改变引动而不重起卦，断诀关闭不隐藏三层环境", async () => {
  const save = vi.fn();
  render(<LiuYaoNativeBoard chart={chart} onSaveParams={save} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  const firstRow = () => within(screen.getByRole("region", { name: "日辰月建逐爻引动" })).getAllByRole("listitem")[0];
  expect(firstRow()).not.toHaveTextContent("入月墓");
  chooseSelectValue("六爻土长生口径", "fire");
  expect(firstRow()).toHaveTextContent("入月墓");
  fireEvent.click(screen.getByLabelText("六爻断诀"));
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  expect(screen.getByRole("region", { name: "开局信息（三层环境）" })).toHaveTextContent("太岁");
  expect(screen.getByRole("region", { name: "日辰月建逐爻引动" })).toHaveTextContent("入月墓");
  expect(screen.getByRole("list", { name: "本卦六爻 雷山小过" })).toBeInTheDocument();
  await waitFor(() => {
    const saved = save.mock.lastCall?.[0].options;
    expect(JSON.parse(saved.liuyaoSettings).settings.tuChangsheng).toBe("fire");
    expect(JSON.parse(saved.liuyaoFrozenCast)).toMatchObject({ lines: [0, 0, 1, 1, 0, 0], moving: [5] });
  });
});

it("缺少或错盘的日月引动不写入快照，并给出明确状态", async () => {
  const computed = computeLiuyaoCase(params);
  const ry = computed.analysis!.riYue!;
  const broken = [
    null,
    { ...ry, dayZhi: "寅" },
    { ...ry, perYao: ry.perYao.map((row: any) => row.pos === 6 ? { ...row, zhi: "子" } : row) },
    { ...ry, perYao: ry.perYao.map((row: any) => row.pos === 6 ? { ...row, day: { tags: [] } } : row) },
    { ...ry, perYao: ry.perYao.slice(1) },
  ];
  for (const riYue of broken) {
    const analysis = { ...computed.analysis, riYue };
    const input = { result: analysis, cast: computed.cast, nongli: computed.nongli, context: computed.context, params };
    expect(buildLiuYaoSnapshotText(input)).toBe("");
    expect(buildGuazhanGt({ analysis, cast: computed.cast, context: computed.context }).ok).toBe(false);
    expect(buildLiuYaoExportText(input)).toContain("日辰月建暂无数据或与本盘不一致");
  }
  vi.spyOn(computeModule, "computeLiuyaoCase").mockReturnValue({ ...computed, analysis: { ...computed.analysis, riYue: null } });
  render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  expect(screen.getByRole("status", { name: "日辰月建结果" })).toHaveTextContent("暂无数据，或与当前卦盘不一致");
  await waitFor(() => expect(snapshot()).toBe(""));
});

it("六十四卦与三种土长生口径复核同盘，并允许引擎本身缺月建", () => {
  for (let bits = 0; bits < 64; bits++) {
    const lines = Array.from({ length: 6 }, (_, pos) => (bits >> pos) & 1);
    for (const tuChangsheng of ["water", "fire", "off"]) {
      const computed = computeLiuyaoCase({ ...params, lines, liuyaoSettings: { tuChangsheng } });
      expect(readRiYue(computed.analysis, computed.context).status, `${bits}/${tuChangsheng}`).toBe("valid");
    }
  }
  const partial = computeLiuyaoCase({ ...params, nongli: { ...params.nongli, monthGanZi: "" } });
  expect(partial.ok).toBe(true);
  expect(readRiYue(partial.analysis, partial.context).status).toBe("valid");
  const computed = computeLiuyaoCase(params);
  expect(readRiYue({ ...computed.analysis, env: { ...computed.analysis!.env, yuePo: "子" } }, computed.context).status).toBe("invalid");
  expect(readRiYue({ ...computed.analysis, nayinDay: { name: "海中金", wuxing: "金" } }, computed.context).status).toBe("invalid");
  expect(readRiYue(computed.analysis, { ...computed.context, dayGan: "乙" }).status).toBe("invalid");
});

it("逐爻与引动同时来自另一卦时仍拒绝写入本盘快照", () => {
  const computed = computeLiuyaoCase(params);
  const other = computeLiuyaoCase({ ...params, lines: [1, 1, 1, 0, 0, 0] });
  const analysis = {
    ...computed.analysis,
    yaos: other.analysis!.yaos,
    riYue: riYueYinDong(other.analysis!.yaos!, computed.analysis!.gans!, {
      ...computed.context, tuMode: computed.analysis!.settings!.tuChangsheng,
    }),
  };
  const input = { result: analysis, cast: computed.cast, nongli: computed.nongli, context: computed.context, params };
  expect(readRiYue(analysis, computed.context).status).toBe("invalid");
  expect(buildLiuYaoSnapshotText(input)).toBe("");
  expect(buildGuazhanGt({ analysis, cast: computed.cast, context: computed.context }).ok).toBe(false);
  expect(buildLiuYaoExportText(input)).toContain("日辰月建暂无数据或与本盘不一致");
});
