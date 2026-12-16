import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { BaZiLuckFlowPanel } from "../src/renderers/bazi/BaZiLuckFlowPanel";
import { fetchBaziNativeFlow } from "../src/renderers/bazi/baziNativeFlowBridge";
import { BaZiLegacyInfoPanel } from "../src/renderers/bazi/BaZiLegacyOriginal";
import { BaZiLegacyMainLuckPanel } from "../src/renderers/bazi/BaZiLegacyLuckPanels";
import { BaZiLegacyZhangShengPanel } from "../src/renderers/bazi/BaZiLegacyInteractivePanels";
import { BaZiSettingsSidebar, DEFAULT_BAZI_OPT } from "../src/renderers/bazi/BaZiSettingsSidebar";
import { ZeriBoard } from "../src/renderers/zeri/ZeriBoard";
import { chooseSelectOption } from "./helpers/select";
import { readZeriScanMoment, setZeriScanMoment } from "./helpers/zeriTime";

vi.mock("../src/renderers/bazi/baziNativeFlowBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/renderers/bazi/baziNativeFlowBridge")>()),
  fetchBaziNativeFlow: vi.fn(),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("八字流盘首次定位", () => {
  const baziResult = {
    fourColumns: { day: { stem: { cell: "乙" } } },
    nongli: { clockTime: "1990-01-01 12:00:00" },
    direction: [{
      startYear: 2026, age: 36, mainDirect: { ganzi: "壬午" },
      subDirect: [{
        ganzi: "丙午",
        flowMonths: [
          { year: 2026, month: 2, day: 4, term: "立春", ganzi: "庚寅" },
          { year: 2026, month: 6, day: 5, term: "芒种", ganzi: "甲午" },
          { year: 2026, month: 7, day: 7, term: "小暑", ganzi: "乙未" },
        ],
      }],
    }],
  };

  beforeEach(() => {
    vi.mocked(fetchBaziNativeFlow).mockReset().mockImplementation(async (kind: string, params: any) => {
      if (kind === "hours") return [];
      if (kind === "days") {
        return [5, 15, 25].map((day) => ({
          year: params.year, month: params.month, day, ganzi: day === 15 ? "乙丑" : "甲子",
        }));
      }
      throw Error("fixture includes original monthly data");
    });
  });

  it("直接加载今日对应的流月和流日，不先计算第一项", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 5, 15, 12));
    const selection = vi.fn();
    render(<BaZiLuckFlowPanel baziResult={baziResult} onSelectionChange={selection} />);
    await waitFor(() => expect(screen.getByText("6/15 乙丑")).toBeTruthy());
    await waitFor(() => expect(vi.mocked(fetchBaziNativeFlow)).toHaveBeenCalledWith("hours", expect.objectContaining({ year: 2026, month: 6, day: 15 })));
    const calls = vi.mocked(fetchBaziNativeFlow).mock.calls;
    expect(calls.filter(([kind]) => kind === "days").map(([, params]) => params.month)).toEqual([6, 7]);
    expect(calls.filter(([kind]) => kind === "hours").map(([, params]) => params.day)).toEqual([15]);
    const months = selection.mock.calls.map(([value]) => value.monthPillar?.ganzi).filter(Boolean);
    const days = selection.mock.calls.map(([value]) => value.dayPillar?.ganzi).filter(Boolean);
    expect(months).toEqual(expect.arrayContaining(["甲午"]));
    expect(months).not.toContain("庚寅");
    expect(days).toEqual(expect.arrayContaining(["乙丑"]));
    expect(days).not.toContain("甲子");
  });

  it("受控流月和流日仍以调用方选择为准", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 5, 15, 12));
    render(<BaZiLuckFlowPanel baziResult={baziResult} selectedMonthIdx={0} selectedDayIdx={0} />);
    await waitFor(() => expect(screen.getByText("2/5 甲子")).toBeTruthy());
    await waitFor(() => expect(vi.mocked(fetchBaziNativeFlow)).toHaveBeenCalledWith("hours", expect.objectContaining({ year: 2026, month: 2, day: 5 })));
    expect(vi.mocked(fetchBaziNativeFlow).mock.calls.filter(([kind]) => kind === "days").map(([, params]) => params.month)).toEqual([2, 3]);
  });

  it("用户切换流月后仍回到该月第一天", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 5, 15, 12));
    render(<BaZiLuckFlowPanel baziResult={baziResult} />);
    await waitFor(() => expect(screen.getByText("6/15 乙丑")).toBeTruthy());
    fireEvent.click(screen.getByRole("radio", { name: /^立春 2\/4/ }));
    await waitFor(() => expect(screen.getByText("2/5 甲子")).toBeTruthy());
  });

  it("换盘后重新定位今天，不沿用上一张盘的手动流月", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 5, 15, 12));
    const view = render(<BaZiLuckFlowPanel baziResult={baziResult} />);
    await waitFor(() => expect(screen.getByText("6/15 乙丑")).toBeTruthy());
    fireEvent.click(screen.getByRole("radio", { name: /^立春 2\/4/ }));
    await waitFor(() => expect(screen.getByText("2/5 甲子")).toBeTruthy());
    view.rerender(<BaZiLuckFlowPanel baziResult={{ ...baziResult }} />);
    await waitFor(() => expect(screen.getByText("6/15 乙丑")).toBeTruthy());
  });
});

