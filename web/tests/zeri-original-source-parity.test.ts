import { describe, expect, it, vi } from "vitest";
import { sha256, occurrences, undoNormalizations, bodyOf, extractFunction, extractConst } from "./helpers/vendoredSourceParity";
import { readFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { restoreProjectDisplaySource } from "./helpers/restoreProjectDisplaySource";
import { restoreV3161Source, restoreV3160AfterDisplaySource } from "./helpers/restoreV3161Source";
import { restoreBaziV314Source, restoreOwnedZeriSource } from "./helpers/restoreBaziV314Source";

import * as CT from "../src/platform/zeri/conditionTypes.js";
import * as CFC from "../src/platform/zeri/conditionFieldCheck.js";
import * as CG from "../src/platform/zeri/conditionGlyph.js";
import * as IO from "../src/platform/zeri/intervalOps.js";
import * as SO from "../src/platform/zeri/scanOrchestrator.js";
import * as HSE from "../src/platform/zeri/hourlyScanEngine.js";
import * as SS from "../src/platform/zeri/schemeStore.js";
import * as CM from "../src/platform/zeri/zeriCoverageMap.js";
import * as ZET from "../src/platform/zeri/zeriExplainText.js";
import * as TXS from "../src/platform/zeri/tianxingSnapshot.js";
import * as BZCT from "../src/platform/zeri/baziZeriConditionTypes.js";
import * as BZSE from "../src/platform/zeri/baziZeriScanEngine.js";
import * as BZS from "../src/platform/zeri/baziZeriSnapshot.js";
import * as HLCT from "../src/platform/zeri/huangliZeriConditionTypes.js";
import * as HLSE from "../src/platform/zeri/huangliZeriScanEngine.js";
import * as HLS from "../src/platform/zeri/huangliZeriSnapshot.js";
import * as QMCT from "../src/platform/zeri/qimenConditionTypes.js";
import * as QMSE from "../src/platform/zeri/qimenScanEngine.js";
import * as QMS from "../src/platform/zeri/qimenZeriSnapshot.js";
import * as TYCT from "../src/platform/zeri/taiyiZeriConditionTypes.js";
import * as TYSE from "../src/platform/zeri/taiyiZeriScanEngine.js";
import * as TYS from "../src/platform/zeri/taiyiZeriSnapshot.js";
import * as ZWCT from "../src/platform/zeri/ziweiZeriConditionTypes.js";
import * as ZWSE from "../src/platform/zeri/ziweiZeriScanEngine.js";
import * as ZWS from "../src/platform/zeri/ziweiZeriSnapshot.js";
import * as LRCT from "../src/platform/zeri/liurengZeriConditionTypes.js";
import * as LRSE from "../src/platform/zeri/liurengZeriScanEngine.js";
import * as LRS from "../src/platform/zeri/liurengZeriSnapshot.js";
import * as SSCT from "../src/platform/zeri/sanshiZeriConditionTypes.js";
import * as SSSE from "../src/platform/zeri/sanshiZeriScanEngine.js";
import * as SSS from "../src/platform/zeri/sanshiZeriSnapshot.js";
import * as SSO from "../src/platform/zeri/sanshiOptionSplit.js";
import * as QZCT from "../src/platform/zeri/qizhengZeriConditionTypes.js";
import * as QZS from "../src/platform/zeri/qizhengZeriSnapshot.js";
import * as INCT from "../src/platform/zeri/indiaZeriConditionTypes.js";
import * as INS from "../src/platform/zeri/indiaZeriSnapshot.js";

// Historical fixtures explicitly excluded the selected chart body. Reproduce
// their original stub only in this replay; saved-case UI tests exercise the real builder.
vi.mock("../src/platform/zeri/shims/astroAiSnapshot.js", () => {
  const unavailable = () => { throw new Error("未随包：astroAiSnapshot（选中时刻星盘正文段）未接线，快照不产该段"); };
  return { buildAstroSnapshotContent: unavailable, buildAstroSnapshotText: unavailable,
    default: { buildAstroSnapshotContent: unavailable, buildAstroSnapshotText: unavailable } };
});

/**
 * 择日（zeri）十技法引擎 · 原版逐字移植金标一致。
 *
 * 四条独立证据链：
 *  1) vendored 整文件副本：头记录原版路径 + 原版 sha256；把声明的归一化（仅 import/export
 *     模块路径改写）、版本迁移及已登记显示修改逐条**逆向**回放后，字节 sha256 必须等于原版 sha256。
 *  2) 逐字提取产物（liurengMainCore.js）：从落盘文件按与生成脚本同样的方式重新抠出
 *     函数体 / 常量 / 行区间块，sha256 必须等于生成期记录的原版片断 sha256。
 *  3) 复用副本登记：本仓既有逐字副本（astroClassical/qimen/taiyi/liureng/calendar/suzhan/
 *     yizhangjing 各批次产物）逐条登记原版 sha 与仓库副本 sha；逐字节一致者在此复核。
 *  4) 金标回放：733 例（十家条件类型编译/字段校验/摘要、intervalOps、scanOrchestrator 编排、
 *     十技法 ScanEngine 逐时辰/逐日扫描（多条件树 × 多时段 × 边界 × 流派开关）、快照全文、
 *     墙钟换算、方案库）由 scripts/generate-zeri-oracle.cjs 用**未改动的原版引擎**（esbuild
 *     直执行）算出；此处用本仓 vendored 引擎重放，逐项一致。
 *
 * 声明替换（fixture meta.stubbed）：后端模块以确定性桩替换（桩源存 fixture.meta.stubSource，
 * 两侧同源求值；产品链路 shim 恒 fail-closed 不可能走到桩）；React 组件 LiuRengMain 逐字切片；
 * utils/astroAiSnapshot 在历史录制时未随包（本回放两侧同桩，不参与该段 parity）；
 * 当前产品链路转发共享原版 builder，真实保存盘正文由 ai-saved-manual-*-v314 测试覆盖。
 */

type Op = { op: "sub"; from: string; to: string; count: number };

const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/zeri-original-source-oracle.json"), "utf8"),
);
const META = oracle.meta as any;
const FILES = META.files as Record<string, any>;
const ROOT = path.resolve(process.cwd(), "src/platform/zeri");
const v3132Deltas: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/zeri-v3132-reversible-deltas.json"), "utf8"),
);
const ownedAdaptations: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/zeri-owned-source-adaptations.json"), "utf8"),
);
const v3170Updates: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/frontend-v3170-reference-updates.json"), "utf8"),
);

