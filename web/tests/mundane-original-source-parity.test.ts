import { describe, expect, it } from "vitest";
import { restoreProjectDisplaySource } from "./helpers/restoreProjectDisplaySource";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import oracle from "./fixtures/mundane-original-source-oracle.json";
import * as MUN from "../src/platform/mundane/index";

/**
 * 世俗占星（mundane）vendored 文件来源校验 + 原版金标回放。
 *
 * ① 逐文件 sha256：每个 vendored 文件 = 来源头（原版路径 + 原版 sha256）+ 正文；正文与原版
 *    **逐字一致**，仅允许 fixture meta.files[*].normalizations 中逐条声明的变更（import 路径 /
 *    require→import / JSX 扩展名）。本测试把声明变更逐条**逆向**回放，要求还原出的字节其 sha256
 *    等于原版 sha256 —— 即证明「除声明变更外一字未改」，而不是只信文件头里写的一行哈希。
 * ② 金标回放：scripts/generate-mundane-oracle.cjs 用 esbuild 打包**未改动的原版模块**（含
 *    momentPipeline / solunar / vedicMundane 中逐字切出的纯函数区段）执行出的全部用例，
 *    逐例在 vendored 模块上复算并深比。
 */

type Op =
  | { op: "sub"; from: string; to: string; count: number }
  | { op: "insertBefore"; anchor: string; text: string; count: number };

type Case = { fn: string; args: any[]; expected: any };

const META = oracle.meta as any;
const FILES = META.files as Record<string, any>;
const SHIMS = (META.shims || {}) as Record<string, any>;
const CASES = oracle.cases as Case[];
const ROOT = path.resolve(process.cwd(), "src/platform/mundane");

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

/** 逆向回放声明变更：从 vendored 正文还原原版正文。任何计数不符即抛断言失败。 */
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

/** 从 vendored 文件取正文（头 + 正文分隔标记之后的全部字节）。 */
function bodyOf(vendoredText: string, bodyMark: string, label: string): string {
  const at = vendoredText.indexOf(bodyMark);
  expect(at, `${label} 缺正文开始标记`).toBeGreaterThanOrEqual(0);
  return vendoredText.slice(at + bodyMark.length);
}

describe("世俗占星 vendored 文件 · 原版 sha256 逐文件核对", () => {
  it("每个 vendored 文件去除来源头、逆向声明变更后与原版字节一致", async () => {
    const names = Object.keys(FILES).sort();
    expect(names.length).toBeGreaterThanOrEqual(10);
    for (const name of names) {
      const entry = FILES[name];
      const bytes = restoreProjectDisplaySource(await readFile(path.join(ROOT, name)), path.join(ROOT, name));
      expect(sha256(bytes), `${name} 落盘 sha256 与 fixture 不符`).toBe(entry.vendoredSha256);
      const body = bodyOf(bytes.toString("utf8"), META.bodyMark, name);
      if (entry.kind === "regions") {
        // 组装件（原版组件内纯逻辑逐字区段）：正文 = declaredPrefix + 各区段 + declaredSuffix，
        // 区段按锚点在正文里回定位，逐段 sha256 必须等于原版文件对应子串的 sha256。
        expect(body.startsWith(entry.declaredPrefix), `${name} 必须以 declaredPrefix 开头`).toBe(true);
        let cursor = entry.declaredPrefix.length;
        (entry.regions as Array<{ from: string; to: string; sha256: string }>).forEach((region, i) => {
          const a = body.indexOf(region.from, cursor);
          expect(a, `${name} 区段${i} 起点锚点未在正文中找到`).toBeGreaterThanOrEqual(cursor);
          const b = body.indexOf(region.to, a);
          expect(b, `${name} 区段${i} 终点锚点未在正文中找到`).toBeGreaterThan(a);
          const end = b + region.to.length; // 区段含终点锚点本身
          expect(sha256(Buffer.from(body.slice(a, end), "utf8")), `${name} 区段${i} 与原版子串 sha256 不符`).toBe(region.sha256);
          if (i > 0) {
            expect(body.slice(cursor, a), `${name} 区段${i - 1}与${i}之间只能是声明的连接符`).toBe(entry.declaredJoiner);
          }
          cursor = end;
        });
        expect(body.slice(cursor), `${name} 正文除 prefix/区段/连接符/suffix 外不得有其它内容`).toBe(entry.declaredJoiner + entry.declaredSuffix);
        continue;
      }
      const original = undoNormalizations(body, entry.normalizations as Op[], name);
      expect(sha256(Buffer.from(original, "utf8")), `${name} 正文还原后必须与原版逐字节一致`).toBe(entry.originalSha256);
    }
  });

  it("每个 vendored 文件头部记录原版路径与原版 sha256", async () => {
    for (const [name, entry] of Object.entries(FILES)) {
      expect(entry.source, `${name} fixture 必须记录原版路径`).toBeTruthy();
      expect(entry.originalSha256, `${name} fixture 必须记录原版 sha256`).toMatch(/^[0-9a-f]{64}$/);
      const bytes = restoreProjectDisplaySource(await readFile(path.join(ROOT, name)), path.join(ROOT, name));
      const text = bytes.toString("utf8");
      expect(text.startsWith(META.headerBegin), `${name} 必须带来源头`).toBe(true);
      expect(text.includes(entry.source), `${name} 头部必须记录原版路径`).toBe(true);
      expect(text.includes(entry.originalSha256), `${name} 头部必须记录原版 sha256`).toBe(true);
    }
  });

  it("无原版逐字副本的移动端适配层单独登记，不被冒充为原版逐字副本", async () => {
    for (const [name, entry] of Object.entries(SHIMS)) {
      const bytes = restoreProjectDisplaySource(await readFile(path.join(ROOT, name)), path.join(ROOT, name));
      expect(sha256(bytes), `${name} shim sha256 与 fixture 不符`).toBe(entry.sha256);
      expect(bytes.toString("utf8").includes("mobile"), `${name} 必须自证为移动端实现`).toBe(true);
    }
  });

  it("目录内所有非 .ts/.tsx 文件都已在 fixture 登记（无匿名副本）", async () => {
    const listed = (await readdir(ROOT)).filter((f) => !f.endsWith(".ts") && !f.endsWith(".tsx"));
    const declared = Object.keys(FILES).sort();
    expect(listed.sort()).toEqual(declared);
  });
});

