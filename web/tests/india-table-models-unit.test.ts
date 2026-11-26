/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { buildYogaTableLines, buildExtraTableLines, buildTransitEventLines } from "../src/platform/india/indiaTableText";
import oracle from "./fixtures/ashtakoota-v314.json";
import { calculateAshtakoota } from "../src/platform/relative/ashtakoota";
import { INDIA_AYANAMSA_OPTIONS, INDIA_HOUSE_SYSTEM_OPTIONS, normalizeIndiaAyanamsa, normalizeIndiaHouseSystem } from "../src/renderers/vedic/vedicConstants";

describe("india-table-text-v314", () => {
const fixture=JSON.parse(readFileSync(resolve(process.cwd(),'tests/fixtures/india-table-text-v314.json'),'utf8'));
describe('v3.14 Indian table text: independently executed reference builders',()=>{
  it('retains both classic and improved results, table cells and all seven sphuta positions',()=>{
    for(const sample of fixture.cases){
      expect(buildExtraTableLines(sample.extra),sample.name).toEqual(sample.extraLines);
      expect(buildYogaTableLines(sample.yoga),sample.name).toEqual(sample.yogaLines);
    }
  });
  it('formats the selected window, reverse ingress, empty windows and the exact 200-row export cap',()=>{
    for(const sample of fixture.transits)expect(buildTransitEventLines(sample.entry),sample.name).toEqual(sample.lines);
  });
  it('does not invent text for unavailable results',()=>{
    for(const value of [null,undefined,{}, {available:false}]){
      expect(buildYogaTableLines(value)).toEqual([]);
      expect(buildExtraTableLines(value)).toEqual([]);
      expect(buildTransitEventLines(value)).toEqual([]);
    }
  });
  it('keeps source evidence for each verbatim formatter slice',()=>{
    const metadata=JSON.parse(readFileSync(resolve(process.cwd(),'tests/fixtures/india-table-text-v314-source.json'),'utf8'));
    const port=readFileSync(resolve(process.cwd(),'src/platform/india/indiaTableText.ts'),'utf8');
    const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
    expect(hash(port)).toBe(metadata.vendoredSha256);
    const fragments=port.slice(metadata.prelude.length).split('\n');
    expect(fragments.length).toBeGreaterThan(1);
    let remaining=port.slice(metadata.prelude.length);
    for(let i=0;i<metadata.fragments.length;i++){
      const next=metadata.fragments[i+1]?.start;
      const end=next?remaining.indexOf(next):remaining.length;
      const part=remaining.slice(0,end-(next?1:0));
      expect(hash(part)).toBe(metadata.fragments[i].sha256);
      remaining=remaining.slice(end);
    }
  });
});
});

describe("ashtakoota-v314", () => {
describe("3.14 八重合评分", () => {
  it("与参考端全部 108 × 108 个月宿足位的两套分数和化解条件一致", () => {
    const actual = oracle.positions.flatMap(groom => oracle.positions.map(bride => {
      const result = calculateAshtakoota(groom, bride);
      return [...result.rows.map(row => [row.score, row.classic]),
        result.doshas[0].cancel, result.doshas[1].cancel];
    }));
    expect(actual).toEqual(oracle.scores);
  });

  it("处理跨零点和宿界，并拒绝无效黄经", () => {
    expect(calculateAshtakoota(-1, 360)).toEqual(calculateAshtakoota(359, 0));
    expect(calculateAshtakoota(360 / 27, 0).groomNakshatra).toBe(2);
    expect(() => calculateAshtakoota(NaN, 0)).toThrow();
    expect(() => calculateAshtakoota(0, Infinity)).toThrow();
  });
});
});

describe("vedic-original-settings-parity", () => {
describe("India source-house and ayanamsa menu parity", () => {
  it("offers all 24 genuine original India house modes with unique numeric codes", () => {
    const codes = INDIA_HOUSE_SYSTEM_OPTIONS.map(x => x.value);
    expect(codes).toHaveLength(24);
    expect(new Set(codes).size).toBe(24);
    expect(codes.every(v => Number.isInteger(v) && v !== 1)).toBe(true);
    for (const code of [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]) {
      expect(codes).toContain(code);
      expect(normalizeIndiaHouseSystem(code)).toBe(code);
      expect(normalizeIndiaHouseSystem(String(code))).toBe(code);
    }
  });
  it.each([
    ["W", 0], ["S", 7], ["E", 5], ["P", 3],
    ["K", 4], ["O", 9], ["R", 2], ["C", 10],
    ["B", 8], ["T", 13], ["M", 11], ["X", 12],
    ["V", 6], ["H", 15], ["U", 19], ["A", 14],
    ["D", 14],
  ])("migrates legacy desktop/mobile house selector %s to original code %s", (old, code) => {
    expect(normalizeIndiaHouseSystem(old)).toBe(code);
  });
  it("presents all 47 original sidereal modes, not a tropical option that silently maps to Lahiri", () => {
    const modes = INDIA_AYANAMSA_OPTIONS.map(x => x.value);
    expect(modes).toHaveLength(47);
    expect(new Set(modes).size).toBe(47);
    for (const code of ["lahiri", "krishnamurti", "true_citra", "fagan_bradley", "lahiri_icrc"]) {
      expect(modes).toContain(code);
      expect(normalizeIndiaAyanamsa(code)).toBe(code);
    }
    expect(modes).not.toContain("true_chitra");
    expect(modes).not.toContain("tropical");
    expect(normalizeIndiaAyanamsa("true_chitra")).toBe("true_citra");
  });
});
});
