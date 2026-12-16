import { chooseSelectOption } from "./helpers/select";
import { beforeEach, describe, test, expect, vi } from "vitest";
import React from "react";
import { render as rtlRender, screen, fireEvent, within } from "@testing-library/react";
import { ZiWeiStudio } from "../src/renderers/ziwei/ZiWeiStudio";
import type { Chart } from "../src/types";

const render = (ui: React.ReactElement) => {
  const res = rtlRender(ui);
  const allTab = screen.queryByRole("tab", { name: "全部" });
  if (allTab) fireEvent.click(allTab);
  return res;
};

beforeEach(() => {
  localStorage.setItem("xuanyu:ziwei-view-mode", "pro");
  localStorage.setItem("xuanyu:ziwei-pin-settings", "1");
});

/**
 * 紫微斗数「死开关」诚实化回归测试
 *
 * 背景：
 * - 计算类传本参数（timeAlg / lateZi / leapMonth / yearBoundary / tianmaBasis）
 *   已由 `platform/ziwei/ziweiCalculation.ts` 真实消费：非默认口径由本地 TS 引擎重排；
 * - chartType 是纯显示分支（三合盘/四化盘），不改安星；
 * - 缺出生地经度时真太阳时仍置灰并说明原因（缺输入不假装生效）。
 *
 * 契约：
 * 1. 计算类选项必须产生真实盘面差异，且不触发后端假重算；
 * 2. 显示类开关必须接通真实渲染（切换后渲染必须变化）；
 * 3. 界面不得出现可点击但无效果的死开关；置灰项必须有明确原因。
 */

/* ------------------------- 真实结构命盘夹具 ------------------------- */

const mockHouses = [
  {
    name: "命宫", ganzi: "庚子", isLife: true, phase: "帝旺",
    direction: [5, 14] as [number, number], smallDirection: [1, 13, 25, 37],
    starsMain: [{ name: "太阳", starlight: "庙" }],
    starsAssist: [{ name: "左辅" }],
    starsSmall: [{ name: "博士" }],
    starsOthersGood: [{ name: "天才" }],
    starsOthersBad: [{ name: "天空" }],
  },
  {
    name: "父母宫", ganzi: "辛丑", phase: "衰",
    direction: [15, 24] as [number, number], smallDirection: [2, 14, 26, 38],
    starsMain: [{ name: "太阴", starlight: "陷" }],
  },
  {
    name: "福德宫", ganzi: "壬寅", phase: "病",
    direction: [25, 34] as [number, number], smallDirection: [3, 15, 27, 39],
    starsMain: [{ name: "贪狼", starlight: "平" }],
  },
  {
    name: "田宅宫", ganzi: "癸卯", phase: "死",
    direction: [35, 44] as [number, number], smallDirection: [4, 16, 28, 40],
    starsMain: [{ name: "天同", starlight: "旺" }],
  },
  {
    // 庚辰 = 生年天干 → 来因宫角标；擎羊用于验证「六煞书黑」
    name: "官禄宫", ganzi: "庚辰", phase: "墓",
    direction: [45, 54] as [number, number], smallDirection: [5, 17, 29, 41],
    starsMain: [{ name: "武曲", starlight: "庙" }],
    starsEvil: [{ name: "擎羊" }],
  },
  {
    name: "交友宫", ganzi: "乙巳", phase: "绝",
    direction: [55, 64] as [number, number], smallDirection: [6, 18, 30, 42],
    starsMain: [{ name: "天梁", starlight: "庙" }],
  },
  {
    name: "迁移宫", ganzi: "甲午", phase: "胎",
    direction: [65, 74] as [number, number], smallDirection: [7, 19, 31, 43],
    starsMain: [{ name: "七杀", starlight: "旺" }],
  },
  {
    name: "疾厄宫", ganzi: "乙未", phase: "养",
    direction: [75, 84] as [number, number], smallDirection: [8, 20, 32, 44],
    starsMain: [{ name: "天相", starlight: "得" }],
  },
  {
    name: "财帛宫", ganzi: "丙申", phase: "长生",
    direction: [85, 94] as [number, number], smallDirection: [9, 21, 33, 45],
    starsMain: [{ name: "廉贞", starlight: "平" }],
  },
  {
    name: "子女宫", ganzi: "丁酉", phase: "沐浴",
    direction: [95, 104] as [number, number], smallDirection: [10, 22, 34, 46],
    starsMain: [{ name: "巨门", starlight: "庙" }],
  },
  {
    name: "夫妻宫", ganzi: "戊戌", phase: "冠带",
    direction: [105, 114] as [number, number], smallDirection: [11, 23, 35, 47],
    starsMain: [{ name: "天机", starlight: "平" }],
  },
  {
    // isBody = 身宫 → 验证「身宫同缠标记」
    name: "兄弟宫", ganzi: "己亥", phase: "临官", isBody: true,
    direction: [115, 124] as [number, number], smallDirection: [12, 24, 36, 48],
    starsMain: [{ name: "破军", starlight: "旺" }],
  },
];

