import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";
import { XuanShiView, SUBPAGES } from "../src/xuanshi/XuanShiView";
import {
  getCoreBundle,
  getAllFigures,
  getAllEvents,
  getAllCelestial,
  getMapData,
  getPersonsGraph,
  getTimelineData,
  getDecadeOmensData,
  getFacetsData,
} from "../src/xuanshi/dataService";
import fs from "fs/promises";
import path from "path";

describe("中国玄学史 (XuanShi) 12 大子馆与全部功能对齐测试", () => {
  beforeEach(() => {
    localStorage.clear();
    // 模拟从 public/ 静态资产目录直接读取 JSON 数据，对齐真实浏览器中 fetch 表现
    vi.stubGlobal("fetch", async (url: string) => {
      const cleanUrl = new URL(url, "http://localhost").pathname.replace(/^\/+/, "");
      const filePath = path.resolve(process.cwd(), "public", cleanUrl);
      try {
        const text = await fs.readFile(filePath, "utf-8");
        return {
          ok: true,
          status: 200,
          json: async () => JSON.parse(text),
        } as unknown as Response;
      } catch {
        return {
          ok: false,
          status: 404,
          json: async () => ({}),
        } as unknown as Response;
      }
    });
  });

  it("数据服务层应能正常加载地图、人物网络、时间轴、年代天象与多维分面数据", async () => {
    // 1. 地图点数据 (48 个历史坐标)
    const mapData = await getMapData();
    expect(mapData.points.length).toBeGreaterThanOrEqual(10);
    const luoyang = mapData.points.find((p) => p.modern === "洛阳" || (p.ancient_names && p.ancient_names.includes("洛阳")));
    expect(luoyang).toBeDefined();

    // 2. 人物关系网络图谱数据 (108 位先贤)
    const graphData = await getPersonsGraph(2, 50);
    expect(graphData.nodes.length).toBeGreaterThan(0);
    expect(graphData.edges.length).toBeGreaterThan(0);

    // 3. 时间轴宏观分期与术数分布 (22 个大朝代，1:1 对齐星阙端)
    const timeline = await getTimelineData();
    expect(timeline.series.length).toBe(22);
    expect(timeline.top_techs.length).toBeGreaterThanOrEqual(5);

    // 4. 天象年代序列
    const decadeOmens = await getDecadeOmensData();
    expect(decadeOmens.decades.length).toBeGreaterThan(0);

    // 5. 多维检索 Facets
    const facets = await getFacetsData();
    expect(facets.totals.xuanxue_events).toBeGreaterThan(1000);
    expect(facets.options.dynasty.length).toBeGreaterThan(0);
  });

  it("应包含与星阙完全一致的 12 个子馆定义", () => {
    const expectedKeys = [
      "overview",
      "events",
      "celestial",
      "micro",
      "figures",
      "map",
      "persons",
      "stories",
      "timeline",
      "encyclopedia",
      "search",
      "desk",
    ];
    const subpageKeys = SUBPAGES.map((s) => s.key);
    expect(subpageKeys).toEqual(expectedKeys);
  });

  it("主界面侧边栏应展示全部 12 个子馆导航按钮，并支持点击切换", async () => {
    render(<XuanShiView theme="obsidian" />);

    // 验证侧边栏中 12 个子馆全部存在
    for (const sub of SUBPAGES) {
      const navItem = screen.getAllByText(sub.label);
      expect(navItem.length).toBeGreaterThan(0);
    }
  });

  it("手机可直接选择任意子馆，并从新内容顶部开始阅读", async () => {
    const prevMatchMedia = window.matchMedia;
    vi.stubGlobal("matchMedia", vi.fn((query: string) => ({
      matches: query === "(max-width: 767px)", media: query,
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    })));
    try {
      const { container } = render(<XuanShiView theme="obsidian" />);
      expect(screen.getByRole("tab", { name: "总览" })).toHaveAttribute("aria-selected", "true");
      const stage = container.querySelector<HTMLElement>(".xuanshi-stage")!;
      stage.scrollTop = 300;
      fireEvent.click(screen.getByTestId("xuanshi-mobile-all-subpages-btn"));
      fireEvent.click(screen.getByRole("button", { name: "玄学地图" }));
      expect(screen.getByRole("tab", { name: "玄学地图" })).toHaveAttribute("aria-selected", "true");
      expect(stage.scrollTop).toBe(0);
      await waitFor(() => expect(screen.getByText("按朝代查看史料地点 · 48 座城市")).toBeInTheDocument());
    } finally {
      vi.stubGlobal("matchMedia", prevMatchMedia);
    }
  });

  it("总览页 (overview) 应展示 Hero、多维检索面板、预设模板、甄选与工具卡片", async () => {
    render(<XuanShiView theme="obsidian" />);

    // 验证 Hero
    expect(screen.getByText("中国玄学史")).toBeInTheDocument();
    expect(screen.getByText("卜筮 · 占梦 · 相术 · 道术 · 风水 · 天象")).toBeInTheDocument();

    // 验证多维检索面板与预设标签
    expect(screen.getByText("多维检索大典")).toBeInTheDocument();
    expect(screen.getByText(/袁天纲/)).toBeInTheDocument();
    expect(screen.getByText(/扶乩/)).toBeInTheDocument();
    expect(screen.getByText(/唐 × 星占/)).toBeInTheDocument();

    // 验证图谱工具卡
    expect(screen.getAllByText("玄学地图").length).toBeGreaterThan(0);
    expect(screen.getAllByText("人物关系").length).toBeGreaterThan(0);
  });

  it("玄学地图 (map) 子馆应渲染 SVG 地图、48 座古都地脉针脚与城市活跃榜", async () => {
    render(<XuanShiView theme="obsidian" />);

    // 点击切换到玄学地图
    const mapNav = screen.getAllByText("玄学地图")[0];
    fireEvent.click(mapNav);

    await waitFor(() => {
      expect(screen.getByText("按朝代查看史料地点 · 48 座城市")).toBeInTheDocument();
      expect(screen.getByText("城市活跃榜")).toBeInTheDocument();
    });

    // 验证城市活跃榜包含西安/洛阳等主要古都
    expect(screen.getAllByText("西安").length).toBeGreaterThan(0);
    expect(screen.getAllByText("洛阳").length).toBeGreaterThan(0);
  });

  it("人物关系 (persons) 子馆应渲染人物拓扑共现网络与权重阈值调节滑块", async () => {
    render(<XuanShiView theme="obsidian" />);

    // 点击切换到人物关系
    const personsNav = screen.getAllByText("人物关系")[0];
    fireEvent.click(personsNav);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "人物关系图谱" })).toBeInTheDocument();
      expect(screen.getByRole("img", { name: "人物共现关系图" }).querySelector(".xuanshi-person-node")).not.toBeNull();
      expect(screen.getByRole("slider", { name: "共现权重阈值" })).toBeInTheDocument();
      expect(screen.getByRole("region", { name: "人物索引" })).toBeInTheDocument();
    });
  });

  it("星象大典 (celestial) 子馆应渲染 朝代 × 天象类 矩阵热力图与年代密度柱状图", async () => {
    render(<XuanShiView theme="obsidian" />);

    // 点击切换到星象大典
    const celestialNav = screen.getAllByText("星象大典")[0];
    fireEvent.click(celestialNav);

    fireEvent.click(await screen.findByRole("tab", { name: "分布图表" }));
    await waitFor(() => {
      expect(screen.getByText(/收录历代正史天文志 27,196 条天象实录/)).toBeInTheDocument();
      expect(screen.getByText(/朝代 × 天象类 热图矩阵/)).toBeInTheDocument();
    }, { timeout: 6000 });
  });

  it("朝代时间轴 (timeline) 子馆应渲染公历编年横向时间轴带与宏观朝代色条", async () => {
    render(<XuanShiView theme="obsidian" />);

    // 点击切换到朝代时间轴
    const timelineNav = screen.getAllByText("朝代时间轴")[0];
    fireEvent.click(timelineNav);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "朝代时间轴" })).toBeInTheDocument();
      expect(screen.getByText(/条已归入/)).toBeInTheDocument();
      expect(screen.getAllByText("唐").length).toBeGreaterThan(0);
      expect(screen.getAllByText("西汉").length).toBeGreaterThan(0);
    });
  });

  it("天象微年表 (micro) 子馆应渲染微观时序年表与年代密度图", async () => {
    render(<XuanShiView theme="obsidian" />);

    // 点击切换到天象微年表
    const microNav = screen.getAllByText("天象微年表")[0];
    fireEvent.click(microNav);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "天象微年表" })).toBeInTheDocument();
      expect(screen.getByText(/来自星象大典公开事件库/)).toBeInTheDocument();
      expect(screen.getByText(/十年期事件密度/)).toBeInTheDocument();
    });
  });

  it("词条百科 (encyclopedia) 子馆支持在术数、朝代、天象词条间自由切换", async () => {
    render(<XuanShiView theme="obsidian" />);

    // 点击切换到词条百科
    const encNav = screen.getAllByText("词条百科")[0];
    fireEvent.click(encNav);

    await waitFor(() => {
      expect(screen.getByText("术数 · 朝代 · 天象 词条")).toBeInTheDocument();
      expect(screen.getByText(/术数词条/)).toBeInTheDocument();
      expect(screen.getByText(/朝代词条/)).toBeInTheDocument();
      expect(screen.getByText(/天象词条/)).toBeInTheDocument();
    });

    // 切换到朝代词条
    fireEvent.click(screen.getByText(/朝代词条/));
    await waitFor(() => {
      expect(screen.getAllByText("西周").length).toBeGreaterThan(0);
    });
  });

  it("案头 (desk) 子馆应提供今日精选、私藏过滤与门径快速跳转", async () => {
    render(<XuanShiView theme="obsidian" />);

    // 点击切换到案头
    const deskNav = screen.getAllByText("案头")[0];
    fireEvent.click(deskNav);

    await waitFor(() => {
      expect(screen.getByText("私藏 · 检索 · 今日所遇。")).toBeInTheDocument();
      expect(screen.getByText("今日精选")).toBeInTheDocument();
      expect(screen.getByText("门径")).toBeInTheDocument();
    });
  });

  it("玄学事件无 modern_date/year：不渲染排盘按钮，显式「未取数」且不回调", async () => {
    const onProfileImported = vi.fn();
    const { container } = render(<XuanShiView theme="obsidian" onProfileImported={onProfileImported} />);

    fireEvent.click(screen.getByRole("button", { name: "玄学万象" }));
    await waitFor(() => {
      expect(screen.getByText(/正史与野载典籍玄学实录/)).toBeInTheDocument();
    });

    // 列表不重复技术提示；打开无日期的事件后才说明不能排盘。
    await waitFor(() => expect(container.querySelectorAll(".xuanshi-evrow").length).toBeGreaterThan(0));
    expect(screen.queryByText(/缺少可用于排盘的日期/)).not.toBeInTheDocument();
    expect(screen.queryAllByRole("button", { name: /以此事件排盘/i })).toHaveLength(0);
    fireEvent.click(container.querySelector(".xuanshi-evrow")!);
    expect(await screen.findByText("这条事件缺少可用于排盘的日期。")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /排此时/ })).not.toBeInTheDocument();
    expect(onProfileImported).not.toHaveBeenCalled();
  });
});
