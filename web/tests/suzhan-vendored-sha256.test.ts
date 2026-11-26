import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

/**
 * 宿占（宿盘）vendored 文件来源校验。
 *
 * 三类产物各有其证明方式（fixture 由 scripts/generate-suzhan-original-source-oracle.cjs 生成）：
 *  1) meta.files[*]        整文件逐字副本 —— 头记录原版路径 + 原版 sha256；把声明的
 *                          import 归一化逐条**逆向**回放后，字节 sha256 必须等于原版 sha256。
 *  2) meta.extracted[*]    SuZhanMain.js 纯逻辑函数体 / AstroHelper.splitDegree / utils.helper
 *                          三个纯函数的逐字提取 —— 从 vendored 文件里按**同样的括号配平**
 *                          重新抠出函数体，sha256 必须等于生成期记录的「原版函数体 sha256」。
 *  3) meta.extracted 的移动端 shim（helper.js / astroHelper.js）单独登记，不被冒充为原版逐字副本。
 */

type Op = { op: "sub"; from: string; to: string; count: number };

const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/suzhan-original-source-oracle.json"), "utf8"),
);
const META = oracle.meta as any;
const FILES = META.files as Record<string, any>;
const EXTRACTED = META.extracted as Record<string, any>;
const ROOT = path.resolve(process.cwd(), "src/platform/suzhan");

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

function bodyOf(vendoredText: string, bodyMark: string, label: string): string {
  const at = vendoredText.indexOf(bodyMark);
  expect(at, `${label} 缺正文开始标记`).toBeGreaterThanOrEqual(0);
  return vendoredText.slice(at + bodyMark.length);
}

/** 与生成脚本同式的函数体抠取（括号配平，含结尾 `}` 行，按列 0 收）。 */
function extractFunction(text: string, name: string): string {
  const lines = text.split(/\r?\n/);
  let start = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (new RegExp(`^(export )?function ${name}\\s*\\(`).test(lines[i])) { start = i; break; }
  }
  expect(start, `${name} 在 vendored 文件中必须存在`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let i = start; i < lines.length; i += 1) {
    for (const ch of lines[i]) {
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
    }
    if (depth === 0 && i > start) {
      return lines.slice(start, i + 1).join("\r\n").replace(/^export /, "");
    }
  }
  throw new Error(`${name} 未闭合`);
}

/** 与生成脚本同式的常量抠取（`const NAME = {...};` 括号配平）。 */
function extractConst(text: string, name: string): string {
  const lines = text.split(/\r?\n/);
  let start = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (new RegExp(`^(export )?const ${name}\\s*=`).test(lines[i])) { start = i; break; }
  }
  expect(start, `${name} 在 vendored 文件中必须存在`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let i = start; i < lines.length; i += 1) {
    for (const ch of lines[i]) {
      if (/[{([]/.test(ch)) depth += 1;
      else if (/[})\]]/.test(ch)) depth -= 1;
    }
    if (depth === 0 && i > start) return lines.slice(start, i + 1).join("\r\n").replace(/^export /, "");
  }
  throw new Error(`${name} 未闭合`);
}

