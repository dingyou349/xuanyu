import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FormField, NumberInput, SearchInput, SidebarSection } from "../src/components/shared";
import { NumberDraftInput } from "../src/components/ui/number-field";

describe("统一基础控件的使用契约", () => {
  it.each(["blur", "enter"] as const)("%s 数值模式的方向键只改草稿，确认时才提交", mode => {
    const commit = vi.fn();
    render(<NumberDraftInput aria-label="确认值" value={12} commitOn={mode} onCommit={commit} />);
    const input = screen.getByRole("spinbutton", { name: "确认值" });
    fireEvent.keyDown(input, {key:"ArrowUp"});
    expect(input).toHaveValue("13");
    expect(commit).not.toHaveBeenCalled();
    if (mode === "enter") {
      fireEvent.blur(input);
      expect(commit).not.toHaveBeenCalled();
      fireEvent.keyDown(input, {key:"Enter"});
    } else fireEvent.blur(input);
    expect(commit.mock.calls).toEqual([[13]]);
  });

  it("仅即时回调的受控字段在确认夹取后同步显示与业务值", () => {
    function Example() {
      const [value,setValue] = useState(12);
      return <><NumberDraftInput aria-label="即时经度" value={value} max={180} onValueChange={setValue}/><output aria-label="业务值">{value}</output></>;
    }
    render(<Example/>);
    const input = screen.getByRole("spinbutton", {name:"即时经度"});
    fireEvent.change(input, {target:{value:"181"}});
    expect(screen.getByLabelText("业务值")).toHaveTextContent("12");
    fireEvent.blur(input);
    expect(input).toHaveValue("180");
    expect(screen.getByLabelText("业务值")).toHaveTextContent("180");
  });
  it("数值草稿保留负号和小数中间态，只在确认时夹取范围", () => {
    const commit = vi.fn();
    render(<NumberDraftInput aria-label="经度草稿" value={12} min={-180} max={180} onCommit={commit} />);
    const input = screen.getByRole("spinbutton", { name: "经度草稿" });
    fireEvent.change(input, { target: { value: "-" } });
    expect(input).toHaveValue("-");
    expect(commit).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "-181.5" } });
    expect(input).toHaveValue("-181.5");
    fireEvent.blur(input);
    expect(commit).toHaveBeenCalledWith(-180);
    expect(input).toHaveValue("-180");
  });

  it("即时数值通知不吞掉空草稿，无效确认恢复原值", () => {
    const change = vi.fn(), commit = vi.fn();
    render(<NumberDraftInput aria-label="物数" value={1} min={1} max={9999} onValueChange={change} onCommit={commit} />);
    const input = screen.getByRole("spinbutton", { name: "物数" });
    fireEvent.change(input, { target: { value: "" } });
    expect(input).toHaveValue("");
    expect(change).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(input).toHaveValue("1");
    expect(commit).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "23" } });
    expect(change).toHaveBeenCalledWith(23);
  });

  it("受控即时值回传时保留输入中的小数点", () => {
    function Example() {
      const [value, setValue] = useState(1);
      return <NumberDraftInput aria-label="策数" value={value} onValueChange={setValue} onCommit={setValue} />;
    }
    render(<Example />);
    const input = screen.getByRole("spinbutton", { name: "策数" });
    fireEvent.change(input, { target: { value: "2." } });
    expect(input).toHaveValue("2.");
    fireEvent.change(input, { target: { value: "2.5" } });
    expect(input).toHaveValue("2.5");
  });

  it("显式确认模式在失焦时保留草稿，回车确认并保持表单字段", () => {
    const commit = vi.fn();
    render(<form aria-label="参数"><NumberDraftInput name="year" aria-label="年份" value={2000} commitOn="enter" onCommit={commit} /></form>);
    const input = screen.getByRole("spinbutton", { name: "年份" });
    fireEvent.change(input, { target: { value: "-44" } });
    fireEvent.blur(input);
    expect(commit).not.toHaveBeenCalled();
    expect(new FormData(screen.getByRole("form", { name: "参数" }) as HTMLFormElement).get("year")).toBe("-44");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(commit).toHaveBeenCalledOnce();
    expect(commit).toHaveBeenCalledWith(-44);
  });
  it("受控搜索在回车时提交屏幕上当前的内容", () => {
    const search = vi.fn();
    function Example() {
      const [value, setValue] = useState("北京");
      return <SearchInput aria-label="搜索地点" value={value} onChange={(event) => setValue(event.target.value)} onSearch={search} />;
    }
    render(<Example />);
    const input = screen.getByRole("textbox", { name: "搜索地点" });
    fireEvent.change(input, { target: { value: "上海" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(search).toHaveBeenCalledOnce();
    expect(search).toHaveBeenCalledWith("上海");
  });

  it("非受控搜索保留初始内容并在回车时提交修改后的值", () => {
    const search = vi.fn();
    render(<SearchInput aria-label="搜索技法" defaultValue="本命" onSearch={search} />);
    const input = screen.getByRole("textbox", { name: "搜索技法" });
    expect(input).toHaveValue("本命");
    fireEvent.change(input, { target: { value: "推运" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(search).toHaveBeenCalledWith("推运");
  });

  it("字段保留清晰的标签，并把提示和错误关联到输入控件", () => {
    const view = render(<FormField label="地点" name="location" hint="输入出生城市" />);
    let input = screen.getByRole("textbox", { name: "地点" });
    expect(input).toHaveAccessibleDescription("输入出生城市");
    view.rerender(<FormField label="地点" name="location" error="请选择城市" hint="输入出生城市" />);
    input = screen.getByRole("textbox", { name: "地点" });
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("请选择城市");
    expect(screen.queryByText("输入出生城市")).not.toBeInTheDocument();
  });

  it("自定义字段控件仍可通过字段标签访问", () => {
    render(<FormField label="备注" name="note"><textarea /></FormField>);
    expect(screen.getByRole("textbox", { name: "备注" })).toBeInTheDocument();
  });

  it("数值输入的步进操作遵守上下限并通知调用方", () => {
    const onChange = vi.fn();
    render(<NumberInput aria-label="时区偏移" defaultValue={1} min={0} max={2} onChange={onChange} />);
    const input = screen.getByRole("spinbutton", { name: "时区偏移" });
    fireEvent.click(screen.getByRole("button", { name: "增加数值" }));
    expect(input).toHaveValue(2);
    expect(screen.getByRole("button", { name: "增加数值" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "减少数值" }));
    expect(input).toHaveValue(1);
    expect(onChange.mock.calls).toEqual([[2], [1]]);
  });

  it("折叠按钮关联其面板，关闭后仍保留面板内未提交的数据", () => {
    render(<SidebarSection title="基本参数"><label>备注<input defaultValue="初始" /></label></SidebarSection>);
    const trigger = screen.getByRole("button", { name: "基本参数" });
    const panelId = trigger.getAttribute("aria-controls");
    expect(panelId).toBeTruthy();
    expect(document.getElementById(panelId!)).toContainElement(screen.getByRole("textbox", { name: "备注" }));
    fireEvent.change(screen.getByRole("textbox", { name: "备注" }), { target: { value: "保留的草稿" } });
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(trigger);
    expect(screen.getByRole("textbox", { name: "备注" })).toHaveValue("保留的草稿");
  });
});
