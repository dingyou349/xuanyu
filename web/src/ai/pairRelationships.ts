import { buildBaziHehunText, buildZiweiPairText } from "./pairChineseData";
import type { PairComputedResults } from "./pairContext";
import { baziMountParams } from "./baziMountSettings";
import { asRecord, effectiveZiweiPerson, sourceParams, type DataRecord } from "./pairComputationSources";

export const RELATIVE_KEYS = new Set(["relative", "synastry", "composite"]);

export async function computePairRelationships(args: {
  selfRec: DataRecord;
  partnerRec: DataRecord;
  selected: string[];
  calculated: PairComputedResults;
  signal?: AbortSignal;
  ziweiChart: (source: DataRecord, index: number) => Promise<{ params: DataRecord; result: unknown }>;
  publish: () => void;
}): Promise<void> {
  const { selfRec, partnerRec, selected, calculated, signal, ziweiChart, publish } = args;
  function relationship(key: string, title: string, builder: () => string) {
    try {
      calculated.relationships.push({ key: `relationship:${key}`, title, content: builder(), status: "ready" });
    } catch (error) {
      calculated.relationships.push({
        key: `relationship:${key}`,
        title,
        content: `未提供：${error instanceof Error ? error.message : String(error)}`,
        status: "missing",
      });
    }
    publish();
  }
  if (selected.includes("bazi") && calculated.self.bazi?.status === "ready" && calculated.partner.bazi?.status === "ready") {
    relationship("bazi", "使用技法：八字合婚（本人 × 对方）", () =>
      buildBaziHehunText(
        baziMountParams(sourceParams(selfRec, "bazi")),
        baziMountParams(sourceParams(partnerRec, "bazi")),
        { selfName: String(selfRec.name || "本人"), otherName: String(partnerRec.name || "对方") },
      ),
    );
  }
  if (selected.includes("ziwei") && calculated.self.ziwei?.status === "ready" && calculated.partner.ziwei?.status === "ready") {
    try {
      const [a, b] = await Promise.all([ziweiChart(selfRec, 0), ziweiChart(partnerRec, 1)]);
      if (signal?.aborted) throw Error("计算已取消");
      relationship("ziwei", "使用技法：紫微合盘（本人 × 对方）", () =>
        buildZiweiPairText(
          { ...effectiveZiweiPerson(selfRec, a.params), chart: asRecord(a.result).chart },
          { ...effectiveZiweiPerson(partnerRec, b.params), chart: asRecord(b.result).chart },
          { selfName: String(selfRec.name || "本人"), otherName: String(partnerRec.name || "对方") },
        ),
      );
    } catch (error) {
      if (signal?.aborted) throw Error("计算已取消");
      relationship("ziwei", "使用技法：紫微合盘（本人 × 对方）", () => {
        throw error;
      });
    }
  }
  for (const key of selected.filter((k) => RELATIVE_KEYS.has(k))) {
    const kind = key as "relative" | "synastry" | "composite";
    const title = `使用技法：${key === "relative" ? "合盘" : key === "composite" ? "组合盘" : "比较盘"}（本人 × 对方）`;
    try {
      const a = { ...sourceParams(selfRec, "astrology"), name: selfRec.name };
      const b = { ...sourceParams(partnerRec, "astrology"), name: partnerRec.name };
      const { computeRelativeMount } = await import("./relativeMountComputation");
      const result = await computeRelativeMount(a, b, kind, { signal });
      result.sections.forEach((section, index) =>
        calculated.relationships.push({
          key: `relationship:${key}${index ? `:${index}` : ""}`,
          title: key === "relative" ? `使用技法：合盘 · ${section.name}（本人 × 对方）` : title,
          content: section.contextContent ?? section.content,
          status: section.status,
        }),
      );
    } catch (error) {
      calculated.relationships.push({
        key: `relationship:${key}`,
        title,
        content: `未提供：${error instanceof Error ? error.message : String(error)}`,
        status: "missing",
      });
    }
    if (signal?.aborted) throw Error("计算已取消");
    publish();
  }
}
