import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { BaZiLuckFlowPanel } from "../src/renderers/BaZiLuckFlowPanel";
import { fetchBaziNativeFlow } from "../src/renderers/baziNativeFlowBridge";

vi.mock("../src/renderers/baziNativeFlowBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/renderers/baziNativeFlowBridge")>()),
  fetchBaziNativeFlow: vi.fn(),
}));

const chart = {
  fourColumns: { day: { stem: { cell: "乙" } } },
  nongli: { clockTime: "1990-01-01 12:00:00" },
  direction: [{
    startYear: 2020, age: 31, mainDirect: { ganzi: "壬午" },
    subDirect: [{ ganzi: "庚子", flowMonths: [
      { year: 2020, month: 2, day: 4, term: "立春", ganzi: "庚寅" },
      { year: 2020, month: 3, day: 5, term: "惊蛰", ganzi: "辛卯" },
    ] }],
  }],
};

const dayRows = (year: number, month: number) => Array.from({ length: 28 }, (_, i) => ({
  year, month, day: i + 1, ganzi: "甲子",
}));
const hourRows = (year: number, month: number, day: number) => Array.from({ length: 12 }, () => ({
  year, month, day, ganzi: "甲子",
}));

afterEach(() => vi.resetAllMocks());

describe("八字流盘加载时的稳定布局", () => {
  it("切换未访问的流月时，流日和流时保留位置，直到真实结果到达", async () => {
    const pending: Array<{ month: number; resolve: (rows: ReturnType<typeof dayRows>) => void }> = [];
    vi.mocked(fetchBaziNativeFlow).mockImplementation((kind, params) => {
      if (kind === "days" && params.month! >= 3) {
        return new Promise((resolve) => pending.push({ month: params.month!, resolve }));
      }
      if (kind === "days") return Promise.resolve(dayRows(params.year, params.month!));
      if (kind === "hours") return Promise.resolve(hourRows(params.year, params.month!, params.day!));
      throw new Error("fixture supplies flow months");
    });

    render(<BaZiLuckFlowPanel baziResult={chart} />);
    // The initial flow also requests March; resolve it to establish a complete first month.
    await waitFor(() => expect(pending).toHaveLength(1));
    await act(async () => pending.shift()!.resolve(dayRows(2020, 3)));
    await screen.findByRole("radiogroup", { name: "流时" });
    const panel = screen.getByRole("region", { name: "八字五级流盘" });
    expect(within(panel).getByLabelText("当前流盘路径")).toHaveTextContent("子时");
    fireEvent.click(within(panel).getByRole("radio", { name: /^丑时/ }));
    expect(within(panel).getByLabelText("当前流盘路径")).toHaveTextContent("丑时");

    fireEvent.click(screen.getByRole("radio", { name: /^惊蛰 3\/5 / }));
    await waitFor(() => expect(pending).toHaveLength(2));
    expect(within(panel).getByRole("status", { name: "流日计算中" })).toBeTruthy();
    expect(within(panel).getByRole("status", { name: "流时计算中" })).toBeTruthy();
    expect(within(panel).getByLabelText("当前流盘路径")).not.toHaveTextContent("丑时");
    expect(within(panel).queryByRole("radiogroup", { name: "流日" })).toBeNull();
    expect(within(panel).queryByRole("radiogroup", { name: "流时" })).toBeNull();

    await act(async () => pending.forEach(({ month, resolve }) => resolve(dayRows(2020, month))));
    expect(await screen.findByRole("radio", { name: /^3\/5 / })).toHaveAttribute("aria-checked", "true");
    expect(await screen.findByRole("radiogroup", { name: "流时" })).toBeTruthy();
    expect(within(panel).queryByRole("status", { name: "流日计算中" })).toBeNull();
  });

  it("切换未访问的流日时保留流时位置，失败时显示明确状态", async () => {
    let rejectHour: ((error: Error) => void) | undefined;
    vi.mocked(fetchBaziNativeFlow).mockImplementation((kind, params) => {
      if (kind === "days") return Promise.resolve(dayRows(params.year, params.month!));
      if (kind === "hours" && params.day === 5) {
        return new Promise((_resolve, reject) => { rejectHour = reject; });
      }
      if (kind === "hours") return Promise.resolve(hourRows(params.year, params.month!, params.day!));
      throw new Error("fixture supplies flow months");
    });

    render(<BaZiLuckFlowPanel baziResult={chart} />);
    await screen.findByRole("radiogroup", { name: "流时" });
    fireEvent.click(screen.getByRole("radio", { name: /^2\/5 / }));
    await waitFor(() => expect(rejectHour).toBeDefined());
    expect(screen.getByRole("status", { name: "流时计算中" })).toBeTruthy();
    expect(screen.queryByRole("radiogroup", { name: "流时" })).toBeNull();
    await act(async () => rejectHour!(new Error("calendar unavailable")));
    expect(await screen.findByRole("status", { name: "流时暂不可用" })).toBeTruthy();
    expect(screen.queryByRole("status", { name: "流时计算中" })).toBeNull();
  });
});
