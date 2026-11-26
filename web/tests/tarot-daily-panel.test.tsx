import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { TarotDailyCard } from "../src/renderers/tarot/TarotDailyCard";
import { DAILY_LOG_KEY } from "../src/renderers/tarot/engine/dailyCourse.js";
import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import oracle from "./fixtures/tarot-daily-original-source-oracle.json";

/**
 * 日课面板（原版 TarotMain.renderDaily 的移动端等价物）：
 * 今日牌 + 三镜解读 + 计时对应 + 本地日志统计。
 * 原版契约：日课仅存本机，不入案例、不入 AI 快照（本测试显式断言不注册快照）。
 */
const FIXED_DAY = "2026-10-17";
const caseOf = (baseSeed: string, deckId: string, reversals: boolean) =>
  (oracle.cases as any[]).find(
    (c) => c.dateStr === FIXED_DAY && c.baseSeed === baseSeed && c.deckId === deckId && c.reversals === reversals,
  )!;

beforeEach(() => {
  localStorage.clear();
  __resetAiSnapshots();
});

afterEach(() => {
  localStorage.clear();
});

describe("塔罗日课 · 今日牌面板", () => {
  it("渲染原版金标今日牌、三镜解读与计时对应", () => {
    const item = caseOf("", "rws", true);
    const e = item.expected;
    render(<TarotDailyCard today={FIXED_DAY} baseSeed="" deckId="rws" reversals />);

    expect(screen.getByTestId("tarot-daily-card")).toHaveTextContent(FIXED_DAY);
    expect(screen.getByTestId("tarot-daily-name")).toHaveTextContent(e.nameCn);
    expect(screen.getByTestId("tarot-daily-mirror-manual")).toHaveTextContent(e.mirrors.manual);
    expect(screen.getByTestId("tarot-daily-mirror-waite")).toHaveTextContent(e.mirrors.waite);
    expect(screen.getByTestId("tarot-daily-mirror-degrees")).toHaveTextContent(e.mirrors.degrees);
    if (e.timing) {
      expect(screen.getByTestId("tarot-daily-timing")).toHaveTextContent(e.timing);
    }
    // 确定性说明（原版文案）
    expect(screen.getByText(/同日同人同牌组恒此一张/)).toBeTruthy();
  });

  it("记入日课：写入本机单键日志，重复记入被拒绝，统计随之更新", () => {
    const item = caseOf("42", "tdm", true);
    render(<TarotDailyCard today={FIXED_DAY} baseSeed="42" deckId="tdm" reversals />);

    const button = screen.getByRole("button", { name: "记入日课" });
    fireEvent.click(button);

    const raw = localStorage.getItem(DAILY_LOG_KEY);
    expect(raw).toBeTruthy();
    const log = JSON.parse(raw!);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ d: FIXED_DAY, deck: "tdm", sid: item.expected.sid, rev: item.expected.isReversed });

    // 已记入 → 按钮禁用且文案变化
    const done = screen.getByRole("button", { name: "今日已记入" });
    expect(done).toBeDisabled();

    // 统计块出现真实累计值（1 天）
    expect(screen.getByTestId("tarot-daily-stats")).toHaveTextContent("累计 1 天");
  });

  it("无法留档损坏日志时提示未保存并保留原文", () => {
    const raw = '{"broken":';
    localStorage.setItem(DAILY_LOG_KEY, raw);
    const original = Storage.prototype.setItem;
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
      if (key.startsWith(`horosa.corrupt.${DAILY_LOG_KEY}.`)) throw new DOMException("quota", "QuotaExceededError");
      return original.call(this, key, value);
    });
    try {
      render(<TarotDailyCard today={FIXED_DAY} baseSeed="42" deckId="tdm" reversals />);
      fireEvent.click(screen.getByRole("button", { name: "记入日课" }));
      expect(screen.getByText("本地存储不可用，未能记入")).toBeInTheDocument();
      expect(localStorage.getItem(DAILY_LOG_KEY)).toBe(raw);
      expect(screen.getByRole("button", { name: "记入日课" })).toBeEnabled();
    } finally {
      spy.mockRestore();
    }
  });

  it("统计按原版 dailyStats 口径显示分布/大牌占比/高频牌", () => {
    // 预置 3 天日志（跨花色/含逆位），断言统计块读的是真实聚合
    // sid 用真实牌号（the_fool / wands_01，见金标 fixture 的 sid 集合）
    const log = [
      { d: "2026-10-01", deck: "rws", sid: "the_fool", rev: false },
      { d: "2026-10-02", deck: "rws", sid: "wands_01", rev: true },
      { d: "2026-10-03", deck: "rws", sid: "wands_01", rev: false },
    ];
    localStorage.setItem(DAILY_LOG_KEY, JSON.stringify(log));
    render(<TarotDailyCard today={FIXED_DAY} baseSeed="" deckId="rws" reversals />);
    // 文本被多个文本节点切成片段（原版同款模板），断言整体 textContent
    const stats = screen.getByTestId("tarot-daily-stats").textContent || "";
    expect(stats).toContain("累计 3 天 · 逆位 1 次");
    expect(stats).toContain("分布：大牌 1 · 权杖 2 · 圣杯 0 · 宝剑 0 · 钱币 0");
    expect(stats).toContain("大牌占比 33.3%（理论基线约 28.2%）");
    expect(stats).toContain("高频牌：权杖一×2");
  });

  it("日课不入 AI 快照、不入案例（原版契约）", () => {
    render(<TarotDailyCard today={FIXED_DAY} baseSeed="" deckId="rws" reversals />);
    fireEvent.click(screen.getByRole("button", { name: "记入日课" }));
    expect(collectAiSnapshots().map((s) => s.id)).not.toContain("tarot.daily");
    expect(screen.getByText(/日课仅存本机/)).toBeTruthy();
  });
});
