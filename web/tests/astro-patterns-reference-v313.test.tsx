import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AstroInfoDeck } from "../src/renderers/astro/AstroInfoDeck";
import { DeckPatternsTab } from "../src/renderers/deck/DeckPatternsTab";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("../src/platform/tauriBridge", () => ({
  invokeUniversalBackendRpc: rpc,
  isTauri: () => false,
  invokeRustBackend: vi.fn(),
  calculateChartNative: vi.fn(),
}));

const chart = {
  params: { date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, hsys: 1, zodiacal: 0 },
  result: { chart: { objects: [
    { id: "Sun", lon: 15, sign: "Aries", signlon: 15 },
    { id: "Moon", lon: 45, sign: "Taurus", signlon: 15 },
    { id: "Mars", lon: 100, sign: "Cancer", signlon: 10 },
  ], houses: [] } },
};

beforeEach(() => rpc.mockReset());

describe("辅盘与合盘的参考格局页", () => {
  it("直接以参考端的格局卡片展示后端结果，保留星体、顶点、星座和跨度", async () => {
    rpc.mockResolvedValue({ ResultCode: 0, Result: { patterns: [
      { type: "t_square", label: "T-Square", points: ["Sun", "Moon", "Mars"], apex: "Mars" },
      { type: "stellium_sign", label: "Sign Stellium", points: ["Sun", "Moon"], sign: "Aries", span: 5 },
    ] } });
    render(<AstroInfoDeck chartData={chart} persistNatalSnapshot={false} referenceTabsOnly />);
    fireEvent.click(screen.getByRole("tab", { name: "格局" }));
    const cards = await screen.findByRole("list", { name: "相位格局" });
    const rows = within(cards).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector('.pat-glyph [data-planet-id="Sun"]')).toBeInTheDocument();
    expect(rows[0].querySelector('[data-aspect-pattern="t_square"]')).toBeInTheDocument();
    expect(rows[1].querySelector('.pat-sign-glyph[data-zodiac-sign="Aries"]')).toBeInTheDocument();
    expect(rows[0].textContent).toContain("T-Square");
    expect(within(rows[0]).getByRole("img", { name: "太阳" })).toBeInTheDocument();
    expect(within(rows[0]).getByRole("img", { name: "月亮" })).toBeInTheDocument();
    expect(rows[0].textContent).toContain("顶点：");
    expect(within(rows[0]).getAllByRole("img", { name: "火星" })).toHaveLength(2);
    expect(rows[1].textContent).toContain("Sign Stellium");
    expect(within(rows[1]).getByRole("img", { name: "白羊座" })).toBeInTheDocument();
    expect(rows[1].textContent).toContain("跨度：5.00°");
    const text = document.body.textContent || "";
    expect(text).not.toMatch(/CHART GEOMETRY|真实行星计数|analyze_chart|引擎返回/);
    const stars = screen.getByText(/恒星触发/).closest(".pattern-eval-card") as HTMLElement;
    const table = within(stars).getByRole("table");
    expect(getComputedStyle(table.parentElement!).overflowX).toBe("auto");
    expect(rpc).toHaveBeenCalledWith("astroextra/analysis", expect.objectContaining({ date: "2000-01-01" }));
  });

  it("加载失败时仍明确显示错误", async () => {
    rpc.mockRejectedValueOnce(new Error("分析服务不可达"));
    rpc.mockResolvedValueOnce({ ResultCode: 0, Result: { patterns: [] } });
    render(<DeckPatternsTab elements={{ 火: 1, 土: 1, 风: 0, 水: 1 }} modalities={{ 基本: 2, 固定: 1, 变动: 0 }} chartData={chart} referenceLayout />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("计算暂未完成"));
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(await screen.findByText("未检出主要格局。" )).toBeTruthy();
  });
});
