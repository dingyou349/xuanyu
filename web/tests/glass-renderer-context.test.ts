import { describe, expect, it } from "vitest";
import { LiquidGlassContextManager } from "../src/components/ui/liquid-glass/context-manager";

describe("glass context budget", () => {
  it("never exceeds the budget and only displaces an explicitly evictable lower-priority lease", () => {
    const manager = new LiquidGlassContextManager(2);
    let revoked = 0;
    const background = manager.acquire({ priority: 1, evictable: true, onRevoke: () => { revoked++; } });
    const focused = manager.acquire({ priority: 2, evictable: false, onRevoke: () => { throw new Error("focused lease was evicted"); } });
    expect(background).not.toBeNull();
    expect(focused).not.toBeNull();
    expect(manager.acquire({ priority: 1, evictable: false, onRevoke: () => {} })).toBeNull();
    expect(manager.stats()).toEqual({ active: 2, created: 2, disposed: 0, contextLost: 0 });

    const foreground = manager.acquire({ priority: 3, evictable: false, onRevoke: () => {} });
    expect(foreground).not.toBeNull();
    expect(revoked).toBe(1);
    expect(manager.stats()).toEqual({ active: 2, created: 3, disposed: 1, contextLost: 0 });
    background?.release();
    focused?.release();
    foreground?.release();
    foreground?.release();
    expect(manager.stats()).toEqual({ active: 0, created: 3, disposed: 3, contextLost: 0 });
  });

  it("records loss once and releases the slot", () => {
    const manager = new LiquidGlassContextManager(1);
    const lease = manager.acquire({ priority: 1, evictable: false, onRevoke: () => {} });
    lease?.contextLost();
    lease?.contextLost();
    expect(manager.stats()).toEqual({ active: 0, created: 1, disposed: 1, contextLost: 1 });
    expect(manager.acquire({ priority: 1, evictable: false, onRevoke: () => {} })).not.toBeNull();
  });

  it("shrinks its budget when the viewport moves to a lower-capacity device", () => {
    const manager = new LiquidGlassContextManager(3);
    const revoked: string[] = [];
    manager.acquire({ priority: 1, evictable: true, onRevoke: () => revoked.push("background") });
    manager.acquire({ priority: 2, evictable: false, onRevoke: () => revoked.push("focused") });
    manager.acquire({ priority: 3, evictable: false, onRevoke: () => revoked.push("foreground") });
    manager.setLimit(2);
    expect(revoked).toEqual(["background"]);
    expect(manager.stats().active).toBe(2);
    expect(manager.acquire({ priority: 4, evictable: false, onRevoke: () => {} })).toBeNull();
  });

  it("caps oversized budgets and treats invalid budgets as unavailable", () => {
    const manager = new LiquidGlassContextManager(99);
    const request = () => manager.acquire({ priority: 1, evictable: false, onRevoke: () => {} });
    expect(request()).not.toBeNull();
    expect(request()).not.toBeNull();
    expect(request()).not.toBeNull();
    expect(request()).toBeNull();
    manager.setLimit(Number.NaN);
    expect(manager.stats().active).toBe(0);
    expect(request()).toBeNull();
    expect(new LiquidGlassContextManager(Number.POSITIVE_INFINITY).acquire({ priority: 1, evictable: false, onRevoke: () => {} })).toBeNull();
  });

  it("never exceeds its cap when an availability callback requests a slot during eviction", async () => {
    const manager = new LiquidGlassContextManager(1);
    manager.acquire({ priority: 1, evictable: true, onRevoke: () => {} });
    manager.subscribeAvailability(() => {
      manager.acquire({ priority: 1, evictable: true, onRevoke: () => {} });
    });
    expect(manager.acquire({ priority: 2, evictable: false, onRevoke: () => {} })).not.toBeNull();
    expect(manager.stats().active).toBe(1);
    await Promise.resolve();
    expect(manager.stats().active).toBe(1);
  });

  it("continues shrinking the budget if a consumer's revoke handler throws", () => {
    const manager = new LiquidGlassContextManager(3);
    for (let i = 0; i < 3; i++) manager.acquire({
      priority: 1, evictable: true, onRevoke: () => { throw new Error("consumer failed"); },
    });
    expect(() => manager.setLimit(0)).not.toThrow();
    expect(manager.stats().active).toBe(0);
  });

  it("does not admit a new lease from inside a revoke callback", () => {
    const manager = new LiquidGlassContextManager(1);
    let reentrant = null as ReturnType<LiquidGlassContextManager["acquire"]>;
    manager.acquire({ priority: 1, evictable: true, onRevoke: () => {
      reentrant = manager.acquire({ priority: 1, evictable: true, onRevoke: () => {} });
    } });
    expect(manager.acquire({ priority: 2, evictable: false, onRevoke: () => {} })).not.toBeNull();
    expect(reentrant).toBeNull();
    expect(manager.stats().active).toBe(1);
  });
});
