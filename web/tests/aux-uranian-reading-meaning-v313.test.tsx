import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const { calculateChartNative } = vi.hoisted(() => ({ calculateChartNative: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative, isTauri: () => false }));
vi.mock("../src/renderers/germany/uranian/UranianDial.jsx", async () => {
  const React = await import("react");
  return { default: ({ onCursorChange, rings }: { onCursorChange: (rows: unknown[]) => void; rings: unknown[] }) => {
    React.useEffect(() => onCursorChange([
      { kind: "body", id: "Sun", sep: 0.1, ring: "本命" },
      { kind: "mid", a: "Moon", b: "Sun", sep: 0.15, ring: "本命" },
    ]), [onCursorChange, rings]);
    return null;
  } };
});
import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";

afterEach(() => { cleanup(); localStorage.clear(); vi.resetAllMocks(); });

it("指针读数按单星和中点分别提供释义", async () => {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ openPanels: ["readout"] }));
  const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 };
  const natal = { params, result: { chart: { objects: [{ id: "Sun", lon: 0 }, { id: "Moon", lon: 10 }] } } };
  const quant = { midpoints: [], tnp: [], declination: { decls: {}, parallel: [], contraParallel: [] } };
  calculateChartNative.mockResolvedValue({ result: quant });
  render(<UranianDialPanel natal={natal} quant={quant} params={params} loading={false} error="" />);
  expect(await screen.findByText("轴 = 太阳 · 0.10°")).toHaveAttribute("title", expect.stringContaining("太阳 · 自我"));
  expect(screen.getByText("轴 = 月亮 / 太阳 · 0.15°")).toHaveAttribute("title", expect.stringContaining("月亮/太阳 · 身与魂"));
});
