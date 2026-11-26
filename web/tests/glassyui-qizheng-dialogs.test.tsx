import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QiZhengStudio } from "../src/renderers/qizheng/QiZhengStudio";
import { QiZhengSettingsSidebar } from "../src/renderers/qizheng/QiZhengSettingsSidebar";

afterEach(cleanup);
const chart = {kind: "qizhengkin", params: {}};
const escape = () => fireEvent.keyDown(document.activeElement!, {key: "Escape"});

describe("果老七政玻璃窗口", () => {
  it("快捷窗口有独立焦点，可用 Escape 和背景关闭", async () => {
    render(<QiZhengStudio chart={chart} result={{}} />);
    const trigger = screen.getByRole("button", {name: "格局档位"});
    trigger.focus(); fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", {name: "Moira 格局速查研学"});
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    expect(within(dialog).getByText("政余格局")).toBeInTheDocument();
    expect(document.body.style.overflow).toBe("hidden");
    escape(); await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus(); expect(document.body.style.overflow).not.toBe("hidden");
    fireEvent.click(trigger); await screen.findByRole("dialog", {name: "Moira 格局速查研学"});
    fireEvent.click(screen.getByTestId("technique-glass-backdrop"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("神煞筛选保留勾选和恢复全选，关闭后返回入口", async () => {
    const changed = vi.fn();
    function Fixture() {
      const [display, setDisplay] = useState<Record<string, any>>({});
      return <QiZhengSettingsSidebar fields={{}} display={display} onFieldsChange={() => {}} onDisplayChange={patch => {changed(patch); setDisplay(old => ({...old, ...patch}));}} />;
    }
    render(<Fixture />);
    const trigger = screen.getByRole("button", {name: /神煞与容许度筛选/}); trigger.focus(); fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", {name: "盘面显示与神煞筛选"});
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    const checkbox = within(within(dialog).getByRole("group", {name: "本命神煞"})).getByRole("checkbox", {name: "劫杀"});
    expect(checkbox).toBeChecked(); fireEvent.click(checkbox); expect(changed).toHaveBeenLastCalledWith({hiddenGodsBirth: ["劫杀"]});
    fireEvent.click(within(dialog).getByRole("button", {name: "恢复全选"}));
    expect(changed).toHaveBeenLastCalledWith({hiddenGodsBirth: [], hiddenGodsTransit: []}); expect(checkbox).toBeChecked();
    fireEvent.click(within(dialog).getByRole("button", {name: "完成"}));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument()); expect(trigger).toHaveFocus();
  });

  it("资料速查在一个窗口内提供七类立成表并支持键盘切换", async () => {
    render(<QiZhengStudio chart={chart} result={{}} />);
    const trigger = screen.getByRole("button", { name: "七政四余 · 资料速查" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: /七政四余 · 资料速查/ });
    const scope = within(dialog);
    const tab = scope.getByRole("tab", { name: "二十八宿", selected: true });
    expect(within(scope.getByRole("tabpanel", { name: "二十八宿" })).getAllByRole("row")).toHaveLength(29);
    tab.focus();
    fireEvent.keyDown(tab, { key: "ArrowRight" });
    const palaceTab = scope.getByRole("tab", { name: "十二宫" });
    await waitFor(() => expect(palaceTab).toHaveFocus());
    fireEvent.click(palaceTab);
    expect(within(scope.getByRole("tabpanel", { name: "十二宫" })).getAllByRole("row")).toHaveLength(13);
    for (const [title, rows] of [["庙旺", 8], ["化曜", 22], ["四余", 5], ["洞微大限", 13], ["流派对照", 5]] as const) {
      fireEvent.click(scope.getByRole("tab", { name: title }));
      expect(within(scope.getByRole("tabpanel", { name: title })).getAllByRole("row")).toHaveLength(rows);
    }
    escape();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("移动设置中的嵌套筛选分层关闭并保持背景锁定", async () => {
    function Fixture() {
      const [open, setOpen] = useState(false);
      return <><button onClick={() => setOpen(true)}>打开七政设置</button><QiZhengStudio chart={chart} result={{}} showMobileDrawer={open} setShowMobileDrawer={setOpen}/></>;
    }
    render(<Fixture />);
    const trigger = screen.getByRole("button", {name: "打开七政设置"}); trigger.focus(); fireEvent.click(trigger);
    const drawer = await screen.findByRole("dialog", {name: "七政设置"});
    const filterTrigger = within(drawer).getByRole("button", {name: /神煞与容许度筛选/});
    filterTrigger.focus(); fireEvent.click(filterTrigger);
    const filter = await screen.findByRole("dialog", {name: "盘面显示与神煞筛选"});
    await waitFor(() => expect(filter.contains(document.activeElement)).toBe(true));
    escape(); await waitFor(() => expect(screen.queryByRole("dialog", {name: "盘面显示与神煞筛选"})).not.toBeInTheDocument());
    expect(filterTrigger).toHaveFocus(); expect(document.body.style.overflow).toBe("hidden");
    escape(); await waitFor(() => expect(screen.queryByRole("dialog", {name: "七政设置"})).not.toBeInTheDocument());
    expect(trigger).toHaveFocus(); expect(document.body.style.overflow).not.toBe("hidden");
  });
});
