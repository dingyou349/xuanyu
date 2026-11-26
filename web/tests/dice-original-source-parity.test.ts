import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { castDice } from "../src/platform/dice/index";
import {
  buildChartAspectLines,
  buildChartObjectLines,
  buildDiceSnapshotText,
  msg,
  randomNum,
  randomNumWithSource,
  rollDice,
  splitDegree,
} from "../src/platform/dice/diceCore.js";

/**
 * 骰子占（卜·其他 / 骰子）原版逐字移植 · 金标一致。
 *
 * 原版 DiceMain.genParams 的投掷段用 `randomNum(3)` 取三个随机数（Math.random 驱动 → 不可复现），
 * 金标脚本因此在 **未改动的原版 genParams** 里注入确定性随机源（只做可测试性注入，算法一字未改：
 * 仍是 `Math.floor(random()*10^exp)`），逐组冻结行星/星座/宫位的取值映射；本仓 diceCore.js
 * 为同段逐字提取 + 同一注入口径，逐组回放必须一致（原版自身用 Math.random 的不可复现性由
 * 「注入前后 randomNum 逐点相等」一测钉死）。
 *
 * 文本侧（星体行 / 相位段 / 快照全文）由原版同名字符串函数体（esbuild 直执行）产出，逐字节比对。
 */

type Op = { op: "sub"; from: string; to: string; count: number };

const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/dice-original-source-oracle.json"), "utf8"),
);
const META = oracle.meta as any;
const EXTRACTED = META.extracted as Record<string, any>;
const ROOT = path.resolve(process.cwd(), "src/platform/dice");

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

function bodyOf(vendoredText: string, bodyMark: string, label: string): string {
  const at = vendoredText.indexOf(bodyMark);
  expect(at, `${label} 缺正文开始标记`).toBeGreaterThanOrEqual(0);
  return vendoredText.slice(at + bodyMark.length);
}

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

function extractFunction(text: string, name: string): string {
  const lines = text.split(/\r?\n/);
  let start = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (new RegExp(`^(export )?function ${name}\\s*\\(`).test(lines[i])) { start = i; break; }
  }
  expect(start, `${name} 在落盘文件中必须存在`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let i = start; i < lines.length; i += 1) {
    for (const ch of lines[i]) {
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
    }
    if (depth === 0) return lines.slice(start, i + 1).join("\r\n").replace(/^export /, "");
  }
  throw new Error(`${name} 未闭合`);
}

function extractConst(text: string, name: string): string {
  const lines = text.split(/\r?\n/);
  let start = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (new RegExp(`^(export )?const ${name}\\s*=`).test(lines[i])) { start = i; break; }
  }
  expect(start, `${name} 在落盘文件中必须存在`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let i = start; i < lines.length; i += 1) {
    for (const ch of lines[i]) {
      if (/[{([]/.test(ch)) depth += 1;
      else if (/[})\]]/.test(ch)) depth -= 1;
    }
    if (depth === 0) return lines.slice(start, i + 1).join("\r\n").replace(/^export /, "");
  }
  throw new Error(`${name} 未闭合`);
}

function extractBlock(text: string, startMark: string, endMark: string): string {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => line === startMark);
  const end = lines.findIndex((line) => line === endMark);
  expect(start, `缺块起标记 ${startMark}`).toBeGreaterThanOrEqual(0);
  expect(end, `缺块止标记 ${endMark}`).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  return lines.slice(start + 1, end).join("\r\n");   // 只取两标记之间的行内容（与生成期行区间同域）
}

/** 注入式随机源：按金标登记的抽取序列逐次返回（原版此处为 Math.random()）。 */
function sequenceRandom(draws: number[]) {
  let at = 0;
  return () => {
    if (at >= draws.length) throw new Error(`抽取次数超过金标登记的 ${draws.length} 次`);
    return draws[at++];
  };
}

