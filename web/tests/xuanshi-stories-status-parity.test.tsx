import { describe, it, expect, beforeEach, vi } from "vitest";
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import fs from "fs/promises";
import path from "path";
import { postXuanShi } from "../src/xuanshi/xuanshiBackendEngine";
import XuanShiStories from "../src/xuanshi/XuanShiStories";

/**
 * 故事专题列表口径 = 原版后端 editorial.list_stories（webxuanshisrv.py stories 端点）：
 *   · status 缺省 'published'（SQL `s.status=?`）—— 原库 30 篇已发布 / 20 篇 draft 不得混入；
 *   · 详情 get_story 不筛 status（slug 直取），并附 sources（story_source ORDER BY sort_order, id）。
 * 金标（参考树 editorial.sqlite 实算）：published=30、draft=20（如 shiji-cq-031「田忌被市卜构陷」）；
 * story 1 频道=灵异秘录、sources[0].citation_label=《史記》卷32，段2。
 */
describe("故事专题与后端 list_stories/get_story 对齐（status 口径 + sources）", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", async (url: string) => {
      const cleanUrl = new URL(url, "http://localhost").pathname.replace(/^\/+/, "");
      const filePath = path.resolve(process.cwd(), "public", cleanUrl);
      try {
        const text = await fs.readFile(filePath, "utf-8");
        return { ok: true, status: 200, json: async () => JSON.parse(text) } as unknown as Response;
      } catch {
        return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
      }
    });
  });

  it("stories 缺省 status='published'：30 篇，全部为已发布", async () => {
    const r = await postXuanShi("stories", {});
    expect(r.total).toBe(30);
    expect(r.items.length).toBe(30);
    for (const s of r.items) {
      expect(s.status, s.slug).toBe("published");
    }
  });

  it("stories 可显式取 draft：20 篇草稿（SQL status 过滤逐值语义）", async () => {
    const r = await postXuanShi("stories", { status: "draft" });
    expect(r.total).toBe(20);
    expect(r.items.some((s: any) => s.slug === "shiji-cq-031")).toBe(true);
  });

  it("story 详情（含草稿 slug 直取）带 channel_name 与 sources[citation_label]", async () => {
    const story = await postXuanShi("story", { slug: "shiji-cq-001" });
    expect(story.channel_name).toBe("灵异秘录");
    expect(story.difficulty).toBe("入门");
    expect(Array.isArray(story.sources)).toBe(true);
    expect(story.sources.length).toBeGreaterThan(0);
    expect(story.sources[0].citation_label).toBe("《史記》卷32，段2");
    const draft = await postXuanShi("story", { slug: "shiji-cq-031" });
    expect(draft.title).toBe("田忌被市卜构陷");
  });

  it("故事页列表只列已发布 30 篇（草稿不入列表）", async () => {
    render(<XuanShiStories />);
    await waitFor(() => {
      expect(screen.getByText("30 篇专题")).toBeInTheDocument();
    });
    expect(screen.queryByText("田忌被市卜构陷")).not.toBeInTheDocument();
    expect(screen.getByText("周西伯出猎卜兆遇吕尚")).toBeInTheDocument();
  });

  it("详情「专题档案」显示频道与出处行（出处按 story_source 实际列 citation_label 渲染）", async () => {
    render(<XuanShiStories openStorySlug="shiji-cq-001" />);
    await waitFor(() => {
      expect(screen.getByText("专题档案")).toBeInTheDocument();
    });
    expect(screen.getByText("频道")).toBeInTheDocument();
    expect(screen.getByText("灵异秘录")).toBeInTheDocument();
    expect(screen.getByText("出处(1)")).toBeInTheDocument();
    expect(screen.getByText("《史記》卷32，段2")).toBeInTheDocument();
  });
});
