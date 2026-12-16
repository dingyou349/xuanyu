import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { applySurfaceMood } from "../src/shell/appearance";

/**
 * 双场域与推栈占位契约。
 *
 * 这两处都靠「同特异度下后者覆盖前者」与「属性写到根元素」成立，改动时没有任何
 * 类型或运行时错误会提醒：少一条规则就是彩色宣彩盖在排盘台上，或根底栏的 64px
 * 占位在推栈页重新长出来。这里把顺序与选择器钉住。
 */

const ROOTS = [process.cwd(), resolve(process.cwd(), "web")];

function repoFile(rel: string): string {
  for (const root of ROOTS) {
    const candidate = resolve(root, rel);
    if (existsSync(candidate)) return readFileSync(candidate, "utf8");
  }
  throw new Error("找不到仓库内文件: " + rel);
}

const COMPONENTS = repoFile("src/styles/v2/components.css");
const WORKBENCH = repoFile("src/components/workbench/responsive-workbench.css");
const PAGES = repoFile("src/styles/v2/pages.css");
const PLANETARIUM = repoFile("src/planetarium/planetarium.css");

describe("双场域：studio / quiet 必须压过 seasonal", () => {
  it("components.css 里 seasonal 规则排在 studio 与 quiet 之前（同特异度靠顺序取胜）", () => {
    const seasonal = COMPONENTS.indexOf(':root[data-surface-mood="seasonal"] .xy-shell-main');
    const studio = COMPONENTS.indexOf(':root[data-surface-mood="studio"] .xy-shell-main');
    const quiet = COMPONENTS.indexOf(':root[data-term-mode="quiet"] .xy-shell-main');
    expect(seasonal, "缺少 seasonal 规则").toBeGreaterThan(-1);
    expect(studio, "缺少 studio 规则").toBeGreaterThan(-1);
    expect(quiet, "缺少 quiet 规则").toBeGreaterThan(-1);
    expect(studio, "studio 必须写在 seasonal 之后").toBeGreaterThan(seasonal);
    expect(quiet, "quiet 必须写在 seasonal 之后").toBeGreaterThan(seasonal);
  });

  it("studio 与 quiet 都关闭宣彩背景图，不只是换色", () => {
    const studioBlock = COMPONENTS.slice(
      COMPONENTS.indexOf(':root[data-surface-mood="studio"] .xy-shell-main'),
      COMPONENTS.indexOf(".xy-song-frame"),
    );
    expect(studioBlock).toContain("background-image: none");
  });

  it("applySurfaceMood 默认写入 documentElement", () => {
    applySurfaceMood("seasonal");
    expect(document.documentElement.getAttribute("data-surface-mood")).toBe("seasonal");
    applySurfaceMood("studio");
    expect(document.documentElement.getAttribute("data-surface-mood")).toBe("studio");
    document.documentElement.removeAttribute("data-surface-mood");
  });
});

describe("推栈页释放根底栏占位", () => {
  it("工作台坞以 data-shell-stack push 覆盖到安全区，不再叠加根底栏高度", () => {
    const rule = WORKBENCH.slice(WORKBENCH.indexOf(':root[data-shell-stack="push"] .xy-mobile-workbench-dock'));
    expect(rule, "缺少推栈坞规则").not.toBe("");
    const block = rule.slice(0, rule.indexOf("}"));
    expect(block).toContain("bottom: var(--xy-safe-bottom)");
    expect(block).not.toContain("--xy-tabbar-h");
  });

  it("排盘操作条与天文馆正文同样不再预留根底栏高度", () => {
    const actionbar = PAGES.slice(PAGES.indexOf(".xy-shell.is-push-stack .xy-technique-actionbar"));
    expect(actionbar, "缺少推栈操作条规则").not.toBe("");
    expect(actionbar.slice(0, actionbar.indexOf("}"))).toContain("bottom: var(--xy-safe-bottom)");

    const mainPadding = PLANETARIUM.slice(PLANETARIUM.indexOf(".xy-shell.is-push-stack .xy-main"));
    expect(mainPadding, "缺少推栈正文留白规则").not.toBe("");
    const paddingBlock = mainPadding.slice(0, mainPadding.indexOf("}"));
    expect(paddingBlock).toContain("var(--xy-safe-bottom)");
    expect(paddingBlock).not.toContain("--xy-tabbar-h");
  });
});
