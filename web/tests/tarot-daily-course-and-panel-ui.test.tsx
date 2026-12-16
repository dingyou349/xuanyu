import React from "react";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import oracle from "./fixtures/tarot-daily-original-source-oracle.json";
import { buildDailyCourse } from "../src/renderers/tarot/tarotDaily";
import { appendDailyLog, dailyStats, loadDailyLog, saveDailyLog, DAILY_LOG_KEY, DAILY_LOG_CAP } from "../src/renderers/tarot/engine/dailyCourse.js";
import { safeLocalStorageSet } from "../src/platform/storage/safeStorage.js";
import { TarotDailyCard } from "../src/renderers/tarot/TarotDailyCard";
import { StarqueMeanings } from "../src/renderers/tarot/StarqueNativeInsights";
import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";

const sha = (text: string | Buffer) => createHash("sha256").update(text).digest("hex");

beforeEach(() => { localStorage.clear(); __resetAiSnapshots(); });
afterEach(() => { cleanup(); localStorage.clear(); __resetAiSnapshots(); vi.restoreAllMocks(); });

describe("塔罗日课 · 原版引擎实算", () => {
  it("损坏的日课原文先留档，再允许新的日志写入", () => {
    const raw = '{"broken":';
    localStorage.setItem(DAILY_LOG_KEY, raw);
    expect(loadDailyLog()).toEqual([]);
    const archived = Object.keys(localStorage).filter((key) => key.startsWith(`horosa.corrupt.${DAILY_LOG_KEY}.`));
    expect(archived).toHaveLength(1);
    expect(localStorage.getItem(archived[0])).toBe(raw);
    expect(saveDailyLog([{ d: "2026-11-12", deck: "rws", sid: "0", rev: false }])).toBe(true);
  });

  it("留档写不进时保留唯一原文并拒绝覆盖，恢复空间后可重试", () => {
    const raw = '{"broken":';
    localStorage.setItem(DAILY_LOG_KEY, raw);
    const original = Storage.prototype.setItem;
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
      if (key.startsWith(`horosa.corrupt.${DAILY_LOG_KEY}.`)) throw new DOMException("quota", "QuotaExceededError");
      return original.call(this, key, value);
    });
    expect(loadDailyLog()).toEqual([]);
    expect(saveDailyLog([])).toBe(false);
    expect(localStorage.getItem(DAILY_LOG_KEY)).toBe(raw);
    spy.mockRestore();
    expect(saveDailyLog([])).toBe(true);
    const archived = Object.keys(localStorage).filter((key) => key.startsWith(`horosa.corrupt.${DAILY_LOG_KEY}.`));
    expect(archived).toHaveLength(1);
    expect(localStorage.getItem(archived[0])).toBe(raw);
  });

  it("普通文本用户数据不被误判为损坏 JSON", () => {
    const key = "baziPattern_local::tarot-regression";
    localStorage.setItem(key, "原有笔记");
    const original = Storage.prototype.setItem;
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, name, value) {
      if (name.startsWith("horosa.corrupt.")) throw new DOMException("quota", "QuotaExceededError");
      return original.call(this, name, value);
    });
    try {
      expect(safeLocalStorageSet(key, "更新笔记")).toBe(true);
      expect(localStorage.getItem(key)).toBe("更新笔记");
    } finally {
      spy.mockRestore();
      localStorage.removeItem(key);
    }
  });

  it("dailyCourse.js 与原版仅有存储工具路径差异", async () => {
    const engineRoot = path.resolve(process.cwd(), "src/renderers/tarot/engine");
    const daily = await readFile(path.join(engineRoot, "dailyCourse.js"), "utf8");
    const normalized = daily.replace(/from '\.\.\/\.\.\/\.\.\/platform\/storage\/safeStorage\.js'/, "from '../../../utils/safeStorage'");
    expect(sha(normalized)).toBe((oracle.meta.originalFiles as Record<string, string>)["engine/dailyCourse.js"]);
  });

  it("400 组今日牌（10 日期 × 5 生辰种子 × 4 牌组 × 正逆）逐字段一致", () => {
    let passed = 0;
    const failures: string[] = [];
    for (const item of oracle.cases as any[]) {
      const got = buildDailyCourse({ dateStr: item.dateStr, baseSeed: item.baseSeed, deckId: item.deckId, reversals: item.reversals });
      const actual = got
        ? { cardId: got.card.id, sid: got.card.sid, nameCn: got.nameCn, isReversed: got.isReversed, orientation: got.orientation, reversalMode: got.reversalMode, mirrors: got.mirrors, timing: got.timing }
        : null;
      if (JSON.stringify(actual) !== JSON.stringify(item.expected)) failures.push(`${item.dateStr}|${item.baseSeed}|${item.deckId}|rev=${item.reversals}`);
      else passed += 1;
    }
    expect(failures.slice(0, 4)).toEqual([]);
    expect(passed).toBe((oracle.cases as any[]).length);
    expect(passed).toBe(400);
  });

  it("同日同人同牌组恒同一张（确定性种子），跨日轮转", () => {
    const args = { baseSeed: "42", deckId: "rws", reversals: true };
    const a = buildDailyCourse({ ...args, dateStr: "2026-10-17" })!;
    const b = buildDailyCourse({ ...args, dateStr: "2026-10-17" })!;
    expect(a.card.sid).toBe(b.card.sid);
    const week = new Set(["2026-10-17", "2026-10-18", "2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22", "2026-10-23"].map((d) => buildDailyCourse({ ...args, dateStr: d })!.card.sid));
    expect(week.size).toBeGreaterThan(1);
  });

  it("日志纯函数（覆盖/排序/上限/统计）与原版一致", () => {
    expect(DAILY_LOG_KEY).toBe(oracle.meta.dailyLogKey);
    expect(DAILY_LOG_CAP).toBe(oracle.meta.dailyLogCap);
    for (const item of oracle.dailyLog.appendCases as any[]) expect(appendDailyLog(item.list, item.entry, item.cap), item.name).toEqual(item.expected);
    for (const item of oracle.dailyLog.statsCases as any[]) expect(dailyStats(item.list)).toEqual(item.expected);
  });
});

