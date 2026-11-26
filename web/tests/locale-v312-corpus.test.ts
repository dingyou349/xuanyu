import { describe, expect, it } from "vitest";
import { toHant } from "../src/locale/scriptConvert/hantConverter.js";
import guards from "./fixtures/locale-v312/hantGuardCombos.fixture.json";
import corpus from "./fixtures/locale-v312/hantRealCorpus.fixture.json";

describe("v3.12 reviewed conversion corpus", () => {
  it("matches all 3,215 reviewed boundary combinations", () => {
    const rows = Object.entries(guards);
    expect(rows).toHaveLength(3215);
    expect(rows.filter(([original, expected]) => toHant(original) !== expected)).toEqual([]);
  });

  it("keeps the upstream 1,717-row classical text corpus and its five known classifier limits", () => {
    const known = ["落地竟是只背", "原来是只裸身", "出来，一只能走", "出来,一只能走", "两只是真鹤"];
    const rows = corpus.rows as [string, number, string][];
    expect(rows).toHaveLength(1717);
    const misses: string[] = [];
    let classifiers = 0;
    let matched = 0;
    const unexpected: string[] = [];
    for (const [original, index, expected] of rows) {
      const actual = Array.from(toHant(original))[index];
      if (Array.from(original)[index] === "只" && expected === "隻") {
        classifiers++;
        if (actual === expected) matched++;
        else misses.push(original);
      } else if (actual !== expected) unexpected.push(original);
    }
    expect(matched / classifiers).toBeGreaterThanOrEqual(0.98);
    expect(unexpected).toEqual([]);
    expect(misses.filter(text => !known.some(part => text.includes(part)))).toEqual([]);
    expect(known.filter(part => !misses.some(text => text.includes(part)))).toEqual([]);
  });
});
