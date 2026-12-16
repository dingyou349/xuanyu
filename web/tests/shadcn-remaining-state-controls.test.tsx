import React, { useState } from "react";
import { expect, it } from "vitest";
import { writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AstroDisplayStyleSection } from "../src/renderers/astroSettings/AstroDisplayStyleSection";
import { DEFAULT_ASTRO_SETTINGS } from "../src/renderers/astroSettings/astroSettingsConstants";
import { LuoPanSidebar } from "../src/renderers/luopan/LuoPanSidebar";
import { QiZhengSettingsSidebar } from "../src/renderers/qizheng/QiZhengSettingsSidebar";
import { ZiWeiRulePanel } from "../src/renderers/ziwei/ZiWeiRulePanel";
import { VedicPlanetDetailPanel } from "../src/renderers/vedic/VedicPlanetDetailPanel";
import { PdFilterStrip } from "../src/direction/components/PdFilterStrip";
import { ZiWeiLuckPanel } from "../src/renderers/ziwei/ZiWeiLuckPanel";
import { emptyLuckSel } from "../src/renderers/ziwei/ziweiLuck";
import moduleResults from "./fixtures/module-results.json";

it("星盘显示快捷项公布开关状态并跟随真实设置", () => {
  function Fixture() {
    const [settings, setSettings] = useState(DEFAULT_ASTRO_SETTINGS);
    return <AstroDisplayStyleSection settings={settings} updateSetting={(key, value) => setSettings(old => ({ ...old, [key]: value }))} />;
  }
  render(<Fixture />);
  const button = screen.getByRole("button", { name: "宫位与黄道" });
  const initial = button.getAttribute("aria-pressed");
  expect(["true", "false"]).toContain(initial);
  fireEvent.click(button);
  expect(button).toHaveAttribute("aria-pressed", initial === "true" ? "false" : "true");
});

it("七政相位和星曜筛选公布各自状态", () => {
  writeStudioViewMode("qizheng", "pro");
  function Fixture() {
    const [display, setDisplay] = useState<Record<string, any>>({});
    return <QiZhengSettingsSidebar fields={{}} display={display} onFieldsChange={() => {}}
      onDisplayChange={patch => setDisplay(old => ({ ...old, ...patch }))} />;
  }
  render(<Fixture />);
  fireEvent.click(screen.getByRole("tab", { name: "显示" }));
  const planet = screen.getByTitle("隐藏太阴");
  expect(planet).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(planet);
  expect(screen.getByTitle("显示太阴")).toHaveAttribute("aria-pressed", "false");
});

it("风水设置视图支持方向键并切换对应内容", async () => {
  function Fixture() {
    const [tab, setTab] = useState<"base" | "naqi_rules">("base");
    return <LuoPanSidebar leftTab={tab} setLeftTab={setTab} hasFloorPlan={false}
      setHasFloorPlan={() => {}} setMarkers={() => {}} unitDoorNorth="" setUnitDoorNorth={() => {}}
      entryDoorAngle="" setEntryDoorAngle={() => {}} markerType="" setMarkerType={() => {}}
      handleAddMarker={() => {}} handleClearMarkers={() => {}} handleExportPng={() => {}}
      handleExportSvg={() => {}} onOpenEngine={() => {}} />;
  }
  render(<Fixture />);
  const group = screen.getByRole("radiogroup", { name: "风水设置视图" });
  const base = within(group).getByRole("radio", { name: "基础", checked: true });
  base.focus();
  fireEvent.keyDown(base, { key: "ArrowRight" });
  const next = within(group).getByRole("radio", { name: "纳气盘" });
  await waitFor(() => expect(next).toHaveFocus());
  expect(next).toBeChecked();
  expect(screen.queryByText("图片与房屋")).not.toBeInTheDocument();
});