const mockChart: Chart = {
  id: "test-ziwei-live-switches",
  name: "开关测试盘",
  kind: "ziwei",
  coreVersion: "1.0",
  calculatedAt: "2026-10-15T00:00:00Z",
  params: {
    date: "1990-05-15",
    time: "14:30:00",
    zone: "+08:00",
    latitude: 39.9042,
    longitude: 116.4074,
    gender: "male",
  },
  result: {
    chart: {
      birth: "1990-05-15 14:30:00",
      yearGan: "庚",
      yearZi: "午",
      gender: "male",
      yearPolar: "阳",
      // 与后端一致：五行局数值 + 命宫索引（童限/气数位/活盘重排都要用）
      wuxingJu: 4,
      wuxingJuText: "金四局",
      lifeHouseIndex: 0,
      lifeMaster: "太阳",
      bodyMaster: "火星",
      zidou: "寅",
      doujun: "申",
      nongli: { year: "庚午", month: "四月", day: "廿一", time: "未" },
      fourPillars: { year: "庚午", month: "辛巳", day: "己未", time: "辛未" },
      houses: mockHouses,
    },
  },
};

const lifeCell = () => screen.getByRole("button", { name: /命宫，地支子/ });

const gridBadges = (kind: string) =>
  Array.from(document.querySelectorAll(`[data-hua-kind="${kind}"]`));

const setCenterTier = (value: "clean" | "full") => {
  chooseSelectOption("中宫信息展示层级", value === "clean" ? /简洁模式/ : /全量信息/);
};

const toggleCheckbox = (label: string) => {
  const checkbox = screen.getByRole("checkbox", { name: label });
  fireEvent.click(checkbox);
  return checkbox;
};

/* --------------------- 1. 传本参数真实接线（本地 TS 引擎） --------------------- */

const CALC_SELECT_LABELS = [
  "计算基准时间",
  "排盘盘式",
  "晚子时规则",
  "闰月处理法则",
  "岁首定年界线",
  "天马起法依据",
];

