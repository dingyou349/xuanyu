import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import fs from "fs/promises";
import { readFileSync } from "node:fs";
import path from "path";

vi.mock("../src/xuanshi/XuanShiTimeline", () => ({ default: () => <div>时间轴内容</div> }));

import * as dataService from "../src/xuanshi/dataService";
import { getFigureDetail, getPersonsGraph, type PersonsGraphData } from "../src/xuanshi/dataService";
import { postXuanShi } from "../src/xuanshi/xuanshiBackendEngine";
import XuanShiFigures from "../src/xuanshi/XuanShiFigures";
import XuanShiPersons from "../src/xuanshi/XuanShiPersons";
import XuanShiStories from "../src/xuanshi/XuanShiStories";
import { XuanShiView } from "../src/xuanshi/XuanShiView";

const stubPublicFetch = () => {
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
};

beforeEach(() => stubPublicFetch());
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("人物列传相关事件（figure_related_events 同构）", () => {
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
    for (const k of ["event_id", "title", "history", "volume", "citation", "period", "region", "evidence", "techniques", "operators", "targets", "original_text", "modern_text"]) {
      expect(k in rel[0], `缺字段 ${k}`).toBe(true);
    }
  });

  it("postXuanShi('figure') 同样返回 related_events（handleFigure 直通）", async () => {
    const r = await postXuanShi("figure", { slug: "fig-suiwendi" });
    expect(Array.isArray(r.related_events)).toBe(true);
    expect(r.related_events?.length).toBe(49);
  });

  it("卡片卷次读「volume_no || volume」：后端形状（volume）也能显示卷号", async () => {
    vi.spyOn(dataService, "fetchFigure").mockResolvedValue({
      id: 1, slug: "fig-x", name: "测试人物", dynasty: "唐", biography_md: "",
      related_events: [{
        event_id: "X-1", tradition: "正史", title: "测试事件", history: "北史", volume: "61",
        period: "唐", dynasty: "唐", evidence: "高", techniques: "占筮", operators: "某人", targets: "某人",
        original_text: "原文", modern_text: "白话",
      }],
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

describe("故事专题与后端 list_stories/get_story 对齐（status 口径 + sources）", () => {
  it("stories 缺省 status='published'：30 篇，全部为已发布", async () => {
    const r = await postXuanShi("stories", {});
    expect(r.total).toBe(30);
    expect(r.items.length).toBe(30);
    for (const s of r.items) expect(s.status, s.slug).toBe("published");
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
    await waitFor(() => expect(screen.getByText("30 篇专题")).toBeInTheDocument());
    expect(screen.queryByText("田忌被市卜构陷")).not.toBeInTheDocument();
    expect(screen.getByText("周西伯出猎卜兆遇吕尚")).toBeInTheDocument();
  });

  it("详情「专题档案」显示频道与出处行（出处按 story_source 实际列 citation_label 渲染）", async () => {
    render(<XuanShiStories openStorySlug="shiji-cq-001" />);
    await waitFor(() => expect(screen.getByText("专题档案")).toBeInTheDocument());
    expect(screen.getByText("频道")).toBeInTheDocument();
    expect(screen.getByText("灵异秘录")).toBeInTheDocument();
    expect(screen.getByText("出处(1)")).toBeInTheDocument();
    expect(screen.getByText("《史記》卷32，段2")).toBeInTheDocument();
  });
});

describe("总览口径（event_facets 全量与诚实计数）", () => {
  it("summary.event_facets.histories = 177（与 all_events 重推导一致），techniques 取前 40", async () => {
    const sum = await postXuanShi("summary", {});
    expect(Array.isArray(sum.event_facets.histories)).toBe(true);
    expect(sum.event_facets.histories.length).toBe(177);
    expect(sum.event_facets.techniques.length).toBe(40);
    const events: any[] = JSON.parse(await fs.readFile(path.resolve(process.cwd(), "public/data/xuanshi/all_events.json"), "utf-8"));
    const distinct = new Set(events.map((e) => e.history).filter(Boolean));
    expect(sum.event_facets.histories.length).toBe(distinct.size);
    expect(sum.event_facets.histories[0]).toEqual(["太平廣記", 846]);
    expect(sum.event_facets.traditions.map((t: any) => t[0]).sort()).toEqual(["正史", "野载"]);
  });

  it("首页馆藏「索引古籍」显示 177（原先在 summary 落定后被截断成 30）", async () => {
    const { container } = render(<XuanShiView theme="obsidian" />);
    const cellNum = (label: string) =>
      [...container.querySelectorAll(".xuanshi-coll-cell")].find((c) => c.textContent?.includes(label))?.querySelector(".xuanshi-coll-num")?.textContent ?? null;
    await waitFor(() => expect(cellNum("名家列传")).toBe("3,450"));
    expect(cellNum("索引古籍")).toBe("177");
    expect(cellNum("天象记录")).toBe("27,196");
  });

  it("首页入口和图谱工具可通过按钮导航", async () => {
    localStorage.clear();
    history.replaceState(null, "", "/xuanshi");
    render(<XuanShiView theme="obsidian" />);
    const entry = await screen.findByRole("button", { name: "浏览玄学万象" });
    entry.focus();
    expect(entry).toHaveFocus();
    expect(screen.getByRole("button", { name: /人物关系图\s*史料共现网络/ })).toBeVisible();
    const timeline = screen.getByRole("button", { name: /朝代时间轴\s*三千年事件分布/ });
    timeline.focus();
    expect(timeline).toHaveFocus();
    fireEvent.click(timeline);
    await waitFor(() => expect(window.location.pathname).toBe("/xuanshi/timeline"));
    expect(screen.getByText("时间轴内容")).toBeInTheDocument();
  });

  it("总览今日策展主卡可切换多则甄选，三千年史脉可直达对应朝代检索", async () => {
    localStorage.clear();
    history.replaceState(null, "", "/xuanshi");
    render(<XuanShiView theme="obsidian" />);
    const nextBtn = await screen.findByRole("button", { name: "下一则今日甄选" });
    expect(screen.getByText(/^1 \/ \d+$/)).toBeVisible();
    fireEvent.click(nextBtn);
    await waitFor(() => expect(screen.getByText(/^2 \/ \d+$/)).toBeVisible());

    const tangBtn = await screen.findByRole("button", { name: /按朝代浏览：唐/ });
    fireEvent.click(tangBtn);
    await waitFor(() => expect(screen.getByText("事件 / 天象 / 人物 / 词条 全库检索")).toBeInTheDocument());
  });

  it("顶栏检索框接线：回车进入统一检索页并带关键词（原版入口是首页 facets 检索 → 检索结果页）", async () => {
    render(<XuanShiView theme="obsidian" />);
    const input = screen.getByPlaceholderText(/考索史实、天象、宗师…/);
    fireEvent.change(input, { target: { value: "袁天纲" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(screen.getByText("事件 / 天象 / 人物 / 词条 全库检索")).toBeInTheDocument());
    expect((screen.getByPlaceholderText(/再叠加关键词/) as HTMLInputElement).value).toBe("袁天纲");
  });

  it("XuanShiView 源码不再含固定计数兜底（3469 / 27196 / 1666 / 6255 / || 177）", () => {
    const src = readFileSync(path.resolve(process.cwd(), "src/xuanshi/XuanShiView.tsx"), "utf8");
    for (const pattern of ["3469", "27196", "1666", "6255", "|| 177"]) {
      expect(src.includes(pattern), `XuanShiView.tsx 仍含固定计数兜底 ${pattern}`).toBe(false);
    }
  });
});

describe("玄学史人物关系图（persons）与后端 figure_cooccurrence_graph 对齐", () => {
  it("默认参数 (min_weight=3, top_n=100)：100 节点 / 96 边，孤立节点被剔除（后端语义）", async () => {
    const g = await getPersonsGraph(3, 100);
    expect(g.count).toBe(100);
    expect(g.edgeCount).toBe(96);
    expect(g.nodes.length).toBe(100);
    expect(g.edges.length).toBe(96);
    expect(g.nodes[0]).toEqual({ id: "佛图澄", weight: 50 });
    expect(g.nodes[1]).toEqual({ id: "刘劭", weight: 43 });
    expect(g.nodes[2]).toEqual({ id: "隋文帝", weight: 43 });
    const used = new Set<string>();
    g.edges.forEach((e) => { used.add(e.source as string); used.add(e.target as string); });
    for (const n of g.nodes) expect(used.has(n.id), `${n.id} 无共现边`).toBe(true);
    for (let i = 1; i < g.edges.length; i++) expect(g.edges[i - 1].weight).toBeGreaterThanOrEqual(g.edges[i].weight);
    for (const e of g.edges) expect(e.weight).toBeGreaterThanOrEqual(3);
  });

  it("门槛与 top_n 逐档对齐后端金标：(2,70)=60/80 · (5,100)=27/24 · (1,20)=15/15", async () => {
    const gA = await getPersonsGraph(2, 70);
    expect([gA.count, gA.edgeCount]).toEqual([60, 80]);
    const gB = await getPersonsGraph(5, 100);
    expect([gB.count, gB.edgeCount]).toEqual([27, 24]);
    for (const e of gB.edges) expect(e.weight).toBeGreaterThanOrEqual(5);
    const gC = await getPersonsGraph(1, 20);
    expect([gC.count, gC.edgeCount]).toEqual([15, 15]);
  });

  it("端上结果与「直接按下端算法重算」逐点一致（节点集/边集/权重/顺序）", async () => {
    const raw = JSON.parse(await fs.readFile(path.resolve(process.cwd(), "public/data/xuanshi/persons_pairs.json"), "utf-8"));
    const pairs: { source: string; target: string; weight: number }[] = raw.pairs;
    function reference(minW: number, topN: number): PersonsGraphData {
      const rows = pairs.filter((p) => p.weight >= minW);
      const deg = new Map<string, number>();
      const order: string[] = [];
      for (const r of rows) {
        if (!deg.has(r.source)) order.push(r.source);
        if (!deg.has(r.target)) order.push(r.target);
        deg.set(r.source, (deg.get(r.source) || 0) + r.weight);
        deg.set(r.target, (deg.get(r.target) || 0) + r.weight);
      }
      const top = new Set(order.slice().sort((a, b) => deg.get(b)! - deg.get(a)!).slice(0, topN));
      const edges = rows.filter((r) => top.has(r.source) && top.has(r.target));
      const used = new Set<string>();
      edges.forEach((e) => { used.add(e.source); used.add(e.target); });
      const nodes = [...used].sort((a, b) => deg.get(b)! - deg.get(a)! || (a < b ? -1 : a > b ? 1 : 0)).map((id) => ({ id, weight: deg.get(id)! }));
      return { nodes, edges, count: nodes.length, edgeCount: edges.length };
    }
    for (const [mw, tn] of [[3, 100], [2, 70], [4, 40]] as const) {
      expect(await getPersonsGraph(mw, tn)).toEqual(reference(mw, tn));
    }
  });

  it("组件头部计数使用后端口径（100 位人物 · 96 条共现边），不再把孤立节点算进人数", async () => {
    const { container } = render(React.createElement(XuanShiPersons));
    await waitFor(() => {
      expect(container.textContent).toContain("位人物");
      expect(container.textContent).toContain("100 位人物 · 96 条共现边");
    });
  });

  it("取不到全量资产时标记内置样本，节点与连线仍满足筛选条件，并能恢复全量数据", async () => {
    vi.resetModules();
    const { getPersonsGraph: load } = await import("../src/xuanshi/dataService");
    const fullAsset = globalThis.fetch;
    const read = vi.fn().mockResolvedValueOnce({ ok: false }).mockImplementation(fullAsset);
    vi.stubGlobal("fetch", read);
    const [small, medium] = await Promise.all([load(3, 20), load(5, 30)]);
    expect(read).toHaveBeenCalledOnce();
    expect(small.partial).toBe(true);
    expect(medium.partial).toBe(true);
    expect(small.nodes.length).toBeLessThanOrEqual(20);
    for (const edge of small.edges) {
      expect(small.nodes.some((node) => node.id === edge.source)).toBe(true);
      expect(small.nodes.some((node) => node.id === edge.target)).toBe(true);
    }
    expect(medium.edges.every((edge) => edge.weight >= 5)).toBe(true);
    expect(await load(3, 100)).toMatchObject({ count: 100, edgeCount: 96 });
    expect(read).toHaveBeenCalledTimes(2);
  });
});
