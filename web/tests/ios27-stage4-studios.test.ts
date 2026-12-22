import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOTS = [process.cwd(), resolve(process.cwd(), "web")];

function readRepoFile(rel: string): string {
  for (const root of ROOTS) {
    const candidate = resolve(root, rel);
    if (existsSync(candidate)) return readFileSync(candidate, "utf8");
  }
  throw new Error(`找不到仓库内文件: ${rel}`);
}

const STAGE4_STUDIOS = [
  {
    name: "择日（ZeRi）",
    cssPath: "src/styles/modules/zeri/zeri-ios27.css",
    entries: ["src/renderers/zeri/zeriUi.tsx"],
    expectedTokens: [".zeri-results-box", ".zeri-explain-group", ".zeri-status-banner"],
  },
  {
    name: "分至（FenZhi）",
    cssPath: "src/styles/modules/fenzhi/fenzhi-ios27.css",
    entries: ["src/renderers/fenzhi/FenZhiJieQiBoard.tsx"],
    expectedTokens: [".fenzhi-wheel-card", ".fenzhi-plain-callout", ".fenzhi-cardinal-card"],
  },
  {
    name: "星运与推运（Direction）",
    cssPath: "src/styles/modules/direction/direction-ios27.css",
    entries: ["src/styles/modules/direction/direction-styles.ts"],
    expectedTokens: [".triplicity-period", ".direction-context-bar", ".mobile-direction-ribbon-bar"],
  },
  {
    name: "风水、三式与传统杂术（Metaphysics）",
    cssPath: "src/styles/modules/metaphysics/metaphysics-ios27.css",
    entries: [
      "src/ModuleResults.tsx",
      "src/renderers/FengshuiEngineWorkspacePanel.tsx",
      "src/renderers/luopan/LuoPanDial.tsx",
      "src/renderers/sanshi/SanShiUnitedPanel.tsx",
      "src/renderers/jinkou/JinKouPan.tsx",
    ],
    expectedTokens: [".fengshui-stage-area", ".fg-info-row", ".sanshi-workspace-stage", ".jinkou-pan"],
  },
  {
    name: "数算典籍（ShuSuan）",
    cssPath: "src/styles/modules/metaphysics/shusuan-ios27.css",
    entries: ["src/renderers/shusuan/ShuSuanBoard.tsx"],
    expectedTokens: [".shusuan-ke-bar", ".shusuan-ke-pill", ".shusuan-verse-card[data-bookmarked=\"true\"]"],
  },
  {
    name: "辅盘 14 子技法（Auxiliary）",
    cssPath: "src/renderers/auxiliary/auxiliary-ios27.css",
    entries: ["src/renderers/auxiliary/AuxiliaryChartBoard.tsx"],
    expectedTokens: [".aux-dice-guide", ".aux-six-house-bar-select", ".horary-mobile-stage-controls"],
  },
  {
    name: "通用结果壳（ResultShell）",
    cssPath: "src/styles/modules/result/result-ios27.css",
    entries: ["src/renderers/result-shell/ResultShell.tsx"],
    expectedTokens: [".result-integrated-coords-dock", ".pc-info-kv-grid", ".studio-compact-action-bar"],
  },
] as const;

describe("iOS 27 Stage 4 剩余全技法与结果壳样式动效契约", () => {
  for (const studio of STAGE4_STUDIOS) {
    it(`${studio.name} 正确接入 ios27 样式且满足设计令牌、悬停隔离与降动效规范`, () => {
      const css = readRepoFile(studio.cssPath);
      expect(css.split(/\r?\n/).length).toBeLessThanOrEqual(250);
      expect(css).toContain("@layer components");
      expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(css).not.toContain("!important");
      expect(css).toContain("@media (hover: hover) and (pointer: fine)");
      expect(css).toContain("@media (prefers-reduced-motion: no-preference)");
      expect(css).toContain("@media (prefers-reduced-motion: reduce)");

      for (const token of studio.expectedTokens) {
        expect(css).toContain(token);
      }

      const cssBasename = studio.cssPath.split("/").pop()!;
      for (const entry of studio.entries) {
        expect(readRepoFile(entry)).toContain(cssBasename);
      }
    });
  }
});
