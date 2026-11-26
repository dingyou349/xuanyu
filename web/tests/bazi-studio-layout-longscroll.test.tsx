import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi, beforeAll, beforeEach } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { BaZiResultStudio } from "../src/components/result/BaZiResultStudio";
import { DEFAULT_BAZI_OPT } from "../src/renderers/baziSettings/baziSettingsConstants";

// Frozen Windows source chart: layout tests must ride on real four-column data.
const oracle = JSON.parse(
  readFileSync(resolve(process.cwd(), "src-tauri/test-data/bazi-ui-oracle.json"), "utf8")
);
function sourceNode(index: number, memo = new Map<number, any>()): any {
  if (memo.has(index)) return memo.get(index);
  const node = oracle.nodes[index];
  if (Object.prototype.hasOwnProperty.call(node, "atom")) return node.atom;
  const value: any = node.array ? [] : {};
  memo.set(index, value);
  if (node.array) for (const child of node.array) value.push(sourceNode(child, memo));
  else for (const [key, child] of node.object) value[key] = sourceNode(child, memo);
  return value;
}
const baseline = sourceNode(
  oracle.cases.find((item: any) => item.id === "baseline").expectedRef
).bazi;

const scrollSpy = vi.fn();
beforeAll(() => {
  Object.defineProperty(Element.prototype, "scrollIntoView", {
    configurable: true,
    writable: true,
    value: scrollSpy,
  });
});
beforeEach(() => scrollSpy.mockClear());

function renderStudio(opt = DEFAULT_BAZI_OPT) {
  return render(
    <BaZiResultStudio
      baziResult={baseline}
      columns={baseline.fourColumns}
      chartName="原版长卷"
      chartParams={{ date: "1990-05-18", time: "23:30:00", timeAlg: 0 }}
      baziChartStyle="fine"
      setBaziChartStyle={vi.fn()}
      baziOpt={opt}
      setBaziOpt={vi.fn()}
      showMobileSettingsDrawer={false}
      setShowMobileSettingsDrawer={vi.fn()}
    />
  );
}

