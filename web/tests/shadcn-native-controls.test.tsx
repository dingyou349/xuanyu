import { createRef, useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "../src/components/ui/button";
import { Input } from "../src/components/ui/input";
import { NativeSelect } from "../src/components/ui/native-select";
import { NativeSelectField } from "../src/components/shared";

describe("原生表单控件契约", () => {
  it("下拉字段保留标签、错误说明和表单提交值", () => {
    const submitted = vi.fn();
    render(
      <form onSubmit={(event) => { event.preventDefault(); submitted(new FormData(event.currentTarget).get("city")); }}>
        <NativeSelectField label="城市" name="city" defaultValue="beijing" error="请选择城市">
          <option value="beijing">北京</option><option value="shanghai">上海</option>
        </NativeSelectField>
        <Button unstyled type="submit">提交</Button>
      </form>,
    );
    const select = screen.getByRole("combobox", { name: "城市" });
    expect(select).toHaveAttribute("data-native-dropdown");
    expect(select).toHaveAccessibleDescription("请选择城市");
    fireEvent.change(select, { target: { value: "shanghai" } });
    fireEvent.click(screen.getByRole("button", { name: "提交" }));
    expect(submitted).toHaveBeenCalledWith("shanghai");
  });

  it("多选控件保留原生多行、引用与表单值", () => {
    const ref = createRef<HTMLSelectElement>();
    const submitted = vi.fn();
    render(<form onSubmit={(event) => { event.preventDefault(); submitted(new FormData(event.currentTarget).getAll("tags")); }}>
      <NativeSelect unstyled ref={ref} name="tags" aria-label="标签" multiple size={3} defaultValue={["a", "b"]}>
        <option value="a">甲</option><option value="b">乙</option><option value="c">丙</option>
      </NativeSelect>
      <Button unstyled type="submit">提交</Button>
    </form>);
    const select = screen.getByRole("listbox", { name: "标签" });
    expect(ref.current).toBe(select);
    expect(select).not.toHaveAttribute("data-native-dropdown");
    expect(select).toHaveAttribute("size", "3");
    fireEvent.click(screen.getByRole("button", { name: "提交" }));
    expect(submitted).toHaveBeenCalledWith(["a", "b"]);
  });

  it("默认样式的多行选择不显示单选下拉箭头", () => {
    render(<NativeSelect multiple size={3} aria-label="标签" defaultValue={["a"]}>
      <option value="a">甲</option><option value="b">乙</option>
    </NativeSelect>);
    const select = screen.getByRole("listbox", { name: "标签" });
    expect(select).toHaveAttribute("size", "3");
    expect(select).toHaveClass("h-auto");
    expect(select).not.toHaveAttribute("data-native-dropdown");
  });

  it("默认样式的单选下拉保留实际 select 并使用共享菜单外观", () => {
    render(<NativeSelect aria-label="纪元" size={1} defaultValue="AD">
      <option value="AD">公元</option><option value="BC">公元前</option>
    </NativeSelect>);
    const select = screen.getByLabelText("纪元");
    expect(select).toBeInstanceOf(HTMLSelectElement);
    expect(select).toHaveAttribute("data-native-dropdown");
    expect(select).toHaveValue("AD");
  });

  it("原生菜单打开时 Escape 留给浏览器关闭菜单", () => {
    const parentKey = vi.fn(), fieldKey = vi.fn();
    render(<div onKeyDown={parentKey}>
      <NativeSelect unstyled aria-label="纪元" onKeyDown={fieldKey}><option>公元</option></NativeSelect>
    </div>);
    const select = screen.getByRole("combobox", { name: "纪元" });
    const match = vi.spyOn(select, "matches").mockReturnValue(true);
    vi.stubGlobal("CSS", { supports: () => true });
    try {
      expect(fireEvent.keyDown(select, { key: "Escape" })).toBe(true);
      expect(fieldKey).toHaveBeenCalledTimes(1);
      expect(parentKey).not.toHaveBeenCalled();
      match.mockReturnValue(false);
      fireEvent.keyDown(select, { key: "Escape" });
      expect(parentKey).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
      match.mockRestore();
    }
  });

  it("输入原语保留复选、隐藏字段和原生表单值", () => {
    const ref = createRef<HTMLInputElement>();
    const submitted = vi.fn();
    function Example() {
      const [checked, setChecked] = useState(false);
      return <form onSubmit={(event) => { event.preventDefault(); submitted(Object.fromEntries(new FormData(event.currentTarget))); }}>
        <label>启用<Input unstyled ref={ref} type="checkbox" name="enabled" checked={checked} onChange={(event) => setChecked(event.currentTarget.checked)} /></label>
        <Input unstyled type="hidden" name="token" value="原值" />
        <Button unstyled type="submit">提交</Button>
      </form>;
    }
    render(<Example />);
    const checkbox = screen.getByRole("checkbox", { name: "启用" });
    expect(ref.current).toBe(checkbox);
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole("button", { name: "提交" }));
    expect(checkbox).toBeChecked();
    expect(submitted).toHaveBeenCalledWith({ enabled: "on", token: "原值" });
  });
});
