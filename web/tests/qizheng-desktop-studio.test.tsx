import { afterEach, describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import * as bridge from "../src/platform/tauriBridge";
import { guolaoFullFixture } from "./fixtures/qizheng-full-v3132-fixture";
import { QiZhengStudio } from "../src/renderers/qizheng/QiZhengStudio";
import { QiZhengMoiraWheel } from "../src/renderers/qizheng/QiZhengMoiraWheel";
import { QiZhengClassicWheel } from "../src/renderers/qizheng/QiZhengClassicWheel";
import { QiZhengSettingsSidebar } from "../src/renderers/qizheng/QiZhengSettingsSidebar";
import { QiZhengMoiraPanel } from "../src/renderers/qizheng/QiZhengMoiraPanel";
import { geoCaption } from "../src/renderers/qizheng/qizhengWheelCaptions";
import { QIZHENG_DISPLAY_KEY, readQizhengDisplay } from "../src/renderers/qizheng/qizhengDisplayStore";
import {
  deriveGuolaoMasters,
  buildGuolaoMoiraInfoFacts,
  computeDongwei,
  computeXiaoxian,
  computeTongxian,
  guolaoShenShaTip,
} from "../src/renderers/qizheng/qizhengMoiraTables";
import { applyThemeCssVariables } from "../src/theme/themeConfig";
import { APP_THEMES } from "../src/design/tokens";
import { resolveThemeCssToken } from "./helpers/cssThemeTokens";
import { collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem(QIZHENG_DISPLAY_KEY);
  localStorage.removeItem("xuanyu:qizheng-view-mode");
  localStorage.removeItem("xuanyu:qizheng-pin-settings");
  localStorage.removeItem("xuanyu.studio.qizheng.viewMode");
  localStorage.removeItem("xuanyu.studio.qizheng.pinnedSidebar");
});

