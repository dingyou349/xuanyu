import { createRef, useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import { describe, expect, it, vi } from "vitest";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../src/components/ui/tabs";
import { RadioGroup, RadioGroupItem } from "../src/components/ui/radio-group";
import { LiquidTabIndicator } from "../src/components/ui/liquid-tab-indicator";

describe("共享圆角标签栏", () => {
  it("使用独立的装饰层，同时保留选择、面板、禁用状态和列表引用", () => {
    const listRef = createRef<HTMLDivElement>();
    render(<Tabs defaultValue="one">
      <TabsList ref={listRef} aria-label="示例标签">
        <TabsTrigger value="one">信息</TabsTrigger>
        <TabsTrigger value="two">相位</TabsTrigger>
        <TabsTrigger value="three" disabled>不可用</TabsTrigger>
      </TabsList>
      <TabsContent value="one">信息内容</TabsContent>
      <TabsContent value="two">相位内容</TabsContent>
    </Tabs>);

    const list = screen.getByRole("tablist", { name: "示例标签" });
    const decoration = list.querySelector('[data-slot="tab-indicator"]');
    expect(listRef.current).toBe(list);
    expect(decoration).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("tab", { name: "信息" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "不可用" })).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(screen.getByRole("tab", { name: "相位" }));
    expect(screen.getByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("相位内容");
    expect(list.querySelectorAll('[data-slot="tab-indicator"]')).toHaveLength(1);
    expect(list).toHaveAttribute("data-variant", "line");
  });

  it("支持双态变体：默认无框下划线（line），显式声明分段槽（segmented）", () => {
    render(<>
      <Tabs defaultValue="a">
        <TabsList aria-label="下划线标签">
          <TabsTrigger value="a">总览</TabsTrigger>
          <TabsTrigger value="b">细则</TabsTrigger>
        </TabsList>
      </Tabs>
      <Tabs defaultValue="x">
        <TabsList variant="segmented" aria-label="分段切换">
          <TabsTrigger value="x">简明</TabsTrigger>
          <TabsTrigger value="y">专业</TabsTrigger>
        </TabsList>
      </Tabs>
    </>);
    expect(screen.getByRole("tablist", { name: "下划线标签" })).toHaveAttribute("data-variant", "line");
    expect(screen.getByRole("tablist", { name: "分段切换" })).toHaveAttribute("data-variant", "segmented");
  });

  it("跟随单选页签和旧式导航的选中项，保留原有交互", async () => {
    const rect = (left: number, top: number, width: number, height: number) =>
      ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} }) as DOMRect;
    const geometry = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains("xy-has-tab-indicator")) return rect(100, 50, 210, 44);
      if (this.textContent === "甲") return rect(104, 54, 50, 36);
      if (this.textContent === "乙") return rect(158, 54, 70, 36);
      return rect(0, 0, 0, 0);
    });
    function Fixture() {
      const [view, setView] = useState("甲");
      return <>
        <RadioGroup liquidTabs aria-label="单选页签" defaultValue="甲">
          <RadioGroupItem variant="segment" value="甲" nativeButton render={<button type="button" />}>甲</RadioGroupItem>
          <RadioGroupItem variant="segment" value="乙" nativeButton render={<button type="button" />}>乙</RadioGroupItem>
        </RadioGroup>
        <nav className="xy-has-tab-indicator" aria-label="旧式页签">
          {(["甲", "乙"] as const).map((item) => <button type="button" key={item}
            aria-pressed={view === item} onClick={() => setView(item)}>{item}</button>)}
          <LiquidTabIndicator />
        </nav>
      </>;
    }
    try {
      render(
        <LazyMotion features={domAnimation}>
          <MotionConfig reducedMotion="never">
            <Fixture />
          </MotionConfig>
        </LazyMotion>,
      );
      const group = screen.getByRole("radiogroup", { name: "单选页签" });
      const nav = screen.getByRole("navigation", { name: "旧式页签" });
      const groupIndicator = group.querySelector<HTMLElement>('[data-slot="tab-indicator"]')!;
      const navIndicator = nav.querySelector<HTMLElement>('[data-slot="tab-indicator"]')!;
      await waitFor(() => expect(groupIndicator.style.transform).toMatch(/translate3d\(4px, 4px, 0(?:px)?\)/));
      fireEvent.click(screen.getByRole("radio", { name: "乙" }));
      fireEvent.click(nav.querySelectorAll("button")[1]);
      await waitFor(() => {
        expect(screen.getByRole("radio", { name: "乙" })).toHaveAttribute("aria-checked", "true");
        expect(groupIndicator.style.transform).toMatch(/translate3d\(58px, 4px, 0(?:px)?\)/);
        expect(navIndicator.style.transform).toMatch(/translate3d\(58px, 4px, 0(?:px)?\)/);
      });
    } finally {
      geometry.mockRestore();
    }
  });

  it("同一激活项因容器断点缩窄时，滑块立即贴合新宽度而不残留旧尺寸", async () => {
    let activeWidth = 55;
    render(
      <div className="xy-rail-theme-group xy-has-tab-indicator" role="group" aria-label="外观主题">
        <LiquidTabIndicator />
        <button type="button" aria-pressed="true">松墨</button>
        <button type="button" aria-pressed="false">宣纸</button>
      </div>,
    );
    const group = screen.getByRole("group", { name: "外观主题" });
    const songmo = screen.getByRole("button", { name: "松墨" });
    Object.defineProperties(songmo, {
      offsetParent: { get: () => group, configurable: true },
      offsetLeft: { get: () => 2, configurable: true },
      offsetTop: { get: () => 2, configurable: true },
      offsetWidth: { get: () => activeWidth, configurable: true },
      offsetHeight: { get: () => 24, configurable: true },
    });
    const indicator = group.querySelector<HTMLElement>('[data-slot="tab-indicator"]')!;

    fireEvent(window, new Event("resize"));
    await waitFor(() => expect(indicator.style.width).toBe("55px"));

    activeWidth = 40;
    fireEvent(window, new Event("resize"));
    await waitFor(() => {
      expect(indicator.style.width).toBe("40px");
      expect(indicator.style.transform).toMatch(/translate3d\(2px, 2px, 0(?:px)?\)/);
    });
  });
});
