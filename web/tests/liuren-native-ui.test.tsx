import { describe, expect, it } from "vitest";
import { computeLiurenCase, previousMidTerm } from "../src/platform/liureng/compute";
import { Solar } from "lunar-javascript";

/**
 * 六壬真算法中气过宫检查。
 */
describe("大六壬真实起课", () => {
  it("中气过宫：由前一中气推月将（2026-10-17 在霜降前 → 秋分后辰将）", () => {
    const lunar = Solar.fromYmdHms(2026, 10, 17, 12, 0, 0).getLunar();
    expect(previousMidTerm(lunar).name).toBe("秋分");
    const computed = computeLiurenCase({ date: "2026-10-17", time: "12:00:00" });
    expect(computed.meta?.yue).toBe("辰");
  });
});
