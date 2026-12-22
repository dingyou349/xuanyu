import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import fs from "fs/promises";
import path from "path";
import { readFileSync } from "node:fs";
import * as dataService from "../src/xuanshi/dataService";
import {
  getCoreBundle, convertEventToProfile, convertCelestialToProfile,
  saveBookmark, getBookmarks, removeBookmark, isBookmarked,
  pushSearchHistory, getSearchHistory, clearSearchHistory,
  getCapitalForYear, DYNASTY_CAPITALS, getMapData,
} from "../src/xuanshi/dataService";
import { XuanShiView } from "../src/xuanshi/XuanShiView";
import { fetchFacets } from "../src/xuanshi/xuanshiBackendEngine";
import XuanShiFacetSearch from "../src/xuanshi/XuanShiFacetSearch";
import XuanShiSearch from "../src/xuanshi/XuanShiSearch";
import XuanShiDesk, { pushSearchHistory as pushDeskSearchHistory } from "../src/xuanshi/XuanShiDesk";
import XuanShiStar from "../src/xuanshi/XuanShiStar";
import { listBookmarks, toggleBookmark } from "../src/xuanshi/xuanshiBookmarks";
import XuanShiMap from "../src/xuanshi/XuanShiMap";
import { XuanShiCelestial } from "../src/xuanshi/XuanShiCelestial";

const activeNavTexts = () => Array.from(document.querySelectorAll(".xuanshi-nav-item.is-active")).map((el) => el.textContent);