const jsonNorm = (value: unknown) => JSON.parse(JSON.stringify(value === undefined ? null : value));

function historicalBytes(bytes: Buffer, name: string): Buffer {
  bytes = restoreV3161Source(bytes, path.resolve(ROOT, name));
  if (name === "baziLunarLocal.js") {
    bytes = restoreBaziV314Source(bytes);
  } else {
    bytes = restoreOwnedZeriSource(bytes, name);
  }
  // The 3.14 facts layer was added after the recorded display commit.
  bytes = restoreProjectDisplaySource(bytes, path.join(ROOT, name));
  bytes = restoreV3160AfterDisplaySource(bytes, path.join(ROOT, name));
  const delta = v3132Deltas.files[name];
  if (!delta) return bytes;
  expect(sha256(bytes), `${name} 3.13.1 更新文件的摘要`).toBe(delta.updatedSha256);
  let out = bytes;
  for (const edit of [...delta.changes].reverse()) {
    const after = Buffer.from(edit.after, "base64");
    const before = Buffer.from(edit.before, "base64");
    expect(out.subarray(edit.start, edit.end).equals(after), `${name} 更新片段与记录不一致`).toBe(true);
    out = Buffer.concat([out.subarray(0, edit.start), before, out.subarray(edit.end)]);
  }
  return out;
}

/** 行区间块抠取（按落盘文件里的标记行取两标记之间的行，与生成期行区间同域）。 */
function extractBlock(text: string, startMark: string, endMark: string): string {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => line === startMark);
  const end = lines.findIndex((line) => line === endMark);
  expect(start, `缺块起标记 ${startMark}`).toBeGreaterThanOrEqual(0);
  expect(end, `缺块止标记 ${endMark}`).toBeGreaterThanOrEqual(0);
  expect(end, `${startMark} 必须在 ${endMark} 之前`).toBeGreaterThan(start);
  return lines.slice(start + 1, end).join("\r\n");
}

