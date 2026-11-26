import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AstroInfoDeck, DeckInterpretTab } from "../src/renderers/AstroInfoDeck";
import { registerAiSnapshot, __resetAiSnapshots, collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";

/**
 * C1. 占星「解读」页签（AstroChartMain key=interpret）。
 *
 * 数据源 = 已注册的原生结果快照 + moduleAiSnapshot 的持久化模块快照；
 * 无快照必须显式「尚未生成解读」并给出跳 AI 页入口；面板不得生成任何替代解读文本。
 */
const chartData = {
  kind: "astrology",
  name: "解读测试盘",
  params: { date: "2026-06-21", time: "12:00:00" },
  result: { chart: { objects: [{ id: "Sun", lon: 15, sign: "Aries", signlon: 15 }] } },
};

beforeEach(() => {
  __resetAiSnapshots();
  __resetTechniqueSnapshots();
  window.location.hash = "";
});

describe("占星 InfoDeck · 解读页签", () => {
  it("页签存在；无快照时显式「尚未生成解读」并给出跳 AI 解读页入口（不造文本）", () => {
    // 仅有界面态、无真实星体结果时面板不会保存 astro 模块快照 → 解读页保持空态。
    render(<DeckInterpretTab chartData={chartData} />);
    expect(screen.getByLabelText("盘内解读（尚未生成）")).toBeTruthy();
    expect(screen.getByText(/尚未生成解读/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "去 AI 解读页" })).toBeTruthy();
    // 空态不得凭空出现任何解读正文
    expect(screen.queryByLabelText(/^解读素材/)).toBeNull();
  });

  it("有已注册的原生快照时逐条渲染真实标题与正文（快照素材，非替代文案）", () => {
    registerAiSnapshot("astro.deck.test", () => ({
      id: "astro.deck.test",
      title: "本命盘面（原生实算）",
      text: "[盘面]\n太阳 白羊 15.00°（真实值）",
    }));
    render(<AstroInfoDeck chartData={chartData} />);
    fireEvent.click(screen.getByRole("tab", { name: "解读" }));
    expect(screen.getByLabelText("盘内解读素材")).toBeTruthy();
    expect(screen.getByText("本命盘面（原生实算）")).toBeTruthy();
    expect(screen.getByLabelText("解读素材 本命盘面（原生实算）").textContent).toContain("太阳 白羊 15.00°");
    expect(collectMountedAiSnapshots()).toHaveLength(1);
  });

  it("真实星盘挂载后保存astro 模块快照，解读页可直接呈现（AI 挂载同源）", () => {
    render(<AstroInfoDeck chartData={chartData} />);
    const record = loadTechniqueSnapshot("astro");
    expect(record?.content).toContain("[起盘信息]");
    fireEvent.click(screen.getByRole("tab", { name: "解读" }));
    expect(screen.getByLabelText("盘内解读素材")).toBeTruthy();
  });

  it("快照注册后事件驱动刷新（先渲染后注册也能出现）", async () => {
    render(<DeckInterpretTab chartData={chartData} />);
    expect(screen.getByText(/尚未生成解读/)).toBeTruthy();
    act(() => {
      registerAiSnapshot("astro.deck.late", () => ({ id: "astro.deck.late", title: "后注册快照", text: "真实正文" }));
    });
    // registerAiSnapshot 会广播 AI_SNAPSHOT_EVENT → 组件订阅后立即刷新
    await waitFor(() => expect(screen.getByText("后注册快照")).toBeTruthy());
    expect(screen.getByLabelText("解读素材 后注册快照").textContent).toContain("真实正文");
  });

  it("「去 AI 解读页」跳转到既有 #ai 路由", () => {
    render(<DeckInterpretTab chartData={chartData} />);
    fireEvent.click(screen.getByRole("button", { name: "去 AI 解读页" }));
    expect(window.location.hash).toBe("#ai");
  });

  it("批注页签挂档案 memos 字段块，并如实说明与笔记 notes 分开存储", () => {
    render(<AstroInfoDeck chartData={chartData} />);
    fireEvent.click(screen.getByRole("tab", { name: "批注" }));
    const block = screen.getByLabelText("命盘批注区块");
    expect(block).toHaveTextContent("批注与笔记分别保存，编辑其中一项不会修改另一项。");
    expect(screen.getByLabelText("命盘批注")).toBeTruthy();
  });
});

