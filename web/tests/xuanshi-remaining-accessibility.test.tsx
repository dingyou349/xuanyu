import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import XuanShiDesk, { pushSearchHistory } from "../src/xuanshi/XuanShiDesk";
import XuanShiStar from "../src/xuanshi/XuanShiStar";
import { listBookmarks, toggleBookmark } from "../src/xuanshi/xuanshiBookmarks";

describe("玄事案头和收藏键盘入口", () => {
  beforeEach(() => {
    localStorage.clear();
    delete (window as any).__horosaXuanshiBM;
  });

  it("收藏星是可聚焦的切换按钮并公开收藏状态", () => {
    render(<XuanShiStar item={{ kind: "figure", ref: "guipu", title: "郭璞" }} />);
    const star = screen.getByRole("button", { name: "收藏到案头" });
    expect(star.tagName).toBe("BUTTON");
    expect(star).toHaveAttribute("aria-pressed", "false");
    star.focus();
    expect(star).toHaveFocus();
    fireEvent.click(star);
    expect(star).toHaveAttribute("aria-pressed", "true");
    expect(listBookmarks()).toHaveLength(1);
  });

  it("案头筛选、收藏与移除可分别操作，移除不会打开详情", async () => {
    toggleBookmark({ kind: "figure", ref: "guipu", title: "郭璞" });
    toggleBookmark({ kind: "story", ref: "story", title: "故事一" });
    pushSearchHistory("检索一");
    const open = vi.fn();
    const history = vi.fn();
    render(<XuanShiDesk onOpen={open} onSearchHistory={history} />);
    const filter = screen.getByRole("button", { name: /人物\s*1/ });
    expect(filter).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(filter);
    expect(filter).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("故事一")).not.toBeInTheDocument();
    const entry = screen.getByRole("button", { name: "郭璞" });
    entry.focus();
    expect(entry).toHaveFocus();
    fireEvent.click(entry);
    expect(open).toHaveBeenCalledWith("figure", "guipu");
    open.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "移除收藏 郭璞" }));
    expect(open).not.toHaveBeenCalled();
    await waitFor(() => expect(listBookmarks()).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: /检索一/ }));
    expect(history).toHaveBeenCalled();
  });
});
