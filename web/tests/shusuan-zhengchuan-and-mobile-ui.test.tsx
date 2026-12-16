import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectOption } from "./helpers/select";
import { ShuSuanBoard } from "../src/renderers/shusuan/ShuSuanBoard";
import { ShuSuanTechniqueRail, type ShuSuanTechniqueRailProps } from "../src/renderers/shusuan/ShuSuanTechniqueRail";
import { SCHOOL_NAV, type ShuSuanSchool } from "../src/renderers/shusuan/shusuanConstants";
import { Tabs } from "../src/components/ui/tabs";
import { useTechniqueRail } from "../src/components/workbench/TechniqueRail";
import { TechniqueQuickFunctionsProvider } from "../src/components/workbench/TechniqueQuickFunctions";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, techniqueSnapshotMatchesChart } from "../src/ai/techniqueSnapshots";

describe("神数正传 · 六亲", () => {
  const chart = { kind: "zhengchuan", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" }, result: {} };
  afterEach(() => { cleanup(); localStorage.removeItem("xuanyu.shusuan.settings.v1"); });

  it("按同一生辰显示参考端的属相、妻姓推算和玄机卦", () => {
    render(<ShuSuanBoard chart={chart} />);
    chooseSelectOption("正传流派", "六亲属相姓氏断");
    const board = screen.getByLabelText("神数正传盘面");
    expect(board).toHaveTextContent("己巳");
    expect(board).toHaveTextContent("丁卯");
    expect(board).toHaveTextContent("辛未");
    expect(board).toHaveTextContent("2239");
    expect(board).toHaveTextContent("3 爻动");
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("属 兔");
    fireEvent.click(screen.getByRole("tab", { name: "妻室姓氏" }));
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("本格不推");
    fireEvent.click(screen.getByRole("tab", { name: "玄机卦" }));
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("申");
  });

  it("演算时辰与天象联动，不影响出生时支；日期变为空后停用旧盘", () => {
    const view = render(<ShuSuanBoard chart={chart} />);
    chooseSelectOption("正传流派", "六亲属相姓氏断");
    chooseSelectOption("演算时辰（留空取本人时支）", "子 时（昼夜·地四象）");
    const board = screen.getByLabelText("神数正传盘面");
    expect(board).toHaveTextContent("子 时逢「明」");
    expect(board).toHaveTextContent("4 爻动");
    chooseSelectOption("演算时天象", "晦（无月光）");
    expect(board).toHaveTextContent("子 时逢「晦」");
    expect(within(board).getByLabelText("四柱")).toHaveTextContent("甲午");
    view.rerender(<ShuSuanBoard chart={{ ...chart, params: { ...chart.params, date: "" } }} />);
    expect(board).toHaveTextContent("暂无数据");
    expect(board).not.toHaveTextContent("2239");
  });
});

describe("神数正传参考工作台与流派记忆", () => {
  const chart = {
    kind: "zhengchuan",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" },
    result: {},
  };

  afterEach(() => { cleanup(); __resetTechniqueSnapshots(); localStorage.removeItem("xuanyu.shusuan.settings.v1"); });

  describe("神数正传参考工作台", () => {
    it("默认展示铁板正传的真实起数、本命条文与完整流年", async () => {
      render(<ShuSuanBoard chart={chart} />);
      expect(screen.getByRole("combobox", { name: "正传流派" })).toHaveTextContent("铁板神数");
      expect(screen.queryByRole("combobox", { name: "刻数" })).toBeNull();
      const board = screen.getByLabelText("神数正传盘面");
      expect(board).toHaveTextContent("己巳");
      expect(board).toHaveTextContent("本命推算流程");
      expect(board).toHaveTextContent("905");
      expect(await screen.findByText("慷慨熱心腸,為人無鄙吝")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("tab", { name: "流年 108" }));
      const years = screen.getByLabelText("铁板流年条文");
      expect(within(years).getAllByRole("listitem")).toHaveLength(108);
    });

    it("求测时辰更新当前结果，缺失生辰时不保留上一张盘", () => {
      const view = render(<ShuSuanBoard chart={chart} />);
      const input = screen.getByLabelText("求测时辰（干支，留空取本人时柱）");
      fireEvent.change(input, { target: { value: "甲子" } });
      expect(screen.getByLabelText("神数正传盘面")).toHaveTextContent("求测时辰 甲子");
      view.rerender(<ShuSuanBoard chart={{ ...chart, params: {} }} />);
      expect(screen.getByLabelText("神数正传盘面")).toHaveTextContent("暂无数据");
      expect(screen.getByLabelText("神数正传盘面")).not.toHaveTextContent("905");
    });

    it("铁板快照只与实际保存的正传选项相匹配", async () => {
      const saved = {
        ...chart,
        params: {
          ...chart.params,
          options: { zhengchuanSchool: "tieban", zhengchuanAskGz: "乙丑", zhengchuanFatherAge: "27" },
        },
      };
      const view = render(<ShuSuanBoard chart={saved} />);
      await waitFor(() => expect(loadTechniqueSnapshot("zhengchuan")?.content).toContain("求测时辰：乙丑"));
      expect(techniqueSnapshotMatchesChart(loadTechniqueSnapshot("zhengchuan")!, saved)).toBe(true);

      fireEvent.change(screen.getByLabelText("求测时辰（干支，留空取本人时柱）"), { target: { value: "甲子" } });
      await waitFor(() => expect(loadTechniqueSnapshot("zhengchuan")?.content).toContain("求测时辰：甲子"));
      expect(techniqueSnapshotMatchesChart(loadTechniqueSnapshot("zhengchuan")!, saved)).toBe(false);
      const updated = { ...saved, params: { ...saved.params, options: { ...saved.params.options, zhengchuanAskGz: "甲子" } } };
      view.rerender(<ShuSuanBoard chart={updated} />);
      await waitFor(() => expect(techniqueSnapshotMatchesChart(loadTechniqueSnapshot("zhengchuan")!, updated)).toBe(true));
    });
  });

  it("未按起盘也保留当前正传流派，白名单偏好与逐盘查询参数分开", async () => {
    const publish = vi.fn();
    const view = render(<ShuSuanBoard chart={chart} onWorkspaceOptionsChange={publish} />);
    fireEvent.change(screen.getByLabelText("求测时辰（干支，留空取本人时柱）"), { target: { value: "甲子" } });
    chooseSelectOption("正传流派", "铁算心易（查询）");
    await waitFor(() => expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({ zhengchuanSchool: "xinyi", zhengchuanAskGz: "甲子" })));
    const pref = JSON.parse(localStorage.getItem("xuanyu.shusuan.settings.v1") || "{}");
    expect(pref.values.zhengchuanSchool).toBe("xinyi");
    expect(pref.values).not.toHaveProperty("zhengchuanAskGz");
    expect(pref.values).not.toHaveProperty("zhengchuanFatherAge");
    view.unmount();
    const restored = render(<ShuSuanBoard chart={chart} />);
    expect(screen.getByRole("combobox", { name: "正传流派" })).toHaveTextContent("铁算心易");
    restored.unmount();
    render(<ShuSuanBoard chart={{ ...chart, params: { ...chart.params, options: { zhengchuanSchool: "shaozi", zhengchuanFatherAge: "30" } } }} />);
    expect(screen.getByRole("combobox", { name: "正传流派" })).toHaveTextContent("邵子神数");
  });
});

