import { describe, expect, it } from "vitest";
import {
  ANALYSIS_CASE_TECHNIQUES,
  ANALYSIS_CHART_TECHNIQUES,
  ANALYSIS_TECHNIQUE_LABELS,
  ORIGINAL_MOUNTABLE_TECHNIQUES,
  TIME_CASTABLE_DIVINATION,
  getTechniqueAliasList,
  originalTechniqueLabel,
} from "../src/ai/originalTechniqueRegistry";
import {
  DEFAULT_TECHNIQUE_KEYS,
  ORIGINAL_COVERED_BY_CORE,
  ORIGINAL_SNAPSHOT_TECHNIQUES,
  SUPPORTED_TECHNIQUES,
} from "../src/aiTechniqueContext";

/**
 * 本项目 AI 挂载入口、核心映射、中文名和别名。
 * 全部 3.14 目录的独立来源核验另见 ai-technique-catalog-v314.test.ts。
 */

describe("星阙 AI 技法注册表（3.14）", () => {
  it("标签表覆盖原版 100+ 技法键，关键条目与原文一致", () => {
    expect(Object.keys(ANALYSIS_TECHNIQUE_LABELS).length).toBeGreaterThanOrEqual(100);
    expect(ANALYSIS_TECHNIQUE_LABELS.astrochart).toBe("星盘");
    expect(ANALYSIS_TECHNIQUE_LABELS.firdaria).toBe("星运-法达星限");
    expect(ANALYSIS_TECHNIQUE_LABELS.timelords).toBe("星运-时主轮转");
    expect(ANALYSIS_TECHNIQUE_LABELS.qizhengkin).toBe("七政四余（七政）");
    expect(ANALYSIS_TECHNIQUE_LABELS.sixyao).toBe("六爻");
    expect(ANALYSIS_TECHNIQUE_LABELS.guice).toBe("皇极轨策");
    expect(originalTechniqueLabel("dunjia")).toBe("奇门遁甲");
  });

  it("命盘类 / 事盘类 / 时间确定式列表保持原版规模与内容", () => {
    expect(ANALYSIS_CHART_TECHNIQUES.length).toBe(65);
    expect(ANALYSIS_CASE_TECHNIQUES.length).toBe(25);
    expect(ANALYSIS_CHART_TECHNIQUES).toContain("astrochart");
    expect(ANALYSIS_CHART_TECHNIQUES).toContain("relative");
    expect(ANALYSIS_CHART_TECHNIQUES).toEqual(expect.arrayContaining(["neroman", "bezzafigure", "jayprofection", "michon", "timelords", "transformchart", "zodiacsystems"]));
    expect(ANALYSIS_CASE_TECHNIQUES).toContain("liureng");
    expect(ANALYSIS_CASE_TECHNIQUES).toContain("tarot");
    expect(TIME_CASTABLE_DIVINATION).toEqual([
      "liureng", "jinkou", "qimen", "taiyi", "sanshiunited", "horary", "election",
    ]);
    expect(ORIGINAL_MOUNTABLE_TECHNIQUES.length).toBe(88);
  });

  it("原版别名解析：liuyao/guazhan→sixyao、dunjia→qimen、locastro/chart13→astrochart_like、jieqichart→jieqi", () => {
    expect(getTechniqueAliasList("guazhan")[0]).toBe("sixyao");
    expect(getTechniqueAliasList("dunjia")[0]).toBe("qimen");
    expect(getTechniqueAliasList("germanytech")[0]).toBe("germany");
    expect(getTechniqueAliasList("relativechart")[0]).toBe("relative");
    expect(getTechniqueAliasList("locastro")).toContain("astrochart_like");
    expect(getTechniqueAliasList("chart13")).toContain("astrochart_like");
    expect(getTechniqueAliasList("jieqichart")[0]).toBe("jieqi");
    expect(getTechniqueAliasList("calendar")).toEqual(
      expect.arrayContaining(["calendar-huangli", "calendar-tongshu", "calendar-rizi"]),
    );
  });

  it("原版每个可挂载技法键都能在 AI 挂载目录里找到（核心构建器或模块快照入口）", () => {
    const keys = new Set(SUPPORTED_TECHNIQUES.map((item) => item.key));
    const coveredByCore = new Set(Object.keys(ORIGINAL_COVERED_BY_CORE));
    const coveredBySnapshot = new Set(
      ORIGINAL_SNAPSHOT_TECHNIQUES.map((item) => item.originalKey).filter(Boolean) as string[],
    );
    const unexplained = ORIGINAL_MOUNTABLE_TECHNIQUES.filter(
      (key) => !keys.has(key) && !coveredByCore.has(key) && !coveredBySnapshot.has(key),
    );
    expect(
      unexplained,
      `原版技法键未出现在 AI 挂载目录：${unexplained.join(", ")}`,
    ).toEqual([]);
  });

  it("挂载目录无重复 key，默认四技法仍然存在", () => {
    const keys = SUPPORTED_TECHNIQUES.map((item) => item.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of DEFAULT_TECHNIQUE_KEYS) expect(keys).toContain(key);
    // 原版补充条目必须带 originalKey，且标签来自原版标签表
    for (const item of ORIGINAL_SNAPSHOT_TECHNIQUES) {
      expect(item.originalKey).toBeTruthy();
      expect(item.name).toBe(originalTechniqueLabel(String(item.originalKey)));
    }
  });
});



