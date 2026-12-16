import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { chooseSelectElementValue } from "./helpers/select";
import XuanShiTimeline from "../src/xuanshi/XuanShiTimeline";
import * as dataService from "../src/xuanshi/dataService";
import type { TimelineData, XuanxueEventItem } from "../src/xuanshi/dataService";

const mockTimelineData: TimelineData = {
  total: 7921,
  classified: 6486,
  unclassified: 1435,
  series: [
    { macro: "西周", span_start: -1046, span_end: -771, total: 35 },
    { macro: "春秋", span_start: -770, span_end: -476, total: 80 },
    { macro: "战国", span_start: -475, span_end: -221, total: 110 },
    { macro: "秦", span_start: -221, span_end: -206, total: 42 },
    { macro: "西汉", span_start: -202, span_end: 8, total: 420 },
    { macro: "新莽", span_start: 9, span_end: 23, total: 38 },
    { macro: "东汉", span_start: 25, span_end: 220, total: 490 },
    { macro: "三国", span_start: 220, span_end: 280, total: 260 },
    { macro: "西晋", span_start: 266, span_end: 316, total: 150 },
    { macro: "东晋", span_start: 317, span_end: 420, total: 280 },
    { macro: "十六国", span_start: 304, span_end: 439, total: 110 },
    { macro: "南朝", span_start: 420, span_end: 589, total: 340 },
    { macro: "北朝", span_start: 386, span_end: 581, total: 390 },
    { macro: "隋", span_start: 581, span_end: 618, total: 130 },
    { macro: "唐", span_start: 618, span_end: 907, total: 1180 },
    { macro: "五代", span_start: 907, span_end: 960, total: 190 },
    { macro: "北宋", span_start: 960, span_end: 1127, total: 950 },
    { macro: "南宋", span_start: 1127, span_end: 1279, total: 720 },
    { macro: "辽", span_start: 916, span_end: 1125, total: 65 },
    { macro: "金", span_start: 1115, span_end: 1234, total: 120 },
    { macro: "元", span_start: 1271, span_end: 1368, total: 280 },
    { macro: "明", span_start: 1368, span_end: 1644, total: 296 },
  ],
  matrix: [
    {
      macro: "唐",
      "太乙神数": 28, "六壬神课": 140, "七政星占": 85, "易卦卜筮": 60, "其他": 2,
    },
    {
      macro: "西汉",
      "易卦卜筮": 95, "其他": 45,
    },
  ],
  top_techs: [
    "六壬神课",
    "太乙神数",
    "七政星占",
    "易卦卜筮",
    "奇门遁甲",
    "风水相理",
  ],
};

const mockDrillTang: XuanxueEventItem[] = [
  {
    event_id: "TANG-EV-001",
    title: "贞观二年六壬断旱",
    dynasty: "唐",
    period: "贞观二年",
    history: "新唐书",
    volume_no: "卷三十五",
    tradition: "六壬",
    techniques: "六壬神课",
    evidence: "高",
    original_text: "贞观二年秋，太宗命李淳风演六壬神课以占岁旱。",
  },
  {
    event_id: "TANG-EV-002",
    title: "开元盛世太乙推步",
    dynasty: "唐",
    period: "开元十年",
    history: "旧唐书",
    volume_no: "卷七十九",
    tradition: "太乙",
    techniques: "太乙神数",
    evidence: "中",
    original_text: "开元十年，一行禅师与梁令瓒造黄道游仪，兼推太乙大统。",
  },
];

const mockDrillHan: XuanxueEventItem[] = [
  {
    event_id: "HAN-EV-001",
    title: "武帝元光五行灾异对",
    dynasty: "西汉",
    period: "元光元年",
    history: "汉书",
    volume_no: "卷五十六",
    tradition: "易学",
    techniques: "易卦卜筮",
    evidence: "高",
    original_text: "元光元年，董仲舒应策，陈天人之应与春秋公羊学。",
  },
];

