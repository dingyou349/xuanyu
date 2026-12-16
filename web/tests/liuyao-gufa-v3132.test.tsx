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
import { buildLiuYaoSnapshotText } from "../src/renderers/liuyao/liuyaoSnapshotText";
import { buildLiuYaoExportText } from "../src/renderers/liuyao/liuyaoExport";
import { buildGuazhanGt, readGuazhanGtSnapshot } from "../src/ai/original/mantic/guazhanGtSnapshot";
import { collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";
import { readGuFa } from "../src/platform/liuyao/gufaResult";

// 参考端雷山小过，五爻动，戊戌月、甲申日：升阴第五爻申得度，第六变游魂。
const params = {
  date: "2026-11-06", time: "04:42:19", zone: "+08:00", castMode: "manual" as const,
  lines: "0,0,1,1,0,0", moving: "5",
  nongli: { year: "丙午", monthGanZi: "戊戌", dayGanZi: "甲申", timeGanZi: "丙寅", monthInt: 9, dayInt: 28, time: "丙寅" },
};
const chart = { kind: "guazhan", params };
const snapshot = () => collectMountedAiSnapshots().find(item => item.id === "liuyao.hexagram")?.text || "";
beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); __resetTechniqueSnapshots(); });
afterEach(() => { vi.restoreAllMocks(); __resetTechniqueSnapshots(); });

it("古法进阶按本盘结果显示并同步快照，关闭不改变卦象", async () => {
  const save = vi.fn();
  render(<LiuYaoNativeBoard chart={chart} onSaveParams={save} />);
  const lines = await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  const before = within(lines).getAllByRole("listitem").map(row => row.getAttribute("aria-label"));
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  expect(screen.queryByRole("region", { name: "古法进阶" })).toBeNull();
  const toggle = screen.getByLabelText("六爻古法进阶");
  expect(toggle).not.toBeChecked();
  fireEvent.click(toggle);
  const group = screen.getByRole("region", { name: "古法进阶" });
  for (const title of ["升降（霜降）", "京房十六变", "卦生（月卦身所生之爻）", "直符四建", "三限荣枯（前后各十五年）", "八节卦气（秋分）"]) {
    expect(within(group).getByText(title)).toBeInTheDocument();
  }
  // 此卦的月卦身卯不上卦，参考端不显示过去未来卡。
  expect(within(group).queryByText("过去未来（以卦身为界）")).toBeNull();
  expect(group).toHaveTextContent("升阴 第5爻（申）·得度");
  expect(group).toHaveTextContent("降阳 第2爻（午）");
  expect(group).toHaveTextContent("第 6 变·游魂");
  expect(group).toHaveTextContent("卦身卯（木）生火");
  expect(group).toHaveTextContent("第2爻");
  expect(group).toHaveTextContent("第4爻");
  const computed = computeLiuyaoCase({ ...params, liuyaoSettings: { gufa: true } });
  const gufa = computed.analysis!.gufa;
  const exported = buildLiuYaoExportText({ result: computed.analysis, cast: computed.cast, nongli: computed.nongli, context: computed.context, params });
  expect(exported).toContain("【古法进阶】");
  expect(exported).toContain("十六变：第6变·游魂");
  expect(exported).toContain("十六变序：1一世·泽水困");
  expect(exported).toContain("三限之卦：1爻辰(之卦内·主财)");
  expect(exported).toContain("流年(阳世顺行)：1年午、2年申");
  await waitFor(() => {
    expect(snapshot()).toContain("十六变：第6变·游魂");
    expect(snapshot()).toContain("升降(霜降)：升阴=第5爻(申)·得度");
    expect(snapshot()).toContain("直符四建：");
    expect(snapshot()).toContain("三限荣枯：");
    expect(snapshot()).toContain("八节卦气(秋分)：");
    expect(snapshot()).not.toContain("过去未来(以卦身为界)：");
    const gt = readGuazhanGtSnapshot();
    if (gt.status !== "ready") throw new Error("结构化结果未就绪");
    expect(gt.structuredGT.patterns?.gufa).toEqual(gufa);
    expect(JSON.parse(save.mock.lastCall?.[0].options.liuyaoSettings).settings.gufa).toBe(true);
  });
  expect(within(lines).getAllByRole("listitem").map(row => row.getAttribute("aria-label"))).toEqual(before);
  fireEvent.click(screen.getByLabelText("六爻断诀"));
  expect(screen.getByRole("region", { name: "古法进阶" })).toHaveTextContent("京房十六变");
  fireEvent.click(toggle);
  expect(screen.queryByRole("region", { name: "古法进阶" })).toBeNull();
  await waitFor(() => {
    expect(snapshot()).not.toContain("十六变：第6变·游魂");
    const gt = readGuazhanGtSnapshot();
    if (gt.status !== "ready") throw new Error("结构化结果未就绪");
    expect(gt.structuredGT.patterns?.gufa).toBeNull();
  });
});

