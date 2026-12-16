import { afterEach, describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { LuoPanDial } from "../src/renderers/luopan/LuoPanDial";

/**
 * 风水户型盘（严禁造假口径）：
 * 1. 不得以「模拟 2 居室平面图」冒充户型底图，未上传时显示明确空状态；
 * 2. 不得预置任何标记或写死吉凶方位；标记方位必须由点击坐标真实计算；
 * 3. 不得保留 alert() 死按钮。
 */

function uploadFloorPlan() {
  const input = screen.getByLabelText("上传户型图文件") as HTMLInputElement;
  const file = new File([new Uint8Array([137, 80, 78, 71])], "plan.png", { type: "image/png" });
  fireEvent.change(input, { target: { files: [file] } });
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("风水户型盘：底图与标记不得造假", () => {
  it("默认不渲染模拟户型平面图与写死吉凶结论", () => {
    render(<LuoPanDial />);
    expect(screen.queryByText(/客厅 \/ 玄关/)).toBeNull();
    expect(screen.queryByText(/主卧 \(生旺\)/)).toBeNull();
    expect(screen.queryByText(/厨房 \(火\)/)).toBeNull();
    expect(screen.queryByText(/卫浴 \(水\)/)).toBeNull();
    expect(screen.queryByText(/次卧 \/ 阳台/)).toBeNull();
    expect(screen.queryByText(/旺气位|旺水位|平气/)).toBeNull();
    expect(screen.queryByLabelText("户型图堪舆底图")).toBeNull();
    expect(screen.queryByText("真北 (0°)")).toBeNull();
  });

  it("未上传户型图时显示明确的未上传状态", () => {
    render(<LuoPanDial />);
    expect(screen.getByText("未上传户型图")).toBeTruthy();
  });

  it("默认不预置任何标记", () => {
    render(<LuoPanDial />);
    fireEvent.click(screen.getByRole("button", { name: "轻量方位标注" }));
    expect(document.querySelectorAll(".floorplan-marker-badge")).toHaveLength(0);
    // 判定页在无标记时只能明确说明尚未放置
    fireEvent.click(screen.getByText("判定"));
    expect(screen.getByText("当前还没有放置任何标记。")).toBeTruthy();
  });

  it("拖拽死按钮已移除（不再以 alert 冒充功能）", () => {
    render(<LuoPanDial />);
    expect(screen.queryByRole("button", { name: "拖拽" })).toBeNull();
  });

  it("无户型图时放置标记不会凭空产生标记（避免伪造底图上的坐标）", () => {
    render(<LuoPanDial />);
    fireEvent.click(screen.getByRole("button", { name: "轻量方位标注" }));
    fireEvent.click(within(screen.getByRole("toolbar", { name: "户型标注工具栏（简化几何）" })).getByRole("button", { name: "放置标记" }));
    expect(document.querySelectorAll(".floorplan-marker-badge")).toHaveLength(0);
  });

  it("上传真实户型图后，标记方位由点击坐标计算（顶部正中 → 正北 坎宫）", async () => {
    render(<LuoPanDial />);
    fireEvent.click(screen.getByRole("button", { name: "轻量方位标注" }));
    uploadFloorPlan();

    const svg = await screen.findByLabelText("户型图堪舆底图");
    Object.defineProperty(svg, "getBoundingClientRect", {
      value: () => ({
        left: 0,
        top: 0,
        width: 340,
        height: 340,
        right: 340,
        bottom: 340,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }),
    });
    fireEvent.click(within(screen.getByRole("toolbar", { name: "户型标注工具栏（简化几何）" })).getByRole("button", { name: "放置标记" }));
    fireEvent.click(svg, { clientX: 170, clientY: 0 });

    expect(document.querySelectorAll(".floorplan-marker-badge")).toHaveLength(1);

    fireEvent.click(screen.getByText("判定"));
    await waitFor(() => {
      expect(screen.getByText(/入户门 \(气\)：正北 坎宫（坐标 170,0）/)).toBeTruthy();
    });

    const NativeURL = globalThis.URL;
    const createObjectURL = vi.fn((_blob: Blob) => "blob:test-floorplan");
    vi.stubGlobal("URL", class extends NativeURL { static createObjectURL = createObjectURL; static revokeObjectURL = vi.fn(); });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    fireEvent.click(screen.getByRole("button", { name: "矢量 SVG" }));
    const exported = createObjectURL.mock.calls[0][0];
    const serialized = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(exported);
    });
    const exportedDoc = new DOMParser().parseFromString(serialized, "image/svg+xml");
    expect(exportedDoc.documentElement.textContent).toContain("入户门 (气)");
    expect(exportedDoc.querySelector('circle[cx="170"][cy="0"]')).not.toBeNull();
  });
});
