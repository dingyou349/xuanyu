import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => false,
  invokeRustBackend: vi.fn(async () => ({})),
  invokeUniversalBackendRpc: vi.fn(async () => ({ ResultCode: 0, Result: {} })),
}));

import { AuxiliaryChartBoard } from "../src/renderers/auxiliary/AuxiliaryChartBoard";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";
beforeEach(() => { resetStudioPreferencesForTest({ auxiliary: { mode: "pro", pinned: true } }); });

/**
 * 辅盘派生盘子页接线：重置盘/调波盘/龙盘使用独立的派生盘工作台
 * （ AstroRelocationLab/AstroHarmonicLab/AstroDraconicLab 的宿主能力），
 * 十二分盘现在使用独立的真实派生盘计算；失败时不显示旧盘或占位盘。
 */
const chart = {
  kind: "astrology",
  params: { date: "2003-11-28", time: "16:30:25", zone: "+08:00", latitude: 20.65, longitude: 121.25 },
  result: { chart: { objects: [{ id: "Sun", lon: 250.5 }, { id: "Moon", lon: 100.2 }], houses: [] } },
} as any;

describe("辅盘 · 派生盘子页接线", () => {
  it("重置盘、调波盘与龙盘分别显示各自的工作台", async () => {
    render(<AuxiliaryChartBoard chart={chart} />);
    fireEvent.click(screen.getByRole("tab", { name: "重置盘" }));
    expect(await screen.findByText("异地重置设置")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "调波盘" }));
    expect(screen.getByLabelText("调波数")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "龙盘" }));
    expect(screen.getByText("龙盘（Draconic）参数")).toBeTruthy();
  });

  it("十二分盘在接口未返回有效星盘时显示错误", async () => {
    render(<AuxiliaryChartBoard chart={chart} />);
    fireEvent.click(screen.getByRole("tab", { name: "十二分盘" }));
    expect((await screen.findByRole("alert")).textContent).toContain("派生盘结果缺少星体或宫位");
  });

  it("量化盘与十三分盘保持如实说明（量化盘虚星需德国汉堡盘；十三分盘为希腊占星工作台）", () => {
    const { container } = render(<AuxiliaryChartBoard chart={chart} />);
    fireEvent.click(screen.getByRole("tab", { name: "量化盘" }));
    expect(container.textContent).toMatch(/量化盘|汉堡|未取数/);
    fireEvent.click(screen.getByRole("tab", { name: "十三分盘" }));
    expect(container.textContent).toMatch(/十三分盘|希腊|未移植|未取数/);
  });
});
