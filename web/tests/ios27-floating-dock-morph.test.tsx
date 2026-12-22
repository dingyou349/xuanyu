import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FloatingIosTabBar } from "../src/shell/FloatingIosTabBar";

function createScrollHost() {
  const host = document.createElement("main");
  host.id = "xy-main";
  let top = 0;
  Object.defineProperty(host, "scrollTop", {
    configurable: true,
    get: () => top,
    set: (v: number) => {
      top = v;
    },
  });
  Object.defineProperty(host, "scrollHeight", {
    configurable: true,
    value: 2400,
  });
  Object.defineProperty(host, "clientHeight", {
    configurable: true,
    value: 800,
  });
  const scrollToMock = vi.fn((arg1?: ScrollToOptions | number, arg2?: number) => {
    if (typeof arg1 === "number") {
      if (typeof arg2 === "number") top = arg2;
    } else if (typeof arg1?.top === "number") {
      top = arg1.top;
    }
  });
  host.scrollTo = scrollToMock as unknown as typeof host.scrollTo;
  document.body.appendChild(host);
  return {
    host,
    scrollToPos(y: number) {
      top = y;
      host.dispatchEvent(new Event("scroll", { bubbles: false }));
    },
  };
}

describe("iOS 27 Floating Liquid Dock Morph", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  it("morphs smoothly into a single active pill on scroll down, expands on tap without scrolling top, and expands on scroll up", () => {
    const { host, scrollToPos } = createScrollHost();
    const onNavigate = vi.fn();
    const onOpenSearch = vi.fn();

    const { container } = render(
      <FloatingIosTabBar page="dianji" onNavigate={onNavigate} onOpenSearch={onOpenSearch} />,
    );

    const wrap = container.querySelector<HTMLElement>(".xy-ios-dock-wrap");
    const shell = container.querySelector<HTMLElement>(".xy-ios-dock-shell");
    const lens = container.querySelector<HTMLElement>(".xy-ios-dock-lens");
    expect(wrap).toBeTruthy();
    expect(shell).toBeTruthy();
    expect(lens).toBeTruthy();
    expect(wrap?.classList.contains("is-minimized")).toBe(false);

    const dianjiBtn = screen.getByRole("button", { name: "典籍" });
    const homeBtn = screen.getByRole("button", { name: "问策" });
    expect(dianjiBtn).toHaveAttribute("aria-current", "page");
    expect(dianjiBtn).toHaveAttribute("aria-expanded", "true");
    expect(homeBtn).toHaveAttribute("tabindex", "0");

    // 模拟真实用户滑动意图 + 向下滚动触发最小化收拢
    act(() => {
      window.dispatchEvent(new Event("wheel"));
      scrollToPos(0);
      scrollToPos(40);
      scrollToPos(120);
      scrollToPos(200);
    });

    expect(wrap?.classList.contains("is-minimized")).toBe(true);
    expect(dianjiBtn).toHaveAttribute("aria-expanded", "false");
    expect(homeBtn).toHaveAttribute("aria-hidden", "true");
    expect(homeBtn).toHaveAttribute("tabindex", "-1");

    // 最小化态轻点激活胶囊：仅平滑展开，不触发切页也不强行回顶
    fireEvent.click(dianjiBtn);
    expect(wrap?.classList.contains("is-minimized")).toBe(false);
    expect(dianjiBtn).toHaveAttribute("aria-expanded", "true");
    expect(onNavigate).not.toHaveBeenCalled();
    expect(host.scrollTo).not.toHaveBeenCalled();

    // 展开态再次轻点当前页胶囊：滚回顶部
    fireEvent.click(dianjiBtn);
    expect(host.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: expect.any(String) });

    // 搜索球独立工作
    fireEvent.click(screen.getByTestId("ios-floating-search"));
    expect(onOpenSearch).toHaveBeenCalledTimes(1);
  });

  it("expands back automatically on upward scroll after minimizing on a 3-character tab", () => {
    const { scrollToPos } = createScrollHost();
    const { container } = render(
      <FloatingIosTabBar page="xuanshi" onNavigate={vi.fn()} onOpenSearch={vi.fn()} />,
    );

    const wrap = container.querySelector<HTMLElement>(".xy-ios-dock-wrap");
    const xuanshiBtn = screen.getByRole("button", { name: "玄学史" });
    expect(xuanshiBtn).toHaveAttribute("aria-current", "page");

    act(() => {
      window.dispatchEvent(new Event("touchmove"));
      scrollToPos(0);
      scrollToPos(80);
      scrollToPos(220);
    });
    expect(wrap?.classList.contains("is-minimized")).toBe(true);

    act(() => {
      scrollToPos(160);
    });
    expect(wrap?.classList.contains("is-minimized")).toBe(false);
  });
});
