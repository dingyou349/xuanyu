import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const { calculateChartNative, invokeAstroPredictiveNative, dialState } = vi.hoisted(() => ({
  calculateChartNative: vi.fn(),
  invokeAstroPredictiveNative: vi.fn(),
  dialState: { emitCursor: false },
}));
vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative, invokeUniversalBackendRpc: vi.fn(), isTauri: () => false }));
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative }));
vi.mock("../src/renderers/germany/uranian/UranianDial.jsx", async () => {
  const React = await import("react");
  return {
    default: ({ rings, onCursorChange }: any) => {
      React.useEffect(() => {
        if (dialState.emitCursor && onCursorChange) onCursorChange([
          { kind: "body", id: "Sun", sep: 0.1, ring: "本命" },
          { kind: "mid", a: "Moon", b: "Sun", sep: 0.15, ring: "本命" },
        ]);
      }, [onCursorChange, rings]);
      return <div aria-label="量化环">{rings.map((r: any) => `${r.label}:${r.points[0]?.lon}`).join("|")}</div>;
    },
  };
});

import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";
import { UranianRectifyPanel } from "../src/renderers/germany/UranianRectifyPanel";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 };
const quant = { tnp: [], midpoints: [], declination: { decls: {}, parallel: [], contraParallel: [] } };

afterEach(() => { dialState.emitCursor = false; cleanup(); localStorage.clear(); vi.resetAllMocks(); vi.useRealTimers(); });

describe("aux-uranian-layer-clock-v313", () => {
  const natal = { kind: "astrology", params, result: { chart: { objects: [{ id: "Sun", lon: 178 }], houses: [{ id: "House1", lon: 0 }] } } };
  beforeEach(() => { dialState.emitCursor = false; });

  it("未选时刻或清空时回到本命时区的此刻，并展示实际叠盘时刻", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-04T00:42:00Z"));
    calculateChartNative.mockImplementation(({ kind }) => Promise.resolve(kind === "astrology" ? { result: { chart: { objects: [{ id: "Sun", lon: 45 }] } } } : { result: { tnp: [] } }));
    invokeAstroPredictiveNative.mockResolvedValue({ methods: [{ method: "secondary", progressedDate: { date: "1990-02-07" }, positions: [{ id: "Sun", lon: 46 }] }] });
    render(<UranianDialPanel natal={natal} quant={quant} params={params} loading={false} error="" />);
    expect(screen.getByText(/出生 1990-01-01 12:00/)).toBeVisible();
    expect(screen.getByText(/弧 0\.0° → 约 0\.0 岁（均日弧）/)).toBeVisible();
    fireEvent.click(screen.getByRole("switch", { name: "行运" }));
    fireEvent.click(screen.getByRole("switch", { name: "次限推运" }));
    expect(screen.getByRole("button", { name: "行运时刻" })).toHaveTextContent("此刻");
    expect(screen.getByRole("button", { name: "推运目标时刻" })).toHaveTextContent("此刻");
    await waitFor(() => expect(screen.getByLabelText("量化环")).toHaveTextContent("行运:45|次限推运:46"));
    expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ date: "2026-11-04", time: "08:42:00" }) }));
    expect(invokeAstroPredictiveNative).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ targetDate: "2026-11-04", targetTime: "08:42:00" }) }));
    expect(screen.getByText(/推至 此刻 2026-11-04 08:42 · 推运日 1990-02-07/)).toBeVisible();
    fireEvent.doubleClick(screen.getByRole("button", { name: "行运时刻" }));
    fireEvent.change(screen.getByLabelText("行运时刻快捷时间"), { target: { value: "20240102123400" } });
    fireEvent.doubleClick(screen.getByRole("button", { name: "推运目标时刻" }));
    fireEvent.change(screen.getByLabelText("推运目标时刻快捷时间"), { target: { value: "20240102030400" } });
    await waitFor(() => expect(invokeAstroPredictiveNative).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ targetDate: "2024-01-02", targetTime: "03:04:00" }) })));
    act(() => vi.setSystemTime(new Date("2026-11-04T01:12:00Z")));
    fireEvent.click(screen.getByRole("button", { name: "行运时刻恢复此刻" }));
    fireEvent.click(screen.getByRole("button", { name: "推运目标时刻恢复此刻" }));
    await waitFor(() => expect(invokeAstroPredictiveNative).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ targetDate: "2026-11-04", targetTime: "09:12:00" }) })));
    expect(calculateChartNative.mock.calls.slice(-2).every(([r]) => r.params.date === "2026-11-04" && r.params.time === "09:12:00")).toBe(true);
    await waitFor(() => expect(screen.getByLabelText("量化环")).toHaveTextContent("行运:45|次限推运:46"));
    expect(screen.getByText(/推至 此刻 2026-11-04 09:12 · 推运日 1990-02-07/)).toBeVisible();
  });
});