describe("择日 vendored 文件 · 原版 sha256 逐文件核对", () => {
  it("引擎全量 38 件与依赖：逐项校验版本改动，并还原历史副本验证原版摘要", async () => {
    const names = Object.keys(FILES).sort();
    expect(names.length, "vendored 文件数").toBeGreaterThanOrEqual(70);
    const REUSED_SHIMS: Record<string, string> = {
      "dispositorChain.js": 'export * from "../../renderers/astroClassical/dispositorChain.js";\n',
    };
    let astroOracle: any = null;
    let engine = 0;
    for (const name of names) {
      const entry = FILES[name];
      const target = path.join(ROOT, name);
      if (Object.hasOwn(REUSED_SHIMS, name)) {
        const shim = (await readFile(target, "utf8")).replace(/\r\n/g, "\n");
        expect(shim, `${name} 必须为规范重导出 shim`).toBe(REUSED_SHIMS[name]);
        astroOracle ??= JSON.parse(
          readFileSync(path.resolve(process.cwd(), "tests/fixtures/astro-classical-original-source-oracle.json"), "utf8"),
        );
        expect(astroOracle.meta.files[name].originalSha256, `${name} 原版 sha256 与规范来源一致`).toBe(entry.originalSha256);
        continue;
      }
      const bytes = historicalBytes(await readFile(target), name);
      expect(sha256(bytes), `${name} 落盘 sha256 与 fixture 不符`).toBe(entry.vendoredSha256);
      const text = bytes.toString("utf8");
      if (entry.kind === "json") {
        expect(sha256(bytes), `${name}（JSON 数据表）必须与原版逐字节一致`).toBe(entry.originalSha256);
        continue;
      }
      expect(text.startsWith(META.headerBegin), `${name} 必须带来源头`).toBe(true);
      expect(text.includes(entry.source), `${name} 头部必须记录原版路径`).toBe(true);
      expect(text.includes(entry.originalSha256), `${name} 头部必须记录原版 sha256`).toBe(true);
      const body = bodyOf(text, META.bodyMark, name);
      const original = undoNormalizations(body, entry.normalizations as Op[], name, false);
      expect(sha256(Buffer.from(original, "utf8")), `${name} 正文还原后必须与原版逐字节一致`).toBe(entry.originalSha256);
      if (entry.source.startsWith("divination/zeri/")) engine += 1;
    }
    expect(engine, "divination/zeri 引擎件数").toBe(38);
  });

  it("3.13.2 上游的神煞源码和两张紫微表逐字节一致", async () => {
    const sourceHash: Record<string, string> = {
      "baziShenShaLocal.js": "e46b02fa864be6e2d028d2f1cd0008de875ab0baa3fcf30176d152606f11d605",
      "tables/ziweige.json": "8c96fe5771de5fc55e2b58b1839d17a622726f4b88870a59031ebfe9c3badce5",
      "tables/ziweiliuchangqu.json": "f95b5ba3d96a7572e2e16650585e2376f0f5cae949cf054b4cb341e3a55f52e3",
    };
    for (const [name, expected] of Object.entries(sourceHash)) {
      const target = path.join(ROOT, name);
      const bytes = restoreProjectDisplaySource(restoreOwnedZeriSource(await readFile(target), name), target);
      const actual = name.endsWith(".js") ? Buffer.from(bodyOf(bytes.toString("utf8"), META.bodyMark, name)) : bytes;
      expect(sha256(actual), name).toBe(expected);
    }
  });

  it("项目六壬和三式适配层的精确改动可还原为已校验的原版扫描框架", async () => {
    for (const name of ["liurengZeriScanV3132.js", "sanshiZeriScanV3132.js"]) {
      const entry = ownedAdaptations.files[name];
      expect(entry.description).toContain("App-owned");
      const bytes = historicalBytes(await readFile(path.join(ROOT, name)), name);
      expect(sha256(bytes), name).toBe(FILES[entry.baseFile].vendoredSha256);
    }
  });

  it("目录内所有 .js/.json 均已登记（无匿名副本；shims 为声明替身另行登记）", async () => {
    const listed: string[] = [];
    for (const entry of await readdir(ROOT)) {
      if (entry.endsWith(".js")) listed.push(entry);
    }
    for (const entry of await readdir(path.join(ROOT, "tables"))) {
      if (entry.endsWith(".json")) listed.push(`tables/${entry}`);
    }
    const adapters = Object.keys(ownedAdaptations.files).filter(name => !FILES[name] && !name.startsWith("../"));
    const declared = [...Object.keys(FILES), ...adapters, "liurengMainCore.js"].sort();
    expect(listed.sort()).toEqual(declared);
    // shims：声明替身（后端 fail-closed / 未随包链路），sha 冻结
    for (const [name, shim] of Object.entries(META.shims as Record<string, any>)) {
      const bytes = await readFile(path.join(ROOT, shim.path));
      if (name === "astroAiSnapshot.js") {
        // App-owned adapter graduated from the historical unavailable stub.
        const adapter = await vi.importActual<typeof import("../src/platform/zeri/shims/astroAiSnapshot.js")>("../src/platform/zeri/shims/astroAiSnapshot.js");
        const shared = await import("../src/ai/original/astro/astroAiSnapshot");
        expect(adapter.buildAstroSnapshotContent).toBe(shared.buildAstroSnapshotContent);
        expect(Object.keys(adapter)).toEqual(["buildAstroSnapshotContent"]);
      } else {
        expect(sha256(bytes), `shim ${name} sha`).toBe(shim.sha256);
      }
    }
    expect(Object.keys(META.shims).length).toBeGreaterThanOrEqual(5);
  });

  it("复用副本登记：本仓既有逐字副本（各批次产物）目标存在；逐字节一致者复核 sha", () => {
    const reused = META.reused as Array<any>;
    expect(reused.length).toBeGreaterThanOrEqual(20);
    let byteIdentical = 0;
    for (const entry of reused) {
      const target = path.resolve(ROOT, entry.target);
      const bytes = historicalBytes(readFileSync(target), entry.target);
      if (entry.byteIdentical) {
        byteIdentical += 1;
        expect(sha256(bytes), `${entry.source} → ${entry.evidence} 必须与原版逐字节一致`).toBe(entry.originalSha256);
      }
    }
    // 复用面须含四类以上证据：astroClassical（占星类）/ qimen / taiyi / liureng / calendar / suzhan / yizhangjing
    const evidences = reused.map((entry) => entry.evidence).join("\n");
    for (const key of ["astroClassical", "qimen", "taiyi", "liureng", "calendar", "suzhan", "yizhangjing"]) {
      expect(evidences, `复用证据须覆盖 ${key}`).toContain(key);
    }
    expect(byteIdentical, "逐字节一致的复用副本数").toBeGreaterThanOrEqual(8);
  });

  it("无残留行内 require / 双引号相对 import（ESM 归一化已完成）", async () => {
    for (const name of Object.keys(FILES)) {
      if (name === "dispositorChain.js") continue;
      const entry = FILES[name];
      if (entry.kind === "json") continue;
      const text = await readFile(path.join(ROOT, name), "utf8");
      const body = bodyOf(text, META.bodyMark, name);
      expect(occurrences(body, "require("), `${name} 正文不得残留行内 require`).toBe(0);
    }
  });
});

describe("择日逐字提取产物 · 片断 sha256 复核", () => {
  it("liurengMainCore.js：重导出 liurenReference.js，各片断从规范来源抠出后 sha256 等于原版片断", async () => {
    const core = META.extracted["liurengMainCore.js"];
    expect(core).toBeTruthy();
    const target = path.join(ROOT, "liurengMainCore.js");
    const shimText = (await readFile(target, "utf8")).replace(/\r\n/g, "\n");
    expect(shimText, "liurengMainCore.js 必须为规范重导出 shim").toBe('export * from "../liureng/liurenReference.js";\n');
    const refTarget = path.resolve(ROOT, "../liureng/liurenReference.js");
    const refText = restoreProjectDisplaySource(await readFile(refTarget), refTarget).toString("utf8");
    const sourceMap = core.sources as Record<string, string>;
    expect(Object.keys(sourceMap).length, "记录的原版文件数").toBeGreaterThanOrEqual(1);
    for (const originalPath of Object.keys(sourceMap)) {
      expect(refText, `规范来源头部须记录原版路径 ${originalPath}`).toContain(originalPath);
    }
    const slices = core.slices as Record<string, any>;
    expect(Object.keys(slices).length, "提取片断数").toBeGreaterThanOrEqual(7);
    const refLines = refText.split(/\r?\n/);
    for (const [name, slice] of Object.entries(slices)) {
      let chunk: string;
      if (slice.kind === "function") chunk = extractFunction(refText, name);
      else if (slice.kind === "const") chunk = extractConst(refText, name);
      else {
        const start = refLines.indexOf("export const DA_GE_META = {");
        const cleanIdx = refLines.indexOf("function cleanKey(key){");
        let end = cleanIdx - 1;
        while (end > start && refLines[end] === "") end -= 1;
        expect(start, "reference-core 起点必须在规范来源中存在").toBeGreaterThanOrEqual(0);
        expect(cleanIdx, "cleanKey 边界必须在规范来源中存在").toBeGreaterThan(start);
        chunk = refLines.slice(start, end + 1).join("\r\n");
      }
      expect(sha256(chunk), `${name}（原版 ${slice.source} 行 ${slice.startLine}-${slice.endLine}）`).toBe(slice.sha256);
    }
  });
});

