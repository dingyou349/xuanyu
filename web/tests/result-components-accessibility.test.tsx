import React, { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AstroResultStudio } from "../src/components/result/AstroResultStudio";
import { ZiWeiStudio } from "../src/components/result/ZiWeiStudio";
import { WesternSixTechniquesPanel } from "../src/components/result/WesternSixTechniquesPanel";
import { SpatioTemporalCard } from "../src/components/chart/SpatioTemporalCard";
import { DEFAULT_ASTRO_SETTINGS } from "../src/renderers/AstroSettingsSidebar";
import { XQTabs as HelpTabs, XQTabPane as TabPane } from "../src/components/xq-ui/XQTabs";
import { DeckTabBar } from "../src/renderers/deck/DeckTabBar";
import { AstroInfoDeck } from "../src/renderers/AstroInfoDeck";
import { AstroEgyptDecanPanel } from "../src/renderers/astroEgypt/AstroEgyptDecanPanel";
import { AstroMobileDataDeck } from "../src/components/result/AstroMobileDataDeck";
import type { Chart } from "../src/types";
import { TechniqueQuickFunctions, TechniqueQuickFunctionsBar, TechniqueQuickFunctionsProvider } from "../src/components/result/TechniqueQuickFunctions";

const params = { date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" };
const astroChart = { kind: "astrology", name: "测试盘", coreVersion: "test", calculatedAt: "", params,
  result: { chart: { isDiurnal: true, houses: Array.from({ length: 12 }, (_, i) => ({ house: i + 1, lon: i * 30 })),
    objects: [{ id: "Sun", lon: 280.5, house: 10, movedir: "Direct" }] } } } as Chart;
const names = ["命宫", "父母宫", "福德宫", "田宅宫", "官禄宫", "交友宫", "迁移宫", "疾厄宫", "财帛宫", "子女宫", "夫妻宫", "兄弟宫"];
const ganzi = ["甲子", "乙丑", "丙寅", "丁卯", "戊辰", "己巳", "庚午", "辛未", "壬申", "癸酉", "甲戌", "乙亥"];
const ziweiChart = { kind: "ziwei", name: "测试命盘", coreVersion: "test", calculatedAt: "", params,
  result: { chart: { gender: "male", yearGan: "己", yearZi: "巳", houses: names.map((name, i) => ({
    name, ganzi: ganzi[i], isLife: i === 0, direction: [5 + i * 10, 14 + i * 10], starsMain: [{ name: "天机" }],
  })) } } } as Chart;

function expectPanelFor(tab: HTMLElement) {
  const id = tab.getAttribute("aria-controls");
  expect(id).toBeTruthy();
  const panel = document.getElementById(id!);
  expect(panel).toHaveAttribute("role", "tabpanel");
  expect(panel).toHaveAttribute("aria-labelledby", tab.id);
}

describe("result and help selection keyboard behavior", () => {
  it("omits the entire shortcut bar with fewer than two actions", () => {
    const { container, rerender } = render(<TechniqueQuickFunctionsBar label="技法" actions={[]} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<TechniqueQuickFunctionsBar label="技法" actions={[{ label: "起盘", onClick: vi.fn() }]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("routes technique archive and AI actions, while keeping load available without a result", () => {
    const onSave = vi.fn(), onLoad = vi.fn(), onOpenAi = vi.fn(), onCast = vi.fn();
    const example = (ready: boolean) => <TechniqueQuickFunctionsProvider kind="guice" onSave={onSave} onLoad={onLoad} onOpenAi={onOpenAi}>
      <TechniqueQuickFunctions kind="guice" label="轨策" save hasResult={ready} actions={[{ label: "起卦", onClick: onCast }]} />
      <TechniqueQuickFunctions kind="taiyi" label="太乙" />
    </TechniqueQuickFunctionsProvider>;
    const { rerender } = render(example(false));
    const group = screen.getByRole("group", { name: "轨策快捷功能" });
    expect(within(group).getAllByRole("button").map(button => button.textContent)).toEqual(["起卦", "保存", "载入", "AI助手"]);
    expect(screen.queryByRole("group", { name: "太乙快捷功能" })).toBeNull();
    fireEvent.click(within(group).getByRole("button", { name: "保存" }));
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(within(group).getByRole("button", { name: "起卦" }));
    fireEvent.click(within(group).getByRole("button", { name: "载入" }));
    fireEvent.click(within(group).getByRole("button", { name: "AI助手" }));
    expect(onCast).toHaveBeenCalledOnce();
    expect(onLoad).toHaveBeenCalledOnce();
    expect(onOpenAi).toHaveBeenCalledOnce();
    rerender(example(true));
    fireEvent.click(within(group).getByRole("button", { name: "保存" }));
    expect(onSave).toHaveBeenCalledOnce();
  });

  it("exposes astrology shortcuts as focusable actions and does not navigate on focus", () => {
    const onOpenDirection = vi.fn();
    render(<AstroResultStudio chart={astroChart} astroSettings={DEFAULT_ASTRO_SETTINGS} setAstroSettings={vi.fn()}
      showMobileSettingsDrawer={false} setShowMobileSettingsDrawer={vi.fn()}
      onOpenDirection={onOpenDirection} onOpenMulti={vi.fn()} onOpenAi={vi.fn()}
      astroWorkspaceDims={{ panelHeight: 600, wheelSize: 500, wheelWidth: 516 }}
      shown={[]} planetSymbols={{}} names={{}} />);
    const quick = screen.getByRole("group", { name: "占星快捷功能" });
    const actions = within(quick).getAllByRole("button");
    expect(actions).toHaveLength(9);
    actions.forEach(button => {
      button.focus();
      expect(button).toHaveFocus();
      expect(button.tabIndex).toBe(0);
      expect(button).not.toHaveAttribute("aria-selected");
    });
    expect(onOpenDirection).not.toHaveBeenCalled();
    fireEvent.click(within(quick).getByRole("button", { name: "主限" }));
    expect(onOpenDirection).toHaveBeenCalledExactlyOnceWith("primarydirect");
  });

  it("moves the Zi Wei details selection by arrow key and associates the selected panel", async () => {
    render(<ZiWeiStudio chart={ziweiChart} />);
    const natal = screen.getByRole("tab", { name: "命盘" });
    await waitFor(() => within(screen.getByRole("tablist", { name: "紫微判读分类" })).getAllByRole("tab").forEach(expectPanelFor));
    natal.focus();
    fireEvent.keyDown(natal, { key: "ArrowRight" });
    const luck = screen.getByRole("tab", { name: "运限" });
    await waitFor(() => {
      expect(luck).toHaveFocus();
      expect(luck).toHaveAttribute("aria-selected", "true");
    });
    expectPanelFor(luck);
  });

  it("moves the astrology view mode by arrow key", async () => {
    render(<AstroResultStudio chart={astroChart} astroSettings={DEFAULT_ASTRO_SETTINGS} setAstroSettings={vi.fn()}
      showMobileSettingsDrawer={false} setShowMobileSettingsDrawer={vi.fn()}
      astroWorkspaceDims={{ panelHeight: 600, wheelSize: 500, wheelWidth: 516 }}
      shown={[]} planetSymbols={{}} names={{}} />);
    const group = screen.getByRole("radiogroup", { name: "占星移动端视图切换" });
    const first = within(group).getByRole("radio", { name: "星盘与速查" });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    const next = within(group).getByRole("radio", { name: "深度数据表" });
    await waitFor(() => {
      expect(next).toHaveFocus();
      expect(next).toBeChecked();
    });
  });

  it("associates every mobile data tab while keeping only the selected content mounted", async () => {
    const { container } = render(<AstroMobileDataDeck chartData={astroChart} settings={DEFAULT_ASTRO_SETTINGS} />);
    const list = screen.getByRole("tablist", { name: "占星数据分类" });
    await waitFor(() => within(list).getAllByRole("tab").forEach(expectPanelFor));
    expect(container.querySelector(".deck-panel-planets")).toBeInTheDocument();
    expect(container.querySelector(".deck-panel-aspects")).toBeNull();
    const first = within(list).getByRole("tab", { name: /行星落点/ });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    await waitFor(() => expect(within(list).getByRole("tab", { name: /相位网格/ })).toHaveAttribute("aria-selected", "true"));
    expect(container.querySelector(".deck-panel-planets")).toBeNull();
    expect(container.querySelector(".deck-panel-aspects")).toBeInTheDocument();
  });

  it("navigates vertical help tabs and only mounts the selected manual", async () => {
    const onChange = vi.fn();
    render(<HelpTabs orientation="vertical" onChange={onChange}>
      <TabPane key="first" tab="第一章">第一章正文</TabPane>
      <TabPane key="second" tab="第二章">第二章正文</TabPane>
    </HelpTabs>);
    const first = screen.getByRole("tab", { name: "第一章" });
    await waitFor(() => screen.getAllByRole("tab").forEach(expectPanelFor));
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowDown" });
    const second = screen.getByRole("tab", { name: "第二章" });
    await waitFor(() => {
      expect(second).toHaveFocus();
      expect(second).toHaveAttribute("aria-selected", "true");
    });
    expectPanelFor(second);
    expect(screen.getByText("第二章正文")).toBeInTheDocument();
    expect(screen.queryByText("第一章正文")).toBeNull();
    expect(onChange).toHaveBeenCalledWith("second");
    fireEvent.click(second);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("navigates the information deck with a single tab stop", async () => {
    function Example() {
      const [value, setValue] = useState("info");
      return <DeckTabBar items={[{ key: "info", label: "信息" }, { key: "aspects", label: "相位" }]}
        value={value} onSelect={setValue} />;
    }
    render(<Example />);
    const info = screen.getByRole("tab", { name: "信息" });
    const aspects = screen.getByRole("tab", { name: "相位" });
    expect(info).toHaveAttribute("tabindex", "0");
    expect(aspects).toHaveAttribute("tabindex", "-1");
    info.focus();
    fireEvent.keyDown(info, { key: "ArrowRight" });
    await waitFor(() => {
      expect(aspects).toHaveFocus();
      expect(aspects).toHaveAttribute("aria-selected", "true");
    });
  });

  it("associates the information deck's selected tab with its actual content", async () => {
    render(<AstroInfoDeck chartData={astroChart} settings={DEFAULT_ASTRO_SETTINGS} persistNatalSnapshot={false} />);
    await waitFor(() => within(screen.getByRole("tablist", { name: "星盘参数分栏" })).getAllByRole("tab").forEach(expectPanelFor));
    expectPanelFor(screen.getByRole("tab", { name: "信息" }));
    fireEvent.click(screen.getByRole("tab", { name: "相位" }));
    const aspects = screen.getByRole("tab", { name: "相位" });
    await waitFor(() => expect(aspects).toHaveAttribute("aria-selected", "true"));
    expectPanelFor(aspects);
  });

  it("exposes the classical degree system as a single-choice group", async () => {
    render(<AstroInfoDeck chartData={astroChart} settings={DEFAULT_ASTRO_SETTINGS}
      persistNatalSnapshot={false} initialTab="classical" />);
    const group = screen.getByRole("radiogroup", { name: "单度体系" });
    const first = within(group).getByRole("radio", { name: "迦勒底序" });
    expect(first).toBeChecked();
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    await waitFor(() => expect(within(group).getByRole("radio", { name: "三分序" })).toBeChecked());
  });

  it("navigates the Egyptian sub-tabs and associates the selected content", async () => {
    render(<AstroEgyptDecanPanel chartData={astroChart} />);
    await waitFor(() => within(screen.getByRole("tablist", { name: "埃及页签" })).getAllByRole("tab").forEach(expectPanelFor));
    const roster = screen.getByRole("tab", { name: "旬名录" });
    roster.focus();
    fireEvent.keyDown(roster, { key: "ArrowRight" });
    const tarot = screen.getByRole("tab", { name: "旬塔罗" });
    await waitFor(() => {
      expect(tarot).toHaveFocus();
      expect(tarot).toHaveAttribute("aria-selected", "true");
    });
    expectPanelFor(tarot);
  });

  it("retains the visited Egyptian tab when leaving and returning to the deck", () => {
    render(<AstroInfoDeck chartData={astroChart} settings={DEFAULT_ASTRO_SETTINGS} persistNatalSnapshot={false} />);
    fireEvent.click(screen.getByRole("tab", { name: "埃及" }));
    fireEvent.click(screen.getByRole("tab", { name: "旬塔罗" }));
    fireEvent.click(screen.getByRole("tab", { name: "信息" }));
    fireEvent.click(screen.getByRole("tab", { name: "埃及" }));
    expect(screen.getByRole("tab", { name: "旬塔罗" })).toHaveAttribute("aria-selected", "true");
  });

  it("preserves the visited Egyptian tab when its deck tab is temporarily hidden", () => {
    const { rerender } = render(<AstroInfoDeck chartData={astroChart} settings={DEFAULT_ASTRO_SETTINGS} persistNatalSnapshot={false} />);
    fireEvent.click(screen.getByRole("tab", { name: "埃及" }));
    fireEvent.click(screen.getByRole("tab", { name: "旬塔罗" }));
    rerender(<AstroInfoDeck chartData={astroChart} settings={DEFAULT_ASTRO_SETTINGS} persistNatalSnapshot={false} hideEgyptTab />);
    fireEvent.click(screen.getByRole("tab", { name: "信息" }));
    rerender(<AstroInfoDeck chartData={astroChart} settings={DEFAULT_ASTRO_SETTINGS} persistNatalSnapshot={false} />);
    fireEvent.click(screen.getByRole("tab", { name: "埃及" }));
    expect(screen.getByRole("tab", { name: "旬塔罗" })).toHaveAttribute("aria-selected", "true");
  });

  it("offers the collapsed coordinates as a keyboard-focusable action", () => {
    const expand = vi.fn();
    render(<SpatioTemporalCard activeProfile={{ ...params, id: "test", name: "测试盘" } as any} showTimeEdit={false} mobileView="portal" chart={astroChart}
      step="result" coordinatesCollapsed calculating={false} kind="astrology" timeStep="day" selectedModule={{ optionFields: [] } as any}
      formError="" onShowProfileModal={vi.fn()} onSetShowTimeEdit={vi.fn()} onSetCoordinatesCollapsed={expand}
      onSetTimeStep={vi.fn()} onStepTime={vi.fn()} onOpenWheelDatePicker={vi.fn()} onOpenWheelCityPicker={vi.fn()} />);
    const action = screen.getByRole("button", { name: /已收起.*点击展开/ });
    action.focus();
    expect(action).toHaveFocus();
    fireEvent.click(action);
    expect(expand).toHaveBeenCalledWith(false);
  });

  it("retains the symbolic-direction checkbox state through the shared checkbox", () => {
    render(<WesternSixTechniquesPanel chart={astroChart} />);
    fireEvent.change(screen.getByRole("combobox", { name: "选择六种西占技法" }), { target: { value: "symbolic" } });
    const checkbox = screen.getByRole("checkbox", { name: "交点逆向" });
    expect(checkbox).toHaveAttribute("data-slot", "checkbox");
    expect(checkbox).not.toBeChecked();
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
  });
});
