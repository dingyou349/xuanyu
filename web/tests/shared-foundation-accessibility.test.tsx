import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CheckboxField, NumberInput, SearchInput, FieldSelect, SwitchField } from "../src/components/shared";
import { ProfilePage } from "../src/pages/profile/ProfilePage";
import { DEFAULT_PROFILES } from "../src/profile/profileManager";

const options = [{ value: "a", label: "甲" }, { value: "b", label: "乙" }];

describe("共享控件的无障碍与表单行为", () => {
  it("个人页每个页签指向对应面板，面板由当前页签命名", () => {
    render(<ProfilePage session={null} generation={1} activeProfile={DEFAULT_PROFILES[0]} theme="ink" appVersion="test"
      onLogin={() => {}} onLogout={async () => {}} onOpen={() => {}} onSave={() => {}}
      onOpenProfileModal={() => {}} onThemeChange={() => {}} onOpenAbout={() => {}} onOpenLegal={() => {}} />);
    const tabs = screen.getAllByRole("tab");
    const panelIds = tabs.map(tab => tab.getAttribute("aria-controls"));
    expect(panelIds.every(Boolean)).toBe(true);
    expect(new Set(panelIds).size).toBe(tabs.length);
    for (const tab of tabs) {
      const panel = document.getElementById(tab.getAttribute("aria-controls")!);
      expect(panel).toHaveAttribute("role", "tabpanel");
      expect(panel).toHaveAttribute("aria-labelledby", tab.id);
    }
    const first = screen.getByRole("tab", { name: "我的关系册" });
    first.focus();
    fireEvent.keyDown(first, { key: "End" });
    const selected = screen.getByRole("tab", { name: "先贤案例" });
    expect(selected).toHaveFocus();
    expect(selected).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "先贤案例" })).toHaveAttribute("id", selected.getAttribute("aria-controls"));
  });

  it.each([false, true])("选择器关联错误和外部说明（searchable=%s）", (searchable) => {
    const view = render(<><p id="context">选择用于保存的规则</p><FieldSelect searchable={searchable} label="规则" options={options}
      error="请选择有效规则" aria-describedby="context" /></>);
    const control = screen.getByRole("combobox", { name: "规则" });
    expect(control).toHaveAttribute("aria-invalid", "true");
    expect(control).toHaveAccessibleDescription("选择用于保存的规则 请选择有效规则");
    view.rerender(<><p id="context">选择用于保存的规则</p><FieldSelect searchable={searchable} label="规则" options={options}
      hint="可随时更改" aria-describedby="context" /></>);
    expect(control).not.toHaveAttribute("aria-invalid", "true");
    expect(control).toHaveAccessibleDescription("选择用于保存的规则 可随时更改");
  });

  it("无文字开关可由调用方提供名称", () => {
    render(<SwitchField ariaLabel="即时排盘" />);
    expect(screen.getByRole("switch", { name: "即时排盘" })).not.toBeChecked();
  });

  it("包含元素的开关标签仍能命名并切换控件", () => {
    render(<SwitchField label={<strong>即时排盘</strong>} />);
    const control = screen.getByRole("switch", { name: "即时排盘" });
    fireEvent.click(screen.getByText("即时排盘"));
    expect(control).toBeChecked();
  });

  it.each([false, true])("复选框主标签命名，副文案作为说明（element=%s）", (element) => {
    render(<CheckboxField label={element ? <strong>自动沉淀候选</strong> : "自动沉淀候选"}
      subtitle="确认后才会注入" />);
    const control = screen.getByRole("checkbox");
    expect(control).toHaveAccessibleName("自动沉淀候选");
    expect(control).toHaveAccessibleDescription("确认后才会注入");
    fireEvent.click(screen.getByText("自动沉淀候选"));
    expect(control).toBeChecked();
  });

  it("复选框保留显式名称和可见说明", () => {
    render(<CheckboxField label="启用" subtitle="仅在当前浏览器保存" ariaLabel="启用本机记忆" />);
    expect(screen.getByRole("checkbox", { name: "启用本机记忆" }))
      .toHaveAccessibleDescription("仅在当前浏览器保存");
  });

  it.each([false, true])("取消的重置保留用户选择（searchable=%s）", async (searchable) => {
    render(<form aria-label="设置" onReset={event => event.preventDefault()}>
      <FieldSelect searchable={searchable} label="规则" name="rule" defaultValue="a" options={options} />
      <CheckboxField label="相位" name="aspects" />
      <SwitchField label="即时" name="live" />
    </form>);
    const form = screen.getByRole("form", { name: "设置" }) as HTMLFormElement;
    const select = screen.getByRole("combobox", { name: "规则" });
    fireEvent.click(select);
    const second = await screen.findByRole("option", { name: "乙" });
    fireEvent.pointerDown(second, { pointerType: "mouse" });
    fireEvent.click(second);
    fireEvent.click(screen.getByRole("checkbox", { name: "相位" }));
    fireEvent.click(screen.getByRole("switch", { name: "即时" }));
    await act(async () => { form.reset(); await Promise.resolve(); });
    expect(select).toHaveTextContent("乙");
    expect(screen.getByRole("checkbox", { name: "相位" })).toBeChecked();
    expect(screen.getByRole("switch", { name: "即时" })).toBeChecked();
    expect(new FormData(form).get("rule")).toBe("b");
    expect(new FormData(form).get("aspects")).toBe("on");
    expect(new FormData(form).get("live")).toBe("on");
  });

  it("数字输入响应原生表单重置", async () => {
    render(<form aria-label="参数"><NumberInput aria-label="步数" name="steps" defaultValue={2} /></form>);
    const form = screen.getByRole("form", { name: "参数" }) as HTMLFormElement;
    fireEvent.click(screen.getByRole("button", { name: "增加数值" }));
    expect(screen.getByRole("spinbutton", { name: "步数" })).toHaveValue(3);
    await act(async () => { form.reset(); await Promise.resolve(); });
    expect(screen.getByRole("spinbutton", { name: "步数" })).toHaveValue(2);
    expect(new FormData(form).get("steps")).toBe("2");
  });

  it("停止传播但未取消的表单重置仍能还原控件", async () => {
    render(<form aria-label="参数" onReset={event => event.stopPropagation()}>
      <CheckboxField label="相位" defaultChecked />
      <NumberInput aria-label="步数" defaultValue={2} />
    </form>);
    const form = screen.getByRole("form", { name: "参数" }) as HTMLFormElement;
    fireEvent.click(screen.getByRole("checkbox", { name: "相位" }));
    fireEvent.click(screen.getByRole("button", { name: "增加数值" }));
    await act(async () => { form.reset(); await Promise.resolve(); });
    expect(screen.getByRole("checkbox", { name: "相位" })).toBeChecked();
    expect(screen.getByRole("spinbutton", { name: "步数" })).toHaveValue(2);
  });

  it("输入法组合中的 Enter 不触发搜索，取消键盘事件也不会搜索", () => {
    const search = vi.fn();
    render(<SearchInput aria-label="搜索" onSearch={search} onKeyDown={event => {
      if (event.key === "Enter" && event.currentTarget.value === "拦截") event.preventDefault();
    }} />);
    const input = screen.getByRole("textbox", { name: "搜索" });
    fireEvent.change(input, { target: { value: "输入中" } });
    fireEvent.keyDown(input, { key: "Enter", isComposing: true, keyCode: 229 });
    expect(search).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "拦截" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(search).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "完成" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(search).toHaveBeenCalledOnce();
    expect(search).toHaveBeenCalledWith("完成");
  });
});
