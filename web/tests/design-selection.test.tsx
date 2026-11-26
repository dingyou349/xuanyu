import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  XQChip as Chip,
  XQSegmentedControl as SegmentedControl,
} from "../src/components/xq-ui";
import { TabNavigation as Tabs } from "../src/components/ui/tab-navigation";

describe("selection components", () => {
  it("Chip toggles", () => {
    const onChange = vi.fn();
    render(<Chip active onClick={onChange}>吉神</Chip>);
    fireEvent.click(screen.getByRole("button", { name: "吉神" }));
    expect(onChange).toHaveBeenCalledOnce();
  });
  it("SegmentedControl switches", () => {
    const onChange = vi.fn();
    render(<SegmentedControl value="input" onChange={onChange} options={[{ value: "input", label: "输入" }, { value: "result", label: "结果" }]} />);
    fireEvent.click(screen.getByRole("radio", { name: "结果" }));
    expect(onChange).toHaveBeenCalledWith("result");
  });
  it("Tabs changes active tab", () => {
    const onChange = vi.fn();
    render(<Tabs value="a" onValueChange={onChange} items={[{ value: "a", label: "档案" }, { value: "b", label: "设置" }]} />);
    fireEvent.click(screen.getByRole("tab", { name: "设置" }));
    expect(onChange).toHaveBeenCalledWith("b");
  });
});