describe("骰子占 vendored 产物 · 原版 sha256 核对", () => {
  it("diceCore.js：头部记录原版路径 + sha256，逐字提取片断 sha256 一致", async () => {
    const core = EXTRACTED["diceCore.js"];
    expect(core).toBeTruthy();
    const bytes = await readFile(path.join(ROOT, "diceCore.js"));
    const text = bytes.toString("utf8");
    expect(sha256(bytes), "diceCore.js 整文件 sha256").toBe(core.vendoredSha256);
    expect(text.startsWith(META.headerBegin), "diceCore.js 必须带来源头").toBe(true);
    expect(text).toContain(core.source);
    expect(text).toContain(core.originalSha256);
    const slices = core.slices as Record<string, any>;
    expect(Object.keys(slices).length, "提取片断数").toBeGreaterThanOrEqual(6);
    for (const [name, slice] of Object.entries(slices)) {
      let chunk: string;
      if (slice.kind === "function") chunk = extractFunction(text, name);
      else if (slice.kind === "const") chunk = extractConst(text, name);
      else chunk = extractBlock(text, slice.startMark, slice.endMark);
      expect(sha256(chunk), `${name}（原版 ${slice.source} 行 ${slice.startLine}-${slice.endLine}）`).toBe(slice.sha256);
    }
  });

  it("掷星星池与工具函数随包（原版 ALL_PLANETS / TRAD_PLANETS / utils/helper.randomNum）", () => {
    const core = EXTRACTED["diceCore.js"];
    const slices = core.slices as Record<string, any>;
    expect(slices.ALL_PLANETS, "全星集须随包").toBeTruthy();
    expect(slices.TRAD_PLANETS, "传统七政池须随包").toBeTruthy();
    expect(slices.randomNum, "原版 randomNum 须逐字随包").toBeTruthy();
    expect(slices.randomNum.source).toContain("utils/helper.js");
    expect(core.mobileShims, "移动端注入适配须自证").toEqual(
      expect.arrayContaining(["randomNumWithSource", "rollDice"]),
    );
  });

  it("目录内所有 .js 文件都已在 fixture 登记（无匿名副本）", async () => {
    const listed = (await readdir(ROOT)).filter((f) => f.endsWith(".js"));
    const declared = [...Object.keys(META.files || {}), ...Object.keys(EXTRACTED)].sort();
    expect(listed.sort()).toEqual(declared);
  });
});

describe("骰子占 · 投掷金标（原版 genParams，注入随机源，算法未改）", () => {
  const rolls = oracle.rolls as Array<any>;

  it("夹具自洽：≥100 组投掷，抽取序列与状态齐备", () => {
    expect(rolls.length).toBeGreaterThanOrEqual(100);
    for (const r of rolls) {
      expect(Array.isArray(r.draws), `${r.id} 抽取序列`).toBe(true);
      expect(r.draws.length, `${r.id} 原版三次 randomNum(3)`).toBe(3);
      for (const u of r.draws) expect(u >= 0 && u < 1, `${r.id} 抽取值域 [0,1)`).toBe(true);
      expect(typeof r.state.tradition, `${r.id} tradition 档`).toBe("number");
    }
    expect(META.golden.originalFunction).toContain("genParams");
    expect(META.golden.originalSource).toContain("components/dice/DiceMain.js");
  });

  it("rollDice：行星/星座/宫位逐组等于原版 genParams 实算", () => {
    for (const r of rolls) {
      const random = sequenceRandom(r.draws);
      const roll = rollDice(r.state, random);
      expect(roll, `${r.id} ${JSON.stringify(r.state)}`).toEqual(r.expect);
      expect(r.expect.sign, `${r.id} 星座`).toMatch(/^[A-Z][a-z]+$/);
      expect(r.expect.house, `${r.id} 宫位下界`).toBeGreaterThanOrEqual(0);
      expect(r.expect.house, `${r.id} 宫位上界`).toBeLessThan(12);
    }
  });

  it("覆盖度：12 星座 / 12 宫位 / 两档星池全出现（传统档 11 星、全星档 14 星）", () => {
    const signs = new Set(rolls.map((r) => r.expect.sign));
    const houses = new Set(rolls.map((r) => r.expect.house));
    expect(signs.size).toBe(12);
    expect(houses.size).toBe(12);
    const trad = rolls.filter((r) => r.state.tradition === 1);
    const full = rolls.filter((r) => r.state.tradition === 0);
    expect(trad.length).toBeGreaterThan(20);
    expect(full.length).toBeGreaterThan(20);
    expect(new Set(trad.map((r) => r.expect.planet)).size).toBe(11);
    expect(new Set(full.map((r) => r.expect.planet)).size).toBe(14);
    for (const id of ["Uranus", "Neptune", "Pluto"]) {
      expect(trad.some((r) => r.expect.planet === id), `传统档不得抽到 ${id}`).toBe(false);
      expect(full.some((r) => r.expect.planet === id), `全星档须覆盖 ${id}`).toBe(true);
    }
  });

  it("可测试性注入不改算法：Math.random 短路后 randomNum 与注入版 randomNumWithSource 逐点一致", () => {
    for (const u of [0, 0.0001, 0.123456789, 0.5, 0.9999999]) {
      const spy = vi.spyOn(Math, "random").mockReturnValue(u);
      try {
        for (const exp of [undefined, 0, 1, 3, 6]) {
          expect(randomNumWithSource(exp as any, () => u), `u=${u} exp=${exp}`).toBe(randomNum(exp as any));
        }
      } finally {
        spy.mockRestore();
      }
    }
  });

  it("掷骰用系统随机数，超出等概率区间的数重新取样", () => {
    const words = [0, 4294967295, 11, 8];
    const spy = vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation((target: any) => {
      target[0] = words.shift();
      return target;
    });
    try {
      const result = castDice(0);
      expect(spy).toHaveBeenCalledTimes(4);
      expect(result).toMatchObject({ sign: "Pisces", house: 8 });
    } finally {
      spy.mockRestore();
    }
  });
});

