import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const sourceRoot = path.resolve(process.cwd(), "src");
const dispatcher = path.join(sourceRoot, "ModuleResults");

function sourceFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.[cm]?[jt]sx?$/.test(entry.name) ? [full] : [];
  });
}

function resolvesToDispatcher(from: string, specifier: string): boolean {
  const target = specifier.startsWith("@/")
    ? path.join(sourceRoot, specifier.slice(2))
    : specifier.startsWith(".")
      ? path.resolve(path.dirname(from), specifier)
      : "";
  return target.replace(/\.[cm]?[jt]sx?$/, "") === dispatcher;
}

function onlyLoadsDispatcherComponent(node: ts.CallExpression): boolean {
  const then = node.parent;
  if (!ts.isPropertyAccessExpression(then) || then.name.text !== "then") return false;
  const call = then.parent;
  if (!ts.isCallExpression(call) || call.arguments.length !== 1) return false;
  const callback = call.arguments[0];
  if (!ts.isArrowFunction(callback) || callback.parameters.length !== 1) return false;
  const parameter = callback.parameters[0].name;
  if (!ts.isIdentifier(parameter)) return false;
  let body = callback.body;
  while (ts.isParenthesizedExpression(body)) body = body.expression;
  let value: ts.ConciseBody = body;
  if (ts.isObjectLiteralExpression(body)) {
    if (body.properties.length !== 1) return false;
    const property = body.properties[0];
    if (!ts.isPropertyAssignment(property) || property.name.getText() !== "default") return false;
    value = property.initializer;
  }
  return ts.isPropertyAccessExpression(value) && ts.isIdentifier(value.expression)
    && value.expression.text === parameter.text && value.name.text === "ModuleResults";
}

function violationsIn(file: string, text: string): string[] {
    const violations: string[] = [];
      const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
      const visit = (node: ts.Node) => {
        if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)
          && resolvesToDispatcher(file, node.moduleSpecifier.text)) {
          const clause = node.importClause;
          if (clause && !clause.isTypeOnly) {
            const bindings = clause.namedBindings;
            const names = bindings && ts.isNamedImports(bindings)
              ? bindings.elements.filter((item) => !item.isTypeOnly).map((item) => (item.propertyName ?? item.name).text)
              : [];
            if (clause.name || (bindings && ts.isNamespaceImport(bindings)) || names.some((name) => name !== "ModuleResults")) {
              violations.push(`${path.relative(sourceRoot, file)}: ${node.getText(source)}`);
            }
          } else if (!clause) {
            violations.push(`${path.relative(sourceRoot, file)}: ${node.getText(source)}`);
          }
        }
        if (ts.isExportDeclaration(node) && !node.isTypeOnly && node.moduleSpecifier
          && ts.isStringLiteral(node.moduleSpecifier) && resolvesToDispatcher(file, node.moduleSpecifier.text)) {
          const bindings = node.exportClause;
          const names = bindings && ts.isNamedExports(bindings)
            ? bindings.elements.filter((item) => !item.isTypeOnly).map((item) => (item.propertyName ?? item.name).text)
            : [];
          if (!bindings || ts.isNamespaceExport(bindings) || names.some((name) => name !== "ModuleResults")) {
            violations.push(`${path.relative(sourceRoot, file)}: ${node.getText(source)}`);
          }
        }
        if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword
          && node.arguments.length === 1 && ts.isStringLiteral(node.arguments[0])
          && resolvesToDispatcher(file, node.arguments[0].text) && !onlyLoadsDispatcherComponent(node)) {
          violations.push(`${path.relative(sourceRoot, file)}: ${node.getText(source)}`);
        }
        if (ts.isImportEqualsDeclaration(node) && !node.isTypeOnly
          && ts.isExternalModuleReference(node.moduleReference) && node.moduleReference.expression
          && ts.isStringLiteral(node.moduleReference.expression)
          && resolvesToDispatcher(file, node.moduleReference.expression.text)) {
          violations.push(`${path.relative(sourceRoot, file)}: ${node.getText(source)}`);
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    return violations;
}

describe("结果分发器的依赖方向", () => {
  it.each([
    ['import { ModuleResults } from "./ModuleResults";', 0],
    ['const Result = lazy(() => import("./ModuleResults").then(m => ({ default: m.ModuleResults })));', 0],
    ['const Result = resultWorkspace(() => import("./ModuleResults").then(m => m.ModuleResults));', 0],
    ['import { literal } from "./ModuleResults";', 1],
    ['const Result = resultWorkspace(() => import("./ModuleResults").then(m => m.DataView));', 1],
    ['const Result = lazy(() => import("./ModuleResults").then(m => ({ default: m.DataView })));', 1],
    ['const module = import("./ModuleResults");', 1],
    ['const { literal } = await import("./ModuleResults");', 1],
  ])("只允许读取结果组件：%s", (text, count) => {
    expect(violationsIn(path.join(sourceRoot, "Consumer.tsx"), text)).toHaveLength(count);
  });

  it("面板不通过分发器反向引用数据工具或快照组件", () => {
    const violations = sourceFiles(sourceRoot).flatMap(file => {
      const text = fs.readFileSync(file, "utf8");
      return text.includes("ModuleResults") ? violationsIn(file, text) : [];
    });
    expect(violations).toEqual([]);
  });
});
