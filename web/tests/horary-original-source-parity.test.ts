import { describe, expect, it } from "vitest";
import { restoreProjectDisplaySource } from "./helpers/restoreProjectDisplaySource";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { buildHorarySnapshot } from "../src/platform/horary/horarySnapshot.js";
import { horaryJudgeOpts } from "../src/platform/horary/horarySchools.js";
import { runHorary } from "../src/platform/horary/horaryEngine.js";
import { buildHoraryOverlay, __resetHoraryOverlayMemoForTest } from "../src/platform/horary/horaryOverlayData.js";

/**
 * 卜卦（西洋 Horary）原版逐字移植 · 金标一致。
 *
 * 三条独立证据链：
 *  1) vendored 整文件副本：头记录原版路径 + 原版 sha256；把声明的归一化
 *     （import/require 路径、行内 require → 顶部静态 import）逐条**逆向**回放后，
 *     字节 sha256 必须等于原版 sha256 —— 证明「除声明变更外一字未改」。
 *  2) 逐字提取产物（horaryCore.js）：从落盘文件里按与生成脚本同样的方式重新抠出
 *     函数体 / 常量 / 行区间块，sha256 必须等于生成期记录的原版片断 sha256。
 *  3) 金标判定回放：≥150 组（12 份输入盘 × 19 问题类别 × 七档流派 × 参数矩阵）由
 *     scripts/generate-horary-dice-oracle.cjs 用**未改动的原版引擎**（esbuild 直执行）
 *     算出；此处用本仓 vendored 引擎重放，判定对象（除 facts 外的全部中间量：
 *     征象星/根本性/完成法/月亮/单星状态/六类问法/应期/裁决全文）与快照 sha 必须逐项一致。
 *
 * 输入盘：原版仓自带真实后端 Result（divination/engine/__tests__/fixtures/realChartResult.json）
 * 一份 + 其按 30° 整倍旋转的派生盘（几何字段精确旋转；旋转后不再自洽的后端派生段如实置空）。
 * 不伪造任何结果：金标全部由原版引擎真算。
 */

type Op =
  | { op: "sub"; from: string; to: string; count: number }
  | { op: "insertBefore"; anchor: string; text: string; count: number };

const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/horary-original-source-oracle.json"), "utf8"),
);
const v3132Migrations: Record<string, any> = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/via-combusta-v3132-source-updates.json"), "utf8"),
).files;
const META = oracle.meta as any;
const FILES = META.files as Record<string, any>;
const EXTRACTED = META.extracted as Record<string, any>;
const ROOT = path.resolve(process.cwd(), "src/platform/horary");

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
    if (op.op === "sub") {
      expect(occurrences(text, op.to), `${label} 逆向(${i}) 期望 ${op.count} 处 ${JSON.stringify(op.to)}`).toBe(op.count);
      text = text.split(op.to).join(op.from);
    } else {
      expect(occurrences(text, op.anchor), `${label} 逆向(${i}) 锚点 ${JSON.stringify(op.anchor)}`).toBe(op.count);
      expect(occurrences(text, op.text + op.anchor), `${label} 逆向(${i}) 注入文本`).toBe(op.count);
      text = text.split(op.text + op.anchor).join(op.anchor);
    }
  }
  return text;
}

function bodyOf(vendoredText: string, bodyMark: string, label: string): string {
  const at = vendoredText.indexOf(bodyMark);
  expect(at, `${label} 缺正文开始标记`).toBeGreaterThanOrEqual(0);
  return vendoredText.slice(at + bodyMark.length);
}

/** 与生成脚本同式的函数体抠取（括号配平；单行函数在本行收，含结尾 `}` 行）。 */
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
    if (depth === 0) return lines.slice(start, i + 1).join("\r\n").replace(/^export /, "");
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
    if (depth === 0) return lines.slice(start, i + 1).join("\r\n").replace(/^export /, "");
  }
  throw new Error(`${name} 未闭合`);
}

/** 行区间块抠取（生成脚本按原版行号定位，重新抠取时按落盘文件里的标记行区间）。 */
function extractBlock(text: string, startMark: string, endMark: string): string {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => line === startMark);
  const end = lines.findIndex((line) => line === endMark);
  expect(start, `缺块起标记 ${startMark}`).toBeGreaterThanOrEqual(0);
  expect(end, `缺块止标记 ${endMark}`).toBeGreaterThanOrEqual(0);
  expect(end, `${startMark} 必须在 ${endMark} 之前`).toBeGreaterThan(start);
  return lines.slice(start + 1, end).join("\r\n");   // 只取两标记之间的行内容（与生成期行区间同域）
}

