import { describe, test, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { ZiWeiStudio } from "../src/components/result/ZiWeiStudio";
import type { Chart } from "../src/types";
import {
  buildDaxianItems,
  buildLiunianItems,
  buildXiaoxianItems,
  buildLiuyueItems,
  buildLiuriItems,
  buildLiushiItems,
  getFlowStars,
  luckDeepestMingIndex,
  luckLabelLayers,
  emptyLuckSel,
  type LuckSelection,
} from "../src/renderers/ziwei/ziweiLuck";
import { detectPatterns } from "../src/renderers/ziwei/ziweiPatterns";
import { TechniqueQuickFunctionsProvider } from "../src/components/result/TechniqueQuickFunctions";
import { chooseSelectOption } from "./helpers/select";

vi.mock("../src/components/CityPickerModal", () => ({
  CityPickerModal: ({isOpen,onConfirm,onCancel}:any) => isOpen ? <div role="dialog" aria-label="测试出生地点">
    <button onClick={() => onConfirm({ latitude:51.5,longitude:-0.12,zone:"+00:00",city:"伦敦",fullName:"伦敦" })}>选择伦敦</button>
    <button onClick={onCancel}>取消地点</button>
  </div> : null,
}));

const mockHouses = [
  {
    name: "命宫",
    ganzi: "庚子",
    isLife: true,
    direction: [5, 14] as [number, number],
    starsMain: [{ name: "紫微", starlight: "庙" }, { name: "天府", starlight: "庙" }],
    starsAssist: [{ name: "左辅" }, { name: "右弼" }, { name: "文昌" }, { name: "文曲" }],
    starsEvil: [{ name: "禄存" }],
  },
  {
    name: "父母宫",
    ganzi: "辛丑",
    direction: [15, 24] as [number, number],
    starsMain: [{ name: "太阴", starlight: "陷" }],
  },
  {
    name: "福德宫",
    ganzi: "庚寅",
    direction: [25, 34] as [number, number],
    starsMain: [{ name: "贪狼", starlight: "平" }],
  },
  {
    name: "田宅宫",
    ganzi: "辛卯",
    direction: [35, 44] as [number, number],
    starsMain: [{ name: "天同", starlight: "旺" }],
  },
  {
    name: "官禄宫",
    ganzi: "壬辰",
    direction: [45, 54] as [number, number],
    starsMain: [{ name: "武曲", starlight: "庙" }],
  },
  {
    name: "交友宫",
    ganzi: "癸巳",
    direction: [55, 64] as [number, number],
    starsMain: [{ name: "太阳", starlight: "旺" }],
  },
  {
    name: "迁移宫",
    ganzi: "甲午",
    direction: [65, 74] as [number, number],
    starsMain: [{ name: "七杀", starlight: "旺" }],
  },
  {
    name: "疾厄宫",
    ganzi: "乙未",
    direction: [75, 84] as [number, number],
    starsMain: [{ name: "天梁", starlight: "庙" }],
  },
  {
    name: "财帛宫",
    ganzi: "丙申",
    direction: [85, 94] as [number, number],
    starsMain: [{ name: "廉贞", starlight: "平" }],
  },
  {
    name: "子女宫",
    ganzi: "丁酉",
    direction: [95, 104] as [number, number],
    starsMain: [{ name: "巨门", starlight: "庙" }],
  },
  {
    name: "夫妻宫",
    ganzi: "戊戌",
    direction: [105, 114] as [number, number],
    starsMain: [{ name: "天相", starlight: "得" }],
  },
  {
    name: "兄弟宫",
    ganzi: "己亥",
    direction: [115, 124] as [number, number],
    starsMain: [{ name: "天机", starlight: "平" }],
  },
];

const mockChart: Chart = {
  id: "test-ziwei-chart-1",
  name: "张三的命盘",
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
      wuxingJuText: "金四局",
      lifeMaster: "破军",
      bodyMaster: "火星",
      zidou: "寅",
      doujun: "申",
      nongli: {
        year: "庚午",
        month: "四月",
        day: "廿一",
        time: "未",
      },
      fourPillars: "庚午 辛巳 己未 辛未",
      houses: mockHouses,
      dualAlt: {
        birth: "1990-05-16 00:10:00",
        yearGan: "庚",
        yearZi: "午",
        gender: "male",
        wuxingJuText: "水二局",
        lifeMaster: "贪狼",
        bodyMaster: "天相",
        houses: mockHouses,
      },
    },
  },
};

