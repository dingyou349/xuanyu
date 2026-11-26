import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative: vi.fn(), invokeUniversalBackendRpc: vi.fn(), isTauri: () => false,
}));

import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 };
const natal = { params, result: { chart: { objects: [{ id: "Sun", lon: 0 }, { id: "Moon", lon: 30 }] } } };
const quant = { tnp: [], declination: { decls: {}, parallel: [], contraParallel: [] } };

function mount(chartParams: typeof params = params) {
  localStorage.setItem("horosa.uranian.dial.v1", JSON.stringify({
    activeRightTab: "solararc", showDiffList: true, openPanels: ["diff"], diffTargetAge: 30,
  }));
  return render(<UranianDialPanel natal={{ ...natal, params: chartParams }} quant={quant} params={chartParams} loading={false} error="" />);
}

afterEach(() => { cleanup(); localStorage.clear(); vi.useRealTimers(); });

it("区分全、半、倍弧与折叠，并随目标年龄标记命中项", () => {
  mount();
  const table = screen.getByRole("table", { name: "太阳弧到期差值表" });
  const pairRows = () => within(table).getAllByRole("row").filter(row =>
    within(row).queryByText("太阳") && within(row).queryByText("月亮"));
  const mainRow = (label: string) => pairRows().find(row =>
    within(row).queryByText(label) && !within(row).queryByLabelText("对侧折叠"))!;
  const full = mainRow("全");
  const half = mainRow("半");
  const doubled = mainRow("倍");
  expect(full).toHaveTextContent("30.00");
  expect(full).toHaveTextContent("30.4");
  expect(within(full).getByLabelText("命中目标年龄")).toBeVisible();
  expect(within(half).getByLabelText("未命中目标年龄")).toBeVisible();
  expect(within(doubled).getByLabelText("未命中目标年龄")).toBeVisible();
  expect(pairRows().some(row => within(row).queryByLabelText("对侧折叠"))).toBe(true);

  fireEvent.change(screen.getByRole("spinbutton", { name: "目标年龄" }), { target: { value: "61" } });
  expect(within(full).getByLabelText("未命中目标年龄")).toBeVisible();
  expect(within(doubled).getByLabelText("命中目标年龄")).toBeVisible();
});

it("可按当前年龄填充并按弧或到期年龄排序", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-04T13:30:00Z"));
  mount();
  fireEvent.click(screen.getByRole("button", { name: /按当前年龄填充/ }));
  expect(screen.getByRole("spinbutton", { name: "目标年龄" })).toHaveValue(36.8);
  const table = screen.getByRole("table", { name: "太阳弧到期差值表" });
  const numericColumn = (column: number) => within(table).getAllByRole("row").slice(1)
    .map(row => Number(within(row).getAllByRole("cell")[column].textContent));
  fireEvent.click(within(table).getByRole("button", { name: "按弧度排序" }));
  const arcs = numericColumn(2);
  expect(arcs).toEqual([...arcs].sort((a, b) => a - b));
  fireEvent.click(within(table).getByRole("button", { name: "按到期年龄排序" }));
  const ages = numericColumn(4);
  expect(ages).toEqual([...ages].sort((a, b) => a - b));
});

it("当前年龄按出生时区折算，缺失或无效出生资料时不填充", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("1990-01-19T00:00:00Z"));
  mount({ ...params, time: "00:00:00", zone: "+14:00" });
  expect(screen.getByRole("button", { name: /按当前年龄填充/ })).toHaveTextContent("（0.1）");
  cleanup();
  localStorage.clear();
  mount({ ...params, time: "00:00:00", zone: "-12:00" });
  expect(screen.getByRole("button", { name: /按当前年龄填充/ })).toHaveTextContent("（0.0）");
  cleanup();
  localStorage.clear();
  mount({ ...params, time: "" });
  expect(screen.getByRole("button", { name: /按当前年龄填充/ })).toBeDisabled();
  cleanup();
  localStorage.clear();
  mount({ ...params, zone: "invalid" });
  expect(screen.getByRole("button", { name: /按当前年龄填充/ })).toBeDisabled();
});
