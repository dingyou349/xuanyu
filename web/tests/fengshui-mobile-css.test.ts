import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * P4 移动端布局（静态契约）：
 *  - 新增的风水专用 CSS 必须把旧画布固定 340px + overflow:hidden 改成可缩放/可滚动；
 *  - 320/375 断点、判定报告头换行、canvas touch-action:none；
 *  - 不依赖修改全局 metaphysics.css。
 */
const cssPath = path.resolve(process.cwd(), "src/renderers/luopan/fengshui-p4.css");
const css = readFileSync(cssPath, "utf8");

describe("风水 P4 · 移动端/触屏 CSS 契约", () => {
  it("旧画布不再固定 340px，裁剪容器改为可滚动", () => {
    expect(css).toMatch(/\.floorplan-board-grid\s*\{[^}]*width:\s*min\(340px,\s*100%\)/s);
    expect(css).not.toMatch(/\.floorplan-board-grid\s*\{[^}]*width:\s*340px/s);
    expect(css).toMatch(/\.stage-canvas-body\s*\{[^}]*overflow:\s*auto/s);
  });

  it("判定报告头允许换行，长文本不撑破窄屏", () => {
    expect(css).toMatch(/\.report-header\s*\{[^}]*@apply[^;]*\sflex-wrap(?=\s|;)/);
    expect(css).toMatch(/\.report-header h4\s*\{[^}]*overflow-wrap:\s*anywhere/s);
    expect(css).toMatch(/overflow-x:\s*clip/);
  });

  it("原版引擎 canvas 禁止浏览器接管触屏手势", () => {
    expect(css).toMatch(/touch-action:\s*none/);
    expect(css).toMatch(/canvas\s*\{[^}]*touch-action:\s*none/s);
  });

  it("覆盖 640 / 380 窄屏断点（320/375 实测档）", () => {
    expect(css).toContain("@media (max-width: 640px)");
    expect(css).toContain("@media (max-width: 380px)");
    expect(css).toMatch(/\.xuanyu-fengshui-canvas-host\s*\{[^}]*height:\s*clamp\(240px,\s*50vh,\s*360px\)/s);
  });
});
