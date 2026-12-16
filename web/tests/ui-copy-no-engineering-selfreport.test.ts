import { describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import * as ts from "typescript";

/**
 * 用户可见文案门禁：结果页/技法目录不得再出现「验收自报」式工程信息。
 *
 * 背景：移植期曾在盘面上展示契约全段、样本逐字段校验、规则库条数、缺字段跳过、
 * 端点/函数名等内部口径；星阙原版不展示这些内容。此门禁只扫描**会进入 UI 的文案**
 * （JSX 文本、文案属性、文案函数实参），不扫描注释与导入，避免误伤实现说明。
 * 帮助文档（renderers/help）属独立手册，不在本门禁范围。
 */

const FORBIDDEN = [
  "契约",
  "验收",
  "样本校验",
  "逐字段校验",
  "自报",
  "可核对",
  "未公开算法",
  "缺字段跳过",
  "规则库",
  "genParams",
  "calculate_chart",
  "/charts/calculate",
  "/api/v1",
];

const COPY_PROPS = new Set([
  "label", "title", "description", "coverageNote", "reason", "note", "message",
  "hint", "placeholder", "ariaLabel", "aria-label", "body", "empty", "summary",
  "error", "text", "subTitle", "tag",
]);

const COPY_CALLS = new Set([
  "setNotice", "setStatus", "setMessage", "setError", "fetchFailed", "notFetched",
  "addPattern", "Empty", "Notice",
]);

const ROOTS = [
  "src/renderers",
  "src/components/result",
  "src/components/module-form",
  "src/ResultPanel.tsx",
];

function walk(target: string, acc: string[] = []): string[] {
  const stat = fs.statSync(target);
  if (stat.isDirectory()) {
    for (const entry of fs.readdirSync(target)) walk(path.join(target, entry), acc);
  } else if (/\.(tsx|ts)$/.test(target) && !target.split(path.sep).join("/").includes("/renderers/help/")) {
    acc.push(target);
  }
  return acc;
}

function keyOf(prop: ts.PropertyAssignment): string {
  if (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name)) return prop.name.text;
  return "";
}

function scanFile(file: string): string[] {
  const source = fs.readFileSync(file, "utf8");
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const offenders: string[] = [];

  const inCopyContext = (node: ts.Node): boolean => {
    if (node.parent && ts.isJsxAttribute(node.parent)) {
      return COPY_PROPS.has(node.parent.name.getText(sf));
    }
    let parent: ts.Node | undefined = node.parent;
    while (parent) {
      if (ts.isPropertyAssignment(parent) && COPY_PROPS.has(keyOf(parent))) return true;
      if (
        ts.isJsxExpression(parent) &&
        parent.parent &&
        ts.isJsxAttribute(parent.parent) &&
        COPY_PROPS.has(parent.parent.name.getText(sf))
      ) {
        return true;
      }
      parent = parent.parent;
    }
    return false;
  };

  const inCopyCall = (node: ts.Node): boolean => {
    const parent = node.parent;
    return Boolean(
      parent &&
      ts.isCallExpression(parent) &&
      ts.isIdentifier(parent.expression) &&
      COPY_CALLS.has(parent.expression.text),
    );
  };

  const check = (text: string, node: ts.Node) => {
    const found = FORBIDDEN.filter((token) => text.includes(token));
    if (!found.length) return;
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
    offenders.push(`${path.relative(process.cwd(), file).split(path.sep).join("/")}:${line} [${found.join("、")}] ${text.replace(/\s+/g, " ").slice(0, 120)}`);
  };

  const visit = (node: ts.Node, inImport: boolean) => {
    const imp = inImport || ts.isImportDeclaration(node) || ts.isExportDeclaration(node);
    if (ts.isJsxText(node)) {
      const text = node.getText(sf).replace(/\s+/g, " ").trim();
      if (text) check(text, node);
    } else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      if (!imp && (inCopyContext(node) || inCopyCall(node))) check(node.text, node);
    } else if (ts.isTemplateExpression(node)) {
      if (!imp && (inCopyContext(node) || inCopyCall(node))) check(node.getText(sf), node);
    }
    ts.forEachChild(node, (child) => visit(child, imp));
  };

  visit(sf, false);
  return offenders;
}

describe("用户可见文案：不得回潮验收自报/工程口径", () => {
  it("结果页、技法目录与共享结果组件中不存在验收自报文案", () => {
    const files = ROOTS.flatMap((root) => {
      const target = path.resolve(process.cwd(), root);
      return fs.existsSync(target) ? walk(target) : [];
    });
    const offenders = files.flatMap(scanFile);
    expect(offenders, offenders.join("\n")).toEqual([]);
  });
});
