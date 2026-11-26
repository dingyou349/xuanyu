import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
// The vendored JSX component has no TypeScript declaration.
// @ts-expect-error TS7016
import XingshiFormGallery from "../src/platform/fengshui/charts/XingshiFormGallery";

it("形势图库公开选择状态并保留重复点击清除", () => {
  function Gallery() {
    const [sel, setSel] = useState<Record<string, string>>({});
    return <XingshiFormGallery sel={sel} onPick={(field: string, value: string) => setSel(current => ({ ...current, [field]: value }))} />;
  }
  render(<Gallery />);
  const wolf = screen.getByRole("button", { name: /贪狼/ });
  const gate = screen.getByRole("button", { name: /巨门/ });
  expect(wolf).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(wolf);
  expect(wolf).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(gate);
  expect(wolf).toHaveAttribute("aria-pressed", "false");
  expect(gate).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(gate);
  expect(gate).toHaveAttribute("aria-pressed", "false");
});