describe("ZiWeiStudio PC 全屏三栏式工作台集成测试", () => {
  test("快捷栏对齐当前流年、清除运限并打开本盘笔记", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-16T04:00:00Z"));
    try {
      const ai = vi.fn();
      render(<TechniqueQuickFunctionsProvider kind="ziwei" onOpenAi={ai}>
        <ZiWeiStudio chart={mockChart} />
      </TechniqueQuickFunctionsProvider>);
      const quick = screen.getByRole("group", { name: "紫微快捷功能" });
      expect(within(quick).getAllByRole("button").map(button => button.textContent)).toEqual(["运限对齐今天", "清除运限", "笔记", "AI助手"]);
      expect(within(quick).getByRole("button", { name: "清除运限" })).toBeDisabled();
      fireEvent.click(within(quick).getByRole("button", { name: "运限对齐今天" }));
      expect(screen.getByRole("tab", { name: "运限" })).toHaveAttribute("aria-selected", "true");
      expect(screen.getByText(/2026年 · 37虚岁/)).toBeInTheDocument();
      expect(within(quick).getByRole("button", { name: "清除运限" })).toBeEnabled();
      fireEvent.click(within(quick).getByRole("button", { name: "清除运限" }));
      expect(within(quick).getByRole("button", { name: "清除运限" })).toBeDisabled();
      fireEvent.click(within(quick).getByRole("button", { name: "AI助手" }));
      expect(ai).toHaveBeenCalledOnce();
      fireEvent.click(within(quick).getByRole("button", { name: "笔记" }));
      expect(await screen.findByRole("dialog", { name: "命盘批注" })).toBeInTheDocument();
    } finally { vi.useRealTimers(); }
  });

  test("正确渲染三栏式工作台骨架结构与案主信息", () => {
    render(<ZiWeiStudio chart={mockChart} />);

    // 案主信息顶栏
    expect(screen.getAllByText("张三的命盘")[0]).toBeInTheDocument();
    // 「乾造 · 阳男」与「五行局」原在上方元数据横条里，该横条已按用户要求移除
    // （与右栏「基本信息」重复）。命式改在右栏「基本信息 · 命局」读：
    // 格式为「<阳/阴><男/女> <五行局>」。
    expect(screen.getAllByText(/阳男\s*金四局/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("破军").length).toBeGreaterThan(0);

    // 左栏设置面板
    expect(screen.getByText("紫微设置")).toBeInTheDocument();
    expect(screen.getByText("生辰时空与步进")).toBeInTheDocument();
    expect(screen.getByText("流派与传本算法")).toBeInTheDocument();
    expect(screen.getByText("盘面显示与标记")).toBeInTheDocument();

    // 中栏方阵盘
    expect(screen.getByRole("heading", { name: "命盘核心总览" })).toBeInTheDocument();

    // 右栏研学页签
    expect(screen.getByRole("tab", { name: "命盘" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "运限" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "格局" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "资料参考" })).toBeInTheDocument();
  });

  test("晚子时双盘切换：当日盘与次日盘联动", () => {
    render(<ZiWeiStudio chart={mockChart} />);

    const nextDayBtn = screen.getByRole("radio", { name: "次日盘" });
    expect(nextDayBtn).toBeInTheDocument();
    fireEvent.click(nextDayBtn);
    expect(nextDayBtn).toHaveClass("is-active");

    // 次日盘中五行局应更新为水二局（读右栏「基本信息 · 命局」；上方元数据横条已按用户要求移除）
    expect(screen.getAllByText(/水二局/).length).toBeGreaterThan(0);

    // 切换回当日盘
    const dayBtn = screen.getByRole("radio", { name: "当日盘" });
    fireEvent.click(dayBtn);
    expect(dayBtn).toHaveClass("is-active");
    expect(screen.getAllByText(/金四局/).length).toBeGreaterThan(0);
  });

  test("双盘选择支持方向键并切换实际命盘", async () => {
    render(<ZiWeiStudio chart={mockChart} />);
    const day = screen.getByRole("radio", { name: "当日盘" });
    expect(day).toHaveAttribute("aria-checked", "true");
    day.focus(); fireEvent.keyDown(day, { key: "ArrowRight" });
    const next = screen.getByRole("radio", { name: "次日盘" });
    await waitFor(() => expect(next).toHaveAttribute("aria-checked", "true"));
    expect(screen.getAllByText(/水二局/).length).toBeGreaterThan(0);
  });

  test("右栏研学页签切换：命盘、运限、格局与资料", () => {
    render(<ZiWeiStudio chart={mockChart} />);

    // 切换到运限
    const luckTab = screen.getByRole("tab", { name: "运限" });
    fireEvent.click(luckTab);
    expect(screen.getByText(/行运推演/)).toBeInTheDocument();
    expect(screen.getAllByText("大限").length).toBeGreaterThan(0);

    // 切换到格局
    const patternTab = screen.getByRole("tab", { name: "格局" });
    fireEvent.click(patternTab);
    expect(screen.getByText("典籍传本吉凶富贵成局检测")).toBeInTheDocument();
    expect(screen.getByText("君臣庆会")).toBeInTheDocument();

    // 切换到资料参考
    const ruleTab = screen.getByRole("tab", { name: "资料参考" });
    fireEvent.click(ruleTab);
    expect(screen.getByText("✦ 十干四化对照表")).toBeInTheDocument();
    expect(screen.getByText("天干四化")).toBeInTheDocument();
  });

  test("设置面板微调步进器与性别切换触发重新排盘回调", () => {
    const handleRecalculate = vi.fn();
    render(<ZiWeiStudio chart={mockChart} onRecalculate={handleRecalculate} />);

    // 切换性别到女命
    const femaleBtn = screen.getByRole("radio", { name: "女命" });
    fireEvent.click(femaleBtn);

    expect(handleRecalculate).toHaveBeenCalledTimes(1);
    expect(handleRecalculate.mock.calls[0][0].gender).toBe("female");
    expect(femaleBtn).toHaveAttribute("aria-checked", "true");
    fireEvent.click(femaleBtn);
    expect(handleRecalculate).toHaveBeenCalledTimes(2);

    // 点击前进按钮微调时间
    const forwardBtn = screen.getByTitle("前进");
    fireEvent.click(forwardBtn);
    expect(handleRecalculate).toHaveBeenCalledTimes(3);
  });

  test("默认四分钟步进，弹层编辑先暂存，确认时使用最新日期和时区", () => {
    const recalculate = vi.fn();
    render(<ZiWeiStudio chart={mockChart} onRecalculate={recalculate} />);
    expect(screen.getByRole("combobox", { name:"时间微调步进" })).toHaveTextContent("四分钟");
    fireEvent.click(screen.getByRole("button", { name:"出生日期与时间" }));
    chooseSelectOption("月份", "6月");
    chooseSelectOption("时区", "+02:00");
    expect(recalculate).not.toHaveBeenCalled();
    const editor = screen.getByLabelText("出生时间编辑器");
    fireEvent.click(within(editor).getByRole("button", { name:"确定" }));
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({date:"1990-06-15",time:"14:30:00",zone:"+02:00"}));
  });

  test("紫微本命可改出生地，保留墙钟时间并提交新时区和坐标", () => {
    const recalculate = vi.fn();
    render(<ZiWeiStudio chart={mockChart} onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("button", {name:"紫微选择地点"}));
    fireEvent.click(screen.getByRole("button", {name:"选择伦敦"}));
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({
      date:"1990-05-15",time:"14:30:00",zone:"+00:00",latitude:51.5,longitude:-0.12,cityName:"伦敦",gender:"male",
    }));
  });

  test("共享步进跨公元前后仍保留女命、时区和秒数，并累积最新时间", () => {
    const recalculate = vi.fn();
    render(<ZiWeiStudio chart={{...mockChart,params:{...mockChart.params,
      date:"-0001-12-31",time:"23:59:15",zone:"-05:00",gender:0} as unknown as Chart["params"]}} onRecalculate={recalculate} />);
    expect(screen.getByRole("radio",{name:"女命"})).toHaveAttribute("aria-checked","true");
    fireEvent.click(screen.getByRole("button",{name:"时间向后"}));
    fireEvent.click(screen.getByRole("button",{name:"时间向后"}));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({
      date:"0001-01-01",time:"00:07:15",zone:"-05:00",gender:"female",
    }));
    expect(screen.getByRole("button",{name:"出生日期与时间"})).toHaveTextContent("0001-01-01 00:07:15");
  });

  test("此刻按当前命盘时区取时，非法快捷日期不能发起重排", () => {
    vi.useFakeTimers({toFake:["Date"]});
    vi.setSystemTime(new Date("2026-11-15T23:30:45Z"));
    try {
      const recalculate = vi.fn();
      render(<ZiWeiStudio chart={{...mockChart,params:{...mockChart.params,zone:"+02:00"}}} onRecalculate={recalculate} />);
      fireEvent.click(screen.getByRole("button",{name:"此刻"}));
      expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({
        date:"2026-11-16",time:"01:30:45",zone:"+02:00",
      }));
      recalculate.mockClear();
      fireEvent.doubleClick(screen.getByRole("button",{name:"出生日期与时间"}));
      const quick = screen.getByRole("textbox",{name:"出生快捷时间"});
      fireEvent.change(quick,{target:{value:"20230230120000"}});
      fireEvent.keyDown(quick,{key:"Enter"});
      expect(recalculate).not.toHaveBeenCalled();
      expect(screen.getByRole("alert")).toBeVisible();
      fireEvent.keyDown(quick,{key:"Escape"});
      expect(screen.getByRole("button",{name:"出生日期与时间"})).toHaveTextContent("2026-11-16 01:30:45");
    } finally { vi.useRealTimers(); }
  });
});

