import React, { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QiMenStudio } from "../src/renderers/qimen/QiMenStudio";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";

beforeEach(() => resetStudioPreferencesForTest({ qimen: { mode: "pro" } }));
const chart = { kind: "qimen", params: {}, result: {} };
const escape = () => fireEvent.keyDown(document.activeElement!, { key: "Escape" });

describe("奇门设置抽屉（零嵌套弹层）", () => {
  it("打开抽屉聚焦、内联切流派/叠层页签、Escape 恢复焦点且不触发重算", async () => {
    const recalculate = vi.fn();
    function Fixture() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>打开遁甲设置</button>
          <QiMenStudio chart={chart} onRecalculate={recalculate} showMobileDrawer={open} setShowMobileDrawer={setOpen} />
        </>
      );
    }
    render(<Fixture />);
    const trigger = screen.getByRole("button", { name: "打开遁甲设置" });
    trigger.focus();
    fireEvent.click(trigger);
    const drawer = await screen.findByRole("dialog", { name: "遁甲设置抽屉" });
    await waitFor(() => expect(drawer.contains(document.activeElement)).toBe(true));
    // 原传本设置 6 项已内联至「流派」「叠层」页签，不再抽屉套弹窗
    fireEvent.click(within(drawer).getByRole("tab", { name: "流派" }));
    expect(within(drawer).getByRole("combobox", { name: "置闰天数" })).toBeInTheDocument();
    expect(within(drawer).getByRole("combobox", { name: "八神取神" })).toBeInTheDocument();
    expect(within(drawer).getByRole("combobox", { name: "中宫寄宫" })).toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole("tab", { name: "叠层" }));
    expect(within(drawer).getByRole("combobox", { name: "暗干" })).toBeInTheDocument();
    expect(within(drawer).getByRole("combobox", { name: "暗支（随暗干）" })).toBeInTheDocument();
    expect(within(drawer).getByRole("combobox", { name: "词条标题全名" })).toBeInTheDocument();
    escape();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "遁甲设置抽屉" })).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
    expect(recalculate).not.toHaveBeenCalled();
  });
});
