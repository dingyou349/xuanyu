import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AstroEgyptDecanPanel } from "../src/renderers/astroEgypt/AstroEgyptDecanPanel";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("参考布局的埃及子页可通过更多菜单选择，输入在切换后保留", () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const viewport = this.closest<HTMLElement>('[role="tablist"][aria-label="埃及页签"]');
    if (this === viewport) return { left: 0, right: 150, width: 150, top: 0, bottom: 40, height: 40, x: 0, y: 0, toJSON() {} };
    if (this.getAttribute("role") === "tab" && viewport) {
      const index = Array.from(viewport.querySelectorAll('[role="tab"]')).indexOf(this);
      const left = index * 50 - viewport.scrollLeft;
      return { left, right: left + 50, width: 50, top: 0, bottom: 40, height: 40, x: left, y: 0, toJSON() {} };
    }
    return { left: 0, right: 0, width: 0, top: 0, bottom: 0, height: 0, x: 0, y: 0, toJSON() {} };
  });
  render(<AstroEgyptDecanPanel chartData={{}} referenceLayout />);
  fireEvent.click(screen.getByRole("button", { name: "更多埃及页签" }));
  fireEvent.click(within(screen.getByRole("menu", { name: "更多埃及页签" })).getByRole("menuitem", { name: "数字占" }));
  expect(screen.getByRole("tab", { name: "数字占" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("tab", { name: "数字占" })).toHaveAttribute("aria-controls", screen.getByRole("tabpanel").id);
  fireEvent.change(screen.getByLabelText("希腊名字"), { target: { value: "αβ" } });
  fireEvent.click(screen.getByRole("button", { name: "更多埃及页签" }));
  fireEvent.click(within(screen.getByRole("menu", { name: "更多埃及页签" })).getByRole("menuitem", { name: "旬名录" }));
  fireEvent.click(screen.getByRole("button", { name: "更多埃及页签" }));
  fireEvent.click(within(screen.getByRole("menu", { name: "更多埃及页签" })).getByRole("menuitem", { name: "数字占" }));
  expect(screen.getByLabelText("希腊名字")).toHaveValue("αβ");
});
