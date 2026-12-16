import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as computeModule from "../src/platform/liuyao/compute";
import { buildLiuYaoSnapshotText } from "../src/renderers/liuyao/liuyaoSnapshotText";
import { buildLiuYaoExportText } from "../src/renderers/liuyao/liuyaoExport";
import { readDuanJue } from "../src/platform/liuyao/duanJueResult";
import { analyzeLiuyao, guaFromLines } from "../src/platform/liuyao/liuyaoFacade.js";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";
import { collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";
import { buildGuazhanGt, readGuazhanGtSnapshot } from "../src/ai/original/mantic/guazhanGtSnapshot";

// 参考端雷山小过五爻动，丙午年、戊戌月、甲申日。
const params = {
  date: "2026-11-06", time: "04:42:19", zone: "+08:00", castMode: "manual" as const,
  lines: "0,0,1,1,0,0", moving: "5",
  nongli: { year: "丙午", monthGanZi: "戊戌", dayGanZi: "甲申", timeGanZi: "丙寅", monthInt: 9, dayInt: 28, time: "丙寅" },
};
const snapshot = () => collectMountedAiSnapshots().find(item => item.id === "liuyao.hexagram")?.text || "";
beforeEach(() => { localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); __resetTechniqueSnapshots(); });
afterEach(() => { vi.restoreAllMocks(); __resetTechniqueSnapshots(); });

it("断诀卡片显示同盘通例、飞伏生克、金锁及世用量化的完整依据", async () => {
  const computed = computeLiuyaoCase(params);
  const dj = computed.analysis!.duanJue!;
  render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params }} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  expect(screen.getByRole("region", { name: "通例命中" })).toHaveTextContent("承刚第2爻");
  const feiFu = screen.getByRole("region", { name: "飞伏生克" });
  for (const entry of dj.feiFu!) {
    expect(feiFu).toHaveTextContent(`第${entry.pos}爻`);
    expect(feiFu).toHaveTextContent(entry.rel!);
    expect(feiFu).toHaveTextContent(entry.duan!);
    if (entry.usable) {
      expect(feiFu).toHaveTextContent(entry.usable.usable ? "伏神可用" : "伏神难出");
      for (const reason of entry.usable.reasons) expect(feiFu).toHaveTextContent(reason);
    }
  }
  const jinSuo = screen.getByRole("region", { name: "金锁八要素（世爻）" });
  for (const item of dj.jinSuoShi!) expect(jinSuo).toHaveTextContent(`${item.k}${item.on ? "✓" : "—"}`);
  const score = screen.getByRole("region", { name: "新派旺衰量化（世 · 用神）" });
  expect(score).toHaveTextContent(`${dj.xinpaiShi!.score}分`);
  expect(score).toHaveTextContent(dj.xinpaiShi!.grade);
  expect(score).toHaveTextContent(dj.xinpaiShi!.note!);
  for (const part of dj.xinpaiShi!.parts) expect(score).toHaveTextContent(part);
  await waitFor(() => {
    const gt = readGuazhanGtSnapshot();
    if (gt.status !== "ready") throw new Error("结构化结果未就绪");
    expect(gt.structuredGT.patterns?.duanJue).toEqual(dj);
    for (const entry of dj.feiFu!) {
      expect(snapshot()).toContain(`第${entry.pos}爻${entry.rel}`);
      if (entry.usable) expect(snapshot()).toContain(entry.usable.usable ? "伏可用" : "伏难出");
    }
  });
  fireEvent.click(screen.getByLabelText("六爻断诀"));
  expect(screen.queryByRole("region", { name: "通例命中" })).toBeNull();
  expect(screen.getByText("断诀命中已关闭。")).toBeInTheDocument();
});


