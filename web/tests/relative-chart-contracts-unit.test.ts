/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it } from "vitest";
import oracle from "./fixtures/relative-score-v3132.json";
import historical from "./fixtures/relative-extra-original-source-oracle.json";
import dialV315 from "./fixtures/relative-dial-v315-source.json";
import { scoreRelativeComp } from "../src/platform/relative/relativeMath";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

describe("relative-score-v3132", () => {
describe("3.13.2 关系量化：上游评分函数金标", () => {
  for (const item of oracle.cases) {
    it(item.id, () => {
      const weight = "bodyWeight" in item ? item.bodyWeight : undefined;
      const comp = item.source
        ? item.source.group === "score"
          ? historical.cases.score[item.source.index].comp
          : historical.cases.pairs[item.source.index].expected.comp
        : item.comp;
      expect(scoreRelativeComp(comp, weight as Record<string, number> | undefined)).toEqual(item.expected);
    });
  }
});
});

describe("relative-vendored-sha256", () => {
/**
 * 合盘（relativechart）未尽诸法 vendored 文件来源校验。
 *
 * v3.15.0 `utils/uranianDial.js` 及其 `stableOrder.js` 依赖保留完整上游正文。
 * 历史金标的来源指纹和用例继续登记在 relative-extra-original-source-oracle.json。
 */

const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/relative-extra-original-source-oracle.json"), "utf8"),
);
const META = oracle.meta as any;
const FILES = META.files as Record<string, any>;
const ROOT = path.resolve(process.cwd(), "src/platform/relative");

const sha256 = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");

function bodyOf(vendoredText: string, bodyMark: string, label: string): string {
  const at = vendoredText.indexOf(bodyMark);
  expect(at, `${label} 缺正文开始标记`).toBeGreaterThanOrEqual(0);
  return vendoredText.slice(at + bodyMark.length);
}

describe("合盘未尽法 vendored 文件 · 原版 sha256 逐文件核对", () => {
  it("随包引擎和排序依赖的正文逐字节匹配 v3.15.0 上游", async () => {
    expect(Object.keys(dialV315.sources).sort()).toEqual(['stableOrder.js', 'uranianDial.js']);
    for (const [name, entry] of Object.entries(dialV315.sources)) {
      const bytes = await readFile(path.join(ROOT, name));
      expect(sha256(bytes), `${name} 落盘 sha256 与 fixture 不符`).toBe(entry.vendoredSha256);
      const text = bytes.toString("utf8");
      expect(text.startsWith(META.headerBegin), `${name} 必须带来源头`).toBe(true);
      expect(text).toContain(entry.path);
      expect(text).toContain(dialV315.commit);
      expect(text).toContain(entry.sha256);
      const body = bodyOf(text, META.bodyMark, name);
      expect(dialV315.lineEndings).toBe("crlf");
      expect(sha256(body.replace(/\r\n/g, "\n")), `${name} 正文必须与原版逐字节一致`).toBe(entry.sha256);
    }
  });

  it("合盘未尽诸法所需的原版纯函数引擎全部随包（中点/合成/映点/接触/行星图）", () => {
    expect(FILES["uranianDial.js"], "utils/uranianDial.js 必须随包").toBeTruthy();
    expect(FILES["uranianDial.js"].source).toBe("utils/uranianDial.js");
  });

  it("原版 python 金标来源（astropy 五法 + helper + astroextra + germany/midpoint）已登记 sha256", () => {
    const py = META.python as Record<string, string>;
    for (const name of [
      "astrostudy/helper.py",
      "astrostudy/astroextra.py",
      "astrostudy/modern/chartcomp.py",
      "astrostudy/modern/chartcomposite.py",
      "astrostudy/modern/chartsynastry.py",
      "astrostudy/modern/charttmspace.py",
      "astrostudy/modern/chartmarks.py",
      "astrostudy/germany/midpoint.py",
    ]) {
      expect(py[name], `${name} 必须登记原版 sha256`).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("目录内所有 .js 文件都已在 fixture 登记（无匿名副本）", async () => {
    const listed = (await readdir(ROOT)).filter((f) => f.endsWith(".js"));
    const declared = Object.keys(dialV315.sources).sort();
    expect(listed.sort()).toEqual(declared);
  });

  it("随包源码只引用同目录登记的模块", async () => {
    for (const name of Object.keys(dialV315.sources)) {
      const text = await readFile(path.join(ROOT, name), "utf8");
      for (const line of text.split(/\r?\n/)) {
        if (!/^\s*import\s/.test(line)) continue;
        const target = line.match(/from ['"]\.\/([^/'"]+)['"]/)?.[1];
        const file = target?.endsWith('.js') ? target : `${target}.js`;
        expect(dialV315.sources, `${name} 的 import 必须指向已登记目标`).toHaveProperty([file]);
      }
    }
  });
});
});