describe("aux-uranian-reading-meaning-v313", () => {
  beforeEach(() => { dialState.emitCursor = true; });

  it("指针读数按单星和中点分别提供释义", async () => {
    localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({ openPanels: ["readout"] }));
    calculateChartNative.mockResolvedValue({ result: quant });
    render(<UranianDialPanel natal={{ params, result: { chart: { objects: [{ id: "Sun", lon: 0 }, { id: "Moon", lon: 10 }] } } }} quant={quant} params={params} loading={false} error="" />);
    expect(await screen.findByText("轴 = 太阳 · 0.10°")).toHaveAttribute("title", expect.stringContaining("太阳 · 自我"));
    expect(screen.getByText("轴 = 月亮 / 太阳 · 0.15°")).toHaveAttribute("title", expect.stringContaining("月亮/太阳 · 身与魂"));
  });
});

describe("aux-uranian-rectify-timezone-v313", () => {
  const rowFor = (p: any, points: any[], label: string, date: string) => {
    render(<UranianRectifyPanel params={p} points={points} base={90} orb={1} saKey="naibod" storedEvents={[{ label, date, type: "other" }]} onEvents={vi.fn()} name={id => id || ""} openPanels={["rectify"]} onPanelOpen={vi.fn()} />);
    return within(screen.getByRole("table")).getByText(label).closest("tr")!;
  };

  it("校时事件使用出生时区对应的瞬间，并按该弧度判断命中", () => {
    const localBirth = new Date(1990, 0, 1, 12);
    const zoneHours = -localBirth.getTimezoneOffset() / 60 > 0 ? -12 : 14;
    const zone = zoneHours < 0 ? "-12:00" : "+14:00";
    const birthInstant = Date.UTC(1990, 0, 1, 12) - zoneHours * 3600000, rate = 0.9856473;
    const event = Array.from({ length: 365 }, (_, i) => new Date(2010, 0, i + 1)).find(d =>
      ((d.getTime() - birthInstant) / (86400000 * 365.2422) * rate).toFixed(2) !== ((d.getTime() - localBirth.getTime()) / (86400000 * 365.2422) * rate).toFixed(2));
    expect(event).toBeDefined();
    const referenceArc = (event!.getTime() - birthInstant) / (86400000 * 365.2422) * rate;
    const localArc = (event!.getTime() - localBirth.getTime()) / (86400000 * 365.2422) * rate;
    const sun = referenceArc - Math.sign(localArc - referenceArc) * (1 - Math.abs(localArc - referenceArc) / 2);
    const eventDate = [event!.getFullYear(), String(event!.getMonth() + 1).padStart(2, "0"), String(event!.getDate()).padStart(2, "0")].join("-");
    const row = rowFor({ date: "1990-01-01", time: "12:00:00", zone }, [{ id: "MC", lon: 0 }, { id: "Sun", lon: sun }], "跨时区事件", eventDate);
    expect(row.cells[1]).toHaveTextContent(referenceArc.toFixed(2));
    expect(row.cells[2]).toHaveTextContent("MC → Sun");
  });

  it("档案出生字符串带正号时仍可计算事件弧", () => {
    const expectedArc = (new Date(2010, 0, 6).getTime() - Date.UTC(1990, 0, 1, 12)) / (86400000 * 365.2422) * 0.9856473;
    expect(rowFor({ birth: "+1990/01/01 12:00:00", zone: "+00:00" }, [{ id: "MC", lon: 0 }], "档案事件", "2010-01-06").cells[1]).toHaveTextContent(expectedArc.toFixed(2));
  });

  it("公元前出生以民用历和半小时时区计算", () => {
    const birthInstant = (1721058 - 5.5 / 24 - 2440587.5) * 86400000;
    const expectedArc = (new Date(2010, 0, 6).getTime() - birthInstant) / (86400000 * 365.2422) * 0.9856473;
    expect(rowFor({ date: "0001-01-01", time: "12:00:00", ad: -1, zone: "+05:30" }, [{ id: "MC", lon: 0 }], "古代事件", "2010-01-06").cells[1]).toHaveTextContent(expectedArc.toFixed(2));
  });

  it("缺少出生时区时不以浏览器时区代算", () => {
    const row = rowFor({ date: "1990-01-01", time: "12:00:00" }, [{ id: "MC", lon: 0 }], "缺时区", "2010-01-06");
    expect(row.cells[1]).toHaveTextContent("—");
    expect(row.cells[2]).toHaveTextContent("无命中");
  });
});
