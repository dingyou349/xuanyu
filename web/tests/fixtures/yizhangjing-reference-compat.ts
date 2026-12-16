import { expect } from "vitest";

// The reference engine has two mismatched data keys. Assert the intentional
// corrections independently, then restore only those rows for exact comparison
// with the unchanged reference models and snapshot hashes.
const corrections: Record<string, { traits: string; prevLife: string[] }> = {
  畜生道: {
    traits: "有成有败、多起伏、喜怒无常、独断独行、自我意识强，易招挫败。",
    prevLife: ["天破＝草食温驯动物", "天刃＝肉食动物"],
  },
  修羅道: {
    traits: "性刚好斗好胜、难纳建言、智慧能力出众但我执太重、自私。",
    prevLife: ["天奸＝奸诈好斗之修罗", "天艺＝技艺出众之修罗"],
  },
};

export function modelForYizhangjingReference(model: any): any {
  return {
    ...model,
    daoRows: model.daoRows.map((row: any) => {
      const corrected = corrections[row.dao];
      if (!corrected) return row;
      expect(row.traits, `${row.dao} 特质`).toBe(corrected.traits);
      expect(row.prevLife, `${row.dao} 前世`).toEqual(corrected.prevLife);
      return { ...row, traits: "", prevLife: [] };
    }),
  };
}

export function textForYizhangjingReference(text: string): string {
  return text.split("\n").map((line) => {
    const match = /^(畜生道|修罗道|阿修罗道)×(\d+)：(.*)$/.exec(line);
    if (!match) return line;
    const corrected = corrections[match[1] === "畜生道" ? "畜生道" : "修羅道"];
    expect(match[3], `${match[1]} 快照`).toBe(`${corrected.traits}　前世：${corrected.prevLife.join("；")}`);
    return `${match[1]}×${match[2]}：—`;
  }).join("\n");
}
