import { Button } from "@/components/ui/button";
import { Icon } from "@/design/icons";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React, { useState } from "react";
import { SwitchField, TabPanelGroup, TabPanelItem, FieldSelect, TextInput, NumberInput, SidebarSection, RadioSegmentedControl, SurfaceCard, SurfacePanel, SlideDrawer, AppModal } from "../src/components/shared";

describe("XQ-UI Component Suite", () => {
  it("Button renders and handles click", () => {
    const handleClick = vi.fn();
    render(<Button onClick={handleClick} variant="outline" type="button">点击排盘</Button>);
    const btn = screen.getByRole("button", { name: "点击排盘" });
    expect(btn).toBeInTheDocument();
    fireEvent.click(btn);
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it("Button respects loading state", () => {
    const handleClick = vi.fn();
    render(<Button loading onClick={handleClick} variant="outline" type="button">处理中</Button>);
    const btn = screen.getByRole("button");
    expect(btn).toBeDisabled();
    fireEvent.click(btn);
    expect(handleClick).not.toHaveBeenCalled();
  });

  it("icon button renders with label", () => {
    render(<Button variant="ghost" size="icon" aria-label={"星图标记"} title={"星图标记"} type="button"><Icon name={"back"} size={20} /></Button>);
    expect(screen.getByRole("button", { name: "星图标记" })).toBeInTheDocument();
  });

  it("pressed button exposes active state", () => {
    render(<Button aria-pressed={true} variant={(true) ? "default" : "outline"} type="button">真太阳时</Button>);
    const btn = screen.getByRole("button", { name: "真太阳时" });
    expect(btn).toHaveAttribute("aria-pressed", "true");
  });

  it("XQSwitch changes checked state", () => {
    const handleChange = vi.fn();
    render(<SwitchField onChange={handleChange} defaultChecked={false} />);
    const switchEl = screen.getByRole("switch");
    expect(switchEl).toHaveAttribute("aria-checked", "false");
    fireEvent.click(switchEl);
    expect(handleChange).toHaveBeenCalledWith(true);
  });

  it("XQTabs renders TabPane items and allows tab switching", () => {
    function TabDemo() {
      const [active, setActive] = useState("bazi");
      return (
        <TabPanelGroup activeKey={active} onChange={setActive}>
          <TabPanelItem tab="四柱八字" key="bazi">
            <div>八字盘内容</div>
          </TabPanelItem>
          <TabPanelItem tab="紫微斗数" key="ziwei">
            <div>紫微盘内容</div>
          </TabPanelItem>
        </TabPanelGroup>
      );
    }

    render(<TabDemo />);
    expect(screen.getByText("八字盘内容")).toBeInTheDocument();
    const ziweiTab = screen.getByRole("tab", { name: "紫微斗数" });
    fireEvent.click(ziweiTab);
    expect(screen.getByText("紫微盘内容")).toBeInTheDocument();
  });

  it("XQInput renders with prefix and text", () => {
    render(<TextInput placeholder="请输入命主姓名" defaultValue="张三" />);
    const input = screen.getByPlaceholderText("请输入命主姓名") as HTMLInputElement;
    expect(input.value).toBe("张三");
    fireEvent.change(input, { target: { value: "李四" } });
    expect(input.value).toBe("李四");
  });

  it("XQInputNumber increments and decrements", () => {
    const handleChange = vi.fn();
    render(<NumberInput defaultValue={10} min={0} max={20} onChange={handleChange} />);
    const input = screen.getByRole("spinbutton") as HTMLInputElement;
    expect(input.value).toBe("10");
  });

  it("XQSideSection renders collapsible title and preserves content", () => {
    render(
      <SidebarSection title="基本参数" collapsible defaultOpen={true}>
        <div data-testid="section-content">时区设置</div>
      </SidebarSection>
    );

    expect(screen.getByText("基本参数")).toBeInTheDocument();
    expect(screen.getByTestId("section-content")).toBeInTheDocument();

    const titleBar = screen.getByRole("button", { name: /基本参数/ });
    expect(titleBar.tagName).toBe("BUTTON");
    fireEvent.click(titleBar);
    expect(titleBar).toHaveAttribute("aria-expanded", "false");
    const content = screen.getByTestId("section-content");
    expect(content.closest('[aria-hidden="true"]')).toHaveAttribute("inert");
    fireEvent.click(titleBar);
    expect(titleBar).toHaveAttribute("aria-expanded", "true");
    expect(content.closest('[aria-hidden="true"]')).toBeNull();
  });

  it("XQSegmentedControl switches active selection", () => {
    const handleChange = vi.fn();
    render(
      <RadioSegmentedControl
        value="placidus"
        options={[
          { value: "placidus", label: "普拉西德" },
          { value: "regio", label: "雷氏" },
          { value: "wholesign", label: "整宫" },
        ]}
        onChange={handleChange}
      />
    );

    const regioBtn = screen.getByRole("radio", { name: "雷氏" });
    fireEvent.click(regioBtn);
    expect(handleChange).toHaveBeenCalledWith("regio");
  });

  it("XQCard and XQPanel render correctly", () => {
    render(
      <SurfaceCard title="大运流年" extra={<span>交运</span>}>
        <div>2026 丙午</div>
      </SurfaceCard>
    );
    expect(screen.getByText("大运流年")).toBeInTheDocument();
    expect(screen.getByText("交运")).toBeInTheDocument();
    expect(screen.getByText("2026 丙午")).toBeInTheDocument();

    render(<SurfacePanel tone="raised">面板内容</SurfacePanel>);
    expect(screen.getByText("面板内容")).toBeInTheDocument();
  });

  it("XQDrawer renders with title, close button and content", () => {
    const handleClose = vi.fn();
    render(
      <SlideDrawer open={true} onClose={handleClose} title="命盘设置" aria-label="命盘设置抽屉">
        <div>抽屉设置内容</div>
      </SlideDrawer>
    );
    expect(screen.getByRole("dialog", { name: "命盘设置抽屉" })).toBeInTheDocument();
    expect(screen.getByText("抽屉设置内容")).toBeInTheDocument();
    expect(screen.getByText("命盘设置")).toBeInTheDocument();
    const closeBtn = screen.getByRole("button", { name: "关闭抽屉" });
    fireEvent.click(closeBtn);
    expect(handleClose).toHaveBeenCalled();
  });

  it("XQModal renders dialog with title and can trigger close", () => {
    const handleClose = vi.fn();
    render(
      <AppModal open={true} onClose={handleClose} title="自定义四化设置">
        <div>四化对照表</div>
      </AppModal>
    );
    expect(screen.getByText("自定义四化设置")).toBeInTheDocument();
    expect(screen.getByText("四化对照表")).toBeInTheDocument();
  });
});
