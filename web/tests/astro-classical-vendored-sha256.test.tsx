import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import oracle from "./fixtures/astro-classical-original-source-oracle.json";
import v314Source from "./fixtures/astro-classical-v314-source.json";
import uiSharingSource from "./fixtures/ui-sharing-source-adaptations.json";

/**
 * 占星右栏「古典」 vendored 文件来源校验（逐文件 sha256）。
 *
 * 每个 vendored 文件 = 来源头（原版路径 + 原版 sha256）+ 正文；正文与原版**逐字一致**，
 * 仅允许 fixture meta.files[*].normalizations 中逐条声明的变更（import 路径 / require→import /
 * JSX 扩展名）。本测试把声明变更逐条**逆向**回放，要求还原出的字节其 sha256 等于原版 sha256——
 * 即证明「除声明变更外一字未改」，而不是只信文件头里写的一行哈希。
 *
 * 纯 JSON 数据中心文件（hellenisticData*.json）不允许任何变更：其文件 sha256 直接等于原版。
 */

type Op =
  | { op: "sub"; from: string; to: string; count: number }
  | { op: "insertBefore"; anchor: string; text: string; count: number };

const META = oracle.meta as any;
// Keep historical cases and source metadata frozen. Reviewed 3.14 migrations
// declare their new Git provenance separately, with reversible adapters.
const FILES = { ...META.files, ...v314Source.files, ...uiSharingSource.files } as Record<string, any>;
const SHIMS = (META.shims || {}) as Record<string, any>;
const ROOT = path.resolve(process.cwd(), "src/renderers/astroClassical");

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

describe("古典页 vendored 文件 · 原版 sha256 逐文件核对", () => {
  it("每个 vendored 文件去除来源头、逆向声明变更后与原版字节一致", async () => {
    const names = Object.keys(FILES).sort();
    expect(names.length).toBeGreaterThanOrEqual(20);
    for (const name of names) {
      const entry = FILES[name];
      const bytes = await readFile(path.join(ROOT, name));
      expect(sha256(bytes), `${name} 落盘 sha256 与 fixture 不符`).toBe(entry.vendoredSha256);
      if (entry.kind === "json") {
        // 纯数据文件：必须与原版逐字节一致，任何归一化都不允许。
        expect((entry.normalizations || []).length, `${name} JSON 不容许归一化`).toBe(0);
        expect(sha256(bytes), `${name} 必须与原版逐字节一致`).toBe(entry.originalSha256);
        continue;
      }
      const body = bodyOf(bytes.toString("utf8"), entry.bodyMark || META.bodyMark, name);
      const original = undoNormalizations(body, entry.normalizations as Op[], name);
      expect(sha256(Buffer.from(original, "utf8")), `${name} 正文还原后必须与原版逐字节一致`).toBe(entry.originalSha256);
      if (entry.sourceGitBlob) {
        const raw = Buffer.from(original, "utf8");
        const blob = createHash("sha1").update(`blob ${raw.length}`).update(Buffer.from([0])).update(raw).digest("hex");
        expect(raw.length, `${name} 原版字节数`).toBe(entry.originalBytes);
        expect(blob, `${name} 原版 Git blob`).toBe(entry.sourceGitBlob);
      }
    }
  });

  it("每个 vendored 文件头部记录原版路径与原版 sha256", async () => {
    for (const [name, entry] of Object.entries(FILES)) {
      // JSON 无注释语法，无法写文件头：该二文件按「逐字节等于原版」登记（强于头部记录），
      // 来源路径 + 原版 sha256 记在 fixture meta.files 内，此处一并核对。
      expect(entry.source, `${name} fixture 必须记录原版路径`).toBeTruthy();
      expect(entry.originalSha256, `${name} fixture 必须记录原版 sha256`).toMatch(/^[0-9a-f]{64}$/);
      if (entry.kind === "json") continue;
      const bytes = await readFile(path.join(ROOT, name));
      const text = bytes.toString("utf8");
      expect(text.startsWith(META.headerBegin), `${name} 必须带来源头`).toBe(true);
      expect(text.includes(entry.source), `${name} 头部必须记录原版路径`).toBe(true);
      expect(text.includes(entry.originalSha256), `${name} 头部必须记录原版 sha256`).toBe(true);
    }
  });

  it("无 antd 依赖的移动端降级实现单独登记，不被冒充为原版逐字副本", async () => {
    for (const [name, entry] of Object.entries(SHIMS)) {
      const bytes = await readFile(path.join(ROOT, name));
      expect(sha256(bytes), `${name} shim sha256 与 fixture 不符`).toBe(entry.sha256);
      expect(bytes.toString("utf8").includes("mobile"), `${name} 必须自证为移动端实现`).toBe(true);
    }
  });

  it("目录内所有非 .ts/.tsx 文件都已在 fixture 登记（无匿名副本）", async () => {
    const listed = (await readdir(ROOT)).filter((f) => !f.endsWith(".ts") && !f.endsWith(".tsx"));
    const declared = [...Object.keys(FILES), ...Object.keys(SHIMS)].sort();
    expect(listed.sort()).toEqual(declared);
  });
});
