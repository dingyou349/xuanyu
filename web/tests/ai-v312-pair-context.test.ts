import { beforeEach, describe, expect, it } from "vitest";
import { extractChartTechniqueContext } from "../src/aiTechniqueContext";
import { __resetAiSnapshots, registerAiSnapshot } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots, saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { buildPairTechniqueContext, buildSingleTechniqueContext, sourceSignature } from "../src/ai/pairContext";

const self = { id: "a", name: "张三", kind: "astrology", params: { date: "1990-05-18", time: "10:00:00" }, result: { objects: { Sun: { sign: "Aries", lon: 10 } } } };

beforeEach(() => { __resetAiSnapshots(); __resetTechniqueSnapshots(); });

describe("v3.12 双盘上下文取数边界", () => {
  it("严格取数时不把另一张盘的最新持久化快照或挂载快照送出", () => {
    saveTechniqueSnapshot("primarydirect", "李四专属主限结果");
    registerAiSnapshot("other", () => ({ id: "other", title: "李四", text: "李四专属挂载快照" }));
    const result = (extractChartTechniqueContext as any)(self, ["natal", "primarydirect"], { snapshots: [], includeMountedSnapshots: false });
    expect(result.fullText).not.toContain("李四专属");
    expect(result.missingTechniques).toContain("星运-主限法");
    expect(result.fullText).toContain("白羊座");
  });
  it("无对方时与单盘输出一致", () => {
    const pair = buildPairTechniqueContext(self, null, ["natal"]);
    expect(pair).toEqual(buildSingleTechniqueContext(self, ["natal"]));
    const source = extractChartTechniqueContext(self, []).fullText;
    const raw = extractChartTechniqueContext(self, ["natal"]).fullText.slice(source.length).trim();
    expect(pair.layers).toMatchObject([{ key: "natal", status: "ready", content: raw }]);
  });
  it("印度盘和本命盘不能以相同 objects 结构冒充另一盘型的直接结果", () => {
    const india = { ...self, kind: "india", result: { chart: { objects: [{ id: "Sun", sign: "Aries", lon: 10 }] } } };
    const result = buildPairTechniqueContext(india, { ...india, id: "b", name: "李四" }, ["natal", "hellenastro"]);
    expect(result.layers.filter((layer) => layer.key.startsWith("technique:")).map((layer) => layer.status)).toEqual(["missing", "missing", "missing", "missing"]);
    expect(result.techniquesUsed).toEqual([]);
    expect(result.missingTechniques).toHaveLength(4);
    expect(result.fullText).not.toContain("白羊座");
    const derived = buildPairTechniqueContext(self, { ...self, id: "b" }, ["hellenastro"]);
    expect(derived.techniquesUsed).toEqual([]);
  });
  it("同一技法相邻排列、明确归属、无结果的技法如实缺失", () => {
    const partner = { ...self, id: "b", name: "李四", params: { date: "1992-03-07", time: "08:30:00" }, result: { objects: { Moon: { sign: "Taurus", lon: 35 } } } };
    const result = buildPairTechniqueContext(self, partner, ["natal", "bazi"]);
    expect(result.fullText).toContain("本人「张三」与对方「李四」");
    expect(result.layers.map((item) => item.key)).toEqual(["source", "partner-source", "technique:natal", "technique:natal@partner", "technique:bazi", "technique:bazi@partner"]);
    const mine = result.layers.find((item) => item.key === "technique:natal")!;
    const theirs = result.layers.find((item) => item.key === "technique:natal@partner")!;
    expect(mine.content).toContain("白羊座");
    expect(mine.content).not.toContain("金牛座");
    expect(theirs.content).toContain("金牛座");
    expect(theirs.content).not.toContain("白羊座");
    expect(result.layers.find((item) => item.key === "technique:bazi")?.status).toBe("missing");
    expect(result.fullText).not.toContain("按万年历农历精确推衍");
  });
  it("两人共享预算公平，长快照不会挤掉对方，source签名区分同日不同时刻", () => {
    const partner = { ...self, id: "b", name: "李四", params: { ...self.params, time: "11:00:00" } };
    expect(sourceSignature(partner)).not.toBe(sourceSignature(self));
    saveTechniqueSnapshot("primarydirect", "甲".repeat(15000), { sourceSignature: sourceSignature(self) });
    const result = buildPairTechniqueContext(self, partner, ["primarydirect"], { budgetChars: 2400 });
    expect(result.fullText.length).toBeLessThanOrEqual(2400);
    expect(result.layers.find((item) => item.key === "technique:primarydirect")?.clipped).toBe(true);
    expect(result.layers.find((item) => item.key === "technique:primarydirect@partner")?.status).toBe("missing");
    expect(result.fullText).toContain("对方·李四");
    expect(result.fullText).toContain("未提供");
  });
  it("相同生辰但流派设置不同的快照不串用，两个长结果获得相等份额", () => {
    const partner = { ...self, id: "b", name: "李四", settings: { after23NewDay: 0 } };
    const mine = { ...self, settings: { after23NewDay: 1 } };
    expect(sourceSignature(partner)).not.toBe(sourceSignature(mine));
    saveTechniqueSnapshot("primarydirect", "本人真值".repeat(4000), { sourceSignature: sourceSignature(mine) });
    saveTechniqueSnapshot("primarydirchart", "对方真值".repeat(4000), { sourceSignature: sourceSignature(partner) });
    const result = buildPairTechniqueContext(mine, partner, ["primarydirect"], { budgetChars: 4000 });
    const a = result.layers.find((layer) => layer.key === "technique:primarydirect")!;
    const b = result.layers.find((layer) => layer.key === "technique:primarydirect@partner")!;
    expect(a.status).toBe("ready"); expect(b.status).toBe("ready");
    expect(Math.abs(a.content.length - b.content.length)).toBeLessThan(30);
    expect(a.content).not.toContain("对方真值"); expect(b.content).not.toContain("本人真值");
    expect(result.fullText).toContain('"after23NewDay":0');
  });
});
