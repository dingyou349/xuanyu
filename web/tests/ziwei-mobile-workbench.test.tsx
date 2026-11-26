import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ZiWeiStudio } from "../src/components/result/ZiWeiStudio";
import type { Chart } from "../src/types";

it("手机以盘面为主，并保留参数与判读的选择", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const names = ["命宫", "父母宫", "福德宫", "田宅宫", "官禄宫", "交友宫", "迁移宫", "疾厄宫", "财帛宫", "子女宫", "夫妻宫", "兄弟宫"];
  const ganzi = ["甲子", "乙丑", "丙寅", "丁卯", "戊辰", "己巳", "庚午", "辛未", "壬申", "癸酉", "甲戌", "乙亥"];
  const chart = {
    kind: "ziwei", name: "测试命盘", coreVersion: "test", calculatedAt: "",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", longitude: 120, latitude: 30, gender: "male" },
    result: { chart: { gender: "male", yearGan: "己", yearZi: "巳", houses: names.map((name, index) => ({
      name, ganzi: ganzi[index], isLife: index === 0, direction: [5 + index * 10, 14 + index * 10],
      starsMain: [{ name: index === 0 ? "紫微" : "天机" }],
    })) } },
  } as Chart;
  const view = render(<ZiWeiStudio chart={chart} />);
  try {
    expect(screen.getByRole("button", { name: "命宫，地支子" })).toBeVisible();
    expect(screen.queryByRole("tab", { name: "运限" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "紫微参数" }));
    const settings = screen.getByRole("dialog", { name: "紫微参数" });
    const others = within(settings).getByRole("checkbox", { name: "显示杂曜" });
    const initial = others.getAttribute("aria-checked") ?? String((others as HTMLInputElement).checked);
    fireEvent.click(others);
    const changed = others.getAttribute("aria-checked") ?? String((others as HTMLInputElement).checked);
    expect(changed).not.toBe(initial);
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "紫微参数" }));
    expect(within(screen.getByRole("dialog", { name: "紫微参数" })).getByRole("checkbox", { name: "显示杂曜" }))
      .toHaveAttribute("aria-checked", changed);
    fireEvent.click(within(screen.getByRole("dialog", { name: "紫微参数" })).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "父母宫，地支丑" }));
    fireEvent.click(screen.getByRole("button", { name: "紫微判读" }));
    const details = screen.getByRole("dialog", { name: "紫微判读" });
    expect(within(details).getByRole("heading", { name: "父母宫" })).toBeVisible();
    fireEvent.click(within(details).getByRole("tab", { name: "运限" }));
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "紫微判读" }));
    expect(within(screen.getByRole("dialog", { name: "紫微判读" })).getByRole("tab", { name: "运限" }))
      .toHaveAttribute("aria-selected", "true");
    fireEvent.click(within(screen.getByRole("dialog", { name: "紫微判读" })).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "放大盘面" }));
    expect(screen.getByRole("button", { name: "适合屏幕" })).toBeVisible();
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
});
