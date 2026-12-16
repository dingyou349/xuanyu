import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { CheckboxField, SwitchField } from "../src/components/shared";

describe("共享表单控件", () => {
  it("复选框可由外部标签操作，并参与表单提交和重置", () => {
    const onChange = vi.fn();
    render(
      <form aria-label="排盘选项">
        <label htmlFor="include-aspects">显示相位</label>
        <CheckboxField id="include-aspects" name="includeAspects" defaultChecked onChange={onChange} />
      </form>,
    );
    const form = screen.getByRole("form", { name: "排盘选项" }) as HTMLFormElement;
    const checkbox = screen.getByRole("checkbox", { name: "显示相位" });
    expect(checkbox).toBeChecked();
    expect(new FormData(form).get("includeAspects")).toBe("on");
    fireEvent.click(screen.getByText("显示相位"));
    expect(checkbox).not.toBeChecked();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith(false);
    expect(new FormData(form).has("includeAspects")).toBe(false);
    act(() => form.reset());
    expect(checkbox).toBeChecked();
    expect(new FormData(form).get("includeAspects")).toBe("on");
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("开关的标签只触发一次，开关状态参与表单提交", () => {
    const onChange = vi.fn();
    render(
      <form aria-label="实时设置">
        <SwitchField name="realtime" label="即时排盘" onChange={onChange} />
      </form>,
    );
    const form = screen.getByRole("form", { name: "实时设置" }) as HTMLFormElement;
    const toggle = screen.getByRole("switch", { name: "即时排盘" });
    expect(toggle).not.toBeChecked();
    fireEvent.click(screen.getByText("即时排盘"));
    expect(toggle).toBeChecked();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(new FormData(form).get("realtime")).toBe("on");
    act(() => form.reset());
    expect(toggle).not.toBeChecked();
    expect(new FormData(form).has("realtime")).toBe(false);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("表单重置不会覆盖受控开关的当前值", () => {
    const fields = (checked: boolean) => <form aria-label="受控选项"><CheckboxField name="aspects" label="相位" checked={checked} /><SwitchField name="realtime" label="即时" checked={checked} /></form>;
    const { rerender } = render(fields(false));
    rerender(fields(true));
    const form = screen.getByRole("form", { name: "受控选项" }) as HTMLFormElement;
    act(() => form.reset());
    expect(screen.getByRole("checkbox", { name: "相位" })).toBeChecked();
    expect(screen.getByRole("switch", { name: "即时" })).toBeChecked();
    expect(new FormData(form).get("aspects")).toBe("on");
    expect(new FormData(form).get("realtime")).toBe("on");
  });

  it("受控与禁用状态不会因点击而脱离调用方", () => {
    const onCheckbox = vi.fn();
    const onSwitch = vi.fn();
    const { rerender } = render(<><CheckboxField label="固定复选" checked={false} onChange={onCheckbox} /><SwitchField label="固定开关" checked={false} onChange={onSwitch} /></>);
    fireEvent.click(screen.getByRole("checkbox", { name: "固定复选" }));
    fireEvent.click(screen.getByRole("switch", { name: "固定开关" }));
    expect(onCheckbox).toHaveBeenCalledOnce();
    expect(onSwitch).toHaveBeenCalledOnce();
    expect(screen.getByRole("checkbox", { name: "固定复选" })).not.toBeChecked();
    expect(screen.getByRole("switch", { name: "固定开关" })).not.toBeChecked();
    rerender(<><CheckboxField label="固定复选" checked disabled onChange={onCheckbox} /><SwitchField label="固定开关" checked disabled onChange={onSwitch} /></>);
    fireEvent.click(screen.getByRole("checkbox", { name: "固定复选" }));
    fireEvent.click(screen.getByRole("switch", { name: "固定开关" }));
    expect(onCheckbox).toHaveBeenCalledOnce();
    expect(onSwitch).toHaveBeenCalledOnce();
    expect(screen.getByRole("checkbox", { name: "固定复选" })).toBeChecked();
    expect(screen.getByRole("switch", { name: "固定开关" })).toBeChecked();
  });

  it("复选框支持半选态（indeterminate）并正确暴露 aria-checked=mixed", () => {
    render(<CheckboxField label="全选相位" indeterminate />);
    const checkbox = screen.getByRole("checkbox", { name: "全选相位" });
    expect(checkbox).toHaveAttribute("aria-checked", "mixed");
    expect(checkbox).toHaveAttribute("data-indeterminate");
  });
});
