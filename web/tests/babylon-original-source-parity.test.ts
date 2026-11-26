import { describe, expect, it } from "vitest";
import { restoreProjectDisplaySource } from "./helpers/restoreProjectDisplaySource";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import * as Units from "../src/platform/babylon/units.js";
import * as Calendar from "../src/platform/babylon/calendar.js";
import * as Micro from "../src/platform/babylon/microzodiac.js";
import * as MathAstro from "../src/platform/babylon/mathAstro.js";
import * as Horoscope from "../src/platform/babylon/horoscope.js";
import * as Data from "../src/platform/babylon/babylonianData.js";
import * as Schools from "../src/platform/babylon/babylonSchools.js";
import * as Snapshot from "../src/platform/babylon/babylonSnapshot.js";

/**
 * 巴比伦占星（babylon）vendored 文件来源校验 + 原版金标逐例回放。
 *
 * 证明方式（fixture 由 scripts/generate-babylon-election-oracle.cjs 生成）：
 *  1) meta.files[*] 整文件逐字副本 —— 头记录原版路径 + 原版 sha256；把声明的归一化
 *     （import 路径 / require→import）逐条**逆向**回放后，字节 sha256 必须等于原版 sha256。
 *  2) cases[*] 金标 —— 用 esbuild 直接执行**未改动的原版模块**冻结；此处用 vendored 模块
 *     按同一 (module, fn, args) 回放，结果必须逐字节一致（JSON 层）。
 */

type Op = { op: "sub"; from: string; to: string; count: number };

const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/babylon-original-source-oracle.json"), "utf8"),
);
const META = oracle.meta as any;
const FILES = META.files as Record<string, any>;
const ROOT = path.resolve(process.cwd(), "src/platform/babylon");

const sha256 = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");

function occurrences(text: string, needle: string): number {
  if (!needle) return 0;
  let n = 0;
  let at = text.indexOf(needle);
  while (at >= 0) {
    n += 1;
    at = text.indexOf(needle, at + needle.length);
  }
  return n;
}

/** 逆向回放声明变更：从 vendored 正文还原原版正文。 */
function undoNormalizations(vendoredBody: string, ops: Op[], label: string): string {
  let text = vendoredBody;
  for (let i = ops.length - 1; i >= 0; i -= 1) {
    const op = ops[i];
    expect(op.op, `${label} 只登记 sub 归一化`).toBe("sub");
    expect(occurrences(text, op.to), `${label} 逆向(${i}) 期望 ${op.count} 处 ${JSON.stringify(op.to)}`).toBe(op.count);
    text = text.split(op.to).join(op.from);
  }
  return text;
}

const NS: Record<string, any> = {
  units: Units, calendar: Calendar, micro: Micro, math: MathAstro,
  horoscope: Horoscope, data: Data, schools: Schools, snapshot: Snapshot,
};

/** 与生成脚本同式的调用：fn==='const' 取常量，其余按函数名调用。
 *  仅 TRAPEZOID（含 posAt/veloAt 函数）按生成脚本同式投影。 */
function invoke(moduleKey: string, fn: string, args: any[]): unknown {
  const ns = NS[moduleKey];
  expect(ns, `vendored 模块 ${moduleKey} 必须存在`).toBeTruthy();
  if (fn === "const") {
    expect(args, "const 取用需要常量名").toHaveLength(1);
    if (args[0] === "TRAPEZOID") {
      return { v0: ns.TRAPEZOID.v0, k: ns.TRAPEZOID.k, tau: ns.TRAPEZOID.tau };
    }
    return ns[args[0]];
  }
  if (fn === "jdnToBabylonianText") {
    // 与生成脚本同式：JDN → 巴比伦历日对象 → 历日文本。
    return Calendar.formatBabylonianDate(Calendar.jdnToBabylonian(args[0]));
  }
  if (moduleKey === "horoscope" && fn === "buildHoroscope") {
    // 与生成脚本同式：装配结果 + 逐行 kiVerdict 判语。
    const bab: any = (Horoscope as any).buildHoroscope(...args);
    return { ...bab, kiVerdict: bab.rows.map((r: any) => (Horoscope as any).kiVerdict(r)) };
  }
  if (fn === "buildBabylonSnapshotTextFromLons") {
    // 与生成脚本同式：先装配个人星盘，再产 AI 快照文本。
    const [lons, jdn, opts] = args;
    return Snapshot.buildBabylonSnapshotText(Horoscope.buildHoroscope(lons, jdn, opts), { ...opts, lons: opts.lons || lons });
  }
  if (fn === "buildBabylonEphemerisSectionFromLons") {
    const [lons, jdn, opts] = args;
    return Snapshot.buildBabylonEphemerisSection(Horoscope.buildHoroscope(lons, jdn, opts), lons, opts);
  }
  if (fn === "buildBabylonHemerologySectionFromLons") {
    const [lons, jdn] = args;
    return Snapshot.buildBabylonHemerologySection(Horoscope.buildHoroscope(lons, jdn, {}));
  }
  if (fn === "buildBabylonAlmanacSectionFromLons") {
    const [lons, jdn] = args;
    return Snapshot.buildBabylonAlmanacSection(Horoscope.buildHoroscope(lons, jdn, {}));
  }
  if (fn === "trapezoid") {
    const t = args[0];
    return { v0: ns.TRAPEZOID.v0, k: ns.TRAPEZOID.k, tau: ns.TRAPEZOID.tau, posAt: ns.TRAPEZOID.posAt(t), veloAt: ns.TRAPEZOID.veloAt(t) };
  }
  const target = ns[fn];
  expect(typeof target, `vendored ${moduleKey}.${fn} 必须是函数`).toBe("function");
  return target(...args);
}

