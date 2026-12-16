import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AstroInfoDeck } from "../src/renderers/astro/AstroInfoDeck";
import { AstroEgyptDecanPanel, type EgyptPanelState } from "../src/renderers/astroEgypt/AstroEgyptDecanPanel";

const request = vi.hoisted(() => vi.fn());
vi.mock("../src/platform/mundane/nativeRequest", async importActual => ({
  ...(await importActual<typeof import("../src/platform/mundane/nativeRequest")>()),
  default: request,
}));

function makeChart(date: string, jd: number) {
  return {
    params: { date, time: "12:00:00", zone: "+08:00", latitude: 31.2, longitude: 121.5 },
    result: { chart: { objects: [{ id: "Asc", lon: 99 }], houses: [], date: { jd, utcoffset: { value: 8 } } } },
  };
}
function deferred() {
  let resolve!: (value: any) => void, reject!: (error: Error) => void;
  const promise = new Promise<any>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const response = (date: string) => ({ Result: { egyptianCalendar: { siriusRising: date } } });
const open = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));
const civil = () => screen.getByLabelText("埃及民用历结果");

beforeEach(() => { request.mockReset(); localStorage.clear(); });

describe("埃及民用历请求与切盘同步", () => {
  it("离开后重新进入民用历时补取当前盘，并丢弃离开前的回包", async () => {
    const old = deferred(), current = deferred();
    request.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
    render(<AstroEgyptDecanPanel chartData={makeChart("1990-01-01", 2447892.5)} referenceLayout />);
    open("民用历");
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    expect(JSON.parse(request.mock.calls[0][1].body)).toMatchObject({ date: "1990-01-01", time: "12:00:00", zone: "+08:00", lat: 31.2, lon: 121.5 });
    open("旬名录"); open("民用历");
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    await act(async () => old.resolve(response("1990-07-01")));
    expect(civil()).not.toHaveTextContent("1990-07-01");
    await act(async () => current.resolve(response("1990-07-02")));
    expect(civil()).toHaveTextContent("1990-07-02");
  });

  it("切换命盘时不显示旧盘天狼偕日升，旧请求迟到也不能覆盖新盘", async () => {
    const a = deferred(), b = deferred();
    request.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
    const { rerender } = render(<AstroEgyptDecanPanel chartData={makeChart("1990-01-01", 2447892.5)} referenceLayout />);
    open("民用历");
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    rerender(<AstroEgyptDecanPanel chartData={makeChart("2000-01-01", 2451544.5)} referenceLayout />);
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
    request.mockResolvedValueOnce(response("1990-07-01")).mockRejectedValueOnce(new Error("offline"));
    const { rerender } = render(<AstroEgyptDecanPanel chartData={makeChart("1990-01-01", 2447892.5)} referenceLayout />);
    open("民用历");
    await waitFor(() => expect(civil()).toHaveTextContent("1990-07-01"));
    rerender(<AstroEgyptDecanPanel chartData={makeChart("2000-01-01", 2451544.5)} referenceLayout />);
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    expect(within(civil()).queryByText("1990-07-01")).toBeNull();
    expect(civil()).toHaveTextContent("暂无数据");
  });

  it("离开信息页时丢弃未完成请求，回到同一盘后复用已完成结果", async () => {
    const old = deferred(), current = deferred();
    request.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
    const currentChart = makeChart("1990-01-01", 2447892.5);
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
});

describe("埃及信息页状态持久与恢复", () => {
  const chart = makeChart("1990-01-01", 2447892.5);

  it("离开埃及信息页再返回时保留子页和输入", () => {
    render(<AstroInfoDeck chartData={chart} />);
    fireEvent.click(screen.getByRole("tab", { name: /^埃及$/ }));
    open("数字占");
    fireEvent.change(screen.getByLabelText("希腊名字"), { target: { value: "αβ" } });
    fireEvent.change(screen.getByLabelText("Petosiris月日"), { target: { value: "17" } });
    fireEvent.click(screen.getByRole("tab", { name: /^信息$/ }));
    expect(screen.queryByRole("textbox", { name: "希腊名字" })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /^埃及$/ }));
    expect(screen.getByRole("tab", { name: "数字占" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("希腊名字")).toHaveValue("αβ");
    expect(screen.getByLabelText("Petosiris月日")).toHaveValue(17);
  });

  it("离开时丢弃未完成请求，重新挂载同一盘时复用已完成的民用历", async () => {
    const old = deferred(), current = deferred();
    request.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
    let saved: EgyptPanelState | undefined;
    const save = (state: EgyptPanelState) => { saved = state; };
    const view = render(<AstroEgyptDecanPanel chartData={chart} onStateChange={save} />);
    open("民用历");
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    view.rerender(<AstroEgyptDecanPanel chartData={chart} active={false} onStateChange={save} />);
    await act(async () => old.resolve(response("1990-07-01")));
    expect(civil()).not.toHaveTextContent("1990-07-01");
    view.rerender(<AstroEgyptDecanPanel chartData={chart} onStateChange={save} />);
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    await act(async () => current.resolve(response("1990-07-02")));
    expect(civil()).toHaveTextContent("1990-07-02");
    view.unmount();
    render(<AstroEgyptDecanPanel chartData={chart} initialState={saved} onStateChange={save} />);
    expect(screen.getByRole("tab", { name: "民用历" })).toHaveAttribute("aria-selected", "true");
    expect(civil()).toHaveTextContent("1990-07-02");
    expect(request).toHaveBeenCalledTimes(2);
  });
});
