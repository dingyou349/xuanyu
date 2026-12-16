import { afterEach, describe, expect, it, vi } from "vitest";
import { runViewTransition } from "../src/design/viewTransition";

describe("runViewTransition", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, "startViewTransition");
    Reflect.deleteProperty(window, "matchMedia");
    delete document.documentElement.dataset.vtType;
  });

  it("falls back synchronously when startViewTransition is unavailable", () => {
    const update = vi.fn();
    runViewTransition(update, { type: "route" });
    expect(update).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.vtType).toBeUndefined();
  });

  it("skips view transition when disabled or prefers-reduced-motion is active", () => {
    const startViewTransition = vi.fn((cb: () => void) => {
      cb();
      return { finished: Promise.resolve() };
    });
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: startViewTransition,
    });

    const update = vi.fn();
    runViewTransition(update, { enabled: false });
    expect(startViewTransition).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledTimes(1);

    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: true }),
    });
    runViewTransition(update, { type: "theme" });
    expect(startViewTransition).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledTimes(2);
  });

  it("uses document.startViewTransition and cleans up vtType when finished", async () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    });

    let finish!: () => void;
    const finished = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const startViewTransition = vi.fn((cb: () => void) => {
      cb();
      return { finished };
    });
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: startViewTransition,
    });

    const update = vi.fn();
    runViewTransition(update, { type: "route" });
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.vtType).toBe("route");

    finish();
    await finished;
    await Promise.resolve();
    expect(document.documentElement.dataset.vtType).toBeUndefined();
  });
});
