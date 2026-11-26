import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LuoPanDial } from "../src/renderers/LuoPanDial";
import { chooseSelectValue } from "./helpers/select";

beforeEach(() => {
  localStorage.clear();
  if (!window.ResizeObserver) {
    window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as any;
  }
  const ctx = new Proxy({}, {
    get(_target, key) { return key === "measureText" ? () => ({ width: 0 }) : typeof key === "symbol" ? undefined : () => undefined; },
    set() { return true; },
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as any);
});

describe("风水参考工作台", () => {
  it("主盘优先展示，其他工作台仍可切换并保留主盘流派", async () => {
    render(<LuoPanDial />);
    expect(screen.getByTestId("fengshui-pane-engine")).not.toHaveAttribute("hidden");
    expect(screen.queryByRole("tablist", { name: "风水工作台分区" })).toBeNull();

    chooseSelectValue("风水画布与理气流派", "xuankong");
    expect(screen.getByRole("combobox", { name: "风水画布与理气流派" })).toHaveAttribute("data-value", "xuankong");
    chooseSelectValue("风水工作台", "three");
    expect(screen.getByTestId("fengshui-pane-three")).not.toHaveAttribute("hidden");
    chooseSelectValue("风水工作台", "engine");
    expect(screen.getByTestId("fengshui-pane-engine")).not.toHaveAttribute("hidden");
    await waitFor(() => expect(screen.getByRole("combobox", { name: "风水画布与理气流派" })).toHaveAttribute("data-value", "xuankong"));
  });

  it("理气数值选项和分段控制更新同一张盘，切换画布后保留设置", async () => {
    render(<LuoPanDial />);
    chooseSelectValue("风水画布与理气流派", "xuankong");
    const chart = document.querySelector(".horosa-fengshui-liqi-chart")!;
    const original = chart.textContent;
    expect(screen.getByRole("radio", { name: "下卦(正向)" })).toHaveAttribute("aria-checked", "true");
    chooseSelectValue("元运", "8");
    await waitFor(() => expect(chart.textContent).not.toBe(original));
    fireEvent.click(screen.getByRole("radio", { name: "替卦(兼向)" }));
    expect(screen.getByRole("combobox", { name: "替星方案" })).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "下卦(正向)" }));
    expect(screen.queryByRole("combobox", { name: "替星方案" })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "替卦(兼向)" }));

    chooseSelectValue("风水画布与理气流派", "naqi");
    chooseSelectValue("风水画布与理气流派", "xuankong");
    expect(screen.getByRole("combobox", { name: "元运" })).toHaveAttribute("data-value", "8");
    expect(screen.getByRole("radio", { name: "替卦(兼向)" })).toHaveAttribute("aria-checked", "true");
  });

  it("画布和辅助工作台的选择控件保留实际参数与空值", async () => {
    render(<LuoPanDial />);
    expect(screen.getByRole("combobox", { name: "标记类型" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "房屋中心" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("radio", { name: "2044-2124" }));
    expect(screen.getByRole("radio", { name: "2044-2124" })).toHaveAttribute("aria-checked", "true");
    chooseSelectValue("盘面样式", "bagua-24");
    await waitFor(() => expect(screen.getByRole("combobox", { name: "盘面样式" })).toHaveValue("bagua-24"));

    chooseSelectValue("风水工作台", "three");
    chooseSelectValue("三技法八宅法脉", "sanyuan");
    expect(screen.getByRole("combobox", { name: "三技法八宅法脉" })).toHaveAttribute("data-value", "sanyuan");
    fireEvent.click(screen.getByRole("tab", { name: "大玄空挨星" }));
    chooseSelectValue("三技法1宫形势", "qu");
    chooseSelectValue("三技法1宫形势", "");
    expect(screen.getByRole("combobox", { name: "三技法1宫形势" })).toHaveAttribute("data-value", "");

    chooseSelectValue("风水工作台", "remainder");
    chooseSelectValue("风水其余流派", "luopan");
    chooseSelectValue("风水参数 工具", "degToShan");
    expect(screen.getByRole("combobox", { name: "风水参数 工具" })).toHaveAttribute("data-value", "degToShan");

    chooseSelectValue("风水工作台", "geometry");
    chooseSelectValue("选择标记类型", "kitchen");
    expect(screen.getByRole("combobox", { name: "选择标记类型" })).toHaveAttribute("data-value", "kitchen");
  });
});
