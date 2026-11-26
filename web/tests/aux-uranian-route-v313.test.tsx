import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("../src/renderers/germany/UranianDialPanel", () => ({
  UranianDialPanel: () => <div>真实量化盘工作台</div>,
}));
import { AuxiliaryChartBoard } from "../src/renderers/AuxiliaryChartBoard";

afterEach(() => cleanup());

it("辅盘量化页的 90 度入口打开真实工作台", () => {
  const chart = { kind: "astrology", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
    result: { chart: { objects: [{ id: "Sun", lon: 10 }], houses: [{ id: "House1", lon: 0 }] } } } as any;
  render(<AuxiliaryChartBoard chart={chart} variant="quant" />);
  fireEvent.click(screen.getByRole("tab", { name: "90°中点盘" }));
  expect(screen.getByText("真实量化盘工作台")).toBeVisible();
});
