import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MobileTechniquesPage } from "../src/MobileTechniquesPage";
import type { ModuleDefinition } from "../src/types";

const modules: ModuleDefinition[] = [
  { kind: "astrology", label: "占星", group: "命", description: "西方本命", coverage: "complete-core", optionFields: [] },
  { kind: "bazi", label: "八字", group: "命", description: "东方命理", coverage: "complete-core", optionFields: [] },
  { kind: "qimen", label: "奇门", group: "卜", description: "九宫", coverage: "complete-core", optionFields: [] },
  { kind: "shaozi", label: "邵子", group: "数", description: "秘数", coverage: "complete-core", optionFields: [] },
  { kind: "fenzhi", label: "分至", group: "时", description: "节气", coverage: "complete-core", optionFields: [] },
];

function mountPage() {
  const onSelectTarget = vi.fn();
  render(<MobileTechniquesPage modules={modules} kind="astrology" onSelectTechnique={vi.fn()} onSelectTarget={onSelectTarget} />);
  return onSelectTarget;
}

describe("术数境界分类", () => {
  it("默认展示所有章节，方向键可移动焦点并支持严格分类筛选", () => {
    mountPage();
    const nav = screen.getByRole("navigation", { name: "术数境界分类" });
    const buttons = within(nav).getAllByRole("button");
    expect(buttons).toHaveLength(4);
    expect(within(nav).getByRole("button", { current: "location" })).toBe(buttons[0]);
    const sections = buttons.map(button => document.getElementById(button.getAttribute("aria-controls")!));
    expect(sections.every(section => section && !section.hidden)).toBe(true);
    expect(new Set(sections).size).toBe(buttons.length);
    buttons[0].focus();
    for (const [key, index] of [["ArrowRight", 1], ["ArrowDown", 2], ["ArrowUp", 1], ["ArrowLeft", 0], ["End", 3], ["Home", 0], ["ArrowLeft", 3]] as const) {
      fireEvent.keyDown(document.activeElement!, { key });
      expect(buttons[index]).toHaveFocus();
      expect(buttons[0]).toHaveAttribute("aria-current", "location");
    }
    fireEvent.click(buttons[3]);
    expect(buttons[3]).toHaveAttribute("aria-current", "location");
    expect(screen.getByRole("heading", { name: "工具工作台" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "命盘与推运" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "易与三式" })).toBeNull();
    fireEvent.click(buttons[0]);
    expect(screen.getByRole("heading", { name: "技法库" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "八字" })).toBeVisible();
    expect(screen.getByRole("button", { name: "遁甲" })).toBeVisible();
  });

  it("搜索覆盖全部章节，无结果的章节为零且不可选中，并自动回退到全部以免隐藏命中项", () => {
    mountPage();
    const nav = within(screen.getByRole("navigation", { name: "术数境界分类" }));
    expect(screen.queryByRole("button", { name: "编辑快捷" })).toBeNull();
    fireEvent.click(nav.getByRole("button", { name: /命盘与推运/ }));
    const search = screen.getByRole("searchbox", { name: "搜索排盘技法" });
    fireEvent.change(search, { target: { value: "法奇门" } });
    expect(nav.getByRole("button", { name: "命盘与推运 0" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "遁甲" })).toBeVisible();
    fireEvent.click(nav.getByRole("button", { name: /易与三式/ }));
    expect(nav.getByRole("button", { name: /易与三式/ })).toHaveAttribute("aria-current", "location");
    fireEvent.click(nav.getByRole("button", { name: /全部/ }));
    expect(search).toHaveValue("法奇门");
    fireEvent.click(screen.getByRole("button", { name: "清空搜索" }));
    expect(search).toHaveFocus();
    expect(screen.getByRole("button", { name: "八字" })).toBeVisible();
  });

  it("小六壬和皇极轨策分别从其他易卜进入工作台", () => {
    const onSelectTarget = mountPage();
    expect(screen.queryByRole("button", { name: /联合速算/ })).toBeNull();
    const subtabs = within(screen.getByRole("group", { name: "其他易卜子技法" }));
    const expandBtn = subtabs.queryByRole("button", { name: /其余 \d+ 项/ });
    if (expandBtn) fireEvent.click(expandBtn);
    fireEvent.click(subtabs.getByRole("button", { name: /^小六壬$/ }));
    fireEvent.click(subtabs.getByRole("button", { name: /^皇极轨策$/ }));
    expect(onSelectTarget.mock.calls).toEqual([["cnyibu", "xiaoliuren"], ["cnyibu", "guice"]]);
  });

  it("无结果时清空搜索并回到输入框", () => {
    mountPage();
    const search = screen.getByRole("searchbox", { name: "搜索排盘技法" });
    fireEvent.change(search, { target: { value: "不存在的测试技法" } });

    fireEvent.click(screen.getByRole("button", { name: "清除筛选" }));
    expect(search).toHaveValue("");
    expect(search).toHaveFocus();
    expect(screen.getByRole("button", { name: /全部/, current: "location" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "遁甲" })).toBeVisible();
  });
});


it("桌面与手机统一使用横向分类筛选栏，切换视口时保留章节 DOM", () => {
  let desktop = true;
  vi.stubGlobal("matchMedia", () => ({
    get matches() { return desktop; },
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  try {
    mountPage();
    const list = screen.getByRole("navigation", { name: "术数境界分类" });
    const heading = screen.getByRole("heading", { name: "命盘与推运" });
    expect(list).toHaveAttribute("data-orientation", "horizontal");
    desktop = false;
    fireEvent(window, new Event("resize"));
    expect(list).toHaveAttribute("data-orientation", "horizontal");
    expect(screen.getByRole("heading", { name: "命盘与推运" })).toBe(heading);
  } finally {
    vi.unstubAllGlobals();
  }
});