describe("紫微设置·传本参数已接入本地 TS 引擎", () => {
  test("六项计算参数默认可操作；切换只走本地引擎，不触发后端重算", () => {
    const onRecalculate = vi.fn();
    const { container } = render(
      <ZiWeiStudio chart={mockChart} onRecalculate={onRecalculate} />,
    );

    for (const label of CALC_SELECT_LABELS) {
      expect(screen.getByLabelText(label), `${label} 不应再置灰`).not.toBeDisabled();
    }
    // 有经度时真太阳时可用，六项均不需要「未接线」兜底说明
    expect(container.querySelectorAll("[data-nowire]").length).toBe(0);
    expect(onRecalculate).not.toHaveBeenCalled();
  });

  test("岁首定年界线切换真实改变年柱，并切到本地传本引擎", () => {
    const chart: Chart = {
      ...mockChart,
      params: { ...mockChart.params, date: "2024-02-05", time: "12:00:00" },
    };
    const { container } = render(<ZiWeiStudio chart={chart} />);

    // 默认正月初一：2024-02-05 仍属癸卯年
    expect(container.querySelector('[data-ziwei-engine="backend"]')).not.toBeNull();
    expect(screen.getAllByText("癸卯").length).toBeGreaterThan(0);

    chooseSelectOption("岁首定年界线", /立春交节/);

    expect(container.querySelector('[data-ziwei-engine="local-ts"]')).not.toBeNull();
    expect(
      Array.from(container.querySelectorAll(".ziwei-pillar-gz")).some(
        (node) => node.textContent === "甲辰",
      ),
    ).toBe(true);
  });

  test("缺出生地经度时真太阳时置灰，并明确说明原因", () => {
    const params: any = { ...mockChart.params };
    delete params.latitude;
    delete params.longitude;
    delete params.lon;
    delete params.gpsLon;
    const chart: Chart = { ...mockChart, params };
    render(<ZiWeiStudio chart={chart} />);

    expect(screen.getByLabelText("计算基准时间")).not.toBeDisabled();
    fireEvent.click(screen.getByLabelText("计算基准时间"));
    expect(screen.getByRole("option", {name:"真太阳时"})).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("option", {name:"直接时间"})).not.toHaveAttribute("aria-disabled", "true");
    fireEvent.keyDown(screen.getByLabelText("计算基准时间"), {key:"Escape"});
    const block = document.querySelector('[data-nowire="timeAlg"]');
    expect(block).not.toBeNull();
    expect(block?.textContent || "").toContain("缺出生地经度");
  });

  test("晚子时「双盘」在 23 点生辰产出真实当日盘/次日盘切换", () => {
    const chart: Chart = {
      ...mockChart,
      params: { ...mockChart.params, date: "2000-01-01", time: "23:30:00" },
    };
    render(<ZiWeiStudio chart={chart} />);

    // 默认子正换日：无双盘数据，不显示假切换
    expect(screen.queryByRole("radio", { name: "次日盘" })).toBeNull();

    chooseSelectOption("晚子时规则", /双盘/);

    expect(screen.getByRole("radio", { name: "次日盘" })).toBeInTheDocument();
  });

  test("排盘盘式是真实显示分支：三合盘隐藏自化徽标并常显三方四正，四化盘恢复", () => {
    render(<ZiWeiStudio chart={mockChart} />);
    const selfBadges = () => document.querySelectorAll('[data-hua-kind="self"]');
    const aspectSvg = () => document.querySelector(".ziwei-aspect-lines-svg");
    const grid = () => document.querySelector(".ziwei-grid-matrix-wrapper");

    // 默认四化盘：有宫干自化徽标
    expect(selfBadges().length).toBeGreaterThan(0);
    expect(grid()?.getAttribute("data-chart-type")).toBe("1");

    // 四化盘不画对宫线，开关不可用；三合盘保留用户选择。
    expect(screen.getByRole("checkbox", { name: /三合盘对宫虚线/ })).toHaveAttribute("aria-disabled", "true");
    expect(aspectSvg()).toBeNull();

    chooseSelectOption("排盘盘式", /三合盘/);
    expect(grid()?.getAttribute("data-chart-type")).toBe("0");
    expect(selfBadges().length).toBe(0);
    expect(aspectSvg()).not.toBeNull();
    toggleCheckbox("三合盘对宫虚线");
    expect(aspectSvg()).toBeNull();

    // 切回四化盘：自化徽标恢复；再次回到三合盘仍保留关闭选择。
    chooseSelectOption("排盘盘式", /四化盘/);
    expect(selfBadges().length).toBeGreaterThan(0);
    expect(aspectSvg()).toBeNull();
    chooseSelectOption("排盘盘式", /三合盘/);
    expect(aspectSvg()).toBeNull();
  });

  test("十干四化流派切换会改变生年四化徽标，但不触发重排盘", () => {
    const onRecalculate = vi.fn();
    render(<ZiWeiStudio chart={mockChart} onRecalculate={onRecalculate} />);

    const bornKeParents = () =>
      Array.from(document.querySelectorAll('[data-hua-kind="born"][data-hua-type="科"]'))
        .map((node) => node.closest('[role="button"]')?.getAttribute("aria-label") || "");
    // 默认通用飞星：庚年太阴科（父母宫）
    expect(bornKeParents().some((name) => name.includes("父母宫"))).toBe(true);

    chooseSelectOption("十干四化流派", /紫微斗数全书系/);

    // 全书派：庚年天同科（田宅宫），太阴转为化忌、不再化科
    expect(bornKeParents().some((name) => name.includes("父母宫"))).toBe(false);
    expect(bornKeParents().some((name) => name.includes("田宅宫"))).toBe(true);
    expect(onRecalculate).not.toHaveBeenCalled();
  });

  test("庙旺亮度源切换只改盘面亮度", () => {
    render(<ZiWeiStudio chart={mockChart} />);
    const life = lifeCell();
    expect(life.querySelector(".star-light")?.textContent).toBe("庙");

    chooseSelectOption("星曜庙旺体系", /七档全表/);

    // 全书七档：太阳在子为陷
    expect(life.querySelector(".star-light")?.textContent).toBe("陷");
  });
});

