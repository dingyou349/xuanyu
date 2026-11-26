import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { createHash, randomUUID } from "node:crypto";

// Strings/comments/type positions do not require a browser. Runtime JSX,
// browser globals and their transitive imports do. Keep unknown graphs in UI.
const browserGlobals = new Set([
  "window", "document", "localStorage", "sessionStorage", "navigator", "screen",
  "HTMLElement", "HTMLInputElement", "Element", "Node", "MouseEvent", "KeyboardEvent",
  "PointerEvent", "DOMRect", "MutationObserver", "ResizeObserver", "IntersectionObserver",
  "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "matchMedia",
]);
const browserPackage = /^(?:react(?:-dom)?(?:\/|$)|@testing-library\/|@base-ui\/|lucide-react$|framer-motion$|jsdom$|happy-dom$)/;
const suffixes = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", "/index.ts", "/index.tsx", "/index.js"];
type Parsed = { hash: string; dom: boolean; specifiers: string[] };

function collectTests(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectTests(full, acc);
    else if (/\.test\.(ts|tsx)$/.test(entry.name)) acc.push(full);
  }
  return acc;
}

function resolveRelative(base: string): string | null {
  const bases = /\.[cm]?jsx?$/.test(base) ? [base, base.replace(/\.[cm]?jsx?$/, ".ts"), base.replace(/\.[cm]?jsx?$/, ".tsx")] : [base];
  for (const candidateBase of bases) for (const suffix of suffixes) {
    const candidate = candidateBase + suffix;
    try {
      if (fs.statSync(candidate, { throwIfNoEntry: false })?.isFile()) return candidate;
    } catch { /* Inaccessible candidates cannot satisfy an import. */ }
  }
  return null;
}

function parseModule(file: string, source: string, hash: string): Parsed {
  const specifiers: string[] = [];
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  let dom = Boolean((ast as typeof ast & { parseDiagnostics: unknown[] }).parseDiagnostics.length) ||
    /@(?:vitest|jest)-environment\s+(?:jsdom|happy-dom)\b/.test(source);
  const dependency = (specifier: string) => {
    if (browserPackage.test(specifier)) dom = true;
    else if (specifier.startsWith(".") || specifier.startsWith("@/")) specifiers.push(specifier);
  };
  const visit = (node: ts.Node) => {
    if (dom || ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) return;
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      if (clause?.isTypeOnly) return;
      if (clause && !clause.name && clause.namedBindings && ts.isNamedImports(clause.namedBindings) &&
          clause.namedBindings.elements.length && clause.namedBindings.elements.every(x => x.isTypeOnly)) return;
      if (ts.isStringLiteral(node.moduleSpecifier)) dependency(node.moduleSpecifier.text);
      return;
    }
    if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      if (!node.isTypeOnly && ts.isStringLiteral(node.moduleSpecifier)) dependency(node.moduleSpecifier.text);
      return;
    }
    if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        ts.isIdentifier(node.expression) && node.expression.text === "require")) {
      if (node.arguments.length && ts.isStringLiteralLike(node.arguments[0])) dependency(node.arguments[0].text);
      else dom = true;
    }
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node) ||
        ts.isIdentifier(node) && browserGlobals.has(node.text)) dom = true;
    if (ts.isElementAccessExpression(node) && ts.isIdentifier(node.expression) &&
        node.expression.text === "globalThis" && ts.isStringLiteralLike(node.argumentExpression) &&
        browserGlobals.has(node.argumentExpression.text)) dom = true;
    ts.forEachChild(node, visit);
  };
  visit(ast);
  return { hash, dom, specifiers };
}

