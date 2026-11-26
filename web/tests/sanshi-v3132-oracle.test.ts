import { describe, expect, it } from "vitest";
import oracle from "./fixtures/sanshi-v3132-golden.json";
import { computeSanshiUnited } from "../src/platform/sanshi/compute";

// Independent synthetic output from tagged upstream JS; the local Taiyi
// algorithm still has known differences from the upstream backend.
describe("三式 3.13.2 时间口径来源对照", () => {
  it("64 组时区、时基和晚子时组合与上游本地算法一致", () => {
    expect(oracle.revision).toBe("af88b0de95796e3b3024ca9f7709bd5312a96f7e");
    expect(oracle.cases).toHaveLength(64);
    for (const row of oracle.cases) {
      const result = computeSanshiUnited(row.input);
      const context = JSON.stringify(row.input);
      expect(result.nongli?.birth, context).toBe(row.qimen.birth);
      expect(result.dunjia?.ganzhi, context).toMatchObject(row.qimen.pillars);
      expect(result.dunjia?.realSunTime, context).toBe(row.solarTime);
      expect(result.taiyi, context).toMatchObject(row.taiyi);
    }
  });
});
