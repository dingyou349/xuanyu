import { describe, expect, it } from "vitest";
import oracle from "./fixtures/monomoiria-triplicity-oracle.json";
import { monomoiriaTriplicityLord } from "../src/renderers/deck/astroDeckConstants";

/**
 * 单度主星「三分序（保罗式）」= 原版 monomoiriaTriplicity.js 逐字执行金标。
 * 金标由 scripts/generate-monomoiria-triplicity-oracle.cjs 从未改动的原版
 * 源码（sha256 见 fixture）在真实 JS 引擎中导出，覆盖全周 0.1° 网格 × 昼夜 7224 例。
 */
describe("单度主星三分序 · 原版逐字金标", () => {
  it("全量 7224 例与原版输出逐例相等", () => {
    const mismatches: string[] = [];
    for (const c of oracle.cases) {
      const got = monomoiriaTriplicityLord(c.lon, c.isDiurnal);
      if (got !== c.lord) {
        mismatches.push(`lon=${c.lon} diurnal=${c.isDiurnal}: 期望 ${c.lord} 实得 ${got}`);
      }
    }
    expect(mismatches.slice(0, 10)).toEqual([]);
  });

  it("原版样例锚点：白羊 0° 昼=太阳；白羊 5° 昼=金星；天秤 20.5° 昼=土星", () => {
    expect(monomoiriaTriplicityLord(0, true)).toBe("Sun");
    expect(monomoiriaTriplicityLord(5, true)).toBe("Venus");
    expect(monomoiriaTriplicityLord(200.5, true)).toBe("Saturn");
  });
});