it("同盘复核动静、流派口径与完整断诀；不把损坏或旧盘结果写入快照", () => {
  for (let bits = 0; bits < 64; bits++) {
    const lines = Array.from({ length: 6 }, (_, pos) => (bits >> pos) & 1);
    for (const moving of ["", "5"]) {
      const computed = computeLiuyaoCase({ ...params, lines, moving });
      expect(computed.ok).toBe(true);
      expect(readDuanJue(computed.analysis, computed.context).status, `${bits}/${moving}`).toBe("valid");
    }
  }
  const computed = computeLiuyaoCase(params);
  const other = computeLiuyaoCase({ ...params, lines: "1,1,1,1,1,1" });
  const cases = [null, { ...computed.analysis!.duanJue, feiFu: null },
    { ...computed.analysis!.duanJue, chengGang: [6] }, other.analysis!.duanJue];
  for (const duanJue of cases) {
    const analysis = { ...computed.analysis, duanJue };
    const input = { result: analysis, cast: computed.cast, nongli: computed.nongli, context: computed.context, params };
    expect(readDuanJue(analysis, computed.context).status).toBe("invalid");
    expect(buildLiuYaoSnapshotText(input)).toBe("");
    expect(buildGuazhanGt({ analysis, cast: computed.cast, context: computed.context }).ok).toBe(false);
    expect(buildLiuYaoExportText(input)).toContain("断诀暂无数据或与本盘不一致");
  }
  expect(readDuanJue(computed.analysis, { ...computed.context, monthZhi: "卯" }).status).toBe("invalid");
  expect(readDuanJue(computed.analysis, computed.context, { fushen: "all" }).status).toBe("invalid");
  const badMoves = { ...computed.analysis, dongBian: { ...computed.analysis!.dongBian, moves: [] } };
  expect(readDuanJue(badMoves, computed.context).status).toBe("invalid");
  const partial = computeLiuyaoCase({ ...params, nongli: { ...params.nongli, monthGanZi: "" } });
  expect(readDuanJue(partial.analysis, partial.context).status).toBe("valid");
  const off = computeLiuyaoCase({ ...params, liuyaoSettings: { doctrine: false } });
  expect(readDuanJue(off.analysis, off.context).status).toBe("off");
  expect(buildLiuYaoExportText({ result: off.analysis, cast: off.cast, nongli: off.nongli, context: off.context })).toContain("断诀命中已关闭。");
  const offSnapshot = buildLiuYaoSnapshotText({ result: off.analysis, cast: off.cast, nongli: off.nongli, context: off.context });
  expect(offSnapshot).toContain("[断诀命中]\n断诀命中已关闭。");
  expect(offSnapshot).not.toContain("断诀开关关闭或引擎未产出");
});

it("没有通例命中时显示明确提示；作用链和飞伏依据进入文本导出", async () => {
  let empty: ReturnType<typeof computeLiuyaoCase> | undefined;
  let chain: ReturnType<typeof computeLiuyaoCase> | undefined;
  for (let bits = 0; bits < 64 && (!empty || !chain); bits++) {
    const lines = Array.from({ length: 6 }, (_, pos) => (bits >> pos) & 1);
    for (const moving of ["", "1,3,5"]) {
      const candidate = computeLiuyaoCase({ ...params, lines, moving });
      const dj = candidate.analysis!.duanJue!;
      if (![dj.anDong!, dj.chongSan!, dj.jueSheng!, dj.heChong!, dj.chengGang!, dj.xieQi!].some(a => a.length) &&
          !dj.suiGuan && !dj.zhuGui && !dj.wuGui && !dj.mieMo) empty = candidate;
      if (dj.suiJinFu!.some((ch: any) => ch.notes.length) && dj.feiFu!.some((f: any) => f.usable?.reasons.length)) chain = candidate;
    }
  }
  expect(empty).toBeDefined();
  expect(chain).toBeDefined();
  const emptyLines = empty!.cast!.lines.join(",");
  render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params: { ...params, lines: emptyLines, moving: empty!.cast!.moving.join(",") } }} />);
  await screen.findByRole("list", { name: `本卦六爻 ${empty!.cast!.guaName}` });
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  expect(screen.getByRole("region", { name: "通例命中" })).toHaveTextContent("本盘无通例命中。");
  const dj = chain!.analysis!.duanJue!;
  const input = { result: chain!.analysis, cast: chain!.cast, nongli: chain!.nongli, context: chain!.context };
  const ai = buildLiuYaoSnapshotText(input);
  const exported = buildLiuYaoExportText(input);
  for (const ch of dj.suiJinFu!) for (const note of ch.notes) { expect(ai).toContain(note); expect(exported).toContain(note); }
  for (const f of dj.feiFu!) if (f.usable) for (const reason of f.usable.reasons) { expect(ai).toContain(reason); expect(exported).toContain(reason); }
  expect(exported).toContain(dj.xinpaiShi!.note);
});

