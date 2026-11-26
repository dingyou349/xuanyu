import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import oracle from "./fixtures/astro-egypt-original-source-oracle.json";
import migrations from "./fixtures/eastern-v3132-source-updates.json";
import { restoreHistoricalSource } from "./helpers/restoreHistoricalSource";
import { restoreProjectDisplaySource } from "./helpers/restoreProjectDisplaySource";

/**
 * 埃及页 vendored 文件来源校验（逐文件 sha256）。
 *
 * 每个 vendored 文件 = 来源头（原版路径 + 原版 sha256）+ 正文；正文与原版**逐字一致**，
 * 仅允许 fixture meta.files[*].normalizations 中逐条声明的变更（import 路径）。
 * 本测试把声明变更逐条**逆向**回放，要求还原出的字节其 sha256 等于原版 sha256 ——
 * 即证明「除声明变更外一字未改」，而不是只信文件头里写的一行哈希。
 * 先还原已登记的显示清理，再按 eastern-v3132-source-updates.json 还原 3.13.2 变更，核对原版。
 *
 * 生成脚本：scripts/generate-egypt-astro-oracle.cjs（同一脚本亦冻结行为金标）。
 */

type Op = { op: "sub"; from: string; to: string; count: number };

const META = oracle.meta as any;
const FILES = META.files as Record<string, any>;
const ROOT = path.resolve(process.cwd(), "src/renderers/astroEgypt");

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

/** 逆向回放声明变更：从 vendored 正文还原原版正文。任何计数不符即断言失败。 */
function undoNormalizations(vendoredBody: string, ops: Op[], label: string): string {
  let text = vendoredBody;
  for (let i = ops.length - 1; i >= 0; i -= 1) {
    const op = ops[i];
    expect(occurrences(text, op.to), `${label} 逆向(${i}) 期望 ${op.count} 处 ${JSON.stringify(op.to)}`).toBe(op.count);
    text = text.split(op.to).join(op.from);
  }
  return text;
}

/** 从 vendored 文件取正文（头 + 正文分隔标记之后的全部字节）。 */
function bodyOf(vendoredText: string, bodyMark: string, label: string): string {
  const at = vendoredText.indexOf(bodyMark);
  expect(at, `${label} 缺正文开始标记`).toBeGreaterThanOrEqual(0);
  return vendoredText.slice(at + bodyMark.length);
}

describe("埃及页 vendored 文件 · 原版 sha256 逐文件核对", () => {
  it("每个 vendored 文件去除来源头、逆向声明变更后与原版字节一致", async () => {
    const names = Object.keys(FILES).sort();
    expect(names.length).toBeGreaterThanOrEqual(4);
    for (const name of names) {
      const entry = FILES[name];
      const bytes = restoreProjectDisplaySource(await readFile(path.join(ROOT, name)), path.join(ROOT, name));
      const historical = name === "egyptianData.js"
        ? restoreHistoricalSource(bytes, migrations.files["web/src/renderers/astroEgypt/egyptianData.js"], name)
        : bytes.toString("utf8");
      expect(sha256(historical), `${name} 历史副本 sha256 与 fixture 不符`).toBe(entry.vendoredSha256);
      const body = bodyOf(historical, META.bodyMark, name);
      const original = undoNormalizations(body, entry.normalizations as Op[], name);
      expect(sha256(Buffer.from(original, "utf8")), `${name} 正文还原后必须与原版逐字节一致`).toBe(entry.originalSha256);
    }
  });

  it("每个 vendored 文件头部记录原版路径与原版 sha256", async () => {
    for (const [name, entry] of Object.entries(FILES)) {
      expect(entry.source, `${name} fixture 必须记录原版路径`).toBeTruthy();
      expect(entry.originalSha256, `${name} fixture 必须记录原版 sha256`).toMatch(/^[0-9a-f]{64}$/);
      const bytes = await readFile(path.join(ROOT, name));
      const text = bytes.toString("utf8");
      expect(text.startsWith(META.headerBegin), `${name} 必须带来源头`).toBe(true);
      expect(text.includes(entry.source), `${name} 头部必须记录原版路径`).toBe(true);
      expect(text.includes(entry.originalSha256), `${name} 头部必须记录原版 sha256`).toBe(true);
    }
  });

  it("复用的既有随包件（众神/恒星表）与冻结的原版 sha256 一致，未私改", async () => {
    const gods = await readFile(path.resolve(process.cwd(), "src/platform/zeri/egyptianGods.js"));
    const fixedStars = await readFile(path.resolve(process.cwd(), "src/platform/election/fixedStars.js"));
    expect(gods.toString("utf8")).toContain("972933d87fdb44f017de748161c833597631024546c7575d1f32cf237b5ea76e");
    expect(fixedStars.toString("utf8")).toContain("6b19190d0f75be168c09dfd0bd6fcc7ceb7f8275b99e09c76ee0f45ec16ce165");
  });

  it("目录内所有非 .ts/.tsx 文件都已在 fixture 登记（无匿名副本）", async () => {
    const listed = (await readdir(ROOT)).filter((f) => !f.endsWith(".ts") && !f.endsWith(".tsx"));
    expect(listed.sort()).toEqual(Object.keys(FILES).sort());
  });
});
