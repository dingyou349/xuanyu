import { beforeEach, describe, expect, it } from "vitest";
import {
  BOOT_RESTORE_KEY,
  BOOT_RESTORE_MAX_AGE_MS,
  bootChartRestoreEnabled,
  clearBootPointer,
  readBootPointer,
  saveBootPointer,
  shouldRestoreBoot,
} from "../src/archive/bootRestore";

/**
 * 温启恢复上次命盘（原版 bootChartRestore 的安全网语义）：
 * 7 天窗、坏档当无快照、仅桌面壳、kill-switch 默认开。
 */
const T = 1_700_000_000_000;

beforeEach(() => {
  localStorage.clear();
});

describe("温启恢复 · bootRestore", () => {
  it("落盘/读取指针（含时间戳）", () => {
    expect(saveBootPointer("11111111-1111-4111-8111-111111111111", T)).toBe(true);
    expect(readBootPointer(T + 1000)).toEqual({
      at: T,
      localId: "11111111-1111-4111-8111-111111111111",
    });
  });

  it("超过 7 天视为无快照（用户预期已换），恰好 7 天内仍可恢复", () => {
    saveBootPointer("id-1", T);
    expect(readBootPointer(T + BOOT_RESTORE_MAX_AGE_MS)).not.toBeNull();
    expect(readBootPointer(T + BOOT_RESTORE_MAX_AGE_MS + 1)).toBeNull();
  });

  it("坏档 / 缺字段一律当无快照", () => {
    localStorage.setItem(BOOT_RESTORE_KEY, "{not json");
    expect(readBootPointer(T)).toBeNull();
    localStorage.setItem(BOOT_RESTORE_KEY, JSON.stringify({ at: T }));
    expect(readBootPointer(T)).toBeNull();
    localStorage.setItem(BOOT_RESTORE_KEY, JSON.stringify({ localId: 5, at: T }));
    expect(readBootPointer(T)).toBeNull();
    // 未来时间戳（时钟回拨）也不恢复
    localStorage.setItem(BOOT_RESTORE_KEY, JSON.stringify({ at: T + 10 * 60_000, localId: "x" }));
    expect(readBootPointer(T)).toBeNull();
  });

  it("仅桌面壳 + 无深链 + 开关开 才恢复；kill-switch 写 0 关闭", () => {
    saveBootPointer("id-2", T);
    const base = { hasRouteHash: false, now: T + 10 };
    expect(shouldRestoreBoot({ ...base, isDesktop: false })).toBeNull();
    expect(shouldRestoreBoot({ ...base, isDesktop: true })?.localId).toBe("id-2");
    expect(shouldRestoreBoot({ isDesktop: true, hasRouteHash: true, now: T + 10 })).toBeNull();

    localStorage.setItem("horosa.perf.bootChartRestore", "0");
    expect(bootChartRestoreEnabled()).toBe(false);
    expect(shouldRestoreBoot({ ...base, isDesktop: true })).toBeNull();
    localStorage.removeItem("horosa.perf.bootChartRestore");
    expect(bootChartRestoreEnabled()).toBe(true);
  });

  it("clearBootPointer 清空指针", () => {
    saveBootPointer("id-3", T);
    clearBootPointer();
    expect(readBootPointer(T)).toBeNull();
  });
});
