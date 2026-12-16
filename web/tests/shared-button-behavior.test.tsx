import React, { createRef, useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppModal } from "../src/components/shared";
import { Button } from "../src/components/ui/button";
import { Icon } from "../src/design/icons";

describe("共享按钮的交互契约", () => {
  it("只有提交按钮会提交表单，加载中的按钮不可操作", () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    const submitRef = createRef<HTMLButtonElement>();
    render(
      <form onSubmit={onSubmit}>
        <Button>普通操作</Button>
        <Button variant="ghost" size="icon" aria-label="清除" title="清除"><Icon name="close" size={20} /></Button>
        <Button type="submit" loading>计算中</Button>
        <Button ref={submitRef} type="submit">排盘</Button>
      </form>,
    );

    fireEvent.click(screen.getByRole("button", { name: "普通操作" }));
    fireEvent.click(screen.getByRole("button", { name: "清除" }));
    const loading = screen.getByRole("button", { name: "计算中" });
    expect(loading).toBeDisabled();
    expect(loading).toHaveAttribute("aria-busy", "true");
    fireEvent.click(loading);
    expect(onSubmit).not.toHaveBeenCalled();

    const submit = screen.getByRole("button", { name: "排盘" });
    expect(submitRef.current).toBe(submit);
    fireEvent.click(submit);
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("加载结束恢复操作，同时保留业务禁用状态", () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button loading onClick={onClick}>保存</Button>);
    const button = screen.getByRole("button", { name: "保存" });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    rerender(<Button loading={false} onClick={onClick}>保存</Button>);
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute("aria-busy");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
    rerender(<Button loading={false} disabled onClick={onClick}>保存</Button>);
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("图标关闭按钮能关闭对话框并将焦点返回入口", async () => {
    const onClose = vi.fn();
    function Demo() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>打开事件盘</button>
          <AppModal open={open} title="保存事件盘" onClose={() => { onClose(); setOpen(false); }}>
            事件内容
          </AppModal>
        </>
      );
    }
    render(<Demo />);
    const trigger = screen.getByRole("button", { name: "打开事件盘" });
    trigger.focus();
    fireEvent.click(trigger);
    expect(await screen.findByRole("dialog", { name: "保存事件盘" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关闭" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onClose).toHaveBeenCalledOnce();
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});