// ─────────────────────── 金标回放 ───────────────────────
const BOOK_MODULES: Record<string, any> = {
  tianxing: { types: CT.CONDITION_TYPES, newLeaf: CT.newLeaf, newGroup: CT.newGroup, compile: CT.compileTree, summary: CG.conditionSummaryText },
  qimen: { types: QMCT.QIMEN_CONDITION_TYPES, newLeaf: QMCT.newQimenLeaf, newGroup: QMCT.newQimenGroup, compile: QMCT.compileQimenTree, summary: QMCT.qimenLeafSummary },
  huangli: { types: HLCT.HUANGLI_CONDITION_TYPES, newLeaf: HLCT.newHuangliLeaf, newGroup: HLCT.newHuangliGroup, compile: HLCT.compileHuangliTree, summary: HLCT.huangliLeafSummary },
  bazi: { types: BZCT.BAZI_CONDITION_TYPES, newLeaf: BZCT.newBaziLeaf, newGroup: BZCT.newBaziGroup, compile: BZCT.compileBaziTree, summary: BZCT.baziLeafSummary },
  taiyi: { types: TYCT.TAIYI_CONDITION_TYPES, newLeaf: TYCT.newTaiyiLeaf, newGroup: TYCT.newTaiyiGroup, compile: TYCT.compileTaiyiTree, summary: TYCT.taiyiLeafSummary },
  ziwei: { types: ZWCT.ZIWEI_CONDITION_TYPES, newLeaf: ZWCT.newZiweiLeaf, newGroup: ZWCT.newZiweiGroup, compile: ZWCT.compileZiweiTree, summary: ZWCT.ziweiLeafSummary },
  liureng: { types: LRCT.LIURENG_CONDITION_TYPES, newLeaf: LRCT.newLiurengLeaf, newGroup: LRCT.newLiurengGroup, compile: LRCT.compileLiurengTree, summary: LRCT.liurengLeafSummary },
  sanshi: { types: SSCT.SANSHI_CONDITION_TYPES, newLeaf: SSCT.newSanshiLeaf, newGroup: SSCT.newSanshiGroup, compile: SSCT.compileSanshiTree, summary: SSCT.sanshiLeafSummary },
  qizheng: { types: QZCT.QIZHENG_CONDITION_TYPES, newLeaf: QZCT.newQizhengLeaf, newGroup: QZCT.newQizhengGroup, compile: QZCT.compileQizhengTree, summary: QZCT.qizhengLeafSummary },
  india: { types: INCT.INDIA_CONDITION_TYPES, newLeaf: INCT.newIndiaLeaf, newGroup: INCT.newIndiaGroup, compile: INCT.compileIndiaTree, summary: INCT.indiaLeafSummary },
};

/** 与生成脚本逐字同式的天星 fields 构造（format 双式）。 */
function makeTxFields(spec: any) {
  return {
    date: { value: { format: (f: string) => (f === "YYYY-MM-DD" ? spec.date : `${spec.date} ${spec.time}`) } },
    time: { value: { format: (f: string) => (f === "HH:mm:ss" ? spec.time : `${spec.date} ${spec.time}`) } },
    pos: { value: spec.pos }, lon: { value: spec.lon }, lat: { value: spec.lat },
    zone: { value: spec.zone }, zodiacal: { value: spec.zodiacal }, siderealAyanamsa: { value: spec.siderealAyanamsa },
  };
}

function runSnapshotCase(spec: any) {
  const builder = ({
    qimen: QMS.buildQimenZeriSnapshotExtra, huangli: HLS.buildHuangliZeriSnapshotExtra,
    bazi: BZS.buildBaziZeriSnapshotExtra, taiyi: TYS.buildTaiyiZeriSnapshotExtra,
    ziwei: ZWS.buildZiweiZeriSnapshotExtra, liureng: LRS.buildLiurengZeriSnapshotExtra,
    sanshi: SSS.buildSanshiZeriSnapshotExtra, qizheng: QZS.buildQizhengZeriSnapshotExtra,
    india: INS.buildIndiaZeriSnapshotExtra,
  } as Record<string, any>)[spec.book];
  expect(builder, `snapshot builder ${spec.book}`).toBeTruthy();
  return builder({
    ...spec.base,
    tree: spec.uiTree,
    results: spec.resultsNull ? null : spec.rows,
    truncated: spec.truncated,
    maxRows: spec.maxRows,
    explainRows: spec.explainRows,
    ...(spec.mode === "with-explain"
      ? { explainAt: (_row: any, i: number) => (i < spec.explainList.length ? JSON.parse(JSON.stringify(spec.explainList[i])) : null) }
      : {}),
  });
}