describe("中国玄学史 (XuanShi) · 核心数据与交互", () => {
  beforeEach(() => { localStorage.clear(); });

  describe("中国玄学史 (XuanShi) · 核心数据与业务逻辑", () => {
    it("应成功加载玄学史核心数据包 (包含宗师、重大事件、天象、朝代与术数)", async () => {
      const bundle = await getCoreBundle();
      expect(bundle).toBeDefined();
      expect(bundle.summary.counts.figures_total).toBeGreaterThan(0);
      expect(bundle.techniques.length).toBeGreaterThan(0);
      expect(bundle.dynasty_terms.length).toBeGreaterThan(0);
      expect(bundle.stories.length).toBeGreaterThan(0);
      expect(bundle.top_figures.length).toBeGreaterThan(0);
      expect(bundle.featured_events.length).toBeGreaterThan(0);
      expect(bundle.featured_celestial.length).toBeGreaterThan(0);
    });

    it("各朝代都城坐标与历史年份推算应精准匹配", () => {
      expect(DYNASTY_CAPITALS["唐"]).toEqual([108.9, 34.27, "长安"]);
      expect(DYNASTY_CAPITALS["北宋"]).toEqual([114.3, 34.8, "开封"]);
      expect(DYNASTY_CAPITALS["明"]).toEqual([116.4, 39.9, "北京"]);
      expect(getCapitalForYear(-500)).toEqual([112.45, 34.62, "洛邑"]);
      expect(getCapitalForYear(700)).toEqual([108.9, 34.27, "长安"]);
      expect(getCapitalForYear(1050)).toEqual([114.3, 34.8, "开封"]);
      expect(getCapitalForYear(1400)).toEqual([116.4, 39.9, "北京"]);
    });

    it("无 modern_date/year 的事件 fail-closed 返回 null（原版不按朝代猜）", () => {
      expect(convertEventToProfile({
        event_id: "SHIJI-CQ-001", tradition: "正史", history: "史記",
        title: "周西伯出猎卜兆遇吕尚", dynasty: "先秦两汉", period: "西周",
      })).toBeNull();
    });

    it("带真实 modern_date 的事件可转换，时区取都城地方平时", () => {
      const profile = convertEventToProfile({
        event_id: "EV-DATED", tradition: "正史", history: "宋史",
        title: "至和元年客星出天关", dynasty: "北宋", period: "至和元年",
        modern_date: "1054-07-04", modern_date_disp: "1054年7月4日",
      } as any);
      expect(profile).not.toBeNull();
      expect(profile!.date).toBe("1054-07-04");
      expect(profile!.zone).toBe("+07:37");
      expect(profile!.notes).toContain("日期依据");
    });

    it("应能将历代天象记录精准转换为 UserProfile", () => {
      const profile = convertCelestialToProfile({
        event_id: "SONG-TW-00001", history: "宋史", date_phrase: "建隆二年十一月癸未",
        dynasty: "北宋", omen: "月犯", modern_date: "0962-01-02", modern_date_disp: "962年1月2日",
      });
      expect(profile).not.toBeNull();
      expect(profile!.name).toContain("建隆二年十一月癸未");
      expect(profile!.date).toBe("0962-01-02");
      expect(profile!.category).toBe("历代天象记录");
      expect(profile!.zone).toBe("+07:37");
    });

    it("无日期的天象 fail-closed：不再默认 1054-07-04", () => {
      expect(convertCelestialToProfile({ event_id: "NO-DATE", omen: "无日期" } as any)).toBeNull();
    });

    it("私藏收藏夹与近探搜索历史增删查清应正常工作", () => {
      expect(getBookmarks()).toEqual([]);
      saveBookmark({ kind: "figure", ref: "shaoyong", title: "邵雍", ts: Date.now() });
      expect(isBookmarked("figure", "shaoyong")).toBe(true);
      expect(getBookmarks().length).toBe(1);
      removeBookmark("figure", "shaoyong");
      expect(isBookmarked("figure", "shaoyong")).toBe(false);
      expect(getBookmarks().length).toBe(0);
      pushSearchHistory({ q: "袁天罡", ts: Date.now() });
      expect(getSearchHistory().length).toBe(1);
      expect(getSearchHistory()[0].q).toBe("袁天罡");
      clearSearchHistory();
      expect(getSearchHistory().length).toBe(0);
    });
  });

  describe("XuanShiView 视图组件交互与渲染", () => {
    it("应正常渲染玄学史主页面与各子馆菜单项", async () => {
      render(<XuanShiView theme="obsidian" />);
      expect(screen.getByText("中国玄学史")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "玄学万象" })).toBeInTheDocument();
      expect(screen.getAllByText("人物列传")[0]).toBeInTheDocument();
      expect(screen.getAllByText("星象大典")[0]).toBeInTheDocument();
      expect(screen.getByText("案头")).toBeInTheDocument();
    });

    it("人物列传可查看历史纪年，不将其导入为本命排盘资料", async () => {
      const onProfileImported = vi.fn();
      const notice = vi.fn();
      render(<XuanShiView theme="obsidian" onProfileImported={onProfileImported} notice={notice} />);
      fireEvent.click(screen.getAllByText("人物列传")[0]);
      expect(await screen.findByRole("heading", { name: "玄学名家" })).toBeInTheDocument();
      fireEvent.click(await screen.findByRole("button", { name: "老子" }));
      expect(await screen.findByRole("heading", { name: "生平纪年" })).toBeInTheDocument();
      expect(screen.getByText("公元前 571")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "按生年排盘" })).not.toBeInTheDocument();
      expect(onProfileImported).not.toHaveBeenCalled();
    });

    it("点击子馆菜单能够无缝切换至秘录故事、词条百科、时间轴和案头", async () => {
      render(<XuanShiView theme="obsidian" />);
      fireEvent.click(screen.getByRole("button", { name: "故事专题" }));
      await waitFor(() => expect(screen.getByText("玄学史话 · 专题")).toBeInTheDocument());
      fireEvent.click(screen.getByText("词条百科"));
      await waitFor(() => expect(screen.getByText("术数 · 朝代 · 天象 词条")).toBeInTheDocument());
      fireEvent.click(screen.getByText("朝代时间轴"));
      await waitFor(() => expect(screen.getByRole("heading", { name: "朝代时间轴" })).toBeInTheDocument());
      fireEvent.click(screen.getByText("案头"));
      await waitFor(() => expect(screen.getByText("私藏 · 检索 · 今日所遇。")).toBeInTheDocument());
    });
  });
});

