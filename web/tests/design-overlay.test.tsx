import { render, screen, fireEvent } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { XQSheet as Sheet, XQModal as Dialog, XQDrawer } from "../src/components/xq-ui";

afterEach(() => vi.unstubAllGlobals());

describe("overlays", () => {
  it("打开中的抽屉跨越桌面断点不丢失未提交字段", () => {
    let desktop = false;
    vi.stubGlobal("matchMedia", (query: string) => ({
      get matches() { return query.includes("1024") && desktop; }, media: query,
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(),
    }));
    render(<XQDrawer open title="参数"><input aria-label="未提交参数" defaultValue="初始值" /></XQDrawer>);
    fireEvent.change(screen.getByRole("textbox", {name:"未提交参数"}), {target:{value:"保留的草稿"}});
    desktop = true;
    fireEvent(window, new Event("resize"));
    expect(screen.getByRole("textbox", {name:"未提交参数"})).toHaveValue("保留的草稿");
  });
  it("Sheet closes on backdrop and Escape", () => {
    const onClose = vi.fn();
    render(<Sheet open title="更多" onClose={onClose}>内容</Sheet>);
    fireEvent.click(screen.getByTestId("xy-sheet-backdrop"));
    expect(onClose).toHaveBeenCalledOnce();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
  it("Dialog renders a dialog role", () => {
    render(<Dialog open title="保存命盘" onClose={() => {}}>内容</Dialog>);
    expect(screen.getByRole("dialog", { name: "保存命盘" })).toBeTruthy();
  });
  it("桌面保留挂载的普通对话框关闭时仍立即隐藏并保留草稿", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const modal = (open: boolean) => <Dialog open={open} keepMounted title="桌面设置" onClose={() => {}}>
      <input aria-label="桌面草稿" defaultValue="初始" />
    </Dialog>;
    const view = render(modal(true));
    const popup = screen.getByRole("dialog", { name: "桌面设置" });
    const overlay = popup.closest<HTMLElement>(".xy-overlay")!;
    const draft = screen.getByRole("textbox", { name: "桌面草稿" });
    fireEvent.change(draft, { target: { value: "未提交" } });
    view.rerender(modal(false));
    expect(overlay).not.toBeVisible();
    expect(draft).toBeInTheDocument();
    view.rerender(modal(true));
    expect(screen.getByRole("textbox", { name: "桌面草稿" })).toBe(draft);
    expect(draft).toHaveValue("未提交");
  });
});