function runCase(item: any): any {
  const { group, fn, args } = item;
  switch (group) {
    case "compile-default": {
      const book = BOOK_MODULES[fn.split(":")[0]];
      return book.compile({ ...book.newGroup("all"), children: [book.newLeaf(args[0])] });
    }
    case "leaf-summary": {
      if (fn === "tianxing:conditionSummary-obj") return CG.conditionSummary(CT.newLeaf("aspect"));
      const book = BOOK_MODULES[fn.split(":")[0]];
      return book.summary(book.newLeaf(args[0]));
    }
    case "field-check": {
      const book = BOOK_MODULES[fn.split(":")[0]];
      const spec = book.types[args[0]];
      return CFC.emptyNumberFieldError(spec, { ...spec.defaults, [args[1]]: "" });
    }
    case "compile-tree": {
      const book = BOOK_MODULES[fn.split(":")[0]];
      const mode = fn.split(":")[1];
      if (mode === "nested") {
        const [t0, t1, t2, t3] = args[0];
        const inner = { ...book.newGroup("any"), children: [book.newLeaf(t1), { ...book.newLeaf(t2), negate: true }] };
        const third = t3 ? { ...book.newLeaf(t3), joiner: "xor" } : null;
        const children = [book.newLeaf(t0), { ...inner, joiner: "any" }, ...(third ? [third] : [])];
        return book.compile({ ...book.newGroup("all"), children });
      }
      if (mode === "empty-group-error") return book.compile(book.newGroup("all"));
      return book.compile({ ...book.newGroup("all"), children: [book.newLeaf(args[0][0]), { kind: "leaf", type: "__no_such_type__", negate: false, joiner: "all", params: {} }] });
    }
    case "registry-audit":
      if (fn === "audit:unknown-type") return CT.auditTreeAgainstRegistry({ kind: "group", children: [{ kind: "leaf", type: "__dead__", params: {} }] }, CT.CONDITION_TYPES);
      if (fn === "audit:dead-option") return CT.auditTreeAgainstRegistry({ kind: "group", children: [{ kind: "leaf", type: "in_sign", params: { planet: "Moon", signs: [0, 99] } }] }, CT.CONDITION_TYPES);
      if (fn === "audit:all-legal") return CT.auditTreeAgainstRegistry({ kind: "group", children: [CT.newLeaf("aspect")] }, CT.CONDITION_TYPES);
      return CT.auditTreeAgainstRegistry(CT.newLeaf("midpoint"), CT.CONDITION_TYPES);
    case "options": {
      const map: Record<string, any> = {
        "tianxing:SCAN_BODIES": CT.SCAN_BODIES, "tianxing:JOINER_CN": CT.JOINER_CN, "tianxing:GROUP_TYPES": CT.GROUP_TYPES,
        "qimen:QIMEN_PALACE_OPTIONS": QMCT.QIMEN_PALACE_OPTIONS, "huangli:JIANCHU_NAMES": HLCT.JIANCHU_NAMES,
        "taiyi:GONG16": TYCT.GONG16, "ziwei:ZW_MAIN14": ZWCT.ZW_MAIN14, "liureng:LR_KE_FAMILY": LRCT.LR_KE_FAMILY,
        "sanshi:SANSHI_FAMILIES-prefixes": SSCT.SANSHI_FAMILIES.map((f: any) => ({ prefix: f.prefix, famKey: f.famKey, cn: f.cn })),
        "qizheng:QZ_BODIES": QZCT.QZ_BODIES, "india:IN_SIGNS": INCT.IN_SIGNS,
      };
      return map[fn];
    }
    case "coverage": return CM.ZERI_COVERAGE_MAP;
    case "explain-text": {
      if (fn === "ZERI_GATE_CN") return ZET.ZERI_GATE_CN;
      if (fn === "collectZeriUiLeaves") return ZET.collectZeriUiLeaves({ kind: "group", children: [CT.newLeaf("aspect"), { ...CT.newLeaf("in_sign"), negate: true }] });
      if (fn === "zeriRowDurationMin") return [ZET.zeriRowDurationMin({ durationMin: 90 }), ZET.zeriRowDurationMin({ start: "2026-10-17 01:00", end: "2026-10-17 03:30" }), ZET.zeriRowDurationMin({ start: "2026-10-17 03:30", end: "2026-10-17 01:00" })];
      if (fn === "buildZeriRowExplainLines") return ZET.buildZeriRowExplainLines({ tree: { kind: "group", op: "all", pass: true, children: [{ kind: "leaf", type: "aspect", pass: true, actual: "月刑日" }] } }, CT.newLeaf("aspect"), CG.conditionSummaryText, "  ");
      return ZET.buildZeriRowExplainLines({ tree: null, err: "invalid_time" }, null, CG.conditionSummaryText, "  ");
    }
    case "interval-ops": {
      const splitArgs: Record<string, any[]> = {
        "splitByMonth:single": ["2026/10/17", "00:00:00", "2026/10/17", "23:59:59"],
        "splitByMonth:three": ["2026/10/30", "06:00:00", "2026/12/02", "05:59:59"],
        "splitByMonth:year": ["2026/12/15", "12:00:00", "2027/02/02", "03:00:00"],
        "splitByMonth:leapFeb": ["2028/02/01", "00:00:00", "2028/03/01", "00:00:00"],
        "splitByMonth:reversed": ["2026/10/17", "00:00:00", "2026/10/16", "23:59:59"],
        "splitByMonth:default-times": ["2026/10/31", "", "2026/11/01", ""],
      };
      const stitchArgs: Record<string, any[]> = {
        "stitchIntervals:merge": [[[{ start: "a1", end: "a2", startJd: 1, endJd: 1.5 }], [{ start: "a2", end: "a3", startJd: 1.5 - 0.4 / 1440, endJd: 2 }]]],
        "stitchIntervals:unsorted-gap": [[[{ start: "x", end: "y", startJd: 3, endJd: 3.5 }, { start: "a", end: "b", startJd: 1, endJd: 1.5 }]]],
        "stitchIntervals:contain": [[[{ start: "a", end: "b", startJd: 1, endJd: 3 }, { start: "c", end: "d", startJd: 1.5, endJd: 2 }]]],
        "stitchIntervals:empty": [[]],
        "stitchIntervals:durationMin-round": [[[{ start: "a", end: "b", startJd: 10, endJd: 10 + 25 / 1440 }]]],
      };
      if (splitArgs[fn]) return (IO.splitByMonth as any)(...splitArgs[fn]);
      return (IO.stitchIntervals as any)(...stitchArgs[fn]);
    }
    case "hourly-shell": {
      if (fn === "zoneOffsetMinutes") return [HSE.zoneOffsetMinutes(8), HSE.zoneOffsetMinutes(8.5), HSE.zoneOffsetMinutes(-3), HSE.zoneOffsetMinutes("+08:00"), HSE.zoneOffsetMinutes("8"), HSE.zoneOffsetMinutes("-0530"), HSE.zoneOffsetMinutes(undefined), HSE.zoneOffsetMinutes("bogus")];
      if (fn === "wallToMs/msToWall") {
        const out: any[] = [];
        for (const [d, t, off] of [["2026-10-17", "12:34", 480], ["1984-02-02", "23:30", 480], ["2026-10-17", "00:00", -180], ["0-99", "00:00", 480]] as Array<[string, string, number]>) {
          const ms = HSE.wallToMs(d, t, off);
          out.push({ ms, wall: HSE.msToWall(ms, off), text: HSE.wallText(HSE.msToWall(ms, off)) });
        }
        return out;
      }
      return HSE.makeHourlyScanEngine({ name: "x" } as any);
    }
    case "sanshi-split": {
      const SANSHI_OPTS = { paiPanType: 3, qijuMethod: "zhirun", school: "转盘", timeAlg: 0, after23NewDay: 1, lateZiHourUseNextDay: 1, taiyiAccum: 0, guirengType: 0 };
      if (fn === "splitSanshiOptions") return SSO.splitSanshiOptions(SANSHI_OPTS);
      if (fn === "splitSanshiOptions:empty") return SSO.splitSanshiOptions();
      return SSO.SANSHI_SPLIT_ALL_KEYS;
    }
    case "huangli":
      return HLSE.explainHuangliAt({ tree: null as any, t: "bogus" });
    case "snapshot": {
      const spec = args[0];
      if (spec.mode === "rows") {
        const builder = ({ qizheng: QZS.buildQizhengZeriSnapshotExtra, india: INS.buildIndiaZeriSnapshotExtra } as Record<string, any>)[spec.book];
        return builder({ ...spec.base, tree: spec.uiTree, results: spec.rows, truncated: spec.truncated, maxRows: spec.maxRows, explainRows: spec.explainRows });
      }
      return runSnapshotCase(spec);
    }
    case "tianxing-snapshot": {
      const spec = args[0];
      if (fn === "formatGpsDms") return [TXS.formatGpsDms(119.3167, 26.0833), TXS.formatGpsDms(-0.5, 0), TXS.formatGpsDms(0, -30.5), TXS.formatGpsDms(undefined as any, undefined as any)];
      const chart = spec.chartRef === "realChart" ? oracle.inputs.realChart : null;
      return (TXS.buildTianxingSnapshot as any)(
        chart,
        spec.spec.fields === false ? null : makeTxFields(spec.fieldsSpec),
        null,
        {
          cfg: spec.spec.cfg,
          tree: spec.spec.tree === false ? null : spec.uiTree,
          results: spec.spec.results,
          truncated: !!spec.spec.truncated,
          maxRows: spec.spec.maxRows,
          explainRows: spec.spec.explainRows || 0,
          ...(spec.spec.explainList ? { explainAt: (_row: any, i: number) => (spec.spec.explainList[i] ? JSON.parse(JSON.stringify(spec.spec.explainList[i])) : null) } : {}),
        },
      );
    }
    case "scheme-store": {
      if (fn === "import:bad-json") return SS.importSchemes("not json");
      if (fn === "import:format-mismatch") return SS.importSchemes(JSON.stringify({ format: "nope", schemes: [] }));
      const imported = SS.importSchemes(JSON.stringify({
        format: "horosa-zeri-schemes",
        schemes: [
          { id: "s_fixed_1", name: "方案甲", savedAt: "2026-10-01T00:00:00.000Z", config: { hsys: 0 }, tree: { kind: "group", children: [] } },
          { id: "s_fixed_2", name: "方案乙", savedAt: "2026-10-02T00:00:00.000Z", config: { hsys: 2 }, tree: { kind: "group", children: [] } },
        ],
      }));
      const listed = SS.listSchemes().map((s: any) => ({ id: s.id, name: s.name, savedAt: s.savedAt }));
      const renamed = SS.renameScheme("s_fixed_1", "方案甲改");
      const renamedBlank = SS.renameScheme("s_fixed_1", "  ");
      const renamedMissing = SS.renameScheme("nope", "X");
      const afterRename = SS.listSchemes().map((s: any) => ({ id: s.id, name: s.name }));
      SS.deleteScheme("s_fixed_2");
      const afterDelete = SS.listSchemes().map((s: any) => s.id);
      const exported = JSON.parse(SS.exportSchemes());
      delete exported.exportedAt;
      const qimenMismatch = SS.qimenZeriSchemeStore.importSchemes(JSON.stringify({ format: "horosa-zeri-schemes", schemes: [{ id: "x", name: "x", tree: {} }] }));
      return { imported, listed, renamed, renamedBlank, renamedMissing, afterRename, afterDelete, exported, qimenMismatch };
    }
    default:
      throw new Error(`未登记的用例组 ${group}`);
  }
}

