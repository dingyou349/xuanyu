import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ToggleChip, FilterChip } from "../src/components/shared";
import { TabNavigation } from "../src/components/ui/tab-navigation";

describe("shared selection controls", () => {
  it("preserves chip and filter state without submitting the surrounding form", () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    const onDisabled = vi.fn();
    function Form() {
      const [chip, setChip] = useState(false);
      const [filter, setFilter] = useState(true);
      return (
        <form onSubmit={onSubmit}>
          <ToggleChip active={chip} onClick={() => setChip(!chip)}>标签</ToggleChip>
          <FilterChip checked={filter} onChange={setFilter} label="相位线" />
          <FilterChip checked={false} onChange={onDisabled} label="禁用筛选" disabled />
          <button type="submit">提交</button>
        </form>
      );
    }
    render(<Form />);
    const chip = screen.getByRole("button", { name: "标签" });
    const filter = screen.getByRole("checkbox", { name: "相位线" });
    expect(chip).toHaveAttribute("aria-pressed", "false");
    expect(filter).toHaveAttribute("aria-checked", "true");
    fireEvent.click(chip);
    fireEvent.click(filter);
    fireEvent.click(screen.getByRole("checkbox", { name: "禁用筛选" }));
    expect(chip).toHaveAttribute("aria-pressed", "true");
    expect(filter).toHaveAttribute("aria-checked", "false");
    expect(onDisabled).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "提交" }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("keeps the selected tab and keyboard focus in sync, including wrap and Home/End", async () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    function Form() {
      const [tab, setTab] = useState("a");
      return (
        <form onSubmit={onSubmit}>
          <TabNavigation aria-label="档案分类" value={tab} onValueChange={setTab} items={[
            { value: "a", label: "用户档案" },
            { value: "b", label: "命盘档案" },
            { value: "c", label: "设置" },
          ]} />
          <output>{tab}</output>
        </form>
      );
    }
    render(<Form />);
    const tabs = screen.getAllByRole("tab");
    expect(screen.getByRole("tablist", { name: "档案分类" })).toBeInTheDocument();
    expect(tabs.map((tab) => tab.tabIndex)).toEqual([0, -1, -1]);
    tabs[0].focus();
    fireEvent.keyDown(tabs[0], { key: "ArrowLeft" });
    await waitFor(() => expect(tabs[2]).toHaveFocus());
    await waitFor(() => expect(tabs[2]).toHaveAttribute("aria-selected", "true"));
    expect(tabs.map((tab) => tab.tabIndex)).toEqual([-1, -1, 0]);
    fireEvent.keyDown(tabs[2], { key: "ArrowRight" });
    await waitFor(() => expect(tabs[0]).toHaveFocus());
    await waitFor(() => expect(tabs[0]).toHaveAttribute("aria-selected", "true"));
    fireEvent.keyDown(tabs[0], { key: "End" });
    await waitFor(() => expect(tabs[2]).toHaveFocus());
    await waitFor(() => expect(tabs[2]).toHaveAttribute("aria-selected", "true"));
    fireEvent.keyDown(tabs[2], { key: "Home" });
    await waitFor(() => expect(tabs[0]).toHaveFocus());
    await waitFor(() => expect(tabs[0]).toHaveAttribute("aria-selected", "true"));
    fireEvent.click(tabs[1]);
    expect(tabs[1]).toHaveAttribute("aria-selected", "true");
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
