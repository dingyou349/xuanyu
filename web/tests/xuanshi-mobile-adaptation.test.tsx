import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { domMax, LazyMotion, MotionConfig } from "motion/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as dataService from "../src/xuanshi/dataService";
import type { TimelineData, XuanxueEventItem } from "../src/xuanshi/dataService";
import { XuanShiEmbedProvider } from "../src/xuanshi/XuanShiMobileShell";
import { XuanShiPageHeader } from "../src/xuanshi/XuanShiPageHeader";
import { XuanShiPagination } from "../src/xuanshi/XuanShiPagination";
import XuanShiTimeline from "../src/xuanshi/XuanShiTimeline";
import XuanShiEvents from "../src/xuanshi/XuanShiEvents";
import XuanShiEncyclopedia from "../src/xuanshi/XuanShiEncyclopedia";
import XuanShiDesk from "../src/xuanshi/XuanShiDesk";

function wrapEmbeddedPhone(ui: React.ReactElement) {
  return (
    <LazyMotion features={domMax}>
      <MotionConfig reducedMotion="never">
        <XuanShiEmbedProvider embedded isPhone>
          {ui}
        </XuanShiEmbedProvider>
      </MotionConfig>
    </LazyMotion>
  );
}

const MOCK_TIMELINE: TimelineData = {
  total: 7921,
  classified: 6486,
  unclassified: 1435,
  series: [
    { macro: "西周", span_start: -1046, span_end: -771, total: 35 },
    { macro: "秦", span_start: -221, span_end: -206, total: 42 },
    { macro: "西汉", span_start: -202, span_end: 8, total: 420 },
    { macro: "唐", span_start: 618, span_end: 907, total: 1180 },
    { macro: "明", span_start: 1368, span_end: 1644, total: 296 },
  ],
  matrix: [
    { macro: "唐", 六壬神课: 140, 七政星占: 85, 易卦卜筮: 60, 其他: 12 },
    { macro: "西汉", 易卦卜筮: 95, 其他: 45 },
  ],
  top_techs: ["六壬神课", "七政星占", "易卦卜筮"],
};

const MOCK_TANG_EVENTS: XuanxueEventItem[] = [
  {
    event_id: "EV-TANG-1",
    title: "贞观二年六壬断旱",
    dynasty: "唐",
    period: "贞观二年",
    history: "新唐书",
    volume_no: "卷三十五",
    tradition: "正史",
    techniques: "六壬神课",
    evidence: "高",
    original_text: "贞观二年秋，命李淳风演六壬神课以占岁旱。",
    modern_text: "贞观二年秋，唐太宗命李淳风演六壬神课占算旱情。",
  },
];

