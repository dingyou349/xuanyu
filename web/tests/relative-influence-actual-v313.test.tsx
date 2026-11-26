import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

const api = vi.hoisted(() => ({ pc: vi.fn() }));
vi.mock("../src/platform/tauriBridge", async importOriginal => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()), pcOperation: api.pc,
}));
vi.mock("../src/renderers/AstroWheel", () => ({ AstroWheel: ({ chartData, settings }: any) =>
  <div aria-label="影响盘轮盘" data-wheel-style={settings.wheelStyle}>{chartData.result.chart.objects[0].lon}/{chartData.result.chart.houses[0].lon}</div> }));
vi.mock("../src/renderers/AstroInfoDeck", () => ({ AstroInfoDeck: ({ chartData, persistNatalSnapshot }: any) =>
  <div aria-label="影响盘信息">{chartData.result.chart.objects[0].lon}/{String(persistNatalSnapshot)}</div> }));

import { SynastryBoard } from "../src/renderers/SynastryBoard";
import { writeWheelArt } from "../src/renderers/astroSettings/wheelArtStore";

afterEach(cleanup);
it("影响盘显示双方交换星体后的完整单盘，切换方向保持各自宫位", async () => {
  const chart = { params: { date: "1990-01-01", time: "12:00", zone: "+08:00", latitude: 26, longitude: 119,
    options: { secondDate: "1987-03-15", secondTime: "12:00", secondZone: "+08:00", secondLatitude: 26, secondLongitude: 119 } },
    result: {
      inner: { params: { birth: "1990-01-01 12:00" }, chart: { objects: [{ id: "Sun", lon: 354 }], houses: [{ id: "House1", lon: 13 }] } },
      outer: { params: { birth: "1987-03-15 12:00" }, chart: { objects: [{ id: "Sun", lon: 280 }], houses: [{ id: "House1", lon: 3 }] } },
    } } as any;
  api.pc.mockResolvedValue({ response: { ResultCode: 0, Result: chart.result } });
  render(<SynastryBoard chart={chart} variant="davison" />);
  expect(await screen.findByLabelText("影响盘轮盘")).toHaveTextContent("354/13");
  expect(screen.getByLabelText("影响盘信息")).toHaveTextContent("354/false");
  expect(screen.queryByText(/双盘交叉相位/)).toBeNull();
  fireEvent.click(screen.getByRole("radio", { name: "星盘B" }));
  expect(screen.getByLabelText("影响盘轮盘")).toHaveTextContent("280/3");
  expect(screen.getByLabelText("影响盘信息")).toHaveTextContent("280/false");
  act(() => writeWheelArt("northIndian"));
  expect(screen.getByLabelText("影响盘轮盘")).toHaveAttribute("data-wheel-style", "northIndian");
  act(() => writeWheelArt("classic"));
});
