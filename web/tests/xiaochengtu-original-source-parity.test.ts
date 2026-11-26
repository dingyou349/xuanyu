import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { restoreProjectDisplaySource } from "./helpers/restoreProjectDisplaySource";
import { describe, expect, it, vi } from "vitest";
import { castXiaoChengTu, DEFAULT_INPUT } from "../src/platform/xiaochengtu/adapter";
import {
  qiGuaManual,
  qiGuaByNumbers,
  qiGuaByStock,
  qiGuaByDaYan,
  qiGuaByYaoQian,
  guaByTianDiShu,
  guaByXianTian,
  hexInfo,
  linesOfHex,
  trigramByName,
  trigramFromLines,
  hexName,
  flipYao,
  splitPrice,
} from "../src/platform/xiaochengtu/xiaochengtuQiGua.js";
import * as Pan from "../src/platform/xiaochengtu/xiaochengtuPan.js";

/**
 * 小成图 · 原版源码逐字移植验收。
 *
 * 金标由 `scripts/generate-xiaochengtu-original-source-oracle.cjs` 直接执行**未改动的**
 * 原版 `components/xiaochengtu/core/*.js`（esbuild 打包执行，仅 `utils/helper` 以原函数体
 * 同构垫片接入）导出；本测试把移动端副本跑一遍，逐例对拍。
 *
 * 🔴 本文件只读夹具、不改夹具：夹具 sha256 与原版文件 sha256 均在 meta 中冻结。
 */
const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/xiaochengtu-original-source-oracle.json"), "utf8"),
);

const BODY_MARKER = "// @vendored-body-below";
const sha = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");

