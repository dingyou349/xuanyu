import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import fs from "fs/promises";
import path from "path";
import { readFileSync } from "node:fs";
import { postXuanShi } from "../src/xuanshi/xuanshiBackendEngine";
import { XuanShiView } from "../src/xuanshi/XuanShiView";

vi.mock("../src/xuanshi/XuanShiTimeline", () => ({ default: () => <div>时间轴内容</div> }));

/**
 * 总览（overview）两处口径收口：
 *
 * 1) summary.event_facets 必须复刻原版 queries.event_facets()（全传统口径；histories 全量）。
 *    原版 XuanShiMain.js:239 `histCount = summary.event_facets.histories.length` 是首页馆藏
 *    「索引古籍」的唯一来源。此前端上把它接到历史遗留 facets_data.json（正史+野载混轴、
 *    各取前 30 的选项表）→ 首页错显 30，真实库为 177（= 两个传统去重后的史书名总数）。
 * 2) 视图层不得再持固定计数兜底（|| 3469 / || 27196 / {正史:1666,野载:6255} / || 177）——
 *    取不到即「—」（与 tests/xuanshi-editorial-contracts.test.ts 同一契约，补齐总览文件）。
 */
describe("总览口径（event_facets 全量与诚实计数）", () => {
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

  it("summary.event_facets.histories = 177（与 all_events 重推导一致），techniques 取前 40", async () => {
    const sum = await postXuanShi("summary", {});
    expect(Array.isArray(sum.event_facets.histories)).toBe(true);
    expect(sum.event_facets.histories.length).toBe(177);
    expect(sum.event_facets.techniques.length).toBe(40);
    const events: any[] = JSON.parse(
      await fs.readFile(path.resolve(process.cwd(), "public/data/xuanshi/all_events.json"), "utf-8"),
    );
    const distinct = new Set(events.map((e) => e.history).filter(Boolean));
    expect(sum.event_facets.histories.length).toBe(distinct.size);
    // most_common 降序（首名金标：太平廣記 846）
    expect(sum.event_facets.histories[0]).toEqual(["太平廣記", 846]);
    expect(sum.event_facets.traditions.map((t: any) => t[0]).sort()).toEqual(["正史", "野载"]);
  });

  it("首页馆藏「索引古籍」显示 177（原先在 summary 落定后被截断成 30）", async () => {
    const { container } = render(<XuanShiView theme="obsidian" />);
    const cellNum = (label: string) => {
      const cell = [...container.querySelectorAll(".xuanshi-coll-cell")].find((c) =>
        c.textContent?.includes(label),
      );
      return cell?.querySelector(".xuanshi-coll-num")?.textContent ?? null;
    };
    // 等 summary 落定（名家列传来自编辑层 figures_total=3450，与索引古籍同一帧落定）
    await waitFor(() => {
      expect(cellNum("名家列传")).toBe("3,450");
    });
    expect(cellNum("索引古籍")).toBe("177");
    expect(cellNum("天象记录")).toBe("27,196");
  });

  it("首页入口和图谱工具可通过按钮导航", async () => {
    localStorage.clear();
    history.replaceState(null, "", "/#xuanshi/overview");
    render(<XuanShiView theme="obsidian" />);

    const entry = await screen.findByRole("button", { name: "浏览玄学万象" });
    entry.focus();
    expect(entry).toHaveFocus();
    expect(screen.getByRole("button", { name: /人物关系图\s*史料共现网络/ })).toBeVisible();
    const timeline = screen.getByRole("button", { name: /朝代时间轴\s*三千年事件分布/ });
    timeline.focus();
    expect(timeline).toHaveFocus();
    fireEvent.click(timeline);
    await waitFor(() => expect(location.hash).toBe("#xuanshi/timeline"));
    expect(screen.getByText("时间轴内容")).toBeInTheDocument();
  });

  it("顶栏检索框接线：回车进入统一检索页并带关键词（原版入口是首页 facets 检索 → 检索结果页）", async () => {
    render(<XuanShiView theme="obsidian" />);
    const input = screen.getByPlaceholderText(/考索史实、天象、宗师…/);
    fireEvent.change(input, { target: { value: "袁天纲" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => {
      expect(screen.getByText("统一检索")).toBeInTheDocument();
    });
    const searchInput = screen.getByPlaceholderText(/再叠加关键词/) as HTMLInputElement;
    expect(searchInput.value).toBe("袁天纲");
  });

  it("XuanShiView 源码不再含固定计数兜底（3469 / 27196 / 1666 / 6255 / || 177）", () => {
    const src = readFileSync(path.resolve(process.cwd(), "src/xuanshi/XuanShiView.tsx"), "utf8");
    for (const pattern of ["3469", "27196", "1666", "6255", "|| 177"]) {
      expect(src.includes(pattern), `XuanShiView.tsx 仍含固定计数兜底 ${pattern}`).toBe(false);
    }
  });
});
