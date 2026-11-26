import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  getCoreBundle,
  getAllFigures,
  getAllEvents,
  getAllCelestial,
  convertEventToProfile,
  convertCelestialToProfile,
  saveBookmark,
  getBookmarks,
  removeBookmark,
  isBookmarked,
  pushSearchHistory,
  getSearchHistory,
  clearSearchHistory,
  getCapitalForYear,
  DYNASTY_CAPITALS,
} from "../src/xuanshi/dataService";
import { XuanShiView } from "../src/xuanshi/XuanShiView";

describe("中国玄学史 (XuanShi) · 核心数据与业务逻辑", () => {
  beforeEach(() => {
    localStorage.clear();
  });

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

    // 年份推算都城
    expect(getCapitalForYear(-500)).toEqual([112.45, 34.62, "洛邑"]);
    expect(getCapitalForYear(700)).toEqual([108.9, 34.27, "长安"]);
    expect(getCapitalForYear(1050)).toEqual([114.3, 34.8, "开封"]);
    expect(getCapitalForYear(1400)).toEqual([116.4, 39.9, "北京"]);
  });

  it("无 modern_date/year 的事件 fail-closed 返回 null（原版不按朝代猜）", () => {
    const event = {
      event_id: "SHIJI-CQ-001",
      tradition: "正史",
      history: "史記",
      title: "周西伯出猎卜兆遇吕尚",
      dynasty: "先秦两汉",
      period: "西周",
    };
    expect(convertEventToProfile(event)).toBeNull();
  });

  it("带真实 modern_date 的事件可转换，时区取都城地方平时", () => {
    const event = {
      event_id: "EV-DATED",
      tradition: "正史",
      history: "宋史",
      title: "至和元年客星出天关",
      dynasty: "北宋",
      period: "至和元年",
      modern_date: "1054-07-04",
      modern_date_disp: "1054年7月4日",
    };
    const profile = convertEventToProfile(event);
    expect(profile).not.toBeNull();
    expect(profile!.date).toBe("1054-07-04");
    expect(profile!.zone).toBe("+07:37"); // 开封 114.3E 地方平时
    expect(profile!.notes).toContain("日期依据");
  });

  it("应能将历代天象记录精准转换为 UserProfile", () => {
    const celestial = {
      event_id: "SONG-TW-00001",
      history: "宋史",
      date_phrase: "建隆二年十一月癸未",
      dynasty: "北宋",
      omen: "月犯",
      modern_date: "0962-01-02",
      modern_date_disp: "962年1月2日",
    };
    const profile = convertCelestialToProfile(celestial);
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

    // 搜索历史
    pushSearchHistory({ q: "袁天罡", ts: Date.now() });
    expect(getSearchHistory().length).toBe(1);
    expect(getSearchHistory()[0].q).toBe("袁天罡");

    clearSearchHistory();
    expect(getSearchHistory().length).toBe(0);
  });
});

describe("XuanShiView 视图组件交互与渲染", () => {
  beforeEach(() => {
    localStorage.clear();
  });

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

    render(
      <XuanShiView
        theme="obsidian"
        onProfileImported={onProfileImported}
        notice={notice}
      />
    );

    // 切换到人物列传
    const figureNavItem = screen.getAllByText("人物列传")[0];
    fireEvent.click(figureNavItem);

    expect(await screen.findByRole("heading", { name: "玄学名家" })).toBeInTheDocument();

    fireEvent.click(await screen.findByRole("button", { name: "老子" }));
    expect(await screen.findByRole("heading", { name: "生平纪年" })).toBeInTheDocument();
    expect(screen.getByText("公元前 571")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "按生年排盘" })).not.toBeInTheDocument();
    expect(onProfileImported).not.toHaveBeenCalled();
  });

  it("点击子馆菜单能够无缝切换至秘录故事、词条百科、时间轴和案头", async () => {
    render(<XuanShiView theme="obsidian" />);

    // 切换到秘录故事
    fireEvent.click(screen.getByRole("button", { name: "故事专题" }));
    await waitFor(() => {
      expect(screen.getByText("玄学史话 · 专题")).toBeInTheDocument();
    });

    // 切换到词条百科
    fireEvent.click(screen.getByText("词条百科"));
    await waitFor(() => {
      expect(screen.getByText("术数 · 朝代 · 天象 词条")).toBeInTheDocument();
    });

    // 切换到朝代时间轴
    fireEvent.click(screen.getByText("朝代时间轴"));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "朝代时间轴" })).toBeInTheDocument();
    });

    // 切换到案头
    fireEvent.click(screen.getByText("案头"));
    await waitFor(() => {
      expect(screen.getByText("私藏 · 检索 · 今日所遇。")).toBeInTheDocument();
    });
  });
});
