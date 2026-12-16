import fs from "node:fs";
import path from "node:path";

interface CssRuleBlock {
  selector: string;
  specificity: number;
  declarations: Map<string, string>;
}

const CSS_FILES = [
  path.resolve(__dirname, "../../src/styles/v2/tokens.css"),
  path.resolve(__dirname, "../../src/styles/v2/wuxing-tokens.css"),
  path.resolve(__dirname, "../../src/styles/base/variables.css"),
];

const SUPPORTED_SELECTORS = new Map<string, number>([
  [":root", 1],
  [':root[data-theme="ink"]', 2],
  [':root[data-theme="paper"]', 2],
  [':root[data-theme="paper"]:not([data-xuanyu-tone="snow"])', 3],
  [':root[data-theme="paper"][data-xuanyu-tone="snow"]', 3],
]);

let cachedRules: CssRuleBlock[] | null = null;

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function parseTopLevelRootRules(css: string): CssRuleBlock[] {
  const clean = stripComments(css);
  const rules: CssRuleBlock[] = [];
  let i = 0;

  while (i < clean.length) {
    while (i < clean.length && /\s/.test(clean[i])) i += 1;
    if (i >= clean.length) break;

    const openBrace = clean.indexOf("{", i);
    const semi = clean.indexOf(";", i);
    if (semi !== -1 && (openBrace === -1 || semi < openBrace)) {
      i = semi + 1;
      continue;
    }
    if (openBrace === -1) break;
    const prelude = clean.slice(i, openBrace).trim();

    let depth = 1;
    let cursor = openBrace + 1;
    while (cursor < clean.length && depth > 0) {
      if (clean[cursor] === "{") depth += 1;
      else if (clean[cursor] === "}") depth -= 1;
      cursor += 1;
    }

    const body = clean.slice(openBrace + 1, cursor - 1);
    i = cursor;

    if (prelude.startsWith("@layer")) {
      rules.push(...parseTopLevelRootRules(body));
      continue;
    }
    if (prelude.startsWith("@")) continue;

    for (const rawSelector of prelude.split(",")) {
      const selector = rawSelector.trim().replace(/\s+/g, " ");
      const specificity = SUPPORTED_SELECTORS.get(selector);
      if (!specificity) continue;

      const declarations = new Map<string, string>();
      for (const stmt of body.split(";")) {
        const colon = stmt.indexOf(":");
        if (colon === -1) continue;
        const prop = stmt.slice(0, colon).trim();
        const val = stmt.slice(colon + 1).trim();
        if (prop.startsWith("--") && val) {
          declarations.set(prop, val);
        }
      }
      if (declarations.size > 0) {
        rules.push({ selector, specificity, declarations });
      }
    }
  }

  return rules;
}

function getThemeRules(): CssRuleBlock[] {
  if (!cachedRules) {
    cachedRules = CSS_FILES.flatMap((file) =>
      parseTopLevelRootRules(fs.readFileSync(file, "utf8")),
    );
  }
  return cachedRules;
}

function selectorMatches(selector: string, theme: string, tone: string | null): boolean {
  if (selector === ":root") return true;
  if (selector === ':root[data-theme="ink"]') return theme === "ink";
  if (selector === ':root[data-theme="paper"]') return theme === "paper";
  if (selector === ':root[data-theme="paper"]:not([data-xuanyu-tone="snow"])') {
    return theme === "paper" && tone !== "snow";
  }
  if (selector === ':root[data-theme="paper"][data-xuanyu-tone="snow"]') {
    return theme === "paper" && tone === "snow";
  }
  return false;
}

export function resolveThemeCssToken(
  root: HTMLElement,
  tokenName: string,
): string {
  const theme = root.getAttribute("data-theme") || "ink";
  const tone = root.getAttribute("data-xuanyu-tone");
  const matched = getThemeRules()
    .filter((rule) => selectorMatches(rule.selector, theme, tone))
    .sort((a, b) => a.specificity - b.specificity);

  const values = new Map<string, string>();
  for (const rule of matched) {
    for (const [prop, val] of rule.declarations) {
      values.set(prop, val);
    }
  }

  const resolve = (name: string, seen = new Set<string>()): string => {
    if (seen.has(name)) return "";
    seen.add(name);
    const inline = root.style.getPropertyValue(name).trim();
    const raw = inline || values.get(name) || "";
    const match = /^var\(\s*(--[a-z0-9-]+)(?:\s*,\s*([^)]+))?\s*\)$/i.exec(raw);
    if (!match) return raw;
    const resolved = resolve(match[1], seen);
    return resolved || (match[2]?.trim() ?? "");
  };

  return resolve(tokenName);
}
