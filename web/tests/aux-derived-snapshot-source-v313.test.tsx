import { beforeEach, describe, expect, it } from "vitest";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshotForChart, saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { sourceSignature } from "../src/ai/sourceIdentity";
import { relocationExtrasFingerprint } from "../src/ai/relocationSettings";

const natal = { kind: "astrology", params: { date: "2000/01/01", time: "12:00:00", zone: "+08:00", lat: "39n54", lon: "116e24" } };
const other = { ...natal, params: { ...natal.params, date: "2001/01/01" } };
beforeEach(() => { __resetTechniqueSnapshots(); localStorage.clear(); });
describe("辅盘快照的本命来源", () => {
  it.each(["hellenastro", "dwadasamsa", "harmonic", "draconic", "relocation"])("%s 只允许同一来源读取", key => {
    saveTechniqueSnapshot(key, "实际派生盘", { sourceSignature: sourceSignature(natal),
      ...(key === "relocation" ? { relocationParams: natal.params, relocationExtrasFingerprint: relocationExtrasFingerprint(natal.params) } : {}) });
    expect(resolveTechniqueSnapshotForChart(key, natal)?.content).toBe("实际派生盘");
    expect(resolveTechniqueSnapshotForChart(key, other)).toBeNull();
    expect(resolveTechniqueSnapshotForChart(key, null)).toBeNull();
  });
  it("重置盘缺少设置来源时仍拒绝挂载", () => {
    saveTechniqueSnapshot("relocation", "旧重置盘", { sourceSignature: sourceSignature(natal) });
    expect(resolveTechniqueSnapshotForChart("relocation", natal)).toBeNull();
  });
  it.each(["hellenastro", "dwadasamsa"])("%s 的旧无来源记录不能挂载", key => {
    saveTechniqueSnapshot(key, "旧记录");
    expect(resolveTechniqueSnapshotForChart(key, natal)).toBeNull();
  });
});
