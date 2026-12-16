import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { Chart } from "../src/types";
import { CalendarAlmanacBoard } from "../src/renderers/calendar/CalendarAlmanacBoard";
import { ZeriBoard } from "../src/renderers/zeri/ZeriBoard";
import { GuaSymBoard } from "../src/renderers/auxiliary/GuaSymBoard";
import { BaziPithyBoard } from "../src/renderers/auxiliary/BaziPithyBoard";
import { SpaceChartWorkspace } from "../src/renderers/space/SpaceChartWorkspace";

const nativeMock = vi.hoisted(() => vi.fn());
vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative: nativeMock,
  invokeUniversalBackendRpc: vi.fn().mockRejectedValue(new Error("offline")),
  isTauri: () => false,
}));

beforeEach(() => {
  localStorage.clear();
  nativeMock.mockReset().mockResolvedValue({
    result: {
      chart: {
        date: { jd: 2447892.6666666665 },
        geo: { lat: 30, lon: 120 },
        objects: [
          { id: "Sun", lon: 280.5, lat: 0, lonspeed: 1, house: "House10" },
          { id: "Moon", lon: 125.25, lat: 1.5, lonspeed: 13, house: "House5" },
        ],
      },
      aspects: { normalAsp: {} },
      lots: [],
    },
  });
});

const SAMPLE_CHART = {
  kind: "calendar",
  name: "测试",
  coreVersion: "test",
  calculatedAt: "2026-05-01T12:00:00Z",
  params: {
    date: "2026-05-01",
    time: "12:00:00",
    zone: "+08:00",
    latitude: 31.23,
    longitude: 121.47,
    gender: "male",
    hsys: 1,
    zodiacal: 0,
    options: { center: "geo" },
  },
  result: {
    center: "geo",
    jd: 2447892.6666666665,
    eps: 23.44,
    bodies: [
      { id: "Sun", lon: 280.5, lat: 0, dist: 1.0 },
      { id: "Moon", lon: 125.25, lat: 1.5, dist: 0.0026 },
    ],
    orbits: {},
  },
} as Chart;

describe("Batch 5 · 工具板块与 3D 星盘双身份工作台", () => {
  it("黄历（CalendarAlmanacBoard）提供简明解读 ↔ 专业研盘切换，且 zeriMode 不重复套壳", () => {
    const { unmount } = render(<CalendarAlmanacBoard chart={SAMPLE_CHART} />);
    expect(screen.getByTestId("calendar-dual-studio")).toHaveAttribute("data-studio-mode", "plain");
    expect(screen.getByTestId("calendar-plain-deck")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    expect(screen.getByTestId("calendar-dual-studio")).toHaveAttribute("data-studio-mode", "pro");
    expect(screen.queryByTestId("calendar-plain-deck")).toBeNull();
    unmount();

    render(<CalendarAlmanacBoard chart={SAMPLE_CHART} zeriMode />);
    expect(screen.queryByTestId("calendar-dual-studio")).toBeNull();
  });

  it("多术择日（ZeriBoard）提供选书指南简明解读与 10 分册同步切换", () => {
    render(<ZeriBoard dateStr="2026-05-01" timeStr="12:00" zone="+08:00" />);
    expect(screen.getByTestId("zeri-dual-studio")).toHaveAttribute("data-studio-mode", "plain");
    expect(screen.getByTestId("zeri-plain-deck").textContent).toContain("天星择日分册");

    fireEvent.click(screen.getByText("奇门择日"));
    expect(screen.getByTestId("zeri-plain-deck").textContent).toContain("奇门择日分册");
  });

  it("传统辅助速查（八卦类象 / 八字规则）挂载统一双身份顶栏与导读卡", () => {
    const { unmount } = render(<GuaSymBoard />);
    expect(screen.getByTestId("cntradition-guasym-dual-studio")).toBeInTheDocument();
    expect(screen.getByTestId("cntradition-guasym-plain-deck")).toBeInTheDocument();
    unmount();

    render(<BaziPithyBoard />);
    expect(screen.getByTestId("cntradition-bazipithy-dual-studio")).toBeInTheDocument();
    expect(screen.getByTestId("cntradition-bazipithy-plain-deck")).toBeInTheDocument();
  });

  it("3D 星盘（SpaceChartWorkspace）复用 renderWorkbench 提供双身份切换与专业天体坐标联动表", () => {
    render(<SpaceChartWorkspace chart={SAMPLE_CHART} onRecalculate={vi.fn()} />);
    expect(screen.getByTestId("space-dual-studio")).toHaveAttribute("data-studio-mode", "plain");
    expect(screen.getByTestId("space-plain-deck")).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "3D 天体坐标速查联动表" })).toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    expect(screen.getByTestId("space-dual-studio")).toHaveAttribute("data-studio-mode", "pro");
    const proTable = screen.getByRole("table", { name: "3D 天体坐标速查联动表" });
    expect(proTable.textContent).toContain("太阳");
    expect(proTable.textContent).toContain("摩羯10°30′");
    expect(proTable.textContent).toContain("月亮");
    expect(proTable.textContent).not.toContain("[object Object]");
  });
});