/** localStorage 双（与生成脚本 installStorageDouble 同形：窗口/全局两层同指同一确定性存储）。 */
function withStorageDouble(fn: () => any): any {
  const map = new Map<string, string>();
  const double = {
    getItem: (k: string) => (map.has(String(k)) ? map.get(String(k))! : null),
    setItem: (k: string, v: string) => { map.set(String(k), String(v)); },
    removeItem: (k: string) => { map.delete(String(k)); },
    clear: () => { map.clear(); },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    get length() { return map.size; },
  };
  const previousLocal = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const win = globalThis.window as any;
  const previousWinLocal = win ? Object.getOwnPropertyDescriptor(win, "localStorage") : undefined;
  Object.defineProperty(globalThis, "localStorage", { value: double as any, configurable: true, writable: true });
  let previousWinLocalSet = false;
  if (win) {
    // jsdom 的 window/localStorage 各自持有：两处都要指同一双（原版 safeStorage 读 window.localStorage）
    Object.defineProperty(win, "localStorage", { value: double as any, configurable: true, writable: true });
    previousWinLocalSet = true;
  }
  try {
    return fn();
  } finally {
    if (previousLocal) Object.defineProperty(globalThis, "localStorage", previousLocal);
    else delete (globalThis as any).localStorage;
    if (win && previousWinLocalSet) {
      if (previousWinLocal) Object.defineProperty(win, "localStorage", previousWinLocal);
      else delete win.localStorage;
    }
  }
}

