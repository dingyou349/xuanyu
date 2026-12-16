import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const WEB_DIR = path.resolve(import.meta.dirname, "..");
const REPO_ROOT = path.resolve(WEB_DIR, "..");
const FOUR_LAYER_DECL = "@layer theme, tokens, base, components, utilities;";

function walkCss(dir: string): string[] {
  const out: string[] = [];
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkCss(abs));
    else if (ent.name.endsWith(".css")) out.push(abs);
  }
  return out;
}

describe("4-layer CSS cascade architecture", () => {
  it("declares the exact 4-layer order across web/src/styles/tailwind.css, web/index.html, and site/src/styles/tailwind.css", () => {
    const webTw = readFileSync(path.join(WEB_DIR, "src/styles/tailwind.css"), "utf8");
    const webHtml = readFileSync(path.join(WEB_DIR, "index.html"), "utf8");
    const siteTw = readFileSync(path.join(REPO_ROOT, "site/src/styles/tailwind.css"), "utf8");

    expect(webTw).toContain(FOUR_LAYER_DECL);
    expect(webHtml).toContain(FOUR_LAYER_DECL);
    expect(siteTw).toContain(FOUR_LAYER_DECL);
  });

  it("retires legacy-css-layer.ts and forbids legacy/domain/overrides cascade layers repo-wide", () => {
    expect(existsSync(path.join(WEB_DIR, "scripts/legacy-css-layer.ts"))).toBe(false);

    const forbiddenRe = /@layer\s+(?:[^;{}]*\b)?(?:legacy|domain|overrides)\b/;
    const offenders: string[] = [];
    for (const root of [path.join(WEB_DIR, "src"), path.join(REPO_ROOT, "site/src")]) {
      for (const file of walkCss(root)) {
        const css = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
        if (forbiddenRe.test(css)) {
          offenders.push(path.relative(REPO_ROOT, file).replaceAll("\\", "/"));
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("explicitly wraps every non-entrypoint stylesheet under web/src in @layer tokens|base|components|utilities|skeleton", () => {
    const exempt = new Set([
      "src/styles/tailwind.css",
      "src/styles/tailwind-theme.css",
      "src/styles/modules/astrodata/astrodata-frame.css",
    ]);
    const webSrc = path.join(WEB_DIR, "src");
    const unlayered: string[] = [];
    for (const abs of walkCss(webSrc)) {
      const rel = `src/${path.relative(webSrc, abs).replaceAll("\\", "/")}`;
      if (exempt.has(rel)) continue;
      const css = readFileSync(abs, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      if (!/@layer\s+(?:tokens|base|components|utilities|skeleton)\s*\{/.test(css)) {
        unlayered.push(rel);
      }
    }
    expect(unlayered).toEqual([]);
  });

  it("loads studio-shared.css as a JS import in entry.ts and forbids unlayered relative CSS @imports", () => {
    const webSrc = path.join(WEB_DIR, "src");
    const entryTs = readFileSync(path.join(webSrc, "styles/entry.ts"), "utf8");
    expect(entryTs).toMatch(/import\s+["']\.\/modules\/studio-shared\.css["']/);

    const allowedRelativeImportFiles = new Set([
      "src/styles/tailwind.css",
      "src/styles/tailwind-theme.css",
      "src/styles/modules/astrodata/astrodata-frame.css",
      "src/components/workbench/workbench-settings.css",
    ]);
    const violations: string[] = [];
    for (const abs of walkCss(webSrc)) {
      const rel = `src/${path.relative(webSrc, abs).replaceAll("\\", "/")}`;
      if (allowedRelativeImportFiles.has(rel)) continue;
      const css = readFileSync(abs, "utf8");
      for (const match of css.matchAll(/^\s*@import\s+["'](\.[^"']+)["']/gm)) {
        violations.push(`${rel} -> ${match[1]}`);
      }
    }
    expect(violations).toEqual([]);
  });
});
