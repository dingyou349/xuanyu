import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { render, screen, waitFor } from "@testing-library/react";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { buildLiuYaoSnapshotText } from "../src/renderers/liuyao/liuyaoSnapshotText";
import { buildLiuYaoExportText } from "../src/renderers/liuyao/liuyaoExport";
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";
import {
  GUAZHAN_GT_CONTENT,
  GUAZHAN_GT_MODULE,
  GUAZHAN_GT_STORAGE_KEY,
  buildGuazhanGt,
  guazhanGtKeyFactorsLines,
  readGuazhanGtSnapshot,
  saveGuazhanGtSnapshot,
} from "../src/ai/original/mantic/guazhanGtSnapshot";
import {
  __resetTechniqueSnapshots,
  loadTechniqueSnapshot,
  saveTechniqueSnapshot,
} from "../src/ai/techniqueSnapshots";
import { __resetAiSnapshots, collectAiSnapshots } from "../src/ai/snapshotRegistry";
import { getDoctrine, loadDoctrine } from "../src/platform/liuyao/data/liuyaoDoctrineCache.js";

/**
 * 六爻 `guazhan-gt` 结构化侧车（原版 GuaZhanMain.js:1600-1606 的 D1-sidecar）。
 *
 * 原版契约：
 * - 键 `horosa.ai.snapshot.module.v1.guazhan-gt`，正文哨兵 `{"ok":1}`；
 * - 结构化真值在 `record.meta.structuredGT`，原版实际只写
 *   `{ keyFactors: { env, shiShen } }`（env 来自 analyzeLiuyao 三层环境，shiShen 受设置开关）。
 *
 * 本仓测试同时锁定：
 * - keyFactors 与原版逐字同形；
 * - 本仓按同一 schema 扩展的 elements/timeline/patterns 只来自同一 analysis；
 * - 缺字段不写、不覆盖旧值；写入/持久化失败显式状态；
 * - 文本快照 `sixyao` 与侧车共用同一 analysis，并补上互/错/综/参考诀段。
 */

const INPUT = {
  date: "2026-10-17",
  time: "12:00:00",
  zone: "+08:00",
  castMode: "manual" as const,
  lines: "1,1,1,0,0,0",
  moving: "2",
};

const CHART = { kind: "guazhan", name: "六爻", params: INPUT };

function realCase() {
  const computed = computeLiuyaoCase(INPUT);
  expect(computed.ok, "六爻真实出盘").toBe(true);
  return computed;
}

beforeEach(() => {
  __resetTechniqueSnapshots();
  localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true);
});

afterEach(() => {
  vi.restoreAllMocks();
  __resetTechniqueSnapshots();
  localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true);
});

