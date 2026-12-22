import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import XuanShiEvents from "../src/xuanshi/XuanShiEvents";
import * as dataService from "../src/xuanshi/dataService";

const mockZhengshiMeta = {
  tradition: "正史",
  stats: {
    total: 1666,
    translated: 1662,
    dynasties: 12,
    histories: 24,
  },
  all_dynasties: [
    {
      name: "先秦两汉",
      icon: "☰",
      count: 126,
      histories: [
        { name: "史記", count: 80 },
        { name: "漢書", count: 46 },
      ],
    },
    {
      name: "唐",
      icon: "☉",
      count: 159,
      histories: [
        { name: "舊唐書", count: 90 },
        { name: "新唐書", count: 69 },
      ],
    },
    {
      name: "明",
      icon: "☽",
      count: 113,
      histories: [{ name: "明史", count: 113 }],
    },
  ],
  tradition_tabs: [
    { key: "正史", label: "正史玄学", count: 1666 },
    { key: "野载", label: "野载玄学", count: 6255 },
  ],
};

const mockYezaiMeta = {
  tradition: "野载",
  stats: {
    total: 6255,
    translated: 6255,
    dynasties: 4,
    histories: 153,
  },
  all_dynasties: [
    {
      name: "志怪笔记",
      icon: "☲",
      count: 4628,
      histories: [
        { name: "太平广记", count: 2100 },
        { name: "搜神记", count: 460 },
      ],
    },
    {
      name: "道教神仙",
      icon: "☯",
      count: 645,
      histories: [{ name: "云笈七箓", count: 320 }],
    },
  ],
  tradition_tabs: [
    { key: "正史", label: "正史玄学", count: 1666 },
    { key: "野载", label: "野载玄学", count: 6255 },
  ],
};

const mockEventsList = {
  items: [
    {
      event_id: "EV-001",
      tradition: "正史",
      dynasty: "唐",
      history: "新唐書",
      volume_no: "34",
      period: "唐贞观",
      title: "李淳风测日食应验",
      evidence: "高",
      techniques: "星占; 历法",
      original_text: "太史令李淳风奏：某月日食，太宗以为不食，淳风曰：如不食请死。",
      modern_text: "太史令李淳风上奏预言日食，太宗皇帝起初不信，李淳风立下军令状后果然应验。",
      trigger: "太宗问天变",
      procedure: "以麟德历法起算",
      outcome: "晷影准合无差",
      dianjing: "推步精奥，丝毫无差。",
      mifa: "依日躔黄道行度求食甚刻数。",
      reading: "李淳风结合实测与历律，展现唐代天学之高深。",
      operators: "李淳风",
      targets: "唐太宗",
    },
    {
      event_id: "EV-002",
      tradition: "正史",
      dynasty: "先秦两汉",
      history: "史記",
      volume_no: "27",
      period: "西汉高祖",
      title: "高祖入关天象占",
      evidence: "高",
      techniques: "星占",
      original_text: "汉高祖元年，五星聚于东井。",
      modern_text: "汉高祖刘邦元年，五星聚合在东井星官。",
      trigger: "群雄逐鹿",
      procedure: "天官占星",
      outcome: "刘邦建汉",
      operators: "太史令",
      targets: "刘邦",
    },
  ],
  total: 2,
  page: 1,
  page_size: 20,
  pages: 1,
};

const mockEventDetail = {
  event_id: "EV-001",
  tradition: "正史",
  dynasty: "唐",
  history: "新唐書",
  volume_no: "34",
  period: "唐贞观",
  citation: "《新唐書》卷三十四·志第二十四·五行",
  title: "李淳风测日食应验",
  evidence: "高",
  techniques: "星占; 历法",
  original_text: "太史令李淳风奏：某月日食，太宗以为不食，淳风曰：如不食请死。",
  modern_text: "太史令李淳风上奏预言日食，太宗皇帝起初不信，李淳风立下军令状后果然应验。",
  trigger: "太宗问天变",
  procedure: "以麟德历法起算",
  outcome: "晷影准合无差",
  dianjing: "推步精奥，丝毫无差。",
  mifa: "依日躔黄道行度求食甚刻数。",
  reading: "李淳风结合实测与历律，展现唐代天学之高深。",
  operators: "李淳风",
  targets: "唐太宗",
  version_risk: "旧唐书卷三十六本传所记时刻略有两刻之差。",
  same_dyn: [
    {
      event_id: "EV-003",
      title: "袁天纲相武后",
      history: "新唐書",
      volume_no: "204",
      dynasty: "唐",
    },
  ],
  same_hist: [
    {
      event_id: "EV-004",
      title: "一行测子午线",
      history: "新唐書",
      volume_no: "31",
      dynasty: "唐",
    },
  ],
};