describe("世俗占星纯函数 · 原版金标逐例回放", () => {
  it("金标用例数 ≥300（跨年/地点/边界）", () => {
    expect(CASES.length).toBeGreaterThanOrEqual(300);
  });

  it("每个用例在 vendored 模块上复算结果与原版金标逐字节一致", () => {
    const CHARTS = META.charts as Record<string, any>;
    const factsOf = (label: string) => (MUN as any).mundaneFactsOf(CHARTS[label]);
    const resolve = (value: any) => {
      if (value && typeof value === "object" && !Array.isArray(value)) {
        if (value.__undefined === true) return undefined;
        if (typeof value.__factsOf === "string") return factsOf(value.__factsOf);
        if (typeof value.__chartOf === "string") return CHARTS[value.__chartOf];
        // 表化函数的入参是已冻结的判读输出（describeMundaneChart / describeChorography 金标同源）。
        if (typeof value.__houseRowsOf === "string") return (MUN as any).describeMundaneChart(factsOf(value.__houseRowsOf));
        if (typeof value.__choroAxesOf === "string") return (MUN as any).describeChorography(factsOf(value.__choroAxesOf), "modern").axes;
      }
      return value;
    };
    const fns = new Set<string>();
    for (const c of CASES) {
      fns.add(c.fn);
      const target = (MUN as any)[c.fn];
      expect(typeof target, `index.ts 未导出金标函数 ${c.fn}`).toBe("function");
      const args = c.args.map(resolve);
      if (c.expected && typeof c.expected === "object" && typeof c.expected.__error === "string") {
        // 原版在该入参下确实抛错：此处同样必须抛同名错误（不得静默兜底成别的值）。
        let thrown: any = null;
        try { target(...args); } catch (error: any) { thrown = String((error && error.message) || error); }
        expect(thrown, `${c.fn} 原版抛错分支未复现`).toBe(c.expected.__error);
        continue;
      }
      const value = target(...args);
      const actual = JSON.parse(JSON.stringify(value === undefined ? null : value));
      expect(actual, `${c.fn}(${JSON.stringify(args).slice(0, 160)}) 与原版金标不符`).toEqual(c.expected);
    }
    // 覆盖面：原版纯函数族各支至少一个金标。
    [
      "signKeyFromLon", "nodeDistance", "ingressDurationMonths", "ingressGovernance",
      "describeSolunar", "mundoPositionOf", "computeAngularity", "isDormantChart", "rulerDeathSignature",
      "varaLordOf", "vimshottariFromMoon", "kpSubLordAt", "garbhaDeliveryDate", "buildSaptaNadi", "munthaSign",
      "mundaneStarLon", "mundaneFixedStarHits", "buildMundaneStarPoints", "describeMundaneChart",
      "describeIngressSkeleton", "describeEclipse", "describeEclipseAfflictions", "describeMundaneWeather",
      "describeMundaneSyzygy", "describeMundaneVictor", "mundaneConjunctionIndicator", "describeSpecialAxes",
      "sarosNodeType", "describeSarosFamily", "describeQuadrantNations", "ayanamsaAt", "computeCurrentAge",
      "describeChorography", "mundaneProfection", "mundaneFirdaria", "jonesType", "mundaneDistribution",
      "mundanePatternMeaning", "computeConjunctionEras", "detectMarsSaturnCancer", "rulesetConfig",
      "hiddenBodiesFor", "describeWarQuestion", "describeWeatherQuestion", "describePriceQuestion",
      // 原版组件内纯逻辑（判定表 / 盘面要素 / 推运年代分组 / 快照表化）
      "norm360m", "clampYear", "yearLabel", "ymd", "ageEpochFor", "dignities", "dignityText",
      "triadPhase", "computeAges", "ascRuler", "formatMundaneHouseTable", "formatMundaneChorographyTable",
      "allRegions", "regionCandidates",
    ].forEach((fn) => expect(fns.has(fn), `金标缺函数族 ${fn}`).toBe(true));
  });
});
