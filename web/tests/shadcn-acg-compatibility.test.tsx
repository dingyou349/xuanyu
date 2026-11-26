import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { XQCheckItem, XQSegmented, XQSwitch } from "../src/platform/acg/xq-ui.jsx";
import { Slider } from "../src/platform/acg/antd.jsx";
import { Slider as SharedSlider } from "../src/components/ui/slider";

it("地图兼容层的开关和复选项保持受控状态与可访问名称", () => {
  function Example() {
    const [enabled, setEnabled] = useState(false);
    const [selected, setSelected] = useState(false);
    return <>
      <XQSwitch aria-label="地理参考线" checked={enabled} onChange={setEnabled} />
      <XQCheckItem checked={selected} onClick={() => setSelected((value) => !value)}>相位线</XQCheckItem>
    </>;
  }
  render(<Example />);
  const toggle = screen.getByRole("switch", { name: "地理参考线" });
  const checkbox = screen.getByRole("checkbox", { name: "相位线" });
  fireEvent.click(toggle);
  fireEvent.click(checkbox);
  expect(toggle).toHaveAttribute("aria-checked", "true");
  expect(checkbox).toHaveAttribute("aria-checked", "true");
  fireEvent.click(toggle);
  fireEvent.click(checkbox);
  expect(toggle).toHaveAttribute("aria-checked", "false");
  expect(checkbox).toHaveAttribute("aria-checked", "false");
});

it("地图分段选项支持单选键盘操作并保留原事件和值类型", async () => {
  const changes = vi.fn();
  function Example() {
    const [value, setValue] = useState(0);
    return <XQSegmented ariaLabel="投影口径" value={value} options={[
      { value: 0, label: "本体" }, { value: 1, label: "不可用", disabled: true },
      { value: 2, label: "黄道度" },
    ]} onChange={(event: any) => { changes(event.target.value); setValue(event.target.value); }} />;
  }
  render(<Example />);
  expect(screen.getByRole("radiogroup", { name: "投影口径" })).toBeInTheDocument();
  const first = screen.getByRole("radio", { name: "本体" });
  const disabled = screen.getByRole("radio", { name: "不可用" });
  const last = screen.getByRole("radio", { name: "黄道度" });
  expect(first).toHaveAttribute("tabindex", "0");
  expect(disabled).toBeDisabled();
  first.focus();
  fireEvent.keyDown(first, { key: "ArrowRight" });
  await waitFor(() => expect(last).toHaveFocus());
  expect(last).toHaveAttribute("aria-checked", "true");
  expect(changes).toHaveBeenCalledOnce();
  expect(changes).toHaveBeenCalledWith(2);
});

it("地图滑杆保留数字值和键盘提交，且提供可读名称", () => {
  const change = vi.fn();
  const committed = vi.fn();
  function Example() {
    const [value, setValue] = useState(2);
    return <Slider aria-label="容许度 orb" min={0.5} max={6} step={0.5} value={value}
      onChange={(next: number) => { change(next); setValue(next); }} onAfterChange={committed} />;
  }
  render(<Example />);
  const slider = screen.getByRole("slider", { name: "容许度 orb" });
  expect(screen.getAllByRole("slider")).toHaveLength(1);
  fireEvent.keyDown(slider, { key: "ArrowRight" });
  expect(change).toHaveBeenCalledWith(2.5);
  expect(committed).toHaveBeenCalledOnce();
});

it("共享范围滑杆为每个滑块提供独立名称", () => {
  render(<SharedSlider defaultValue={[20, 80]} thumbLabels={["范围起点", "范围终点"]} />);
  expect(screen.getByRole("slider", { name: "范围起点" })).toHaveValue("20");
  expect(screen.getByRole("slider", { name: "范围终点" })).toHaveValue("80");
});