const canonical = (value: unknown): string => {
  const seen = new WeakSet<object>();
  const walk = (v: any): any => {
    if (v === null || typeof v !== "object") return v;
    if (seen.has(v)) return "[circular]";
    seen.add(v);
    if (Array.isArray(v)) return v.map(walk);
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(v).sort()) out[key] = walk(v[key]);
    return out;
  };
  return JSON.stringify(walk(value));
};
const sha = (value: unknown) => createHash("sha256").update(typeof value === "string" ? value : canonical(value)).digest("hex");

/**
 * 判定对象定型（与生成脚本同式）：除 facts（含原始 Result 引用与 opts 回读，输入侧已单独冻结）外
 * 全部中间量原样冻结，过一遍 JSON 定型（NaN → null、undefined 键消失），保证生成期与重放期同源。
 */
function condense(judgment: any): any {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(judgment || {})) {
    if (key === "facts") continue;
    out[key] = judgment[key];
  }
  return JSON.parse(JSON.stringify(out));
}

describe("卜卦 vendored 文件 · 原版 sha256 逐文件核对", () => {
  it("每个整文件副本：头记录来源 + 原版 sha256，正文逆向归一化后与原版逐字节一致", async () => {
    const names = Object.keys(FILES).sort();
    expect(names.length, "vendored 文件数").toBeGreaterThanOrEqual(25);
    for (const name of names) {
      const entry = FILES[name];
      const bytes = restoreProjectDisplaySource(await readFile(path.join(ROOT, name)), path.join(ROOT, name));
      const migration = v3132Migrations[`horary/${name}`];
      let text = bytes.toString("utf8");
      if (migration) {
        expect(sha256(bytes), `${name} 3.13.2 落盘 sha256`).toBe(migration.afterSha256);
        text = undoNormalizations(text, migration.operations as Op[], `${name} 3.13.2 更新`);
        expect(sha256(text), `${name} 更新可还原至历史副本`).toBe(migration.beforeSha256);
      }
      expect(sha256(text), `${name} 历史副本 sha256 与 fixture 不符`).toBe(entry.vendoredSha256);
      expect(text.startsWith(META.headerBegin), `${name} 必须带来源头`).toBe(true);
      expect(text.includes(entry.source), `${name} 头部必须记录原版路径`).toBe(true);
      expect(text.includes(entry.originalSha256), `${name} 头部必须记录原版 sha256`).toBe(true);
      const body = bodyOf(text, META.bodyMark, name);
      const original = undoNormalizations(body, entry.normalizations as Op[], name);
      expect(sha256(Buffer.from(original, "utf8")), `${name} 正文还原后必须与原版逐字节一致`)
        .toBe(entry.originalSha256);
    }
  });

  it("卜卦判定全链路随包：引擎链路 / 数据表 / 卜卦模块一个不缺", () => {
    const required = [
      "radicality.js", "perfection.js", "moon.js",
      "conditions.js", "aspectsEngine.js", "reception.js", "resultShapes.js", "accidentalDignity.js",
      "aspects.js", "bodyParts.js", "decanImages.js", "directions.js", "fixedStars.js", "lots.js",
      "naturalSignificators.js", "planetaryHours.js", "significators.js", "timing.js", "describe.js",
      "theftModule.js", "topicModule.js", "verdictScoring.js", "questionGuide.js", "antisciaTable.js",
      "horaryEngine.js", "horarySchools.js", "horarySnapshot.js", "horaryOverlayData.js",
      "judgeLayerOverrides.js", "divinationJudgeGlobals.js",
    ];
    for (const name of required) expect(FILES[name], `${name} 必须随包`).toBeTruthy();
  });

  it("已随包占星类副本复用而非再复制一份（单一真值来源）", () => {
    // signs/planets/dignities/houseMeanings/hellenisticData/almuten/chartFacts/chartUtils 早已由
    // astroClassical 批次逐字随包；本批只登记归一化指向它们的路径，不重复落盘。
    for (const name of ["signs.js", "planets.js", "dignities.js", "houseMeanings.js", "hellenisticData.js"]) {
      expect(FILES[name], `${name} 不应重复随包（走 renderers/astroClassical 副本）`).toBeUndefined();
    }
    const normalized = Object.values(FILES).some((entry: any) =>
      (entry.normalizations as Op[]).some((op) => op.op === "sub" && op.to.includes("renderers/astroClassical/")));
    expect(normalized, "至少一个文件须复用 astroClassical 副本").toBe(true);
  });

  it("行内 require 已归一化为顶部静态 import（ESM 下 require 不存在，逐条登记可逆）", async () => {
    let converted = 0;
    for (const [name, entry] of Object.entries(FILES)) {
      const text = await readFile(path.join(ROOT, name), "utf8");
      const body = bodyOf(text, META.bodyMark, name);
      const ops = entry.normalizations as Op[];
      const inline = ops.filter(
        (op): op is Extract<Op, { op: "sub" }> => op.op === "sub" && op.from.includes("require("),
      );
      if (!inline.length) continue;
      converted += inline.length;
      for (const op of inline) {
        expect(op.to, `${name} require 归一化目标须为可逆标记`).toContain("req→import");
        expect(op.count).toBeGreaterThan(0);
        expect(occurrences(body, "require("), `${name} 正文不得残留行内 require`).toBe(0);
      }
    }
    expect(converted, "行内 require 归一化条数").toBeGreaterThanOrEqual(10);
  });

  it("目录内所有 .js 文件都已在 fixture 登记（无匿名副本）", async () => {
    const listed = (await readdir(ROOT)).filter((f) => f.endsWith(".js"));
    const declared = [...Object.keys(FILES), ...Object.keys(EXTRACTED)].sort();
    expect(listed.sort()).toEqual(declared);
  });
});

