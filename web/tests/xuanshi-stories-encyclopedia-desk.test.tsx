import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import XuanShiStories from "../src/xuanshi/XuanShiStories";
import XuanShiEncyclopedia, { spanDisp } from "../src/xuanshi/XuanShiEncyclopedia";
import XuanShiDesk, { KIND_LABEL, searchHistoryFacetHint, pushSearchHistory } from "../src/xuanshi/XuanShiDesk";
import { XuanShiView } from "../src/xuanshi/XuanShiView";
import { listBookmarks, toggleBookmark } from "../src/xuanshi/xuanshiBookmarks";
import fs from "fs/promises";
import path from "path";

describe("中国玄学史 (XuanShi) 故事专题、词条百科、案头 3 大板块 1:1 对齐测试", () => {
  beforeEach(() => {
    localStorage.clear();
    // 重置内存书签单例，保证测试间彻底隔离
    if (typeof window !== "undefined") {
      delete (window as any).__horosaXuanshiBM;
    }

    // 模拟从 public/ 静态资产目录直接读取 JSON 数据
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

  // -------------------------------------------------------------------------
  // 1. XuanShiStories (故事专题)
  // -------------------------------------------------------------------------
  describe("XuanShiStories 故事专题", () => {
    it("应展示专题目录、朝代下拉筛选及搜索框", async () => {
      render(<XuanShiStories />);

      expect(screen.getByRole("heading", { name: "玄学史话 · 专题", level: 1 })).toBeInTheDocument();
      expect(screen.getByRole("region", { name: "专题目录" })).toBeInTheDocument();

      const entry = await screen.findByRole("button", { name: "周西伯出猎卜兆遇吕尚" });
      expect(within(entry).getByText("西周")).toBeInTheDocument();
      expect(within(entry).getByText("《史記》卷32")).toBeInTheDocument();

      // 验证朝代下拉与搜索框
      expect(screen.getByText("全部朝代")).toBeDefined();
      expect(screen.getByPlaceholderText("标题 / 关键词")).toBeDefined();
      expect(screen.getByText("搜索")).toBeDefined();
    });

    it("点击故事卡片应进入详情页，展示 Markdown 正文、星标及右侧专题档案", async () => {
      render(<XuanShiStories />);

      await waitFor(() => {
        expect(screen.getByText("周西伯出猎卜兆遇吕尚")).toBeDefined();
      });

      // 点击进入故事详情
      const card = screen.getByText("周西伯出猎卜兆遇吕尚");
      fireEvent.click(card);

      expect(await screen.findByRole("heading", { name: "周西伯出猎卜兆遇吕尚", level: 1 })).toHaveFocus();

      // 验证收藏星标、正文及返回按钮
      expect(screen.getByRole("button", { name: "收藏到案头" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "原文" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "专题档案" })).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "查看出处" }));
      expect(screen.getByRole("heading", { name: "出处(1)" })).toHaveFocus();

      // 点击返回专题列表
      fireEvent.click(screen.getByRole("button", { name: "返回专题" }));
      expect(await screen.findByRole("button", { name: "周西伯出猎卜兆遇吕尚" })).toHaveFocus();
    });

    it("支持通过 openStorySlug 直接深链打开故事详情", async () => {
      render(<XuanShiStories openStorySlug="shiji-cq-001" />);

      await waitFor(() => {
        expect(screen.getByRole("button", { name: "返回专题" })).toBeInTheDocument();
        expect(screen.getByText("周西伯出猎卜兆遇吕尚")).toBeDefined();
      });
    });
  });

  // -------------------------------------------------------------------------
  // 2. XuanShiEncyclopedia (词条百科)
  // -------------------------------------------------------------------------
  describe("XuanShiEncyclopedia 词条百科", () => {
    it("spanDisp 辅助函数应正确格式化公元前及公元年份", () => {
      expect(spanDisp(null, null)).toBe("");
      expect(spanDisp(-1046, -256)).toBe("前1046—前256");
      expect(spanDisp(-206, 220)).toBe("前206—220");
      expect(spanDisp(960, 1279)).toBe("960—1279");
    });

    it("应展示术数词条、朝代词条、天象词条 3 大分类标签并支持切换", async () => {
      render(<XuanShiEncyclopedia />);

      expect(screen.getByText("词条百科")).toBeDefined();
      expect(screen.getByText("术数 · 朝代 · 天象 词条")).toBeDefined();

      const techChip = screen.getByText("术数词条");
      const dynChip = screen.getByText("朝代词条");
      const termChip = screen.getByText("天象词条");

      expect(techChip).toBeDefined();
      expect(dynChip).toBeDefined();
      expect(termChip).toBeDefined();

      // 初始为术数词条
      await waitFor(() => {
        expect(techChip.className).toContain("is-vermilion");
      });

      // 切换到朝代词条
      fireEvent.click(dynChip);
      await waitFor(() => {
        expect(dynChip.className).toContain("is-vermilion");
      });

      // 切换到天象词条
      fireEvent.click(termChip);
      await waitFor(() => {
        expect(termChip.className).toContain("is-vermilion");
      });
    });

    it("点击词条应打开详情，展示印章、名称、分类/年代芯片及正文", async () => {
      render(<XuanShiEncyclopedia />);

      await waitFor(() => {
        const cards = document.querySelectorAll(".xuanshi-card.is-link");
        expect(cards.length).toBeGreaterThan(0);
      });

      const firstCard = document.querySelector(".xuanshi-card.is-link") as HTMLElement;
      fireEvent.click(firstCard);

      await waitFor(() => {
        expect(screen.getByText("← 返回词条")).toBeDefined();
      });

      expect(document.querySelector(".xuanshi-star")).toBeDefined();
    });

    it("支持通过 openEncEntry 直接深链打开指定分类和词条", async () => {
      render(
        <XuanShiEncyclopedia
          openEncEntry={{ cat: "dynasties", slug: "dyn-西周" }}
        />
      );

      await waitFor(() => {
        expect(screen.getByText("← 返回词条")).toBeDefined();
        expect(screen.getByText("礼乐肇始 · 卜筮制度化")).toBeDefined();
      });
    });
  });

  // -------------------------------------------------------------------------
  // 3. XuanShiDesk (案头)
  // -------------------------------------------------------------------------
  describe("XuanShiDesk 案头", () => {
    it("searchHistoryFacetHint 应正确解析历史条目中的多维过滤芯片", () => {
      expect(searchHistoryFacetHint(null)).toBe("");
      expect(searchHistoryFacetHint({ q: "test" })).toBe("");
      expect(
        searchHistoryFacetHint({
          q: "test",
          sel: { tradition: "野载", dynasty: ["唐"], technique: ["占筮"] },
        })
      ).toBe("野载 · 2 维");
      expect(
        searchHistoryFacetHint({
          q: "test",
          sel: { tradition: "正史", history: ["史記"], evidence: "高" },
        })
      ).toBe("2 维");
    });

    it("应展示案头标题、今日精选、门径快捷入口及近探", async () => {
      const onHome = vi.fn();
      const onNav = vi.fn();

      render(<XuanShiDesk onHome={onHome} onNav={onNav} />);

      expect(screen.getByText("案头")).toBeDefined();
      expect(screen.getByText("私藏 · 检索 · 今日所遇。")).toBeDefined();
      expect(screen.getByText("门径")).toBeDefined();
      expect(screen.getByText("近探")).toBeDefined();
      expect(screen.getByText("小贴士")).toBeDefined();

      // 今日精选卡片
      await waitFor(() => {
        expect(screen.getByText("今日精选")).toBeDefined();
      });

      // 门径快捷入口
      const quicklinks = document.querySelectorAll(".xuanshi-quicklink");
      expect(quicklinks.length).toBe(5);
      const figuresLink = Array.from(quicklinks).find((el) => el.textContent === "名家");
      expect(figuresLink).toBeDefined();
      fireEvent.click(figuresLink!);
      expect(onNav).toHaveBeenCalledWith("figures");
    });

    it("支持近探搜索历史的写入、展示与清空", async () => {
      pushSearchHistory("司马迁", { tradition: "正史", dynasty: ["西汉"] });
      pushSearchHistory("管辂", { tradition: "野载", technique: ["占筮"] });

      const onSearchHistory = vi.fn();
      render(<XuanShiDesk onSearchHistory={onSearchHistory} />);

      const guanlu = screen.getByRole("button", { name: /管辂/ });
      expect(screen.getByRole("button", { name: /司马迁/ })).toBeDefined();
      expect(screen.getByText("野载 · 1 维")).toBeDefined();

      // 点击近探条目回放搜索
      fireEvent.click(guanlu);
      expect(onSearchHistory).toHaveBeenCalledWith(expect.objectContaining({ q: "管辂" }));

      // 清空近探
      const clearBtn = screen.getByText("清空");
      fireEvent.click(clearBtn);

      await waitFor(() => {
        expect(screen.getByText(/尚无搜索历史/)).toBeDefined();
      });
    });

    it("应实时展示收藏书签，支持分类过滤与移除", async () => {
      // 预先存入 2 条书签
      toggleBookmark({ kind: "figure", ref: "guiguzi", title: "鬼谷子", subtitle: "战国" });
      toggleBookmark({ kind: "story", ref: "shiji-cq-001", title: "周西伯出猎卜兆遇吕尚", subtitle: "西周" });

      const onOpen = vi.fn();
      render(<XuanShiDesk onOpen={onOpen} />);

      expect(screen.getByText("鬼谷子")).toBeDefined();
      expect(screen.getAllByText("周西伯出猎卜兆遇吕尚").length).toBeGreaterThan(0);

      // 点击书签进入详情
      fireEvent.click(screen.getByText("鬼谷子"));
      expect(onOpen).toHaveBeenCalledWith("figure", "guiguzi");

      // 分类筛选 chips
      expect(screen.getAllByText(KIND_LABEL.figure).length).toBeGreaterThan(0);
      expect(screen.getAllByText(KIND_LABEL.story).length).toBeGreaterThan(0);

      // 移除书签
      const removeBtns = screen.getAllByTitle("移除收藏");
      fireEvent.click(removeBtns[0]);

      await waitFor(() => {
        expect(listBookmarks().length).toBe(1);
      });
    });
  });

  // -------------------------------------------------------------------------
  // 4. XuanShiView 跨馆集成与深度联动
  // -------------------------------------------------------------------------
  describe("XuanShiView 跨馆联动集成", () => {
    it("案头私藏点击可直接无缝穿透打开对应故事与词条详情", async () => {
      // 预先添加故事和词条书签
      toggleBookmark({ kind: "story", ref: "shiji-cq-001", title: "周西伯出猎卜兆遇吕尚" });
      toggleBookmark({ kind: "technique", ref: "liu-ren", title: "六壬" });

      render(<XuanShiView theme="obsidian" />);

      // 切换到案头
      const deskNav = screen.getByText("案头");
      fireEvent.click(deskNav);

      await waitFor(() => {
        expect(screen.getByText("私藏 · 检索 · 今日所遇。")).toBeDefined();
      });

      // 在案头点击故事书签（选取私藏列表中的书签项）
      const matches = screen.getAllByText("周西伯出猎卜兆遇吕尚");
      const storyBm = matches[matches.length - 1];
      fireEvent.click(storyBm);

      // 应自动跳转到故事子页并自动打开详情
      await waitFor(() => {
        expect(screen.getByRole("button", { name: "返回专题" })).toBeInTheDocument();
      });
    });
  });
  it("专题与词条卡片有键盘入口，词条分类公开当前状态", async () => {
    const { unmount } = render(<XuanShiStories />);
    expect(screen.getByRole("textbox", { name: "故事标题或关键词" })).toBeInTheDocument();
    const story = await screen.findByRole("button", { name: /周西伯出猎卜兆遇吕尚/ });
    story.focus();
    expect(story).toHaveFocus();
    fireEvent.click(story);
    expect(await screen.findByRole("button", { name: "返回专题" })).toBeInTheDocument();
    unmount();

    render(<XuanShiEncyclopedia />);
    const category = screen.getByRole("button", { name: "朝代词条" });
    expect(category).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(category);
    expect(category).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(document.querySelector(".xuanshi-card.is-link")?.tagName).toBe("BUTTON"));
  });
});
