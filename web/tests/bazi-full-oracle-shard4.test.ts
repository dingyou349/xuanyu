import { expect, it } from "vitest";
import { BAZI_FULL_ORACLE_TOTAL, runBaziFullOracleSlice } from "./helpers/baziFullOracle";

// 原版 393 组金标按 case 区间分片，让 Vitest worker 并行执行。
it("Windows original full-object golden cases shard 4", () => {
  expect(BAZI_FULL_ORACLE_TOTAL).toBe(393);
  const { passed, fail, errors } = runBaziFullOracleSlice(297, 393);
  expect(errors, JSON.stringify(errors.slice(0, 15))).toEqual([]);
  expect(passed).toBe(96);
  expect(fail).toBe(0);
}, 120000);