describe("神数正传 · 铁算心易", () => {
  const chart = { kind: "zhengchuan", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" }, result: {} };
  afterEach(() => { cleanup(); localStorage.removeItem("xuanyu.shusuan.settings.v1"); });

  it("按参考查询表展示八刻、项目和性情，选择项与所得同步", () => {
    render(<ShuSuanBoard chart={chart} />);
    chooseSelectOption("正传流派", "铁算心易（查询）");
    const board = screen.getByLabelText("神数正传盘面");
    expect(board).toHaveTextContent("本支条文库古籍未载");
    expect(board).toHaveTextContent("2733");
    expect(board).toHaveTextContent("3138、3020");
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("一刻 × 乾");
    chooseSelectOption("查询项目", "官祿");
    fireEvent.click(screen.getByRole("tab", { name: "官祿项" }));
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("2423");
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("× 2404、●○ 2423");
    fireEvent.click(screen.getByRole("radio", { name: "女命" }));
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("2404");
  });

  it("查询层不依赖生辰，可切换刻宫和性情余数", () => {
    render(<ShuSuanBoard chart={{ ...chart, params: {} }} />);
    chooseSelectOption("正传流派", "铁算心易（查询）");
    chooseSelectOption("刻数", "二刻");
    chooseSelectOption("八宫", "兌");
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("二刻 × 兌");
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("困");
    chooseSelectOption("性情项 · 余数", "2");
    fireEvent.click(screen.getByRole("tab", { name: "性情项" }));
    expect(screen.getByLabelText("数算信息")).toHaveTextContent("3004、3443");
  });
});

describe("数算技法导航", () => {
  function StandaloneRail({ activeSchool, onSelectSchool }: Omit<ShuSuanTechniqueRailProps, "layout">) {
    const layout = useTechniqueRail(SCHOOL_NAV.length);
    return <Tabs orientation={layout.orientation} value={activeSchool === "zhengguan" ? "zhengchuan" : activeSchool}
      onValueChange={onSelectSchool}>
      <ShuSuanTechniqueRail layout={layout} activeSchool={activeSchool} onSelectSchool={onSelectSchool} />
    </Tabs>;
  }

  function viewport(initial: boolean) {
    let matches = initial;
    const compact = "(max-width: 1023px)";
    const listeners = new Set<(event: MediaQueryListEvent) => void>();
    vi.stubGlobal("matchMedia", vi.fn((media: string) => ({
      media, get matches() { return matches && media === compact; }, onchange: null,
      addEventListener: (_type: string, fn: (event: MediaQueryListEvent) => void) => { if (media === compact) listeners.add(fn); },
      removeEventListener: (_type: string, fn: (event: MediaQueryListEvent) => void) => listeners.delete(fn),
      addListener: (fn: (event: MediaQueryListEvent) => void) => { if (media === compact) listeners.add(fn); },
      removeListener: (fn: (event: MediaQueryListEvent) => void) => listeners.delete(fn),
      dispatchEvent: () => true,
    })));
    return (next: boolean) => act(() => {
      matches = next;
      listeners.forEach((fn) => fn({ matches, media: compact } as MediaQueryListEvent));
    });
  }

  afterEach(() => vi.unstubAllGlobals());

  it("桌面使用扁平全量横向页签，支持方向键循环与浮层直达全量 9 项", async () => {
    viewport(false);
    const selected = vi.fn();
    function Fixture() {
      const [school, setSchool] = useState<ShuSuanSchool>("shaozi");
      return <StandaloneRail activeSchool={school} onSelectSchool={(next) => { selected(next); setSchool(next); }} />;
    }
    render(<Fixture />);
    const list = screen.getByRole("navigation", { name: "数算技法导航" });
    expect(list).toHaveAttribute("data-workbench-rail", "top");
    expect(list).toHaveAttribute("data-rail-picker", "true");
    const tabs = within(list).getAllByRole("tab");
    expect(tabs).toHaveLength(9);
    expect(within(list).getByRole("tablist")).not.toHaveAttribute("aria-orientation", "vertical");
    expect(tabs.filter((tab) => tab.tabIndex === 0)).toHaveLength(1);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(tabs[0]).toHaveAttribute("data-slot", "tabs-trigger");
    act(() => tabs[0].focus());
    fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    await waitFor(() => expect(tabs[1]).toHaveFocus());
    expect(tabs[1]).toHaveAttribute("aria-selected", "true");
    expect(tabs[0]).toHaveAttribute("aria-selected", "false");
    expect(selected).toHaveBeenCalledTimes(1);
    expect(selected).toHaveBeenLastCalledWith("tieban");
    fireEvent.keyDown(tabs[1], { key: "End" });
    await waitFor(() => expect(tabs[tabs.length - 1]).toHaveFocus());

    // Open grouped overflow popover to select a school beyond the quick slice
    const overflowBtn = within(list).getByRole("button", { name: "数算技法" });
    fireEvent.click(overflowBtn);
    const zhengchuan = await screen.findByRole("button", { name: /神数正传/ });
    fireEvent.click(zhengchuan);
    expect(selected).toHaveBeenLastCalledWith("zhengchuan");
  });

  it("窄屏保持分层横向导航与底部全量分组抽屉，并保留再次点击当前技法的行为", async () => {
    const resize = viewport(false);
    const selected = vi.fn();
    function Fixture() {
      const [school, setSchool] = useState<ShuSuanSchool>("shaozi");
      return <StandaloneRail activeSchool={school} onSelectSchool={(next) => { selected(next); setSchool(next); }} />;
    }
    render(<Fixture />);
    const list = screen.getByRole("navigation", { name: "数算技法导航" });
    const tabs = within(list).getAllByRole("tab");
    fireEvent.click(tabs[0]);
    expect(selected).toHaveBeenCalledTimes(1);
    expect(selected).toHaveBeenLastCalledWith("shaozi");
    resize(true);
    expect(within(list).getByRole("tablist")).not.toHaveAttribute("aria-orientation", "vertical");
    act(() => tabs[0].focus());
    fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    await waitFor(() => expect(tabs[1]).toHaveFocus());
    expect(tabs[1]).toHaveAttribute("aria-selected", "true");
    expect(selected).toHaveBeenCalledTimes(2);
    fireEvent.click(tabs[1]);
    expect(selected).toHaveBeenCalledTimes(3);
    fireEvent.click(within(list).getByRole("tab", { name: "鬼谷分定经" }));
    expect(selected).toHaveBeenCalledTimes(4);
    expect(selected).toHaveBeenLastCalledWith("fendjing");
  });

  it("正传别名保留当前项并可再次触发导航", () => {
    const selected = vi.fn();
    render(<StandaloneRail activeSchool="zhengguan" onSelectSchool={selected} />);
    const current = within(screen.getByRole("navigation", { name: "数算技法导航" })).getByRole("tab", { name: "神数正传" });
    expect(current).toHaveAttribute("aria-selected", "true");
    fireEvent.click(current);
    expect(selected).toHaveBeenCalledExactlyOnceWith("zhengchuan");
  });
});

describe("数算手机工作台抽屉与快捷栏", () => {
  const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" };
  const result = {
    dateStr: "1990-01-01", timeStr: "12:00:00",
    nanji: { palaceSection: "巳部", modeLabel: "公历精算", fourPillars: { year: "己巳" } },
    sections: [
      { title: "起盘", rows: [{ label: "宫部", value: "巳部" }] },
      { title: "条文查询", rows: [{ label: "执井", value: "查询条文" }] },
    ],
  };

  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it("手机先显示南极盘面，参数和判读在抽屉中保留状态", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: true,
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const recalculate = vi.fn();
    const selectSchool = vi.fn();
    render(<ShuSuanBoard chart={{ kind: "nanji", params, result }} onRecalculate={recalculate} onSelectSchool={selectSchool} />);

    expect(screen.getByLabelText("南极神数盘面")).toBeVisible();
    expect(screen.queryByRole("dialog", { name: "数算参数" })).toBeNull();
    expect(screen.queryByRole("complementary", { name: "数算信息" })).toBeNull();
    const navigation = screen.getByRole("navigation", { name: "数算技法导航" });
    expect(within(navigation).getByRole("combobox", { name: "数算技法" })).toHaveTextContent("南极神数");
    fireEvent.click(screen.getByRole("button", { name: "数算参数" }));
    let settings = screen.getByRole("dialog", { name: "数算参数" });
    expect(within(settings).queryByRole("navigation", { name: "数算技法导航" })).toBeNull();
    chooseSelectOption("宫部", "午部");
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "数算参数" }));
    settings = screen.getByRole("dialog", { name: "数算参数" });
    expect(within(settings).getByRole("combobox", { name: "宫部" })).toHaveTextContent("午部");
    fireEvent.click(within(settings).getByRole("button", { name: "起盘" }));
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({ options: expect.objectContaining({ nanjiSection: "午部" }) }));
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));

    fireEvent.click(screen.getByRole("button", { name: "数算判读" }));
    let details = screen.getByRole("dialog", { name: "数算判读" });
    fireEvent.click(within(details).getByRole("tab", { name: "查询" }));
    expect(within(details).getByText("查询条文")).toBeVisible();
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "数算判读" }));
    details = screen.getByRole("dialog", { name: "数算判读" });
    expect(within(details).getByRole("tab", { name: "查询" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(details, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "数算判读" })).toBeNull();

    chooseSelectOption("数算技法", "北极神数");
    expect(selectSchool).toHaveBeenCalledWith("beiji");
    expect(within(navigation).getByRole("combobox", { name: "数算技法" })).toHaveTextContent("北极神数");
  });

  it("主邵子手机判读提供四个参考结果页", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    render(<ShuSuanBoard chart={{
      kind: "shaozi", params,
      result: {
        shaozi: { tiaowenId: "2771" },
        sections: [
          { title: "起盘", rows: [] }, { title: "四柱", rows: [] }, { title: "四位起数", rows: [] },
          { title: "条文", rows: [{ label: "条文", value: "主邵子正文" }] },
        ],
      },
    }} />);
    expect(screen.getByLabelText("邵子神数盘面")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "数算判读" }));
    const details = screen.getByRole("dialog", { name: "数算判读" });
    for (const name of ["概览", "四柱", "起数", "条文"]) expect(within(details).getByRole("tab", { name })).toBeVisible();
    fireEvent.click(within(details).getByRole("tab", { name: "条文" }));
    expect(details).toHaveTextContent("主邵子正文");
  });

  it("手机顶部查询快捷项直接打开对应判读，不要求再点底部入口", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: true,
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    render(<TechniqueQuickFunctionsProvider kind="nanji">
      <ShuSuanBoard chart={{ kind: "nanji", params, result }} />
    </TechniqueQuickFunctionsProvider>);
    const quick = within(screen.getByRole("group", { name: "南极神数快捷功能" }));
    fireEvent.click(quick.getByRole("button", { name: "查询" }));
    const details = screen.getByRole("dialog", { name: "数算判读" });
    expect(within(details).getByRole("tab", { name: "查询" })).toHaveAttribute("aria-selected", "true");
    expect(within(details).getByText("查询条文")).toBeVisible();
    expect(quick.queryByRole("button", { name: "AI助手" })).toBeNull();
  });
});