describe("卜卦逐字提取产物 · 片断 sha256 复核", () => {
  it("horaryCore.js：函数体 / 常量 / 行区间块从落盘文件重新抠出后 sha256 等于原版片断", async () => {
    const core = EXTRACTED["horaryCore.js"];
    expect(core).toBeTruthy();
    const text = await readFile(path.join(ROOT, "horaryCore.js"), "utf8");
    expect(sha256(text), "horaryCore.js 整文件 sha256").toBe(core.vendoredSha256);
    const sourceMap = core.sources as Record<string, string>;
    expect(Object.keys(sourceMap).length, "记录的原版文件数").toBeGreaterThanOrEqual(2);
    for (const [originalPath, originalSha] of Object.entries(sourceMap)) {
      expect(text, `头部须记录原版路径 ${originalPath}`).toContain(originalPath);
      expect(text, `头部须记录原版 sha256 ${originalSha}`).toContain(originalSha);
    }
    const slices = core.slices as Record<string, any>;
    expect(Object.keys(slices).length, "提取片断数").toBeGreaterThanOrEqual(18);
    for (const [name, slice] of Object.entries(slices)) {
      let chunk: string;
      if (slice.kind === "function") chunk = extractFunction(text, name);
      else if (slice.kind === "const") chunk = extractConst(text, name);
      else chunk = extractBlock(text, slice.startMark, slice.endMark);
      expect(sha256(chunk), `${name}（原版 ${slice.source} 行 ${slice.startLine}-${slice.endLine}）`).toBe(slice.sha256);
    }
  });
});

