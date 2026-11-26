import React from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AstroInfoDeck } from "../src/renderers/AstroInfoDeck";
import { AstroEgyptDecanPanel, type EgyptPanelState } from "../src/renderers/astroEgypt/AstroEgyptDecanPanel";

const request = vi.hoisted(() => vi.fn());
vi.mock("../src/platform/mundane/nativeRequest", async importActual => ({
  ...(await importActual<typeof import("../src/platform/mundane/nativeRequest")>()), default: request,
}));
const chart = {
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 31.2, longitude: 121.5 },
  result: { chart: { objects: [{ id: "Asc", lon: 99 }], houses: [], date: { jd: 2447892.5, utcoffset: { value: 8 } } } },
};
function deferred() {
  let resolve!: (value: any) => void;
  const promise = new Promise<any>(yes => { resolve = yes; });
  return { promise, resolve };
}
const response = (date: string) => ({ Result: { egyptianCalendar: { siriusRising: date } } });
beforeEach(() => { request.mockReset(); localStorage.clear(); });

it("离开埃及信息页再返回时保留子页和输入", () => {
  render(<AstroInfoDeck chartData={chart} />);
  fireEvent.click(screen.getByRole("tab", { name: /^埃及$/ }));
  fireEvent.click(screen.getByRole("tab", { name: "数字占" }));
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
  const old = deferred(); const current = deferred();
  request.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
  let saved: EgyptPanelState | undefined;
  const save = (state: EgyptPanelState) => { saved = state; };
  const view = render(<AstroEgyptDecanPanel chartData={chart} onStateChange={save} />);
  fireEvent.click(screen.getByRole("tab", { name: "民用历" }));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  view.rerender(<AstroEgyptDecanPanel chartData={chart} active={false} onStateChange={save} />);
  await act(async () => old.resolve(response("1990-07-01")));
  expect(screen.getByLabelText("埃及民用历结果")).not.toHaveTextContent("1990-07-01");
  view.rerender(<AstroEgyptDecanPanel chartData={chart} onStateChange={save} />);
  await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  await act(async () => current.resolve(response("1990-07-02")));
  expect(screen.getByLabelText("埃及民用历结果")).toHaveTextContent("1990-07-02");
  view.unmount();
  render(<AstroEgyptDecanPanel chartData={chart} initialState={saved} onStateChange={save} />);
  expect(screen.getByRole("tab", { name: "民用历" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByLabelText("埃及民用历结果")).toHaveTextContent("1990-07-02");
  expect(request).toHaveBeenCalledTimes(2);
});
