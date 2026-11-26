import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { XuanShiView } from "../src/xuanshi/XuanShiView";
import XuanShiSearch from "../src/xuanshi/XuanShiSearch";
import * as dataService from "../src/xuanshi/dataService";

/**
 * P4 玄学史联动批次：
 *  · 子页 + 各馆筛选持久化（原版 horosa.xuanshi.state.v1 同键）；
 *  · #xuanshi/<subpage> 子页深链；
 *  · 统一搜索结果的故事/术数/朝代/天象词条可深链（此前只打通事件/人物）；
 *  · 异步 refs 到达后必须重跑搜索（否则首屏缺故事/词条组）。
 */

const STATE_KEY = "horosa.xuanshi.state.v1";

beforeEach(() => {
  localStorage.clear();
  window.location.hash = "";
  vi.restoreAllMocks();
});

describe("玄学史 · 子页持久化与深链", () => {
  it("切换子页后写入 horosa.xuanshi.state.v1；重新挂载恢复同一子页", async () => {
    const first = render(<XuanShiView theme="obsidian" />);
    const mapNav = Array.from(document.querySelectorAll(".xuanshi-nav-item"))
      .find((el) => el.textContent === "玄学地图") as HTMLElement;
    fireEvent.click(mapNav);
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem(STATE_KEY) || "{}");
      expect(saved.subpage).toBe("map");
    });
    first.unmount();

    render(<XuanShiView theme="obsidian" />);
    await waitFor(() => {
      const active = Array.from(document.querySelectorAll(".xuanshi-nav-item.is-active"))
        .map((el) => el.textContent);
      expect(active).toContain("玄学地图");
    });
  });

  it("#xuanshi/timeline 深链直接打开朝代时间轴子页", async () => {
    window.location.hash = "#xuanshi/timeline";
    render(<XuanShiView theme="obsidian" />);
    await waitFor(() => {
      const active = Array.from(document.querySelectorAll(".xuanshi-nav-item.is-active"))
        .map((el) => el.textContent);
      expect(active).toContain("朝代时间轴");
    });
  });
});

describe("统一搜索 · refs 到达后重跑 + 全分组深链", () => {
  it("故事/术数/朝代/天象词条首屏即出现，点击带 slug 触发 onOpenRef", async () => {
    vi.spyOn(dataService, "fetchEvents").mockResolvedValue({ items: [], total: 0 } as any);
    vi.spyOn(dataService, "fetchCelestial").mockResolvedValue({ events: [], total: 0 } as any);
    vi.spyOn(dataService, "fetchFigures").mockResolvedValue({ items: [], total: 0 } as any);
    vi.spyOn(dataService, "fetchStories").mockResolvedValue([
      { slug: "story-xing", title: "星的故事", one_liner: "星象故事" },
    ] as any);
    vi.spyOn(dataService, "fetchTechniques").mockResolvedValue([
      { slug: "tech-xing", name: "星占", category: "占卜", one_liner: "星象占卜" },
    ] as any);
    vi.spyOn(dataService, "fetchDynasties").mockResolvedValue([
      { slug: "dyn-tang", name: "唐", one_liner: "星象" },
    ] as any);
    vi.spyOn(dataService, "fetchCelestialTerms").mockResolvedValue([
      { slug: "term-xing", name: "星变", alt_names: "", one_liner: "星象" },
    ] as any);

    const onOpenRef = vi.fn();
    render(
      <XuanShiSearch
        ui={{ search: { q: "星", tradition: "", dynasty: [], technique: [], history: [], evidence: "" } }}
        onOpenRef={onOpenRef}
      />,
    );

    // 关键：不修改任何输入，refs 异步落定后 effect 必须自动重跑。
    await waitFor(() => {
      expect(screen.getByText("故事专题（1）")).toBeInTheDocument();
      expect(screen.getByText("术数词条（1）")).toBeInTheDocument();
      expect(screen.getByText("朝代词条（1）")).toBeInTheDocument();
      expect(screen.getByText("天象词条（1）")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("星的故事").closest(".xuanshi-card")!);
    expect(onOpenRef).toHaveBeenLastCalledWith("story", "story-xing");

    fireEvent.click(screen.getByText("星占").closest(".xuanshi-card")!);
    expect(onOpenRef).toHaveBeenLastCalledWith("technique", "tech-xing");

    fireEvent.click(screen.getByText("唐").closest(".xuanshi-card")!);
    expect(onOpenRef).toHaveBeenLastCalledWith("dynasty", "dyn-tang");

    fireEvent.click(screen.getByText("星变").closest(".xuanshi-card")!);
    expect(onOpenRef).toHaveBeenLastCalledWith("celestial_term", "term-xing");
  });
});
