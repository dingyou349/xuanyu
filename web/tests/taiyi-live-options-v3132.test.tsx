import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { computeTaiyiPan } from "../src/platform/taiyi/compute";
import { TaiYiNativeBoard } from "../src/renderers/taiyi/TaiYiNativeBoard";

const api = vi.hoisted(() => ({ publicApi: vi.fn() }));
vi.mock("../src/api", () => api);

const date = "2026-10-17";
const time = "12:00:00";
const chart = {
  kind: "taiyi",
  params: { date, time, options: { style: 3, tn: 0, sex: 1 } },
};

async function choose(label: string, option: string) {
  fireEvent.click(screen.getByRole("combobox", { name: label }));
  const item = await screen.findByRole("option", { name: option });
  fireEvent.pointerDown(item, { pointerType: "mouse" });
  fireEvent.click(item);
}

function summary(style: number, tn: number) {
  const { pan, ok } = computeTaiyiPan({ date, time, style, tn });
  expect(ok).toBe(true);
  return pan.kook.text;
}

describe("太乙离线盘跟随面板的当前选择", () => {
  beforeEach(() => {
    api.publicApi.mockReset();
    api.publicApi.mockRejectedValue(new Error("离线"));
  });

  it("嵌套存档选项不覆盖切换后的计类、积年法和命法性别", async () => {
    const clock = summary(3, 0);
    const annual = summary(0, 0);
    const annualOtherMethod = summary(0, 2);
    expect(new Set([clock, annual, annualOtherMethod]).size).toBe(3);

    render(<TaiYiNativeBoard chart={chart} />);
    await screen.findByTestId("taiyi-backend-degraded");
    const section = screen.getByTestId("taiyi-stage");
    expect(within(section).getByText(clock)).toBeTruthy();

    await choose("太乙计类", "年计太乙");
    await waitFor(() => expect(within(section).getByText(annual)).toBeTruthy());
    await choose("太乙积年法", "太乙淘金歌");
    await waitFor(() => expect(within(section).getByText(annualOtherMethod)).toBeTruthy());

    await choose("太乙计类", "太乙命法");
    await choose("太乙命法性别", "女");
    fireEvent.click(screen.getByRole("tab", { name: "命法" }));
    const life = screen.getByLabelText("太乙命法命局");
    await waitFor(() => expect(within(life).getByText("女")).toBeTruthy());
    expect(api.publicApi).toHaveBeenLastCalledWith(
      "/charts/calculate", "POST", expect.objectContaining({ params: expect.objectContaining({ gender: "female" }) }),
    );
  });
});