/* --------------------- 2. 显示类开关接通真实渲染 --------------------- */

describe("紫微盘面显示开关必须产生真实渲染变化", () => {
  test("庙旺标注：关闭后星曜亮度不再渲染，重开恢复", () => {
    render(<ZiWeiStudio chart={mockChart} />);
    expect(screen.queryAllByText("庙").length).toBeGreaterThan(0);

    toggleCheckbox("庙旺标注");
    expect(screen.queryAllByText("庙").length).toBe(0);

    toggleCheckbox("庙旺标注");
    expect(screen.queryAllByText("庙").length).toBeGreaterThan(0);
  });

  test("流年岁数条：关闭后大限岁数区间不再渲染", () => {
    render(<ZiWeiStudio chart={mockChart} />);
    expect(screen.getByText("5~14")).toBeInTheDocument();

    toggleCheckbox("流年岁数条");
    expect(screen.queryByText("5~14")).toBeNull();
  });

  test("小限岁数条：真实渲染宫内小限岁数值（非仅首个）且可关闭", () => {
    render(<ZiWeiStudio chart={mockChart} />);
    // 命宫(子) 小限岁数 [1,13,25,37] → 条上取前三个真实值，全量在 title
    const tag = screen.getByText("1·13·25岁");
    expect(tag).toBeInTheDocument();
    expect(tag.getAttribute("title")).toContain("37");

    toggleCheckbox("小限岁数条");
    expect(screen.queryByText("1·13·25岁")).toBeNull();
  });

  test("长生十二神：真实渲染 house.phase，并随「显示十二神」开关切换", () => {
    render(<ZiWeiStudio chart={mockChart} />);
    expect(within(lifeCell()).getByText("帝旺")).toBeInTheDocument();
    // 十二神小星（博士等）同受该开关控制
    expect(within(lifeCell()).getByText("博士")).toBeInTheDocument();

    toggleCheckbox("显示十二神");
    expect(within(lifeCell()).queryByText("帝旺")).toBeNull();
    expect(within(lifeCell()).queryByText("博士")).toBeNull();

    toggleCheckbox("显示十二神");
    expect(within(lifeCell()).getByText("帝旺")).toBeInTheDocument();
  });

  test("宫干自化常显：关闭后仅选中宫位保留自化徽标", () => {
    render(<ZiWeiStudio chart={mockChart} />);
    // 官禄宫(庚辰) 武曲为宫干庚自化权
    const guanCell = screen.getByRole("button", { name: /官禄宫，地支辰/ });
    const selfInGuan = () =>
      guanCell.querySelectorAll('[data-hua-kind="self"]');
    expect(selfInGuan().length).toBeGreaterThan(0);
    expect(gridBadges("self").length).toBeGreaterThan(1);

    toggleCheckbox("宫干自化常显");
    // 官禄宫自化消失，命宫（默认选中）仍保留自身自化
    expect(selfInGuan().length).toBe(0);
    expect(
      lifeCell().querySelectorAll('[data-hua-kind="self"]').length
    ).toBeGreaterThan(0);
  });

  test("命宫四化徽标：关闭后命宫不再渲染生年四化徽标", () => {
    render(<ZiWeiStudio chart={mockChart} />);
    const bornInLife = () =>
      Array.from(lifeCell().querySelectorAll('[data-hua-kind="born"]'));
    expect(bornInLife().length).toBeGreaterThan(0); // 庚年 太阳化禄 坐命

    toggleCheckbox("命宫四化徽标");
    expect(bornInLife().length).toBe(0);
    // 其他宫位的生年四化不受影响（父母宫 太阴化科）
    const parentCell = screen.getByRole("button", { name: /父母宫，地支丑/ });
    expect(
      parentCell.querySelectorAll('[data-hua-kind="born"]').length
    ).toBeGreaterThan(0);
  });

  test("日干四化徽标：开启后渲染日干(己)四化 武曲禄/贪狼权/天梁科", () => {
    render(<ZiWeiStudio chart={mockChart} />);
    expect(gridBadges("day").length).toBe(0);

    toggleCheckbox("日干四化徽标");
    const dayBadges = gridBadges("day");
    expect(dayBadges.length).toBe(3);
    const texts = dayBadges.map((el) => el.textContent || "");
    expect(texts.some((t) => t.includes("禄"))).toBe(true); // 武曲化禄(官禄宫)
    expect(texts.some((t) => t.includes("权"))).toBe(true); // 贪狼化权(福德宫)
    expect(texts.some((t) => t.includes("科"))).toBe(true); // 天梁化科(交友宫)
  });

  test("中宫信息层级：简洁/四柱/全量三级真实分层渲染", () => {
    render(<ZiWeiStudio chart={mockChart} />);
    const center = () => document.querySelector(".ziwei-center-palace") as HTMLElement;
    // 默认 bazi：农历基准可见，中宫子斗/当前聚焦不可见（右栏基本信息卡不受影响）
    expect(within(center()).getByText(/农历基准/)).toBeInTheDocument();
    expect(within(center()).queryByText("子斗")).toBeNull();
    expect(within(center()).queryByText(/当前聚焦/)).toBeNull();

    setCenterTier("clean");
    expect(within(center()).queryByText(/农历基准/)).toBeNull();
    expect(within(center()).getByText("命主")).toBeInTheDocument();

    setCenterTier("full");
    expect(within(center()).getByText("子斗")).toBeInTheDocument();
    expect(within(center()).getByText("斗君")).toBeInTheDocument();
    expect(within(center()).getByText(/当前聚焦/)).toBeInTheDocument();
  });
});

