import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SidebarSection } from "../src/components/workbench/SidebarSection";

const ROOT = path.resolve(__dirname, "..");
const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");

function collectCssFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectCssFiles(full));
    else if (entry.isFile() && entry.name.endsWith(".css")) out.push(full);
  }
  return out;
}

describe("Compact workspace shell & global sidebar anti-clipping guards", () => {
  it("SidebarSection renders with shrink-0 and min-h-max so grid/flex sidebars never vertically crush cards", () => {
    const { container } = render(
      <SidebarSection title="时间与地点" collapsible={false}>
        <div>内容</div>
      </SidebarSection>,
    );
    const root = container.querySelector(".xy-side-section");
    expect(root).not.toBeNull();
    expect(root?.className).toContain("shrink-0");
    expect(root?.className).toContain("min-h-max");
  });

  it("workbench-settings.css enforces anti-clipping, single-scroll pinned sidebars, and narrow-container 1-col selects", () => {
    const css = read("src/components/workbench/workbench-settings.css");
    expect(css).toContain("container-name: xy-settings");
    expect(css).toContain("grid-auto-rows: max-content");
    expect(css).toContain("min-block-size: max-content");
    expect(css).toContain("flex-shrink: 0");
    expect(css).toContain('.xy-studio-shell .xy-studio-pinned-col[data-workbench-settings="pinned"] [data-workbench-settings]');
    expect(css).toContain("@container xy-settings (max-width: 299px)");
    expect(css).toContain("[data-workbench-settings] .election-calibre-grid");
    expect(css).toContain("[data-workbench-settings] .horary-reference-param-selects");
    expect(css).not.toContain(".xy-side-section-toggle)::before");
  });

  it("pinned sidebar scroll ownership prevents max-content/overflow:hidden deadlocks across all studios", () => {
    const settingsCss = read("src/components/workbench/workbench-settings.css");
    const wheelCss = read("src/styles/modules/astro/wheel.css");
    const astroTsx = read("src/renderers/astro/AstroSettingsSidebar.tsx");
    const vedicTsx = read("src/renderers/vedic/VedicSettingsSidebar.tsx");
    const qizhengCss = read("src/styles/modules/qizheng/qizheng-studio.css");

    // Wildcard > * must NEVER lock designated split-scroll hosts or scroll bodies to max-content
    expect(settingsCss).not.toMatch(/\[data-workbench-settings\]\s*>\s*\*\s*,/);
    expect(settingsCss).toContain('[data-workbench-settings] > :not([data-workbench-scroll-body], [data-workbench-scroll-host="inner"])');
    expect(settingsCss).toContain('[data-workbench-scroll-host="inner"] > [data-workbench-scroll-body]');
    expect(settingsCss).toContain("animation-timeline: scroll()");

    // wheel.css must never force flex-shrink: 0 onto .astro-settings-scroll-body
    expect(wheelCss).not.toMatch(/\.pc-astro-settings-sidebar\s*>\s*\*\s*\{/);
    expect(wheelCss).toContain(".pc-astro-settings-sidebar > :not([data-workbench-scroll-body], .astro-settings-scroll-body)");

    // Split-scroll sidebars must opt in declaratively so pinned col & inner scroll body cooperate
    expect(astroTsx).toContain('data-workbench-scroll-host={isDrawerMode ? undefined : "inner"}');
    expect(astroTsx).toContain('data-workbench-scroll-body=""');
    expect(vedicTsx).toContain('data-workbench-scroll-host={drawerHosted ? undefined : "inner"}');
    expect(vedicTsx).toContain('data-workbench-scroll-body=""');

    // Outer-scrolling studios like QiZheng must NOT lock .xy-studio-pinned-col with overflow: hidden
    expect(qizhengCss).not.toMatch(/\.qizheng-workspace-shell\s+\.xy-studio-pinned-col\s*\{[^}]*overflow:\s*hidden/);

    // Global scan: only explicit split-scroll studios may set overflow: hidden on .xy-studio-pinned-col
    const allowedSplitPinnedFiles = new Set([
      "src/styles/modules/astro/astro-studio.css",
      "src/styles/modules/vedic/vedic-studio.css",
      "src/components/workbench/workbench-settings.css",
    ]);
    const allCss = [
      ...collectCssFiles(path.join(ROOT, "src/styles/modules")),
      ...collectCssFiles(path.join(ROOT, "src/renderers")),
      ...collectCssFiles(path.join(ROOT, "src/components/workbench")),
    ];
    for (const file of allCss) {
      const rel = path.relative(ROOT, file).split(path.sep).join("/");
      const css = readFileSync(file, "utf8");
      const matches = [...css.matchAll(/\.xy-studio-pinned-col[^{]*\{([^}]*)\}/g)];
      for (const match of matches) {
        if (/overflow(?:-y)?\s*:\s*hidden/.test(match[1])) {
          expect(allowedSplitPinnedFiles.has(rel), `Unexpected overflow:hidden on .xy-studio-pinned-col in ${rel}`).toBe(true);
        }
      }
    }
  });

  it("ziwei-settings-mobile.css protects ziwei-set-card from vertical flex/grid crushing", () => {
    const css = read("src/styles/modules/ziwei/ziwei-settings-mobile.css");
    expect(css).toMatch(/\.ziwei-set-card\s*\{[^}]*flex-shrink:\s*0;[^}]*min-block-size:\s*max-content;/);
  });

  it("legacy-panel.css and pages.css strip redundant outer card padding on result workbenches", () => {
    const legacyCss = read("src/styles/v2/legacy-panel.css");
    const pagesCss = read("src/styles/v2/pages.css");
    const dualCss = read("src/components/workbench/dual-persona-studio-frame.css");

    expect(legacyCss).toContain('.xy-technique-body[data-step="result"] :is(.xy-legacy-panel, .xy-panel-frame-body) > .card.result');
    expect(legacyCss).toContain('.xy-technique-body[data-step="result"] > .xy-panel-frame > .xy-panel-frame-body { padding: 0; }');
    expect(pagesCss).toContain('.xy-shell .xy-main:has(.xy-technique-body[data-step="result"])');
    expect(dualCss).not.toContain("calc(100dvh - 116px)");
  });
});
