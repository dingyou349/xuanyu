import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { render, waitFor, cleanup, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";

import { ModuleResults } from "../src/ModuleResults";
import {
  buildManticPanelResultSnapshot,
  hasRealManticPanelResult,
  MANTIC_PANEL_SNAPSHOT_KEYS,
  saveManticPanelResultSnapshot,
} from "../src/ai/original/mantic/panelResultSnapshots";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { __resetAiSnapshots } from "../src/ai/snapshotRegistry";

/**
 * task-26 · 卜术族四家（五兆 / 太玄 / 荆诀 / 神易数）面板级快照金标。
 *
 * fixture 来源：`tests/fixtures/mantic-panel-results.json` —— 真实 PC 核心后端 `Result` 抓取
 * （`.data/phase2-discovery/<key>.json`，sha256 记在 _provenance 里），只保留 `snapshot` / `sections`
 * （太玄另有全文 `taixuan.allLines`），**未改任何数值**。因此断言里的段头与字段值都是引擎真值。
 *
 * 每键覆盖两态：①真实结果 → 渲染 ModuleResults 后快照含原版段头与真实值；②空结果 → 不写键。
 */
const fixtures: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/mantic-panel-results.json"), "utf8"),
);

const KEYS = ["wuzhao", "taixuan", "jingjue", "shenyishu"] as const;

/** 取该键真实 snapshot 的段头（原版 `[段头]` 行）。 */
function headings(text: string): string[] {
  return (text.match(/^\[[^\]]+\]$/gm) || []).map((h) => h.slice(1, -1));
}

beforeEach(() => {
  __resetTechniqueSnapshots();
  __resetAiSnapshots();
  localStorage.clear();
});

describe("卜术族四家 · 面板结果 → 原版逐字快照", () => {
  it("五兆按其真实六位结果呈现，不请求本技法并不存在的六爻数据", () => {
    render(<ModuleResults chart={{kind:"wuzhao",name:"五兆",params:{},result:fixtures.wuzhao} as any} />);
    expect(screen.queryByText(/本盘未提供六爻数据/)).toBeNull();
  });
  it("注册表只含这四键（不混入 chart 侧白名单）", () => {
    expect([...MANTIC_PANEL_SNAPSHOT_KEYS].sort()).toEqual([...KEYS].sort());
  });

  for (const key of KEYS) {
    it(`${key} · 真实结果 → 渲染后写入快照（含原版段头与引擎真值）`, async () => {
      const result = fixtures[key];
      const chart = { kind: key, params: { date: "1990-01-01", time: "12:00:00" }, result } as any;
      render(<ModuleResults chart={chart} />);
      await waitFor(() => expect(loadTechniqueSnapshot(key)).not.toBeNull());
      const rec = loadTechniqueSnapshot(key)!;

      // 1) 正文就是原版 builder 对同一份真实结果的排版（快照 = 引擎 snapshot 全文，未截断未改写）
      const engineSnapshot = String(result.snapshot || "").trim();
      expect(engineSnapshot.length).toBeGreaterThan(50);
      expect(rec.content.startsWith(engineSnapshot.split("\n")[0])).toBe(true);
      // 2) 原版段头全部在（逐段不漏）
      for (const head of headings(engineSnapshot)) {
        expect(rec.content).toContain(`[${head}]`);
      }
      // 3) 真实字段值在（引擎产出，不是占位）
      expect(rec.content).not.toMatch(/暂无(五兆|太玄|荆诀|神易数)数据/);
      expect(rec.content).not.toContain("undefined");
      // 4) meta 记录 builder/tab，便于溯源
      expect(rec.module).toBe(key);
      expect(rec.meta).toMatchObject({ tab: "pan", source: "ModuleResults" });
      expect(String((rec.meta as any).builder)).toMatch(/^build(Wuzhao|Taixuan|Jingjue|Shenyishu)SnapshotText$/);
      cleanup();
    });

    it(`${key} · 空结果 → 不写键（不造占位快照）`, async () => {
      const chart = { kind: key, params: {}, result: {} } as any;
      render(<ModuleResults chart={chart} />);
      // 渲染稳定后仍无快照
      await new Promise((r) => setTimeout(r, 30));
      expect(loadTechniqueSnapshot(key)).toBeNull();
      cleanup();
    });
  }

  it("真实字段值抽样：四家的关键真值都进了快照正文", async () => {
    const expectByKey: Record<string, string[]> = {
      wuzhao: ["起盘时间：1990-01-01 12:00:00", "节气：冬至", "年柱：己巳"],
      taixuan: ["起筮时间：1990-01-01 12时", "年柱：己巳", "起筮时段：日中"],
      jingjue: ["起课时间：1990-01-01 12:00:00", "起课方式：三十算分三"],
      shenyishu: ["起盘时间：1990-01-01 12:00:00", "入式小时：12时", "季令：冬（自动）"],
    };
    for (const key of KEYS) {
      __resetTechniqueSnapshots();
      const chart = { kind: key, params: {}, result: fixtures[key] } as any;
      render(<ModuleResults chart={chart} />);
      await waitFor(() => expect(loadTechniqueSnapshot(key)).not.toBeNull());
      const content = loadTechniqueSnapshot(key)!.content;
      for (const needle of expectByKey[key]) expect(content).toContain(needle);
      cleanup();
    }
  });

  it("太玄：有全文 allLines 时原版 builder 追加 [太玄经全文] 段", async () => {
    const result = fixtures.taixuan;
    expect(Array.isArray(result.taixuan?.allLines)).toBe(true);
    const text = buildManticPanelResultSnapshot("taixuan", result);
    expect(text).toContain("[太玄经全文]");
    expect(text).toContain("当值首：");
    // 全文逐条（真实条文）
    expect(text).toContain(String(result.taixuan.allLines[0].name));
    expect(text.split("◆ ").length - 1).toBe(result.taixuan.allLines.length);
  });

  it("无 snapshot 但有 sections 时：原版 builder 按 [段头] + label：value 排版（不丢段）", () => {
    for (const key of KEYS) {
      const result = fixtures[key];
      expect(Array.isArray(result.sections)).toBe(true);
      const panNoSnapshot = { sections: result.sections };
      const text = buildManticPanelResultSnapshot(key, panNoSnapshot);
      expect(text, `${key} sections 路径应有输出`).not.toBe("");
      for (const section of result.sections) {
        expect(text).toContain(`[${section.title}]`);
        const firstRow = (section.rows || [])[0];
        if (firstRow) expect(text).toContain(`${firstRow.label}：`);
      }
    }
  });

  it("守卫：只有元信息 / null / 数组 / 占位句 → 一律不产出文本、不写键", () => {
    for (const key of KEYS) {
      // 只有元信息的后端 Result（无 snapshot / 无 sections 行）
      const metaOnly = { source: "kinx", engine: "E", dateStr: "1990-01-01", capabilities: {} };
      expect(hasRealManticPanelResult(metaOnly)).toBe(false);
      expect(buildManticPanelResultSnapshot(key, metaOnly)).toBe("");
      expect(saveManticPanelResultSnapshot(key, metaOnly)).toBeNull();
      expect(loadTechniqueSnapshot(key)).toBeNull();
      // null / 数组 / 空 sections
      expect(buildManticPanelResultSnapshot(key, null)).toBe("");
      expect(buildManticPanelResultSnapshot(key, [])).toBe("");
      expect(buildManticPanelResultSnapshot(key, { sections: [{ title: "起盘", rows: [] }] })).toBe("");
    }
  });
});
