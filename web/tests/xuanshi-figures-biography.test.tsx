import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import XuanShiFigures from "../src/xuanshi/XuanShiFigures";
import * as dataService from "../src/xuanshi/dataService";

const mockFigureDetail: dataService.FigureItem = {
  id: 3,
  slug: "fig-guopu",
  name: "郭璞",
  pinyin: "guopu",
  alt_names: "字景纯",
  dynasty: "东晋",
  birth_year: 276,
  death_year: 324,
  one_liner: "西晋末东晋初术数大家；《葬经》《尔雅注》并行；为王敦所杀",
  biography_html: `
    <h2>生平简介</h2>
    <p>郭璞，字景纯，河东闻喜人。东晋著名学者、方技大师。</p>
    <h2>主要著作</h2>
    <ul>
      <li>《葬书》</li>
      <li>《玉照定真经》</li>
    </ul>
  `,
  cover_icon: "🜨",
  status: "published",
  has_bio: true,
  related_events: [
    {
      event_id: "JINSHU-GUOPU-001",
      tradition: "正史",
      history: "晉書",
      volume_no: "72",
      citation: "《晉書》卷七十二，段15",
      title: "郭璞预言王敦兵败必祸及自身",
      period: "东晋太宁初",
      dynasty: "两晋",
      operators: "郭璞",
      consultants: "王敦",
      targets: "王敦叛军",
      techniques: "占筮;风水;易象",
      trigger: "王敦将起兵问卦于郭璞",
      procedure: "郭璞筮得凶兆，直言其无成且自身有大难",
      outcome: "王敦大怒杀郭璞，后果兵败身死",
      evidence: "高",
      original_text: "敦将举兵，使璞筮之。璞曰：『无成。』敦疑其助朝廷，又问：『卿寿几何？』曰：『命尽今日日中。』敦怒，遂杀之。",
      modern_text: "王敦将要起兵作乱，命郭璞占筮吉凶。郭璞直言不会成功。王敦大怒，遂于当日杀害郭璞。王敦后公然兵败伏诛。",
    },
    {
      event_id: "SONGSHI-GUOPU-002",
      tradition: "正史",
      history: "宋史",
      volume_no: "206",
      citation: "《宋史》卷二百零六，段132",
      title: "宋史艺文志著录郭璞葬书与三命",
      period: "宋代书目",
      dynasty: "宋",
      operators: "郭璞",
      targets: "后世术家",
      techniques: "葬书;堪舆",
      trigger: "宋代秘阁藏书著录",
      procedure: "著录郭璞《葬书》《三命通照神白经》",
      outcome: "确立郭璞风水葬书鼻祖地位",
      evidence: "高",
      original_text: "郭璞《葬书》一卷、《三命通照神白经》三卷。",
      modern_text: "宋代艺文志将郭璞葬书列为地理五行之宗。",
    },
  ],
  stories: [
    { slug: "story-guopu-01", title: "郭璞点穴葬母知江水不涸" },
  ],
};

const mockFiguresList = [
  {
    id: 3,
    slug: "fig-guopu",
    name: "郭璞",
    pinyin: "guopu",
    alt_names: "字景纯",
    dynasty: "东晋",
    birth_year: 276,
    death_year: 324,
    one_liner: "西晋末东晋初术数大家；《葬经》《尔雅注》并行",
    status: "published",
  },
  {
    id: 5,
    slug: "fig-guanlu",
    name: "管辂",
    pinyin: "guanlu",
    alt_names: "字公明",
    dynasty: "三国",
    birth_year: 209,
    death_year: 256,
    one_liner: "三国神卜；以《周易》、风角、占星见称",
    status: "published",
  },
];