describe("玄学史多维动态检索与级联缩小范围 (XuanShi Facet Search Dynamic Drill-down)", () => {
  it("1. 后端 fetchFacets 支持单维与多维级联计算，选择东汉后精准缩小范围至 60 条", async () => {
    const initial = await fetchFacets({ tradition: "正史" });
    expect(initial.totals.xuanxue_events).toBe(1666);
    expect(initial.options.dynasty.find((d: any) => d.name === "东汉")?.count).toBe(60);

    const scoped = await fetchFacets({ tradition: "正史", dynasty: ["东汉"] });
    expect(scoped.totals.xuanxue_events).toBe(60);
    expect(scoped.options.history.find((h: any) => h.name === "後漢書")?.count).toBe(60);
    expect(scoped.options.history.find((h: any) => h.name === "史記")?.count).toBe(0);
    expect(scoped.options.history.find((h: any) => h.name === "漢書")?.count).toBe(0);
    expect(scoped.options.evidence.find((e: any) => e.name === "高")?.count).toBe(58);
    expect(scoped.options.evidence.find((e: any) => e.name === "中")?.count).toBe(2);
    expect(scoped.options.evidence.find((e: any) => e.name === "低")?.count).toBe(0);

    const furuiScoped = await fetchFacets({ tradition: "正史", dynasty: ["东汉"], technique: ["符瑞"] });
    expect(furuiScoped.totals.xuanxue_events).toBe(1);
  });

  it("2. XuanShiFacetSearch 组件在点击分类后动态更新匹配数与选项 0 计数 class (is-zero)", async () => {
    const onSearch = vi.fn();
    render(<XuanShiFacetSearch tradition="正史" onSearch={onSearch} />);
    await waitFor(() => expect(document.querySelector(".xuanshi-summary-counts")?.textContent).toContain("1,666"));

    const donghanBtn = screen.getByRole("button", { name: /东汉\s*60/ });
    expect(donghanBtn).toBeInTheDocument();
    expect(donghanBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(donghanBtn);
    expect(donghanBtn).toHaveAttribute("aria-pressed", "true");

    await waitFor(() => expect(document.querySelector(".xuanshi-summary-counts")?.textContent).toContain("60"), { timeout: 2000 });
    expect(screen.getByRole("button", { name: /《後漢書》\s*60/ })).toBeInTheDocument();
    const shijiBtn = screen.getByRole("button", { name: /《史記》\s*0/ });
    expect(shijiBtn).toBeInTheDocument();
    expect(shijiBtn).toHaveClass("is-zero");

    fireEvent.click(screen.getByText("去检索 →"));
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch.mock.calls[0][0].dynasty).toContain("东汉");
  });
});

describe("玄学史 · 子页持久化、深链与统一搜索", () => {
  const STATE_KEY = "horosa.xuanshi.state.v1";

  beforeEach(() => { localStorage.clear(); window.history.replaceState(null, "", "/"); vi.restoreAllMocks(); });
  afterEach(() => { window.history.replaceState(null, "", "/"); vi.restoreAllMocks(); });

  describe("玄学史 · 子页持久化与深链", () => {
    it("切换子页后写入 horosa.xuanshi.state.v1；重新挂载恢复同一子页", async () => {
      const first = render(<XuanShiView theme="obsidian" />);
      const mapNav = Array.from(document.querySelectorAll(".xuanshi-nav-item")).find((el) => el.textContent === "玄学地图") as HTMLElement;
      fireEvent.click(mapNav);
      await waitFor(() => expect(JSON.parse(localStorage.getItem(STATE_KEY) || "{}").subpage).toBe("map"));
      first.unmount();

      render(<XuanShiView theme="obsidian" />);
      await waitFor(() => expect(activeNavTexts()).toContain("玄学地图"));
    });

    it("/xuanshi/timeline 深链直接打开朝代时间轴子页", async () => {
      window.history.replaceState(null, "", "/xuanshi/timeline");
      render(<XuanShiView theme="obsidian" />);
      await waitFor(() => expect(activeNavTexts()).toContain("朝代时间轴"));
    });
  });

  describe("统一搜索 · refs 到达后重跑 + 全分组深链", () => {
    it("故事/术数/朝代/天象词条首屏即出现，点击带 slug 触发 onOpenRef", async () => {
      vi.spyOn(dataService, "fetchEvents").mockResolvedValue({ items: [], total: 0 } as any);
      vi.spyOn(dataService, "fetchCelestial").mockResolvedValue({ events: [], total: 0 } as any);
      vi.spyOn(dataService, "fetchFigures").mockResolvedValue({ items: [], total: 0 } as any);
      vi.spyOn(dataService, "fetchStories").mockResolvedValue([{ slug: "story-xing", title: "星的故事", one_liner: "星象故事" }] as any);
      vi.spyOn(dataService, "fetchTechniques").mockResolvedValue([{ slug: "tech-xing", name: "星占", category: "占卜", one_liner: "星象占卜" }] as any);
      vi.spyOn(dataService, "fetchDynasties").mockResolvedValue([{ slug: "dyn-tang", name: "唐", one_liner: "星象" }] as any);
      vi.spyOn(dataService, "fetchCelestialTerms").mockResolvedValue([{ slug: "term-xing", name: "星变", alt_names: "", one_liner: "星象" }] as any);

      const onOpenRef = vi.fn();
      render(<XuanShiSearch ui={{ search: { q: "星", tradition: "", dynasty: [], technique: [], history: [], evidence: "" } }} onOpenRef={onOpenRef} />);
      await waitFor(() => {
        expect(screen.getByText("故事专题（1）")).toBeInTheDocument();
        expect(screen.getByText("术数词条（1）")).toBeInTheDocument();
        expect(screen.getByText("朝代词条（1）")).toBeInTheDocument();
        expect(screen.getByText("天象词条（1）")).toBeInTheDocument();
      });

      for (const [text, kind, slug] of [
        ["星的故事", "story", "story-xing"],
        ["星占", "technique", "tech-xing"],
        ["唐", "dynasty", "dyn-tang"],
        ["星变", "celestial_term", "term-xing"],
      ] as const) {
        fireEvent.click(screen.getByText(text).closest(".xuanshi-card")!);
        expect(onOpenRef).toHaveBeenLastCalledWith(kind, slug);
      }
    });
  });
});

