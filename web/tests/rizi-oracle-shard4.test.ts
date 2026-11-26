import { expect, it } from "vitest";
import { RIZI_CASES, runRiziCase } from "./helpers/riziOracle";

it("日子馆原版金标 cases 78-101", () => {
  let passed = 0;
  const failures: string[] = [];
  for (const item of RIZI_CASES.slice(78, 101)) {
    const got = runRiziCase(item);
    if (JSON.stringify(got) !== JSON.stringify(item.expected)) {
      failures.push(`${item.fn} ${JSON.stringify(item.args).slice(0, 80)}`);
    } else {
      passed += 1;
    }
  }
  expect(failures.slice(0, 5)).toEqual([]);
  expect(passed).toBe(23);
}, 180000);
