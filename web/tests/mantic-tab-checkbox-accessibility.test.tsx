import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { XiaoChengTuPanel } from "../src/renderers/divination/XiaoChengTuPanel";
import { XianQinPanel } from "../src/renderers/xianqin/XianQinPanel";

async function expectArrowAndPanel(label: string, sharedInfoPanels = false) {
  const list = screen.getByRole("tablist", { name: label });
  expect(list).toHaveAttribute("data-slot", "tabs-list");
  const tabs = within(list).getAllByRole("tab");
  const selected = tabs.findIndex((tab) => tab.getAttribute("aria-selected") === "true");
  expect(tabs.filter((tab) => tab.tabIndex === 0)).toHaveLength(1);
  for (const tab of tabs) {
    expect(tab).toHaveAttribute("data-slot", "tabs-trigger");
    const panel = document.getElementById(tab.getAttribute("aria-controls") || "");
    expect(panel).toHaveAttribute("role", "tabpanel");
    if (!sharedInfoPanels) expect(panel).toHaveAttribute("data-slot", "tabs-content");
    expect(panel).toHaveAttribute("aria-labelledby", tab.id);
  }
  const next = tabs[(selected + 1) % tabs.length];
  tabs[selected].focus();
  fireEvent.keyDown(tabs[selected], { key: "ArrowRight" });
  await waitFor(() => expect(next).toHaveAttribute("aria-selected", "true"));
  const panel = document.getElementById(next.getAttribute("aria-controls") || "");
  expect(panel).toHaveAttribute("role", "tabpanel");
  expect(panel).toHaveAttribute("aria-labelledby", next.id);
  for (const tab of tabs) {
    const related = document.getElementById(tab.getAttribute("aria-controls") || "");
    expect(related).toHaveAttribute("aria-labelledby", tab.id);
  }
}

describe("术数页签与复选框的可访问交互", () => {
  beforeEach(() => localStorage.removeItem("xuanyu.guice.original.complete.qiyanshudading"));
  it("小成图推演判读支持方向键与面板关联", async () => {
    render(<XiaoChengTuPanel />);
    fireEvent.click(screen.getByRole("button", { name: "起卦" }));
    await expectArrowAndPanel("推演判读分目", true);
  });

  it("仙禽主分册与子分册分别支持方向键和关联面板", async () => {
    render(<XianQinPanel dateStr="2008-01-01" timeStr="12:30:00" />);
    await expectArrowAndPanel("仙禽分册");
    fireEvent.click(screen.getByRole("tab", { name: "择日" }));
    await expectArrowAndPanel("择日详情");
  });
});