describe("宿占 vendored 文件 · 原版 sha256 逐文件核对", () => {
  it("每个整文件副本：头记录来源 + 原版 sha256，正文逆向归一化后与原版逐字节一致", async () => {
    const names = Object.keys(FILES).sort();
    expect(names.length, "vendored 文件数").toBeGreaterThanOrEqual(40);
    for (const name of names) {
      const entry = FILES[name];
      const bytes = await readFile(path.join(ROOT, name));
      expect(sha256(bytes), `${name} 落盘 sha256 与 fixture 不符`).toBe(entry.vendoredSha256);
      const text = bytes.toString("utf8");
      expect(text.startsWith(META.headerBegin), `${name} 必须带来源头`).toBe(true);
      expect(text.includes(entry.source), `${name} 头部必须记录原版路径`).toBe(true);
      expect(text.includes(entry.originalSha256), `${name} 头部必须记录原版 sha256`).toBe(true);
      const body = bodyOf(text, META.bodyMark, name);
      const original = undoNormalizations(body, entry.normalizations as Op[], name);
      expect(sha256(Buffer.from(original, "utf8")), `${name} 正文还原后必须与原版逐字节一致`)
        .toBe(entry.originalSha256);
    }
  });

  it("八种外盘 × 圆/方 的盘面类全部随包（含 29 个宿位格与中心格）", () => {
    const required = [
      "SZChart.js", "SZChartComm.js", "Su28Chart.js", "Su28ChartCircle.js", "Su28Helper.js", "SZConst.js",
      "SZSignChart.js", "SZSignChartCircle.js", "SZBaGuaChart.js", "SZBaGuaChartCircle.js",
      "SZDunJiaChart.js", "SZDunJiaChartCircle.js", "SZTaiYiChart.js", "SZTaiYiChartCircle.js",
      "SZFangWeiChart.js", "SZFangWeiChartCircle.js", "SZFengYeChart.js", "SZFengYeChartCircle.js",
      "SZNiXiangChart.js", "SZNiXiangChartCircle.js", "GraphHelper.js", "guolaoData.js",
    ];
    for (const name of required) expect(FILES[name], `${name} 必须随包`).toBeTruthy();
    for (let i = 0; i < 28; i += 1) expect(FILES[`HouseSu${i}.js`], `HouseSu${i}.js 必须随包`).toBeTruthy();
    expect(FILES["HouseSu.js"]).toBeTruthy();
    expect(FILES["HouseSuCenter.js"]).toBeTruthy();
  });

  it("提取产物：函数体从 vendored 文件重新抠出后 sha256 等于原版函数体 sha256", async () => {
    const core = EXTRACTED["suzhanCore.js"];
    expect(core).toBeTruthy();
    expect(Object.keys(core.slices).length, "SuZhanMain 纯逻辑函数").toBeGreaterThanOrEqual(15);
    const coreText = await readFile(path.join(ROOT, "suzhanCore.js"), "utf8");
    expect(coreText).toContain(core.source);
    expect(coreText).toContain(core.originalSha256);
    expect(sha256(coreText), "suzhanCore.js 整文件 sha256").toBe(core.vendoredSha256);
    for (const [name, slice] of Object.entries(core.slices as Record<string, any>)) {
      expect(slice.source, `${name} 须记录原版文件`).toBe(core.source);
      expect(slice.sourceSha256).toMatch(/^[0-9a-f]{64}$/);
      expect(sha256(extractFunction(coreText, name)), `${name}（原版行 ${slice.startLine}-${slice.endLine}）`)
        .toBe(slice.sha256);
    }
    const constSlice = core.constants.SIMPLE_TOKEN_MAP;
    // 与生成脚本同式的常量抠取（startLine/endLine 记的是**原版**行号，vendored 正文行号不同）。
    expect(sha256(extractConst(coreText, "SIMPLE_TOKEN_MAP")),
      "SIMPLE_TOKEN_MAP（原版行 " + constSlice.startLine + "-" + constSlice.endLine + "）")
      .toBe(constSlice.sha256);

    for (const name of ["helper.js", "astroHelper.js"]) {
      const entry = EXTRACTED[name];
      expect(entry.mobileShim, `${name} 必须自证为移动端产物`).toBe(true);
      const text = await readFile(path.join(ROOT, name), "utf8");
      expect(sha256(text), `${name} 整文件 sha256`).toBe(entry.sha256);
      expect(text).toContain(entry.source);
      expect(text).toContain(entry.originalSha256);
      expect(text.includes("mobile") || text.includes("移动端"), `${name} 必须自证为移动端实现`).toBe(true);
      for (const [fn, slice] of Object.entries(entry.slices as Record<string, any>)) {
        expect(sha256(extractFunction(text, fn)), `${name}#${fn} 函数体`).toBe(slice.sha256);
      }
    }
  });

  it("目录内所有 .js 文件都已在 fixture 登记（无匿名副本）", async () => {
    const listed = (await readdir(ROOT)).filter((f) => f.endsWith(".js"));
    const declared = [...Object.keys(FILES), ...Object.keys(EXTRACTED)].sort();
    expect(listed.sort()).toEqual(declared);
  });

  it("vendored 正文只含归一化后的相对 import（无残留的相对裸路径）", async () => {
    for (const [name, entry] of Object.entries(FILES)) {
      if (!entry.normalizations.length) continue;
      const text = await readFile(path.join(ROOT, name), "utf8");
      expect(entry.normalizations.some((op: Op) => op.from.includes("utils/helper") || op.from.includes("AstroHelper")
        || op.from.includes("AstroConst") || op.from.includes("AstroText") || op.from.startsWith("'./")
        || op.from.startsWith("'../")), `${name} 归一化须为 import 路径`).toBe(true);
      // 展平后：同目录引用一律 ./xxx.js；仅 AstroConst/AstroText 走已随包的 astroClassical 副本。
      for (const line of text.split(/\r?\n/)) {
        if (!/^\s*import .+ from ['"]\./.test(line)) continue;
        expect(line, `${name} 的 import 必须指向已登记目标`)
          .toMatch(/from ['"](\.\/[^'"]+\.js|\.\.\/\.\.\/renderers\/astroClassical\/[^'"]+\.js)['"]/);
      }
    }
  });
});
