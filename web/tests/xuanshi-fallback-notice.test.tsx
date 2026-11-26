import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

/**
 * 玄学史离线兜底必须显式可见：
 * 核心数据集加载失败时会启用随包子集（FALLBACK_CORE），
 * 界面必须提示"离线兜底/数据不完整"，绝不静默冒充完整数据集。
 */
describe("玄学史离线兜底提示（严禁静默降级）", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("核心数据加载失败时：标记兜底激活，且界面渲染显式提示条", async () => {
    vi.stubGlobal("fetch", async () => ({ ok: false, status: 500, json: async () => ({}) }));
    vi.resetModules();
    const { getCoreBundle, isXuanshiFallbackActive } = await import("../src/xuanshi/dataService");
    const { XuanShiView } = await import("../src/xuanshi/XuanShiView");

    expect(isXuanshiFallbackActive()).toBe(false);
    await getCoreBundle();
    expect(isXuanshiFallbackActive()).toBe(true);

    render(<XuanShiView />);
    expect(screen.getByRole("status").textContent).toContain("离线兜底数据");
  });

  it("核心数据正常加载时不出现兜底提示", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      if (String(url).includes("xuanshi_core.json")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            summary: { counts: {}, events_by_tradition: {}, histories: [] },
            techniques: [],
            celestial_terms: [],
            dynasty_terms: [],
            stories: [],
            daily_picks: [],
            top_figures: [],
            featured_events: [],
            featured_celestial: [],
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.resetModules();
    const { getCoreBundle, isXuanshiFallbackActive } = await import("../src/xuanshi/dataService");
    const { XuanShiView } = await import("../src/xuanshi/XuanShiView");

    await getCoreBundle();
    expect(isXuanshiFallbackActive()).toBe(false);

    render(<XuanShiView />);
    expect(screen.queryByText(/离线兜底数据/)).toBeNull();
  });
});