it("启用断诀但数据失真时给出状态并撤销当前 AI，独立古法仍可显示", async () => {
  const computed = computeLiuyaoCase({ ...params, liuyaoSettings: { gufa: true } });
  vi.spyOn(computeModule, "computeLiuyaoCase").mockReturnValue({ ...computed, analysis: { ...computed.analysis, duanJue: null } });
  const saved = JSON.stringify({ version: 1, settings: { gufa: true } });
  render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params: { ...params, options: { liuyaoSettings: saved } } }} />);
  await screen.findByRole("list", { name: "本卦六爻 雷山小过" });
  fireEvent.click(screen.getByRole("tab", { name: "断诀" }));
  expect(screen.getByRole("status", { name: "断诀结果" })).toHaveTextContent("断诀暂无数据，或与当前卦盘不一致");
  expect(screen.getByRole("region", { name: "古法进阶" })).toHaveTextContent("京房十六变");
  await waitFor(() => expect(snapshot()).toBe(""));
});


it("同卦不同动爻或卦线时，不将另一盘断诀作为本盘导出或快照", () => {
  const computed = computeLiuyaoCase(params);
  const mismatched = [
    { ...computed.cast, moving: [1] },
    { ...computed.cast, lines: [1, 1, 1, 1, 1, 1] },
    { ...computed.cast, moving: [5, 5] },
    { ...computed.cast, moving: Array(1) },
    { ...computed.cast, lines: Array(6) },
  ];
  for (const cast of mismatched) {
    const input = { result: computed.analysis, cast, nongli: computed.nongli, context: computed.context, params };
    expect(buildLiuYaoSnapshotText(input)).toBe("");
    expect(buildGuazhanGt({ analysis: computed.analysis, cast, context: computed.context }).ok).toBe(false);
    expect(buildLiuYaoExportText(input)).toContain("断诀暂无数据，或与本盘不一致");
  }
});


it("界面和 AI 在起卦结果与断诀动爻不同时拒绝显示旧盘", async () => {
  const computed = computeLiuyaoCase(params);
  vi.spyOn(computeModule, "computeLiuyaoCase").mockReturnValue({ ...computed, cast: { ...computed.cast!, moving: [1] } });
  render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params }} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("与本盘不一致");
  expect(screen.queryByRole("list", { name: "本卦六爻 雷山小过" })).toBeNull();
  await waitFor(() => expect(snapshot()).toBe(""));
});


it("缺失起卦结果或农历与上下文不一致时不把动卦写成静卦、也不混写四柱", () => {
  const computed = computeLiuyaoCase(params);
  for (const cast of [undefined, {}, { ...computed.cast, moving: undefined }, { ...computed.cast, lines: undefined }]) {
    const input = { result: computed.analysis, cast: cast as any, nongli: computed.nongli, context: computed.context, params };
    expect(buildLiuYaoSnapshotText(input)).toBe("");
    expect(buildGuazhanGt({ analysis: computed.analysis, cast: cast as any, context: computed.context }).ok).toBe(false);
    const exported = buildLiuYaoExportText(input);
    expect(exported).toContain("与本盘不一致");
    expect(exported).not.toContain("动爻：静卦");
  }
  const otherCalendar = { ...computed.nongli!, dayGanZi: "乙酉" };
  const mixed = { result: computed.analysis, cast: computed.cast, nongli: otherCalendar, context: computed.context, params };
  expect(buildLiuYaoSnapshotText(mixed)).toBe("");
  const exported = buildLiuYaoExportText(mixed);
  expect(exported).toContain("与本盘不一致");
  expect(exported).not.toContain("乙酉");
  expect(buildGuazhanGt({ analysis: computed.analysis, cast: computed.cast, context: null }).ok).toBe(true);
});