/* --------------------- 3. 格局覆盖修复 --------------------- */

const emptyHouses = mockHouses.map((h) => ({
  ...h,
  starsMain: [] as { name: string; starlight?: string }[],
  starsAssist: [],
  starsSmall: [],
}));

const chartWithHouses = (houses: any[], patterns: any[]): Chart =>
  ({
    ...mockChart,
    id: "pattern-fixture",
    result: {
      chart: {
        ...(mockChart.result as any).chart,
        houses,
        patterns,
      },
    },
  } as Chart);

const INLINE_PATTERN = {
  name: "引擎简化格",
  category: "吉格",
  duanyi: "引擎内嵌简化断语",
};

describe("格局覆盖：真实格局表优先，引擎内嵌 6 条仅作补充", () => {
  test("表命中时不渲染引擎内嵌简化格局（简化条不得遮蔽真实表）", () => {
    // 命宫无主星 → 真实表命中「命无正曜」
    const chart = chartWithHouses(emptyHouses, [INLINE_PATTERN]);
    render(<ZiWeiStudio chart={chart} />);
    fireEvent.click(screen.getByRole("tab", { name: "格局" }));

    expect(screen.getByText("命无正曜")).toBeInTheDocument();
    expect(screen.queryByText("引擎简化格")).toBeNull();
  });

  test("表无命中时以引擎内嵌格局补充，并明确标注来源", () => {
    // 仅命宫一颗天梁 → 51 条真实表零命中
    const houses = emptyHouses.map((h, idx) =>
      idx === 0
        ? { ...h, starsMain: [{ name: "天梁", starlight: "庙" }] }
        : h
    );
    const chart = chartWithHouses(houses, [INLINE_PATTERN]);
    render(<ZiWeiStudio chart={chart} />);
    fireEvent.click(screen.getByRole("tab", { name: "格局" }));

    expect(screen.getByText("引擎简化格")).toBeInTheDocument();
    expect(screen.getAllByText(/引擎内嵌/).length).toBeGreaterThan(0);
  });
});

/* --------------------- 4. 双盘开关（无生产者） --------------------- */

describe("双盘开关无生产者时不得显示可点击的假开关", () => {
  test("无 dualAlt 数据时不渲染双盘切换按钮；有真实数据时才可用", () => {
    const withoutDual = render(<ZiWeiStudio chart={mockChart} />);
    expect(screen.queryByRole("radio", { name: "次日盘" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "当日盘" })).toBeNull();
    withoutDual.unmount();

    const withDual: Chart = {
      ...mockChart,
      result: {
        chart: {
          ...(mockChart.result as any).chart,
          dualAlt: { ...(mockChart.result as any).chart, wuxingJuText: "水二局" },
        },
      },
    } as Chart;
    render(<ZiWeiStudio chart={withDual} />);
    expect(screen.getByRole("radio", { name: "次日盘" })).toBeInTheDocument();
  });

});