function vendoredBody(text: string): string {
  const idx = text.indexOf(BODY_MARKER);
  if (idx < 0) throw new Error("缺少 // @vendored-body-below 头标记（vendored 文件头必须注明来源与 sha256）");
  const lineEnd = text.indexOf("\n", idx);
  return text.slice(lineEnd + 1);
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
const digest = (value: unknown) => sha(canonical(value));

/** 起卦指派：与原版 `qiGua*` 导出一一对应。 */
function castQi(method: string, input: any): any {
  if (method === "manual") return qiGuaManual(input);
  if (method === "dayan") return qiGuaByDaYan(input);
  if (method === "yaoqian") return qiGuaByYaoQian(input);
  if (method === "number") return qiGuaByNumbers(input);
  if (method === "stock") return qiGuaByStock(input);
  throw new Error(`未知起卦法 ${method}`);
}

describe("小成图 · 原版源码逐字移植(夹具 vs 移动端副本)", () => {
  it("夹具 schema 与用例规模(≥150 组,六种起卦 × 多组输入 + 推演各函数)", () => {
    expect(oracle.schema).toBe(1);
    const counts = oracle.meta.counts as Record<string, number>;
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThanOrEqual(150);
    expect(counts.qigua).toBeGreaterThanOrEqual(150);
    expect(counts.derivation).toBeGreaterThan(0);
    // 六种起卦各有多组输入
    const perMethod = new Map<string, number>();
    (oracle.qigua as any[]).forEach((c) => perMethod.set(c.method, (perMethod.get(c.method) || 0) + 1));
    ["manual", "dayan", "yaoqian", "number", "stock"].forEach((m) => {
      expect(perMethod.get(m) || 0, `起卦法 ${m} 用例数`).toBeGreaterThan(10);
    });
    // 两数两流派都要有
    const numberInputs = (oracle.qigua as any[])
      .filter((c) => c.method === "number")
      .map((c) => c.input?.qiguaShu)
      .filter(Boolean);
    expect(new Set(numberInputs)).toEqual(new Set(["tiandi", "xiantian"]));
    expect(Object.keys(oracle.meta.originalFiles)).toHaveLength(3);
  });

  it("vendored 三文件：头注明原版路径+sha256，正文还原登记的导入与显示适配后与金标逐字节一致", async () => {
    const root = path.resolve(process.cwd(), "src/platform/xiaochengtu");
    const files = oracle.meta.vendoredFiles as Record<
      string,
      { source: string; original: string; body: string; imports: string }
    >;
    expect(Object.keys(files).length).toBeGreaterThanOrEqual(3);
    for (const [name, info] of Object.entries(files)) {
      const file = path.join(root, name);
      const current = await readFile(file);
      const bytes = name === "xiaochengtuQiGua.js"
        ? Buffer.from(current.toString("utf8").replace(/\/\/ 移动端起卦适配复用原版大衍余数映射。\r?\nexport \{ yaoFromRoll16 \};\r?\n/, ""))
        : current;
      const text = restoreProjectDisplaySource(bytes, file).toString("utf8");
      expect(text, `${name} 头须注明来源`).toContain(info.source);
      expect(text, `${name} 头须注明原文件 sha256`).toContain(info.original);
      expect(text, `${name} 头须注明正文 sha256`).toContain(info.body);
      expect(sha(vendoredBody(text)), `${name} 正文必须与原版一致(仅 import 归一化)`).toBe(info.body);
      // 正文内不得残留未归一化的无后缀相对 import(否则 vite/tsc 解析不到)
      for (const line of vendoredBody(text).split(/\r?\n/)) {
        if (!/^\s*import .* from ['"]\./.test(line)) continue;
        expect(line, `${name} 的 import 必须带 .js 后缀`).toMatch(/from ['"][^'"]+\.(js|jsx)['"]/);
      }
    }
  });

  const originalRoot = path.resolve(process.cwd(), oracle.meta.originalDir);
  // The fixture was generated from the Windows checkout before the v3.12
  // UI-options addition. Verify that exact revision instead of assuming the
  // reference working tree remains checked out at the fixture's revision.
  const fixtureRevision = "a6527b6fec5fc55a30f67badc11370540b10c183";
  function originalFixtureBytes(relative: string): Buffer {
    let repo: string;
    try {
      repo = execFileSync("git", ["-C", originalRoot, "rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    } catch {
      return readFileSync(path.join(originalRoot, relative));
    }
    const file = path.relative(repo, path.join(originalRoot, relative)).replaceAll("\\", "/");
    const bytes = execFileSync("git", ["-C", repo, "show", `${fixtureRevision}:${file}`]);
    // The oracle records bytes from a Windows checkout (CRLF), while Git
    // stores LF blobs. Normalize to the byte representation of that fixture.
    return Buffer.from(bytes.toString("utf8").replace(/\r\n/g, "\n").replace(/\n/g, "\r\n"), "utf8");
  }
  it.skipIf(!existsSync(originalRoot))(
    "夹具对应原版版本的字节 sha256 与登记一致(防夹具/副本漂移)",
    () => {
      const files = oracle.meta.vendoredFiles as Record<string, { relPath: string; original: string }>;
      for (const [name, info] of Object.entries(files)) {
        expect(sha(originalFixtureBytes(info.relPath)), `${name} 原版字节 sha256`).toBe(info.original);
      }
      const dep = oracle.meta.deps["GuaConst.js"];
      expect(sha(originalFixtureBytes(dep.relPath)), "原版 GuaConst.js 字节 sha256").toBe(dep.original);
    },
  );

  it("依赖 GuaConst 为原版逐字节副本(六爻平台内已校对副本，还原登记的导入与显示适配后 sha 一致)", async () => {
    const dep = oracle.meta.deps["GuaConst.js"];
    const bytes = await readFile(path.resolve(process.cwd(), dep.mobilePath));
    expect(sha(bytes), "GuaConst.js 移动端副本正文 sha256").toBe(dep.normalized);
    expect(
      sha(readFileSync(path.resolve(process.cwd(), oracle.meta.originalDir, dep.sourceName))),
      "原版 GuaConst.js 字节 sha256",
    ).toBe(dep.original);
  });

  it("起卦全链：六法逐例 sha256 与原版执行结果一致(含全字段深比较子集)", () => {
    let checked = 0;
    for (const item of oracle.qigua as any[]) {
      const qi = castQi(item.method, item.input);
      if (item.expected === null) {
        expect(qi, `${item.id} 原版亦不成卦`).toBeNull();
      } else {
        expect(qi, `${item.id} 起卦`).toBeTruthy();
        const payload = JSON.parse(JSON.stringify(qi));
        expect(digest(payload), `${item.id} 全字段`).toBe(item.sha);
        if (item.expected) expect(payload, `${item.id} 深比较`).toEqual(item.expected);
      }
      checked += 1;
    }
    expect(checked).toBe((oracle.qigua as any[]).length);
  });

  it("佈局与推演全链：天盘/正推/旁推/推道/数占/应期推 逐宫与原版一致", () => {
    let checked = 0;
    const gongsSeen = new Set<number>();
    for (const panCase of oracle.derivation as any[]) {
      const qi = castQi(panCase.qiInput.method, panCase.qiInput.input);
      expect(qi, `${panCase.id} 起卦`).toBeTruthy();
      const pan = Pan.buildPan(qi);
      expect(pan, `${panCase.id} 佈局`).toBeTruthy();
      expect(pan.tianPan, `${panCase.id} 天盘`).toEqual(panCase.tianPan);
      expect(panCase.gongs.length, `${panCase.id} 八用宫齐备`).toBe(8);
      for (const item of panCase.gongs as any[]) {
        const id = `${panCase.id}#g${item.gong}`;
        const zheng = Pan.zhengTui(pan, item.gong);
        const pang = Pan.pangTui(pan, item.gong);
        const tui = Pan.tuiDao(pan, item.gong);
        const shu = Pan.shuZhan(pan, item.gong);
        const ying = Pan.yingQiTui(pan, item.gong);
        expect(tui, `${id} 推道`).toBeTruthy();
        const text = tui.fuWei ? "伏位不动" : Pan.zhengTuiText(tui);
        expect(text, `${id} 推导逐字`).toBe(item.text);
        expect(digest({ zheng, pang, tui, shu, ying }), `${id} 推演全链 sha256`).toBe(item.sha);
        if (item.expected) {
          expect(JSON.parse(JSON.stringify({ zheng, pang, tui, shu, ying })), `${id} 深比较`).toEqual(item.expected);
        }
        gongsSeen.add(item.gong);
        checked += 1;
      }
    }
    expect(checked).toBe(oracle.meta.counts.derivation);
    expect(gongsSeen).toEqual(new Set([1, 2, 3, 4, 6, 7, 8, 9]));
  });

  it("四象阖辟往来：六十四式 × 两口径逐式与原版一致", () => {
    let checked = 0;
    for (const item of oracle.siXiang as any[]) {
      const got = Pan.siXiang(item.up, item.lo, item.koujing);
      expect(digest(got), `${item.up}上${item.lo}下(${item.koujing})`).toBe(item.sha);
      if (item.expected) expect(JSON.parse(JSON.stringify(got))).toEqual(item.expected);
      checked += 1;
    }
    expect(checked).toBe((oracle.siXiang as any[]).length);
    expect(checked).toBe(64 * 2);
  });

  it("幅度三分/涨跌两分/三分定旬/两分(升降·阴阳)/日候选 逐项与原版一致", () => {
    for (const item of oracle.guFa.fuDu as any[]) {
      expect(Pan.fuDu(item.input), `fuDu ${item.input}`).toEqual(item.expected);
    }
    for (const item of oracle.guFa.zhangDie as any[]) {
      expect(Pan.zhangDie(item.input), `zhangDie ${item.input}`).toEqual(item.expected);
    }
    for (const item of oracle.guFa.sanFen as any[]) {
      expect(Pan.sanFen(item.input), `sanFen ${item.input}`).toEqual(item.expected);
    }
    for (const item of oracle.guFa.liangFen as any[]) {
      expect(Pan.liangFen(item.input), `liangFen ${item.input}`).toEqual(item.expected);
    }
    for (const item of oracle.guFa.liangFenZhi as any[]) {
      expect(Pan.liangFenZhi(item.input), `liangFenZhi ${item.input}`).toEqual(item.expected);
    }
    expect((oracle.guFa.fuDu as any[]).length).toBe(9); // 八卦 + 非法
    for (const item of oracle.riCandidates as any[]) {
      expect(Pan.riCandidates(item.shu), `riCandidates ${item.shu}`).toEqual(item.expected);
    }
  });

  it("问答工具：荐宫 / K线定用宫 / 价格拆位 / 卦体工具 逐项与原版一致", () => {
    for (const item of oracle.suggestGong as any[]) {
      expect(Pan.suggestGong(item.input), `suggestGong ${JSON.stringify(item.input)}`).toEqual(item.expected);
    }
    for (const item of oracle.klineYongGong as any[]) {
      expect(Pan.klineYongGong(item.input), `klineYongGong ${JSON.stringify(item.input)}`).toEqual(item.expected);
    }
    for (const item of oracle.splitPrice as any[]) {
      expect(splitPrice(item.input), `splitPrice ${JSON.stringify(item.input)}`).toEqual(item.expected);
    }
    for (const item of oracle.hexTools as any[]) {
      if (item.op === "trigramByName") expect(trigramByName(item.input)).toEqual(item.expected);
      if (item.op === "trigramFromLines") expect(trigramFromLines(item.input)).toEqual(item.expected);
      if (item.op === "linesOfHex") expect(linesOfHex(item.input.up, item.input.lo)).toEqual(item.expected);
      if (item.op === "hexName") expect(hexName(item.input)).toEqual(item.expected);
      if (item.op === "hexInfo") expect(hexInfo(item.input)).toEqual(item.expected);
      if (item.op === "flipYao") expect(flipYao(item.input.lines, item.input.dongYaos)).toEqual(item.expected);
      if (item.op === "guaByTianDiShu") expect(guaByTianDiShu(item.input)).toEqual(item.expected);
      if (item.op === "guaByXianTian") expect(guaByXianTian(item.input)).toEqual(item.expected);
    }
  });

  it("未填种子时按六爻顺序用系统取数，手录六数可原样重开", () => {
    const values = [0, 2, 3, 7, 14, 15];
    const random = vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation((target: any) => target.fill(values.shift()));
    try {
      const cast = castXiaoChengTu("dayan", DEFAULT_INPUT);
      expect(cast.qi?.counts).toEqual([9, 9, 7, 7, 8, 6]);
      expect(castXiaoChengTu("dayan", { ...DEFAULT_INPUT, counts: cast.qi!.counts! })).toEqual(cast);
      expect(random).toHaveBeenCalledTimes(6);
    } finally { random.mockRestore(); }
  });

  it("确定性：同输入两次起卦/推演逐字节一致(零随机源)", () => {
    const manual = castQi("manual", { up: "乾", lo: "兑", dongYaos: [1, 2, 5] });
    const a = JSON.stringify(manual);
    const b = JSON.stringify(castQi("manual", { up: "乾", lo: "兑", dongYaos: [1, 2, 5] }));
    expect(a).toBe(b);
    const d1 = Pan.tuiDao(Pan.buildPan(manual), 3);
    const d2 = Pan.tuiDao(Pan.buildPan(manual), 3);
    expect(canonical(d1)).toBe(canonical(d2));
    expect(qiGuaByDaYan({ seed: 42 }).counts).toEqual(qiGuaByDaYan({ seed: 42 }).counts);
    expect(qiGuaByYaoQian({ seed: 42 }).counts).toEqual(qiGuaByYaoQian({ seed: 42 }).counts);
  });
});