const jsonify = (v: unknown) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

describe("巴比伦占星 vendored 文件 · 原版 sha256 逐文件核对", () => {
  it("每个整文件副本：头记录来源 + 原版 sha256，正文逆向归一化后与原版逐字节一致", async () => {
    const names = Object.keys(FILES).sort();
    expect(names.length, "vendored 文件数").toBeGreaterThanOrEqual(10);
    for (const name of names) {
      const entry = FILES[name];
      const bytes = restoreProjectDisplaySource(await readFile(path.join(ROOT, name)), path.join(ROOT, name));
      expect(sha256(bytes), `${name} 落盘 sha256 与 fixture 不符`).toBe(entry.vendoredSha256);
      if (entry.kind === "json") {
        // JSON 数据件：无头、逐字节等于原版（可直接 import）。
        expect(sha256(bytes), `${name} 数据件必须与原版逐字节一致`).toBe(entry.originalSha256);
        continue;
      }
      const text = bytes.toString("utf8");
      expect(text.startsWith(META.headerBegin), `${name} 必须带来源头`).toBe(true);
      expect(text.includes(entry.source), `${name} 头部必须记录原版路径`).toBe(true);
      expect(text.includes(entry.originalSha256), `${name} 头部必须记录原版 sha256`).toBe(true);
      const at = text.indexOf(META.bodyMark as string);
      expect(at, `${name} 缺正文开始标记`).toBeGreaterThanOrEqual(0);
      const body = text.slice(at + (META.bodyMark as string).length);
      const original = undoNormalizations(body, entry.normalizations as Op[], name);
      expect(sha256(Buffer.from(original, "utf8")), `${name} 正文还原后必须与原版逐字节一致`)
        .toBe(entry.originalSha256);
    }
  });

  it("八类文类与数据件全部随包（units/calendar/micro/math/horoscope/data/schools/snapshot）", () => {
    for (const name of [
      "units.js", "calendar.js", "microzodiac.js", "mathAstro.js", "horoscope.js",
      "babylonSchools.js", "babylonianData.js", "babylonianData.json",
      "julianDayIndex.js", "babylonSnapshot.js",
    ]) {
      expect(FILES[name], `${name} 必须随包`).toBeTruthy();
    }
  });
});

describe("巴比伦占星 · 原版金标回放（≥200 例）", () => {
  const cases = oracle.cases as Array<{ module: string; fn: string; args: any[]; expected: unknown }>;

  it("金标规模与构成", () => {
    expect(cases.length, "babylon 金标例数").toBeGreaterThanOrEqual(200);
    const kinds = new Set(cases.map((c) => `${c.module}.${c.fn}`));
    for (const needed of [
      "units.sexParse", "units.sexFormat", "calendar.jdnToBabylonian", "calendar.urukSchemeOf",
      "micro.dodeca12", "micro.kalendertextD", "micro.kalendertextK", "micro.buildMicroGrid",
      "math.dayLengthC", "math.sarosPattern", "math.verifyPeriods", "horoscope.buildHoroscope",
      "data.termLordOfDeg", "data.landOfMonth", "schools.schemeOf", "snapshot.buildBabylonSnapshotTextFromLons",
    ]) {
      expect(kinds.has(needed), `金标必须覆盖 ${needed}`).toBe(true);
    }
  });

  it("vendored 引擎逐例输出与未改动原版完全一致", () => {
    let checked = 0;
    for (const item of cases) {
      const got = jsonify(invoke(item.module, item.fn, item.args));
      expect(got, `${item.module}.${item.fn}(${JSON.stringify(item.args).slice(0, 120)}) 与金标不符`)
        .toEqual(item.expected);
      checked += 1;
    }
    expect(checked).toBe(cases.length);
  });

  it("Uruk 图式分至/天狼星：19 年周期逐年内自洽（金标未覆盖的恒等式）", () => {
    for (let se = 1; se <= 19; se += 1) {
      const u = Calendar.urukSchemeOf(se);
      expect(u.cycleYear).toBe(se);
      for (const key of ["summerSolstice", "autumnEquinox", "winterSolstice", "vernalEquinox", "siriusSet", "siriusRise"]) {
        expect(u[key].m, `S.E.${se} ${key} 月号在 1–12`).toBeGreaterThanOrEqual(1);
        expect(u[key].m, `S.E.${se} ${key} 月号在 1–12`).toBeLessThanOrEqual(12);
        expect(u[key].t, `S.E.${se} ${key} tithi 在 (0,30]`).toBeGreaterThan(0);
        expect(u[key].t, `S.E.${se} ${key} tithi 在 (0,30]`).toBeLessThanOrEqual(30);
      }
    }
  });

  it("缺数据不补造：buildHoroscope 缺行星时显式 missing 而非估值", () => {
    const bab = Horoscope.buildHoroscope({ sun: 15 }, 2460000, {});
    const missing = bab.rows.filter((r: any) => r.missing).map((r: any) => r.key);
    expect(missing).toContain("moon");
    expect(missing).toContain("saturn");
    const sun = bab.rows.find((r: any) => r.key === "sun");
    expect(sun.missing).toBeFalsy();
    expect(sun.lon).toBe(15);
  });
});