/* --------------------- 5. 契约：无死开关 --------------------- */

describe("契约：设置面板不得出现可点击但无效果的开关", () => {
  // 悬浮提示开关只在鼠标移入时才产生 DOM（见下方专门的行为测试），
  // 不参与「切换即渲染变化」的通用断言。
  const HOVER_ONLY_SWITCHES = ["星曜悬浮提示"];
  // 运限面板专属：童限 / 沈氏三限只改右侧「运限」页签内容，不在方阵盘面内。
  // 二者各有专门的行为测试（见下方「流派叠层」组），此列表只负责把通用断言让开。
  const LUCK_PANEL_ONLY_SWITCHES = [
    "童限",
    "沈氏三限",
  ];
  // 前置条件型：活盘需先点一个太极点、太岁入卦需先加关系人、借宫需盘上真有空宫，
  // 才谈得上渲染差异（参考端同款：开关开着但无前置数据时也画不出东西）。各有一份行为证明。
  const PREREQUISITE_SWITCHES = [
    "中州借宫",
    "活盘",
    "紫云太岁入卦",
  ];

  const displayCheckboxes = () => ["盘面显示与标记", "流派叠层（显示）"].flatMap((name) =>
    within(screen.getByRole("group", { name })).getAllByRole("checkbox")
  );
  const checkboxLabel = (box: HTMLElement) =>
    box.getAttribute("aria-label") || document.getElementById(box.getAttribute("aria-labelledby") ?? "")?.textContent?.trim() || "";

  test("契约：每个可点击的盘面开关切换后必须产生真实渲染变化；置灰开关必须带本版不提供说明", () => {
    const { container } = render(<ZiWeiStudio chart={mockChart} />);
    const checkboxes = displayCheckboxes();
    expect(checkboxes).toHaveLength(19);

    // 只看盘面区域（排除设置面板自身勾选态的变化），确保断言针对真实盘面渲染
    const chartRoot = container.querySelector("[data-capture-chart-only]")!;
    expect(chartRoot).not.toBeNull();

    for (const box of checkboxes) {
      const label = checkboxLabel(box);
      if (box.getAttribute("aria-disabled") === "true") {
        // 盘式约束与本版不提供是两种不同的禁用原因，都必须就近说明。
        if (label.startsWith("三合盘对宫虚线")) {
          expect(box).toHaveAccessibleDescription("四化盘不画该虚线，切换到三合盘后可用");
          continue;
        }
        const block = box.closest("[data-nowire]");
        expect(block?.textContent || "").toContain("本版不提供");
        continue;
      }
      if (
        HOVER_ONLY_SWITCHES.includes(label) ||
        LUCK_PANEL_ONLY_SWITCHES.includes(label) ||
        PREREQUISITE_SWITCHES.includes(label)
      ) {
        continue;
      }

      const before = chartRoot.innerHTML;
      fireEvent.click(box); // 开 → 关（或关 → 开）
      expect(
        chartRoot.innerHTML,
        `开关「${label}」切换后盘面无任何变化（死开关）`
      ).not.toBe(before);
      fireEvent.click(box); // 复位，保证各开关相互独立
    }
  });

  test("契约：让开的标签必须真的存在于面板中（白名单不得成为藏死开关的后门）", () => {
    render(<ZiWeiStudio chart={mockChart} />);
    const labels = displayCheckboxes().map(checkboxLabel);
    for (const label of [
      ...HOVER_ONLY_SWITCHES,
      ...LUCK_PANEL_ONLY_SWITCHES,
      ...PREREQUISITE_SWITCHES,
    ]) {
      expect(labels, `白名单标签「${label}」在面板中不存在`).toContain(label);
    }
  });

  test("盘面标记按用途分组，流派叠层用独立说明解释开关", () => {
    render(<ZiWeiStudio chart={mockChart} />);
    const display = within(screen.getByRole("group", { name: "盘面显示与标记" }));
    expect(within(display.getByRole("group", { name: "星曜" })).getByRole("checkbox", { name: "庙旺标注" })).toBeInTheDocument();
    expect(within(display.getByRole("group", { name: "宫位与四化" })).getByRole("checkbox", { name: "三合盘对宫虚线" }))
      .toHaveAccessibleDescription("四化盘不画该虚线，切换到三合盘后可用");
    expect(within(display.getByRole("group", { name: "运限岁数" })).getAllByRole("checkbox")).toHaveLength(2);
    const overlays = within(screen.getByRole("group", { name: "流派叠层（显示）" }));
    expect(overlays.getByRole("checkbox", { name: "中州借宫" })).toHaveAccessibleDescription("空宫借对宫正曜");
    expect(overlays.getAllByRole("checkbox")).toHaveLength(6);
  });

  test("星曜悬浮提示开关真实控制读星卡：关闭后点击星曜不再展开", () => {
    render(<ZiWeiStudio chart={mockChart} />);
    const starNode = lifeCell().querySelector(".star-col.main-star")!;
    fireEvent.click(starNode);
    expect(screen.getByTestId("ziwei-star-inspector-card")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "关闭星曜释义卡" }));

    toggleCheckbox("星曜悬浮提示");
    fireEvent.click(starNode);
    expect(screen.queryByTestId("ziwei-star-inspector-card")).not.toBeInTheDocument();
  });

  test("设置面板下拉：真实计算/显示项可操作；缺输入项必须置灰并说明原因", () => {
    render(<ZiWeiStudio chart={mockChart} />);

    // 本文件已行为证明有效的下拉（四化/亮度见上条；时间步长/中宫层级见分层渲染测试）
    const LIVE_SELECTS = [
      "时间微调步进",
      "盘面显示",
      "流派预设",
      "中宫信息展示层级",
      "十干四化流派",
      "星曜庙旺体系",
      ...CALC_SELECT_LABELS,
    ];
    const sidebar = document.querySelector(".ziwei-settings-sidebar")!;
    const selects = Array.from(sidebar.querySelectorAll('[role="combobox"]')) as HTMLButtonElement[];
    expect(selects.length).toBe(LIVE_SELECTS.length);
    for (const sel of selects) {
      const labelEl = sel.id ? document.querySelector(`label[for="${sel.id}"]`) : null;
      const label = sel.getAttribute("aria-label") || labelEl?.textContent || "";
      if (sel.disabled) {
        // 置灰必须有明确原因（缺经度/引擎不支持），不得是可点击但无效果的假开关
        const block = sel.closest("[data-nowire]");
        expect(
          block?.textContent || "",
          `置灰下拉「${label}」缺少原因说明`,
        ).toMatch(/本版不提供|未接线|缺出生地经度/);
        continue;
      }
      expect(LIVE_SELECTS, `下拉「${label}」无行为证明`).toContain(label);
    }
  });

  test("时间微调步进为真实步长开关（改变重算结果）", () => {
    const onRecalculate = vi.fn();
    render(<ZiWeiStudio chart={mockChart} onRecalculate={onRecalculate} />);

    chooseSelectOption("时间微调步进", "一小时");
    fireEvent.click(screen.getByTitle("前进"));

    expect(onRecalculate).toHaveBeenCalledTimes(1);
    // 14:30:00 + 1 小时
    expect(onRecalculate.mock.calls[0][0].time).toBe("15:30:00");
  });
});

