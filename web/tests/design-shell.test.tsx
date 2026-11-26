import { render, screen, fireEvent } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BottomTabBar } from "../src/shell/BottomTabBar";
import { MoreSheet } from "../src/shell/MoreSheet";
import { Sidebar } from "../src/shell/Sidebar";

afterEach(() => {
  vi.useRealTimers();
});

const LONG_PRESS_MS = 420;

describe("shell", () => {
  it("opens the technique directory from the desktop sidebar while reading a chart", () => {
    const onNavigate = vi.fn();
    render(<Sidebar page="chart" onNavigate={onNavigate} />);
    const directory = screen.getByRole("button", { name: "万象" });
    expect(directory).toHaveAttribute("aria-current", "page");
    fireEvent.click(directory);
    expect(onNavigate).toHaveBeenCalledWith("techniques");
  });

  it("renders five root destinations with center AI orb and opens destinations", () => {
    const onNavigate = vi.fn();
    render(<BottomTabBar active="home" onNavigate={onNavigate} onMore={() => {}} />);
    expect(screen.getAllByRole("button")).toHaveLength(5);
    expect(screen.getByRole("button", { name: "观象" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("button", { name: "万象" }));
    expect(onNavigate).toHaveBeenCalledWith("techniques");
    fireEvent.click(screen.getByRole("button", { name: "问策" }));
    expect(onNavigate).toHaveBeenCalledWith("ai");
    fireEvent.click(screen.getByRole("button", { name: "历典" }));
    expect(onNavigate).toHaveBeenCalledWith("lidian");
  });

  it("keeps a single decorative marker in each primary rail as the current page changes", () => {
    for (const [before, after] of [
      [<BottomTabBar active="home" onNavigate={vi.fn()} />, <BottomTabBar active="technique" onNavigate={vi.fn()} />],
      [<Sidebar page="home" onNavigate={vi.fn()} />, <Sidebar page="techniques" onNavigate={vi.fn()} />],
    ]) {
      const view = render(before);
      const rail = screen.getByRole("navigation", { name: "主导航" });
      const marker = rail.querySelector("[data-primary-nav-indicator]");
      expect(marker).toHaveAttribute("aria-hidden", "true");
      view.rerender(after);
      expect(rail.querySelectorAll("[data-primary-nav-indicator]")).toHaveLength(1);
      expect(rail.querySelector("[data-primary-nav-indicator]")).toBe(marker);
      expect(screen.getByRole("button", { name: "万象" })).toHaveAttribute("aria-current", "page");
      view.unmount();
    }
  });

  it("MoreSheet lists content pages", () => {
    const onNavigate = vi.fn();
    render(<MoreSheet open onClose={() => {}} onNavigate={onNavigate} />);
    fireEvent.click(screen.getByRole("button", { name: /名人星盘数据库/ }));
    expect(onNavigate).toHaveBeenCalledWith("astrodata");
  });

  it("MoreSheet closes before navigating", () => {
    const onNavigate = vi.fn();
    const onClose = vi.fn();
    render(<MoreSheet open onClose={onClose} onNavigate={onNavigate} />);
    fireEvent.click(screen.getByRole("button", { name: /中国玄学史/ }));
    expect(onNavigate).toHaveBeenCalledWith("xuanshi");
    expect(onClose).toHaveBeenCalled();
  });

  it("cancels the center long-press when the bar unmounts mid-press", () => {
    vi.useFakeTimers();
    const onNavigate = vi.fn();
    const onQuickAskAi = vi.fn();
    const view = render(
      <BottomTabBar active="home" onNavigate={onNavigate} onQuickAskAi={onQuickAskAi} />,
    );
    fireEvent.pointerDown(screen.getByRole("button", { name: "问策" }), { button: 0, pointerType: "touch" });
    view.unmount();
    vi.advanceTimersByTime(LONG_PRESS_MS + 100);
    expect(onQuickAskAi).not.toHaveBeenCalled();
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("fires quick ask after a full long-press and the follow-up click does not navigate", () => {
    vi.useFakeTimers();
    const onNavigate = vi.fn();
    const onQuickAskAi = vi.fn();
    render(<BottomTabBar active="home" onNavigate={onNavigate} onQuickAskAi={onQuickAskAi} />);
    const orb = screen.getByRole("button", { name: "问策" });
    fireEvent.pointerDown(orb, { button: 0, pointerType: "touch" });
    vi.advanceTimersByTime(LONG_PRESS_MS + 10);
    expect(onQuickAskAi).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(orb, { button: 0, pointerType: "touch" });
    fireEvent.click(orb);
    expect(onQuickAskAi).toHaveBeenCalledTimes(1);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("only arms the long-press for the primary pointer and cancels on leave or context menu", () => {
    vi.useFakeTimers();
    const onNavigate = vi.fn();
    const onQuickAskAi = vi.fn();
    render(<BottomTabBar active="home" onNavigate={onNavigate} onQuickAskAi={onQuickAskAi} />);
    const orb = screen.getByRole("button", { name: "问策" });

    // 桌面右键不进入长按。
    fireEvent.pointerDown(orb, { button: 2, pointerType: "mouse" });
    vi.advanceTimersByTime(LONG_PRESS_MS + 10);
    expect(onQuickAskAi).not.toHaveBeenCalled();

    // 指针移出即撤销待发定时器。
    fireEvent.pointerDown(orb, { button: 0, pointerType: "touch" });
    fireEvent.pointerLeave(orb);
    vi.advanceTimersByTime(LONG_PRESS_MS + 10);
    expect(onQuickAskAi).not.toHaveBeenCalled();

    // 长按/右键唤出的上下文菜单同样撤销定时器。
    fireEvent.pointerDown(orb, { button: 0, pointerType: "touch" });
    fireEvent.contextMenu(orb);
    vi.advanceTimersByTime(LONG_PRESS_MS + 10);
    expect(onQuickAskAi).not.toHaveBeenCalled();
    expect(onNavigate).not.toHaveBeenCalled();
  });
});
