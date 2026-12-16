import React, { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TabPanelGroup } from "../src/components/shared/TabPanelGroup";
import { useBodyScrollLock } from "../src/hooks/useBodyScrollLock";

const items = [
  { key: "one", label: "本命", children: "本命内容" },
  { key: "disabled", label: "不可用", disabled: true, children: "不可用内容" },
  { key: "two", label: "推运", children: "推运内容" },
];

describe("共享页签交互", () => {
  it("点击页签只通知一次并显示对应内容", () => {
    const changed = vi.fn();
    function Demo() {
      const [value, setValue] = useState("one");
      return <TabPanelGroup activeKey={value} items={items} onChange={key => { changed(key); setValue(key); }} />;
    }
    render(<Demo />);
    fireEvent.click(screen.getByRole("tab", { name: "推运" }));
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed).toHaveBeenCalledWith("two");
    expect(screen.getByRole("tabpanel", { name: "推运" })).toHaveTextContent("推运内容");
  });

  it("方向键跳过禁用项，选择并聚焦下一个可用页签", async () => {
    const changed = vi.fn();
    function Demo() {
      const [value, setValue] = useState("one");
      return <TabPanelGroup activeKey={value} items={items} onChange={key => { changed(key); setValue(key); }} />;
    }
    render(<Demo />);
    const first = screen.getByRole("tab", { name: "本命" });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    await waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
    expect(changed).toHaveBeenCalledWith("two");
    expect(screen.getByRole("tab", { name: "推运" })).toHaveFocus();
    expect(screen.getByRole("tab", { name: "推运" })).toHaveAttribute("aria-selected", "true");
  });
});


describe("共享浮层滚动锁", () => {
  it("同时打开的浮层按任意顺序关闭时，最后关闭后恢复原值", () => {
    function Lock({ active }: { active: boolean }) {
      useBodyScrollLock(active);
      return null;
    }
    document.body.style.overflow = "auto";
    const view = render(<><Lock active /><Lock active /></>);
    expect(document.body.style.overflow).toBe("hidden");
    view.rerender(<><Lock active={false} /><Lock active /></>);
    expect(document.body.style.overflow).toBe("hidden");
    view.rerender(<><Lock active={false} /><Lock active={false} /></>);
    expect(document.body.style.overflow).toBe("auto");
    view.unmount();
    document.body.style.overflow = "";
  });
});
