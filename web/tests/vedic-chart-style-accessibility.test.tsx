import React, { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { VedicSettingsSidebar } from "../src/renderers/vedic/VedicSettingsSidebar";
import { INDIA_VARGA_GRID_DEFAULT } from "../src/platform/india/indiaVargaSet";

it("exposes the selected Indian chart style and supports keyboard selection", async () => {
  const onChange = vi.fn();
  function Example() {
    const [style, setStyle] = useState("south");
    return <VedicSettingsSidebar fields={{}} onFieldsChange={() => {}} chartStyle={style}
      onChartStyleChange={(next) => { onChange(next); setStyle(next); }} />;
  }
  render(<Example />);
  const group = screen.getByRole("radiogroup", { name: "盘式" });
  const south = within(group).getByRole("radio", { name: "南印", checked: true });
  south.focus();
  fireEvent.keyDown(south, { key: "ArrowRight" });
  const east = within(group).getByRole("radio", { name: "东印" });
  await waitFor(() => expect(east).toHaveFocus());
  expect(east).toBeChecked();
  expect(onChange).toHaveBeenLastCalledWith("east");
  expect(east).toHaveClass("is-active");
});

it("并列分盘使用共享控制，保留四盘上限和选择顺序", () => {
  const onChange = vi.fn();
  function Example() {
    const [vargaSet, setVargaSet] = useState([...INDIA_VARGA_GRID_DEFAULT]);
    return <VedicSettingsSidebar fields={{}} onFieldsChange={() => {}} chartFrameMode="quad" vargaSet={vargaSet}
      onVargaSetChange={next => { onChange(next); setVargaSet(next); }} />;
  }
  render(<Example />);
  const picker = screen.getByRole("button", { name: "选择分盘（4/4）" });
  expect(picker).toHaveAttribute("data-size", "field");
  expect(picker).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(picker);
  expect(picker).toHaveAttribute("aria-expanded", "true");

  const third = screen.getByRole("checkbox", { name: /^D3 · / });
  expect(third).toHaveAttribute("aria-disabled", "true");
  fireEvent.click(third);
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox", { name: /^D9 · / }));
  expect(third).not.toHaveAttribute("aria-disabled", "true");
  fireEvent.click(third);
  expect(onChange).toHaveBeenLastCalledWith([1, 10, 12, 3]);
  expect(third).toBeChecked();
});