describe("guazhan-gt · 原版 keyFactors 与扩展真值", () => {
  it("keyFactors.env 与 analyzeLiuyao 三层环境逐字一致；默认 shishen=off 时 shiShen 为 null", () => {
    const computed = realCase();
    const built = buildGuazhanGt({ analysis: computed.analysis, cast: computed.cast });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const gt = built.structuredGT;

    expect(gt.keyFactors.env).toEqual(computed.analysis!.env);
    expect(gt.keyFactors.env).toEqual({
      taiSui: "午",
      suiPo: "子",
      yueJian: "戌",
      yuePo: "辰",
      riZhi: "子",
      riPo: "午",
    });
    // 原版 buildSnapshotAnalysis → analyzeLiuyao；默认设置 shishen=off → 原版同样写 null。
    expect(gt.keyFactors.shiShen).toBeNull();

    // 本仓扩展：同一 analysis 的卦名/六爻/动爻/世应/用神/应期/断诀/关联卦
    expect(gt.elements?.gua).toMatchObject({
      name: "地天泰",
      palace: "坤",
      type: "三世",
      shi: 3,
      ying: 6,
    });
    expect((gt.elements?.yaos as any[])).toHaveLength(6);
    expect((gt.elements?.dongBian as any).movingCount).toBe(1);
    expect((gt.elements?.yongShen as any).yong).toBe(computed.analysis!.yongShen!.yong);
    expect((gt.elements?.related as any).hu.name).toBe("雷泽归妹");
    expect((gt.timeline?.yingqi as any).rules.length).toBeGreaterThan(0);
    expect(gt.patterns?.duanJue).toBeTruthy();
  });

  it("开启世身后 shiShen 照实写入（不补造、不省略）", () => {
    const computed = computeLiuyaoCase({ ...INPUT, liuyaoSettings: { shishen: "standard" } });
    expect(computed.ok).toBe(true);
    const built = buildGuazhanGt({ analysis: computed.analysis, cast: computed.cast });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const shiShen = built.structuredGT.keyFactors.shiShen;
    expect(shiShen).toBeTruthy();
    expect(shiShen).toMatchObject({
      mode: "standard",
      pos: computed.analysis!.shiShen!.pos,
      zhi: computed.analysis!.shiShen!.zhi,
      wuxing: computed.analysis!.shiShen!.wuxing,
      liuqin: computed.analysis!.shiShen!.liuqin,
    });
  });

  it("静卦也写侧车：之卦 null 属如实缺省，不补造动爻", () => {
    const computed = computeLiuyaoCase({ ...INPUT, moving: "" });
    expect(computed.ok).toBe(true);
    expect(computed.cast?.moving).toEqual([]);
    const built = buildGuazhanGt({ analysis: computed.analysis, cast: computed.cast });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.structuredGT.elements?.dongBian).toMatchObject({
      movingCount: 0,
      bianGua: null,
      moves: [],
    });
    expect((built.structuredGT.elements?.related as any).bian).toBeNull();
  });

  it("六神/神煞/断诀/应期关闭时：侧车照写，关闭块如实为 null（不以空数组冒充真值）", () => {
    const computed = computeLiuyaoCase({
      ...INPUT,
      liuyaoSettings: { sixGods: false, shensha: { on: false }, doctrine: false, yingqi: false },
    });
    expect(computed.ok).toBe(true);
    const built = buildGuazhanGt({ analysis: computed.analysis, cast: computed.cast });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.structuredGT.elements?.liuShen).toBeNull();
    expect(built.structuredGT.elements?.shenSha).toBeNull();
    expect(built.structuredGT.patterns?.duanJue).toBeNull();
    expect(built.structuredGT.timeline?.yingqi).toBeNull();
  });

  it("完整性闸门：无 analysis / 缺 env / 线值或动爻与 cast 不同源 → 一律拒绝", () => {
    expect(buildGuazhanGt({ analysis: null }).ok).toBe(false);
    expect(buildGuazhanGt({ analysis: {} }).ok).toBe(false);

    const computed = realCase();
    const noEnv = JSON.parse(JSON.stringify(computed.analysis));
    delete noEnv.env;
    expect(buildGuazhanGt({ analysis: noEnv, cast: computed.cast })).toEqual({
      ok: false,
      reason: "三层环境未取数",
    });

    const wrongLines = { ...computed.cast, lines: [0, 0, 0, 0, 0, 0] };
    const byLines = buildGuazhanGt({ analysis: computed.analysis, cast: wrongLines });
    expect(byLines.ok).toBe(false);
    if (!byLines.ok) expect(byLines.reason).toContain("本卦线值与起卦结果不一致");

    const wrongMoving = { ...computed.cast, moving: [5, 6] };
    const byMoving = buildGuazhanGt({ analysis: computed.analysis, cast: wrongMoving });
    expect(byMoving.ok).toBe(false);
    if (!byMoving.ok) expect(byMoving.reason).toContain("动爻数与起卦结果不一致");
  });
});

