import { afterEach, describe, expect, it } from "vitest";
import { __resetTechniqueSnapshots, invalidateTechniqueSnapshot, listTechniqueSnapshots, loadTechniqueSnapshot,
  resolveTechniqueSnapshot, resolveTechniqueSnapshotForChart, saveTechniqueSnapshot, TECHNIQUE_SNAPSHOT_STORAGE_PREFIX } from "../src/ai/techniqueSnapshots";
import { extractChartTechniqueContext } from "../src/aiTechniqueContext";
import { buildPairTechniqueContext, buildSingleTechniqueContext, sourceSignature } from "../src/ai/pairContext";
import { buildAiSendContext } from "../src/ai/aiSendContext";
import { DEFAULT_ADVANCED_SETTINGS } from "../src/ai/aiWorkspaceStore";

/**
 * AI 挂载对齐（原版 buildTechniqueContext 行为）：
 * 选中原版技法键时，若该技法页已保存真实结果快照，就把它注入上下文；
 * 尚未成盘则列入 missingTechniques 并在提示词里明确要求不得臆测。
 */

const chart = {
  name: "对齐样例",
  kind: "astrology",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
  result: {
    objects: { Sun: { sign: "Capricorn", signLon: 10.5, house: 10 }, Moon: { sign: "Aquarius", signLon: 28.8, house: 11 } },
    houses: [{ sign: "Aries", cusp: 15.2 }],
    aspects: [],
  },
};

afterEach(() => __resetTechniqueSnapshots());