/* --------------------- 6. 流派叠层（显示层后处理）真实接线 --------------------- */

/**
 * 「流派叠层·显示」六开关与原版同源（`ZWCommHouse.drawOverlayMarks` 画盘期后处理）：
 * 气数位/借宫直接改方阵盘面，童限/中限改运限页签，活盘/太岁入卦需先有前置数据。
 * 本节为「让开通用断言」的四个标签各给一份行为证明，防白名单变成藏死开关的后门。
 */
describe("流派叠层：六开关均有真实渲染消费点", () => {
  /** 造一张 12 宫齐备的盘：`emptyZiIdx` 宫无正曜（供借宫），对宫保留正曜。 */
  const housesWithEmpty = (emptyZiIdx: number) =>
    mockHouses.map((h, i) => (i === emptyZiIdx ? { ...h, starsMain: [] } : h));

  const openLuckTab = () => fireEvent.click(screen.getByRole("tab", { name: "运限" }));

  test("河洛气数位：开启后在官禄宫（命逆数第 9）画出「气数」角标", () => {
    const { container } = render(<ZiWeiStudio chart={mockChart} />);
    expect(container.querySelector(".overlay-corner-tag")).toBeNull();

    toggleCheckbox("河洛气数位");

    const tags = Array.from(container.querySelectorAll(".overlay-corner-tag"));
    expect(tags.map((t) => t.textContent)).toContain("气数");
  });

  test("中州借宫：空宫借对宫十四正曜（半透明「借：」行）", () => {
    // 巳宫（数组下标 5）清空正曜；对宫亥（下标 11）有破军 → 应借得破军。
    const chart = chartWithHouses(housesWithEmpty(5), []);
    const { container } = render(<ZiWeiStudio chart={chart} />);
    expect(container.querySelector(".cell-borrowed-stars")).toBeNull();

    toggleCheckbox("中州借宫");

    const borrowed = container.querySelector(".cell-borrowed-stars");
    expect(borrowed).not.toBeNull();
    expect(borrowed?.textContent).toContain("借：");
    expect(borrowed?.textContent).toContain("破军");
  });

  test("沈氏三限：开启后运限页签在所选大限下画出四段中限（各 2.5 年）", () => {
    const { container } = render(<ZiWeiStudio chart={mockChart} />);
    openLuckTab();
    expect(container.querySelector(".zhongxian-row")).toBeNull();

    toggleCheckbox("沈氏三限");

    const row = container.querySelector(".zhongxian-row");
    expect(row).not.toBeNull();
    expect(row?.querySelectorAll(".xuanyu-ziwei-luck-chip").length).toBe(4);
    expect(row?.textContent).toContain("中限1");
    expect(row?.textContent).toContain("2.5岁");
  });

  test("童限：开启后运限页签出现童限轴（局数内逐岁本命宫）", () => {
    const { container } = render(<ZiWeiStudio chart={mockChart} />);
    openLuckTab();
    expect(container.querySelector(".child-limit-row")).toBeNull();

    toggleCheckbox("童限");

    // 金四局 → 1~3 岁共 3 段童限
    const row = container.querySelector(".child-limit-row");
    expect(row).not.toBeNull();
    expect(row?.querySelectorAll(".xuanyu-ziwei-luck-chip").length).toBe(3);
  });

  test("活盘：开启后点宫设太极点，该宫出「太极」角标且人事宫名按太极点重排", () => {
    const { container } = render(<ZiWeiStudio chart={mockChart} />);
    toggleCheckbox("活盘");

    // 未点太极点：不画任何角标（不假装生效）
    expect(container.querySelector(".overlay-corner-tag")).toBeNull();

    // 点迁移宫（午）为太极点 → 午宫即新命宫
    fireEvent.click(screen.getByRole("button", { name: /迁移宫，地支午/ }));

    const tags = Array.from(container.querySelectorAll(".overlay-corner-tag"));
    expect(tags.map((t) => t.textContent)).toContain("太极");

    // 午宫重排后为「命宫」
    const wuCell = screen.getByRole("button", { name: /，地支午/ });
    expect(within(wuCell).getByText("命宫")).toBeInTheDocument();

    // 再点一次同一宫 → 取消太极点，角标消失（与参考端 ZWChart.js:83 同款）
    fireEvent.click(screen.getByRole("button", { name: /，地支午/ }));
    expect(container.querySelector(".overlay-corner-tag")).toBeNull();
  });

  test("紫云太岁入卦：开启并加关系人后，该生肖落宫出「太岁」角标", () => {
    const { container } = render(<ZiWeiStudio chart={mockChart} />);
    toggleCheckbox("紫云太岁入卦");

    // 关系人列表随开关出现；未加人时盘面无角标
    expect(container.querySelector(".ziwei-relative-editor")).not.toBeNull();
    expect(container.querySelector(".overlay-corner-tag")).toBeNull();

    // 新增一位关系人（默认子），改成「午」→ 落迁移宫
    fireEvent.click(screen.getByRole("button", { name: "＋添加关系人" }));
    chooseSelectOption("关系人1生肖", "午（生肖）");

    const tags = Array.from(container.querySelectorAll(".overlay-corner-tag"));
    expect(tags.map((t) => t.textContent)).toContain("太岁");

    // 移除关系人 → 角标随之消失
    fireEvent.click(screen.getByRole("button", { name: "移除关系人1" }));
    expect(container.querySelector(".overlay-corner-tag")).toBeNull();
  });
});