describe("卜卦金标 · 原版引擎逐项一致", () => {
  const inputs = oracle.inputs as Array<any>;
  const cases = oracle.cases as Array<any>;

  it("夹具自洽：输入盘 ≥8 份（含原版真实 Result 一份），判定 ≥150 组", () => {
    expect(inputs.length).toBeGreaterThanOrEqual(8);
    expect(cases.length).toBeGreaterThanOrEqual(150);
    expect(inputs.filter((i) => i.kind === "real").length, "须含原版真实后端 Result").toBe(1);
    expect(META.golden.realSource).toContain("realChartResult.json");
    for (const input of inputs) {
      expect(input.result.chart.objects.length, `${input.id} 星体`).toBeGreaterThan(10);
      expect(input.result.chart.houses.length, `${input.id} 宫位`).toBe(12);
    }
  });

  it("判定中间量（征象星/根本性/完成法/月亮/单星状态/六类问法/应期/裁决）逐项一致", () => {
    const byId = new Map(inputs.map((i) => [i.id, i]));
    for (const c of cases) {
      const input = byId.get(c.inputId);
      expect(input, `${c.id} 输入盘存在`).toBeTruthy();
      const opts = {
        ...horaryJudgeOpts(c.school, c.overrides || null, {}),
        ...(c.assessments || {}),
      };
      const judgment = runHorary(input!.result, c.category, opts);
      expect(judgment, `${c.id} 判定非空`).toBeTruthy();
      expect(condense(judgment), `${c.id} ${c.school}/${c.category} 判定全量`).toEqual(c.fields);
      const snapshot = buildHorarySnapshot(judgment, input!.result, {
        questionText: c.questionText, castingCamp: c.castingCamp,
      });
      expect(sha(snapshot), `${c.id} 快照全文`).toBe(c.snapshotSha);
      expect(snapshot).not.toContain("undefined");
      expect(/\bNaN\b/.test(snapshot), `${c.id} 快照不含 NaN 字面量`).toBe(false);
    }
  });

  it("覆盖度：七档流派全出现、问题类别 ≥19、宫主星/接纳/相位/裁决文本均有真实非空样本", () => {
    const schools = new Set(cases.map((c) => c.school));
    for (const id of ["classical", "renaissance", "strict", "sequence", "hellenistic", "medieval", "modern"]) {
      expect(schools.has(id), `流派 ${id} 覆盖`).toBe(true);
    }
    const categories = new Set(cases.map((c) => c.category));
    expect(categories.size).toBeGreaterThanOrEqual(19);
    const fields = cases.map((c) => c.fields);
    // 宫主星（征象星）：真实盘命主=水星；派生盘随宫主变化，两类都要出现
    expect(fields.some((f) => f.significators.querentKey === "mercury")).toBe(true);
    expect(new Set(fields.map((f) => f.significators.querentKey)).size).toBeGreaterThan(1);
    expect(new Set(fields.map((f) => f.significators.quesitedKey)).size).toBeGreaterThan(1);
    // 尊贵（单星状态分）
    expect(fields.some((f) => Object.values(f.conditions).some((x: any) => x.score !== 0))).toBe(true);
    // 接纳（古典 tab 数据源 = 后端 receptions/mutuals）
    expect(fields.some((f) => (f.radicality?.considerations?.items || []).some((it: any) => it.hit))).toBe(true);
    // 相位
    expect(fields.some((f) => (f.allAspects || []).length > 0)).toBe(true);
    expect(fields.some((f) => (f.moonStory?.applying || []).length > 0)).toBe(true);
    // 最终判定文本
    expect(fields.every((f) => typeof f.verdict.posScore === "number" && typeof f.verdict.negScore === "number")).toBe(true);
    expect(fields.some((f) => f.verdict.profile === "v2" && typeof f.verdict.bandCn === "string")).toBe(true);
    expect(fields.some((f) => (f.verdict.positive || []).length > 0)).toBe(true);
    expect(fields.some((f) => (f.verdict.negative || []).length > 0)).toBe(true);
    expect(fields.some((f) => f.perfection && f.perfection.detail.length > 0)).toBe(true);
    expect(fields.some((f) => f.perfection && (f.perfection.perfects || f.perfection.destroyed))).toBe(true);
    expect(fields.some((f) => Array.isArray(f.radicality.ok))).toBe(true);
    expect(fields.some((f) => f.timing && f.timing.text)).toBe(true);
    // 应期/方位/点/恒星/围攻/专题等分支
    expect(fields.some((f) => f.lots)).toBe(true);
    expect(fields.some((f) => (f.fixedStars || []).length > 0)).toBe(true);
    expect(fields.some((f) => (f.besiegement || []).length > 0)).toBe(true);
    expect(fields.some((f) => f.topic)).toBe(true);
    expect(fields.some((f) => f.theft)).toBe(true);
    expect(fields.some((f) => (f.describe || []).length >= 2)).toBe(true);
    expect(fields.some((f) => f.lots && f.lots.extended && f.lots.extended.length >= 15)).toBe(true);
    expect(fields.some((f) => f.moonPromotion && f.moonPromotion.promote)).toBe(true);
    expect(fields.some((f) => f.moonFinal)).toBe(true);
  });

  it("中栏判读叠层 buildHoraryOverlay：真实盘 × 五组开关的几何数据逐项一致", () => {
    const overlayCases = oracle.overlayCases as Array<any>;
    expect(overlayCases.length).toBeGreaterThanOrEqual(5);
    const real = inputs.find((i) => i.kind === "real");
    for (const c of overlayCases) {
      __resetHoraryOverlayMemoForTest();
      const value = buildHoraryOverlay(real!.result, c.extra);
      expect(JSON.parse(JSON.stringify(value === undefined ? null : value)), `叠层 ${c.id}`).toEqual(c.overlay);
    }
    __resetHoraryOverlayMemoForTest();
    const a = buildHoraryOverlay(real!.result, { questionCategory: "general" });
    expect(buildHoraryOverlay(real!.result, { questionCategory: "general" }), "单槽 memo 须返回同一引用").toBe(a);
  });

  it("同一输入盘的每一组判定都由引擎现算（不是同一对象的重复引用）", () => {
    const input = inputs[0];
    const a = runHorary(input.result, "general", horaryJudgeOpts("classical", null, {}));
    const b = runHorary(input.result, "wealth", horaryJudgeOpts("classical", null, {}));
    expect(a === b).toBe(false);
    expect(a.category).toBe("general");
    expect(b.category).toBe("wealth");
  });
});
