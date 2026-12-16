import React, { useState } from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { BaZiStudio } from "../src/renderers/bazi/BaZiStudio";
import { BaZiSettingsSidebar } from "../src/renderers/bazi/BaZiSettingsSidebar";
import { DEFAULT_BAZI_OPT } from "../src/renderers/bazi/settings/baziSettingsConstants";
import { chooseSelectValue } from "./helpers/select";

const oracle = JSON.parse(readFileSync(resolve(process.cwd(), "src-tauri/test-data/bazi-ui-oracle.json"), "utf8"));
function sourceNode(index: number, memo = new Map<number, any>()): any {
  if (memo.has(index)) return memo.get(index);
  const node = oracle.nodes[index];
  if (Object.prototype.hasOwnProperty.call(node, "atom")) return node.atom;
  const value: any = node.array ? [] : {};
  memo.set(index, value);
  if (node.array) for (const child of node.array) value.push(sourceNode(child, memo));
  else for (const [key, child] of node.object) value[key] = sourceNode(child, memo);
  return value;
}
const baseline = sourceNode(oracle.cases.find((item: any) => item.id === "baseline").expectedRef).bazi;

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("PC 八字双模式宽适两栏工作台 (BaZi Desktop Studio Suite)", () => {
  const mockBaziResult = {
    gender: "male",
    nongli: {
      year: 2003, month: "冬月", day: "初五", birth: "2003-11-28 16:30:25",
      clockTime: "2003-11-28 16:30:25", solarTime: "2003-11-28 16:47:37", shengXiaoLichun: "羊", jiedelta: "小雪后第6天",
    },
    directInfo: "出生后6年10个月0天0时起运",
    directTime: "2010-09-28 16:47:37",
    tiaohou: ["丙火", "戊土"],
    gejuYongShen: {
      geju: { name: "偏印格", tenGod: "枭", gan: "癸", via: "本气透干" },
      chengBai: { verdict: "破格", reason: "月令本气透出，破印格成" },
      schools: [
        { school: "扶抑派", verdict: "身强", xi: ["火", "土", "金"], ji: ["木", "水"], note: "" },
        { school: "格局派", verdict: "偏印格", xi: ["金", "火"], ji: ["木"], note: "" },
        { school: "调候派", verdict: "冬月寒木", xi: ["丙", "戊"], ji: [], note: "" },
      ],
    },
    fourColumns: {
      year: { ganzi: "癸未", stem: { cell: "癸", element: "Water", relative: "偏印" }, branch: { cell: "未", element: "Earth", relative: "墓" }, stemInBranch: [{ cell: "己", relative: "七杀" }, { cell: "丁", relative: "食神" }, { cell: "乙", relative: "比肩" }], naying: "杨柳木", nayingPhase: "墓", ganziPhase: "墓", xunEmpty: "申酉" },
      month: { ganzi: "癸亥", stem: { cell: "癸", element: "Water", relative: "偏印" }, branch: { cell: "亥", element: "Water", relative: "死" }, stemInBranch: [{ cell: "壬", relative: "正印" }, { cell: "甲", relative: "劫财" }], naying: "大海水", nayingPhase: "死", ganziPhase: "死", xunEmpty: "子丑" },
      day: { ganzi: "乙巳", stem: { cell: "乙", element: "Wood", relative: "日元" }, branch: { cell: "巳", element: "Fire", relative: "沐浴" }, stemInBranch: [{ cell: "丙", relative: "伤官" }, { cell: "戊", relative: "正财" }, { cell: "庚", relative: "正官" }], naying: "覆灯火", nayingPhase: "沐浴", ganziPhase: "沐浴", xunEmpty: "寅卯" },
      time: { ganzi: "甲申", stem: { cell: "甲", element: "Wood", relative: "劫财" }, branch: { cell: "申", element: "Metal", relative: "胎" }, stemInBranch: [{ cell: "庚", relative: "正官" }, { cell: "壬", relative: "正印" }, { cell: "戊", relative: "正财" }], naying: "泉中水", nayingPhase: "胎", ganziPhase: "胎", xunEmpty: "午未" },
    },
    direction: [
      { startYear: 2003, age: 1, mainDirect: { ganzi: "童限", naying: "小运" }, subDirect: [{ year: 2003, ganzi: "癸未", naying: "杨柳木" }, { year: 2004, ganzi: "甲申", naying: "泉中水" }] },
      { startYear: 2010, age: 7, mainDirect: { ganzi: "壬戌", naying: "大海水" }, subDirect: [{ year: 2010, ganzi: "庚寅", naying: "松柏木" }, { year: 2011, ganzi: "辛卯", naying: "松柏木" }] },
      { startYear: 2020, age: 17, mainDirect: { ganzi: "辛酉", naying: "石榴木" }, subDirect: [{ year: 2020, ganzi: "庚子", naying: "壁上土" }, { year: 2026, ganzi: "丙午", naying: "天河水" }] },
    ],
  };

  it("默认进入简明解读两栏工作台：展示日主画像、身强弱天平、去重元信息与大运流年双轨", () => {
    const { container } = render(
      <BaZiStudio
        baziResult={mockBaziResult}
        columns={mockBaziResult.fourColumns}
        chartName="李鈵鈺"
        chartParams={{ date: "2003-11-28", time: "16:30:25", cityName: "黄岩区", latitude: 28.65, longitude: 121.25 }}
        baziChartStyle="fine"
        setBaziChartStyle={vi.fn()}
        baziOpt={DEFAULT_BAZI_OPT}
        setBaziOpt={vi.fn()}
        showMobileSettingsDrawer={false}
        setShowMobileSettingsDrawer={vi.fn()}
      />,
    );

    expect(container.querySelector('[data-bazi-layout="modern-two-column"]')).toBeTruthy();
    expect(screen.getByRole("radio", { name: "简明解读" })).toHaveAttribute("aria-checked", "true");
    const topbar = screen.getByLabelText("八字工作台控制带");
    expect(topbar.textContent).toContain("乾造");
    expect(topbar.textContent).toContain("农历 2003年冬月初五");
    expect(topbar.textContent).toContain("出生后6年10个月0天0时起运");
    expect(topbar.textContent).not.toContain("后端 directAge");

    expect(container.querySelector('[data-bazi-day-master="true"]')).toBeTruthy();
    expect(container.querySelector(".xuanyu-bazi-fine-chart")).toBeTruthy();
    expect(container.querySelector(".bazi-luck-flow-interactive-panel")).toBeTruthy();
    expect(screen.getByRole("button", { name: /流月·流日·流时/ })).toHaveAttribute("aria-expanded", "false");

    const inspector = screen.getByLabelText("八字简明解读舱");
    expect(within(inspector).getByText(/乙木日主 · 花草藤萝/)).toBeVisible();
    expect(within(inspector).getByRole("tab", { name: "命局画像" })).toBeVisible();
    expect(within(inspector).getByRole("tab", { name: "五行喜忌" })).toBeVisible();
    expect(within(inspector).getByRole("tab", { name: "岁运锦囊" })).toBeVisible();
    expect(within(inspector).getByRole("tab", { name: "问策解读" })).toBeVisible();
  });

  it("一键切入专业研盘：显示盘式切钮、8大流派下拉、4页签专业断语舱并支持钉选左侧参数栏", async () => {
    const handleStyleChange = vi.fn();
    const handleOptChange = vi.fn();
    function Fixture() {
      const [opt, setOpt] = useState(DEFAULT_BAZI_OPT);
      const [style, setStyle] = useState<"fine" | "simple" | "ancient">("fine");
      const [drawer, setDrawer] = useState(false);
      return (
        <BaZiStudio
          baziResult={mockBaziResult}
          columns={mockBaziResult.fourColumns}
          chartName="李鈵鈺"
          chartParams={{ date: "2003-11-28", time: "16:30:25", cityName: "黄岩区", latitude: 28.65, longitude: 121.25 }}
          baziChartStyle={style}
          setBaziChartStyle={(s) => { handleStyleChange(s); setStyle(s); }}
          baziOpt={opt}
          setBaziOpt={(next: React.SetStateAction<typeof DEFAULT_BAZI_OPT>) => {
            const val = typeof next === "function" ? next(opt) : next;
            handleOptChange(val);
            setOpt(val);
          }}
          showMobileSettingsDrawer={drawer}
          setShowMobileSettingsDrawer={setDrawer}
        />
      );
    }

    const { container } = render(<Fixture />);
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    fireEvent.click(screen.getByRole("radio", { name: "简盘" }));
    expect(handleStyleChange).toHaveBeenCalledWith("simple");
    fireEvent.click(screen.getByRole("radio", { name: "古法盘" }));
    expect(handleStyleChange).toHaveBeenCalledWith("ancient");
    fireEvent.click(screen.getByRole("radio", { name: "细盘" }));

    fireEvent.click(screen.getByRole("button", { name: /主用流派：/ }));
    fireEvent.click(await screen.findByRole("menuitem", { name: /月令格局/ }));
    expect(handleOptChange).toHaveBeenCalledWith(expect.objectContaining({ school: "geju", showSchoolMarks: true }));

    const proDeck = screen.getByLabelText("八字专业研学信息甲板");
    fireEvent.click(within(proDeck).getByRole("tab", { name: "格局用神" }));
    await waitFor(() => {
      const yongTable = container.querySelector(".xuanyu-bazi-yong-table-wrap");
      expect(yongTable?.textContent).toContain("格局派");
      expect(yongTable?.querySelector(".yong-school-cur-tag")?.textContent).toContain("主用");
    });

    fireEvent.click(screen.getByRole("button", { name: "固定左侧参数栏" }));
    expect(container.querySelector('[data-bazi-layout="pro-three-column"]')).toBeTruthy();
    expect(screen.getByLabelText("固定八字参数栏").textContent).toContain("时间与地点");

    fireEvent.click(screen.getByRole("radio", { name: /2020.*17岁.*辛.*酉/i }));
    expect(container.querySelector(".xuanyu-bazi-fine-chart")?.textContent).toContain("辛");
    expect(container.querySelector(".xuanyu-bazi-fine-chart")?.textContent).toContain("酉");
  });

  it("handles time stepping with 4-minute intervals ('四分钟') correctly", () => {
    const handleRecalc = vi.fn();
    render(
      <BaZiSettingsSidebar
        chartData={{ params: { date: "2003-11-28", time: "16:30:25", cityName: "黄岩区", latitude: 28.65, longitude: 121.26 } }}
        baziOpt={DEFAULT_BAZI_OPT}
        onUpdateBaziOpt={() => {}}
        onRecalculate={handleRecalc}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "前进一个时间步长" }));
    expect(handleRecalc).toHaveBeenCalledWith(expect.objectContaining({ date: "2003-11-28", time: "16:34:25" }));
    fireEvent.click(screen.getByRole("button", { name: "后退一个时间步长" }));
    expect(handleRecalc).toHaveBeenCalledWith(expect.objectContaining({ date: "2003-11-28", time: "16:30:25" }));
  });

  it("仅在无 directInfo 时将后端 directAge 格式化为人类可读起运文案，不暴露内部调试字样", () => {
    const { directInfo: _omit, ...withoutInfo } = mockBaziResult;
    const withAgeOnly = { ...withoutInfo, directAge: 8.338260030864198 };
    render(
      <BaZiStudio
        baziResult={withAgeOnly}
        columns={withAgeOnly.fourColumns}
        chartName="起运格式化校验"
        chartParams={{ date: "2003-11-28", time: "16:30:25", latitude: 28.65, longitude: 121.25 }}
        baziChartStyle="fine"
        setBaziChartStyle={() => {}}
        baziOpt={DEFAULT_BAZI_OPT}
        setBaziOpt={() => {}}
        showMobileSettingsDrawer={false}
        setShowMobileSettingsDrawer={() => {}}
      />,
    );
    expect(screen.getByText(/出生后 8\.34 年起运/)).toBeTruthy();
    expect(screen.queryByText(/后端 directAge/)).toBeNull();
  });
});