describe("玄事案头和收藏键盘入口", () => {
  beforeEach(() => { localStorage.clear(); delete (window as any).__xuanyuXuanshiBM; });

  it("收藏星是可聚焦的切换按钮并公开收藏状态", () => {
    render(<XuanShiStar item={{ kind: "figure", ref: "guipu", title: "郭璞" }} />);
    const star = screen.getByRole("button", { name: "收藏到案头" });
    expect(star.tagName).toBe("BUTTON");
    expect(star).toHaveAttribute("aria-pressed", "false");
    star.focus();
    expect(star).toHaveFocus();
    fireEvent.click(star);
    expect(star).toHaveAttribute("aria-pressed", "true");
    expect(listBookmarks()).toHaveLength(1);
  });

  it("案头筛选、收藏与移除可分别操作，移除不会打开详情", async () => {
    toggleBookmark({ kind: "figure", ref: "guipu", title: "郭璞" });
    toggleBookmark({ kind: "story", ref: "story", title: "故事一" });
    pushDeskSearchHistory("检索一");
    const open = vi.fn();
    const history = vi.fn();
    render(<XuanShiDesk onOpen={open} onSearchHistory={history} />);
    const filter = screen.getByRole("button", { name: /人物\s*1/ });
    expect(filter).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(filter);
    expect(filter).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("故事一")).not.toBeInTheDocument();
    const entry = screen.getByRole("button", { name: "郭璞" });
    entry.focus();
    expect(entry).toHaveFocus();
    fireEvent.click(entry);
    expect(open).toHaveBeenCalledWith("figure", "guipu");
    open.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "移除收藏 郭璞" }));
    expect(open).not.toHaveBeenCalled();
    await waitFor(() => expect(listBookmarks()).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: /检索一/ }));
    expect(history).toHaveBeenCalled();
  });
});

describe("展示计数取自真实库（不写死字面量）", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", async (url: string) => {
      const cleanUrl = new URL(url, "http://localhost").pathname.replace(/^\/+/, "");
      try {
        const text = await fs.readFile(path.resolve(process.cwd(), "public", cleanUrl), "utf-8");
        return { ok: true, status: 200, json: async () => JSON.parse(text) } as unknown as Response;
      } catch {
        return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
      }
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("getMapData 返回全量点数 all_total（= 真实库 48），与筛选后的 total 区分", async () => {
    const all = await getMapData();
    expect(all.all_total).toBe(48);
    expect(all.total).toBe(48);
    const tang = await getMapData("唐");
    expect(tang.all_total).toBe(48);
    expect(tang.points.length).toBeLessThanOrEqual(48);
    expect(tang.points.every((p) => (p.count ?? 0) > 0)).toBe(true);
  });

  it("地图副题的城市总数取自完整数据", async () => {
    expect(readFileSync(path.resolve(process.cwd(), "src/xuanshi/XuanShiMap.tsx"), "utf8").includes("48 座城市")).toBe(false);
    render(<XuanShiMap />);
    await waitFor(() => expect(screen.getByText("按朝代查看史料地点 · 48 座城市")).toBeInTheDocument());
  });

  it("星象大典导语「27,196 条天象实录」为派生值（源码无写死字面量）", async () => {
    expect(readFileSync(path.resolve(process.cwd(), "src/xuanshi/XuanShiCelestial.tsx"), "utf8").includes("27,196")).toBe(false);
    render(<XuanShiCelestial />);
    await waitFor(() => expect(screen.getByText(/收录历代正史天文志 27,196 条天象实录/)).toBeInTheDocument(), { timeout: 6000 });
  });
});
