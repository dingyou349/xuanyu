import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";
import { FengshuiEngineWorkspacePanel } from "../src/renderers/FengshuiEngineWorkspacePanel";
import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { clearModuleAISnapshot } from "../src/platform/fengshui/moduleAiSnapshot.js";

/**
 * 风水纳气盘法 / 八卦阳宅法画布（ fengshuiEngine 接线）行为验收：
 *  - fail-closed：未选流派不建画布；未上传户型图时全部标注控件禁用、不生成任何标记；
 *  - 真实几何：上传 → 框选 → 划线/放标记 → 判定按扇区表给出真实方位（实在值断言，
 *    数值来源为 SECTORS/naqiRules 金标场景，见 parity 测试）；
 *  - 无假交互：禁用按钮点击无副作用；空盘判定只显示真实空态，不给方位结论；
 *  - AI 快照：房屋框完成（=  rect.active）才注册；退回空态/卸载注销。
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

function selectSchool(value: string) {
  chooseSelectValue("风水画布与理气流派", value);
}

/** 快捷条与左栏卡片存在同名按钮（对齐）：一律取全部匹配项。 */
const allButtons = (name: string) => screen.getAllByRole("button", { name }) as HTMLButtonElement[];

async function uploadFloorPlan() {
  const input = screen.getByLabelText("上传户型图文件（纳气画布）") as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File(["fake-png"], "plan.png", { type: "image/png" })] } });
  await waitFor(() => {
    expect(screen.getByLabelText("画布状态").textContent).toContain("图片已加载");
  });
}

