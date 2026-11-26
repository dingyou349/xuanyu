import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MundanePanel } from "../src/renderers/mundane/MundanePanel";

afterEach(cleanup);

async function choose(name: string, label: string) {
  fireEvent.click(screen.getByRole("combobox", { name }));
  const item = await screen.findByRole("option", { name: label });
  fireEvent.pointerDown(item, { pointerType: "mouse" });
  fireEvent.click(item);
}

describe("世俗盘选择控件", () => {
  it("键盘选择盘型后，显示对应的新月扫描操作", async () => {
    render(<MundanePanel year={2024} />);
    const control = screen.getByRole("combobox", { name: "世俗盘类型" });
    control.focus();
    fireEvent.keyDown(control, { key: "ArrowDown" });
    const selected = await screen.findByRole("option", { name: "入宫盘", selected: true });
    await waitFor(() => expect(selected).toHaveFocus());
    fireEvent.keyDown(selected, { key: "ArrowDown" });
    fireEvent.keyDown(document.activeElement!, { key: "Enter" });
    await waitFor(() => expect(screen.getByRole("button", { name: /扫描当年新月/ })).toBeTruthy());
  });

  it("选择传统大运年长保留数值类型，并按上升座计算 Muntha", async () => {
    render(<MundanePanel year={2024} />);
    await choose("世俗盘类型", "吠陀世运");
    fireEvent.change(screen.getByLabelText("建国年"), { target: { value: "2022" } });
    expect(screen.getByText(/Muntha 敏感点：双子/)).toBeTruthy();
    await choose("建国上升座", "金牛");
    expect(screen.getByText(/Muntha 敏感点：巨蟹/)).toBeTruthy();
    await choose("大运年长口径", "360（传统）");
    fireEvent.click(screen.getByRole("tab", { name: "大运" }));
    expect(screen.getByText(/年长口径 360（传统）/)).toBeTruthy();
  });
});
