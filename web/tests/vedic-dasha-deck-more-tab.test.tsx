import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { VedicDashaDeck } from "../src/renderers/vedic/VedicDashaDeck";
import moduleResults from "./fixtures/module-results.json";

const chart = (moduleResults as any).india;

// jsdom does not lay out tabs; model a horizontally scrollable 50px-per-tab bar.
function mockTabLayout(initialWidth = 340) {
  let width = initialWidth;
  let resize: (() => void) | undefined;
  vi.stubGlobal("ResizeObserver", class {
    constructor(private callback: () => void) {}
    observe(target: Element) {
      if (target.classList.contains("info-deck-tab-bar")) resize = this.callback;
    }
    unobserve() {}
    disconnect() {}
  });
  const rect = (left: number, right: number) => ({
    left, right, width: right - left, top: 0, bottom: 40, height: 40, x: left, y: 0, toJSON() {},
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const bar = this.closest<HTMLElement>(".info-deck-tab-bar");
    if (this.classList.contains("info-deck-tab-bar")) return rect(0, width);
    if (this.getAttribute("role") === "tablist" && bar) {
      return rect(0, width - (bar.querySelector('[aria-label="更多印占分析页"]') ? 40 : 0));
    }
    const viewport = this.closest<HTMLElement>('[role="tablist"][aria-label="印占分析页"]');
    if (this.getAttribute("role") === "tab" && viewport) {
      const index = Array.from(viewport.querySelectorAll('[role="tab"]')).indexOf(this);
      const left = index * 50 - viewport.scrollLeft;
      return rect(left, left + 50);
    }
    return rect(0, 0);
  });
  return {
    resizeTo(next: number) { width = next; act(() => resize?.()); },
    remeasure() { act(() => resize?.()); },
  };
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("印占分析页的溢出菜单", () => {
  it("只列出未完整显示的页签，选择后显示真实内容并定位到页签", () => {
    const layout = mockTabLayout();
    render(<VedicDashaDeck chartObj={chart} />);
    layout.remeasure();

    fireEvent.click(screen.getByRole("button", { name: "更多印占分析页" }));
    const menu = screen.getByRole("menu", { name: "更多印占分析页" });
    expect(within(menu).queryByRole("menuitem", { name: "分盘" })).toBeNull();
    expect(within(menu).getByRole("menuitem", { name: "Yoga" })).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: "纳迪" })).toBeInTheDocument();
    fireEvent.click(within(menu).getByRole("menuitem", { name: "化解" }));

    const tab = screen.getByRole("tab", { name: "化解", selected: true });
    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveTextContent("Remedies · 弱曜化解");
    expect(tab).toHaveAttribute("aria-controls", panel.id);
    expect(panel).toHaveAttribute("aria-labelledby", tab.id);
    expect(screen.getByRole("tablist", { name: "印占分析页" }).scrollLeft).toBeGreaterThan(0);
    expect(screen.queryByRole("menu")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "更多印占分析页" }));
    expect(within(screen.getByRole("menu")).getByRole("menuitem", { name: "分盘" })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("随流派和宽度变化更新溢出项，全部可见时隐藏按钮", () => {
    const layout = mockTabLayout();
    const { rerender } = render(<VedicDashaDeck chartObj={chart} chartParams={{ indiaSchool: "kp" }} />);
    layout.remeasure();
    fireEvent.click(screen.getByRole("button", { name: "更多印占分析页" }));
    const menu = screen.getByRole("menu", { name: "更多印占分析页" });
    expect(within(menu).getByRole("menuitem", { name: "校时" })).toBeInTheDocument();
    expect(within(menu).queryByRole("menuitem", { name: "纳迪" })).toBeNull();
    layout.resizeTo(600);
    expect(screen.queryByRole("button", { name: "更多印占分析页" })).toBeNull();
    layout.resizeTo(340);
    expect(screen.getByRole("button", { name: "更多印占分析页" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).toBeNull();
    layout.resizeTo(600);
    rerender(<VedicDashaDeck chartObj={chart} chartParams={{ indiaSchool: "nadi" }} />);
    expect(screen.getByRole("tab", { name: "纳迪", selected: true })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "更多印占分析页" })).toBeNull();
  });
});
