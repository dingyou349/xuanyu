import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LuoPanDial } from "../src/renderers/LuoPanDial";
import { __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { chooseSelectValue } from "./helpers/select";

/**
 * P4 风水默认工作台与伪输入清理：
 *  - 默认首屏 = 纳气盘工作台（school:'naqi'），三派/十六派/简化几何各自分区；
 *  - 简化几何画布不再预置 58.5 / 120.0，角度显示「未设置」；
 *  - 本简化画布不提供的盘法/盘面样式/吸附明确禁用并指向真实工作台；
 *  - 快捷坞按钮直接打开对应真实工作台并选定流派。
 */

function installCanvasStub() {
  const ctx = new Proxy({}, {
    get(_target, key) {
      if (key === "measureText") return () => ({ width: 0 });
      if (typeof key === "symbol") return undefined;
      return () => undefined;
    },
    set() { return true; },
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as any);
}

beforeEach(() => {
  localStorage.clear();
  __resetAiSnapshots();
  installCanvasStub();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("风水 P4 · 默认工作台与分区", () => {
  it("默认落在纳气盘工作台；其余工作台保留但隐藏", async () => {
    render(<LuoPanDial />);
    expect(screen.getByRole("combobox", { name: "风水工作台" })).toHaveAttribute("data-value", "engine");
    expect(screen.getByTestId("fengshui-pane-engine").hidden).toBe(false);
    expect(screen.getByTestId("fengshui-pane-three").hidden).toBe(true);
    expect(screen.getByTestId("fengshui-pane-remainder").hidden).toBe(true);
    expect(screen.getByTestId("fengshui-pane-geometry").hidden).toBe(true);
    // 默认流派 = 纳气（ FengShuiMain 口径），而非空选择。
    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: "风水画布与理气流派" })).toHaveAttribute("data-value", "naqi");
    });
  });

  it("简化几何画布不再预置示例角度；本画布不提供的盘法/样式/吸附禁用且无虚假拖动提示", () => {
    render(<LuoPanDial />);
    const geometry = screen.getByTestId("fengshui-pane-geometry");

    const unit = within(geometry).getByLabelText("单元门真北角度 (0-360°)") as HTMLInputElement;
    const door = within(geometry).getByLabelText("入户门方向 (0-360°)") as HTMLInputElement;
    expect(unit.value).toBe("");
    expect(door.value).toBe("");
    const chip = geometry.querySelector(".angle-status-chip")!;
    expect(chip.textContent).toContain("单元门");
    expect(chip.textContent).toContain("入户门");
    expect(chip.textContent!.match(/未设置/g)?.length).toBe(2);

    // 未实现盘法：禁用并写明「本简化画布不绘制」并指向真实工作台（隐藏分区用文本定位，getByRole 默认排除隐藏树）
    for (const name of ["八宅盘法（用完整技法页签）", "玄空飞星盘法（用引擎工作台）", "综合廿四山罗盘（用源码工作台）"]) {
      const btn = within(geometry).getByText(name).closest("button") as HTMLButtonElement;
      expect(btn.disabled).toBe(true);
    }

    // 未实现控件：不出现旧「盘面样式」下拉，也不宣称「拖动可调整」
    expect(within(geometry).queryByText("盘面样式")).toBeNull();
    expect(within(geometry).queryByText("点击画布放置，拖动可调整位置。")).toBeNull();
    expect(within(geometry).getByText(/不支持拖动调整/)).toBeTruthy();
    const snapBtn = within(geometry).getByText(/吸附 \/ 拖拽标记（用引擎画布）/).closest("button") as HTMLButtonElement;
    expect(snapBtn.disabled).toBe(true);
  });

  it("快捷坞直接跳转真实工作台并选定流派，不再空转", async () => {
    render(<LuoPanDial />);
    const openGeometry = () => chooseSelectValue("风水工作台", "geometry");

    openGeometry();
    fireEvent.click(screen.getByRole("button", { name: /八宅吉凶（完整技法）/ }));
    expect(screen.getByTestId("fengshui-pane-three").hidden).toBe(false);
    expect(screen.getByRole("tab", { name: "八宅派" }).getAttribute("aria-selected")).toBe("true");

    openGeometry();
    fireEvent.click(screen.getByRole("button", { name: /玄空飞星（理气）/ }));
    expect(screen.getByTestId("fengshui-pane-engine").hidden).toBe(false);
    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: "风水画布与理气流派" })).toHaveAttribute("data-value", "xuankong");
    });

    openGeometry();
    fireEvent.click(screen.getByRole("button", { name: /二十四山（罗盘）/ }));
    expect(screen.getByTestId("fengshui-pane-remainder").hidden).toBe(false);
    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: "风水其余流派" })).toHaveAttribute("data-value", "luopan");
    });
  });
});