export function testProjects(webDirectory = process.cwd(), { cachePath = path.resolve(webDirectory, "node_modules/.cache/horosa-test-projects.json") } = {}): { unit: string[]; ui: string[] } {
  webDirectory = path.resolve(webDirectory);
  const classifier = path.resolve(webDirectory, "vitest.projects.ts");
  const digest = (source: string) => createHash("sha256").update(source).digest("hex");
  const version = "ast-v1:" + ts.version + ":" + (fs.existsSync(classifier) ? digest(fs.readFileSync(classifier, "utf8")) : "fixture");
  let previous: Record<string, Parsed> = {};
  const parsed: Record<string, Parsed> = {};
  try {
    const stored = JSON.parse(fs.readFileSync(cachePath, "utf8"));
    if (stored.version === version && stored.modules && typeof stored.modules === "object") previous = stored.modules;
  } catch { /* Missing/corrupt analysis is recomputed, never a test result. */ }
  const graph = new Map<string, { dom: boolean; dependencies: string[] }>();
  const results = new Map<string, boolean>();
  const resolutions = new Map<string, string | null>();
  const resolveDependency = (file: string, specifier: string) => {
    const base = specifier.startsWith("@/")
      ? path.resolve(webDirectory, "src", specifier.slice(2))
      : path.resolve(path.dirname(file), specifier);
    if (!resolutions.has(base)) resolutions.set(base, resolveRelative(base));
    return resolutions.get(base)!;
  };
  function moduleInfo(file: string) {
    const cached = graph.get(file);
    if (cached) return cached;
    const info = { dom: false, dependencies: [] as string[] };
    graph.set(file, info);
    if (/\.json$/i.test(file)) return info;
    if (!/\.[cm]?[jt]sx?$/i.test(file)) { info.dom = true; return info; }
    try {
      const source = fs.readFileSync(file, "utf8");
      const hash = digest(source);
      const saved = previous[file];
      const analysis = saved?.hash === hash && typeof saved.dom === "boolean" &&
        Array.isArray(saved.specifiers) && saved.specifiers.every(x => typeof x === "string")
        ? saved : parseModule(file, source, hash);
      parsed[file] = analysis;
      info.dom = analysis.dom;
      // An explicit browser dependency already determines the environment.
      // Otherwise resolve imports on each run so new or moved files are seen.
      if (info.dom) return info;
      for (const specifier of analysis.specifiers) {
        const resolved = resolveDependency(file, specifier);
        if (!resolved) { info.dom = true; return info; }
        info.dependencies.push(resolved);
      }
    } catch { info.dom = true; }
    return info;
  }
  function touchesDom(file: string) {
    if (results.has(file)) return results.get(file)!;
    const visited = new Set<string>(), stack = [file];
    // Cache only after traversing the complete reachable graph. A temporary
    // false cached while visiting a cycle can hide a browser dependency.
    while (stack.length) {
      const current = stack.pop()!;
      if (visited.has(current)) continue;
      visited.add(current);
      if (results.get(current) === true) { results.set(file, true); return true; }
      const info = moduleInfo(current);
      if (info.dom) { results.set(file, true); return true; }
      stack.push(...info.dependencies);
    }
    results.set(file, false);
    return false;
  }
  const unit: string[] = [], ui: string[] = [];
  for (const directory of ["tests", "src"]) {
    const testRoot = path.resolve(webDirectory, directory);
    if (!fs.existsSync(testRoot)) continue;
    for (const file of collectTests(testRoot)) {
      const relative = path.relative(webDirectory, file).split(path.sep).join("/");
      (touchesDom(file) ? ui : unit).push(relative);
    }
  }
  const temporary = cachePath + "." + randomUUID() + ".tmp";
  let created = false;
  try {
    fs.mkdirSync(path.dirname(cachePath), { recursive: true });
    fs.writeFileSync(temporary, JSON.stringify({ version, modules: parsed }), { flag: "wx" });
    created = true;
    fs.renameSync(temporary, cachePath);
  } catch { /* Read-only/cache contention must not prevent real testing. */ }
  finally {
    try { if (created && fs.existsSync(temporary)) fs.unlinkSync(temporary); }
    catch { /* Optional analysis cache cleanup must not prevent testing. */ }
  }
  return { unit, ui };
}