describe("XuanShiEvents (玄学万象 1:1 星阙端还原)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(dataService, "fetchEventsMeta").mockImplementation(async (trad?: string) => {
      return trad === "野载" ? mockYezaiMeta : mockZhengshiMeta;
    });
    vi.spyOn(dataService, "fetchEvents").mockResolvedValue(mockEventsList);
    vi.spyOn(dataService, "fetchEvent").mockResolvedValue(mockEventDetail);
  });

  it("提供可聚焦的筛选、翻页和事件详情操作", async () => {
    vi.mocked(dataService.fetchEvents).mockResolvedValue({ ...mockEventsList, pages: 3 });
    render(<XuanShiEvents />);

    const tradition = await screen.findByRole("button", { name: /野载玄学/ });
    expect(tradition).toHaveAttribute("aria-pressed", "false");
    tradition.focus();
    expect(tradition).toHaveFocus();
    fireEvent.click(tradition);
    await waitFor(() => expect(dataService.fetchEventsMeta).toHaveBeenCalledWith("野载"));
    expect(tradition).toHaveAttribute("aria-pressed", "true");

    const pageTwo = screen.getByRole("button", { name: "第 2 页" });
    fireEvent.click(pageTwo);
    await waitFor(() => expect(dataService.fetchEvents).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
    expect(pageTwo).toHaveAttribute("aria-current", "page");

    const event = screen.getByRole("button", { name: /李淳风测日食应验/ });
    event.focus();
    expect(event).toHaveFocus();
    fireEvent.click(event);
    await waitFor(() => expect(dataService.fetchEvent).toHaveBeenCalledWith("EV-001"));
    expect(await screen.findByRole("button", { name: "← 返回列表" })).toBeInTheDocument();
  });

  it("1. 渲染万象标题、正史/野载传统切换、总计与已译统计", async () => {
    render(<XuanShiEvents />);

    // 标题与统计
    expect(await screen.findByRole("heading", { name: "玄学万象" })).toBeInTheDocument();
    expect((await screen.findAllByText("1,666")).length).toBeGreaterThanOrEqual(1); // 正史总数
    expect(screen.getAllByText("1,662").length).toBeGreaterThanOrEqual(1); // 已译白话数
    expect(screen.getByText("二十四史天象与方术")).toBeInTheDocument();

    // 默认传统标签激活
    expect(screen.getAllByText(/正史玄学/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/野载玄学/).length).toBeGreaterThanOrEqual(1);
  });

  it("2. 点击传统标签在正史与野载之间无缝切换，刷新朝代轴与旁注", async () => {
    render(<XuanShiEvents />);

    await screen.findByRole("heading", { name: "玄学万象" });

    // 切换到野载玄学
    const yezaiTab = screen.getAllByText(/野载玄学/)[0];
    fireEvent.click(yezaiTab);

    // 验证调用了 fetchEventsMeta('野载')
    await waitFor(() => {
      expect(dataService.fetchEventsMeta).toHaveBeenCalledWith("野载");
    });

    // 验证旁注变为志怪笔记等
    expect(await screen.findByText("志怪 · 笔记 · 野史 · 道经 · 释藏 · 占书")).toBeInTheDocument();
    expect(screen.getByText("语料分类")).toBeInTheDocument();
    expect(screen.getByText("☲ 志怪笔记 · 4628")).toBeInTheDocument();
  });

  it("3. 朝代游历筛选并展开对应朝代的史书/典籍二级细分芯片", async () => {
    render(<XuanShiEvents />);

    await screen.findByRole("heading", { name: "玄学万象" });

    // 点击 唐 朝代芯片
    const tangChip = await screen.findByText("☉ 唐 · 159");
    fireEvent.click(tangChip);

    // 验证触发带有朝代过滤的 fetchEvents
    await waitFor(() => {
      expect(dataService.fetchEvents).toHaveBeenCalledWith(
        expect.objectContaining({
          tradition: "正史",
          dynasty: "唐",
          page: 1,
        })
      );
    });

    // 验证展开了《舊唐書》与《新唐書》二级细分芯片
    expect(await screen.findByText("史书")).toBeInTheDocument();
    expect(screen.getByText("《舊唐書》· 90")).toBeInTheDocument();
    expect(screen.getByText("《新唐書》· 69")).toBeInTheDocument();

    // 点击《新唐書》进行精准史书下钻
    fireEvent.click(screen.getByText("《新唐書》· 69"));
    await waitFor(() => {
      expect(dataService.fetchEvents).toHaveBeenCalledWith(
        expect.objectContaining({
          tradition: "正史",
          dynasty: "唐",
          history: "新唐書",
          page: 1,
        })
      );
    });
  });

  it("4. 密度切换(密/中/摘)控制摘要展示并持久化至 localStorage", async () => {
    render(<XuanShiEvents />);

    await screen.findByRole("heading", { name: "玄学万象" });

    const btnCompact = screen.getByTitle("密:仅标题与朝代");
    const btnSpacious = screen.getByTitle("摘:白话译文完整展开");

    // 切换到 密
    fireEvent.click(btnCompact);
    expect(localStorage.getItem("xuanshi:density:events")).toBe("compact");
    const list = document.querySelector(".xuanshi-evlist");
    expect(list?.classList.contains("is-compact")).toBe(true);

    // 切换到 摘
    fireEvent.click(btnSpacious);
    expect(localStorage.getItem("xuanshi:density:events")).toBe("spacious");
    expect(list?.classList.contains("is-spacious")).toBe(true);
  });

  it("5. 搜索框检索过滤", async () => {
    render(<XuanShiEvents />);

    await screen.findByRole("heading", { name: "玄学万象" });

    const searchInput = screen.getByPlaceholderText("搜索标题、原文、白话译文、人物、术类…");
    fireEvent.change(searchInput, { target: { value: "李淳风" } });

    const searchBtn = screen.getByRole("button", { name: "搜索" });
    fireEvent.click(searchBtn);

    await waitFor(() => {
      expect(dataService.fetchEvents).toHaveBeenCalledWith(
        expect.objectContaining({
          q: "李淳风",
          page: 1,
        })
      );
    });
  });

  it("6. 点击事件进入详情：渲染原文、白话译文、点睛/秘法钩子卡、事件脉络、版本风险与同朝代/同史书联动", async () => {
    const mockProfileImport = vi.fn();
    render(<XuanShiEvents onImportProfile={mockProfileImport} />);

    await screen.findByText("李淳风测日食应验");

    // 点击事件卡片进入详情
    fireEvent.click(screen.getByText("李淳风测日食应验"));

    // 验证调用 fetchEvent('EV-001')
    await waitFor(() => {
      expect(dataService.fetchEvent).toHaveBeenCalledWith("EV-001");
    });

    // 验证原文与白话
    expect(await screen.findByText("原文")).toBeInTheDocument();
    expect(screen.getByText("太史令李淳风奏：某月日食，太宗以为不食，淳风曰：如不食请死。")).toBeInTheDocument();
    expect(screen.getByText("白话译文")).toBeInTheDocument();

    // 验证点睛与秘法钩子卡
    expect(screen.getByText("点睛")).toBeInTheDocument();
    expect(screen.getByText("推步精奥，丝毫无差。")).toBeInTheDocument();
    expect(screen.getByText("秘法")).toBeInTheDocument();
    expect(screen.getByText("依日躔黄道行度求食甚刻数。")).toBeInTheDocument();

    // 验证事件脉络 (起因 / 过程 / 应验)
    expect(screen.getByText("太宗问天变")).toBeInTheDocument();
    expect(screen.getByText("以麟德历法起算")).toBeInTheDocument();
    expect(screen.getByText("晷影准合无差")).toBeInTheDocument();

    // 验证版本风险折叠
    expect(screen.getByText("版本风险与异文")).toBeInTheDocument();

    // 验证同朝代与同史书相关推荐
    expect(screen.getByText("同朝代 · 唐")).toBeInTheDocument();
    expect(screen.getByText("袁天纲相武后")).toBeInTheDocument();
    expect(screen.getByText("《新唐書》同史")).toBeInTheDocument();
    expect(screen.getByText("一行测子午线")).toBeInTheDocument();

    // 验证右栏施术者与受影响者
    expect(screen.getByText("施术者")).toBeInTheDocument();
    expect(screen.getByText("李淳风")).toBeInTheDocument();
    expect(screen.getByText("求问者 / 受影响者")).toBeInTheDocument();
    expect(screen.getByText("唐太宗")).toBeInTheDocument();

    // 点击面包屑或返回列表
    const backBtn = screen.getByText("← 返回列表");
    fireEvent.click(backBtn);
    expect(screen.queryByText("出处：")).not.toBeInTheDocument();
  });

  it("7. 支持 openEventId 属性初始直通打开事件详情", async () => {
    render(<XuanShiEvents openEventId="EV-001" />);

    await waitFor(() => {
      expect(dataService.fetchEvent).toHaveBeenCalledWith("EV-001");
    });
    expect(await screen.findByText((t) => t.includes("《新唐書》卷三十四·志第二十四·五行"))).toBeInTheDocument();
  });

  it("8. 朝代切换异步加载期间保持旧数据摘要一致，新数据就绪帧再同步切换列表", async () => {
    let resolveTang!: (val: typeof mockEventsList) => void;
    const tangPending = new Promise<typeof mockEventsList>((resolve) => {
      resolveTang = resolve;
    });

    vi.mocked(dataService.fetchEvents).mockImplementation((params) => {
      if (params?.dynasty === "唐") return tangPending;
      return Promise.resolve(mockEventsList);
    });

    render(<XuanShiEvents />);
    await screen.findByText("李淳风测日食应验");

    fireEvent.click(await screen.findByText("☉ 唐 · 159"));

    await waitFor(() => {
      expect(document.querySelector(".xy-motion-dir-stage.is-updating")).not.toBeNull();
    });
    expect(document.querySelector(".xuanshi-evbar")?.textContent).not.toContain("朝代「唐」");

    resolveTang({
      ...mockEventsList,
      items: [mockEventsList.items[0]],
      total: 159,
      pages: 8,
    });

    await waitFor(() => {
      expect(document.querySelector(".xuanshi-evbar")?.textContent).toContain("朝代「唐」");
      expect(document.querySelector(".xuanshi-evbar")?.textContent).toContain("159");
      expect(document.querySelector(".xy-motion-dir-stage.is-updating")).toBeNull();
    });
  });

  it("9. 单行朝代时间轴支持悬停预取、方向键步进，单史书朝代常驻展示专属史书徽标", async () => {
    render(<XuanShiEvents />);
    await screen.findByText("李淳风测日食应验");

    const tangBtn = await screen.findByRole("button", { name: "☉ 唐 · 159" });
    fireEvent.pointerEnter(tangBtn);
    await waitFor(() => {
      expect(dataService.fetchEvents).toHaveBeenCalledWith(
        expect.objectContaining({ tradition: "正史", dynasty: "唐", page: 1 }),
      );
    });

    const railGroup = screen.getByRole("group", { name: "朝代游历" });
    const allBtn = screen.getByRole("button", { name: /全部 · 1,666/ });
    allBtn.focus();
    fireEvent.keyDown(railGroup, { key: "ArrowRight" });
    await waitFor(() => {
      expect(dataService.fetchEvents).toHaveBeenCalledWith(
        expect.objectContaining({ tradition: "正史", dynasty: "先秦两汉", page: 1 }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "☽ 明 · 113" }));
    expect(await screen.findByText("《明史》· 113")).toBeInTheDocument();
    expect(screen.getByText("本朝收录正史")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "☽ 明 · 113" })).toHaveClass("xuanshi-ios-chip", "is-picked");
    expect(document.querySelectorAll(".xuanshi-ios-chip-thumb").length).toBe(0);
    expect(document.querySelectorAll(".xuanshi-ios-seg-thumb").length).toBeGreaterThanOrEqual(1);
  });
});