describe("八字原版三栏工作台 + 手机单列长卷 (布局层)", () => {
  it("桌面 CSS 在 ≥1024px 固定三栏：设置 / 盘面 / 信息甲板", () => {
    const css = readFileSync(
      resolve(process.cwd(), "src/renderers/BaZiStudioLayout.css"),
      "utf8"
    );
    const desktopStart = css.indexOf("@media (min-width: 1024px)");
    const mobileStart = css.indexOf("@media (max-width: 1023px)");
    expect(desktopStart).toBeGreaterThan(-1);
    expect(mobileStart).toBeGreaterThan(desktopStart);
    const desktop = css.slice(desktopStart, mobileStart);

    expect(desktop).toContain('grid-template-areas: "settings chart info"');
    expect(desktop).toMatch(/grid-template-columns:\s*var\(--xy-workbench-settings\)\s+minmax\(0,\s*1fr\)\s+var\(--xy-workbench-inspector\)/);
    expect(desktop).toMatch(
      /\.pc-bazi-settings-stage\[data-bazi-zone="settings"\]\s*\{[^}]*display:\s*flex\s*!important/
    );
    // The phone-only shortcuts are removed from the desktop workbench.
    expect(desktop).toMatch(
      /\.bazi-mobile-longscroll-nav,[\s\S]*?\.bazi-mobile-zone-heading,[\s\S]*?\.bazi-mobile-quick-school-bar\s*\{[^}]*display:\s*none\s*!important/
    );
  });

  it("手机 CSS 单列长卷顺序为 盘面 → 信息甲板 → 设置，且设置栏不再 display:none", () => {
    const css = readFileSync(
      resolve(process.cwd(), "src/renderers/BaZiStudioLayout.css"),
      "utf8"
    );
    const mobileStart = css.indexOf("@media (max-width: 1023px)");
    const phoneStart = css.indexOf("@media (max-width: 767px)");
    expect(mobileStart).toBeGreaterThan(-1);
    expect(phoneStart).toBeGreaterThan(mobileStart);
    const mobile = css.slice(mobileStart, phoneStart);

    expect(mobile).toContain('grid-template-areas: "chart" "info" "settings"');
    expect(mobile).toMatch(
      /\.pc-bazi-settings-stage\[data-bazi-zone="settings"\]\s*\{[^}]*display:\s*flex\s*!important/
    );
    expect(mobile).not.toMatch(
      /\.pc-bazi-settings-stage\[data-bazi-zone="settings"\]\s*\{[^}]*display:\s*none/
    );
    expect(mobile).toContain(".bazi-mobile-longscroll-nav");
    expect(mobile).toMatch(/flex-wrap:\s*wrap/);
    // Long scroll must not create a page-level horizontal scrollbar.
    expect(css).toMatch(/overflow-x:\s*clip/);
    // 320–380px narrow phones collapse the settings/info grids to one column.
    const narrow = css.slice(css.indexOf("@media (max-width: 380px)"));
    expect(narrow).toMatch(/\.horosa-field-grid,[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)/);
    expect(narrow).toMatch(/\.horosa-bazi-info-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  });

  it("组件按长卷 DOM 顺序渲染三区，设置栏内容全部内联可达", () => {
    const { container } = renderStudio();
    const chart = container.querySelector('[data-bazi-zone="chart"]');
    const info = container.querySelector('[data-bazi-zone="info"]');
    const settings = container.querySelector('[data-bazi-zone="settings"]');
    expect(container.querySelector(".bazi-studio-root")).toBeTruthy();
    expect(chart?.id).toBe("bazi-zone-chart");
    expect(info?.id).toBe("bazi-zone-info");
    expect(settings?.id).toBe("bazi-zone-settings");

    const following = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(following(chart!, info!)).toBe(true);
    expect(following(info!, settings!)).toBe(true);

    const inlineSettings = within(settings as HTMLElement);
    const categories = within(inlineSettings.getByRole("tablist", { name: "八字参数分类" }));
    for (const [category, controls] of [
      ["起盘", ["时间与地点", "时间算法", "晚子时"]],
      ["口径", ["命宫起法", "主用流派", "神煞查法"]],
      ["显示", ["刑冲破害", "神煞分组"]],
    ] as const) {
      fireEvent.click(categories.getByRole("tab", { name: category }));
      const panel = within(inlineSettings.getByRole("tabpanel", { name: category }));
      for (const control of controls) expect(panel.getByText(control, { exact: true })).toBeVisible();
    }
    // The old mutually-exclusive mobile panes are gone.
    expect(container.querySelector(".horosa-mobile-pane-hidden")).toBeNull();
    expect(container.querySelector(".horosa-mobile-workbench-tabs")).toBeNull();
  });

  it("手机章节导航只滚动定位，不隐藏任何一区", () => {
    const { container } = renderStudio();
    const nav = screen.getByRole("navigation", { name: "八字长卷章节导航" });
    const labels = ["四柱盘面", "行运/流年", "神煞/断语", "参数设置"];
    for (const label of labels) {
      expect(screen.getByRole("button", { name: label })).toBeTruthy();
    }

    fireEvent.click(screen.getByRole("button", { name: "四柱盘面" }));
    expect(scrollSpy.mock.instances[0]).toBe(container.querySelector("#bazi-zone-chart"));
    fireEvent.click(screen.getByRole("button", { name: "行运/流年" }));
    expect(scrollSpy.mock.instances[1]).toBe(container.querySelector("#bazi-zone-luck"));
    fireEvent.click(screen.getByRole("button", { name: "神煞/断语" }));
    expect(scrollSpy.mock.instances[2]).toBe(container.querySelector("#bazi-zone-info"));
    fireEvent.click(screen.getByRole("button", { name: "参数设置" }));
    expect(scrollSpy.mock.instances[3]).toBe(container.querySelector("#bazi-zone-settings"));

    // Every zone remains rendered after navigating.
    expect(container.querySelector("#bazi-zone-chart")).toBeTruthy();
    expect(container.querySelector("#bazi-zone-luck")).toBeTruthy();
    expect(container.querySelector("#bazi-zone-info")).toBeTruthy();
    expect(container.querySelector("#bazi-zone-settings")).toBeTruthy();
    expect(nav.querySelectorAll("button")).toHaveLength(4);
  });

  it("旧版原典模式也保持三区与八个右栏页签可达", () => {
    const { container } = renderStudio({ ...DEFAULT_BAZI_OPT, uiMode: "legacy" });
    expect(screen.getByLabelText("八字旧盘主盘")).toBeTruthy();
    expect(screen.getByLabelText("八字旧盘八信息页签")).toBeTruthy();
    expect(container.querySelector('[data-bazi-zone="settings"]')?.textContent).toContain("时间与地点");
    expect(container.querySelector(".horosa-bazi-legacy-tab-content")).toBeTruthy();
    // Legacy has no flow slot; the chapter button falls back to the board.
    expect(
      screen.getByRole("button", { name: "行运/流年" }).getAttribute("aria-controls")
    ).toBe("bazi-zone-chart");
  });

  it("布局层只使用主题 token，不写入任何默认盘或示例值", () => {
    const css = readFileSync(
      resolve(process.cwd(), "src/renderers/BaZiStudioLayout.css"),
      "utf8"
    );
    expect(css).toContain("var(--xy-surface");
    expect(css).toContain("var(--xy-text");
    expect(css).toContain("var(--xy-border");
    expect(css).toContain("var(--xy-accent");
    // Hard-coded legacy surfaces are routed back through tokens.
    expect(css).toMatch(/\.horosa-bazi-wuxing-verdict\s*\{[^}]*var\(--xy-surface-sunken/);
    expect(css).toMatch(/\.horosa-bazi-legacy-disclosure-content[\s\S]*?var\(--xy-surface-raised/);
    // No fabricated chart data in the layout layer.
    expect(css).not.toContain("示例");
    expect(css).not.toContain("占位盘");
  });
});
