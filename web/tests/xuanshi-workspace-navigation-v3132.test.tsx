import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { XuanShiView } from "../src/xuanshi/XuanShiView";

vi.mock("../src/xuanshi/XuanShiCelestial", () => ({
  default: ({ onChartLink }: any) => <div>
    <button onClick={() => onChartLink({ event_id: "test-cel", omen: "客星", dynasty: "宋", modern_date: "1054-07-04" }, "guolao")}>七政目标</button>
    <button onClick={() => onChartLink({ event_id: "test-cel", omen: "客星", dynasty: "宋", modern_date: "1054-07-04" }, "planetarium")}>天文馆目标</button>
  </div>,
}));
vi.mock("../src/xuanshi/XuanShiEvents", () => ({
  default: ({ onChartLink }: any) => <button onClick={() => onChartLink({ event_id: "test-ev", title: "测试事件", dynasty: "宋", modern_date: "1054-07-04" }, "astrochart")}>占星目标</button>,
}));

describe("玄学史工作台入口", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("fetch", async () => Response.json({}));
    history.replaceState(null, "", "/#xuanshi/celestial");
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
    expect(location.hash).toBe("#xuanshi/events");
  });

  it("手机切换分馆时滚动整页到新内容顶部", () => {
    vi.stubGlobal("innerWidth", 390);
    const { container } = render(<XuanShiView embedded />);
    const stage = container.querySelector<HTMLElement>(".xuanshi-stage")!;
    const scrollToTop = vi.fn();
    Object.defineProperty(stage.parentElement, "scrollIntoView", { value: scrollToTop });

    fireEvent.change(screen.getByRole("combobox", { name: "玄学史分馆" }), { target: { value: "events" } });

    expect(scrollToTop).toHaveBeenCalledExactlyOnceWith({ block: "start", behavior: "instant" });
    expect(stage).not.toHaveAttribute("tabindex");
  });

  it("短窗口打开深链时把当前分馆滚入目录的可见范围", () => {
    history.replaceState(null, "", "/#xuanshi/desk");
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(380);
    vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockReturnValue(440);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(32);
    const { container } = render(<XuanShiView embedded />);
    const menu = container.querySelector<HTMLElement>(".xuanshi-nav-list")!;
    const active = screen.getByRole("button", { name: "案头" });

    expect(active).toHaveAttribute("aria-current", "page");
    expect(menu.scrollTop + menu.clientHeight).toBeGreaterThanOrEqual(active.offsetTop + active.offsetHeight);
  });
});
