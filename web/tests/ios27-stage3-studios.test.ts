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

const STAGE3_STUDIOS = [
  {
    name: "合盘（Relative）",
    cssPath: "src/styles/modules/relative/relative-ios27.css",
    entries: ["src/renderers/relative/SynastryBoard.tsx"],
    expectedTokens: [".relative-pair-capsule", ".relative-plain-callout", ".relative-nakshatra-box.is-a"],
  },
  {
    name: "奇门遁甲（QiMen）",
    cssPath: "src/styles/modules/qimen/qimen-ios27.css",
    entries: ["src/renderers/qimen/QiMenStudio.tsx", "src/renderers/qimen/QiMenJinhanStudio.tsx"],
    expectedTokens: [".qimen-jianchu-frame", ".qimen-cell", ".qimen-topic-rail"],
  },
  {
    name: "大六壬（LiuRen）",
    cssPath: "src/styles/modules/liuren/liuren-ios27.css",
    entries: ["src/renderers/liuren/LiuRenStudio.tsx"],
    expectedTokens: [".liuren-board-frame", ".liuren-chuan-card.is-fayong", ".liuren-plain-lead"],
  },
  {
    name: "六爻（LiuYao）",
    cssPath: "src/styles/modules/liuyao/liuyao-ios27.css",
    entries: ["src/renderers/liuyao/LiuYaoNativeBoard.tsx"],
    expectedTokens: [".xy-ly-board", ".xy-ly-hex[data-side=\"ben\"]", ".liuyao-plain-card.is-featured"],
  },
  {
    name: "塔罗（Tarot）",
    cssPath: "src/styles/modules/tarot/tarot-ios27.css",
    entries: ["src/styles/modules/tarot/tarot-styles.ts"],
    expectedTokens: [".tarot-altar-surface", ".tarot-card-face-surface", ".tarot-verdict-hero"],
  },
] as const;

describe("iOS 27 Stage 3 五大技法工作台样式与动效契约", () => {
  for (const studio of STAGE3_STUDIOS) {
    it(`${studio.name} 正确接入 ios27 样式且满足设计令牌、悬停隔离与降动效规范`, () => {
      const css = readRepoFile(studio.cssPath);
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