describe("AI 上下文按原版技法键挂载模块快照", () => {
  it("请求附带的西洋宫制使用盘面相同的代码和极区回退名称", () => {
    const alcabitus = { ...chart, params: { ...chart.params, hsys: "1" } };
    const placidus = {
      ...chart, params: { ...chart.params, hsys: 3 },
      result: { ...chart.result, houses: [{ ...chart.result.houses[0], hsysFallback: "Porphyry" }] },
    };
    expect(buildSingleTechniqueContext(alcabitus, []).sourceText).toContain("分宫制：Alcabitus");
    expect(buildSingleTechniqueContext(placidus, []).sourceText).toContain("分宫制：Placidus→回退Porphyry");
  });

  it("同源快照在问策、工作台 AI 和双盘中挂入相同的参考正文", () => {
    const body = "[推运正文]\n星位与运限";
    const signature = sourceSignature(chart);
    const record = saveTechniqueSnapshot("solararc", body, { sourceSignature: signature })!;
    const partner = { ...chart, name: "合成对方", params: { ...chart.params, longitude: 121 } };
    const snapshots = [record];
    const contexts = [
      buildSingleTechniqueContext(chart, ["solararc"], { snapshots }),
      buildPairTechniqueContext(chart, null, ["solararc"], { snapshots, requiredSourceSignature: signature }),
      buildPairTechniqueContext(chart, partner, ["solararc"], { snapshots }),
    ];
    for (const context of contexts) {
      expect(context.layers.find(layer => ["solararc", "technique:solararc"].includes(layer.key))?.content).toBe(body);
      const request = buildAiSendContext({
        userPrompt: "合成问题", techniqueText: context.fullText, techniqueSource: context.budgetSource,
        materials: [], conversationMessages: [], template: null, settings: DEFAULT_ADVANCED_SETTINGS,
      });
      expect(request.messages[0]?.content.split(body)).toHaveLength(2);
      expect(request.messages[0]?.content).not.toContain("原版技法模块快照");
      expect(request.messages[0]?.content).not.toContain(record.createdAt);
    }
  });

  it("已保存快照 → 注入上下文并以原版中文名作标题", () => {
    saveTechniqueSnapshot("solararc", "太阳弧：本命太阳顺行推进至摩羯 12°31′，触发第 10 宫。", {
      source: "astro/direction",
      sourceSignature: sourceSignature(chart),
    });
    const ctx = extractChartTechniqueContext(chart, ["natal", "solararc"]);
    expect(ctx.fullText).toContain("【星运-太阳弧】");
    expect(ctx.fullText).toContain("摩羯 12°31′");
    expect(ctx.techniquesUsed).toContain("星运-太阳弧");
    expect(ctx.missingTechniques ?? []).not.toContain("星运-太阳弧");
    const other = { ...chart, params: { ...chart.params, longitude: 121 } };
    expect(extractChartTechniqueContext(other, ["solararc"]).fullText).not.toContain("摩羯 12°31′");
    saveTechniqueSnapshot("solararc", "来源不明的太阳弧快照");
    expect(extractChartTechniqueContext(chart, ["solararc"]).fullText).not.toContain("来源不明的太阳弧快照");
  });

  it("别名键同样命中：guazhan 读 sixyao 快照、dunjia 读 qimen 快照", () => {
    saveTechniqueSnapshot("sixyao", "六爻：地天泰，世应三合。", { sourceSignature: sourceSignature(chart) });
    saveTechniqueSnapshot("qimen", "奇门：阳遁二局，值符天禽。");
    const ctx = extractChartTechniqueContext(chart, ["sixyao", "qimen", "triplicityrulers"]);
    expect(ctx.fullText).toContain("六爻");
    expect(ctx.fullText).toContain("地天泰");
    // 三分主星没有快照 → 如实计入未成盘，其余已挂载技法不受影响
    expect(ctx.summary).toContain("尚未成盘");
    expect(ctx.summary).toContain("星运-三分主星");
  });

  it("主限别名优先排除其他命盘，再寻找属于当前命盘的快照", () => {
    const other = { ...chart, params: { ...chart.params, longitude: 121 } };
    const wrong = saveTechniqueSnapshot('primarydirect', '其他命盘的主限表', { sourceSignature: sourceSignature(other) })!;
    const right = saveTechniqueSnapshot('primarydirchart', '当前命盘的主限法盘', { sourceSignature: sourceSignature(chart) })!;
    expect(resolveTechniqueSnapshotForChart('primarydirect', chart)?.content).toBe(right.content);
    for (const options of [{includeMountedSnapshots:false}, {snapshots:[wrong,right],includeMountedSnapshots:false}]) {
      const context=extractChartTechniqueContext(chart, ['primarydirect'], options);
      expect(context.fullText).toContain(right.content);
      expect(context.fullText).not.toContain(wrong.content);
    }
  });

  it.each([
    ['primarydirect','direction'],
    ['zodialrelease','zodiacrelease'],
    ['decennials','decennial'],
  ])("%s 的旧别名 %s 同样必须属于当前命盘", (key,alias) => {
    saveTechniqueSnapshot(alias, '未标记来源的旧记录');
    expect(resolveTechniqueSnapshotForChart(key,chart)).toBeNull();
    const other={...chart,params:{...chart.params,longitude:121}};
    saveTechniqueSnapshot(alias, '其他命盘的旧记录', {sourceSignature:sourceSignature(other)});
    expect(resolveTechniqueSnapshotForChart(key,chart)).toBeNull();
    saveTechniqueSnapshot(alias, '当前命盘的别名记录', {sourceSignature:sourceSignature(chart)});
    expect(resolveTechniqueSnapshotForChart(key,chart)?.content).toBe('当前命盘的别名记录');
  });

  it("未成盘技法进入 missingTechniques，摘要点名且不编造内容", () => {
    const ctx = extractChartTechniqueContext(chart, ["natal", "firdaria", "triplicityrulers"]);
    expect(ctx.missingTechniques).toEqual(
      expect.arrayContaining(["星运-三分主星"]),
    );
    expect(ctx.summary).toContain("尚未成盘");
    expect(ctx.summary).toContain("星运-三分主星");
    expect(ctx.fullText).not.toContain("【星运-三分主星】");
  });

  it("核心结构化技法不重复挂载（natal 不读 astrochart 模块快照）", () => {
    saveTechniqueSnapshot("astrochart", "星盘模块快照：太阳摩羯 10°28′。");
    const ctx = extractChartTechniqueContext(chart, ["natal"]);
    expect(ctx.fullText).not.toContain("星盘模块快照");
    expect(ctx.fullText).toContain("太阳 ☉");
  });

  it("黄道星释入口只挂载属于当前盘的真实快照，缺失时明确报告", () => {
    const missing = extractChartTechniqueContext(chart, ["zodiacalrelease"]);
    expect(missing.missingTechniques).toContain("黄道释放 (Zodiacal Release)");
    saveTechniqueSnapshot("zodialrelease", "基于牡羊推运：L1 1990-01-01", { sourceSignature: sourceSignature(chart) });
    const ready = extractChartTechniqueContext(chart, ["zodiacalrelease", "zodialrelease"]);
    expect(ready.fullText.match(/基于牡羊推运/g)).toHaveLength(1);
    expect(ready.techniquesUsed).toContain("黄道释放 (Zodiacal Release)");
    expect(ready.missingTechniques).toEqual([]);
    const other = { ...chart, params: { ...chart.params, longitude: 121 } };
    const stale = extractChartTechniqueContext(other, ["zodiacalrelease"]);
    expect(stale.fullText).not.toContain("基于牡羊推运");
    expect(stale.missingTechniques).toContain("黄道释放 (Zodiacal Release)");
    saveTechniqueSnapshot("zodialrelease", "无法确认归属的旧快照");
    expect(extractChartTechniqueContext(chart, ["zodiacalrelease"]).fullText).not.toContain("无法确认归属的旧快照");
  });

  it("失效快照保留原文但不向消费者提供，新结果恢复可用并持久化状态", () => {
    saveTechniqueSnapshot("zodialrelease", "上一份真实结果");
    invalidateTechniqueSnapshot("zodialrelease");
    expect(loadTechniqueSnapshot("zodialrelease")?.content).toBe("上一份真实结果");
    expect(resolveTechniqueSnapshot("zodialrelease")).toBeNull();
    expect(listTechniqueSnapshots().some(record=>record.module==="zodialrelease")).toBe(false);
    expect(JSON.parse(localStorage.getItem(TECHNIQUE_SNAPSHOT_STORAGE_PREFIX+"zodialrelease")!).invalidated).toBe(true);
    saveTechniqueSnapshot("zodialrelease", "新真实结果");
    expect(resolveTechniqueSnapshot("zodialrelease")?.content).toBe("新真实结果");
    expect(listTechniqueSnapshots().some(record=>record.module==="zodialrelease")).toBe(true);
    expect(JSON.parse(localStorage.getItem(TECHNIQUE_SNAPSHOT_STORAGE_PREFIX+"zodialrelease")!).invalidated).toBeUndefined();
  });

  it("法达星限使用当前命盘的实算周期，缺少快照时不把原理介绍当作计算结果", () => {
    const missing=extractChartTechniqueContext(chart,["firdaria"]);
    expect(missing.missingTechniques).toContain("法达星限推运 (Firdaria)");
    expect(missing.fullText).not.toContain("依据太阳地平线上/下判定昼夜盘");
    saveTechniqueSnapshot("firdaria","真实法达主限：太阳 1990-01-01",{sourceSignature:sourceSignature(chart)});
    const ready=extractChartTechniqueContext(chart,["firdaria"]);
    expect(ready.fullText).toContain("真实法达主限：太阳 1990-01-01");
    expect(ready.missingTechniques).toEqual([]);
    const other={...chart,params:{...chart.params,longitude:121}};
    expect(extractChartTechniqueContext(other,["firdaria"]).fullText).not.toContain("真实法达主限");
  });

  it("小限法只挂载当前命盘的实际计算，缺失或来源不符时明确报告", () => {
    const missing=extractChartTechniqueContext(chart,["profection"]);
    expect(missing.missingTechniques).toContain("年限法 (Profection)");
    expect(missing.fullText).not.toContain("以上升点为起岁");
    saveTechniqueSnapshot("profection","月小限（自月亮）：双子 · 第 3 宫",{sourceSignature:sourceSignature(chart)});
    const ready=extractChartTechniqueContext(chart,["profection"]);
    expect(ready.fullText).toContain("月小限（自月亮）：双子 · 第 3 宫");
    expect(ready.techniquesUsed).toContain("年限法 (Profection)");
    expect(ready.missingTechniques).toEqual([]);
    const other={...chart,params:{...chart.params,longitude:121}};
    expect(extractChartTechniqueContext(other,["profection"]).missingTechniques).toContain("年限法 (Profection)");
    saveTechniqueSnapshot("profection","无法确认来源的旧小限");
    expect(extractChartTechniqueContext(chart,["profection"]).fullText).not.toContain("无法确认来源的旧小限");
  });

  it.each([
    ["solarreturn","太阳回归日返照 (Solar Return)"],
    ["lunarreturn","星运-月亮返照"],
  ])("%s 仅挂载当前命盘的返照快照", (key,label) => {
    expect(extractChartTechniqueContext(chart,[key]).missingTechniques).toContain(label);
    saveTechniqueSnapshot(key,"真实返照：2027-01-01 11:37:37",{sourceSignature:sourceSignature(chart)});
    const ready=extractChartTechniqueContext(chart,[key]);
    expect(ready.fullText).toContain("真实返照：2027-01-01 11:37:37");
    expect(ready.techniquesUsed).toContain(label);
    const other={...chart,params:{...chart.params,longitude:121}};
    expect(extractChartTechniqueContext(other,[key]).missingTechniques).toContain(label);
    saveTechniqueSnapshot(key,"来源未知的旧返照");
    expect(extractChartTechniqueContext(chart,[key]).fullText).not.toContain("来源未知的旧返照");
  });
});