describe("骰子占 · 解读文本金标（星体行/相位段/快照全文）", () => {
  const texts = oracle.texts as Array<any>;
  const units = oracle.units as Array<any>;

  it("夹具自洽：三类文本函数均有 ≥3 组样本（含空数据边界）", () => {
    const fns = new Set(texts.map((t) => t.fn));
    for (const fn of ["buildChartObjectLines", "buildChartAspectLines", "buildDiceSnapshotText"]) {
      expect(fns.has(fn), `${fn} 覆盖`).toBe(true);
      expect(texts.filter((t) => t.fn === fn).length).toBeGreaterThanOrEqual(3);
    }
    expect(texts.some((t) => t.fn === "buildChartObjectLines" && (t.expected as any[]).length === 0)).toBe(true);
    expect(texts.some((t) => t.fn === "buildChartAspectLines" && (t.expected as any[]).length === 0)).toBe(true);
    expect(texts.some((t) => t.fn === "buildDiceSnapshotText" && (t.expected as string).includes("[骰子结果]"))).toBe(true);
  });

  it("逐组逐字节等于原版函数实算（数组段深比 / 文本段 sha）", () => {
    for (const t of texts) {
      const args = t.input as any[];
      let out: unknown;
      if (t.fn === "buildChartObjectLines") out = buildChartObjectLines(args[0]);
      else if (t.fn === "buildChartAspectLines") out = buildChartAspectLines(args[0]);
      else if (t.fn === "buildDiceSnapshotText") out = buildDiceSnapshotText(args[0], args[1], args[2]);
      else throw new Error(`未声明的骰子金标函数 ${t.fn}`);
      expect(out, `${t.id} ${t.fn}`).toEqual(t.expected);
      if (typeof out === "string") {
        expect(out).not.toContain("undefined");
        expect(sha256(out), `${t.id} 文本 sha`).toBe(t.sha256);
      }
    }
  });

  it("msg / splitDegree 边界与中文表口径一致", () => {
    expect(units.length).toBeGreaterThanOrEqual(20);
    const seen = new Set(units.map((u) => u.fn));
    expect(seen.has("msg")).toBe(true);
    expect(seen.has("splitDegree")).toBe(true);
    for (const u of units) {
      if (u.fn === "msg") expect(msg(u.input), `${u.id} msg`).toBe(u.expected);
      else expect(splitDegree(u.input), `${u.id} splitDegree`).toEqual(u.expected);
    }
  });

  it("原版文本函数产出的段头/表格结构逐字一致（不重写格式）", () => {
    const obj = texts.find((t) => t.fn === "buildChartObjectLines" && (t.expected as any[]).length > 3);
    expect(obj).toBeTruthy();
    const lines = buildChartObjectLines((obj!.input as any[])[0]) as string[];
    expect(lines[0]).toBe("| 宫位 | 星体 | 度 | 座 | 分 | 逆行 |");
    expect(lines[1]).toBe("| --- | --- | --- | --- | --- | --- |");
  });
});
