import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { readZeriScanMoment, setZeriScanMoment } from "./helpers/zeriTime";
import { BaZiLuckFlowPanel } from "../src/renderers/BaZiLuckFlowPanel";
import { BaZiLegacyInfoPanel } from "../src/renderers/BaZiLegacyOriginal";
import { BaZiLegacyMainLuckPanel } from "../src/renderers/BaZiLegacyLuckPanels";
import { BaZiLegacyZhangShengPanel } from "../src/renderers/BaZiLegacyInteractivePanels";
import { BaZiSettingsSidebar, DEFAULT_BAZI_OPT } from "../src/renderers/BaZiSettingsSidebar";
import { ZeriBoard } from "../src/renderers/zeri/ZeriBoard";
import { chooseSelectOption } from "./helpers/select";

vi.mock("../src/renderers/baziNativeFlowBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/renderers/baziNativeFlowBridge")>()),
  fetchBaziNativeFlow: vi.fn(async (kind: string, p: any) => {
    if (kind === "days") return [5, 15, 25].map((day) => ({ year: p.year, month: p.month, day, ganzi: "甲子" }));
    if (kind === "hours") return ["甲子", "乙丑"].map((ganzi) => ({ year: p.year, month: p.month, day: p.day, ganzi }));
    throw new Error("fixture supplies months");
  }),
}));

const bazi = {
  fourColumns: { day: { stem: { cell: "乙" } } },
  nongli: { clockTime: "1990-01-01 12:00:00" },
  direction: [2026, 2036].map((startYear) => ({
    startYear, age: 36, mainDirect: { ganzi: "壬午" },
    subDirect: ["丙午", "丁未"].map((ganzi) => ({
      ganzi, flowMonths: [
        { year: startYear, month: 2, day: 4, term: "立春", ganzi: "庚寅" },
        { year: startYear, month: 6, day: 5, term: "芒种", ganzi: "甲午" },
      ],
    })),
  })),
};

function expectTabAssociation(tab: HTMLElement) {
  const panelId = tab.getAttribute("aria-controls");
  expect(panelId).toBeTruthy();
  const panel = document.getElementById(panelId!);
  expect(panel).toHaveAttribute("role", "tabpanel");
  expect(panel).toHaveAttribute("aria-labelledby", tab.id);
  return panel!;
}

function expectAllPanelAssociations(tabs: HTMLElement[]) {
  tabs.forEach((tab) => expectTabAssociation(tab));
}

describe("八字与择日选择语义", () => {
  it("五级流盘各自公开单选组、当前项与选择变化", async () => {
    render(<BaZiLuckFlowPanel baziResult={bazi} />);
    for (const label of ["大运", "流年", "流月", "流日", "流时"]) {
      const group = await screen.findByRole("radiogroup", { name: label });
      await waitFor(() => expect(within(group).getAllByRole("radio", { checked: true })).toHaveLength(1));
      const choices = within(group).getAllByRole("radio");
      if (choices.length > 1) {
        const other = choices.find((choice) => choice.getAttribute("aria-checked") === "false")!;
        fireEvent.click(other);
        expect(other).toHaveAttribute("aria-checked", "true");
      }
    }
  });

  it("旧盘信息页签支持方向键、单一停留点与面板关联", async () => {
    render(<BaZiLegacyInfoPanel bazi={bazi} />);
    const list = screen.getByRole("tablist", { name: "八字右栏信息" });
    const tabs = within(list).getAllByRole("tab");
    expect(tabs.filter((item) => item.tabIndex === 0)).toHaveLength(1);
    expectAllPanelAssociations(tabs);
    tabs[0].focus();
    fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    await waitFor(() => expect(tabs[1]).toHaveAttribute("aria-selected", "true"));
    expectTabAssociation(tabs[1]);
  });

  it("旧盘大运页签关联当前详情并支持方向键", async () => {
    render(<BaZiLegacyMainLuckPanel bazi={bazi} />);
    const tabs = within(screen.getByRole("tablist", { name: "大运选择" })).getAllByRole("tab");
    expectAllPanelAssociations(tabs);
    tabs[0].focus();
    fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    await waitFor(() => expect(tabs[1]).toHaveAttribute("aria-selected", "true"));
    expect(expectTabAssociation(tabs[1])).toHaveTextContent("2036");
  });

  it("旧盘算法选择使用可操作的 Base UI 选择器", () => {
    render(<BaZiLegacyZhangShengPanel />);
    const trigger = screen.getByRole("combobox", { name: "十二长生算法" });
    expect(trigger).toHaveAttribute("data-slot", "select-trigger");
    chooseSelectOption("十二长生算法", "阴阳同序火土同");
    expect(trigger).toHaveTextContent("阴阳同序火土同");
  });

  it("显示设置的开关和神煞分组使用原语并保持选项更新", () => {
    const update = vi.fn();
    render(<BaZiSettingsSidebar chartData={{ params: {} }} baziOpt={DEFAULT_BAZI_OPT} onUpdateBaziOpt={update} />);
    fireEvent.click(screen.getByRole("tab", { name: "显示" }));
    const setting = screen.getByRole("switch", { name: "只显示地支藏干十神" });
    expect(setting).toHaveAttribute("data-slot", "switch");
    fireEvent.click(setting);
    expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ onlyZiGanShen: !DEFAULT_BAZI_OPT.onlyZiGanShen }));
    const group = screen.getByRole("checkbox", { name: "吉神显隐切换" });
    expect(group).toHaveAttribute("data-slot", "checkbox");
    fireEvent.click(group);
    expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ shenshaGroups: expect.objectContaining({ ji: false }) }));
  });

  it("择日分册页签可用方向键切换并关联当前面板", async () => {
    render(<ZeriBoard />);
    const tabs = within(screen.getByRole("tablist", { name: "择日分册" })).getAllByRole("tab");
    expectAllPanelAssociations(tabs);
    tabs[0].focus();
    fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    await waitFor(() => expect(tabs[1]).toHaveAttribute("aria-selected", "true"));
    await waitFor(() => expect(expectTabAssociation(tabs[1])).toHaveTextContent("奇门起盘"));
  });

  it("找局工作台页签切换时保留扫描设置", async () => {
    render(<ZeriBoard />);
    const tabs = within(await screen.findByRole("tablist", { name: "找局工作台" })).getAllByRole("tab");
    expectAllPanelAssociations(tabs);
    setZeriScanMoment("起始", { date: "2026-10-17" });
    tabs[0].focus();
    fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    await waitFor(() => expect(tabs[1]).toHaveAttribute("aria-selected", "true"));
    expectTabAssociation(tabs[1]);
    fireEvent.click(tabs[0]);
    expect(readZeriScanMoment("起始").date).toBe("2026-10-17");
  });
});