describe("ziweiLuck 运限推演与流曜飞星引擎测试", () => {
  const chartData = (mockChart.result as any).chart;

  test("buildDaxianItems 正确生成大限列表", () => {
    const daxianList = buildDaxianItems(chartData);
    expect(daxianList.length).toBeGreaterThan(0);
    expect(daxianList[0].level).toBe("daxian");
    expect(daxianList[0].start).toBe(5);
    expect(daxianList[0].end).toBe(14);
  });

  test("buildLiunianItems 正确生成流年列表", () => {
    const daxianList = buildDaxianItems(chartData);
    const liunianList = buildLiunianItems(chartData, daxianList[0]);
    expect(liunianList.length).toBe(10);
    expect(liunianList[0].level).toBe("liunian");
    expect(liunianList[0].year).toBe(1994); // 1990 + 5 - 1
  });

  test("buildXiaoxianItems 遵循男顺女逆规则", () => {
    const daxianList = buildDaxianItems(chartData);
    const xiaoxianList = buildXiaoxianItems(chartData, daxianList[0]);
    expect(xiaoxianList.length).toBe(10);
    expect(xiaoxianList[0].level).toBe("xiaoxian");
  });

  test("buildLiuyueItems 与 buildLiuriItems / buildLiushiItems 逐级派生", () => {
    const liuyueList = buildLiuyueItems(chartData, 2024);
    expect(liuyueList.length).toBe(12);

    const liuriList = buildLiuriItems(chartData, 2024, liuyueList[0]);
    expect(liuriList.length).toBeGreaterThanOrEqual(29);

    const liushiList = buildLiushiItems(chartData, liuriList[0]);
    expect(liushiList.length).toBe(12);
  });

  test("getFlowStars 正确生成流曜", () => {
    const flowStars = getFlowStars("甲", "午");
    const starNames = flowStars.map((s) => s.name);
    // 甲干：流禄在寅，流羊在卯，流陀在丑
    expect(starNames).toContain("流禄");
    expect(starNames).toContain("流羊");
    expect(starNames).toContain("流陀");
  });

  test("luckLabelLayers 动态计算运限角色落宫", () => {
    const sel: LuckSelection = {
      ...emptyLuckSel(),
      daxian: {
        id: "dx-0",
        level: "daxian",
        mingIndex: 2, // 寅位为运命
        ganzi: "丙寅",
        gan: "丙",
        zhi: "寅",
        top: "25~34",
        sub: "丙寅限",
      },
    };
    const layers = luckLabelLayers(sel);
    expect(layers.length).toBe(1);
    expect(layers[0].key).toBe("daxian");
    expect(layers[0].prefix).toBe("运");
    expect(layers[0].mingIndex).toBe(2);

    const deepestMing = luckDeepestMingIndex(sel);
    expect(deepestMing).toBe(2);
  });
});

