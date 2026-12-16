import React, { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../src/components/ui/tabs";
import { TabNavigation } from "../src/components/ui/tab-navigation";
import { InspectorTabStrip } from "../src/components/workbench/InspectorTabStrip";
import { StudioReadingDeck } from "../src/components/workbench/StudioReadingDeck";
import { TabPanelGroup } from "../src/components/shared/TabPanelGroup";

function mockHorizontalOverflow(el: HTMLElement, { clientWidth, scrollWidth, scrollLeft = 0 }: {
  clientWidth: number;
  scrollWidth: number;
  scrollLeft?: number;
}) {
  Object.defineProperty(el, "clientWidth", { configurable: true, get: () => clientWidth });
  Object.defineProperty(el, "scrollWidth", { configurable: true, get: () => scrollWidth });
  let currentLeft = scrollLeft;
  Object.defineProperty(el, "scrollLeft", {
    configurable: true,
    get: () => currentLeft,
    set: (v: number) => {
      currentLeft = v;
    },
  });
}

describe("Apple HIG 全局统一标签体系（三阶梯变体 + 键盘 + 渐隐 + 溢出菜单）", () => {
  it("TabsList 精确映射 line / segmented / sub-segmented 与 rounded / pill 属性，且唯一持有滑动指示器", () => {
    const { container, rerender } = render(
      <Tabs value="a">
        <TabsList variant="segmented" shape="rounded" fill aria-label="分段示例">
          <TabsTrigger value="a">甲</TabsTrigger>
          <TabsTrigger value="b">乙</TabsTrigger>
          <TabsTrigger value="c">丙</TabsTrigger>
        </TabsList>
      </Tabs>,
    );

    const list = screen.getByRole("tablist", { name: "分段示例" });
    expect(list).toHaveAttribute("data-variant", "segmented");
    expect(list).toHaveAttribute("data-shape", "rounded");
    expect(list).toHaveAttribute("data-tab-fill", "true");
    expect(container.querySelectorAll('[data-slot="tab-indicator"]')).toHaveLength(1);

    rerender(
      <Tabs value="a">
        <TabsList variant="sub-segmented" shape="pill" fadeStart fadeEnd aria-label="分段示例">
          <TabsTrigger value="a">甲</TabsTrigger>
          <TabsTrigger value="b">乙</TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    expect(list).toHaveAttribute("data-variant", "sub-segmented");
    expect(list).toHaveAttribute("data-shape", "pill");
    expect(list).toHaveAttribute("data-fade-start", "true");
    expect(list).toHaveAttribute("data-fade-end", "true");

    rerender(
      <Tabs value="a">
        <TabsList variant="line" aria-label="分段示例">
          <TabsTrigger value="a">甲</TabsTrigger>
          <TabsTrigger value="b">乙</TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    expect(list).toHaveAttribute("data-variant", "line");
    expect(container.querySelectorAll('[data-slot="tab-indicator"]')).toHaveLength(1);
  });

  it("TabsList 自动监听横向滚动溢出并切换双向软边渐隐标记", async () => {
    const { rerender } = render(
      <Tabs value="t1">
        <TabsList variant="line" aria-label="长标签栏">
          <TabsTrigger value="t1">一</TabsTrigger>
          <TabsTrigger value="t2">二</TabsTrigger>
          <TabsTrigger value="t3">三</TabsTrigger>
          <TabsTrigger value="t4">四</TabsTrigger>
          <TabsTrigger value="t5">五</TabsTrigger>
          <TabsTrigger value="t6">六</TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    const list = screen.getByRole("tablist", { name: "长标签栏" });
    mockHorizontalOverflow(list, { clientWidth: 220, scrollWidth: 480, scrollLeft: 0 });
    fireEvent.scroll(list);

    await waitFor(() => {
      expect(list).not.toHaveAttribute("data-fade-start", "true");
      expect(list).toHaveAttribute("data-fade-end", "true");
    });

    list.scrollLeft = 90;
    fireEvent.scroll(list);
    await waitFor(() => {
      expect(list).toHaveAttribute("data-fade-start", "true");
      expect(list).toHaveAttribute("data-fade-end", "true");
    });

    list.scrollLeft = 260;
    fireEvent.scroll(list);
    await waitFor(() => {
      expect(list).toHaveAttribute("data-fade-start", "true");
      expect(list).not.toHaveAttribute("data-fade-end", "true");
    });

    rerender(
      <Tabs value="t2">
        <TabsList variant="line" aria-label="长标签栏">
          <TabsTrigger value="t1">一</TabsTrigger>
          <TabsTrigger value="t2">二</TabsTrigger>
          <TabsTrigger value="t3">三</TabsTrigger>
          <TabsTrigger value="t4">四</TabsTrigger>
          <TabsTrigger value="t5">五</TabsTrigger>
          <TabsTrigger value="t6">六</TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    expect(screen.getByRole("tab", { name: "二" })).toHaveAttribute("aria-selected", "true");
  });

  it("TabNavigation 支持 ArrowRight/ArrowLeft/Home/End 键盘导航并跳过禁用项", () => {
    function ControlledNav() {
      const [val, setVal] = useState("a");
      return (
        <TabNavigation
          variant="segmented"
          shape="rounded"
          aria-label="设置分区"
          value={val}
          onValueChange={setVal}
          items={[
            { value: "a", label: "时空" },
            { value: "b", label: "流派", disabled: true },
            { value: "c", label: "盘面" },
            { value: "d", label: "全部" },
          ]}
        />
      );
    }
    render(<ControlledNav />);
    const list = screen.getByRole("tablist", { name: "设置分区" });
    expect(list).toHaveAttribute("data-variant", "segmented");
    expect(list).toHaveAttribute("data-shape", "rounded");

    const tabA = screen.getByRole("tab", { name: "时空" });
    const tabC = screen.getByRole("tab", { name: "盘面" });
    const tabD = screen.getByRole("tab", { name: "全部" });

    tabA.focus();
    fireEvent.keyDown(tabA, { key: "ArrowRight" });
    expect(tabC).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(tabC, { key: "End" });
    expect(tabD).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(tabD, { key: "Home" });
    expect(tabA).toHaveAttribute("aria-selected", "true");
  });

  it("InspectorTabStrip variant=auto 自动按 5/6 阈值切换 segmented(rounded) 与 line，并在溢出时提供更多页签入口", async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <InspectorTabStrip
        aria-label="信息页签"
        value="t1"
        onValueChange={onChange}
        items={[
          { value: "t1", label: "概览" },
          { value: "t2", label: "格局" },
          { value: "t3", label: "运限" },
          { value: "t4", label: "问策" },
        ]}
      />,
    );

    const shortList = screen.getByRole("tablist", { name: "信息页签" });
    expect(shortList).toHaveAttribute("data-variant", "segmented");
    expect(shortList).toHaveAttribute("data-shape", "rounded");

    const denseItems = [
      { value: "t1", label: "概览" },
      { value: "t2", label: "宫位" },
      { value: "t3", label: "神煞" },
      { value: "t4", label: "流年" },
      { value: "t5", label: "格局" },
      { value: "t6", label: "典籍" },
    ];
    rerender(
      <InspectorTabStrip
        aria-label="信息页签"
        value="t1"
        onValueChange={onChange}
        items={denseItems}
      />,
    );

    const longList = screen.getByRole("tablist", { name: "信息页签" });
    expect(longList).toHaveAttribute("data-variant", "line");

    mockHorizontalOverflow(longList, { clientWidth: 200, scrollWidth: 440, scrollLeft: 0 });
    fireEvent.scroll(longList);

    const moreBtn = await screen.findByRole("button", { name: /更多页签/ });
    fireEvent.click(moreBtn);
    const menuItem = await screen.findByRole("menuitem", { name: "典籍" });
    fireEvent.click(menuItem);
    expect(onChange).toHaveBeenCalledWith("t6");
  });

  it("TabPanelGroup 与 StudioReadingDeck 遵循统一三阶梯语义且切换内容正常", () => {
    const onGroupChange = vi.fn();
    const { rerender } = render(
      <TabPanelGroup
        label="分析层级"
        type="sub-segmented"
        shape="rounded"
        activeKey="k1"
        onChange={onGroupChange}
        items={[
          { key: "k1", label: "分项一", children: <div>分项一内容</div> },
          { key: "k2", label: "分项二", children: <div>分项二内容</div> },
        ]}
      />,
    );

    const groupList = screen.getByRole("tablist", { name: "分析层级" });
    expect(groupList).toHaveAttribute("data-variant", "sub-segmented");
    expect(groupList).toHaveAttribute("data-shape", "rounded");
    expect(screen.getByText("分项一内容")).toBeVisible();

    rerender(
      <StudioReadingDeck
        tabsAriaLabel="读盘甲板"
        activeTab="a"
        onTabChange={vi.fn()}
        tabs={[
          { value: "a", label: "核心" },
          { value: "b", label: "关系" },
          { value: "c", label: "节奏" },
        ]}
      >
        <div>核心内容</div>
      </StudioReadingDeck>,
    );
    const deckList = screen.getByRole("tablist", { name: "读盘甲板" });
    expect(deckList).toHaveAttribute("data-variant", "segmented");
    expect(deckList).toHaveAttribute("data-shape", "rounded");
    expect(screen.getByText("核心内容")).toBeVisible();
  });
});