describe("八字重构布局层：PC 两栏单一纵流 + 移动端自然长卷 + 三主题矿物五行色", () => {
  function StudioFixture({ opt = DEFAULT_BAZI_OPT }: { opt?: typeof DEFAULT_BAZI_OPT }) {
    const [drawer, setDrawer] = useState(false);
    return (
      <BaZiStudio
        baziResult={baseline}
        columns={baseline.fourColumns}
        chartName="真源命盘"
        chartParams={{ date: "1990-05-18", time: "23:30:00", timeAlg: 0 }}
        baziChartStyle="fine"
        setBaziChartStyle={vi.fn()}
        baziOpt={opt}
        setBaziOpt={vi.fn()}
        showMobileSettingsDrawer={drawer}
        setShowMobileSettingsDrawer={setDrawer}
      />
    );
  }

  it("三主题高对比矿物五行色与两栏单一纵流 CSS 规则完整声明", () => {
    const css = readFileSync(resolve(process.cwd(), "src/styles/modules/bazi/bazi-studio.css"), "utf8");
    const wuxingTokens = readFileSync(resolve(process.cwd(), "src/styles/v2/wuxing-tokens.css"), "utf8");
    expect(wuxingTokens).toContain(':root[data-theme="ink"]');
    expect(wuxingTokens).toContain(':root[data-theme="paper"]');
    expect(wuxingTokens).toContain(':root[data-theme="paper"][data-xuanyu-tone="snow"]');
    expect(wuxingTokens).toContain("--xy-wuxing-metal:");
    expect(css).toContain("--horosa-bazi-metal: var(--xy-wuxing-metal)");
    expect(css).toContain(".bazi-main-stage");
    expect(css).toContain(".bazi-inspector-stage");
    expect(css).toContain(".bazi-mobile-stream-root");
  });

  it("PC 端默认两栏无嵌套矮盒，命盘参数通过抽屉完整可达起盘/口径/显示三页签", () => {
    render(<StudioFixture />);
    fireEvent.click(screen.getByRole("button", { name: "命盘参数" }));
    const drawer = screen.getByRole("dialog", { name: "八字参数设置抽屉" });
    const inlineSettings = within(drawer);
    const categories = within(inlineSettings.getByRole("tablist", { name: "八字参数分类" }));
    for (const [category, controls] of [
      ["起盘", ["时间与地点", "时间算法", "晚子时"]],
      ["口径", ["命宫起法", "主用流派", "神煞查法"]],
      ["显示", ["刑冲破害", "神煞分组"]],
    ] as const) {
      fireEvent.click(categories.getByRole("tab", { name: category }));
      const panel = within(inlineSettings.getByRole("tabpanel", { name: category }));
      for (const control of controls) expect(panel.getByText(control, { exact: true })).toBeVisible();
    }
  });

  it("大运流年默认双轨清晰展示，支持一键展开流月/流日/流时细流", () => {
    render(<StudioFixture />);
    const toggleBtn = screen.getByRole("button", { name: /流月·流日·流时/ });
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggleBtn);
    expect(screen.getByRole("button", { name: /收起细流/ })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("流月")).toBeVisible();
  });

  it("旧版原典模式 (legacy) 依然完整可达主盘与八信息页签", () => {
    render(<StudioFixture opt={{ ...DEFAULT_BAZI_OPT, uiMode: "legacy" }} />);
    expect(screen.getByLabelText("八字旧盘主盘")).toBeTruthy();
    expect(screen.getByLabelText("八字旧盘八信息页签")).toBeTruthy();
  });
});