describe("八字流盘加载时的稳定布局", () => {
  const chart = {
    fourColumns: { day: { stem: { cell: "乙" } } },
    nongli: { clockTime: "1990-01-01 12:00:00" },
    direction: [{
      startYear: 2020, age: 31, mainDirect: { ganzi: "壬午" },
      subDirect: [{
        ganzi: "庚子",
        flowMonths: [
          { year: 2020, month: 2, day: 4, term: "立春", ganzi: "庚寅" },
          { year: 2020, month: 3, day: 5, term: "惊蛰", ganzi: "辛卯" },
        ],
      }],
    }],
  };
  const dayRows = (year: number, month: number) => Array.from({ length: 28 }, (_, i) => ({ year, month, day: i + 1, ganzi: "甲子" }));
  const hourRows = (year: number, month: number, day: number) => Array.from({ length: 12 }, () => ({ year, month, day, ganzi: "甲子" }));

  afterEach(() => vi.resetAllMocks());

  it("切换未访问的流月时，流日和流时保留位置，直到真实结果到达", async () => {
    const pending: Array<{ month: number; resolve: (rows: ReturnType<typeof dayRows>) => void }> = [];
    vi.mocked(fetchBaziNativeFlow).mockImplementation((kind, params) => {
      if (kind === "days" && params.month! >= 3) return new Promise((resolve) => pending.push({ month: params.month!, resolve }));
      if (kind === "days") return Promise.resolve(dayRows(params.year, params.month!));
      if (kind === "hours") return Promise.resolve(hourRows(params.year, params.month!, params.day!));
      throw new Error("fixture supplies flow months");
    });

    render(<BaZiLuckFlowPanel baziResult={chart} />);
    await waitFor(() => expect(pending).toHaveLength(1));
    await act(async () => pending.shift()!.resolve(dayRows(2020, 3)));
    await screen.findByRole("radiogroup", { name: "流时" });
    const panel = screen.getByRole("region", { name: "八字五级流盘" });
    expect(within(panel).getByLabelText("当前流盘路径")).toHaveTextContent("子时");
    fireEvent.click(within(panel).getByRole("radio", { name: /^丑时/ }));
    expect(within(panel).getByLabelText("当前流盘路径")).toHaveTextContent("丑时");

    fireEvent.click(screen.getByRole("radio", { name: /^惊蛰 3\/5 / }));
    await waitFor(() => expect(pending).toHaveLength(2));
    expect(within(panel).getByRole("status", { name: "流日计算中" })).toBeTruthy();
    expect(within(panel).getByRole("status", { name: "流时计算中" })).toBeTruthy();
    expect(within(panel).getByLabelText("当前流盘路径")).not.toHaveTextContent("丑时");
    expect(within(panel).queryByRole("radiogroup", { name: "流日" })).toBeNull();
    expect(within(panel).queryByRole("radiogroup", { name: "流时" })).toBeNull();

    await act(async () => pending.forEach(({ month, resolve }) => resolve(dayRows(2020, month))));
    expect(await screen.findByRole("radio", { name: /^3\/5 / })).toHaveAttribute("aria-checked", "true");
    expect(await screen.findByRole("radiogroup", { name: "流时" })).toBeTruthy();
    expect(within(panel).queryByRole("status", { name: "流日计算中" })).toBeNull();
  });

  it("切换未访问的流日时保留流时位置，失败时显示明确状态", async () => {
    let rejectHour: ((error: Error) => void) | undefined;
    vi.mocked(fetchBaziNativeFlow).mockImplementation((kind, params) => {
      if (kind === "days") return Promise.resolve(dayRows(params.year, params.month!));
      if (kind === "hours" && params.day === 5) return new Promise((_resolve, reject) => { rejectHour = reject; });
      if (kind === "hours") return Promise.resolve(hourRows(params.year, params.month!, params.day!));
      throw new Error("fixture supplies flow months");
    });

    render(<BaZiLuckFlowPanel baziResult={chart} />);
    await screen.findByRole("radiogroup", { name: "流时" });
    fireEvent.click(screen.getByRole("radio", { name: /^2\/5 / }));
    await waitFor(() => expect(rejectHour).toBeDefined());
    expect(screen.getByRole("status", { name: "流时计算中" })).toBeTruthy();
    expect(screen.queryByRole("radiogroup", { name: "流时" })).toBeNull();
    await act(async () => rejectHour!(new Error("calendar unavailable")));
    expect(await screen.findByRole("status", { name: "流时暂不可用" })).toBeTruthy();
    expect(screen.queryByRole("status", { name: "流时计算中" })).toBeNull();
  });
});

describe("八字与择日选择语义", () => {
  const bazi = {
    fourColumns: { day: { stem: { cell: "乙" } } },
    nongli: { clockTime: "1990-01-01 12:00:00" },
    direction: [2026, 2036].map((startYear) => ({
      startYear, age: 36, mainDirect: { ganzi: "壬午" },
      subDirect: ["丙午", "丁未"].map((ganzi) => ({
        ganzi,
        flowMonths: [
          { year: startYear, month: 2, day: 4, term: "立春", ganzi: "庚寅" },
          { year: startYear, month: 6, day: 5, term: "芒种", ganzi: "甲午" },
        ],
      })),
    })),
  };

  beforeEach(() => {
    vi.mocked(fetchBaziNativeFlow).mockReset().mockImplementation(async (kind: string, p: any) => {
      if (kind === "days") return [5, 15, 25].map((day) => ({ year: p.year, month: p.month, day, ganzi: "甲子" }));
      if (kind === "hours") return ["甲子", "乙丑"].map((ganzi) => ({ year: p.year, month: p.month, day: p.day, ganzi }));
      throw new Error("fixture supplies months");
    });
  });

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
