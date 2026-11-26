import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { calculateChartNative, listLocal } = vi.hoisted(() => ({ calculateChartNative: vi.fn(), listLocal: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative, isTauri: () => false }));
vi.mock("../src/archive/repository", () => ({ archiveRepository: { listLocal, getLocal: vi.fn() } }));
vi.mock("../src/renderers/germany/uranian/UranianDial.jsx", () => ({
  default: ({ onCursorChange }: { onCursorChange: (rows: unknown[]) => void }) =>
    <button onClick={() => onCursorChange([{ kind: "body", id: "Sun", sep: 0.1, ring: "本命" }])}>模拟指针读数</button>,
}));
import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 };
const natal = { params, result: { chart: { objects: [{ id: "Sun", lon: 10 }] } } };
const quant = { tnp: [], midpoints: [], declination: { decls: {}, parallel: [], contraParallel: [] } };

beforeEach(() => { listLocal.mockResolvedValue([]); });
afterEach(() => { cleanup(); localStorage.clear(); vi.resetAllMocks(); });

it("选项变化重算期间及完成后不复用上一张盘的指针读数", async () => {
  const pending: Array<(value: any) => void> = [];
  calculateChartNative.mockImplementation(() => new Promise(resolve => pending.push(resolve)));
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ showPicture: false, openPanels: ["readout"] }));
  render(<UranianDialPanel natal={natal} quant={quant} params={params} loading={false} error="" />);
  await waitFor(() => expect(pending).toHaveLength(1));
  await act(async () => pending[0]({ result: quant }));
  fireEvent.click(screen.getByRole("button", { name: "模拟指针读数" }));
  expect(screen.getByText("轴 = 太阳 · 0.10°")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("slider", { name: "容许度" }), { target: { value: "0.5" } });
  await waitFor(() => expect(pending).toHaveLength(2));
  expect(screen.queryByText("轴 = 太阳 · 0.10°")).not.toBeInTheDocument();
  await act(async () => pending[1]({ result: quant }));
  expect(screen.queryByText("轴 = 太阳 · 0.10°")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "模拟指针读数" }));
  expect(screen.getByText("轴 = 太阳 · 0.10°")).toBeInTheDocument();
});