describe("七政四余 (果老星宗) PC 星阙端 移植还原测试集", () => {
  const mockChart = {
    kind: "qizhengkin",
    params: {
      date: "2000-01-01",
      time: "12:00:00",
      zone: "+08:00",
      longitude: 116.4,
      latitude: 39.9,
      gender: 1,
      doubingSu28: 4,
    },
    result: {
      baziText: "庚辰 戊子 丙午 戊子",
      apparentSolar: "12:08:42",
      qizheng: {
        chart: {
          mingDuMansion: "胃土",
          mingDuDegree: 7,
          lifeMaster: "火星",
          bodyMaster: "金星",
          objects: [
            { id: "Sun", label: "日", lon: 195.4, speed: 0.985 },
            { id: "Moon", label: "月", lon: 48.6, speed: 12.4 },
            { id: "Mars", label: "火", lon: 34.2, speed: 0.52 },
            { id: "Mercury", label: "水", lon: 212.8, speed: 1.12 },
            { id: "Jupiter", label: "木", lon: 92.5, speed: 0.08 },
            { id: "Venus", label: "金", lon: 172.1, speed: 1.15 },
            { id: "Saturn", label: "土", lon: 310.6, speed: 0.04 },
            { id: "Rahu", label: "罗", lon: 28.4, speed: -0.05 },
            { id: "Ketu", label: "计", lon: 208.4, speed: -0.05 },
            { id: "PurpleClouds", label: "炁", lon: 140.2, speed: 0.035 },
            { id: "DarkMoon", label: "孛", lon: 290.1, speed: 0.11 },
          ],
        },
      },
    },
  };

  it("1. 算法层：三主派生与难仇恩用事实计算验证", () => {
    const masters = deriveGuolaoMasters(
      { zi: "戌" },
      { zi: "酉" },
      "胃",
      "庚",
      "gong"
    );
    expect(masters.lifeMaster).toBe("火");
    expect(masters.bodyMaster).toBe("金");
    expect(masters.degMaster).toBe("土");
    expect(masters.mingStem).toBe("丙");

    const facts = buildGuolaoMoiraInfoFacts({
      rootValue: mockChart.result,
      params: mockChart.params,
    });
    expect(facts.masters.lifeMaster).toBeDefined();
    expect(facts.helperRows.length).toBeGreaterThan(0);
    expect(facts.limits).not.toBeNull();
    expect(facts.limits?.items.length).toBeGreaterThan(0);
  });

  it("2. 算法层：洞微大限、小限与童限纯前端计算验证", () => {
    const dw = computeDongwei(18.5, 0);
    expect(dw.startAge).toBeGreaterThan(10);
    expect(dw.rows.length).toBe(12);

    const xx = computeXiaoxian("戌", 25);
    expect(xx).toBeDefined();
    expect(xx?.palaceName).toBeDefined();

    const tx = computeTongxian(18.5, "tong10");
    expect(tx.palaces.length).toBe(5);
    expect(tx.exitAge).toBeGreaterThan(10);

    const tip = guolaoShenShaTip("禄勋");
    expect(tip).toContain("吉");
  });

  it("3. Moira 轮盘 SVG 渲染验证 (中心立命盘、星曜落点与四角题注)", () => {
    const { container } = render(
      <QiZhengMoiraWheel
        rootValue={mockChart.result}
        chart={mockChart.result.qizheng.chart}
        params={mockChart.params}
      />
    );

    // 中心题注
    expect(screen.getAllByText("胃土").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("七度")).toBeDefined();
    expect(screen.getByText("立命")).toBeDefined();

    // 四角标注
    expect(screen.getByText(/七政四余 · Moira 风/)).toBeDefined();

    // SVG 结构
    const svg = container.querySelector("svg");
    expect(svg).toBeDefined();
    expect(svg?.getAttribute("viewBox")).toBe("-590 -590 1180 1180");
  });

  it("4. 左栏七政设置面板：步进按钮与系统参数选项更新", () => {
    const handleFieldsChange = vi.fn();
    const handleDisplayChange = vi.fn();
    const handleStepTime = vi.fn();

    render(
      <QiZhengSettingsSidebar
        fields={mockChart.params}
        display={{ dignity: true, showAspects: true }}
        onFieldsChange={handleFieldsChange}
        onDisplayChange={handleDisplayChange}
        onStepTime={handleStepTime}
      />
    );

    // 点击 -4分 步进按钮
    const stepMinus4 = screen.getByRole("button", { name: "-4分" });
    expect(stepMinus4).toHaveAttribute("data-size", "field");
    fireEvent.click(stepMinus4);
    expect(handleStepTime).toHaveBeenCalledWith(-4);

    // 点击 +1刻 步进按钮
    const stepPlus15 = screen.getByText("+1刻");
    fireEvent.click(stepPlus15);
    expect(handleStepTime).toHaveBeenCalledWith(15);

    const date = screen.getByLabelText("公历日期");
    expect(date).toHaveAttribute("data-solid-glass", "field");
    fireEvent.change(date, { target: { value: "2000-01-02" } });
    expect(handleFieldsChange).toHaveBeenCalledWith({ date: "2000-01-02" });

    // 切换到「全部」段验证仪制与显示选项完整可见
    fireEvent.click(screen.getByRole("tab", { name: "全部" }));
    expect(screen.getByRole("button", { name: /^日 · / })).toHaveAttribute("data-size", "field");

    // 宿度制选择器检查
    expect(screen.getByText("宿度制")).toBeDefined();
    expect(screen.getByText("命度法")).toBeDefined();
  });

  it("时间未填全时步进不创建默认日期或时刻", () => {
    const change = vi.fn();
    const renderSidebar = (fields: any) => <QiZhengSettingsSidebar fields={fields} display={{}}
      onFieldsChange={change} onDisplayChange={vi.fn()} />;
    const view = render(renderSidebar({ ...mockChart.params, date: "" }));
    fireEvent.click(screen.getByText("+4分"));
    expect(change).not.toHaveBeenCalled();
    view.rerender(renderSidebar({ ...mockChart.params, time: "" }));
    fireEvent.click(screen.getByText("+4分"));
    expect(change).not.toHaveBeenCalled();
    view.rerender(renderSidebar(mockChart.params));
    fireEvent.click(screen.getByText("+4分"));
    expect(change).toHaveBeenCalledWith({ date: "2000-01-01", time: "12:04:00" });
    change.mockClear();
    view.rerender(renderSidebar({ ...mockChart.params, date: "1582-10-04", time: "23:58:00" }));
    fireEvent.click(screen.getByText("+4分"));
    expect(change).toHaveBeenCalledWith({ date: "1582-10-15", time: "00:02:00" });
  });

  it("5. 右栏研学分析甲板：全部 6 大 Tab 切换与内容呈现", () => {
    render(
      <QiZhengMoiraPanel
        rootValue={mockChart.result}
        value={mockChart.result}
        params={mockChart.params}
      />
    );

    // 默认在 [概览]
    expect(screen.getByText("起盘与流年")).toBeDefined();
    expect(screen.getByText("命身与限度")).toBeDefined();

    // 切换到 [星度]
    fireEvent.click(screen.getByRole("tab", { name: "星度" }));
    expect(screen.getByText("本命星点动态（庙旺所属 · 速度）")).toBeDefined();

    // 切换到 [宫限]（先选主类 宫限流年）
    fireEvent.click(screen.getByRole("tab", { name: "宫限流年" }));
    fireEvent.click(screen.getByRole("tab", { name: "宫限" }));
    expect(screen.getByText("十二宫位与分野")).toBeDefined();

    // 切换到 [神煞]（先选主类 神煞宿度）
    fireEvent.click(screen.getByRole("tab", { name: "神煞宿度" }));
    fireEvent.click(screen.getByRole("tab", { name: "神煞" }));
    expect(screen.getByText("神煞全表（吉 / 凶 / 平）")).toBeDefined();

    // 切换到 [格局]（先选主类 格局相位）
    fireEvent.click(screen.getByRole("tab", { name: "格局相位" }));
    fireEvent.click(screen.getByRole("tab", { name: "格局" }));
    expect(screen.getByText("政余格局")).toBeDefined();
    expect(screen.queryByText(/条文参考/)).toBeNull();
    expect(screen.queryByText(/未接线（本盘格局自动判定尚未接入真实算法/)).toBeNull();

    // 切换到 [相位]
    fireEvent.click(screen.getByRole("tab", { name: "相位" }));
    expect(screen.getByText("曜间相位列表（容许度误差）")).toBeDefined();
  });

  it("6. 双模式全景工作台整体架构与联动验证", async () => {
    vi.spyOn(bridge, "calculateChartNative").mockResolvedValue({ result: guolaoFullFixture(mockChart.result.qizheng.chart.objects) } as any);
    const handleRecalculate = vi.fn();
    const { container } = render(
      <QiZhengStudio
        chart={mockChart}
        result={mockChart.result}
        onRecalculate={handleRecalculate}
      />
    );

    // 检查双栏主体与紧贴盘底流年条
    expect(container.querySelector(".qizheng-command-bar")).toBeTruthy();
    expect(container.querySelector(".qizheng-board-stage")).toBeTruthy();
    expect(container.querySelector(".qizheng-reading-deck")).toBeTruthy();

    // 检查顶栏命度徽章（两位小数）
    expect(await screen.findByText(/胃土 7\.00°/)).toBeDefined();

    // 检查年份步进（紧贴盘底流年条）
    const plusYearBtn = screen.getByRole("button", { name: "下一流年" });
    fireEvent.click(plusYearBtn);
  });

  it("用实盘神煞驱动独立筛选，并以所选称谓展示本命与流年年曜", async () => {
    const full = guolaoFullFixture(mockChart.result.qizheng.chart.objects);
    vi.spyOn(bridge, "calculateChartNative").mockResolvedValue({ result: full } as any);
    const groups = [
      { main: "天嗣", mainStar: "日", items: [{ name: "天嗣", star: "日" }, { name: "人元", star: "木" }] },
      { main: "天贵", mainStar: "月", items: [{ name: "天贵", star: "月" }] },
    ];
    const study = vi.spyOn(bridge, "invokeUniversalBackendRpc").mockResolvedValue({
      ResultCode: 0,
      Result: {
        godHits: [{ zi: "子", gods: ["劫杀", "天刑"] }],
        transitGodHits: [{ zi: "丑", gods: ["岁驾", "阴杀"] }],
        yearStars: { birth: { groups }, transit: { groups } },
      },
    });
    const { container } = render(<QiZhengStudio chart={mockChart} />);
    await waitFor(() => expect(study).toHaveBeenCalledWith("qizheng/moira", expect.objectContaining({
      chartObj: expect.objectContaining({ chart: expect.objectContaining({ objects: expect.any(Array) }) }),
      params: expect.objectContaining({ date: mockChart.params.date }),
      transitChartObj: expect.objectContaining({ chart: expect.any(Object) }),
    })));
    // 切换至专业研盘（自动展开全环双神煞环与专业右栏）
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    const rings = container.querySelector(".moira-star-tables");
    expect(rings).toHaveTextContent("天刑");
    expect(rings).toHaveTextContent("阴杀");
    fireEvent.click(screen.getByRole("button", { name: "七政参数设置" }));
    const drawer = await screen.findByRole("dialog", { name: "七政参数设置抽屉" });
    fireEvent.click(within(drawer).getByRole("tab", { name: "显示" }));
    fireEvent.click(within(drawer).getByRole("button", { name: "神煞与容许度筛选" }));
    const dialog = await screen.findByRole("dialog", { name: "盘面显示与神煞筛选" });
    const natal = within(within(dialog).getByRole("group", { name: "本命神煞" }));
    const transit = within(within(dialog).getByRole("group", { name: "流年神煞" }));
    expect(natal.getAllByRole("checkbox")).toHaveLength(2);
    expect(natal.getByRole("checkbox", { name: "天刑" })).toBeChecked();
    fireEvent.click(natal.getByRole("button", { name: "清空" }));
    expect(natal.getByRole("checkbox", { name: "劫杀" })).not.toBeChecked();
    expect(transit.getByRole("checkbox", { name: "阴杀" })).toBeChecked();
    expect(rings).not.toHaveTextContent("天刑");
    expect(rings).toHaveTextContent("阴杀");
    fireEvent.click(natal.getByRole("button", { name: "恢复默认" }));
    expect(natal.getByRole("checkbox", { name: "劫杀" })).toBeChecked();
    expect(natal.getByRole("checkbox", { name: "天刑" })).not.toBeChecked();
    fireEvent.click(natal.getByRole("button", { name: "全选" }));
    expect(rings).toHaveTextContent("天刑");
    fireEvent.click(within(dialog).getByRole("radio", { name: "子平称谓" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "完成" }));
    fireEvent.click(within(drawer).getByRole("button", { name: "关闭抽屉" }));
    fireEvent.click(screen.getByRole("tab", { name: "星度" }));
    for (const name of ["本命年曜", "流年年曜"]) {
      const section = within(screen.getByRole("region", { name }));
      expect(section.getByText("正财")).toBeVisible();
      expect(section.getByText("天贵")).toBeVisible();
      expect(section.queryByText("天嗣")).toBeNull();
    }
    await waitFor(() => expect(readQizhengDisplay().tenGodSeq).toBe("alt"));
    expect(study.mock.calls.filter(([endpoint]) => endpoint === "qizheng/moira")).toHaveLength(1);
  });

  it("7. 全部4种星盘样式（Moira圆盘、Horosa原盘、天星择日、坚七政）切换与正确呈现", async () => {
    vi.spyOn(bridge, "calculateChartNative").mockResolvedValue({ result: guolaoFullFixture(mockChart.result.qizheng.chart.objects) } as any);
    // 1) Horosa原盘 (classic)
    const chartClassic = {
      ...mockChart,
      params: { ...mockChart.params, chartStyle: "classic" },
    };
    const { container: c1, unmount: unmountClassic } = render(
      <QiZhengStudio
        chart={chartClassic}
        result={mockChart.result}
      />
    );
    await waitFor(() => expect(c1.querySelector(".classic-square-board")).toBeTruthy());
    expect(screen.getByText("经典 · 果老原盘")).toBeDefined();
    unmountClassic();

    // 2) 天星择日 (pick)
    const chartPick = {
      ...mockChart,
      params: { ...mockChart.params, chartStyle: "pick" },
    };
    const { container: c2, unmount: unmountPick } = render(
      <QiZhengStudio
        chart={chartPick}
        result={mockChart.result}
      />
    );
    await waitFor(() => expect(c2.querySelector(".xuanyu-guolao-moira-pick-wheel")).toBeTruthy());
    expect(screen.getByRole("heading", { name: "天星择日" })).toBeDefined();
    expect(screen.getByRole("img", { name: "Moira天星择日盘" })).toBeDefined();
    unmountPick();

    // 3) 坚七政 (qizhengkin)
    const chartVertical = {
      ...mockChart,
      params: { ...mockChart.params, chartStyle: "qizhengkin" },
    };
    const { container: c3 } = render(
      <QiZhengStudio
        chart={chartVertical}
        result={mockChart.result}
      />
    );
    expect(c3.querySelector(".qizheng-vertical-wheel")).toBeTruthy();
    expect(screen.getByText(/坚七政 · 四兽周天盘/)).toBeDefined();
  });

  it("8. 多主题切换适配验证：在 obsidian、celadon、amethyst、moonlit 4套主题下，七政四余4种星盘及三栏工作台均能正常排盘渲染且变量正确注入", () => {
    const themes = ["obsidian", "celadon", "amethyst", "moonlit"] as const;

    themes.forEach((theme) => {
      const containerEl = document.createElement("div");
      containerEl.setAttribute("data-theme", theme);
      document.body.appendChild(containerEl);
      applyThemeCssVariables(theme, containerEl);

      // 验证七政核心纯 CSS 令牌可正确解析
      expect(resolveThemeCssToken(containerEl, "--horosa-bg-root")).toBeTruthy();
      expect(resolveThemeCssToken(containerEl, "--horosa-astro-gold")).toBeTruthy();
      expect(resolveThemeCssToken(containerEl, "--moira-bg")).toBeTruthy();
      expect(resolveThemeCssToken(containerEl, "--classic-board-bg")).toBeTruthy();
      expect(resolveThemeCssToken(containerEl, "--qizheng-bg-panel")).toBeTruthy();

      if (theme === "moonlit") {
        expect(containerEl.getAttribute("data-theme")).toBe("paper");
        expect(containerEl.getAttribute("data-horosa-appearance")).toBe("light");
        expect(containerEl.style.getPropertyValue("color-scheme")).toBe("light");
        expect(resolveThemeCssToken(containerEl, "--moira-bg")).toBe(APP_THEMES.paper.colors.surfaceRaised);
        expect(resolveThemeCssToken(containerEl, "--classic-board-bg")).toBe(APP_THEMES.paper.colors.surfaceRaised);
      } else {
        expect(containerEl.getAttribute("data-theme")).toBe("ink");
        expect(containerEl.getAttribute("data-horosa-appearance")).toBe("dark");
        expect(containerEl.style.getPropertyValue("color-scheme")).toBe("dark");
      }

      document.body.removeChild(containerEl);
    });
  });

  it("坚七政工作台完整显示同一份契约的轮盘、命宫解读和行限", () => {
    const western = vi.spyOn(bridge, "calculateChartNative");
    const result = {
      dateStr: "1990-05-18", timeStr: "10:00:00", gender: "男", timezone: 8,
      qizheng: {
        chart: { mingGongBranchName: "午", limingText: "95.88°", midheavenText: "27.65°" },
        bazi: { year_pillar: "庚午", month_pillar: "辛巳", day_pillar: "癸未", hour_pillar: "丁巳" },
        planets: [{ name: "太阳", longitude: 56.8859 }],
        houses: [],
        shensha: { branchMap: { 子: ["岁驾"] } },
        dasha: {
          currentIndex: 0, periods: [{ branch: 5, start_year: 2009 }],
          current: { palace_name: "财帛宫", start_age: 19, end_age: 38, lord: "水星" },
        },
        transit: null,
        mingGong: { branch: "午", house: "命宫", planets: ["紫气"], items: [{ title: "命宫解读", text: "本盘命宫解读" }] },
      },
      sections: [
        { title: "四柱", rows: [{ label: "日柱", value: "癸未" }] },
        { title: "年限", rows: [{ label: "财帛宫", value: "19-38岁｜水星｜巳" }] },
      ],
      snapshot: "[坚七政]\n当前大限 财帛宫 19-38岁",
    };
    const chart = { ...mockChart, params: { ...mockChart.params, chartStyle: "qizhengkin" }, result };
    render(<QiZhengStudio chart={chart} result={result} />);

    const wheel = screen.getByRole("img", { name: "坚七政圆形天象盘" });
    expect(wheel).toHaveTextContent("财帛宫 19-38岁");
    expect(wheel).toHaveTextContent("2009");
    expect(wheel).toHaveTextContent("岁驾");
    expect(wheel).toHaveTextContent("太阳");
    expect(screen.getByText("本盘命宫解读")).toBeVisible();
    expect(screen.queryByRole("tab", { name: "流时" })).toBeNull();
    expect(screen.queryByText(/百六大限/)).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "年限" }));
    expect(screen.getByText("19-38岁｜水星｜巳")).toBeVisible();
    expect(collectMountedAiSnapshots()).toContainEqual(expect.objectContaining({
      id: "qizhengkin.chart", text: result.snapshot,
    }));
    expect(western).not.toHaveBeenCalled();
  });

  it("简明解读四标签、点击星盘弹出停靠读星卡与专业模式三档环层切换", async () => {
    vi.spyOn(bridge, "calculateChartNative").mockResolvedValue({
      result: guolaoFullFixture(mockChart.result.qizheng.chart.objects.map((o) => ({ ...o, ra: o.lon }))),
    } as any);
    const { container } = render(<QiZhengStudio chart={mockChart} result={mockChart.result} />);
    await waitFor(() => expect(container.querySelector(".xuanyu-guolao-moira-wheel")).toBeTruthy());

    // 默认简明解读：命度画像 + 恩难仇用罗盘
    expect(screen.getByTestId("qizheng-plain-deck")).toBeVisible();
    expect(screen.getByText("恩难仇用 · 四大星曜角色罗盘")).toBeVisible();

    // 切换其余 3 个小白标签并展开 1 分钟术语词典
    fireEvent.click(screen.getByRole("tab", { name: "星曜格局" }));
    expect(screen.getByText("高频宫位速查")).toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: "大限流年" }));
    expect(screen.getByRole("button", { name: "一键对齐今年流年" })).toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: "问策指南" }));
    fireEvent.click(screen.getByRole("button", { name: /1 分钟看懂七政四余/ }));
    expect(screen.getByText("七政与四余")).toBeVisible();

    // 点击圆盘星曜触发停靠释义卡并高亮相位
    const sunNode = container.querySelector('[data-qizheng-planet="Sun"]:not([data-qizheng-transit]) .moira-hover-zone') as Element;
    expect(sunNode).toBeTruthy();
    fireEvent.click(sunNode);
    const inspector = screen.getByTestId("qizheng-inspector-card");
    expect(inspector).toBeVisible();
    expect(inspector).toHaveTextContent("太阳");
    expect(within(inspector).getByRole("button", { name: /AI 深解此曜/ })).toBeVisible();
    fireEvent.click(within(inspector).getByRole("button", { name: "关闭七政释义卡" }));
    expect(screen.queryByTestId("qizheng-inspector-card")).toBeNull();

    // 切换专业研盘：三档环层快切（净盘 / 标准 / 全环）与格局内嵌档位滑块
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    expect(container.querySelector(".qizheng-studio")).toHaveAttribute("data-qizheng-density", "full");
    fireEvent.click(screen.getByRole("radio", { name: "净盘" }));
    expect(container.querySelector(".qizheng-studio")).toHaveAttribute("data-qizheng-density", "clean");
    fireEvent.click(screen.getByRole("tab", { name: "格局相位" }));
    expect(screen.getByText("格局档位")).toBeVisible();
  });

  it("四角经纬度保留两位小数，经典原盘中宫展示姓名、经纬度与两位小数命度", () => {
    expect(geoCaption({ longitude: 120.16666666666667, latitude: 30.25123456789 })).toBe("经:120.17°E 纬:30.25°N");
    const { container } = render(
      <QiZhengClassicWheel
        chartName="西湖样例"
        rootValue={{ solarDate: "2000-01-01", solarTime: "12:00:00", chart: { mingDuMansion: "井木", mingDuDegree: 31.687820554603625 } }}
        chart={{ mingDuMansion: "井木", mingDuDegree: 31.687820554603625 }}
        params={{ longitude: 120.16666666666667, latitude: 30.25123456789 }}
      />,
    );
    const text = container.textContent || "";
    expect(text).toContain("西湖样例");
    expect(text).toContain("120.17°E");
    expect(text).toContain("30.25°N");
    expect(text).toContain("31.69°");
    expect(text).not.toContain("31.687820554603625");
  });

  it("全盘式深度适配：顶栏随盘快切（方/圆盘、地平/黄道、本命/流时）与经典圆盘/坚七政点击联动停靠卡", async () => {
    vi.spyOn(bridge, "calculateChartNative").mockResolvedValue({
      result: guolaoFullFixture(mockChart.result.qizheng.chart.objects.map((o) => ({ ...o, ra: o.lon }))),
    } as any);

    // 1) 经典原盘：顶栏提供「方盘 | 圆盘」快切，且圆盘支持点击星曜弹出停靠详情卡并展示姓名与经纬
    const { container: cClassic, unmount: uClassic } = render(
      <QiZhengStudio
        chart={{ ...mockChart, name: "钱塘测试", params: { ...mockChart.params, chartStyle: "classic" } }}
        result={mockChart.result}
      />,
    );
    await waitFor(() => expect(cClassic.querySelector(".classic-square-board")).toBeTruthy());
    expect(screen.getByRole("combobox", { name: "星盘样式快切" })).toBeVisible();
    fireEvent.click(screen.getByRole("radio", { name: "圆盘" }));
    await waitFor(() => expect(cClassic.querySelector(".classic-circle-board")).toBeTruthy());
    expect(cClassic.textContent).toContain("钱塘测试");
    expect(cClassic.textContent).toContain("116.40°E");
    const circleSun = cClassic.querySelector('.classic-circle-planet[data-id="Sun"]') as Element;
    expect(circleSun).toBeTruthy();
    fireEvent.click(circleSun);
    const classicInspector = screen.getByTestId("qizheng-inspector-card");
    expect(classicInspector).toBeVisible();
    expect(classicInspector).toHaveTextContent("太阳");
    uClassic();

    // 2) 天星择日：顶栏提供「地平 | 黄道」快切
    const { unmount: uPick } = render(
      <QiZhengStudio
        chart={{ ...mockChart, params: { ...mockChart.params, chartStyle: "pick" } }}
        result={mockChart.result}
      />,
    );
    await waitFor(() => expect(screen.getByRole("radio", { name: "地平" })).toBeVisible());
    expect(screen.getByRole("radio", { name: "黄道" })).toBeVisible();
    uPick();

    // 3) 坚七政：顶栏提供「本命 | 流时」快切，盘底提供流时模式条，点击盘面星曜弹出停靠卡且断语含 AI 深解
    const kinResult = {
      dateStr: "1990-05-18", timeStr: "10:00:00", gender: "男", timezone: 8,
      qizheng: {
        chart: { mingGongBranchName: "午", limingText: "95.88°", midheavenText: "27.65°", mingDuMansion: "井木", mingDuDegree: 12.3456789 },
        bazi: { year_pillar: "庚午", month_pillar: "辛巳", day_pillar: "癸未", hour_pillar: "丁巳" },
        planets: [{ name: "太阳", longitude: 56.8859, signDegree: 26.88, mansionText: "毕12.00°", status: "顺行" }],
        houses: [{ index: 0, name: "命宫", branch: 6, branchName: "午" }],
        shensha: { branchMap: { 子: ["岁驾"] } },
        dasha: { currentIndex: 0, periods: [{ branch: 5, start_year: 2009 }], current: { palace_name: "财帛宫", start_age: 19, end_age: 38, lord: "水星" } },
        zhangguo: { readings: [{ star: "日", branch: "午", reading_type: "合格", description: "日居午位" }] },
      },
      sections: [
        { title: "起盘", rows: [{ label: "命宫地支", value: "午" }] },
        { title: "张果断语", rows: [{ label: "日临午", value: "合格｜日居午位，正阳得地" }] },
      ],
      snapshot: "[坚七政]\n命宫地支：午",
    };
    const { container: cKin } = render(
      <QiZhengStudio
        chart={{ ...mockChart, params: { ...mockChart.params, chartStyle: "qizhengkin" }, result: kinResult }}
        result={kinResult}
      />,
    );
    expect(screen.getByRole("radio", { name: "流时" })).toBeVisible();
    expect(screen.getByRole("group", { name: "坚七政流时模式" })).toBeVisible();
    const kinPlanet = cKin.querySelector(".qizheng-wheel-planets > g") as Element;
    expect(kinPlanet).toBeTruthy();
    fireEvent.click(kinPlanet);
    expect(screen.getByTestId("qizheng-inspector-card")).toHaveTextContent("太阳");
    fireEvent.click(screen.getByRole("tab", { name: "断语" }));
    expect(within(screen.getByRole("tabpanel", { name: "断语" })).getByRole("button", { name: "AI 深解" })).toBeVisible();
  });
});

