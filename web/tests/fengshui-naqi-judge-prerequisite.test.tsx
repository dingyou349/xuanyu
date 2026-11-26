import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FengshuiEngineWorkspacePanel } from "../src/renderers/FengshuiEngineWorkspacePanel";
import { __resetAiSnapshots } from "../src/ai/snapshotRegistry";

/**
 * P4 真实判定前置：
 *  - 空盘（无房屋框/无标记/无门向）绝不显示 scoreNaqi 的默认 100 分/「吉」；
 *  - 判定页明确「未取数：需要先完成纳气盘/门向」；
 *  - 输入齐全后显示真实评分环与来源标注。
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

class FakeImage {
  width = 800;
  height = 600;
  naturalWidth = 800;
  naturalHeight = 600;
  complete = true;
  onload: (() => void) | null = null;
  set src(_value: string) { if (this.onload) this.onload(); }
  get src() { return "data:image/png;base64,"; }
}

const allButtons = (name: string) => screen.getAllByRole("button", { name }) as HTMLButtonElement[];

async function uploadFloorPlan() {
  const input = screen.getByLabelText("上传户型图文件（引擎工作台）") as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File(["fake-png"], "plan.png", { type: "image/png" })] } });
  await waitFor(() => expect(screen.getByLabelText("画布状态").textContent).toContain("图片已加载"));
}

async function drawHouseRect() {
  fireEvent.click(allButtons("框选房屋")[0]);
  const canvas = screen.getByLabelText("风水户型图画布");
  const point = (type: string, x: number, y: number) =>
    new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, button: 0 });
  act(() => { canvas.dispatchEvent(point("mousedown", 50, 50)); });
  act(() => { canvas.dispatchEvent(point("mousemove", 450, 450)); });
  act(() => { window.dispatchEvent(point("mouseup", 450, 450)); });
  await waitFor(() => expect(screen.getByLabelText("画布状态").textContent).toContain("房屋框已完成"));
}

function clickCanvas(x: number, y: number) {
  const canvas = screen.getByLabelText("风水户型图画布");
  act(() => {
    canvas.dispatchEvent(new MouseEvent("mousedown", { clientX: x, clientY: y, bubbles: true, button: 0 }));
    window.dispatchEvent(new MouseEvent("mouseup", { clientX: x, clientY: y, bubbles: true, button: 0 }));
  });
}

beforeEach(() => {
  localStorage.clear();
  __resetAiSnapshots();
  installCanvasStub();
  vi.stubGlobal("Image", FakeImage as any);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("风水纳气判定 · 真实输入前置", () => {
  it("空盘判定页只显示「未取数」，不显示默认 100 分/吉", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    await waitFor(() => expect(document.querySelector("canvas")).toBeTruthy());
    fireEvent.click(screen.getByRole("tab", { name: "完整判定" }));

    expect(screen.getAllByText(/未取数：需要先完成纳气盘\/门向/).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText("吉凶评分环")).toBeNull();
    expect(document.body.textContent).not.toMatch(/吉凶评级：吉 · 100 分/);
    expect(document.body.textContent).not.toContain("综合 100 分");
    // 空盘仍保留真实空态（不拿通用判词填充）
    expect(screen.getByText("暂无标记，请先放置。")).toBeTruthy();
  });

  it("房屋框 + 门向 + 标记齐全后显示真实评分环与来源", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    await waitFor(() => expect(document.querySelector("canvas")).toBeTruthy());
    fireEvent.click(screen.getByRole("tab", { name: "完整判定" }));

    await uploadFloorPlan();
    await drawHouseRect();
    fireEvent.change(screen.getByLabelText("单元门真北角度"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("入户门方向"), { target: { value: "90" } });

    fireEvent.click(allButtons("放置标记")[0]);
    clickCanvas(250, 100);

    await waitFor(() => {
      const rings = screen.getAllByLabelText("吉凶评分环");
      expect(rings.length).toBeGreaterThan(0);
      expect(rings[0].textContent).toMatch(/\d+/);
    });
    expect(screen.getAllByText(/吉凶评级：/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/来源：本地 naqiRules\.scoreNaqi \/ gradeOf 实算/).length).toBeGreaterThan(0);
    // 有真实输入后不再显示「未取数：需要先完成纳气盘/门向」的评分门槛卡
    expect(document.body.textContent).not.toContain("未取数：需要先完成纳气盘/门向");
  });
});
