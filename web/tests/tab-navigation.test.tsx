import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TabNavigation } from "../src/components/ui/tab-navigation";

describe("共享页签导航", () => {
  it("保留选中项、面板关联、键盘循环和重复选择回调", async () => {
    const changed = vi.fn();
    function Example() {
      const [value, setValue] = useState("first");
      return <TabNavigation aria-label="信息分类" value={value} onValueChange={(next) => {
        changed(next);
        setValue(next);
      }} items={[
        { value: "first", label: "信息", id: "info-tab", controlsId: "info-panel" },
        { value: "second", label: "相位", id: "aspect-tab", controlsId: "aspect-panel" },
      ]} />;
    }
    render(<Example />);
    const first = screen.getByRole("tab", { name: "信息" });
    const second = screen.getByRole("tab", { name: "相位" });
    expect(screen.getByRole("tablist", { name: "信息分类" })).toBeInTheDocument();
    expect(first).toHaveAttribute("aria-controls", "info-panel");
    expect(first).toHaveClass("is-active");
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    await waitFor(() => expect(second).toHaveFocus());
    await waitFor(() => expect(second).toHaveAttribute("aria-selected", "true"));
    expect(second).toHaveAttribute("aria-controls", "aspect-panel");
    fireEvent.keyDown(second, { key: "End" });
    fireEvent.keyDown(second, { key: "ArrowRight" });
    await waitFor(() => expect(first).toHaveFocus());
    await waitFor(() => expect(first).toHaveAttribute("aria-selected", "true"));
    fireEvent.click(first);
    expect(changed).toHaveBeenLastCalledWith("first");
  });

  it("方向键跳过禁用项", () => {
    const changed = vi.fn();
    render(<TabNavigation aria-label="选项" value="first" onValueChange={changed} items={[
      { value: "first", label: "甲" },
      { value: "disabled", label: "乙", disabled: true },
      { value: "last", label: "丙" },
    ]} />);
    const first = screen.getByRole("tab", { name: "甲" });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    expect(changed).toHaveBeenCalledWith("last");
    expect(screen.getByRole("tab", { name: "丙" })).toHaveFocus();
  });
});