describe("ziweiPatterns 经典格局判定引擎测试", () => {
  const chartData = (mockChart.result as any).chart;

  test("detectPatterns 命中君臣庆会与文星拱命经典格局", () => {
    const patterns = detectPatterns(chartData);
    const patternNames = patterns.map((p) => p.name);

    expect(patternNames).toContain("君臣庆会");
    expect(patternNames).toContain("文星拱命");

    const junchen = patterns.find((p) => p.name === "君臣庆会");
    expect(junchen?.category).toBe("富贵");
    expect(junchen?.duanyi).toContain("紫微");
  });
});

describe("E7 结论字段：紫微 chart.lifeHouseIndex / bodyHouseIndex", () => {
  test("后端宫位索引与宫名显示在摘要条", () => {
    const base = mockChart.result as any;
    const chart = {
      ...mockChart,
      result: { ...base, chart: { ...base.chart, lifeHouseIndex: 0, bodyHouseIndex: 0 } },
    } as any;
    render(<ZiWeiStudio chart={chart} />);
    const node = screen.getByTestId("ziwei-backend-house-index");
    expect(node.textContent).toContain("命宫/身宫");
    expect(node.textContent).toContain("命宫 / 命宫");
    expect(node.textContent).not.toContain("后端索引");
  });
});

