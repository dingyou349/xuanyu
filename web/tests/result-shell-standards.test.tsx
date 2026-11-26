import { readdirSync, readFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import ts from "typescript";
import { ADOPTED_KINDS, EXEMPT_KINDS, TOOLBAR_OPT_OUT_KINDS } from "../src/renderers/result-shell/adoption";

/**
 * E13 三标准模板级门禁（docs/parity/2026-10-23-result-shell-parity.md）：
 *  1. 标题：迁移面板不再自绘页级裸标题（h1/h2），标题由 ResultShell 取菜单名；
 *  2. 工具条：迁移面板使用 ResultShell.tools 或共享工作台快捷操作；
 *  3. 面包屑：只有 result-shell/ 能出现 result-breadcrumb 字面量（禁手写路由字符串）。
 */

const src = resolve(process.cwd(), "src");
const read = (relative: string): string => readFileSync(join(src, relative), "utf8");


function parsePanel(source: string) {
  return ts.createSourceFile("panel.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

/** A heading inside a settings aside or conclusion article labels that region. */
function pageHeadings(source: string): string[] {
  const file = parsePanel(source), headings: string[] = [];
  function visit(node: ts.Node) {
    if (ts.isJsxOpeningElement(node)) {
      const tag = node.tagName.getText(file);
      if (tag === "h1" || tag === "h2") {
        let regional = false;
        for (let parent = node.parent.parent; parent; parent = parent.parent) {
          if (!ts.isJsxElement(parent)) continue;
          const name = parent.openingElement.tagName.getText(file);
          if (name === "ResultShell") break;
          if (name === "aside" || name === "article") { regional = true; break; }
        }
        if (tag === "h1" || !regional) headings.push(tag);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return headings;
}

function hasUnifiedTools(source: string): boolean {
  const file = parsePanel(source);
  function suppliesTools(expression: ts.Expression): boolean {
    if (ts.isParenthesizedExpression(expression)) return suppliesTools(expression.expression);
    if (ts.isConditionalExpression(expression)) return suppliesTools(expression.whenTrue) || suppliesTools(expression.whenFalse);
    if (ts.isObjectLiteralExpression(expression)) return expression.properties.some(property => property.name?.getText(file) === "kind");
    return ts.isJsxSelfClosingElement(expression) && expression.tagName.getText(file) === "ResultToolbar";
  }
  let found = false;
  function visit(node: ts.Node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(file);
      if (tag === "TechniqueQuickFunctions") found = true;
      if (tag === "ResultShell") {
        found ||= node.attributes.properties.some(attribute => ts.isJsxAttribute(attribute) && attribute.name.getText(file) === "tools"
          && !!attribute.initializer && ts.isJsxExpression(attribute.initializer) && !!attribute.initializer.expression
          && suppliesTools(attribute.initializer.expression));
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return found;
}

const rendererPanels = Array.from(
  new Set(ADOPTED_KINDS.filter((item) => item.panel.startsWith("renderers/")).map((item) => item.panel))
);

/** E12 已迁移（迁入时只统一外壳，工具条留待 E13；此处不回溯断言）。 */
const E12_KINDS = new Set([
  "qizhengkin", "india", "astrology", "bazi", "ziwei",
  "taiyi", "liureng-gods", "calendar", "nongli", "analysis", "wangji", "geomancy",
]);
const E13_PANELS = Array.from(
  new Set(ADOPTED_KINDS.filter((item) => !E12_KINDS.has(item.kind)).map((item) => item.panel))
);

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    const path = join(entry.parentPath ?? dir, entry.name);
    if (entry.isDirectory()) continue;
    if ([".tsx", ".ts"].includes(extname(entry.name))) out.push(path);
  }
  return out;
}

describe("E13 结果页三标准（源码扫描）", () => {
  it("扫描区分页级与区域标题，并拒绝没有统一动作的工具条", () => {
    expect(pageHeadings("<ResultShell><h1>页标题</h1><div><h2>重复标题</h2></div></ResultShell>")).toEqual(["h1", "h2"]);
    expect(pageHeadings("<ResultShell><aside><h2>设置</h2></aside><article><h2>结论</h2></article></ResultShell>")).toEqual([]);
    expect(hasUnifiedTools('<ResultShell tools={phone ? false : {kind:"secondary"}} />')).toBe(true);
    expect(hasUnifiedTools('<ResultShell><TechniqueQuickFunctions kind="lingqijing" /></ResultShell>')).toBe(true);
    expect(hasUnifiedTools("<ResultShell tools={false} />")).toBe(false);
    expect(hasUnifiedTools("<ResultShell tools={{unrelated: true}} />")).toBe(false);
  });
  it("标准 1 标题：迁移面板无重复页级标题，设置和结论区域可用 h2", () => {
    const offenders: string[] = [];
    for (const panel of rendererPanels) {
      const source = read(panel);
      if (pageHeadings(source).length) offenders.push(panel);
    }
    expect(offenders).toEqual([]);
  });

  it("标准 2 工具条：E13 迁移面板使用共享动作入口", () => {
    // 例外：显式登记「不要页级工具条」的面板（adoption.ts::TOOLBAR_OPT_OUT_KINDS）。
    // 标准本意是「不得自己造工具条」；tools={false} 是「没有工具条」而非「自造」，登记后放行。
    const optedOut = new Set(
      ADOPTED_KINDS.filter((item) => TOOLBAR_OPT_OUT_KINDS.some((o) => o.kind === item.kind)).map((item) => item.panel),
    );
    const offenders = E13_PANELS.filter((panel) => !optedOut.has(panel) && !hasUnifiedTools(read(panel)));
    expect(offenders).toEqual([]);
    expect(E13_PANELS.length).toBeGreaterThanOrEqual(8);
    // 登记表自身不得腐烂：理由要有实质内容；已重新交工具条的面板必须从表里删掉。
    for (const entry of TOOLBAR_OPT_OUT_KINDS) {
      expect(entry.reason.trim().length, `登记 ${entry.kind} 的理由太短，无法审计`).toBeGreaterThan(8);
      const panel = ADOPTED_KINDS.find((item) => item.kind === entry.kind)?.panel;
      expect(panel, `登记 ${entry.kind} 不在 ADOPTED_KINDS 里`).toBeTruthy();
      expect(
        hasUnifiedTools(read(panel as string)),
        `${entry.kind} 已重新交工具条，请从 TOOLBAR_OPT_OUT_KINDS 删除`,
      ).toBe(false);
    }
    // 工具条实现本身必须用 degradeCopy 三分法说明未实现能力；
    // 三分法常量本身在 degradeCopy.ts 定义，工具条至少要用到「未取数 / 本版未提供」两支。
    const toolbar = read("renderers/result-shell/ResultToolbar.tsx");
    for (const key of ["notFetched", "notProvided"]) {
      expect(toolbar).toContain(key);
    }
    const degrade = read("renderers/degradeCopy.ts");
    for (const key of ["notFetched", "notProvided", "fetchFailed"]) {
      expect(degrade).toContain(key);
    }
  });

  it("标准 3 面包屑：只有 result-shell/ 能出现 result-breadcrumb 字面量", () => {
    const roots = ["renderers", "components/result", "direction"];
    const offenders: string[] = [];
    for (const root of roots) {
      for (const file of walk(join(src, root))) {
        const normalized = file.replace(/\\/g, "/");
        if (normalized.includes("/renderers/result-shell/")) continue;
        if (readFileSync(file, "utf8").includes("result-breadcrumb")) offenders.push(normalized);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("标题唯一真值源：aiExportKindLabel 就是 menuMeta.kindLabelForKind", () => {
    const aiExport = readFileSync(resolve(src, "platform/aiExport.ts"), "utf8");
    expect(aiExport).toContain("aiExportKindLabel = kindLabelForKind");
    expect(aiExport).not.toContain("TECHNIQUE_METADATA");
    const menuMeta = read("renderers/result-shell/menuMeta.ts");
    expect(menuMeta).toContain("export function kindLabelForKind");
    expect(menuMeta).toContain("export function breadcrumbForKind");
  });

  it("外壳入口唯一：迁移面板都从 result-shell/ResultShell 导入（无手写外壳）", () => {
    const offenders = rendererPanels.filter((panel) => !read(panel).includes("result-shell/ResultShell"));
    expect(offenders).toEqual([]);
    expect(EXEMPT_KINDS.length).toBeGreaterThan(0);
    for (const item of EXEMPT_KINDS) expect(item.owner.startsWith("web/src/")).toBe(true);
  });

  // —— E14 补充门禁：结果态覆盖（下限只增不减，按源码扫描判定）——
  // status（取数/空态）：面板必须经 ResultShell.state 或 ResultStates 声明空态，
  //   否则「没取到数」时页面静默空白；这是 E14 前 9 个 kind 的最大缺口。
  // alert（取数失败）：只有真正存在取数/异常源的面板才可能有 alert；
  //   纯展示层面板（数据由上游算出后下发）没有错误源，列入 ALLOWED_NO_ALERT 并写明理由，
  //   记为 N/A，不伪造错误通道。
  const DISPATCH_PANELS: Record<string, string[]> = {
    solararc: ["direction/AstroTrueSolarArcTransitPanel.tsx"],
    planetaryarc: ["direction/AstroPlanetaryArcNativePanel.tsx"],
    solarreturn: ["direction/AstroSolarLunarReturnOriginalPanel.tsx"],
    lunarreturn: ["direction/AstroSolarLunarReturnOriginalPanel.tsx"],
    profection: ["direction/AstroClassicalDerivedOriginalPanels.tsx"],
    harmonic: ["direction/AstroOriginalDerivedPanel.tsx"],
    draconic: ["direction/AstroOriginalDerivedPanel.tsx"],
    relocation: ["direction/AstroOriginalDerivedPanel.tsx"],
  };

  /** panel 走 ModuleResults 分发时，真实渲染体在这些 direction 面板里。 */
  function kindSources(kind: string, panel: string, shellFile?: string): string[] {
    const list = new Set<string>([panel, ...(DISPATCH_PANELS[kind] ?? [])]);
    if (shellFile) list.add(shellFile);
    return [...list].filter((file) => file.endsWith(".tsx"));
  }

  function sourceOf(files: string[]): string {
    return files.map((file) => read(file)).join("\n");
  }

  it("标准 4 结果态 status：迁移面板全部声明空态（ResultShell.state / ResultStates / role=status）", () => {
    const missing: string[] = [];
    for (const item of ADOPTED_KINDS) {
      const text = sourceOf(kindSources(item.kind, item.panel, item.shell?.file));
      if (!/role="status"|<ResultStates|state=\{\{|empty:/.test(text)) missing.push(item.kind);
    }
    expect(missing).toEqual([]);
    expect(ADOPTED_KINDS.length - missing.length).toBeGreaterThanOrEqual(39);
  });

  it("标准 5 结果态 alert：有错误源的面板必须报错，纯展示面板逐条列 N/A 理由", () => {
    const ALLOWED_NO_ALERT = new Set([
      "jinkou", "taixuan", "jingjue", "shenyishu",
      "shaozi", "tieban", "fendjing", "beiji", "nanji", "chunzi",
      "xianqin", "germany", "composite", "synastry", "qimen",
      "profection", "analysis", "wangji", "geomancy",
    ]);
    const alertEvidence = /role="alert"|error:|<ResultStates|<ResultFeedback\b[^>]*\berror\s*=/;
    const withAlert = ADOPTED_KINDS.filter((item) => alertEvidence.test(sourceOf(kindSources(item.kind, item.panel, item.shell?.file))));
    const kinds = new Set(withAlert.map((item) => item.kind));
    expect(kinds.size).toBeGreaterThanOrEqual(20);
    // 白名单只允许放这些「无错误源」kind，数量不得增长；新增 N/A 必须改测试并写理由。
    const unexpected = ADOPTED_KINDS.filter((item) => !kinds.has(item.kind) && !ALLOWED_NO_ALERT.has(item.kind)).map((item) => item.kind);
    expect(unexpected).toEqual([]);
    expect(ALLOWED_NO_ALERT.size).toBeLessThanOrEqual(19);
  });
});
