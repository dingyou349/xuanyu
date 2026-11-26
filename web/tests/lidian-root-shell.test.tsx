import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LidianRootShell, normalizeLidianTab } from "../src/pages/lidian/LidianRootShell";

describe("历典一级主场", () => {
  it("归一化未知栏目到节气通书", () => {
    expect(normalizeLidianTab("xuanshi")).toBe("xuanshi");
    expect(normalizeLidianTab(undefined)).toBe("tongshu");
    expect(normalizeLidianTab("not-a-tab")).toBe("tongshu");
  });

  it("四栏目都有真实去向，节气通书走黄历技法", () => {
    const onSelectTab = vi.fn();
    const onOpenTongshu = vi.fn();
    const onOpenXuanshi = vi.fn();
    const onOpenAstrodata = vi.fn();
    const onOpenPlanetarium = vi.fn();
    render(
      <LidianRootShell
        activeTab="tongshu"
        onSelectTab={onSelectTab}
        onOpenTongshu={onOpenTongshu}
        onOpenXuanshi={onOpenXuanshi}
        onOpenAstrodata={onOpenAstrodata}
        onOpenPlanetarium={onOpenPlanetarium}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /节气通书/ }));
    fireEvent.click(screen.getByRole("button", { name: /玄学史略/ }));
    fireEvent.click(screen.getByRole("button", { name: /名人星盘/ }));
    fireEvent.click(screen.getByRole("button", { name: /浑天星象/ }));
    expect(onOpenTongshu).toHaveBeenCalledOnce();
    expect(onOpenXuanshi).toHaveBeenCalledOnce();
    expect(onOpenAstrodata).toHaveBeenCalledOnce();
    expect(onOpenPlanetarium).toHaveBeenCalledOnce();
    // 四个去向都由调用方接管，不应再回落到只改 subtab 的弱路径。
    expect(onSelectTab).not.toHaveBeenCalled();
  });

  it("缺省去向时回落到栏目切换，栏目仍可用", () => {
    const onSelectTab = vi.fn();
    render(<LidianRootShell activeTab="tongshu" onSelectTab={onSelectTab} />);
    fireEvent.click(screen.getByRole("button", { name: /玄学史略/ }));
    expect(onSelectTab).toHaveBeenCalledWith("xuanshi");
  });

  it("时令卷首显示当前日期，栏目入口只出现一次", () => {
    render(<LidianRootShell onSelectTab={vi.fn()} />);
    const today = new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "long", day: "numeric" }).format(new Date());
    expect(screen.getByText(today)).toBeVisible();
    expect(screen.getAllByRole("button", { name: /节气通书/ })).toHaveLength(1);
    expect(screen.queryByRole("tablist", { name: "历典栏目" })).not.toBeInTheDocument();
  });
});
