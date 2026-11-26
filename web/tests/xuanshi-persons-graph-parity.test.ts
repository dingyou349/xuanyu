import { describe, it, expect, beforeEach, vi } from "vitest";
import React from "react";
import { render, waitFor } from "@testing-library/react";
import fs from "fs/promises";
import path from "path";
import { getPersonsGraph, type PersonsGraphData } from "../src/xuanshi/dataService";
import XuanShiPersons from "../src/xuanshi/XuanShiPersons";

/**
 * 人物关系图与后端 `figure_cooccurrence_graph(limit_nodes, min_weight)` 逐级对齐。
 *
 * 原版依据：astropy/websrv/webxuanshisrv.py persons_graph → astrostudy/xuanshi/editorial.py
 *   figure_cooccurrence_graph：deg=「通过门槛的边」权重之和；top=按 deg 降序前 limit_nodes；
 *   edges=两端都在 top（保持 w DESC）；nodes=**仅出现在边里的节点**按 (-deg, 名) 排序。
 * 金标数字由参考树 editorial.sqlite 上同一 SQL+算法实算（scripts/extract-xuanshi-persons-pairs.cjs
 * 的 computeGraph，与 Python 逐行对应）：
 *   (3,100)=100 节点/96 边 · (2,70)=60/80 · (5,100)=27/24 · (1,20)=15/15
 */
describe("玄学史人物关系图（persons）与后端 figure_cooccurrence_graph 对齐", () => {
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

  it("默认参数 (min_weight=3, top_n=100)：100 节点 / 96 边，孤立节点被剔除（后端语义）", async () => {
    const g = await getPersonsGraph(3, 100);
    expect(g.count).toBe(100);
    expect(g.edgeCount).toBe(96);
    expect(g.nodes.length).toBe(100);
    expect(g.edges.length).toBe(96);
    // 后端 nodes 按 (-deg, 名) 排序，金标首位
    expect(g.nodes[0]).toEqual({ id: "佛图澄", weight: 50 });
    // 并列 deg 时按名序（-deg, 名）：刘劭(43) 在 隋文帝(43) 前
    expect(g.nodes[1]).toEqual({ id: "刘劭", weight: 43 });
    expect(g.nodes[2]).toEqual({ id: "隋文帝", weight: 43 });
    // 每个节点都至少出现在一条边里（无孤立节点浮图）
    const used = new Set<string>();
    g.edges.forEach((e) => {
      used.add(e.source as string);
      used.add(e.target as string);
    });
    for (const n of g.nodes) {
      expect(used.has(n.id), `${n.id} 无共现边`).toBe(true);
    }
    // 边按权重降序（SQL ORDER BY w DESC）
    for (let i = 1; i < g.edges.length; i++) {
      expect(g.edges[i - 1].weight).toBeGreaterThanOrEqual(g.edges[i].weight);
    }
    // 门槛生效：所有边 w >= 3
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
    const raw = JSON.parse(
      await fs.readFile(path.resolve(process.cwd(), "public/data/xuanshi/persons_pairs.json"), "utf-8"),
    );
    const pairs: { source: string; target: string; weight: number }[] = raw.pairs;

    // 独立转写 editorial.figure_cooccurrence_graph（不 import 被测实现）
    function reference(minW: number, topN: number): PersonsGraphData {
      const rows = pairs.filter((p) => p.weight >= minW); // 资产已按 w DESC 落盘
      const deg = new Map<string, number>();
      const order: string[] = [];
      for (const r of rows) {
        if (!deg.has(r.source)) order.push(r.source);
        if (!deg.has(r.target)) order.push(r.target);
        deg.set(r.source, (deg.get(r.source) || 0) + r.weight);
        deg.set(r.target, (deg.get(r.target) || 0) + r.weight);
      }
      const top = new Set(
        order.slice().sort((a, b) => deg.get(b)! - deg.get(a)!).slice(0, topN),
      );
      const edges = rows.filter((r) => top.has(r.source) && top.has(r.target));
      const used = new Set<string>();
      edges.forEach((e) => {
        used.add(e.source);
        used.add(e.target);
      });
      const nodes = [...used]
        .sort((a, b) => deg.get(b)! - deg.get(a)! || (a < b ? -1 : a > b ? 1 : 0))
        .map((id) => ({ id, weight: deg.get(id)! }));
      return { nodes, edges, count: nodes.length, edgeCount: edges.length };
    }

    for (const [mw, tn] of [
      [3, 100],
      [2, 70],
      [4, 40],
    ] as const) {
      const actual = await getPersonsGraph(mw, tn);
      expect(actual).toEqual(reference(mw, tn));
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
      expect(small.nodes.some(node => node.id === edge.source)).toBe(true);
      expect(small.nodes.some(node => node.id === edge.target)).toBe(true);
    }
    expect(medium.edges.every(edge => edge.weight >= 5)).toBe(true);
    expect(await load(3, 100)).toMatchObject({ count: 100, edgeCount: 96 });
    expect(read).toHaveBeenCalledTimes(2);
  });
});
