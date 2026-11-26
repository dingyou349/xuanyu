import { describe, expect, it } from "vitest";

import {
  formatInstantLikeJava,
  formatInstantLikeJavaFromNanos,
  fractionOfSecond,
} from "../src/lib/instant.js";

/**
 * 期望值全部来自 JDK 实测（jbr javac 25.0.3 编译运行），不是照抄文档：
 *   Instant.ofEpochMilli(1761206400000L)          → 2025-10-23T08:00:00Z
 *   Instant.ofEpochMilli(1761206400123L)          → 2025-10-23T08:00:00.123Z
 *   Instant.ofEpochSecond(1761206400L,123456000L) → 2025-10-23T08:00:00.123456Z
 *   Instant.ofEpochSecond(1761206400L,123456789L) → 2025-10-23T08:00:00.123456789Z
 *   Instant.ofEpochSecond(1761206400L,1L)         → 2025-10-23T08:00:00.000000001Z
 *   Instant.ofEpochSecond(1761206400L,120000000L) → 2025-10-23T08:00:00.120Z
 *   Instant.EPOCH                                  → 1970-01-01T00:00:00Z
 *   Instant.ofEpochMilli(-1L)                      → 1969-12-31T23:59:59.999Z
 */
describe("formatInstantLikeJava：整毫秒精度（Date 能表达的全部）", () => {
  it("整秒 → 没有小数部分（toISOString 会多出 .000Z，正是本次要修的口径）", () => {
    expect(new Date(1761206400000).toISOString()).toBe("2025-10-23T08:00:00.000Z");
    expect(formatInstantLikeJava(new Date(1761206400000))).toBe("2025-10-23T08:00:00Z");
  });

  it("毫秒非零 → 固定 3 位", () => {
    expect(formatInstantLikeJava(new Date(1761206400123))).toBe("2025-10-23T08:00:00.123Z");
    expect(formatInstantLikeJava(new Date(1761206400120))).toBe("2025-10-23T08:00:00.120Z");
  });

  it("epoch 与负毫秒（向下取整到秒，不是向零）", () => {
    expect(formatInstantLikeJava(new Date(0))).toBe("1970-01-01T00:00:00Z");
    expect(formatInstantLikeJava(new Date(-1))).toBe("1969-12-31T23:59:59.999Z");
  });
});

describe("formatInstantLikeJavaFromNanos：微秒/纳秒精度（PG timestamptz 来源）", () => {
  it("整微秒 → 6 位", () => {
    expect(formatInstantLikeJavaFromNanos(1761206400, 123456000)).toBe("2025-10-23T08:00:00.123456Z");
  });

  it("整微秒但毫秒对齐 → 退到 3 位（Java 取最简位数）", () => {
    expect(formatInstantLikeJavaFromNanos(1761206400, 120000000)).toBe("2025-10-23T08:00:00.120Z");
  });

  it("非整微秒 → 9 位", () => {
    expect(formatInstantLikeJavaFromNanos(1761206400, 123456789)).toBe("2025-10-23T08:00:00.123456789Z");
    expect(formatInstantLikeJavaFromNanos(1761206400, 1)).toBe("2025-10-23T08:00:00.000000001Z");
  });

  it("纳秒溢出进秒（与 Instant.ofEpochSecond 的 floorDiv/floorMod 一致）", () => {
    expect(formatInstantLikeJavaFromNanos(1761206399, 1_123456000)).toBe("2025-10-23T08:00:00.123456Z");
    expect(formatInstantLikeJavaFromNanos(1761206400, -1)).toBe("2025-10-23T07:59:59.999999999Z");
  });

  it("整秒 → 无小数", () => {
    expect(formatInstantLikeJavaFromNanos(0, 0)).toBe("1970-01-01T00:00:00Z");
  });
});

describe("fractionOfSecond：0/3/6/9 位规则", () => {
  it("按精度取最简", () => {
    expect(fractionOfSecond(0)).toBe("");
    expect(fractionOfSecond(1_000_000)).toBe(".001");
    expect(fractionOfSecond(500_000_000)).toBe(".500");
    expect(fractionOfSecond(123_456_000)).toBe(".123456");
    expect(fractionOfSecond(123_456_789)).toBe(".123456789");
  });

  it("非法输入不抛错（按取模归一）", () => {
    expect(fractionOfSecond(1_000_000_000)).toBe("");
    expect(fractionOfSecond(-1_000_000)).toBe(".999");
  });
});

describe("与 Java 无关的护栏", () => {
  it("非法 Date 抛错而不是静默输出 NaN", () => {
    expect(() => formatInstantLikeJava(new Date(Number.NaN))).toThrow(/非法时间/);
  });

  it("输出恒以 Z 结尾且只有一份小数段（不会出现 .123.456）", () => {
    const text = formatInstantLikeJavaFromNanos(1761206400, 123456789);
    expect(text.endsWith("Z")).toBe(true);
    expect(text.split(".").length).toBe(2);
  });
});
