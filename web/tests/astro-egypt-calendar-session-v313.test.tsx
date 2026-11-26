import React from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AstroEgyptDecanPanel, type EgyptPanelState } from "../src/renderers/astroEgypt/AstroEgyptDecanPanel";

const request = vi.hoisted(() => vi.fn());
vi.mock("../src/platform/mundane/nativeRequest", async (importActual) => ({
  ...(await importActual<typeof import("../src/platform/mundane/nativeRequest")>()),
  default: request,
}));

function chart(date: string, jd: number) {
  return {
    params: { date, time: "12:00:00", zone: "+08:00", latitude: 31.2, longitude: 121.5 },
    result: { chart: { objects: [{ id: "Asc", lon: 99 }], houses: [], date: { jd, utcoffset: { value: 8 } } } },
  };
}
function deferred() {
  let resolve!: (value: any) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<any>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function response(date: string) { return { Result: { egyptianCalendar: { siriusRising: date } } }; }
function open(name: string) { fireEvent.click(screen.getByRole("tab", { name })); }
function civil() { return screen.getByLabelText("埃及民用历结果"); }
beforeEach(() => { request.mockReset(); localStorage.clear(); });

it("离开后重新进入民用历时补取当前盘，并丢弃离开前的回包", async () => {
  const old = deferred(); const current = deferred();
  request.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
  render(<AstroEgyptDecanPanel chartData={chart("1990-01-01", 2447892.5)} referenceLayout />);
  open("民用历");
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  const body = JSON.parse(request.mock.calls[0][1].body);
  expect(body).toMatchObject({ date: "1990-01-01", time: "12:00:00", zone: "+08:00", lat: 31.2, lon: 121.5 });
  open("旬名录"); open("民用历");
  await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  await act(async () => old.resolve(response("1990-07-01")));
  expect(civil()).not.toHaveTextContent("1990-07-01");
  await act(async () => current.resolve(response("1990-07-02")));
  expect(civil()).toHaveTextContent("1990-07-02");
});

it("切换命盘时不显示旧盘天狼偕日升，旧请求迟到也不能覆盖新盘", async () => {
  const a = deferred(); const b = deferred();
  request.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
  const { rerender } = render(<AstroEgyptDecanPanel chartData={chart("1990-01-01", 2447892.5)} referenceLayout />);
  open("民用历");
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  rerender(<AstroEgyptDecanPanel chartData={chart("2000-01-01", 2451544.5)} referenceLayout />);
  await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  expect(JSON.parse(request.mock.calls[1][1].body).date).toBe("2000-01-01");
  await act(async () => b.resolve(response("2000-07-02")));
  expect(civil()).toHaveTextContent("2000-07-02");
  expect(civil()).toHaveTextContent(/本盘生日在其前 \d+ 日/);
  expect(screen.queryByLabelText("埃及民用历锚点")).toBeNull();
  await act(async () => a.resolve(response("1990-07-01")));
  expect(civil()).toHaveTextContent("2000-07-02");
  expect(civil()).not.toHaveTextContent("1990-07-01");
});

it("新盘请求失败时不沿用已完成的旧盘结果", async () => {
  request.mockResolvedValueOnce(response("1990-07-01"));
  request.mockRejectedValueOnce(new Error("offline"));
  const { rerender } = render(<AstroEgyptDecanPanel chartData={chart("1990-01-01", 2447892.5)} referenceLayout />);
  open("民用历");
  await waitFor(() => expect(civil()).toHaveTextContent("1990-07-01"));
  rerender(<AstroEgyptDecanPanel chartData={chart("2000-01-01", 2451544.5)} referenceLayout />);
  await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  expect(within(civil()).queryByText("1990-07-01")).toBeNull();
  expect(civil()).toHaveTextContent("未取数");
});

it("离开信息页时丢弃未完成请求，回到同一盘后复用已完成结果", async () => {
  const old = deferred(); const current = deferred();
  request.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
  const currentChart = chart("1990-01-01", 2447892.5);
  let saved: EgyptPanelState | undefined;
  const save = (state: EgyptPanelState) => { saved = state; };
  const view = render(<AstroEgyptDecanPanel chartData={currentChart} referenceLayout onStateChange={save} />);
  open("民用历");
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  view.rerender(<AstroEgyptDecanPanel chartData={currentChart} referenceLayout active={false} onStateChange={save} />);
  await act(async () => old.resolve(response("1990-07-01")));
  expect(civil()).not.toHaveTextContent("1990-07-01");
  view.rerender(<AstroEgyptDecanPanel chartData={currentChart} referenceLayout onStateChange={save} />);
  await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  await act(async () => current.resolve(response("1990-07-02")));
  expect(civil()).toHaveTextContent("1990-07-02");
  view.unmount();
  render(<AstroEgyptDecanPanel chartData={currentChart} referenceLayout initialState={saved} onStateChange={save} />);
  expect(screen.getByRole("tab", { name: "民用历" })).toHaveAttribute("aria-selected", "true");
  expect(civil()).toHaveTextContent("1990-07-02");
  expect(request).toHaveBeenCalledTimes(2);
});