const CASE_RUNNER: Record<string, (item: any) => any> = {
  "scheme-store": (item) => withStorageDouble(() => runCase(item)),
};

describe("择日金标 · 原版引擎逐项一致", () => {
  const cases: any[] = oracle.cases;

  it("三式择时把共同时间算法传给六壬，并保留主页六壬和太乙扫描选项", () => {
    expect(SSO.splitSanshiOptions({ timeAlg: 0, fenZhouYe: "maoyou", seHaiBoundary: "meng",
      taiyiSchool: { school: "test" } })).toEqual({
      liureng: { timeAlg: 0, fenZhouYe: "maoyou", seHaiBoundary: "meng" },
      qimen: { timeAlg: 0 },
      taiyi: { school: { school: "test" } },
    });
  });

  it("紫微择日快照按原版显示晚子时和缺省安星农历", () => {
    expect(ZWS.ziweiZeriCalibreLine({ lateZi: "zi_chu", ziweiLunarBasis: "calendar" }, { lateZi: "global" }))
      .toContain("晚子时=子初换日(强制)(工作台)≠跟随全局(默认:柱随全局,安星按当日)(显示盘)");
    expect(ZWS.ziweiZeriCalibreLine({ ziweiLunarBasis: "calendar" }, { lateZi: "global" }))
      .toBe("扫描口径:与显示盘(全局紫微设置)一致");
  });

  it("夹具自洽：≥400 例（十家全类型编译/摘要/校验 + 编排 + 快照 + 方案库），十家条件类型全数登记", () => {
    expect(cases.length + oracle.scans.length + oracle.orchestrator.length).toBeGreaterThanOrEqual(400);
    const typeKeys = META.typeKeys as Record<string, string[]>;
    expect(Object.keys(typeKeys).length).toBe(10);
    let totalTypes = 0;
    for (const [book, keys] of Object.entries(typeKeys)) {
      expect(keys.length, `${book} 条件类型数`).toBeGreaterThanOrEqual(7);
      expect(Object.keys(BOOK_MODULES[book].types).sort()).toEqual([...keys].sort());
      totalTypes += keys.length;
    }
    expect(totalTypes, "十家条件类型总数").toBeGreaterThanOrEqual(150);
    expect(META.stubSource.scan).toContain("stubScanResponse");
    expect(META.stubbed.length).toBeGreaterThanOrEqual(5);
  });

  it("逐例回放：编译/摘要/字段校验/选项表/intervalOps/墙钟/方案库/快照全量一致", { timeout: 120_000 }, () => {
    // 快照缺省上限读 globalSetup（生成期在无 localStorage 环境下跑）→ 清键对齐
    try { (globalThis as any).localStorage?.removeItem("globalSetup"); } catch { /* ignore */ }
    for (const item of cases) {
      const runner = CASE_RUNNER[item.group] || runCase;
      let actual: any;
      try {
        actual = jsonNorm(runner(item));
      } catch (error: any) {
        actual = { __error: String(error?.message ?? error) };
      }
      // 3.13.1 splits one Ziwei pattern into three, so this one historical
      // label now reports 53; all other fixture fields remain unchanged.
      const currentCases = ownedAdaptations.v315.expectedCases as Record<string, { expected?: unknown; referenceSha256: string }>;
      const current = currentCases[`${item.group}/${item.fn}`];
      if (current && !Object.hasOwn(current, "expected")) {
        const canonical = JSON.stringify(actual, (_, value) => value && typeof value === "object" && !Array.isArray(value)
          ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value);
        expect(sha256(canonical), `${item.group}/${item.fn}`).toBe(current.referenceSha256);
        continue;
      }
      const v3170Entry = (v3170Updates.zeri as Array<{ group: string; fn: string; expected: unknown }>).find(
        (u) => u.group === item.group && u.fn === item.fn,
      );
      const expected = v3170Entry ? v3170Entry.expected
        : current ? current.expected
        : item.group === "leaf-summary" && item.fn === "ziwei:leafSummary" && item.args?.[0] === "geju_hit"
        ? String(item.expected).replace("格局命中(51 格)", "格局命中(53 格)")
        : item.expected;
      expect(actual, `${item.group} / ${item.fn}（${JSON.stringify(item.args).slice(0, 120)}）`).toEqual(expected);
    }
  });

  it("十技法 ScanEngine 回放：多条件树 × 多时段 × 边界 × 流派开关（结果行 + 进度回传）全量一致", { timeout: 180_000 }, async () => {
    const scanners: Record<string, (args: any) => Promise<any>> = {
      qimen: QMSE.scanQimen, bazi: BZSE.scanBazi, taiyi: TYSE.scanTaiyi, ziwei: ZWSE.scanZiwei,
      liureng: LRSE.scanLiureng, sanshi: SSSE.scanSanshi, huangli: HLSE.scanHuangli,
    };
    const explainers: Record<string, (args: any) => any> = {
      qimen: QMSE.explainQimenAt, bazi: BZSE.explainBaziAt, taiyi: TYSE.explainTaiyiAt,
      ziwei: ZWSE.explainZiweiAt, liureng: LRSE.explainLiurengAt, sanshi: SSSE.explainSanshiAt,
      huangli: HLSE.explainHuangliAt,
    };
    expect(oracle.scans.length).toBeGreaterThanOrEqual(30);
    const seenBooks = new Set<string>();
    let totalRows = 0;
    for (const item of oracle.scans as Array<any>) {
      seenBooks.add(item.book);
      const isExplain = item.id === "explainAt";
      const fn = isExplain ? explainers[item.book] : scanners[item.book];
      expect(fn, `${item.book}:${item.id} 有对应引擎函数`).toBeTruthy();
      let actual: any;
      try {
        const progress: any[] = [];
        const out = await fn({ ...item.input, onProgress: (p: any) => progress.push({ done: p.done, total: p.total, hits: p.hits, partial: jsonNorm(p.partial) }) });
        actual = isExplain ? { result: jsonNorm(out), progress } : { result: jsonNorm(out), progress };
      } catch (error: any) {
        actual = { error: String(error?.message ?? error), code: error?.code ?? null, name: error?.name ?? null };
      }
      expect(actual, `${item.book}:${item.id}`).toEqual(item.expected);
      if (item.expected?.result?.intervals) totalRows += item.expected.result.intervals.length;
    }
    expect(seenBooks.size, "十家扫描覆盖（本批五家 + 引擎全量余五家）").toBe(7); // qimen/bazi/taiyi/ziwei/liureng/sanshi/huangli（天星/七政/印度为后端链）
    expect(totalRows, "扫描命中行总数（非全空冻结）").toBeGreaterThanOrEqual(80);
  });

  it("scanOrchestrator 编排回放：runScan（后端确定性桩）/ runSegmentedRemoteScan（injected fetchFn）/ 上限与取消", { timeout: 60_000 }, async () => {
    const scanStub = new Function("payload", `${META.stubSource.scan}\nreturn ${META.stubSource.scanEntry}(payload);`) as (payload: any) => any;
    const segStub = new Function("payload", `${META.stubSource.seg}\nreturn ${META.stubSource.segEntry}(payload);`) as (payload: any) => any;
    const hook = (name: string, values: any) => {
      if (name === "fetchElectionScan" || name === "fetchQizhengElectionScan" || name === "fetchIndiaElectionScan") return scanStub(values);
      throw new Error(`unexpected endpoint ${name}`);
    };
    const previous = (globalThis as any).__HOROSA_ZERI_SCAN_FETCH__;
    (globalThis as any).__HOROSA_ZERI_SCAN_FETCH__ = hook;
    try {
      for (const item of oracle.orchestrator as Array<any>) {
        let actual: any;
        try {
          if (item.fn === "runScanConstants") {
            actual = { maxHits: SO.MAX_TOTAL_HITS, maxSpanDays: SO.MAX_SPAN_DAYS_TOTAL };
          } else if (item.fn === "runScan") {
            const progress: any[] = [];
            const out = await SO.runScan({ base: item.input.base, tree: CT.compileTree({ ...CT.newGroup("all"), children: [CT.newLeaf("aspect")] }), onProgress: (p: any) => progress.push({ done: p.done, total: p.total, hits: p.hits, partial: jsonNorm(p.partial) }) });
            actual = { result: jsonNorm(out), progress };
          } else {
            const extra = item.input.options || {};
            const controller = { aborted: false, hit: 0 };
            const signal = { get aborted() { return controller.aborted; } };
            const fetchFn = async (body: any) => {
              controller.hit += 1;
              if (extra.abortAfter && controller.hit > extra.abortAfter) controller.aborted = true;
              return segStub(body);
            };
            const progress: any[] = [];
            const out = await SO.runSegmentedRemoteScan({
              payload: item.input.payload, fetchFn, signal,
              onProgress: (p: any) => progress.push({ done: p.done, total: p.total, hits: p.hits, partial: jsonNorm(p.partial) }),
              ...(extra.maxTotalHits ? { maxTotalHits: extra.maxTotalHits } : {}),
            });
            actual = { result: jsonNorm(out), progress };
          }
        } catch (error: any) {
          actual = { error: String(error?.message ?? error), name: error?.name ?? null, code: error?.code ?? null };
        }
        expect(actual, `${item.fn}:${item.id}`).toEqual(item.expected);
      }
    } finally {
      (globalThis as any).__HOROSA_ZERI_SCAN_FETCH__ = previous;
    }
    // 产品链路不再 blanket fail-closed：不注入钩子时真走 universal RPC（本环境无后端 → 传输错误原文，不是「需后端」文案）
    const mod = await import("../src/platform/zeri/shims/electionScan.js");
    let caught: any = null;
    try {
      await mod.fetchElectionScan({ startDate: "2026/10/17" } as any, {} as any);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeTruthy();
    expect(String(caught?.message || caught)).not.toMatch(/需后端|未接线/);
  });
});
