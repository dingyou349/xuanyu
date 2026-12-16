import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AstrodataView } from "../src/database/AstrodataView";

describe("AstrodataView (数据库板块) 主题适配与全套主题支持测试", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("当 theme 为 moonlit (素雪) 时，正确应用浅色外观与宣纸主题标识", () => {
    const { container } = render(<AstrodataView theme="moonlit" />);

    const rootEl = container.querySelector(".astrodata-view-container");
    expect(rootEl).toBeInTheDocument();
    expect(rootEl).toHaveAttribute("data-theme", "moonlit");
    expect(rootEl).toHaveAttribute("data-horosa-appearance", "light");
    expect(rootEl?.classList.contains("theme-moonlit")).toBe(true);

    const iframe = container.querySelector("iframe");
    expect(iframe).toBeInTheDocument();
    expect(iframe?.getAttribute("src")).toContain("theme=moonlit");
  });

  it("当 theme 为 suxue 别名时，自动规范化为 moonlit 并应用浅色外观", () => {
    const { container } = render(<AstrodataView theme="suxue" />);

    const rootEl = container.querySelector(".astrodata-view-container");
    expect(rootEl).toHaveAttribute("data-theme", "moonlit");
    expect(rootEl).toHaveAttribute("data-horosa-appearance", "light");

    const iframe = container.querySelector("iframe");
    expect(iframe?.getAttribute("src")).toContain("theme=moonlit");
  });

  it("从素白直接进入，切换配色与昼夜时保留已打开的数据库", () => {
    const { container, rerender } = render(<AstrodataView theme="paper" paperTone="snow" />);
    const frame = container.querySelector("iframe")!;
    const initialSrc = frame.getAttribute("src");
    expect(initialSrc).toContain("paperTone=snow");

    const expectedOrigin = window.location.origin && window.location.origin !== "null" ? window.location.origin : "*";
    const postMessage = vi.spyOn(frame.contentWindow!, "postMessage");
    fireEvent.load(frame);
    expect(postMessage).toHaveBeenCalledWith({
      type: "astrodata:setTheme", theme: "moonlit", themeMode: "light", paperTone: "snow",
    }, expectedOrigin);

    rerender(<AstrodataView theme="paper" paperTone="xuan" />);
    expect(postMessage).toHaveBeenLastCalledWith({
      type: "astrodata:setTheme", theme: "moonlit", themeMode: "light", paperTone: "xuan",
    }, expectedOrigin);

    rerender(<AstrodataView theme="ink" paperTone="snow" />);
    expect(postMessage).toHaveBeenLastCalledWith({
      type: "astrodata:setTheme", theme: "obsidian", themeMode: "dark", paperTone: null,
    }, expectedOrigin);
    expect(container.querySelector("iframe")).toBe(frame);
    expect(frame).toHaveAttribute("src", initialSrc);
  });

  it("当 theme 为 celadon (青瓷) 时，正确应用青瓷墨碧暗色基底与主题标识", () => {
    const { container } = render(<AstrodataView theme="celadon" />);

    const rootEl = container.querySelector(".astrodata-view-container");
    expect(rootEl).toHaveAttribute("data-theme", "celadon");
    expect(rootEl).toHaveAttribute("data-horosa-appearance", "dark");
    expect(rootEl?.classList.contains("theme-celadon")).toBe(true);

    const iframe = container.querySelector("iframe");
    expect(iframe?.getAttribute("src")).toContain("theme=celadon");
  });

  it("当 theme 为 ios26 (星穹) 时，正确应用星穹液态玻璃拟态深色外观", () => {
    const { container } = render(<AstrodataView theme="ios26" />);

    const rootEl = container.querySelector(".astrodata-view-container");
    expect(rootEl).toHaveAttribute("data-theme", "ios26");
    expect(rootEl).toHaveAttribute("data-horosa-appearance", "dark");
    expect(rootEl?.classList.contains("theme-ios26")).toBe(true);

    const iframe = container.querySelector("iframe");
    expect(iframe?.getAttribute("src")).toContain("theme=ios26");
  });

  it("当 theme 为 xingqiong 别名时，自动规范化为 ios26 并应用深色外观", () => {
    const { container } = render(<AstrodataView theme="xingqiong" />);

    const rootEl = container.querySelector(".astrodata-view-container");
    expect(rootEl).toHaveAttribute("data-theme", "ios26");
    expect(rootEl).toHaveAttribute("data-horosa-appearance", "dark");

    const iframe = container.querySelector("iframe");
    expect(iframe?.getAttribute("src")).toContain("theme=ios26");
  });

  it("当 theme 为 amethyst (辰极) 时，正确应用深色外观与紫冥主题", () => {
    const { container } = render(<AstrodataView theme="amethyst" />);

    const rootEl = container.querySelector(".astrodata-view-container");
    expect(rootEl).toHaveAttribute("data-theme", "amethyst");
    expect(rootEl).toHaveAttribute("data-horosa-appearance", "dark");

    const iframe = container.querySelector("iframe");
    expect(iframe?.getAttribute("src")).toContain("theme=amethyst");
  });

  it("当 theme 为 obsidian (玄曜) 时，正确应用深色外观与玄金主题", () => {
    const { container } = render(<AstrodataView theme="obsidian" />);

    const rootEl = container.querySelector(".astrodata-view-container");
    expect(rootEl).toHaveAttribute("data-theme", "obsidian");
    expect(rootEl).toHaveAttribute("data-horosa-appearance", "dark");

    const iframe = container.querySelector("iframe");
    expect(iframe?.getAttribute("src")).toContain("theme=obsidian");
  });

  it("顶部致谢标签依然保留星阙开源致谢链接并具备主题样式类", () => {
    render(<AstrodataView theme="moonlit" />);

    const badge = screen.getByRole("link", { name: /致谢开源项目「星阙」/i });
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveAttribute(
      "href",
      "https://github.com/Horace-Maxwell/Horosa-Windows"
    );
    expect(badge.closest(".astrodata-actions")).not.toBeNull();
  });
});
