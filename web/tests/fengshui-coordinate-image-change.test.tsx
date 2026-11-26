import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FengshuiEngineWorkspacePanel } from "../src/renderers/FengshuiEngineWorkspacePanel";

class FakeImage {
  width = 800;
  height = 600;
  naturalWidth = 800;
  naturalHeight = 600;
  complete = true;
  private currentSrc = "";
  onload: (() => void) | null = null;
  set src(value: string) { this.currentSrc = value; this.onload?.(); }
  get src() { return this.currentSrc; }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("更换底图会清空尚未提交的原图坐标", async () => {
  const ctx = new Proxy({}, {
    get: (_target, key) => typeof key === "symbol" ? undefined : key === "measureText" ? () => ({ width: 0 }) : () => undefined,
    set: () => true,
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as any);
  vi.stubGlobal("Image", FakeImage as any);
  render(<FengshuiEngineWorkspacePanel />);
  const upload = screen.getByLabelText("上传户型图文件（引擎工作台）");
  fireEvent.change(upload, { target: { files: [new File(["first"], "first.png", { type: "image/png" })] } });
  await waitFor(() => expect(screen.getByLabelText("画布状态")).toHaveTextContent("图片已加载"));
  const x = screen.getByLabelText("完整画布横向坐标") as HTMLInputElement;
  const y = screen.getByLabelText("完整画布纵向坐标") as HTMLInputElement;
  fireEvent.change(x, { target: { value: "123" } });
  fireEvent.change(y, { target: { value: "456" } });
  fireEvent.change(upload, { target: { files: [new File(["second"], "second.png", { type: "image/png" })] } });
  await waitFor(() => {
    expect(x).toHaveValue(null);
    expect(y).toHaveValue(null);
  });
  expect(screen.getByRole("button", { name: "按原图坐标放置" })).toBeDisabled();
});