describe("塔罗日课 · 今日牌面板", () => {
  const FIXED_DAY = "2026-10-17";
  const caseOf = (baseSeed: string, deckId: string, reversals: boolean) =>
    (oracle.cases as any[]).find((c) => c.dateStr === FIXED_DAY && c.baseSeed === baseSeed && c.deckId === deckId && c.reversals === reversals)!;

  it("渲染原版金标今日牌、三镜解读与计时对应", () => {
    const e = caseOf("", "rws", true).expected;
    render(<TarotDailyCard today={FIXED_DAY} baseSeed="" deckId="rws" reversals />);
    expect(screen.getByTestId("tarot-daily-card")).toHaveTextContent(FIXED_DAY);
    expect(screen.getByTestId("tarot-daily-name")).toHaveTextContent(e.nameCn);
    expect(screen.getByTestId("tarot-daily-mirror-manual")).toHaveTextContent(e.mirrors.manual);
    expect(screen.getByTestId("tarot-daily-mirror-waite")).toHaveTextContent(e.mirrors.waite);
    expect(screen.getByTestId("tarot-daily-mirror-degrees")).toHaveTextContent(e.mirrors.degrees);
    if (e.timing) expect(screen.getByTestId("tarot-daily-timing")).toHaveTextContent(e.timing);
    expect(screen.getByText(/同日同人同牌组恒此一张/)).toBeTruthy();
  });

  it("记入日课：写入本机单键日志，重复记入被拒绝，统计随之更新", () => {
    const item = caseOf("42", "tdm", true);
    render(<TarotDailyCard today={FIXED_DAY} baseSeed="42" deckId="tdm" reversals />);
    fireEvent.click(screen.getByRole("button", { name: "记入日课" }));
    const raw = localStorage.getItem(DAILY_LOG_KEY);
    expect(raw).toBeTruthy();
    const log = JSON.parse(raw!);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ d: FIXED_DAY, deck: "tdm", sid: item.expected.sid, rev: item.expected.isReversed });
    expect(screen.getByRole("button", { name: "今日已记入" })).toBeDisabled();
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
    localStorage.setItem(DAILY_LOG_KEY, JSON.stringify([
      { d: "2026-10-01", deck: "rws", sid: "the_fool", rev: false },
      { d: "2026-10-02", deck: "rws", sid: "wands_01", rev: true },
      { d: "2026-10-03", deck: "rws", sid: "wands_01", rev: false },
    ]));
    render(<TarotDailyCard today={FIXED_DAY} baseSeed="" deckId="rws" reversals />);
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

describe("牌义来源提示", () => {
  const draws = [{ card: { id: 1, name_cn: "测试牌" } }];

  it.each(["lenormand", "kipper", "sibilla", "cartomancy"])("%s 的牌义不归给韦特的塔罗著作", (deckId) => {
    render(<StarqueMeanings draws={draws} deckId={deckId} />);
    expect(screen.getByText(/牌义来自本项目内置牌库/)).toBeTruthy();
    expect(screen.queryByText(/A\.E\. Waite/)).toBeNull();
  });

  it("78 张体系将韦特著作列为部分释义的参考来源", () => {
    render(<StarqueMeanings draws={draws} deckId="rws" />);
    expect(screen.getByText(/部分.*参考 A\.E\. Waite/)).toBeTruthy();
  });
});