describe("XuanShiTimeline (朝代时间轴 1:1 星阙端还原测试集)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(dataService, "fetchTimeline").mockImplementation(async (params) => {
      if (params && params.macro === "唐") {
        return { drilldown: mockDrillTang };
      }
      if (params && params.macro === "西汉") {
        return { drilldown: mockDrillHan };
      }
      return mockTimelineData;
    });
  });

  it("可从紧凑朝代选择器直接查看和清除样本", async () => {
    const onPersist = vi.fn();
    render(<XuanShiTimeline onPersist={onPersist} />);
    const chooser = await screen.findByRole("combobox", { name: "查看朝代样本" });
    chooseSelectElementValue(chooser, "唐");
    expect(await screen.findByText("贞观二年六壬断旱")).toBeInTheDocument();
    expect(chooser).toHaveAttribute("data-value", "唐");
    expect(onPersist).toHaveBeenLastCalledWith("timeline", { macro: "唐" });
    chooseSelectElementValue(chooser, "");
    expect(screen.queryByText("贞观二年六壬断旱")).not.toBeInTheDocument();
    expect(onPersist).toHaveBeenLastCalledWith("timeline", { macro: null });
  });

  it("1. 渲染面包屑、标题、宏观事件总数与公历编年带时间刻度", async () => {
    render(<XuanShiTimeline />);

    expect(await screen.findByRole("heading", { name: "朝代时间轴" })).toBeInTheDocument();
    expect(screen.getByText("首页")).toBeInTheDocument();
    expect(screen.getByText("图谱")).toBeInTheDocument();
    expect(screen.getAllByText("朝代时间轴").length).toBeGreaterThanOrEqual(1);

    // 统计副标题
    expect(screen.getByText("7,921")).toBeInTheDocument();
    expect(screen.getByText("6,486")).toBeInTheDocument();
    expect(screen.getByText(/条时间线索不足/)).toBeInTheDocument();

    // 刻度 TICKS: 前1000, 前500, 0, 500, 1000, 1500
    expect(screen.getByText("前1000")).toBeInTheDocument();
    expect(screen.getByText("前500")).toBeInTheDocument();
    expect(screen.getByText("0")).toBeInTheDocument();
    expect(screen.getByText("500")).toBeInTheDocument();
    expect(screen.getByText("1000")).toBeInTheDocument();
    expect(screen.getByText("1500")).toBeInTheDocument();

    // 22 个大朝代均在编年带或左侧矩阵展示
    expect(screen.getByTitle(/西周\(前1046—前771\) 35 条/)).toBeInTheDocument();
    expect(screen.getByTitle(/唐\(618—907\) 1180 条/)).toBeInTheDocument();
  });

  it("2. 渲染左侧「朝代 × 术类」堆叠矩阵与图例 Swatches", async () => {
    render(<XuanShiTimeline />);

    expect(await screen.findByRole("heading", { name: "朝代 × 术类" })).toBeInTheDocument();

    // Top techniques in legend
    expect(screen.getAllByText("六壬神课").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("太乙神数").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("七政星占").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("奇门遁甲")).toBeInTheDocument();
    expect(screen.getByText("风水相理")).toBeInTheDocument();
  });

  it("3. 点击朝代条带钻取该朝代事件样本并展示右侧钻取卡片", async () => {
    const onOpenEvent = vi.fn();
    render(<XuanShiTimeline onOpenEvent={onOpenEvent} />);

    // 初始提示
    expect(await screen.findByText("选择朝代后查看事件样本。")).toBeInTheDocument();

    // 点击唐代柱子
    const tangBelt = screen.getByTitle(/唐\(618—907\) 1180 条/);
    fireEvent.click(tangBelt);

    // 验证右侧钻取面板展示
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "唐 · 事件样本" })).toBeInTheDocument();
    });

    // 验证唐朝事件样本
    expect(screen.getByText("贞观二年六壬断旱")).toBeInTheDocument();
    expect(screen.getByText("开元盛世太乙推步")).toBeInTheDocument();
    expect(screen.getByText("《新唐书》卷三十五")).toBeInTheDocument();
    expect(screen.getByText("《旧唐书》卷七十九")).toBeInTheDocument();
    expect(screen.getByText("证 高")).toBeInTheDocument();

    // 点击事件卡片触发 onOpenEvent
    const eventRow = screen.getByText("贞观二年六壬断旱").closest(".xuanshi-evrow");
    expect(eventRow).not.toBeNull();
    fireEvent.click(eventRow!);
    expect(onOpenEvent).toHaveBeenCalledWith("TANG-EV-001");
  });

  it("4. 恢复上次选择并可用朝代选择器切换样本", async () => {
    render(<XuanShiTimeline initialMacro="唐" />);

    // 自动加载初始朝代 唐
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "唐 · 事件样本" })).toBeInTheDocument();
    });
    expect(screen.getByText("贞观二年六壬断旱")).toBeInTheDocument();

    const chooser = screen.getByRole("combobox", { name: "查看朝代样本" });
    expect(chooser).toHaveAttribute("data-value", "唐");
    chooseSelectElementValue(chooser, "西汉");

    // 切换到西汉钻取
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "西汉 · 事件样本" })).toBeInTheDocument();
    });
    expect(screen.getByText("武帝元光五行灾异对")).toBeInTheDocument();
    expect(screen.getByText("《汉书》卷五十六")).toBeInTheDocument();
  });

  it("5. 事件无 modern_date/year 时不渲染「以此事件排盘」：不按朝代猜日期", async () => {
    const onImportProfile = vi.fn();
    render(<XuanShiTimeline initialMacro="唐" onImportProfile={onImportProfile} />);

    await waitFor(() => {
      expect(screen.getByText("贞观二年六壬断旱")).toBeInTheDocument();
    });

    // 本地 all_events 无日期字段（resolveChartDate=null）→ 整块不渲染（原版同律）。
    expect(screen.queryAllByText("以此事件排盘 ↗")).toHaveLength(0);
    expect(onImportProfile).not.toHaveBeenCalled();
  });

  it("6. 点击面包屑「首页」正确触发 onHome 回调", async () => {
    const onHome = vi.fn();
    render(<XuanShiTimeline onHome={onHome} />);

    const homeCrumb = await screen.findByText("首页");
    fireEvent.click(homeCrumb);
    expect(onHome).toHaveBeenCalledTimes(1);
  });

  it("朝代柱和样本详情有独立的键盘入口", async () => {
    const open = vi.fn();
    render(<XuanShiTimeline onOpenEvent={open} />);
    const bar = await screen.findByTitle(/唐\(前?618/);
    expect(bar.tagName).toBe("BUTTON");
    bar.focus();
    expect(bar).toHaveFocus();
    fireEvent.click(bar);
    const entry = await screen.findByRole("button", { name: "贞观二年六壬断旱" });
    fireEvent.click(entry);
    expect(open).toHaveBeenCalledWith("TANG-EV-001");
  });

  it("短朝代保留完整标签，术类选择和公历编年同步高亮", async () => {
    render(<XuanShiTimeline />);
    const chart = await screen.findByRole("region", { name: "可横向滚动的公历编年" });
    const qin = within(chart).getByRole("button", { name: "秦 42 条" });
    expect(within(qin).getByText("秦")).not.toHaveClass("sr-only");
    expect(qin).not.toHaveAttribute("data-short");

    const matrix = screen.getByRole("region", { name: "朝代 × 术类" });
    const tangRow = within(matrix).getByRole("button", { name: /^唐/ });
    fireEvent.click(tangRow);
    expect(tangRow).toHaveAttribute("aria-pressed", "true");
    expect(within(chart).getByRole("button", { name: "唐 1180 条" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("combobox", { name: "查看朝代样本" })).toHaveAttribute("data-value", "唐");
    expect(await screen.findByText("贞观二年六壬断旱")).toBeInTheDocument();
    expect(within(tangRow).getByText("315")).toBeInTheDocument();
  });

  it("样本定位转移到标题，首批之外的事件仍可展开和打开", async () => {
    const samples = Array.from({ length: 8 }, (_, index) => ({
      ...mockDrillTang[0], event_id: `TANG-SAMPLE-${index + 1}`, title: `唐代样本 ${index + 1}`,
    }));
    vi.mocked(dataService.fetchTimeline).mockImplementation(async (params) =>
      params?.macro === "唐" ? { drilldown: samples } : mockTimelineData);
    const open = vi.fn();
    render(<XuanShiTimeline initialMacro="唐" onOpenEvent={open} />);
    const heading = await screen.findByRole("heading", { name: "唐 · 事件样本" });
    const scrollIntoView = vi.fn();
    Object.defineProperty(heading, "scrollIntoView", { value: scrollIntoView });
    fireEvent.click(screen.getByRole("button", { name: "查看样本" }));
    expect(heading).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "start", behavior: "instant" });

    expect(await screen.findByText("唐代样本 6")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "唐代样本 8" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /其余 2 条样本/ }));
    fireEvent.click(await screen.findByRole("button", { name: "唐代样本 8" }));
    expect(open).toHaveBeenCalledExactlyOnceWith("TANG-SAMPLE-8");
  });
});