async function drawHouseRect() {
  fireEvent.click(allButtons("框选房屋")[0]);
  const canvas = screen.getByLabelText("风水户型图画布");
  const point = (type: string, x: number, y: number) =>
    new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, button: 0 });
  act(() => { canvas.dispatchEvent(point("mousedown", 50, 50)); });
  act(() => { canvas.dispatchEvent(point("mousemove", 450, 450)); });
  act(() => { window.dispatchEvent(point("mouseup", 450, 450)); });
  await waitFor(() => {
    expect(screen.getByLabelText("画布状态").textContent).toContain("房屋框已完成");
  });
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
  clearModuleAISnapshot("fengshui");
  installCanvasStub();
  vi.stubGlobal("Image", FakeImage as any);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("风水引擎画布 · 纳气盘法 / 八卦阳宅法", () => {
  it("画布页签支持方向键并保留画布节点", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    const canvas = await screen.findByLabelText("风水户型图画布");
    const first = screen.getByRole("tab", { name: "完整画布" });
    const next = screen.getByRole("tab", { name: "完整判定" });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    await waitFor(() => expect(next.getAttribute("aria-selected")).toBe("true"));
    expect(document.activeElement).toBe(next);
    expect(document.querySelector("canvas")).toBe(canvas);
    const panel = document.getElementById(next.getAttribute("aria-controls") || "");
    expect(panel?.getAttribute("role")).toBe("tabpanel");
    expect(panel?.getAttribute("aria-labelledby")).toBe(next.id);
  });

  it("默认进入纳气盘法（对齐 school:'naqi'）：画布建立、明确空态、无假结果", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    expect(screen.getByRole("combobox", { name: "风水画布与理气流派" })).toHaveAttribute("data-value", "naqi");
    await waitFor(() => expect(document.querySelector("canvas")).toBeTruthy());
    const workspace = screen.getByTestId("fengshui-canvas-body").querySelector(".xy-workbench")!;
    expect(workspace).toHaveAttribute("data-workbench-columns", "split");
    expect(Array.from(workspace.children)).toHaveLength(2);
    expect(workspace.children[0]).toHaveClass("fengshui-canvas-settings");
    expect(workspace.children[1].querySelector(".xuanyu-fengshui-canvas-right")).toBeTruthy();
    expect(screen.getByText("上传户型图后开始操作")).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText("画布状态").textContent).toContain("请上传户型图开始。"));
    // 未上传底图：所有标注动作仍禁用（真实门槛），且不起任何快照。
    for (const b of allButtons("框选房屋")) expect(b.disabled).toBe(true);
    expect(collectAiSnapshots()).toEqual([]);
  });

  it("选择纳气盘法：画布建立、空态明确；无图时全部标注交互禁用（fail-closed）", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    selectSchool("naqi");
    await waitFor(() => expect(document.querySelector("canvas")).toBeTruthy());
    expect(screen.getByText("上传户型图后开始操作")).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText("画布状态").textContent).toContain("请上传户型图开始。"));

    // 无图：框选/划线/放置/导出全部禁用；点击无副作用（按钮真禁用，非假交互）
    for (const name of ["框选房屋", "在图上画入户门方向", "放置标记", "导出 PNG", "重置视图", "＋", "−"]) {
      const matched = allButtons(name);
      expect(matched.length, `${name} 至少一个按钮`).toBeGreaterThan(0);
      for (const b of matched) expect(b.disabled, `${name} 必须禁用`).toBe(true);
    }
    for (const b of allButtons("上传户型图")) expect(b.disabled).toBe(false);
    expect(collectAiSnapshots()).toEqual([]);

    // 判定页签：空盘只给真实空态，不臆造方位/评级
    fireEvent.click(screen.getByRole("tab", { name: "完整判定" }));
    expect(screen.getByText("暂无标记，请先放置。")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/北\(坎\)|南\(离\)/);
  });

  it("画布滑块保留禁用门槛，并以键盘更新引擎读数", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    const rotation = screen.getByRole("slider", { name: "矩形旋转角度" });
    expect(rotation).toBeDisabled();
    await uploadFloorPlan();
    expect(rotation).toBeEnabled();
    fireEvent.keyDown(rotation, { key: "ArrowRight" });
    expect(rotation).toHaveValue("0.5");
    expect(screen.getByText("矩形旋转角度 0.5°")).toBeInTheDocument();
    const opacity = screen.getByRole("slider", { name: "盘透明度" });
    fireEvent.keyDown(opacity, { key: "ArrowRight" });
    expect(screen.getByText("透明度 35%")).toBeInTheDocument();
  });

  it("两种完整画布可输入原图坐标添加真实标记，并保留撤销", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    const apply = screen.getByRole("button", { name: "按原图坐标放置" });
    expect(apply).toBeDisabled();
    await uploadFloorPlan();
    await drawHouseRect();
    // jsdom 的画布回落为 320×320，800×600 的底图以 0.368 缩放并居中。
    // 将旧用例验证为正北的画布点 (250,100) 转成原图坐标，确保两种入口落在同一点。
    const northX = String((250 - 12.8) / 0.368);
    const northY = String((100 - 49.6) / 0.368);
    const x = screen.getByLabelText("完整画布横向坐标");
    const y = screen.getByLabelText("完整画布纵向坐标");
    fireEvent.change(x, { target: { value: "801" } });
    fireEvent.change(y, { target: { value: northY } });
    expect(apply).toBeDisabled();
    fireEvent.change(x, { target: { value: northX } });
    fireEvent.click(apply);
    fireEvent.click(screen.getByRole("tab", { name: "完整判定" }));
    expect(screen.getByLabelText("标记判定列表")).toHaveTextContent("北(坎) · 水位");
    expect(screen.getByRole("button", { name: /选择标记.*入户门/ })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(allButtons("撤销")[0]);
    expect(screen.getByText("暂无标记，请先放置。")).toBeTruthy();

    selectSchool("bagua");
    fireEvent.click(screen.getByRole("tab", { name: "完整画布" }));
    fireEvent.change(screen.getByLabelText("正北方向"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "父" }));
    fireEvent.change(screen.getByLabelText("完整画布横向坐标"), { target: { value: northX } });
    fireEvent.change(screen.getByLabelText("完整画布纵向坐标"), { target: { value: northY } });
    fireEvent.click(screen.getByRole("button", { name: "按原图坐标放置" }));
    fireEvent.click(screen.getByRole("tab", { name: "完整卦象" }));
    expect(screen.getByLabelText("八卦阳宅卦象")).toHaveTextContent("天水讼");
    fireEvent.click(screen.getByRole("tab", { name: "完整画布" }));
    fireEvent.click(screen.getByRole("button", { name: "厨房灶" }));
    fireEvent.change(screen.getByLabelText("完整画布横向坐标"), { target: { value: "700" } });
    fireEvent.change(screen.getByLabelText("完整画布纵向坐标"), { target: { value: northY } });
    fireEvent.click(screen.getByRole("button", { name: "按原图坐标放置" }));
    fireEvent.click(screen.getByRole("tab", { name: "完整卦象" }));
    const father = screen.getByRole("button", { name: /选择标记 父/ });
    expect(father).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(father);
    expect(father).toHaveAttribute("aria-pressed", "true");
  });

  it("纳气盘法：上传→框选→放置标记→判定按扇区给出真实方位与冲突", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    selectSchool("naqi");
    await waitFor(() => expect(document.querySelector("canvas")).toBeTruthy());
    await uploadFloorPlan();
    for (const b of allButtons("框选房屋")) expect(b.disabled).toBe(false);
    await drawHouseRect();

    // 放一处入户门（默认标记类型）：盘心=房屋正中(250,250)，落点(250,100)=正北
    fireEvent.click(allButtons("放置标记")[0]);
    clickCanvas(250, 100);
    await waitFor(() => expect(screen.getByLabelText("画布状态").textContent).toContain("标记已放置。"));

    fireEvent.click(screen.getByRole("tab", { name: "完整判定" }));
    await waitFor(() => {
      const list = screen.getByLabelText("标记判定列表");
      expect(list.textContent).toContain("入户门");
      expect(list.textContent).toContain("北(坎) · 水位");     // 扇区表：337.5°-22.5° 为北(坎)水（当期）
      expect(list.textContent).toContain("冲突");               // 门属气位，落在水位 → 真实冲突判定（列表标签=「冲突」）
    });
    const marker = screen.getByRole("button", { name: /选择标记.*入户门/ });
    expect(marker.tagName).toBe("BUTTON");
    fireEvent.click(marker);
    expect(marker.getAttribute("aria-pressed")).toBe("true");
    // 评分环与快照：起盘（房屋框完成）后注册 fengshui.naqi-canvas
    await waitFor(() => expect(collectAiSnapshots().map((s) => s.id)).toContain("fengshui.naqi-canvas"));
    const snap = collectAiSnapshots().find((s) => s.id === "fengshui.naqi-canvas")!;
    expect(snap.text).toContain("| 1. | 入户门 | 1·北(坎)·水位 | 位置冲突 |");
    expect(snap.text).toContain("[吉凶评分]");

    // 删除标记 → 列表回到真实空态
    fireEvent.click(screen.getAllByRole("button", { name: "删除" })[0]);
    await waitFor(() => expect(screen.getByText("暂无标记，请先放置。")).toBeTruthy());
  });

  it("八卦阳宅法：选角色→图上点→自动判 64 卦（乾上坎下=天水讼， composeHexagram）", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    selectSchool("bagua");
    await waitFor(() => expect(document.querySelector("canvas")).toBeTruthy());
    await uploadFloorPlan();
    await drawHouseRect();

    // 正北方向 0°（盘旋转=正北）
    fireEvent.change(screen.getByLabelText("正北方向"), { target: { value: "0" } });
    // 父（本命卦乾）落正北（坎位）→ 天水讼
    fireEvent.click(screen.getByRole("button", { name: "父" }));
    clickCanvas(250, 100);
    fireEvent.click(screen.getByRole("tab", { name: "完整卦象" }));
    await waitFor(() => {
      const panel = screen.getByLabelText("八卦阳宅卦象");
      expect(panel.textContent).toContain("父");
      expect(panel.textContent).toContain("天水讼");
      expect(panel.textContent).toContain("居北");
    });
    // 厨房灶格局：放东北 → 真实四类象判词（非空串）
    fireEvent.click(screen.getByRole("tab", { name: "完整画布" }));
    fireEvent.click(screen.getByRole("button", { name: "厨房灶" }));
    clickCanvas(350, 100);
    fireEvent.click(screen.getByRole("tab", { name: "完整卦象" }));
    await waitFor(() => {
      const panel = screen.getByLabelText("八卦阳宅卦象");
      expect(panel.textContent).toContain("厨房灶");
    });
    // 快照 id 为八卦画布专用
    await waitFor(() => expect(collectAiSnapshots().map((s) => s.id)).toContain("fengshui.bagua-canvas"));
    expect(collectAiSnapshots().map((s) => s.id)).not.toContain("fengshui.naqi-canvas");
  });

  it("切换流派保活：切到理气派再切回，房屋框与标记不丢（ display:none 保活语义）", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    selectSchool("naqi");
    await waitFor(() => expect(document.querySelector("canvas")).toBeTruthy());
    await uploadFloorPlan();
    await drawHouseRect();
    fireEvent.click(allButtons("放置标记")[0]);
    clickCanvas(250, 100);
    await waitFor(() => expect(screen.getByLabelText("画布状态").textContent).toContain("标记已放置。"));

    selectSchool("qiankun");
    expect(screen.getByTestId("fengshui-canvas-body").style.display).toBe("none");     // 画布派保活（隐藏不卸载）
    expect(screen.getByTestId("fengshui-liqi-workspace-host").style.display).not.toBe("none");
    selectSchool("naqi");
    expect(screen.getByTestId("fengshui-canvas-body").style.display).not.toBe("none");
    await waitFor(() => expect(screen.getByLabelText("画布状态").textContent).toContain("标记已放置。"));
    fireEvent.click(screen.getByRole("tab", { name: "完整判定" }));
    await waitFor(() => expect(screen.getByLabelText("标记判定列表").textContent).toContain("北(坎) · 水位"));
  });
});
