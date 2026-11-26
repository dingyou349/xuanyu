import React, { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PdMobileFilterDrawer } from "../src/direction/components/PdModals";

afterEach(cleanup);

function Fixture({ onApply = () => {} }: { onApply?: () => void }) {
  const [open, setOpen] = useState(false);
  const noop = () => {};
  return <>
    <button onClick={() => setOpen(true)}>打开参数</button>
    <PdMobileFilterDrawer isOpen={open} onClose={() => setOpen(false)}
      pdPreset="default" handlePresetChange={noop} pdProjection="ptolemy" setPdProjection={noop}
      pdGeometry="improved" setPdGeometry={noop} pdParallel={false} pdFrame="alcabitius" setPdFrame={noop}
      pdFramework="aspect" setPdFramework={noop} pdTimeKey="Ptolemy" setPdTimeKey={noop}
      pdTimeKeyCustom={null} setPdTimeKeyCustom={noop} pdType={0} setPdType={noop}
      pdDirect={true} setPdDirect={noop} pdConverse={true} setPdConverse={noop}
      pdYears={100} setPdYears={noop} checkPresetSync={noop} setDirty={noop} loading={false}
      onOpenExtension={noop} onOpenColumns={noop} onApply={onApply} />
  </>;
}

describe("手机主限参数抽屉", () => {
  it("打开后收纳焦点和页面滚动，Escape 关闭并将焦点交还入口", async () => {
    const apply = vi.fn();
    render(<Fixture onApply={apply} />);
    const trigger = screen.getByRole("button", { name: "打开参数" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "主限法运算参数配置" });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    for (const name of ["手机主限流派预设", "手机主限弧算法", "手机主限盘面宫制"]) {
      expect(screen.getByRole("combobox", { name })).toBeTruthy();
    }
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(document.body.style.overflow).not.toBe("hidden");
    expect(apply).not.toHaveBeenCalled();
  });

  it("确认后只计算一次并关闭抽屉", async () => {
    const apply = vi.fn();
    render(<Fixture onApply={apply} />);
    fireEvent.click(screen.getByRole("button", { name: "打开参数" }));
    fireEvent.click(screen.getByRole("button", { name: "确定并计算" }));
    expect(apply).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
