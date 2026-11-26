import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MobileDashboardPortal } from "../src/MobileDashboardPortal";

/**
 * 首页「今日」卡片的诚实契约：
 * 必须展示原版黄历引擎（platform/calendar/huangliDay）对当日的真实输出，
 * 不得再用写死的指数百分比与星级冒充当日吉凶。
 */
describe("首页今日卡片 = 原版黄历真值（严禁造假）", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("展示当日农历、干支、建除值神与宜忌真值，且不再出现写死指数与星级", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 17, 10, 0, 0)); // 2026-10-17 → 九月初八 甲子日 满日 天牢

    render(
      <MobileDashboardPortal
        modules={[]}
        kind="nongli"
        onSelectTechnique={() => {}}
      />,
    );

    // 原版黄历引擎对 2026-10-17 的真实输出（golden：buildHuangliDay 同一输入）
    expect(screen.getByText("二〇二六年九月初八")).toBeTruthy();
    expect(screen.getByText(/甲子 · 冲马/)).toBeTruthy();
    expect(screen.getByText(/满 · 天牢/)).toBeTruthy();
    expect(screen.getByText(/纳采 · 订盟 · 会亲友/)).toBeTruthy();
    expect(screen.getByText(/开市 · 入宅 · 出行/)).toBeTruthy();

    // 写死的"指数"与星级必须消失
    const body = document.body.textContent || "";
    expect(body).not.toMatch(/今日指数/);
    expect(body).not.toMatch(/70%|60%|63%|78%/);
    expect(body).not.toMatch(/4\.5 星/);
  });
});