const MOCK_HAN_EVENTS: XuanxueEventItem[] = [
  {
    event_id: "EV-HAN-1",
    title: "武帝元光五行灾异对",
    dynasty: "西汉",
    period: "元光元年",
    history: "汉书",
    volume_no: "卷五十六",
    tradition: "正史",
    techniques: "易卦卜筮",
    evidence: "高",
    original_text: "元光元年，董仲舒对策陈天人之应。",
  },
];

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    matches: query.includes("max-width: 767px"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("XuanShi Mobile Deep Adaptation (375px embedded in DianShiGuan)", () => {
  it("XuanShiPageHeader hides legacy breadcrumb & H1 in embedded phone mode and renders compact summary bar", () => {
    render(
      wrapEmbeddedPhone(
        <XuanShiPageHeader title="朝代时间轴" group="图谱" onHome={vi.fn()}>
          7,921 条事件已归入 22 朝
        </XuanShiPageHeader>,
      ),
    );
    expect(screen.queryByText("首页")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "朝代时间轴" })).not.toBeInTheDocument();
    expect(screen.getByTestId("xuanshi-compact-header")).toHaveTextContent("7,921 条事件已归入 22 朝");
  });

  it("XuanShiPagination uses compact 3-column mobile layout without edge buttons on phone", () => {
    const onPage = vi.fn();
    render(<XuanShiPagination label="事件分页" page={2} pages={10} edges onPage={onPage} />);
    const nav = screen.getByRole("navigation", { name: "事件分页" });
    expect(nav).toHaveClass("is-mobile");
    expect(screen.queryByRole("button", { name: "首页" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "末页" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "下一页" }));
    expect(onPage).toHaveBeenCalledWith(3);
  });

  it("XuanShiTimeline auto-selects richest dynasty on mobile, renders scrollable era capsules, and toggles to full overview", async () => {
    vi.spyOn(dataService, "fetchTimeline").mockImplementation(async (params) => {
      if (params?.macro === "唐") return { drilldown: MOCK_TANG_EVENTS };
      if (params?.macro === "西汉") return { drilldown: MOCK_HAN_EVENTS };
      return MOCK_TIMELINE;
    });

    render(wrapEmbeddedPhone(<XuanShiTimeline onHome={vi.fn()} onOpenEvent={vi.fn()} />));

    // Legacy breadcrumb/H1 suppressed; auto-picks 唐 with immediate sample events & technique share
    expect(await screen.findByTestId("xuanshi-timeline-mobile")).toBeInTheDocument();
    expect(screen.queryByText("首页")).not.toBeInTheDocument();
    expect(await screen.findByText("贞观二年六壬断旱")).toBeInTheDocument();
    expect(screen.getByText(/六壬神课 140/)).toBeInTheDocument();

    // Tapping 西汉 capsule switches sample content cleanly
    const hanTab = screen.getByRole("tab", { name: /西汉/ });
    fireEvent.click(hanTab);
    expect(await screen.findByText("武帝元光五行灾异对")).toBeInTheDocument();

    // Switching to 编年全览 reveals full chronology ruler & dynasty × technique matrix
    fireEvent.click(screen.getByRole("button", { name: "编年全览 · 术类" }));
    expect(await screen.findByRole("region", { name: "可横向滚动的公历编年" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "朝代 × 术类" })).toBeInTheDocument();
  });

  it("XuanShiEvents suppresses legacy header on embedded phone, shows sticky back bar & action dock in detail", async () => {
    vi.spyOn(dataService, "fetchEventsMeta").mockResolvedValue({
      tradition: "正史",
      stats: { total: 7921, translated: 5200, dynasties: 22, histories: 24 },
      tradition_tabs: [
        { key: "正史", label: "正史玄学", count: 6486 },
        { key: "野载", label: "野载玄学", count: 1435 },
      ],
      all_dynasties: [{ name: "唐", count: 1180, icon: "", histories: [] }],
    });
    vi.spyOn(dataService, "fetchEvents").mockResolvedValue({
      items: MOCK_TANG_EVENTS,
      total: 100,
      pages: 5,
      page: 1,
      page_size: 20,
    });
    vi.spyOn(dataService, "fetchEvent").mockResolvedValue({
      ...MOCK_TANG_EVENTS[0],
      reading: "贞观年间推步断旱之典范。",
    });

    render(wrapEmbeddedPhone(<XuanShiEvents onHome={vi.fn()} onAskAi={vi.fn()} />));

    expect(await screen.findByTestId("xuanshi-compact-header")).toBeInTheDocument();
    expect(screen.queryByText("首页")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "密" })).not.toBeInTheDocument();
    expect(await screen.findByText("贞观二年六壬断旱")).toBeInTheDocument();

    // Open detail -> sticky mobile back bar + bottom action dock appear
    fireEvent.click(screen.getByRole("button", { name: "贞观二年六壬断旱" }));
    expect(await screen.findByTestId("xuanshi-mobile-backbar")).toBeInTheDocument();
    expect(screen.getByTestId("xuanshi-mobile-action-dock")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "返回" }));
    await waitFor(() => {
      expect(screen.queryByTestId("xuanshi-mobile-backbar")).not.toBeInTheDocument();
    });
  });

  it("XuanShiEncyclopedia & XuanShiDesk streamline mobile tabs, detail bar, and hide redundant embedded chrome", async () => {
    vi.spyOn(dataService, "fetchDaily").mockResolvedValue({
      date: "2026-12-18",
      daily_picks: [],
      figure: null,
      story: null,
      title: "今日精选：黄道游仪",
      blurb: "开元十一年造",
    } as unknown as dataService.DailyPickResponse);

    const { unmount } = render(wrapEmbeddedPhone(<XuanShiEncyclopedia onAskAi={vi.fn()} />));
    expect(await screen.findByRole("tab", { name: "术数词条" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "术数 · 朝代 · 天象 词条" })).not.toBeInTheDocument();

    fireEvent.click(await screen.findByText("六壬"));
    expect(await screen.findByTestId("xuanshi-mobile-backbar")).toBeInTheDocument();
    expect(screen.getByTestId("xuanshi-mobile-action-dock")).toBeInTheDocument();
    unmount();

    render(wrapEmbeddedPhone(<XuanShiDesk onHome={vi.fn()} onNav={vi.fn()} />));
    expect(screen.queryByText("首页")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "门径" })).not.toBeInTheDocument();
    expect(await screen.findByText("今日精选：黄道游仪")).toBeInTheDocument();
  });
});
