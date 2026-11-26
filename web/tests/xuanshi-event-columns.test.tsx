import { beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as dataService from "../src/xuanshi/dataService";
import XuanShiEvents from "../src/xuanshi/XuanShiEvents";

/**
 * 玄学史事件主数据「缺列」修复验收：
 * 原版 public_data.sqlite 的 xuanxue_event 有 corpus/genre/version_risk/reliability_note/
 * cross_ref/paragraph_no 六列，而随包 all_events.json 只导出了子集 → 前端 XuanShiEvents
 * 明明实现了「史源」「版本风险与异文」「互见」三块展示，却永远无数据可显示。
 *
 * 现由 scripts/merge-xuanshi-event-columns.py 从原库按 event_id 合并补齐（保留既有扩展字段）。
 */
const dataRoot = path.resolve(process.cwd(), "public/data/xuanshi");
const events: any[] = JSON.parse(readFileSync(path.join(dataRoot, "all_events.json"), "utf8"));
const core: any = JSON.parse(readFileSync(path.join(dataRoot, "xuanshi_core.json"), "utf8"));

const nonEmpty = (v: any) => v !== undefined && v !== null && String(v).trim() !== "";

describe("玄学史事件主数据（六列补齐）", () => {
  it("全部事件都带 corpus/genre（原库全量非空）", () => {
    expect(events.length).toBe(7921);
    expect(events.every((e) => nonEmpty(e.corpus))).toBe(true);
    expect(events.every((e) => nonEmpty(e.genre))).toBe(true);
  });

  it("野载事件的史源（reliability_note）全量在包", () => {
    const yezai = events.filter((e) => e.tradition === "野载");
    expect(yezai.length).toBe(6255);
    expect(yezai.every((e) => nonEmpty(e.reliability_note))).toBe(true);
    // 正史事件不带史源注
    expect(events.filter((e) => e.tradition === "正史" && nonEmpty(e.reliability_note)).length).toBe(0);
  });

  it("互见 44 例与版本风险 2 例按原库对齐", () => {
    expect(events.filter((e) => nonEmpty(e.cross_ref)).length).toBe(44);
    expect(events.filter((e) => nonEmpty(e.version_risk)).length).toBe(2);
    expect(events.filter((e) => e.paragraph_no !== null && e.paragraph_no !== undefined).length).toBe(6966);
  });

  it("核心包 featured_events 同步补齐（详情页与精选卡同源）", () => {
    const featured = core.featured_events || [];
    expect(featured.length).toBeGreaterThan(0);
    expect(featured.every((e: any) => nonEmpty(e.corpus) && nonEmpty(e.genre))).toBe(true);
  });

  it("既有扩展字段未被合并覆盖（modern_text/reading/dianjing/mifa 仍在）", () => {
    const anyExtended = events.some((e) => nonEmpty(e.modern_text) || nonEmpty(e.reading) || nonEmpty(e.dianjing) || nonEmpty(e.mifa));
    expect(anyExtended).toBe(true);
  });
});

describe("玄学史事件详情 · 三块展示现在有数据可显", () => {
  const yezaiEvent = {
    event_id: "EV-YEZAI-1",
    tradition: "野载",
    history: "太平廣記",
    volume_no: "12",
    citation: "《太平廣記》卷十二",
    title: "野载史源与互见示例",
    period: "唐",
    dynasty: "唐",
    reliability_note: "此条出自志怪笔记，史源可靠性中等，宜与正史参看。",
    version_risk: "诸本异文：一本作「占之」，一本作「卜之」。",
    cross_ref: "互见《舊唐書》卷三十六",
    corpus: "yezai",
    genre: "志怪",
    paragraph_no: 3,
    original_text: "原文示例。",
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(dataService, "fetchEventsMeta").mockResolvedValue({ tradition: "正史", stats: { total: 1666, translated: 1662, dynasties: 12, histories: 24 }, all_dynasties: [] } as any);
    vi.spyOn(dataService, "fetchEvents").mockResolvedValue({ items: [], total: 0, page: 1, pages: 1 } as any);
    vi.spyOn(dataService, "fetchEvent").mockResolvedValue(yezaiEvent as any);
  });

  it("野载事件详情显示史源、版本风险与互见（原版三块）", async () => {
    render(<XuanShiEvents openEventId="EV-YEZAI-1" />);
    expect(await screen.findByText("史源")).toBeInTheDocument();
    expect(screen.getByText(yezaiEvent.reliability_note)).toBeInTheDocument();
    expect(screen.getByText(/版本风险与异文/)).toBeInTheDocument();
    expect(screen.getByText(yezaiEvent.version_risk)).toBeInTheDocument();
    expect(screen.getByText("互见")).toBeInTheDocument();
    expect(screen.getByText(yezaiEvent.cross_ref)).toBeInTheDocument();
  });
});