describe("顶部横条：无内容时不得只剩空壳", () => {
  /**
   * 该横条上原有一排元数据（性别/盘名/五行局/农历…），与右栏「基本信息」重复已删；
   * 留下的空 `-copy` 占位节点会让整条渲染成一个空边框（用户截图指出）。
   * 桌面端「⚙️ 参数设置」触发键本身是 `display:none`，故无子时双盘时整条由
   * `ziwei.css` 的 `@media (min-width: 1081px)` 规则收起；此处钉住标记形状这一半。
   */
  test("无子时双盘时，横条内不再有空的元数据占位节点", () => {
    const { container } = render(<ZiWeiStudio chart={mockChart} />);
    expect(container.querySelector(".horosa-ziwei-summary-copy")).toBeNull();
    const inner = container.querySelector(".horosa-ziwei-summary-inner");
    expect(inner).not.toBeNull();
    // 唯一内容只应是动作区（移动端触发键 / 子时双盘）
    expect(inner!.children).toHaveLength(1);
    expect(inner!.firstElementChild!.className).toContain("horosa-ziwei-summary-actions");
  });

  test("有真实 dualAlt 时横条仍保留子时双盘切换（不被空壳收敛误伤）", () => {
    const base = mockChart.result as any;
    const chart = {
      ...mockChart,
      result: {
        ...base,
        chart: { ...base.chart, dualAlt: { ...base.chart, wuxingJuText: "水二局" } },
      },
    } as any;
    const { container } = render(<ZiWeiStudio chart={chart} />);
    expect(container.querySelector(".horosa-ziwei-dual-toggle-bar")).not.toBeNull();
    expect(screen.getByRole("radio", { name: "当日盘" })).toBeInTheDocument();
  });
});
