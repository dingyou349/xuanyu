import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import * as ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * Wave C 全站用户可见文案防回潮检查：
 * 扫描面向用户的核心源码与内容目录（排除源码注释及 SHA 锁定参考帮扶文档），
 * 确保工程黑话、旧桌面端路径与内部降级标签不再回潮，同时不误伤「取数法 / 三元取数」等正统术数名词。
 */

const REPO_ROOT = existsSync(resolve(process.cwd(), "web/src"))
  ? process.cwd()
  : resolve(process.cwd(), "..");

const TARGET_ROOTS = [
  "web/src/shell",
  "web/src/ai",
  "web/src/pages",
  "web/src/archive",
  "web/src/verify",
  "web/src/dianji",
  "web/src/xuanshi",
  "web/src/renderers",
  "shared/legal/openSourceNotices.ts",
  "site/src/content",
];

const EXCLUDED_FILES = new Set([
  "web/src/renderers/help/AcgHelpV314.tsx",
  "web/src/renderers/help/MundaneBabylonHelpV314.tsx",
]);

export const FORBIDDEN_USER_FACING_JARGON = [
  "定局（原生 Rust）",
  "计时（原生 Rust）",
  "组合征象（原生 Rust）",
  "生命牌（原生 Rust）",
  "原生 Rust",
  "拉起并重连",
  "seed-ai-plans",
  "pnpm --filter",
  "72 个 UTF-8 字节",
  "XUANYU_AI_DEV_ALLOW_FAKE_IP",
  "星阙 · 风水",
  "未取数：",
  "取数失败：",
  "rust/xuanyu-core/resources/",
  "patches/@ncdai",
  "徕卡银灰",
  "浏览器本机离线实算",
  "四路登录",
] as const;

const CODE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);
const TEXT_EXTENSIONS = new Set([".json", ".md", ".mdx", ".txt"]);

function collectFiles(relPath: string, acc: string[] = []): string[] {
  const abs = resolve(REPO_ROOT, relPath);
  if (!existsSync(abs)) return acc;
  const st = statSync(abs);
  if (st.isDirectory()) {
    for (const entry of readdirSync(abs)) {
      collectFiles(join(relPath, entry), acc);
    }
    return acc;
  }
  const normalized = relPath.split("\\").join("/");
  if (EXCLUDED_FILES.has(normalized)) return acc;
  const ext = extname(normalized).toLowerCase();
  if (CODE_EXTENSIONS.has(ext) || TEXT_EXTENSIONS.has(ext)) {
    acc.push(normalized);
  }
  return acc;
}

function scriptKindFor(file: string): ts.ScriptKind {
  switch (extname(file).toLowerCase()) {
    case ".tsx":
      return ts.ScriptKind.TSX;
    case ".jsx":
      return ts.ScriptKind.JSX;
    case ".js":
    case ".mjs":
    case ".cjs":
      return ts.ScriptKind.JS;
    default:
      return ts.ScriptKind.TS;
  }
}

function findJargonHits(text: string): string[] {
  return FORBIDDEN_USER_FACING_JARGON.filter((token) => text.includes(token));
}

function scanCodeFile(relPath: string): string[] {
  const abs = resolve(REPO_ROOT, relPath);
  const content = readFileSync(abs, "utf8");
  if (!FORBIDDEN_USER_FACING_JARGON.some((token) => content.includes(token))) {
    return [];
  }
  const sf = ts.createSourceFile(abs, content, ts.ScriptTarget.Latest, true, scriptKindFor(relPath));
  const hits: string[] = [];

  const record = (text: string, node: ts.Node) => {
    const matched = findJargonHits(text);
    if (matched.length === 0) return;
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    hits.push(`${relPath}:${line + 1} [${matched.join("、")}] ${text.replace(/\s+/g, " ").trim().slice(0, 120)}`);
  };

  const visit = (node: ts.Node, inModuleSpecifier: boolean) => {
    const isSpec =
      inModuleSpecifier || ts.isImportDeclaration(node) || ts.isExportDeclaration(node);

    if (ts.isJsxText(node)) {
      const text = node.getText(sf);
      if (text.trim()) record(text, node);
    } else if (
      (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
      !isSpec
    ) {
      record(node.text, node);
    } else if (
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      record(node.text, node);
    }

    ts.forEachChild(node, (child) => visit(child, isSpec));
  };

  visit(sf, false);
  return hits;
}

function scanPlainTextFile(relPath: string): string[] {
  const abs = resolve(REPO_ROOT, relPath);
  const lines = readFileSync(abs, "utf8").split(/\r?\n/);
  const hits: string[] = [];
  lines.forEach((line, index) => {
    const matched = findJargonHits(line);
    if (matched.length > 0) {
      hits.push(`${relPath}:${index + 1} [${matched.join("、")}] ${line.trim().slice(0, 120)}`);
    }
  });
  return hits;
}

describe("user-facing copy hygiene (Wave C 防回潮)", () => {
  it("不误伤正统术数名词（如取数法、三元取数）与源码注释", () => {
    expect(findJargonHits("取数法 / 三元取数 / 四柱取数")).toEqual([]);
  });

  it("面向用户的核心目录与内容文件不得包含禁用的工程黑话或旧品牌残留", () => {
    const files = TARGET_ROOTS.flatMap((root) => collectFiles(root));
    expect(files.length).toBeGreaterThan(50);

    const offenders: string[] = [];
    for (const relPath of files) {
      const ext = extname(relPath).toLowerCase();
      if (CODE_EXTENSIONS.has(ext)) {
        offenders.push(...scanCodeFile(relPath));
      } else {
        offenders.push(...scanPlainTextFile(relPath));
      }
    }

    expect(offenders).toEqual([]);
  });
});
