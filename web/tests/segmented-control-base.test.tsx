import React, { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RadioSegmentedControl } from "../src/components/shared";

describe("XQSegmentedControl", () => {
  it("uses one tab stop and moves selection with arrow keys, skipping disabled choices", async () => {
    const changed = vi.fn();
    function Example() {
      const [value, setValue] = useState(0);
      return <RadioSegmentedControl label="方式" value={value} onChange={(next) => {
        changed(next);
        setValue(next);
      }} options={[
        { value: 0, label: "默认" },
        { value: 1, label: "不可用", disabled: true },
        { value: 2, label: "自定义" },
      ]} />;
    }
    render(<Example />);
    const group = screen.getByRole("radiogroup", { name: "方式" });
    const first = screen.getByRole("radio", { name: "默认" });
    const blocked = screen.getByRole("radio", { name: "不可用" });
    const last = screen.getByRole("radio", { name: "自定义" });
    expect(group).toBeInTheDocument();
    expect(first).toHaveAttribute("tabindex", "0");
    expect(last).toHaveAttribute("tabindex", "-1");
    expect(blocked).toBeDisabled();

    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    await waitFor(() => expect(last).toHaveFocus());
    expect(last).toHaveAttribute("aria-checked", "true");
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed).toHaveBeenLastCalledWith(2);
    fireEvent.keyDown(last, { key: "ArrowRight" });
    await waitFor(() => expect(first).toHaveFocus());
    expect(first).toHaveAttribute("aria-checked", "true");
    expect(changed).toHaveBeenLastCalledWith(0);
  });

  it("selects an enabled option once on click and ignores disabled options", () => {
    const changed = vi.fn();
    render(<RadioSegmentedControl ariaLabel="语言" value="zh" onChange={changed} options={[
      { value: "zh", label: "中文" },
      { value: "en", label: "English" },
      { value: "off", label: "停用", disabled: true },
    ]} />);
    fireEvent.click(screen.getByRole("radio", { name: "English" }));
    fireEvent.click(screen.getByRole("radio", { name: "停用" }));
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed).toHaveBeenCalledWith("en");
  });
});
