import { readFileSync } from "node:fs";
import { createRef, useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Checkbox } from "../src/components/ui/checkbox";

describe("基础复选框的表单与键盘协议", () => {
  it("行内标签可切换受控状态，禁用后不会提交或响应点击", () => {
    function Form() {
      const [checked, setChecked] = useState(false);
      const [disabled, setDisabled] = useState(false);
      return <form aria-label="选项">
        <label><Checkbox name="aspects" checked={checked} disabled={disabled} onCheckedChange={setChecked} />显示相位</label>
        <button type="button" onClick={() => setDisabled(true)}>禁用</button>
      </form>;
    }
    render(<Form />);
    const form = screen.getByRole("form", { name: "选项" }) as HTMLFormElement;
    const checkbox = screen.getByRole("checkbox", { name: "显示相位" });
    fireEvent.click(screen.getByText("显示相位"));
    expect(checkbox).toBeChecked();
    expect(new FormData(form).get("aspects")).toBe("on");
    fireEvent.click(screen.getByRole("button", { name: "禁用" }));
    fireEvent.click(screen.getByText("显示相位"));
    expect(checkbox).toBeChecked();
    expect(checkbox).toHaveAttribute("aria-disabled", "true");
    expect(new FormData(form).has("aspects")).toBe(false);
  });

  it("受控值在表单重置后与提交数据保持一致", () => {
    function Form() {
      const [checked, setChecked] = useState(false);
      return <form aria-label="受控选项">
        <label><Checkbox name="aspects" checked={checked} onCheckedChange={setChecked} />显示相位</label>
      </form>;
    }
    render(<Form />);
    const form = screen.getByRole("form", { name: "受控选项" }) as HTMLFormElement;
    fireEvent.click(screen.getByText("显示相位"));
    act(() => form.reset());
    expect(screen.getByRole("checkbox", { name: "显示相位" })).toBeChecked();
    expect(new FormData(form).get("aspects")).toBe("on");
  });

  it("非受控复选框在表单重置后恢复初始状态", () => {
    render(<form aria-label="初始选项">
      <label><Checkbox name="aspects" defaultChecked />显示相位</label>
    </form>);
    const form = screen.getByRole("form", { name: "初始选项" }) as HTMLFormElement;
    fireEvent.click(screen.getByText("显示相位"));
    expect(screen.getByRole("checkbox", { name: "显示相位" })).not.toBeChecked();
    act(() => form.reset());
    expect(screen.getByRole("checkbox", { name: "显示相位" })).toBeChecked();
    expect(new FormData(form).get("aspects")).toBe("on");
  });

  it("空格切换，Enter 提交表单而不切换", async () => {
    const submit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(<form onSubmit={submit}>
      <label><Checkbox name="aspects" />显示相位</label>
      <button type="submit">提交</button>
    </form>);
    const checkbox = screen.getByRole("checkbox", { name: "显示相位" });
    checkbox.focus();
    fireEvent.keyDown(checkbox, { key: " " });
    fireEvent.keyUp(checkbox, { key: " " });
    expect(checkbox).toBeChecked();
    await act(async () => { fireEvent.keyDown(checkbox, { key: "Enter" }); await Promise.resolve(); });
    expect(checkbox).toBeChecked();
    expect(submit).toHaveBeenCalledOnce();
  });

  it("真实表单输入不会被全局原生复选框样式显示出来", () => {
    const style = document.createElement("style");
    style.textContent = readFileSync("src/styles/base/native-controls.css", "utf8");
    document.head.appendChild(style);
    try {
      const ref = createRef<HTMLInputElement>();
      render(<form><label><Checkbox name="aspects" inputRef={ref} />显示相位</label></form>);
      expect(ref.current).toBeInstanceOf(HTMLInputElement);
      expect(window.getComputedStyle(ref.current!).opacity).toBe("0");
      expect(window.getComputedStyle(ref.current!).pointerEvents).toBe("none");
    } finally {
      style.remove();
    }
  });
});
