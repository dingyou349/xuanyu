import { useRef, useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppModal, FieldSelect } from "../src/components/shared";

describe("共享选择器", () => {
  it.each([false, true])("标签、密度和提示由共享字段展示（可搜索：%s）", (searchable) => {
    const props = {
      id: "chart-method",
      label: "起盘方法",
      density: "compact" as const,
      searchable,
      options: [{ value: "default", label: "通用" }],
      hint: "使用档案的默认口径",
      "aria-describedby": "method-note",
    };
    const view = render(<><p id="method-note">计算说明</p><FieldSelect {...props} /></>);
    const control = screen.getByRole("combobox", { name: "起盘方法" });
    const field = control.closest('[data-slot="select-field"]');
    expect(field).toHaveClass("xy-field");
    expect(field).toHaveAttribute("data-field-density", "compact");
    expect(field?.querySelector('label[for="chart-method"]')).toHaveAttribute("data-slot", "field-label");
    expect(control).toHaveAccessibleDescription("计算说明 使用档案的默认口径");

    view.rerender(<><p id="method-note">计算说明</p><FieldSelect {...props} ariaLabel="太乙起盘方法" /></>);
    expect(control).toHaveAccessibleName("太乙起盘方法");
    expect(field?.querySelector('label[for="chart-method"]')).toHaveTextContent("起盘方法");

    view.rerender(<><p id="method-note">计算说明</p><FieldSelect {...props} label={undefined} ariaLabel="起盘方法" error="口径不可用" /></>);
    expect(control.closest('[data-slot="select-field"]')?.querySelector("label")).toBeNull();
    expect(control).toHaveAccessibleName("起盘方法");
    expect(control).toHaveAccessibleDescription("计算说明 口径不可用");
    expect(control).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByText("使用档案的默认口径")).toBeNull();

    view.rerender(<><p id="method-note">计算说明</p><FieldSelect {...props} label={undefined} ariaLabel="起盘方法" hint={undefined} /></>);
    expect(screen.getByRole("combobox", { name: "起盘方法" })).toBe(control);
    expect(control).toHaveAccessibleDescription("计算说明");
  });

  it.each([false, true])("多段选项保留完整可访问名称（可搜索：%s）", async (searchable) => {
    const changed = vi.fn();
    const name = "恒星黄道 · User · 自定义历元和岁差角";
    render(<FieldSelect label="黄道" searchable={searchable} defaultValue="tropical" onChange={changed} wrapValue options={[
      { value: "tropical", label: "回归黄道" }, { value: "sidereal:user", label: name },
    ]} />);
    fireEvent.click(screen.getByRole("combobox", { name: "黄道" }));
    const options = await screen.findAllByRole("option");
    const option = options.find(item => item.textContent === name)!;
    expect(option).toHaveAccessibleName(name);
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
    expect(changed).toHaveBeenCalledExactlyOnceWith("sidereal:user");
    expect(screen.getByRole("combobox", { name: "黄道" })).toHaveAttribute("data-wrap-value", "true");
    expect(screen.getByText(name)).toHaveClass("whitespace-normal");
  });

  it.each([false, true])("选项暂时缺失时不伪装成第一项，并保留实际表单值（可搜索：%s）", async (searchable) => {
    const changed = vi.fn();
    const { rerender } = render(<form aria-label="档案选择"><FieldSelect label="档案" name="source" searchable={searchable}
      value="deleted" onChange={changed} options={[{ value: "", label: "不挂载盘面" }, { value: "available", label: "可用档案" }]} /></form>);
    const form = screen.getByRole("form", { name: "档案选择" }) as HTMLFormElement;
    const control = screen.getByRole("combobox", { name: "档案" });
    expect(control).toHaveTextContent("当前选项不可用");
    expect(new FormData(form).get("source")).toBe("deleted");
    expect(changed).not.toHaveBeenCalled();
    fireEvent.click(control);
    const option = await screen.findByRole("option", { name: "可用档案" });
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
    expect(changed).toHaveBeenCalledWith("available");
    expect(control).toHaveTextContent("当前选项不可用");

    rerender(<form aria-label="档案选择"><FieldSelect label="档案" name="source" searchable={searchable}
      value="deleted" onChange={changed} options={[{ value: "", label: "不挂载盘面" }, { value: "deleted", label: "已恢复档案" }]} /></form>);
    expect(control).toHaveTextContent("已恢复档案");
    expect(new FormData(form).get("source")).toBe("deleted");
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("搜索选择器可把选项放在所属编辑区域中", async () => {
    const changed = vi.fn();
    function NestedField() {
      const container = useRef<HTMLDivElement>(null);
      return <div role="dialog" aria-label="嵌套编辑器" ref={container}><FieldSelect searchable label="目标" portalContainer={container}
        defaultValue="a" onChange={changed} options={[{ value: "a", label: "甲" }, { value: "b", label: "乙" }]} /></div>;
    }
    render(<NestedField />);
    const editor = screen.getByRole("dialog", { name: "嵌套编辑器" });
    fireEvent.click(within(editor).getByRole("combobox", { name: "目标" }));
    const search = await within(editor).findByRole("combobox", { name: "搜索…" });
    fireEvent.change(search, { target: { value: "乙" } });
    fireEvent.click(within(editor).getByRole("option", { name: "乙" }));
    expect(changed).toHaveBeenCalledWith("b");
    expect(within(editor).getByRole("combobox", { name: "目标" })).toHaveTextContent("乙");
  });

  it("关联可见标签并提交数值零，选择时只通知一次", async () => {
    const changed = vi.fn();
    function Field() {
      const [value, setValue] = useState(1);
      return <form aria-label="宫制表单"><FieldSelect id="house-system" label="分宫制" name="house" value={value} onChange={(next) => { changed(next); setValue(next); }} options={[
        { value: 1, label: "Alcabitius" }, { value: 0, label: "Whole Sign", shortLabel: "整宫" },
      ]} /></form>;
    }
    render(<Field />);
    const form = screen.getByRole("form", { name: "宫制表单" }) as HTMLFormElement;
    const control = screen.getByRole("combobox", { name: "分宫制" });
    expect(control).toHaveAttribute("id", "house-system");
    expect(new FormData(form).get("house")).toBe("1");
    fireEvent.click(control);
    const option = await screen.findByRole("option", { name: "Whole Sign" });
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed).toHaveBeenCalledWith(0);
    expect(control).toHaveTextContent("整宫");
    expect(new FormData(form).get("house")).toBe("0");
    expect(form.querySelector("select")).toBeNull();
  });

  it("支持键盘选取、跳过禁用项并在关闭后恢复焦点", async () => {
    const changed = vi.fn();
    render(<FieldSelect label="技法" defaultValue="a" onChange={changed} options={[
      { value: "a", label: "甲" }, { value: "b", label: "乙", disabled: true }, { value: "c", label: "丙" },
    ]} />);
    const control = screen.getByRole("combobox", { name: "技法" });
    control.focus();
    fireEvent.keyDown(control, { key: "ArrowDown" });
    const first = await screen.findByRole("option", { name: "甲" });
    await waitFor(() => expect(first).toHaveFocus());
    fireEvent.keyDown(first, { key: "End" });
    const last = screen.getByRole("option", { name: "丙" });
    await waitFor(() => expect(last).toHaveFocus());
    fireEvent.keyDown(last, { key: "Enter" });
    fireEvent.keyUp(last, { key: "Enter" });
    await waitFor(() => expect(changed).toHaveBeenCalledWith("c"));
    expect(changed).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(control).toHaveFocus());
    fireEvent.keyDown(control, { key: "ArrowDown" });
    await screen.findByRole("option", { name: "甲" });
    fireEvent.keyDown(document.activeElement || control, { key: "Escape" });
    await waitFor(() => expect(control).toHaveFocus());
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("搜索分组选项的名称、简称、说明和值，重新打开时清空搜索", async () => {
    const changed = vi.fn();
    render(<FieldSelect label="牌阵" name="spread" searchable searchPlaceholder="搜索牌阵…" defaultValue="past" onChange={changed} groups={[
      { header: "基础", options: [{ value: "past", label: "过去现在未来" }] },
      { header: "高级", options: [{ value: "cross", label: "凯尔特十字", shortLabel: "十字", desc: "经典展开" }, { value: "star", label: "星形", disabled: true }] },
    ]} />);
    const control = screen.getByRole("combobox", { name: "牌阵" });
    fireEvent.click(control);
    const search = await screen.findByRole("combobox", { name: "搜索牌阵…" });
    fireEvent.change(search, { target: { value: "经典" } });
    expect(await screen.findByRole("option", { name: "凯尔特十字" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "过去现在未来" })).not.toBeInTheDocument();
    expect(screen.getByText("高级")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("option", { name: "凯尔特十字" }));
    expect(changed).toHaveBeenCalledWith("cross");
    expect(control).toHaveTextContent("十字");
    await waitFor(() => expect(control).toHaveFocus());
    fireEvent.click(control);
    const reopened = await screen.findByRole("combobox", { name: "搜索牌阵…" });
    expect(reopened).toHaveValue("");
    fireEvent.change(reopened, { target: { value: "不存在" } });
    expect(await screen.findByText("无匹配选项")).toBeInTheDocument();
  });

  it("无受控值时保留空字符串默认值、表单重置和禁用状态", async () => {
    const changed = vi.fn();
    render(<form aria-label="选项表单"><FieldSelect label="默认规则" name="rule" defaultValue="" onChange={changed} options={[
      { value: "", label: "核心默认" }, { value: "custom", label: "自定义" },
    ]} /><FieldSelect label="锁定规则" name="locked" disabled defaultValue="a" options={[{ value: "a", label: "甲" }]} /></form>);
    const form = screen.getByRole("form", { name: "选项表单" }) as HTMLFormElement;
    const control = screen.getByRole("combobox", { name: "默认规则" });
    expect(new FormData(form).get("rule")).toBe("");
    expect(new FormData(form).has("locked")).toBe(false);
    expect(screen.getByRole("combobox", { name: "锁定规则" })).toBeDisabled();
    fireEvent.click(control);
    const custom = await screen.findByRole("option", { name: "自定义" });
    fireEvent.pointerDown(custom, { pointerType: "mouse" });
    fireEvent.click(custom);
    expect(new FormData(form).get("rule")).toBe("custom");
    act(() => form.reset());
    expect(control).toHaveTextContent("核心默认");
    expect(new FormData(form).get("rule")).toBe("");
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("在对话框内选择后保留对话框，Escape 先关闭菜单再关闭对话框", async () => {
    const close = vi.fn();
    const changed = vi.fn();
    render(<AppModal open title="设置" onClose={close}>
      <FieldSelect label="规则" defaultValue="a" onChange={changed} options={[
        { value: "a", label: "甲" }, { value: "b", label: "乙" },
      ]} />
    </AppModal>);
    const control = screen.getByRole("combobox", { name: "规则" });
    fireEvent.click(control);
    const option = await screen.findByRole("option", { name: "乙" });
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
    expect(changed).toHaveBeenCalledWith("b");
    expect(screen.getByRole("dialog", { name: "设置" })).toBeInTheDocument();
    fireEvent.click(control);
    await screen.findByRole("option", { name: "甲" });
    fireEvent.keyDown(document.activeElement || control, { key: "Escape" });
    await waitFor(() => expect(control).toHaveFocus());
    expect(close).not.toHaveBeenCalled();
    fireEvent.keyDown(control, { key: "Escape" });
    expect(close).toHaveBeenCalledTimes(1);
  });
});