describe("guazhan-gt · 存储与显式状态", () => {
  it("真实结果 → 写入原版键与哨兵正文，meta.structuredGT 可读回", () => {
    const computed = realCase();
    const outcome = saveGuazhanGtSnapshot({ analysis: computed.analysis, cast: computed.cast });
    expect(outcome.status).toBe("written");
    if (outcome.status === "written") expect(outcome.persisted).toBe(true);

    const record = loadTechniqueSnapshot(GUAZHAN_GT_MODULE);
    expect(record, "guazhan-gt 记录应已落库").toBeTruthy();
    expect(record!.content).toBe(GUAZHAN_GT_CONTENT);
    expect(record!.content).toBe('{"ok":1}');
    expect((record!.meta as any).structuredGT.keyFactors.env).toEqual(computed.analysis!.env);
    expect(window.localStorage.getItem(GUAZHAN_GT_STORAGE_KEY)).toBeTruthy();

    const read = readGuazhanGtSnapshot();
    expect(read.status).toBe("ready");
    if (read.status === "ready") {
      expect(read.persisted).toBe(true);
      expect(read.structuredGT.keyFactors.env).toEqual(computed.analysis!.env);
    }
  });

  it("缺字段 → skipped；不写、不覆盖旧值（createdAt 不变）", () => {
    const computed = realCase();
    const first = saveGuazhanGtSnapshot({ analysis: computed.analysis, cast: computed.cast });
    expect(first.status).toBe("written");
    const before = loadTechniqueSnapshot(GUAZHAN_GT_MODULE)!;

    const skipped = saveGuazhanGtSnapshot({ analysis: {}, cast: null });
    expect(skipped.status).toBe("skipped");
    if (skipped.status === "skipped") expect(skipped.reason).toBeTruthy();

    const after = loadTechniqueSnapshot(GUAZHAN_GT_MODULE)!;
    expect(after.createdAt).toBe(before.createdAt);
    expect(after.content).toBe(GUAZHAN_GT_CONTENT);
    expect((after.meta as any).structuredGT.keyFactors.env).toEqual(computed.analysis!.env);
  });

  it("localStorage 写入失败 → 仍保留内存真值，但状态显式报告持久化失败", () => {
    const computed = realCase();
    const originalSetItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      if (key === GUAZHAN_GT_STORAGE_KEY) throw new Error("quota exceeded");
      return originalSetItem.call(this, key, value);
    });

    const outcome = saveGuazhanGtSnapshot({ analysis: computed.analysis, cast: computed.cast });
    expect(outcome.status).toBe("written");
    if (outcome.status === "written") {
      expect(outcome.persisted).toBe(false);
      expect(outcome.reason).toContain("localStorage");
    }
    // 内存仍可读，排盘不受影响
    expect(readGuazhanGtSnapshot().status).toBe("ready");
  });

  it("missing / corrupt 读取态显式返回，不静默回退", () => {
    expect(readGuazhanGtSnapshot().status).toBe("missing");

    // 旧式纯文本记录（无 meta.structuredGT）→ corrupt，而不是当成可用侧车
    saveTechniqueSnapshot(GUAZHAN_GT_MODULE, "legacy text");
    expect(readGuazhanGtSnapshot()).toMatchObject({ status: "corrupt" });

    // 不可解析的 localStorage 原文 → corrupt
    __resetTechniqueSnapshots();
    localStorage.setItem(GUAZHAN_GT_STORAGE_KEY, "{not-json");
    expect(readGuazhanGtSnapshot()).toMatchObject({ status: "corrupt" });
  });

  it("keyFactors 人读行：环境六项与世身未启用均如实给出", () => {
    const computed = realCase();
    const built = buildGuazhanGt({ analysis: computed.analysis, cast: computed.cast });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const lines = guazhanGtKeyFactorsLines(built.structuredGT);
    expect(lines[0]).toContain("太岁午（岁破子）");
    expect(lines[0]).toContain("月建戌（月破辰）");
    expect(lines[0]).toContain("日建子（日破午）");
    expect(lines[1]).toContain("世身：未启用");
  });
});

