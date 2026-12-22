import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { XuanShiView } from "../src/xuanshi/XuanShiView";

vi.mock("../src/xuanshi/XuanShiCelestial", () => {
  const MockCelestial = ({ onChartLink }: any) => <div>
    <button onClick={() => onChartLink({ event_id: "test-cel", omen: "客星", dynasty: "宋", modern_date: "1054-07-04" }, "guolao")}>七政目标</button>
    <button onClick={() => onChartLink({ event_id: "test-cel", omen: "客星", dynasty: "宋", modern_date: "1054-07-04" }, "planetarium")}>天文馆目标</button>
  </div>;
  return { default: MockCelestial, XuanShiCelestial: MockCelestial };
});
vi.mock("../src/xuanshi/XuanShiEvents", () => ({
  default: ({ onChartLink }: any) => <button onClick={() => onChartLink({ event_id: "test-ev", title: "测试事件", dynasty: "宋", modern_date: "1054-07-04" }, "astrochart")}>占星目标</button>,
}));

describe("玄学史工作台入口", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("fetch", async () => Response.json({}));
    history.replaceState(null, "", "/xuanshi/celestial");
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it("使用可键盘访问的分馆导航，并把具体目标和日期传给宿主", () => {
    const onImport = vi.fn();
    render(<XuanShiView embedded onProfileImported={onImport} />);
    expect(screen.queryByPlaceholderText("考索史实、天象、宗师…")).not.toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "玄学史分馆" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "星象大典" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("button", { name: "七政目标" }));
    expect(onImport).toHaveBeenLastCalledWith(expect.objectContaining({ date: "1054-07-04" }), "guolao");
    fireEvent.click(screen.getByRole("button", { name: "天文馆目标" }));
    expect(onImport).toHaveBeenLastCalledWith(expect.objectContaining({ date: "1054-07-04" }), "planetarium");
    fireEvent.click(screen.getByRole("button", { name: "玄学万象" }));
    expect(screen.getByRole("button", { name: "玄学万象" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("button", { name: "占星目标" }));
    expect(onImport).toHaveBeenLastCalledWith(expect.objectContaining({ date: "1054-07-04" }), "astrochart");
  });

  it("桌面阅读区切换分馆时回到新内容顶部，并保留导航焦点", () => {
    vi.stubGlobal("innerWidth", 1280);
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("min-width: 1024px"), media: query,
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    const { container } = render(<XuanShiView embedded />);
    const navigation = within(screen.getByRole("navigation", { name: "玄学史分馆" }));
    const stage = container.querySelector<HTMLElement>(".xuanshi-stage")!;
    const scrollToTop = vi.fn();
    Object.defineProperty(stage.parentElement, "scrollIntoView", { value: scrollToTop });
    stage.scrollTop = 400;

    const entry = navigation.getByRole("button", { name: /^玄学万象$/ });
    entry.focus();
    fireEvent.click(entry);

    expect(stage.scrollTop).toBe(0);
    expect(scrollToTop).not.toHaveBeenCalled();
    expect(screen.getByRole("region", { name: "玄学史正文" })).toHaveAttribute("tabindex", "0");
    expect(entry).toHaveFocus();
    expect(entry).toHaveAttribute("aria-current", "page");
    expect(window.location.pathname).toBe("/xuanshi/events");
  });

  it("手机切换分馆时滚动整页到新内容顶部", () => {
    vi.stubGlobal("innerWidth", 390);
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("max-width: 767px"), media: query,
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    const { container } = render(<XuanShiView embedded />);
    const stage = container.querySelector<HTMLElement>(".xuanshi-stage")!;
    const scrollToTop = vi.fn();
    Object.defineProperty(stage.parentElement, "scrollIntoView", { value: scrollToTop });

    fireEvent.click(screen.getByRole("tab", { name: "玄学万象" }));

    expect(scrollToTop).toHaveBeenCalledExactlyOnceWith({ block: "start", behavior: "instant" });
    expect(stage).not.toHaveAttribute("tabindex");
  });

  it("短窗口打开深链时把当前分馆滚入目录的可见范围", () => {
    history.replaceState(null, "", "/xuanshi/desk");
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(380);
    vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockReturnValue(440);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(32);
    const { container } = render(<XuanShiView embedded />);
    const menu = container.querySelector<HTMLElement>(".xuanshi-nav-list")!;
    const active = screen.getByRole("button", { name: "案头" });

    expect(active).toHaveAttribute("aria-current", "page");
    expect(menu.scrollTop + menu.clientHeight).toBeGreaterThanOrEqual(active.offsetTop + active.offsetHeight);
  });

  it("手机端更新阅读进度条并在下滑隐藏、上滑显现悬浮导航胶囊", () => {
    vi.stubGlobal("innerWidth", 390);
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("max-width: 767px"), media: query,
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    vi.stubGlobal("innerHeight", 800);
    const scrollToSpy = vi.fn();
    vi.stubGlobal("scrollTo", scrollToSpy);
    Object.defineProperty(document.documentElement, "scrollHeight", { configurable: true, value: 2400 });
    let scrollY = 0;
    Object.defineProperty(window, "scrollY", { configurable: true, get: () => scrollY });

    const { container } = render(<XuanShiView embedded />);
    const nav = container.querySelector<HTMLElement>(".xuanshi-mobile-navigation")!;
    const progressFill = container.querySelector<HTMLElement>(".xuanshi-reading-progress-fill")!;
    expect(progressFill.style.transform).toBe("scaleX(0)");

    scrollY = 400;
    fireEvent.scroll(window);
    expect(nav).toHaveAttribute("data-immersive", "true");
    expect(progressFill.style.transform).toBe("scaleX(0.25)");
    const pill = container.querySelector<HTMLElement>(".xuanshi-reading-pill")!;
    expect(pill).toHaveAttribute("data-hidden", "true");
    expect(pill).toHaveAttribute("aria-hidden", "true");

    scrollY = 360;
    fireEvent.scroll(window);
    expect(nav).not.toHaveAttribute("data-immersive");
    expect(screen.getByRole("toolbar", { name: "长文阅读导航" })).not.toHaveAttribute("data-hidden");
    expect(pill).not.toHaveAttribute("aria-hidden");

    fireEvent.click(within(pill).getByRole("button", { name: "回顶" }));
    expect(scrollToSpy).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));

    fireEvent.click(screen.getByRole("tab", { name: "玄学万象" }));
    expect(progressFill.style.transform).toBe("scaleX(0)");
  });

  it("玄学史侧栏与独立顶栏使用专属玻璃徽标而不重复渲染主项目 Logo，点击馆名可返回总览", () => {
    const { container } = render(<XuanShiView embedded />);
    expect(container.querySelector(".xy-brand-mark")).toBeNull();
    expect(container.querySelector(".xuanshi-side .xuanshi-module-seal")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "返回玄学史总览" }));
    expect(screen.getByRole("button", { name: "总览" })).toHaveAttribute("aria-current", "page");
    expect(window.location.pathname).toBe("/xuanshi");
  });
});
