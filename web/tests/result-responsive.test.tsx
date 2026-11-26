import { renderWorkspace } from "./helpers/render-workspace";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { ResultPanel } from "../src/ResultPanel";
import results from "./fixtures/module-results.json";

const params = {
  date: "1990-01-01",
  time: "12:00:00",
  zone: "+08:00",
  latitude: 39.9,
  longitude: 116.4,
  gender: "male",
};

const analysisChart = () => ({
  kind: "analysis" as const,
  name: "结果工作台响应式样例",
  params,
  coreVersion: "pinned-core-2026.10",
  calculatedAt: "2026-10-02T00:00:00Z",
  result: (results as any).analysis,
});

/**
 * jsdom has no layout engine and no matchMedia. Result components intentionally
 * treat a missing matchMedia as "desktop" so existing SSR/tests keep every block
 * visible; this controllable stub exercises the phone branch.
 */
function stubViewport(matches: boolean, media = "(max-width: 767px)") {
  let value = matches;
  const listeners = new Set<() => void>();
  const query = {
    get matches() {
      return value;
    },
    media,
    onchange: null,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    addListener: (listener: () => void) => listeners.add(listener),
    removeListener: (listener: () => void) => listeners.delete(listener),
    dispatchEvent: () => true,
  };
  vi.stubGlobal("matchMedia", () => query);
  return {
    query,
    set(next: boolean) {
      value = next;
      listeners.forEach((listener) => listener());
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("result workbench responsive structure", () => {
  // analysis 自 E12 起由专属面板 AstroAnalysisBoard 承接（ResultShell 外壳 + 结论块 + 分段 DataView），
  // 不再走 ModuleResults 的通用 .xy-result-grid。本组守住「桌面不丢块、窄屏也不隐藏任何数据」这一契约；
  // 通用栅格的折叠分支（.xy-result-more-toggle / [data-result-extra]）在 analysis 迁出后已无 kind 覆盖，
  // 见 docs/parity/2026-10-23-result-shell-final.md 遗留项。
  const ANALYSIS_HEADINGS = ["格局", "尊贵主星", "阿拉伯点", "恒星命中", "分布", "气质"];

  it("desktop keeps every analysis block and exposes the conclusion section", async () => {
    const view = await renderWorkspace(<ResultPanel chart={analysisChart() as any} onSave={() => {}} />);

    const board = view.container.querySelector('main[aria-label="分析盘结果"]');
    expect(board).toBeTruthy();
    expect(screen.getByTestId("analysis-conclusion")).toBeVisible();
    for (const heading of ANALYSIS_HEADINGS)
      expect(screen.getByRole("heading", { name: heading })).toBeVisible();

    // 通用栅格与折叠控件不得出现（analysis 已迁出该结构）。
    expect(view.container.querySelector(".xy-result-grid")).toBeNull();
    expect(view.container.querySelector(".xy-result-more-toggle")).toBeNull();
  });

  it("phone keeps every analysis block visible (no hidden data entry)", async () => {
    stubViewport(true);
    const view = await renderWorkspace(<ResultPanel chart={analysisChart() as any} onSave={() => {}} />);

    for (const heading of ANALYSIS_HEADINGS)
      expect(screen.getByRole("heading", { name: heading })).toBeVisible();
    expect(view.container.querySelector(".xy-result-more-toggle")).toBeNull();
    // 折叠不得退化成 display:none 数据黑洞：块仍在 DOM 且可见。
    expect(view.container.querySelectorAll(".result-block").length).toBeGreaterThan(0);
  });

  it("phone keeps result data without the floating AI entry", async () => {
    stubViewport(true);
    const view = await renderWorkspace(<ResultPanel chart={analysisChart() as any} onSave={() => {}} />);

    // 原「命盘顶舱」`.result-unified-deck`（时空参数 chips + 即时 / 微调时空 / 保存命盘）
    // 已随布局统一化移除（2026-10-26 用户确认）：案主名与切换档案上移顶栏，保存也在顶栏，
    // 开源致谢同移。分析块不被折叠隐藏（不出现数据黑洞）。
    expect(view.container.querySelector(".result-unified-deck")).toBeNull();
    expect(view.container.querySelectorAll(".result-block").length).toBeGreaterThan(0);

    expect(screen.queryByRole("button", { name: "召唤 AI 导师大白话解读本盘" })).not.toBeInTheDocument();
  });

  it("CSS declares the 375/768/1440 hierarchy without hiding result data", () => {
    const cssPath = [
      path.resolve(process.cwd(), "src/styles/v2/legacy-panel.css"),
      path.resolve(process.cwd(), "web/src/styles/v2/legacy-panel.css"),
    ].find((candidate) => existsSync(candidate));
    expect(cssPath).toBeTruthy();
    const css = readFileSync(cssPath!, "utf8");

    expect(css).toContain("@media (max-width: 767px)");
    expect(css).toContain("@media (min-width: 768px) and (max-width: 1199px)");
    expect(css).toContain("@media (min-width: 1200px)");
    expect(css).toContain(".xy-table-scroll th:first-child");
    expect(css).toContain("position: sticky");
    expect(css).toContain("min-height: var(--xy-touch)");
    expect(css).toContain("grid-template-columns: repeat(auto-fit, minmax(340px, 1fr))");
    expect(css).toContain(".xy-result-grid-extra[hidden]");
    // The fold must be a real disclosure, never a display:none data sink.
    expect(css).not.toMatch(/\.result-block[^{]*\{[^}]*display:\s*none/);
  });
});
