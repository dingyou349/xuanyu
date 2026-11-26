import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => false,
  invokeUniversalBackendRpc: vi.fn(async () => ({ ResultCode: 0, Result: {} })),
}));

import { TarotNativeBoard } from "../src/renderers/tarot/TarotNativeBoard";
import { __resetAiSnapshots } from "../src/ai/snapshotRegistry";

/**
 * 原生可达性：塔罗「日课」页签此前只显示「原生日课数据尚未接入。」——
 * 逐字随包的 dailyCourse 引擎（含 400 组原版金标）零调用。现在该页签必须渲染真实日课卡。
 */
beforeEach(() => {
  localStorage.clear();
  __resetAiSnapshots();
});

describe("塔罗 · 日课页签可达性", () => {
  it("日课页签渲染真实今日牌（而非「尚未接入」占位）", () => {
    render(
      <TarotNativeBoard
        chart={{ kind: "tarot", params: { date: "2026-10-17", time: "12:00:00" }, name: "测试" } as any}
      />,
    );
    const tab = screen.getByRole("tab", { name: "日课" });
    fireEvent.click(tab);

    expect(screen.getByTestId("tarot-daily-card")).toBeTruthy();
    expect(screen.getByTestId("tarot-daily-name").textContent).not.toBe("");
    expect(screen.queryByText(/原生日课数据尚未接入/)).toBeNull();
    // 三镜解读与日志块齐备
    expect(screen.getByTestId("tarot-daily-mirror-manual")).toBeTruthy();
    expect(screen.getByTestId("tarot-daily-stats")).toBeTruthy();
  });
});
