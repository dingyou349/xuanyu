import React, { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ModuleSelector } from "../src/components/moduleForm/ModuleSelector";
import { TechniqueSecondaryModal } from "../src/components/moduleForm/TechniqueSecondaryModal";
import { baseModules } from "../src/components/moduleForm/moduleConstants";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/moduleForm/completeModuleDirectory";

function isPageLocked() {
  return [document.documentElement, document.body].some(node =>
    /hidden|clip/.test(window.getComputedStyle(node).overflowY || node.style.overflow));
}

describe("module selection semantics", () => {
  it("navigates fallback module choices and retains repeat-selection callbacks", async () => {
    const onChange = vi.fn();
    function Example() {
      const [kind, setKind] = useState("astrology");
      return <ModuleSelector modules={baseModules} kind={kind} onChange={next => { onChange(next); setKind(next); }} />;
    }
    render(<Example />);
    const group = screen.getByRole("radiogroup", { name: "排盘类别" });
    const first = within(group).getByRole("radio", { name: baseModules[0].label });
    const second = within(group).getByRole("radio", { name: baseModules[1].label });
    expect(first).toBeChecked();
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    await waitFor(() => { expect(second).toHaveFocus(); expect(second).toBeChecked(); });
    expect(onChange).toHaveBeenCalledWith(baseModules[1].kind);
    fireEvent.click(second);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("navigates realm filters, preserves search reset and selects a real technique", async () => {
    const onSelectModule = vi.fn();
    render(<TechniqueSecondaryModal isOpen onClose={vi.fn()} modules={COMPLETE_MODULE_DIRECTORY}
      kind="astrology" onSelectModule={onSelectModule} onOpenCelebrity={vi.fn()} />);
    const dialog = screen.getByRole("dialog", { name: "排盘门派与全部技法选择" });
    const realmGroup = within(dialog).getByRole("radiogroup", { name: "玄学主境界" });
    const fate = within(realmGroup).getByRole("radio", { name: /天命与推运/ });
    const numbers = within(realmGroup).getByRole("radio", { name: /皇极与数算/ });
    const search = within(dialog).getByRole("searchbox", { name: "搜索术数排盘技法" });
    fireEvent.change(search, { target: { value: "占星" } });
    fireEvent.click(fate);
    expect(search).toHaveValue("");
    fate.focus();
    fireEvent.keyDown(fate, { key: "ArrowRight" });
    await waitFor(() => { expect(numbers).toHaveFocus(); expect(numbers).toBeChecked(); });
    expect(within(dialog).getByRole("radiogroup", { name: "专业流派分类" })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: /铁板神数/ }));
    expect(onSelectModule).toHaveBeenCalledWith("tieban");
  });

  it("opens the technique dialog, dismisses the nested celebrity dialog first and restores focus", async () => {
    render(<ModuleSelector modules={COMPLETE_MODULE_DIRECTORY} kind="astrology" onChange={vi.fn()} />);
    const opener = screen.getByRole("button", { name: /^全部技法/ });
    opener.focus();
    expect(opener).toHaveFocus();
    fireEvent.click(opener);
    const dialog = await screen.findByRole("dialog", { name: "排盘门派与全部技法选择" });
    const search = within(dialog).getByRole("searchbox", { name: "搜索术数排盘技法" });
    await waitFor(() => expect(search).toHaveFocus());
    await waitFor(() => expect(isPageLocked()).toBe(true));
    const nestedOpener = within(dialog).getByRole("button", { name: /先贤案卷/ });
    nestedOpener.focus();
    fireEvent.click(nestedOpener);
    const celebrity = await screen.findByRole("dialog", { name: "先贤案例档案库" });
    expect(celebrity).toBeVisible();
    fireEvent.keyDown(document.activeElement || celebrity, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "先贤案例档案库" })).toBeNull());
    expect(screen.getByRole("dialog", { name: "排盘门派与全部技法选择" })).toBeVisible();
    expect(isPageLocked()).toBe(true);
    await waitFor(() => expect(nestedOpener).toHaveFocus());
    fireEvent.keyDown(nestedOpener, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "排盘门派与全部技法选择" })).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());
    await waitFor(() => expect(isPageLocked()).toBe(false));
  });

  it.each([/^全部技法/, /^当前技法：/, /^深度搜索与学派详情/])(
    "restores focus to the actual technique opener %s after closing without its child", async (name) => {
    render(<ModuleSelector modules={COMPLETE_MODULE_DIRECTORY} kind="astrology" onChange={vi.fn()} />);
    const opener = screen.getByRole("button", { name });
    opener.focus();
    expect(opener).toHaveFocus();
    fireEvent.click(opener);
    const dialog = await screen.findByRole("dialog", { name: "排盘门派与全部技法选择" });
    const search = within(dialog).getByRole("searchbox", { name: "搜索术数排盘技法" });
    await waitFor(() => expect(search).toHaveFocus());
    fireEvent.keyDown(search, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "排盘门派与全部技法选择" })).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it("keeps shortcut edits as a draft on cancel, saves them on request and restores focus", async () => {
    const save = vi.fn();
    const modules = COMPLETE_MODULE_DIRECTORY.filter(module => ["astrology", "bazi", "ziwei", "qimen"].includes(module.kind));
    render(<ModuleSelector modules={modules} kind="astrology" onChange={vi.fn()} customShortcuts={["astrology"]}
      onSaveCustomShortcuts={save} />);
    const opener = screen.getByRole("button", { name: "自定义常用门派" });
    opener.focus();
    fireEvent.click(opener);
    let dialog = await screen.findByRole("dialog", { name: "自定义常用门派快捷栏" });
    const bazi = modules.find(module => module.kind === "bazi")!;
    fireEvent.click(within(dialog).getByRole("checkbox", { name: bazi.label }));
    fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "自定义常用门派快捷栏" })).toBeNull());
    expect(save).not.toHaveBeenCalled();
    await waitFor(() => expect(opener).toHaveFocus());
    fireEvent.click(opener);
    dialog = await screen.findByRole("dialog", { name: "自定义常用门派快捷栏" });
    const baziChoice = within(dialog).getByRole("checkbox", { name: bazi.label });
    expect(baziChoice).not.toBeChecked();
    fireEvent.click(baziChoice);
    fireEvent.click(within(dialog).getByRole("button", { name: "完成保存" }));
    expect(save).toHaveBeenCalledWith(["astrology", "bazi"]);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "自定义常用门派快捷栏" })).toBeNull());
  });

  it("filters and returns a selected celebrity to the existing callback", async () => {
    const onSelect = vi.fn();
    render(<ModuleSelector modules={COMPLETE_MODULE_DIRECTORY} kind="astrology" onChange={vi.fn()} onSelectCelebrity={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: "先贤案卷" }));
    const dialog = await screen.findByRole("dialog", { name: "先贤案例档案库" });
    const categories = within(dialog).getByRole("radiogroup", { name: "名人类别" });
    const all = within(categories).getByRole("radio", { name: "全部" });
    all.focus();
    fireEvent.keyDown(all, { key: "ArrowRight" });
    await waitFor(() => expect(within(categories).getByRole("radio", { name: "科学" })).toBeChecked());
    fireEvent.change(within(dialog).getByRole("searchbox", { name: "检索名人" }), { target: { value: "爱因斯坦" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /载入此盘排盘/ }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "einstein" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "先贤案例档案库" })).toBeNull());
  });
});
