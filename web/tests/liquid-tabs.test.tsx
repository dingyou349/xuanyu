import { createRef, useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
      render(<Fixture />);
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
});
