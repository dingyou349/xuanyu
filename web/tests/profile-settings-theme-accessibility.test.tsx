import { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProfileSettings } from "../src/pages/profile/ProfileSettings";
import type { ThemeId } from "../src/design/tokens";

describe("个人设置主题选择", () => {
  it("用单选组管理焦点和主题，同时保留关于与隐私入口", async () => {
    const onChange = vi.fn();
    const onAbout = vi.fn();
    const onLegal = vi.fn();
    function Settings() {
      const [theme, setTheme] = useState<ThemeId>("ink");
      return <ProfileSettings theme={theme} onThemeChange={(next) => {
        onChange(next);
        setTheme(next);
      }} version="test-version" onOpenAbout={onAbout} onOpenLegal={onLegal} />;
    }
    render(<Settings />);

    const group = screen.getByRole("radiogroup", { name: "主题选择" });
    const paper = within(group).getByRole("radio", { name: /宣纸/ });
    const snow = within(group).getByRole("radio", { name: /素白/ });
    const ink = within(group).getByRole("radio", { name: /松墨/ });
    expect(ink).toHaveAttribute("aria-checked", "true");
    expect(paper).toHaveAttribute("aria-checked", "false");
    expect(snow).toHaveAttribute("aria-checked", "false");
    expect([paper, snow, ink].filter((radio) => radio.tabIndex === 0)).toEqual([ink]);
    expect(ink).toHaveClass("is-active");
    ink.focus();
    fireEvent.keyDown(ink, { key: "ArrowRight" });
    await waitFor(() => expect(paper).toHaveFocus());
    expect(paper).toHaveAttribute("aria-checked", "true");
    expect(ink).toHaveAttribute("aria-checked", "false");
    expect(paper).toHaveClass("is-active");
    expect(onChange).toHaveBeenLastCalledWith("paper");
    expect([paper, snow, ink].filter((radio) => radio.tabIndex === 0)).toEqual([paper]);
    fireEvent.keyDown(paper, { key: "ArrowDown" });
    await waitFor(() => expect(snow).toHaveFocus());
    expect(snow).toHaveAttribute("aria-checked", "true");
    expect(onChange).toHaveBeenLastCalledWith("paper");
    expect(document.documentElement).toHaveAttribute("data-xuanyu-tone", "snow");
    fireEvent.keyDown(snow, { key: "ArrowDown" });
    await waitFor(() => expect(ink).toHaveFocus());
    expect(onChange).toHaveBeenLastCalledWith("ink");
    onChange.mockClear();
    fireEvent.click(ink);
    expect(onChange).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenCalledWith("ink");
    expect(ink).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("button", { name: "开源致谢与项目介绍" }));
    fireEvent.click(screen.getByRole("button", { name: "法律与隐私政策" }));
    expect(onAbout).toHaveBeenCalledOnce();
    expect(onLegal).toHaveBeenCalledOnce();
    expect(screen.getByText("test-version")).toBeInTheDocument();
  });
});
