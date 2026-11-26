import React, { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { DeckTabBar } from "../src/renderers/deck/DeckTabBar";

const tabs = [
  { key: "info", label: "信息" }, { key: "aspects", label: "相位" },
  { key: "planets", label: "行星" }, { key: "egypt", label: "埃及" },
];

function Example() {
  const [tab, setTab] = useState("info");
  return <><DeckTabBar items={tabs} value={tab} onSelect={setTab} /><p>当前：{tab}</p></>;
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("窄栏通过更多菜单访问隐藏页签，选择后滚动至当前页签", () => {
  let width = 100;
  let resized: (() => void) | undefined;
  vi.stubGlobal("ResizeObserver", class {
    constructor(private callback: () => void) {}
    observe(target: Element) { if (target.classList.contains("info-deck-tab-bar")) resized = this.callback; }
    disconnect() {}
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const viewport = this.closest<HTMLElement>('[role="tablist"]');
    if (this.getAttribute("role") === "tablist") return { left: 0, right: width, width, top: 0, bottom: 40, height: 40, x: 0, y: 0, toJSON() {} };
    if (this.getAttribute("role") === "tab" && viewport) {
      const index = Array.from(viewport.querySelectorAll('[role="tab"]')).indexOf(this);
      const left = index * 50 - viewport.scrollLeft;
      return { left, right: left + 50, width: 50, top: 0, bottom: 40, height: 40, x: left, y: 0, toJSON() {} };
    }
    return { left: 0, right: 0, width: 0, top: 0, bottom: 0, height: 0, x: 0, y: 0, toJSON() {} };
  });
  render(<Example />);
  fireEvent.click(screen.getByRole("button", { name: "更多信息页签" }));
  const menu = screen.getByRole("menu", { name: "更多信息页签" });
  expect(within(menu).getByRole("menuitem", { name: "埃及" })).toBeInTheDocument();
  expect(within(menu).queryByRole("menuitem", { name: "信息" })).toBeNull();
  within(menu).getByRole("menuitem", { name: "行星" }).focus();
  fireEvent.keyDown(menu, { key: "ArrowDown" });
  expect(within(menu).getByRole("menuitem", { name: "埃及" })).toHaveFocus();
  fireEvent.click(within(menu).getByRole("menuitem", { name: "埃及" }));
  expect(screen.getByText("当前：egypt")).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "埃及" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("tablist", { name: "星盘参数分栏" }).scrollLeft).toBe(100);
  width = 75;
  act(() => resized?.());
  expect(screen.getByRole("tablist", { name: "星盘参数分栏" }).scrollLeft).toBe(125);
  width = 250;
  act(() => resized?.());
  expect(screen.queryByRole("button", { name: "更多信息页签" })).toBeNull();
});
