import { describe, it, expect, beforeEach, vi } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import fs from "fs/promises";
import path from "path";
import { getFigureDetail } from "../src/xuanshi/dataService";
import { postXuanShi } from "../src/xuanshi/xuanshiBackendEngine";
import XuanShiFigures from "../src/xuanshi/XuanShiFigures";
import * as dataService from "../src/xuanshi/dataService";

/**
 * 人物列传详情「相关玄学事件」与后端同构。
 *
 * 原版依据：astropy/astrostudy/xuanshi/editorial.py figure_related_events() ——
 *   figure_link(event, ORDER BY sort_order LIMIT 60) → translation(event_card) 原文/白话
 *   → public_data.xuanxue_event 元数据（title/history/volume/citation/period/region/evidence/
 *   techniques/operators/targets）。此前随包 figures_full.json 只有名录行，详情恒无相关事件
 *   （原版此块是「参与 N 起 + 事件富卡片」的纵深所在）。
 * 金标（参考树 editorial.sqlite + public_data.sqlite 实算）：fig-suiwendi（隋文帝）49 起，
 * 首起 BS-060《北史》卷六十一。
 */
describe("人物列传相关事件（figure_related_events 同构）", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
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

  it("getFigureDetail 带回后端同构的 related_events（fig-suiwendi 49 起 · 首起 BS-060）", async () => {
    const d: any = await getFigureDetail("fig-suiwendi");
    expect(d).toBeTruthy();
    expect(d.name).toBe("隋文帝");
    const rel = d.related_events;
    expect(Array.isArray(rel)).toBe(true);
    expect(rel.length).toBe(49);
    expect(rel[0].event_id).toBe("BS-060");
    expect(rel[0].title).toBe("杨谊巫覡盈门谶星受命");
    expect(rel[0].history).toBe("北史");
    expect(rel[0].volume).toBe("61");
    expect(String(rel[0].modern_text)).toContain("有人告发杨谊谋反");
    expect(rel[0].operators).toBe("巫覡;杨谊");
    // 字段与后端 figure_related_events 输出同构（volume 而非 volume_no —— 原版卡片读 e.volume_no || e.volume）
    for (const k of [
      "event_id", "title", "history", "volume", "citation", "period", "region",
      "evidence", "techniques", "operators", "targets", "original_text", "modern_text",
    ]) {
      expect(k in rel[0], `缺字段 ${k}`).toBe(true);
    }
  });

  it("postXuanShi('figure') 同样返回 related_events（handleFigure 直通）", async () => {
    const r = await postXuanShi("figure", { slug: "fig-suiwendi" });
    expect(Array.isArray(r.related_events)).toBe(true);
    expect(r.related_events.length).toBe(49);
  });

  it("卡片卷次读「volume_no || volume」：后端形状（volume）也能显示卷号", async () => {
    vi.spyOn(dataService, "fetchFigure").mockResolvedValue({
      id: 1,
      slug: "fig-x",
      name: "测试人物",
      dynasty: "唐",
      biography_md: "",
      related_events: [
        {
          event_id: "X-1",
          tradition: "正史",
          title: "测试事件",
          history: "北史",
          volume: "61",
          period: "唐",
          dynasty: "唐",
          evidence: "高",
          techniques: "占筮",
          operators: "某人",
          targets: "某人",
          original_text: "原文",
          modern_text: "白话",
        },
      ],
    } as any);

    render(<XuanShiFigures openFigureSlug="fig-x" />);
    expect(await screen.findByText("相关玄学事件")).toBeInTheDocument();
    expect(screen.getByText(/卷61/)).toBeInTheDocument();
  });

  it("列传详情渲染「相关玄学事件」区块（真实数据 49 起，首起可见）", async () => {
    render(<XuanShiFigures openFigureSlug="fig-suiwendi" />);
    expect(await screen.findByText("相关玄学事件")).toBeInTheDocument();
    expect(screen.getByText(/共 49 起/)).toBeInTheDocument();
    expect(screen.getAllByText("杨谊巫覡盈门谶星受命").length).toBeGreaterThan(0);
  });
});
