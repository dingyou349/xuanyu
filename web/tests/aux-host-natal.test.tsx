import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const { calculateChartNative } = vi.hoisted(() => ({
  calculateChartNative: vi.fn(() => new Promise(() => {})),
}));
vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative,
  invokeUniversalBackendRpc: vi.fn(async () => ({ ResultCode: 0, Result: {} })),
  isTauri: () => false,
}));

import { AuxiliaryChartBoard } from "../src/renderers/auxiliary/AuxiliaryChartBoard";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";
beforeEach(() => { resetStudioPreferencesForTest({ auxiliary: { mode: "pro", pinned: true } }); });

/**
 * 辅盘宿主可能不是本命盘（germany 量化盘只回中点）。世俗/卜卦/择日/巴比伦等
 * 子技法需要真实黄道盘：本板用同一组出生参数另取 astrology，且剥掉契约不接受的
 * 展示字段（cityName/place），绝不把量化结果冒充本命盘。
 */
const GERMANY_CHART = {
  kind: "germany",
  params: {
    date: "1990-01-01",
    time: "12:00:00",
    zone: "+08:00",
    latitude: 30,
    longitude: 120,
    gender: "male",
    hsys: 1,
    zodiacal: 0,
    cityName: "杭州",
    place: "杭州",
    options: { termsVariant: 1, orbs: { Venus: 7 } },
  },
  result: { midpoints: [], aspects: {}, tnp: [] },
} as any;

const NATAL_CHART = {
  kind: "astrology",
  params: { date: "1990-01-01" },
  result: { chart: { objects: [{ id: "sun", lon: 280 }], houses: [] }, params: {} },
} as any;

afterEach(() => {
  calculateChartNative.mockReset();
  calculateChartNative.mockImplementation(() => new Promise(() => {}));
});

describe("辅盘 · 宿主本命盘补给", () => {
  it("骰子仅使用档案参数，首次打开无需计算本命盘", async () => {
    const view = render(<AuxiliaryChartBoard chart={GERMANY_CHART} variant="dice" />);
    await screen.findByTestId("aux-dice-studio");
    expect(calculateChartNative).not.toHaveBeenCalled();

    view.rerender(<AuxiliaryChartBoard chart={GERMANY_CHART} variant="harmonics" />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(1));
  });

  it.each(["harmonics", "draconic", "relocation"] as const)("%s 本命计算失败后可重试", async variant => {
    calculateChartNative.mockRejectedValueOnce(new Error("网络故障"));
    calculateChartNative.mockResolvedValueOnce(NATAL_CHART);
    render(<AuxiliaryChartBoard chart={GERMANY_CHART} variant={variant} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("网络故障");
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(2));
  });
  it("派生盘等待真实本命时显示加载状态，不把尚未返回的结果当无效输入", () => {
    const { container } = render(<AuxiliaryChartBoard chart={GERMANY_CHART} variant="harmonics" />);
    expect(container.textContent).toContain("正在计算本命基准盘");
    expect(container.textContent).not.toContain("请提供真实完整出生盘");
  });
  it("germany 宿主按同一精确坐标另取 astrology，并剥掉 cityName/place", async () => {
    const chart = { ...GERMANY_CHART, params: { ...GERMANY_CHART.params, latitude: 40.71, longitude: -74.006 } };
    render(<AuxiliaryChartBoard chart={chart} variant="mundane" />);
    // Mundane also independently casts the current event moment; select the natal request by its birth date.
    await waitFor(() => expect((calculateChartNative.mock.calls as any).some((call: any[]) => call[0]?.params?.date === "1990-01-01")).toBe(true));
    const payload = (calculateChartNative.mock.calls as any).find((call: any[]) => call[0]?.params?.date === "1990-01-01")[0];
    expect(payload.kind).toBe("astrology");
    expect(payload.fullAstrology).toBe(true);
    expect(payload.preserveCoordinates).toBe(true);
    expect(payload.params).toMatchObject({
      date: "1990-01-01",
      time: "12:00:00",
      zone: "+08:00",
      latitude: 40.71,
      longitude: -74.006,
      hsys: 1,
      zodiacal: 0,
      options: { termsVariant: 1, orbs: { Venus: 7 } },
    });
    expect(payload.params).not.toHaveProperty("cityName");
    expect(payload.params).not.toHaveProperty("place");
  });

  it("宿主已带真实本命盘（chart.objects）时不再重复取盘", () => {
    render(<AuxiliaryChartBoard chart={NATAL_CHART} variant="mundane" />);
    expect(calculateChartNative).not.toHaveBeenCalled();
  });
});