describe("guazhan-gt · 面板与文本快照同源", () => {
  it("面板真实出盘：sixyao 文本与 guazhan-gt 侧车同源，且补上互/错/综/参考诀/断诀段", async () => {
    // 断语库是异步 chunk：先等待真实库载入，避免满载时面板先落一版「载入中」快照。
    await loadDoctrine();
    render(<LiuYaoNativeBoard chart={CHART} />);
    await screen.findByLabelText("六爻概览汇总");

    await waitFor(() => expect(loadTechniqueSnapshot(GUAZHAN_GT_MODULE)).not.toBeNull());
    const expected = realCase();
    const gtRecord = loadTechniqueSnapshot(GUAZHAN_GT_MODULE)!;
    const structured = (gtRecord.meta as any).structuredGT;
    expect(structured.keyFactors.env).toEqual(expected.analysis!.env);
    expect(structured.elements.gua.name).toBe("地天泰");

    // 断语库是异步载入的：必须等面板把 sixyao 快照写完再读，
    // 否则满载并行时读到「断语库载入中」的中间态（isolated 必过、全量偶发）。
    await waitFor(
      () => expect(screen.getByTestId("liuyao-gt-status")).toHaveTextContent(/已写入/),
      { timeout: 15000 },
    );

    const textRecord = loadTechniqueSnapshot("sixyao")!;
    const text = textRecord.content;
    expect(text).toContain("本卦：地天泰");
    expect(text).toContain("关联卦：");
    expect(text).toContain("互卦逐爻（初→上）：");
    expect(text).toContain("伏神卦(本宫首卦)逐爻（初→上）：");
    expect(text).toContain("综卦逐爻（初→上）：");
    expect(text).toContain("错卦逐爻（初→上）：");
    expect(text).toContain("[判语库·参考诀表]");
    expect(text).toContain("[断诀命中]");
    expect(text).toContain("[占类断语]");
    expect(text).not.toMatch(/示例|示意/);

    // 同源：文本的卦名/世应与侧车 elements 一致；文本「四柱」与侧车环境同一次分析
    const gtLines = buildLiuYaoSnapshotText({
      result: expected.analysis,
      cast: expected.cast,
      nongli: expected.nongli,
      params: INPUT,
      castMode: INPUT.castMode,
      settings: expected.analysis!.settings,
      // 面板把已载入的断语库显式传入；同源对照必须给同一份真值，否则会走「载入中」分支。
      doctrine: getDoctrine(),
    });
    expect(gtLines).toBe(text);
    expect(gtLines).toContain(`世${structured.elements.gua.shi} 应${structured.elements.gua.ying}`);
  });

  it("未成盘：不写侧车，保留旧侧车并显式提示", async () => {
    const computed = realCase();
    saveGuazhanGtSnapshot({ analysis: computed.analysis, cast: computed.cast });
    const before = loadTechniqueSnapshot(GUAZHAN_GT_MODULE)!;

    render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params: {} }} />);
    await screen.findByRole("alert");

    await waitFor(() =>
      expect(screen.getByTestId("liuyao-gt-status")).toHaveTextContent(/未成盘/),
    );
    const after = loadTechniqueSnapshot(GUAZHAN_GT_MODULE)!;
    expect(after.createdAt).toBe(before.createdAt);
    expect(after.content).toBe(GUAZHAN_GT_CONTENT);
  });

  it("文本快照按 relatedCards 显隐关联卦逐爻段（原版同口径；null=全显）", () => {
    const onlyHu = computeLiuyaoCase({ ...INPUT, liuyaoSettings: { relatedCards: ["hu"] } });
    expect(onlyHu.ok).toBe(true);
    const text = buildLiuYaoSnapshotText({
      result: onlyHu.analysis,
      cast: onlyHu.cast,
      nongli: onlyHu.nongli,
      params: INPUT,
      castMode: INPUT.castMode,
      settings: onlyHu.analysis!.settings,
    });
    expect(text).toContain("互卦逐爻（初→上）：");
    expect(text).not.toContain("错卦逐爻（初→上）：");
    expect(text).not.toContain("综卦逐爻（初→上）：");
    expect(text).not.toContain("伏神卦(本宫首卦)逐爻（初→上）：");
  });

  it("TXT 导出复用侧车：含 keyFactors 环境/存储键；无侧车时显式未取数", () => {
    const computed = realCase();
    const built = buildGuazhanGt({ analysis: computed.analysis, cast: computed.cast });
    expect(built.ok).toBe(true);
    if (!built.ok) return;

    const withGt = buildLiuYaoExportText({
      result: computed.analysis,
      cast: computed.cast,
      nongli: computed.nongli,
      params: INPUT,
      guazhanGt: built.structuredGT,
    });
    expect(withGt).toContain("【要点汇总】");
    expect(withGt).toContain("环境：太岁午（岁破子）");
    expect(withGt).toContain("（以上要点基于本次卦盘分析结果整理）");
    expect(withGt).not.toContain("undefined");
    expect(withGt).not.toContain("null");

    const withoutGt = buildLiuYaoExportText({
      result: computed.analysis,
      cast: computed.cast,
      nongli: computed.nongli,
      params: INPUT,
      guazhanGt: null,
      guazhanGtStatus: "未写入：缺三层环境",
    });
    expect(withoutGt).toContain("暂无数据：未写入：缺三层环境");
  });
});

describe("guazhan-gt · 不污染 AI 正文快照", () => {
  it("结构化侧车不进入 collectAiSnapshots（哨兵正文不得被当正文注入）", () => {
    __resetAiSnapshots();
    __resetTechniqueSnapshots();
    const computed = realCase();
    const outcome = saveGuazhanGtSnapshot({ analysis: computed.analysis, cast: computed.cast });
    expect(outcome.status).toBe("written");

    const snapshots = collectAiSnapshots();
    expect(snapshots.some((s) => s.id === GUAZHAN_GT_MODULE)).toBe(false);
    expect(snapshots.some((s) => s.text.trim() === GUAZHAN_GT_CONTENT)).toBe(false);
  });
});