describe("XuanShiFigures (人物列传 1:1 星阙端还原)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(dataService, "fetchFigures").mockResolvedValue({
      items: mockFiguresList,
      total: 2,
      dynasties: [["东晋", 1], ["三国", 1]],
    });
    vi.spyOn(dataService, "fetchFigure").mockResolvedValue(mockFigureDetail);
  });

  it("1. 人物名录展示朝代和生卒纪年，仅有生年时不提供人物排盘", async () => {
    render(<XuanShiFigures onImportProfile={vi.fn()} />);

    expect(await screen.findByRole("heading", { name: "玄学名家" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "人物名录" })).toBeInTheDocument();
    expect(screen.getByText("位人物", { exact: false })).toBeInTheDocument();

    // 检查人物卡片
    expect(screen.getAllByText("郭璞").length).toBeGreaterThan(0);
    expect(screen.getAllByText("管辂").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/东晋/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/三国/).length).toBeGreaterThan(0);
    expect(screen.getByText("276—324")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "人物名录" })).queryAllByRole("button", { name: /排盘/ })).toHaveLength(0);
  });

  it("2. 点击人物卡片加载并展示完整列传资料 (HTML正文、相关玄学事件四要素及史书双语对译)", async () => {
    render(<XuanShiFigures />);

    fireEvent.click(await screen.findByRole("button", { name: "郭璞" }));

    // 等待详情加载完成
    expect(await screen.findByText("生平简介")).toBeInTheDocument();
    expect(screen.getByText(/郭璞，字景纯，河东闻喜人/)).toBeInTheDocument();
    expect(screen.getByText("《葬书》")).toBeInTheDocument();

    // 相关玄学事件部分
    expect(screen.getByText("相关玄学事件")).toBeInTheDocument();
    expect(screen.getByText("共 2 起")).toBeInTheDocument();
    expect((await screen.findAllByText("郭璞预言王敦兵败必祸及自身")).length).toBeGreaterThan(0);

    // 四要素检查
    expect(screen.getByText("王敦将起兵问卦于郭璞")).toBeInTheDocument();
    expect(screen.getByText("王敦大怒杀郭璞，后果兵败身死")).toBeInTheDocument();

    // 双语对译检查
    expect(screen.getAllByText("史书原文").length).toBeGreaterThan(0);
    expect(screen.getByText(/敦将举兵，使璞筮之/)).toBeInTheDocument();
    expect(screen.getAllByText("白话译文").length).toBeGreaterThan(0);
    expect(screen.getByText(/王敦将要起兵作乱，命郭璞占筮吉凶/)).toBeInTheDocument();

    // 出处
    expect(screen.getByText(/出处：.*晉書/)).toBeInTheDocument();
  });

  it("3. 右侧栏展示纪年与关联资料，仅有生年时不提供人物排盘", async () => {
    render(<XuanShiFigures openFigureSlug="fig-guopu" onImportProfile={vi.fn()} />);

    // 等待详情加载
    expect((await screen.findAllByText("郭璞预言王敦兵败必祸及自身")).length).toBeGreaterThan(0);

    // 右栏事件目录
    expect(screen.getByText("相关事件目录 (2)")).toBeInTheDocument();

    // 相关故事
    expect(screen.getByText("相关故事 (1)")).toBeInTheDocument();
    expect(screen.getByText("郭璞点穴葬母知江水不涸")).toBeInTheDocument();

    // 主要术数客户端聚合 (从事件 techniques 聚合)
    expect(screen.getByText("主要术数")).toBeInTheDocument();
    expect(screen.getAllByText(/占筮/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/风水/).length).toBeGreaterThan(0);

    expect(within(screen.getByRole("complementary", { name: "人物资料" })).queryByRole("button", { name: /排盘/ })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "生平纪年" })).toBeInTheDocument();
    expect(screen.getByText(/公元 276/)).toBeInTheDocument();
  });

  it("4. 支持从知识图谱/私藏传入 openFigureSlug 自动直接打开宗师详情，并支持返回列传", async () => {
    render(<XuanShiFigures openFigureSlug="fig-guopu" />);

    expect(await screen.findByText("生平简介")).toBeInTheDocument();
    expect(screen.getAllByText("郭璞").length).toBeGreaterThan(0);

    // 点击返回列传
    const backBtn = screen.getByRole("button", { name: "返回列传" });
    fireEvent.click(backBtn);

    // 应该回到列表视图
    expect(await screen.findByRole("heading", { name: "玄学名家" })).toBeInTheDocument();
    expect(screen.getAllByText("管辂").length).toBeGreaterThan(0);
  });

  it("5. 搜索功能联动：输入关键词按回车或点搜索触发重新拉取", async () => {
    const fetchSpy = vi.spyOn(dataService, "fetchFigures");
    render(<XuanShiFigures />);

    const searchInput = screen.getByRole("textbox", { name: "搜索人物" });
    fireEvent.change(searchInput, { target: { value: "李淳风" } });

    const searchBtn = screen.getByRole("button", { name: "搜索" });
    fireEvent.click(searchBtn);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          q: "李淳风",
        })
      );
    });
  });

  it("6. 人物名录与朝代标签严格对齐星阙端排序：生年由古至今升序，无生年垫底，朝代按宏历史时序排列", async () => {
    // 模拟包含公元前先哲、汉唐宗师及未知生年人物
    const mockSortedFigures: dataService.FigureItem[] = [
      { id: 10, slug: "fig-laozi", name: "老子", dynasty: "春秋", birth_year: -571, status: "published" },
      { id: 20, slug: "fig-kongzi", name: "孔子", dynasty: "春秋", birth_year: -551, status: "published" },
      { id: 30, slug: "fig-guanlu", name: "管辂", dynasty: "三国", birth_year: 209, status: "published" },
      { id: 40, slug: "fig-unknown", name: "古代隐士", dynasty: "汉代", birth_year: null, status: "published" },
    ];
    vi.spyOn(dataService, "fetchFigures").mockResolvedValue({
      items: mockSortedFigures,
      total: 4,
      dynasties: [["春秋", 2], ["汉代", 1], ["三国", 1]],
    });

    render(<XuanShiFigures />);

    // 确认人物姓名渲染
    await screen.findByRole("button", { name: "老子" });
    const names = within(screen.getByRole("region", { name: "人物名录" }))
      .getAllByRole("button").map(button => button.getAttribute("aria-label"));
    
    // 老子 (-571) 应排在 孔子 (-551) 之前，孔子排在 管辂 (209) 之前，无生年人物排在最后
    const idxLaozi = names.indexOf("老子");
    const idxKongzi = names.indexOf("孔子");
    const idxGuanlu = names.indexOf("管辂");
    const idxUnknown = names.indexOf("古代隐士");

    expect(idxLaozi).toBeGreaterThanOrEqual(0);
    expect(idxKongzi).toBeGreaterThan(idxLaozi);
    expect(idxGuanlu).toBeGreaterThan(idxKongzi);
    expect(idxUnknown).toBeGreaterThan(idxGuanlu);
  });

  it("7. 纯 Markdown 格式列传 (biography_md) 能够被正确解析为 HTML 且零裸露语法标记", async () => {
    const mockDongfangshuo: dataService.FigureItem = {
      id: 99,
      slug: "fig-dongfangshuo",
      name: "东方朔",
      pinyin: "dongfangshuo",
      alt_names: "字曼倩",
      dynasty: "西汉",
      birth_year: -154,
      death_year: -93,
      one_liner: "西汉武帝朝奇才；以射覆、隐语见称",
      biography_md: `**朝代**：西汉\n**生卒**：-154—-93\n**别名 / 字号**：字曼倩\n\n## 生平\n\n东方朔（字曼倩）汉武帝朝著名滑稽人物。\n\n## 主要事迹\n\n## 著作\n\n- 《东方朔集》（多托名）`,
      cover_icon: "东",
      status: "published",
      has_bio: true,
      related_events: [],
    };
    vi.spyOn(dataService, "fetchFigure").mockResolvedValue(mockDongfangshuo);

    render(<XuanShiFigures openFigureSlug="fig-dongfangshuo" />);

    // 验证生平与著作渲染为实际 HTML 标题与列表
    expect(await screen.findByRole("heading", { name: "生平" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "著作" })).toBeInTheDocument();
    expect(screen.getByText("《东方朔集》（多托名）")).toBeInTheDocument();
    expect(screen.getAllByText("前154—前93").length).toBeGreaterThanOrEqual(1);

    // 确认空悬标题「主要事迹」已被清洗剔除，页面不露破绽
    expect(screen.queryByRole("heading", { name: "主要事迹" })).not.toBeInTheDocument();

    // 确认界面中没有残留的未经转义的 Markdown 语法符
    const prose = document.querySelector(".xuanshi-prose");
    expect(prose).not.toBeNull();
    expect(prose?.textContent).not.toContain("##");
    expect(prose?.textContent).not.toContain("**朝代**");
  });
  it("朝代筛选与人物卡片向键盘暴露状态和详情入口", async () => {
    render(<XuanShiFigures onImportProfile={vi.fn()} />);
    expect(screen.getByRole("textbox", { name: "搜索人物" })).toBeInTheDocument();
    await screen.findByRole("button", { name: "郭璞" });
    const dynastyGroup = screen.getByRole("group", { name: "人物朝代" });
    const dongjinBtn = within(dynastyGroup).getByRole("button", { name: /东晋/ });
    fireEvent.click(dongjinBtn);
    await waitFor(() => expect(dataService.fetchFigures).toHaveBeenLastCalledWith(expect.objectContaining({ dynasty: "东晋" })));
    expect(dongjinBtn).toHaveAttribute("aria-pressed", "true");
    const entry = await screen.findByRole("button", { name: "郭璞" });
    entry.focus();
    expect(entry).toHaveFocus();
    fireEvent.click(entry);
    expect(await screen.findByRole("heading", { name: "郭璞", level: 1 })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "纪年资料" }));
    expect(screen.getByRole("heading", { name: "生平纪年" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "事件目录 · 2" }));
    expect(screen.getByRole("heading", { name: "相关事件目录 (2)" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "郭璞预言王敦兵败必祸及自身" }));
    expect(screen.getByRole("heading", { name: "郭璞预言王敦兵败必祸及自身" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "返回列传" }));
    expect(await screen.findByRole("button", { name: "郭璞" })).toHaveFocus();
    expect(within(screen.getByRole("group", { name: "人物朝代" })).getByRole("button", { name: /东晋/ })).toHaveAttribute("aria-pressed", "true");
  });
});
