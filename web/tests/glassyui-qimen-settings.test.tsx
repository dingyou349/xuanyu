import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QiMenCustomSettingsModal } from "../src/renderers/qimen/QiMenCustomSettingsModal";

vi.mock("../src/components/xq-ui", () => ({
  XQSelect: ({ label, value, onChange, options }: any) => <label>{label}
    <select value={String(value)} onChange={e => onChange(e.target.value)}>
      {options.map((option: any) => <option key={String(option.value)} value={String(option.value)}>{option.label}</option>)}
    </select>
  </label>,
}));
afterEach(cleanup);

function Demo({ onConfirm }: { onConfirm: () => void }) {
  const [open, setOpen] = useState(false), [leap, setLeap] = useState(0);
  const [gods, setGods] = useState("default"), [jigong, setJigong] = useState("default"), [angan, setAngan] = useState("default");
  const [anzhi, setAnzhi] = useState(0), [fullName, setFullName] = useState(0);
  return <>
    <button onClick={() => setOpen(true)}>打开传本设置</button>
    <output data-testid="values">{anzhi}/{fullName}</output>
    <QiMenCustomSettingsModal isOpen={open} onClose={() => setOpen(false)} onConfirm={onConfirm}
      zhirunLeapDays={leap} setZhirunLeapDays={setLeap} godsPreset={gods} setGodsPreset={setGods}
      jiGongMode={jigong} setJiGongMode={setJigong} anGanMode={angan} setAnGanMode={setAngan}
      showAnZhi={anzhi} setShowAnZhi={setAnzhi} fullNameTips={fullName} setFullNameTips={setFullName} />
  </>;
}

describe("奇门传本设置窗口", () => {
  it("打开后聚焦窗口，Escape 恢复焦点和滚动，不触发计算", async () => {
    const onConfirm = vi.fn(); render(<Demo onConfirm={onConfirm} />);
    const trigger = screen.getByRole("button", {name:"打开传本设置"}); trigger.focus(); fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", {name:"奇门·传本设置(手动自定义)"});
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.keyDown(document.activeElement!, {key:"Escape"});
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus(); expect(document.body.style.overflow).not.toBe("hidden"); expect(onConfirm).not.toHaveBeenCalled();
  });
  it("保留选项数值和点击遮罩关闭，确认时只计算一次", async () => {
    const onConfirm = vi.fn(); render(<Demo onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole("button", {name:"打开传本设置"}));
    let dialog = await screen.findByRole("dialog", {name:"奇门·传本设置(手动自定义)"});
    fireEvent.change(within(dialog).getByLabelText("暗支 (随暗干)"), {target:{value:"1"}});
    fireEvent.click(screen.getByTestId("qimen-settings-backdrop"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByTestId("values")).toHaveTextContent("1/0"); expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", {name:"打开传本设置"}));
    dialog = await screen.findByRole("dialog", {name:"奇门·传本设置(手动自定义)"});
    expect(within(dialog).getByLabelText("暗支 (随暗干)")).toHaveValue("1");
    fireEvent.click(within(dialog).getByRole("button", {name:"完成"}));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
