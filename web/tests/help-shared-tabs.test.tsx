import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import HelpDocTwoLevel from "../src/renderers/help/HelpDocTwoLevel";

it("uses shared tabs while remembering each manual group and rendering only its selected chapter", () => {
  const a1 = vi.fn(() => <p>甲组第一章正文</p>);
  const a2 = vi.fn(() => <p>甲组第二章正文</p>);
  const b1 = vi.fn(() => <p>乙组正文</p>);
  render(<HelpDocTwoLevel groups={[
    { key: "a", label: "甲组", items: [{ key: "a1", label: "第一章", render: a1 }, { key: "a2", label: "第二章", render: a2 }] },
    { key: "b", label: "乙组", items: [{ key: "b1", label: "独立章节", render: b1 }] },
  ]} />);
  expect(a1).toHaveBeenCalled();
  expect(a2).not.toHaveBeenCalled();
  expect(b1).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("tab", { name: "第二章" }));
  expect(screen.getByText("甲组第二章正文")).toBeInTheDocument();
  expect(screen.queryByText("甲组第一章正文")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "乙组" }));
  expect(screen.getByText("乙组正文")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "甲组" }));
  expect(screen.getByRole("tab", { name: "第二章" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByText("甲组第二章正文")).toBeInTheDocument();
});