it("界面遇到缺失动爻或跨盘农历时提示错误，不展示旧盘或保留 AI", async () => {
  const computed = computeLiuyaoCase(params);
  const spy = vi.spyOn(computeModule, "computeLiuyaoCase");
  spy.mockReturnValue({ ...computed, cast: { ...computed.cast!, moving: undefined as any } });
  const view = render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params }} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("与本盘不一致");
  expect(screen.queryByRole("list", { name: "本卦六爻 雷山小过" })).toBeNull();
  await waitFor(() => expect(snapshot()).toBe(""));
  view.unmount();
  spy.mockReturnValue({ ...computed, nongli: { ...computed.nongli!, dayGanZi: "乙酉" } });
  render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params }} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("与本盘不一致");
  expect(screen.queryByText(/乙酉/)).toBeNull();
  await waitFor(() => expect(snapshot()).toBe(""));
});


it("动爻位置相同但变卦或逐爻动变来自另一盘时拒绝混盘", () => {
  const current = computeLiuyaoCase(params);
  const other = computeLiuyaoCase({ ...params, lines: "1,1,1,1,1,1" });
  const forged = { ...current.analysis, dongBian: { ...current.analysis!.dongBian,
    bianGua: other.analysis!.dongBian!.bianGua, moves: other.analysis!.dongBian!.moves } };
  const input = { result: forged, cast: current.cast, nongli: current.nongli, context: current.context, params };
  expect(readDuanJue(forged, current.context).status).toBe("invalid");
  expect(buildLiuYaoSnapshotText(input)).toBe("");
  expect(buildGuazhanGt({ analysis: forged, cast: current.cast, context: current.context }).ok).toBe(false);
  const exported = buildLiuYaoExportText(input);
  expect(exported).toContain("与本盘不一致");
  expect(exported).not.toContain(other.analysis!.dongBian!.bianGua!.name);
});


it("用神结果来自另一流派口径时不与本盘断诀混写", () => {
  const wealth = computeLiuyaoCase({ ...params, lines: "0,0,0,0,0,0", liuyaoSettings: { askType: "wealth" } });
  const career = computeLiuyaoCase({ ...params, lines: "0,0,0,0,0,0", liuyaoSettings: { askType: "career" } });
  expect(wealth.analysis!.yongShen!.yong).not.toBe(career.analysis!.yongShen!.yong);
  const forged = { ...wealth.analysis, yongShen: career.analysis!.yongShen };
  const input = { result: forged, cast: wealth.cast, nongli: wealth.nongli, context: wealth.context, params };
  expect(readDuanJue(forged, wealth.context).status).toBe("invalid");
  expect(buildLiuYaoSnapshotText(input)).toBe("");
  expect(buildGuazhanGt({ analysis: forged, cast: wealth.cast, context: wealth.context }).ok).toBe(false);
  expect(buildLiuYaoExportText(input)).toContain("与本盘不一致");
});

it("导出将随鬼入墓和用神不上卦准确标识", () => {
  const computed = computeLiuyaoCase({ ...params, liuyaoSettings: { askType: "wealth" } });
  expect(computed.analysis!.duanJue!.xinpaiYong).toBeNull();
  const input = { result: computed.analysis, cast: computed.cast, nongli: computed.nongli, context: computed.context, params };
  const exported = buildLiuYaoExportText(input);
  expect(exported).toContain("随鬼入墓：");
  expect(exported).not.toContain("岁君：");
  expect(exported).toContain("新派用神：用神不上卦（无量化）");
  expect(buildLiuYaoSnapshotText(input)).toContain("用神不上卦（无量化）");
});


it("兼容旧静卦不提供 cast，仍拒绝不完整的起卦记录", () => {
  const computed = computeLiuyaoCase({ ...params, moving: "" });
  expect(computed.cast!.moving).toEqual([]);
  const input = { result: computed.analysis, nongli: computed.nongli, context: computed.context, params };
  expect(buildLiuYaoSnapshotText(input)).toContain("动爻：静卦");
  expect(buildLiuYaoExportText(input)).toContain("动爻：静卦");
  const legacyGt = buildGuazhanGt({ analysis: computed.analysis });
  expect(legacyGt.ok).toBe(true);
  if (legacyGt.ok) {
    expect(legacyGt.structuredGT.elements?.cast).toBeNull();
    expect(legacyGt.structuredGT.elements?.dongBian).toMatchObject({ movingCount: 0 });
  }
  expect(buildLiuYaoSnapshotText({ ...input, cast: {} })).toBe("");
});

