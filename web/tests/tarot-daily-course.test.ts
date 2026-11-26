import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import oracle from "./fixtures/tarot-daily-original-source-oracle.json";
import { buildDailyCourse } from "../src/renderers/tarot/tarotDaily";
import { appendDailyLog, dailyStats, loadDailyLog, saveDailyLog, DAILY_LOG_KEY, DAILY_LOG_CAP } from "../src/renderers/tarot/engine/dailyCourse.js";
import { safeLocalStorageSet } from "../src/platform/storage/safeStorage.js";

/**
 * 塔罗日课：确定性今日牌（日期+生辰种子+牌组）+ 三镜解读 + 计时对应 + 日志统计。
 * 金标 400 例由原版 dailyCourse/reading/cardSchema/timingMethods/spreads 独立执行产出
 * （node-forge 仅桥到 node:crypto sha256，其余原版未改动）。
 * 此前 dailyCourse.js 因 import 指向不存在的 ../../../utils/safeStorage 而完全不可用（死文件）。
 */
const sha = (text: string | Buffer) => createHash("sha256").update(text).digest("hex");

describe("塔罗日课 · 原版引擎实算", () => {
  it("损坏的日课原文先留档，再允许新的日志写入", () => {
    const raw = '{"broken":';
    localStorage.clear();
    localStorage.setItem(DAILY_LOG_KEY, raw);
    expect(loadDailyLog()).toEqual([]);
    const archived = Object.keys(localStorage).filter(key => key.startsWith(`horosa.corrupt.${DAILY_LOG_KEY}.`));
    expect(archived).toHaveLength(1);
    expect(localStorage.getItem(archived[0])).toBe(raw);
    expect(saveDailyLog([{ d: "2026-11-12", deck: "rws", sid: "0", rev: false }])).toBe(true);
    localStorage.clear();
  });

  it("留档写不进时保留唯一原文并拒绝覆盖，恢复空间后可重试", () => {
    const raw = '{"broken":';
    localStorage.clear();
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
    const archived = Object.keys(localStorage).filter(key => key.startsWith(`horosa.corrupt.${DAILY_LOG_KEY}.`));
    expect(archived).toHaveLength(1);
    expect(localStorage.getItem(archived[0])).toBe(raw);
    localStorage.clear();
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
    const normalized = daily.replace(
      /from '\.\.\/\.\.\/\.\.\/platform\/storage\/safeStorage\.js'/,
      "from '../../../utils/safeStorage'",
    );
    expect(sha(normalized)).toBe((oracle.meta.originalFiles as Record<string, string>)["engine/dailyCourse.js"]);

  });

  it("400 组今日牌（10 日期 × 5 生辰种子 × 4 牌组 × 正逆）逐字段一致", () => {
    let passed = 0;
    const failures: string[] = [];
    for (const item of oracle.cases as any[]) {
      const got = buildDailyCourse({
        dateStr: item.dateStr,
        baseSeed: item.baseSeed,
        deckId: item.deckId,
        reversals: item.reversals,
      });
      const expected = item.expected;
      const actual = got
        ? {
            cardId: got.card.id,
            sid: got.card.sid,
            nameCn: got.nameCn,
            isReversed: got.isReversed,
            orientation: got.orientation,
            reversalMode: got.reversalMode,
            mirrors: got.mirrors,
            timing: got.timing,
          }
        : null;
      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        failures.push(`${item.dateStr}|${item.baseSeed}|${item.deckId}|rev=${item.reversals}`);
      } else {
        passed += 1;
      }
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
    const week = new Set(
      ["2026-10-17", "2026-10-18", "2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22", "2026-10-23"]
        .map((d) => buildDailyCourse({ ...args, dateStr: d })!.card.sid),
    );
    expect(week.size).toBeGreaterThan(1);
  });

  it("日志纯函数（覆盖/排序/上限/统计）与原版一致", () => {
    expect(DAILY_LOG_KEY).toBe(oracle.meta.dailyLogKey);
    expect(DAILY_LOG_CAP).toBe(oracle.meta.dailyLogCap);
    for (const item of oracle.dailyLog.appendCases as any[]) {
      expect(appendDailyLog(item.list, item.entry, item.cap), item.name).toEqual(item.expected);
    }
    for (const item of oracle.dailyLog.statsCases as any[]) {
      expect(dailyStats(item.list)).toEqual(item.expected);
    }
  });
});