describe("bazi-mobile-workbench", () => {
  function Studio() {
    const [options, setOptions] = useState(DEFAULT_BAZI_OPT);
    const [drawer, setDrawer] = useState(false);
    const [style, setStyle] = useState<"fine" | "simple" | "ancient">("fine");
    return (
      <BaZiStudio
        baziResult={baseline}
        columns={baseline.fourColumns}
        chartName="测试命盘"
        chartParams={{ date: "1990-05-18", time: "23:30:00", timeAlg: 0 }}
        baziChartStyle={style}
        setBaziChartStyle={setStyle}
        baziOpt={options}
        setBaziOpt={setOptions}
        showMobileSettingsDrawer={drawer}
        setShowMobileSettingsDrawer={setDrawer}
      />
    );
  }

  it("手机端采用自然长卷流（无遮挡悬浮底栏），参数抽屉完整渲染且关闭后保留选择", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 767px)", addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const view = render(<Studio />);
    try {
      expect(screen.getByLabelText("四柱盘面与行运流年")).toBeVisible();
      const boardRegion = screen.getByRole("region", { name: "四柱盘面" });
      expect(boardRegion.querySelector(".xuanyu-bazi-fine-chart-core")).not.toBeNull();
      expect(within(boardRegion).getByText("日柱")).toBeVisible();
      expect(within(boardRegion).getByText("时柱")).toBeVisible();
      expect(within(boardRegion).queryByText("动态岁运")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "并入岁运" }));
      expect(boardRegion.querySelector(".xuanyu-bazi-fine-chart-wide")).not.toBeNull();
      expect(within(boardRegion).getByText("动态岁运")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "仅看四柱" }));
      expect(boardRegion.querySelector(".xuanyu-bazi-fine-chart-core")).not.toBeNull();

      expect(screen.getByLabelText("八字简明解读舱")).toBeVisible();
      expect(screen.queryByRole("dialog", { name: "八字参数设置抽屉" })).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "八字参数" }));
      const settings = screen.getByRole("dialog", { name: "八字参数设置抽屉" });
      fireEvent.click(within(settings).getByRole("tab", { name: "口径" }));
      chooseSelectValue("主用流派", "mangpai");
      expect(within(settings).getByRole("combobox", { name: "主用流派" })).toHaveTextContent("盲派");

      fireEvent.click(within(settings).getByRole("button", { name: "关闭抽屉" }));
      fireEvent.click(screen.getByRole("button", { name: "八字参数" }));
      const reopened = screen.getByRole("dialog", { name: "八字参数设置抽屉" });
      fireEvent.click(within(reopened).getByRole("tab", { name: "口径" }));
      expect(within(reopened).getByRole("combobox", { name: "主用流派" })).toHaveTextContent("盲派");
      fireEvent.click(within(reopened).getByRole("button", { name: "关闭抽屉" }));

      fireEvent.click(screen.getByRole("radio", { name: "专业" }));
      expect(screen.getByRole("group", { name: "八字盘式与流派速切" })).toBeVisible();
      expect(screen.getByLabelText("八字专业研学信息甲板")).toBeVisible();
    } finally {
      view.unmount();
      vi.unstubAllGlobals();
    }
  });
});
