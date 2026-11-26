import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { XiaoChengTuPanel } from "../src/renderers/XiaoChengTuPanel";
import { TiebanNativePanel } from "../src/renderers/shusuan/TiebanNativePanel";
import { ShuSuanInfoDeck } from "../src/renderers/shusuan/ShuSuanInfoDeck";
import { XianQinPanel } from "../src/renderers/xianqin/XianQinPanel";
import { CetianYiYuPanel } from "../src/renderers/CetianYiYuPanel";
import { GuiceCompleteSourcePanel } from "../src/renderers/GuiceCompleteSourcePanel";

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
  beforeEach(() => localStorage.removeItem("horosa.guice.original.complete.qiyanshudading"));
  it("小成图推演判读支持方向键与面板关联", async () => {
    render(<XiaoChengTuPanel />);
    fireEvent.click(screen.getByRole("button", { name: "起卦" }));
    await expectArrowAndPanel("推演判读分目", true);
  });

  it("铁板结果支持方向键与面板关联", async () => {
    render(<TiebanNativePanel chart={{ kind: "tieban" }} date="1990-01-01" time="12:00" zone="+08:00"
      gender="male" method="扣入法" keSystem="清八刻" overrides={{}} />);
    await expectArrowAndPanel("铁板主盘结果");
  });

  it("数算信息支持方向键和面板关联，切页仍重置流年草稿", async () => {
    function ControlledDeck() {
      const [tab, setTab] = useState("overview");
      return <ShuSuanInfoDeck activeSchool="canping" activeTab={tab} setActiveTab={setTab}
        dateStr="2003-11-28" timeStr="16:30" gender="male" ke="初刻" useKey={false}
        pillars={[]} shaozi={{}} tieban={{}} fendjing={{}} canping={{}} heluo={{}}
        canpingRequest={{ date: "2003-11-28", time: "16:30", gender: "male" }} />;
    }
    render(<ControlledDeck />);
    await expectArrowAndPanel("数算信息分栏");
    fireEvent.click(screen.getByRole("tab", { name: "流年" }));
    fireEvent.change(screen.getByLabelText("流年起始虚岁"), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("tab", { name: "大运岁运" }));
    fireEvent.click(screen.getByRole("tab", { name: "流年" }));
    expect(screen.getByLabelText("流年起始虚岁")).toHaveValue(1);
  });

  it("数算流派变更后回退到有效页签并重新关联面板", () => {
    const setActiveTab = vi.fn();
    const props = { activeTab: "liunian", setActiveTab, dateStr: "2003-11-28", timeStr: "16:30",
      gender: "male" as const, ke: "初刻", useKey: false, pillars: [], shaozi: {}, tieban: {},
      fendjing: {}, canping: {}, heluo: {} };
    const view = render(<ShuSuanInfoDeck {...props} activeSchool="canping" />);
    expect(screen.getByRole("tab", { name: "流年" })).toHaveAttribute("aria-selected", "true");
    view.rerender(<ShuSuanInfoDeck {...props} activeSchool="shaozi" />);
    const list = screen.getByRole("tablist", { name: "数算信息分栏" });
    const tabs = within(list).getAllByRole("tab");
    expect(within(list).getByRole("tab", { name: "概览" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(within(list).getByRole("tab", { name: "概览" }));
    expect(setActiveTab).toHaveBeenCalledExactlyOnceWith("overview");
    expect(tabs.filter((tab) => tab.tabIndex === 0)).toHaveLength(1);
    for (const tab of tabs) {
      const panel = document.getElementById(tab.getAttribute("aria-controls") || "");
      expect(panel).toHaveAttribute("aria-labelledby", tab.id);
    }
  });

  it("仙禽主分册与子分册分别支持方向键和关联面板", async () => {
    render(<XianQinPanel dateStr="2008-01-01" timeStr="12:30:00" />);
    await expectArrowAndPanel("仙禽分册");
    fireEvent.click(screen.getByRole("tab", { name: "择日" }));
    await expectArrowAndPanel("择日详情");
  });

  it("策天两个受控复选框可切换", () => {
    render(<CetianYiYuPanel chart={{ kind: "cetian", params: {}, result: {} } as any} />);
    const leap = screen.getByRole("checkbox", { name: "策天闰月" });
    expect(leap).toHaveAttribute("data-slot", "checkbox");
    fireEvent.click(leap);
    expect(leap).toHaveAttribute("aria-checked", "true");
    fireEvent.change(screen.getByLabelText("策天子功能"), { target: { value: "compute_yunxian" } });
    const forward = screen.getByRole("checkbox", { name: "顺行限" });
    expect(forward).toHaveAttribute("data-slot", "checkbox");
    const wasChecked = forward.getAttribute("aria-checked");
    fireEvent.click(forward);
    expect(forward.getAttribute("aria-checked")).not.toBe(wasChecked);
  });

  it("轨策复选框切换并在梅花数系禁用", () => {
    render(<GuiceCompleteSourcePanel />);
    for (const name of ["参神煞", "参时方"]) {
      const control = screen.getByRole("checkbox", { name });
      expect(control).toHaveAttribute("data-slot", "checkbox");
      fireEvent.click(control);
      expect(control).toHaveAttribute("aria-checked", "true");
    }
    fireEvent.change(screen.getByLabelText("皇极数系"), { target: { value: "meihua" } });
    for (const name of ["参神煞", "参时方"]) {
      const control = screen.getByRole("checkbox", { name });
      expect(control).toHaveAttribute("aria-checked", "false");
      expect(control).toHaveAttribute("aria-disabled", "true");
    }
  });
});
