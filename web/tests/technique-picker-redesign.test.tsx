import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { TechniquePicker } from "../src/pages/technique/TechniquePicker";

function stubViewport(compact: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    matches: query.includes("max-width") ? compact : false,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

describe("TechniquePicker 命令台改版", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("桌面端呈现单行命令栏、分类快捷键、常用/最近条与全量 27 项磁贴", () => {
    stubViewport(false);
    localStorage.setItem(
      "xuanyu.technique.recent.v1",
      JSON.stringify([{ menuId: "planetarium" }, { menuId: "dunjia" }]),
    );
    const onSelect = vi.fn();
    const onOpenTarget = vi.fn();
    render(
      <TechniquePicker
        open
        currentMenuId="planetarium"
        shortcuts={["astrology", "bazi"]}
        onClose={vi.fn()}
        onSelect={onSelect}
        onOpenTarget={onOpenTarget}
        onToggleShortcut={vi.fn()}
      />,
    );

    const dialog = screen.getByRole("dialog", { name: "切换技法" });
    expect(within(dialog).getByRole("searchbox", { name: "搜索技法" })).toBeVisible();

    const quickBox = within(dialog).getByRole("listbox", { name: "我的常用" });
    expect(within(quickBox).getAllByRole("option").map((el) => el.textContent)).toEqual(["占星", "八字"]);

    fireEvent.click(within(dialog).getByRole("button", { name: "最近打开" }));
    const recentBox = within(dialog).getByRole("listbox", { name: "最近打开" });
    expect(within(recentBox).getAllByRole("option").map((el) => el.textContent)).toEqual(["天文馆", "遁甲"]);
    fireEvent.click(within(recentBox).getByRole("option", { name: "遁甲" }));
    expect(onSelect).toHaveBeenCalledWith("qimen", "dunjia", undefined);
  });

  it("桌面端展开右侧覆盖子技法抽屉，Esc 优先收起抽屉不关闭弹窗", () => {
    stubViewport(false);
    const onClose = vi.fn();
    render(
      <TechniquePicker
        open
        currentMenuId="astrochart"
        onClose={onClose}
        onSelect={vi.fn()}
      />,
    );

    const expandBtn = screen.getByRole("button", { name: "展开「辅盘」的子技法" });
    fireEvent.click(expandBtn);
    const drawer = screen.getByRole("region", { name: "辅盘的子技法" });
    expect(drawer).toBeVisible();
    expect(expandBtn).toHaveAttribute("aria-expanded", "true");

    // 按 Esc 仅关闭子技法抽屉，不触发外层弹窗 onClose
    fireEvent.keyDown(drawer, { key: "Escape" });
    expect(screen.queryByRole("region", { name: "辅盘的子技法" })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("支持面板内一键星标收藏及 1–4 分类快捷键切换", () => {
    stubViewport(false);
    const onToggleShortcut = vi.fn();
    render(
      <TechniquePicker
        open
        shortcuts={["bazi"]}
        onClose={vi.fn()}
        onSelect={vi.fn()}
        onToggleShortcut={onToggleShortcut}
      />,
    );

    const baziTile = screen.getByRole("button", { name: "八字" }).closest(".xy-picker-tile") as HTMLElement;
    const pinnedBtn = within(baziTile).getByRole("button", { name: "已收藏常用" });
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(pinnedBtn);
    expect(onToggleShortcut).toHaveBeenCalledWith("bazi", "bazi");

    const tarotTile = screen.getByRole("button", { name: "塔罗" }).closest(".xy-picker-tile") as HTMLElement;
    const pinTarot = within(tarotTile).getByRole("button", { name: "加入常用" });
    expect(pinTarot).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(pinTarot);
    expect(onToggleShortcut).toHaveBeenCalledWith("tarot", "tarot");

    // 焦点在磁贴上时，按 3 切换到「卜」分类
    const astroBtn = screen.getByRole("button", { name: "占星" });
    astroBtn.focus();
    fireEvent.keyDown(astroBtn, { key: "3" });
    expect(screen.getByRole("button", { name: "卜" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: "占星" })).toBeNull();
    expect(screen.getByRole("button", { name: "塔罗" })).toBeVisible();
  });

  it("搜索结果高亮命中片段并支持回车直达", () => {
    stubViewport(false);
    const onSelect = vi.fn();
    render(
      <TechniquePicker
        open
        onClose={vi.fn()}
        onSelect={onSelect}
      />,
    );

    const search = screen.getByRole("searchbox", { name: "搜索技法" });
    fireEvent.change(search, { target: { value: "紫微" } });
    const marks = document.querySelectorAll("mark.xy-picker-hit-mark");
    expect(marks.length).toBeGreaterThan(0);
    expect(marks[0].textContent).toBe("紫微");

    fireEvent.keyDown(search, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith("ziwei", "ziwei", undefined);
  });
});
