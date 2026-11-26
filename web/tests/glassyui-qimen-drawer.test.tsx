import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QiMenNinePalaceBoard } from "../src/renderers/QiMenNinePalaceBoard";

afterEach(cleanup);
const chart = {kind:"qimen", params:{}, result:{}};
const escape = () => fireEvent.keyDown(document.activeElement!, {key:"Escape"});

describe("奇门移动设置抽屉", () => {
  it("嵌套传本设置依次关闭、恢复焦点且不触发重算", async () => {
    const recalculate = vi.fn();
    function Fixture() {
      const [open, setOpen] = useState(false);
      return <><button onClick={() => setOpen(true)}>打开遁甲设置</button><QiMenNinePalaceBoard chart={chart} onRecalculate={recalculate} showMobileDrawer={open} setShowMobileDrawer={setOpen}/></>;
    }
    render(<Fixture />);
    const trigger = screen.getByRole("button", {name:"打开遁甲设置"}); trigger.focus(); fireEvent.click(trigger);
    const drawer = await screen.findByRole("dialog", {name:"遁甲设置抽屉"});
    await waitFor(() => expect(drawer.contains(document.activeElement)).toBe(true));
    expect(document.body.style.overflow).toBe("hidden");
    const nestedTrigger = within(drawer).getByRole("button", {name:"传本设置"}); nestedTrigger.focus(); fireEvent.click(nestedTrigger);
    const nested = await screen.findByRole("dialog", {name:"奇门·传本设置(手动自定义)"});
    await waitFor(() => expect(nested.contains(document.activeElement)).toBe(true));
    escape(); await waitFor(() => expect(screen.queryByRole("dialog", {name:"奇门·传本设置(手动自定义)"})).not.toBeInTheDocument());
    expect(nestedTrigger).toHaveFocus(); expect(document.body.style.overflow).toBe("hidden");
    escape(); await waitFor(() => expect(screen.queryByRole("dialog", {name:"遁甲设置抽屉"})).not.toBeInTheDocument());
    expect(trigger).toHaveFocus(); expect(document.body.style.overflow).not.toBe("hidden"); expect(recalculate).not.toHaveBeenCalled();
  });
});
