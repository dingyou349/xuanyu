import { afterEach, describe, expect, it, vi } from "vitest";
import { shouldYieldToMain, yieldToMain } from "../src/platform/yieldToMain";

describe("yieldToMain", () => {
  const originalScheduler = (globalThis as { scheduler?: unknown }).scheduler;

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalScheduler === undefined) {
      delete (globalThis as { scheduler?: unknown }).scheduler;
    } else {
      Object.defineProperty(globalThis, "scheduler", {
        configurable: true,
        writable: true,
        value: originalScheduler,
      });
    }
  });

  it("uses scheduler.yield() when available", async () => {
    const yieldFn = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(globalThis, "scheduler", {
      configurable: true,
      writable: true,
      value: { yield: yieldFn },
    });

    await yieldToMain();
    expect(yieldFn).toHaveBeenCalledTimes(1);
  });

  it("falls back to setTimeout(0) when scheduler.yield is absent", async () => {
    delete (globalThis as { scheduler?: unknown }).scheduler;
    const timeoutSpy = vi.spyOn(globalThis, "setTimeout");

    await yieldToMain();
    expect(timeoutSpy).toHaveBeenCalledWith(expect.any(Function), 0);
  });

  it("checks elapsed budget cleanly via shouldYieldToMain", () => {
    const now = performance.now();
    expect(shouldYieldToMain(now, 40)).toBe(false);
    expect(shouldYieldToMain(now - 50, 40)).toBe(true);
  });
});
