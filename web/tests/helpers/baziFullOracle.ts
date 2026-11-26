import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { vi } from "vitest";
import { computeBazi } from "../../src/platform/offlineCalculationEngine";

const oracle = JSON.parse(readFileSync(resolve(process.cwd(), "src-tauri/test-data/bazi-ui-oracle.json"), "utf8"));
// Keep the historical full-object oracle, but take the four natal god lists
// from the independently executed 3.13.2 upstream implementation.
const godsV3132 = JSON.parse(readFileSync(resolve(process.cwd(),
  "../rust/horosa-bazi/test-data/bazi-natal-gods-v3132.json"), "utf8"));
const cache = new Map<number, any>();

function dec(i: number): any {
  if (cache.has(i)) return cache.get(i);
  const n = oracle.nodes[i];
  if ("atom" in n) return n.atom;
  const out: any = n.array ? [] : {};
  cache.set(i, out);
  if (n.array) n.array.forEach((v: number) => out.push(dec(v)));
  else n.object.forEach(([k, v]: [string, number]) => (out[k] = dec(v)));
  return out;
}

function diff(a: any, b: any, base = "", out: string[] = []): string[] {
  if (out.length > 10) return out;
  if (a === b) return out;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
    out.push(base + " W=" + JSON.stringify(a)?.slice(0, 55) + " R=" + JSON.stringify(b)?.slice(0, 55));
    return out;
  }
  if (Array.isArray(a)) {
    if (!Array.isArray(b)) {
      out.push(base + " type array");
      return out;
    }
    if (a.length !== b.length) out.push(base + ".length W=" + a.length + " R=" + b.length);
    for (let i = 0; i < Math.min(a.length, b.length); i++) diff(a[i], b[i], base + "[" + i + "]", out);
    return out;
  }
  for (const k of Object.keys(a)) {
    if (!(k in b)) {
      out.push(base + "." + k + " missing");
      continue;
    }
    diff(a[k], b[k], base + "." + k, out);
  }
  return out;
}

export const BAZI_FULL_ORACLE_TOTAL: number = oracle.cases.length;

export function runBaziFullOracleSlice(start: number, end: number): { passed: number; fail: number; errors: any[] } {
  let passed = 0;
  let fail = 0;
  const errors: any[] = [];
  vi.useFakeTimers();
  try {
    for (const c of oracle.cases.slice(start, end)) {
      vi.setSystemTime(new Date(c.currentYear, 6, 1));
      try {
        const got = computeBazi(c.params);
        if (c.expectedRef == null) {
          errors.push([c.id, "Unexpected success, original throws: " + c.error]);
          fail++;
          continue;
        }
        const ref = dec(c.expectedRef);
        const revisedGods = godsV3132.cases[c.id];
        if (!revisedGods) throw new Error(`Missing 3.13.2 god oracle for ${c.id}`);
        const fourColumns = { ...ref.bazi.fourColumns };
        for (const key of ["year", "month", "day", "time"]) {
          if (!Array.isArray(revisedGods[key])) throw new Error(`Missing 3.13.2 ${key} gods for ${c.id}`);
          if (fourColumns[key]) {
            fourColumns[key] = { ...fourColumns[key], neutralGods: revisedGods[key], shenSha: revisedGods[key] };
          }
        }
        const d = diff({ ...ref.bazi, fourColumns }, got.bazi, "bazi");
        for (const k of ["gender", "local"]) diff(ref[k], got[k], k, d);
        if (d.length) {
          errors.push([c.id, d.slice(0, 4)]);
          fail++;
        } else passed++;
      } catch (e) {
        if (c.expectedRef != null) {
          fail++;
          errors.push([c.id, "unexpected " + String(e)]);
        } else if ((e as Error).message === c.error) {
          passed++;
        } else {
          fail++;
          errors.push([c.id, "error " + String(e) + " vs " + c.error]);
        }
      }
    }
  } finally {
    vi.useRealTimers();
  }
  return { passed, fail, errors };
}