it("紫微规则选择支持方向键并显示对应内容", async () => {
  render(<ZiWeiRulePanel />);
  const group = screen.getByRole("radiogroup", { name: "紫微规则" });
  const first = within(group).getByRole("radio", { name: "天干四化", checked: true });
  first.focus();
  fireEvent.keyDown(first, { key: "ArrowRight" });
  const next = within(group).getByRole("radio", { name: "十二宫论" });
  await waitFor(() => expect(next).toHaveFocus());
  expect(next).toBeChecked();
  expect(screen.getByText("✦ 十二宫位吉凶主掌")).toBeVisible();
});

it("印占逐分盘星曜可用方向键选择并更新原生明细", async () => {
  render(<VedicPlanetDetailPanel jyotish={(moduleResults as any).india.jyotish} />);
  const group = screen.getByRole("radiogroup", { name: "逐分盘星曜" });
  const first = within(group).getByRole("radio", { checked: true });
  const next = within(group).getAllByRole("radio")[1];
  first.focus(); fireEvent.keyDown(first, { key: "ArrowRight" });
  await waitFor(() => expect(next).toHaveFocus());
  expect(next).toBeChecked();
  expect(screen.getByTestId("vimchart-row-Moon-shadvarga-1")).toBeVisible();
});

it("主限相位筛选支持键盘且返回第一页", async () => {
  const pages: number[] = [];
  function Fixture() {
    const [aspect, setAspect] = useState("all");
    return <PdFilterStrip aspectFilter={aspect} setAspectFilter={setAspect}
      setPage={page => pages.push(page)} handleJumpAge={() => {}}
      searchKeyword="" setSearchKeyword={() => {}} />;
  }
  render(<Fixture />);
  const group = screen.getByRole("radiogroup", { name: "主限相位筛选" });
  const all = within(group).getByRole("radio", { name: "全部", checked: true });
  all.focus(); fireEvent.keyDown(all, { key: "ArrowRight" });
  const conjunction = within(group).getByRole("radio", { name: "☌ 合相" });
  await waitFor(() => expect(conjunction).toHaveFocus());
  expect(conjunction).toBeChecked();
  expect(pages).toEqual([1]);
});

it("紫微运限选择支持键盘并保留重复选择清除下级的行为", async () => {
  const branches = "子丑寅卯辰巳午未申酉戌亥";
  const chart = { birth: "1990-05-15 14:30:00", yearGan: "庚", yearZi: "午", gender: "male", yearPolar: "阳",
    houses: Array.from({ length: 12 }, (_, i) => ({ name: `宫${i}`, ganzi: `庚${branches[i]}`, direction: [5 + i * 10, 14 + i * 10] })) };
  function Fixture() {
    const [value, setValue] = useState(emptyLuckSel());
    return <ZiWeiLuckPanel chart={chart} value={value} onChange={setValue} />;
  }
  render(<Fixture />);
  expect(screen.getByLabelText("当前运限路径")).toHaveTextContent("本命盘");
  const decade = screen.getByRole("radiogroup", { name: "大限" });
  const first = within(decade).getAllByRole("radio")[0];
  fireEvent.click(first);
  const year = screen.getByRole("radiogroup", { name: "流年" });
  fireEvent.click(within(year).getAllByRole("radio")[0]);
  expect(screen.getByLabelText("当前运限路径")).toHaveTextContent("大限");
  expect(screen.getByLabelText("当前运限路径")).toHaveTextContent("流年");
  expect(within(year).getByRole("radio", { checked: true })).toBeInTheDocument();
  fireEvent.click(first);
  expect(screen.getByLabelText("当前运限路径")).not.toHaveTextContent("流年");
  expect(within(year).queryByRole("radio", { checked: true })).toBeNull();
  first.focus(); fireEvent.keyDown(first, { key: "ArrowRight" });
  const next = within(decade).getAllByRole("radio")[1];
  await waitFor(() => expect(next).toHaveFocus());
  expect(next).toBeChecked();
});
