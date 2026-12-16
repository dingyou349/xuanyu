import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SlideDrawer } from "../src/components/ui/adaptive-dialog";

vi.mock("../src/hooks/useDesktopLayout", () => ({ useDesktopLayout: () => true }));

describe("桌面抽屉", () => {
  it("保留显示标题，并使用显式标签命名对话框", () => {
    const onClose = vi.fn();
    render(<SlideDrawer open title="命盘设置" aria-label="命盘设置抽屉" onClose={onClose}>设置内容</SlideDrawer>);
    expect(screen.getByRole("dialog", { name: "命盘设置抽屉" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "命盘设置" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关闭抽屉" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("没有显式标签时使用可见标题命名对话框", () => {
    render(<SlideDrawer open title="排盘选项">选项内容</SlideDrawer>);
    expect(screen.getByRole("dialog", { name: "排盘选项" })).toBeInTheDocument();
  });
});