it("本卦旬空和逐爻旺衰须与断诀同源，并支持显式旬空口径", () => {
  const current = computeLiuyaoCase(params);
  expect(current.analysis!.yaos![3]).toMatchObject({ wangShuai: "休", xunKong: true });
  const changeYao = (patch: Record<string, unknown>) => ({ ...current.analysis,
    yaos: current.analysis!.yaos!.map((yao: any, index: number) => index === 3 ? { ...yao, ...patch } : yao),
  });
  for (const forged of [{ ...current.analysis, kongPair: "子丑" }, { ...current.analysis, monthKong: "子丑" },
    changeYao({ wangShuai: "旺" }), changeYao({ xunKong: false })]) {
    const input = { result: forged, cast: current.cast, nongli: current.nongli, context: current.context, params };
    expect(readDuanJue(forged, current.context).status).toBe("invalid");
    expect(buildLiuYaoSnapshotText(input)).toBe("");
    expect(buildGuazhanGt({ analysis: forged, cast: current.cast, context: current.context }).ok).toBe(false);
    expect(buildLiuYaoExportText(input)).toContain("与本盘不一致");
  }
  const customContext = { ...current.context, kongPair: "子丑" };
  const custom = analyzeLiuyao(guaFromLines(current.cast!.lines), current.cast!.moving, customContext, current.analysis!.settings);
  expect(readDuanJue(custom, customContext).status).toBe("valid");
  expect(buildGuazhanGt({ analysis: custom, cast: current.cast, context: customContext }).ok).toBe(true);
});

it("省略 context 的 GT 校验覆盖关联卦旬空，避免接受混盘", () => {
  const current = computeLiuyaoCase({ ...params, lines: "1,0,1,0,0,0", moving: "" });
  const forged = { ...current.analysis, kongPair: "辰巳" };
  expect(buildGuazhanGt({ analysis: forged }).ok).toBe(false);

  const customContext = { ...current.context, kongPair: "辰巳" };
  const custom = analyzeLiuyao(guaFromLines(current.cast!.lines), current.cast!.moving, customContext, current.analysis!.settings);
  expect(custom.related.hu.yaos[1].xunKong).toBe(true);
  expect(buildGuazhanGt({ analysis: custom }).ok).toBe(true);
  for (const key of ["hu", "fu", "zong", "cuo"] as const) {
    const relatedGua = current.analysis!.related![key]!;
    const changed = { ...relatedGua, yaos: relatedGua.yaos!.map((yao: any, i: number) =>
      i === 0 ? { ...yao, xunKong: !yao.xunKong } : yao) };
    const mixed = { ...current.analysis, related: { ...current.analysis!.related, [key]: changed } };
    expect(buildGuazhanGt({ analysis: mixed }).ok, key).toBe(false);
    expect(buildGuazhanGt({ analysis: mixed, context: current.context }).ok, key).toBe(false);
  }
});

it("完整关联卦在六十四卦、动静与不同设置下通过 GT 校验", () => {
  for (let bits = 0; bits < 64; bits++) {
    const lines = Array.from({ length: 6 }, (_, pos) => (bits >> pos) & 1);
    const liuyaoSettings = {
      tuChangsheng: ["water", "fire", "off"][bits % 3],
      yuepoMode: bits % 2 ? "always" : "inMonth",
      fushen: bits % 2 ? "all" : "missing",
      sixGods: bits % 2 === 0,
      shensha: { on: bits % 2 === 0 },
    };
    for (const moving of ["", "5"]) {
      const computed = computeLiuyaoCase({ ...params, lines, moving, liuyaoSettings });
      expect(computed.ok, `${bits}/${moving}`).toBe(true);
      expect(buildGuazhanGt({ analysis: computed.analysis, cast: computed.cast }).ok, `${bits}/${moving}/legacy`).toBe(true);
      expect(buildGuazhanGt({ analysis: computed.analysis, cast: computed.cast, context: computed.context }).ok, `${bits}/${moving}/context`).toBe(true);
    }
  }
});
