import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WheelColumn, type WheelItem } from "../src/components/ScrollWheelPicker";

function Example({ items }: { items: WheelItem<string>[] }) {
  const [value, setValue] = useState(items[0]?.value ?? "");
  return <WheelColumn ariaLabel="城市选择" items={items} value={value} onChange={setValue} />;
}

describe("roller keyboard access", () => {
  it("exposes the selected label and updates it with standard spinbutton keys", () => {
    render(<Example items={[{value:"bj",label:"北京"},{value:"hz",label:"杭州"},{value:"sh",label:"上海"}]} />);
    const wheel = screen.getByRole("spinbutton", {name:"城市选择"});
    expect(wheel).toHaveAttribute("aria-valuetext", "北京");
    expect(wheel).toHaveAttribute("aria-valuemin", "1");
    expect(wheel).toHaveAttribute("aria-valuemax", "3");
    wheel.focus();
    fireEvent.keyDown(wheel, {key:"ArrowUp"});
    expect(wheel).toHaveAttribute("aria-valuetext", "杭州");
    expect(wheel).toHaveAttribute("aria-valuenow", "2");
    fireEvent.keyDown(wheel, {key:"End"});
    expect(wheel).toHaveAttribute("aria-valuetext", "上海");
    fireEvent.keyDown(wheel, {key:"ArrowDown"});
    expect(wheel).toHaveAttribute("aria-valuetext", "杭州");
    fireEvent.keyDown(wheel, {key:"Home"});
    fireEvent.keyDown(wheel, {key:"ArrowDown"});
    expect(wheel).toHaveAttribute("aria-valuetext", "北京");
    expect(wheel).toHaveFocus();
  });

  it("reports the real numeric value for ordered date and time wheels", () => {
    render(<WheelColumn ariaLabel="出生年份选择" items={[{value:2025,label:"2025"},{value:2026,label:"2026"},{value:2027,label:"2027"}]} value={2026} onChange={() => {}} />);
    const wheel = screen.getByRole("spinbutton", {name:"出生年份选择"});
    expect(wheel).toHaveAttribute("aria-valuemin", "2025");
    expect(wheel).toHaveAttribute("aria-valuenow", "2026");
    expect(wheel).toHaveAttribute("aria-valuemax", "2027");
  });

  it("marks an empty wheel unavailable without changing its value", () => {
    render(<Example items={[]} />);
    const wheel = screen.getByRole("spinbutton", {name:"城市选择"});
    expect(wheel).toHaveAttribute("aria-disabled", "true");
    expect(wheel).toHaveAttribute("aria-valuetext", "无可选项");
    fireEvent.keyDown(wheel, {key:"ArrowUp"});
    expect(wheel).toHaveAttribute("aria-valuenow", "0");
  });
});