it("六十四卦的动静及卦身开关均按同盘复核；缺少上下文或损坏结果拒绝", () => {
  for (let bits = 0; bits < 64; bits++) {
    const lines = Array.from({ length: 6 }, (_, pos) => (bits >> pos) & 1);
    for (const moving of ["", "5"]) {
      for (const guashen of [true, false]) {
        const computed = computeLiuyaoCase({ ...params, lines, moving, liuyaoSettings: { gufa: true, guashen } });
        expect(computed.ok).toBe(true);
        expect(readGuFa(computed.analysis, computed.context).status, `${bits}/${moving}/${guashen}`).toBe("valid");
        if (!guashen) expect(computed.analysis!.gufa).toMatchObject({ guaSheng: null, pastFuture: null });
      }
    }
  }
  const computed = computeLiuyaoCase({ ...params, liuyaoSettings: { gufa: true } });
  expect(readGuFa(computed.analysis, null).status).toBe("invalid");
  expect(readGuFa(computed.analysis, computed.context, { gufa: false }).status).toBe("invalid");
  const sparse = [...computed.analysis!.gufa!.sanXian!.seg]; delete sparse[2];
  expect(readGuFa({ ...computed.analysis, gufa: { ...computed.analysis!.gufa,
    sanXian: { ...computed.analysis!.gufa!.sanXian, seg: sparse } } }, computed.context).status).toBe("invalid");
  expect(readGuFa({ ...computed.analysis, settings: { ...computed.analysis!.settings, gufa: false } }, computed.context).status).toBe("off");
  const partial = computeLiuyaoCase({ ...params, nongli: { ...params.nongli, monthGanZi: "" }, liuyaoSettings: { gufa: true } });
  expect(partial.ok).toBe(true);
  expect(partial.analysis!.gufa).toMatchObject({ shengJiang: null, baJie: null });
  expect(readGuFa(partial.analysis, partial.context).status).toBe("valid");
});

it("月卦身上卦时展示真实过去未来爻位", async () => {
  let found: ReturnType<typeof computeLiuyaoCase> | undefined;
  let lines = "";
  for (let bits = 0; bits < 64 && !found; bits++) {
    lines = Array.from({ length: 6 }, (_, pos) => (bits >> pos) & 1).join(",");
    const candidate = computeLiuyaoCase({ ...params, lines, liuyaoSettings: { gufa: true } });
    if (candidate.analysis?.gufa?.pastFuture) found = candidate;
  }
  expect(found).toBeDefined();
  const saved = JSON.stringify({ version: 1, settings: { gufa: true } });
  render(<LiuYaoNativeBoard chart={{ ...chart, params: { ...params, lines, options: { liuyaoSettings: saved } } }} />);
  await screen.findByRole("list", { name: `本卦六爻 ${found!.cast!.guaName}` });
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  const group = screen.getByRole("region", { name: "古法进阶" });
  expect(within(group).getByText("过去未来（以卦身为界）")).toBeInTheDocument();
  for (const item of found!.analysis!.gufa!.pastFuture!.perYao) expect(group).toHaveTextContent(`${item.pos}爻${item.phase}`);
  await waitFor(() => expect(snapshot()).toContain("过去未来(以卦身为界)："));
});

it("事盘恢复与流派预设启用同一个开关；卦身关闭时不显示依赖卦身的两项", async () => {
  const saved = JSON.stringify({ version: 1, settings: { gufa: true, guashen: false } });
  const view = render(<LiuYaoNativeBoard chart={{ ...chart, params: { ...params, options: { liuyaoSettings: saved } } }} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  expect(screen.getByLabelText("六爻古法进阶")).toBeChecked();
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  const group = screen.getByRole("region", { name: "古法进阶" });
  expect(within(group).getByText("京房十六变")).toBeInTheDocument();
  expect(within(group).queryByText("卦生（月卦身所生之爻）")).toBeNull();
  expect(within(group).queryByText("过去未来（以卦身为界）")).toBeNull();
  await waitFor(() => expect(snapshot()).not.toContain("卦生："));
  view.unmount();
  localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true);
  render(<LiuYaoNativeBoard chart={chart} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  chooseSelectValue("六爻流派预设", "tianji");
  expect(screen.getByLabelText("六爻古法进阶")).toBeChecked();
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  expect(screen.getByRole("region", { name: "古法进阶" })).toHaveTextContent("京房十六变");
});

it("启用时缺项或与同盘不一致不写入 AI / GT，界面和导出给出未取数", async () => {
  const computed = computeLiuyaoCase({ ...params, liuyaoSettings: { gufa: true } });
  for (const gufa of [null, { ...computed.analysis!.gufa, zhiFu: null },
    { ...computed.analysis!.gufa, sixteenPos: { ...computed.analysis!.gufa!.sixteenPos, step: 1 } }]) {
    const analysis = { ...computed.analysis, gufa };
    const input = { result: analysis, cast: computed.cast, nongli: computed.nongli, context: computed.context, params };
    expect(buildLiuYaoSnapshotText(input)).toBe("");
    expect(buildGuazhanGt({ analysis, cast: computed.cast, context: computed.context }).ok).toBe(false);
    expect(buildLiuYaoExportText(input)).toContain("古法进阶暂无数据或与本盘不一致");
  }
  const staleContext = { ...computed.context, monthZhi: "卯" };
  expect(buildGuazhanGt({ analysis: computed.analysis, cast: computed.cast, context: staleContext }).ok).toBe(false);
  vi.spyOn(computeModule, "computeLiuyaoCase").mockReturnValue({ ...computed, analysis: { ...computed.analysis, gufa: null } });
  const saved = JSON.stringify({ version: 1, settings: { gufa: true } });
  render(<LiuYaoNativeBoard chart={{ ...chart, params: { ...params, options: { liuyaoSettings: saved } } }} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  expect(screen.getByRole("status", { name: "古法进阶结果" })).toHaveTextContent("暂无数据，或与当前卦盘不一致");
  await waitFor(() => expect(snapshot()).toBe(""));
});
