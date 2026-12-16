import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { JinKouBoard } from "../src/renderers/jinkou/JinKouBoard";
import { chooseSelectOption } from "./helpers/select";

vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative: vi.fn().mockRejectedValue(new Error("offline")) }));

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
  cityName: "测试", options: { difen: "auto", yuejiang: "auto", zhanshi: "auto", timeBasis: "direct" } };
const result = { difen: "午", yuejiang: "丑", zhanshi: "午", ganzhi: { day: "丙寅" },
  rows: [{ label: "人元", ganZhi: "甲", content: "甲", element: "木", power: "旺", isYong: true }] };

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("手机先显示课盘，参数和判读抽屉保留当前选择并能起课", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const recalculate = vi.fn();
  const chart = { kind: "jinkou", params, result };
  render(<JinKouBoard result={result} chartParams={params} sourceChart={chart} onRecalculate={recalculate} />);

  expect(screen.getByLabelText("金口诀课盘")).toBeVisible();
  expect(screen.queryByRole("dialog", { name: "金口诀参数" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "放大盘面" }));
  expect(screen.getByRole("button", { name: "适合屏幕" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "金口诀参数" }));
  let settings = screen.getByRole("dialog", { name: "金口诀参数" });
  chooseSelectOption("金口诀地分", "辰");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "金口诀参数" }));
  settings = screen.getByRole("dialog", { name: "金口诀参数" });
  expect(within(settings).getByRole("combobox", { name: "金口诀地分" })).toHaveTextContent("辰");
  fireEvent.click(within(settings).getByRole("button", { name: "起课" }));
  expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({ options: expect.objectContaining({ difen: "辰" }) }));
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));

  fireEvent.click(screen.getByRole("button", { name: "金口诀判读" }));
  let details = screen.getByRole("dialog", { name: "金口诀判读" });
  fireEvent.click(within(details).getByRole("tab", { name: "神煞" }));
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "金口诀判读" }));
  details = screen.getByRole("dialog", { name: "金口诀判读" });
  expect(within(details).getByRole("tab", { name: "神煞" })).toHaveAttribute("aria-selected", "true");
  fireEvent.keyDown(details, { key: "Escape" });
  expect(screen.queryByRole("dialog", { name: "金口诀判读" })).toBeNull();
});
