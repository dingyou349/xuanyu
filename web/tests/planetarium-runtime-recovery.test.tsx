import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlanetariumMain } from "../src/planetarium/PlanetariumMain";

const sceneModuleLoaded = vi.hoisted(() => vi.fn());
vi.mock("../src/planetarium/PlanetariumBabylon", () => {
  sceneModuleLoaded();
  return { default: () => <div>三维场景已就绪</div> };
});

afterEach(() => {
  document.querySelectorAll('script[data-xuanyu-babylon="1"]').forEach((script) => script.remove());
  delete (window as any).BABYLON;
  vi.restoreAllMocks();
});

describe("天文馆运行时恢复", () => {
  it("允许在运行时脚本执行前导入真实的场景与渲染器", async () => {
    delete (window as any).BABYLON;
    const scene = await vi.importActual<typeof import("../src/planetarium/PlanetariumBabylon")>("../src/planetarium/PlanetariumBabylon");
    expect(scene.default).toBeTypeOf("function");
  });

  it("在 Babylon 脚本传输期间预载场景模块，等脚本就绪后再挂载", async () => {
    render(<PlanetariumMain active />);
    const script = document.querySelector('script[data-xuanyu-babylon="1"]')!;
    try {
      await waitFor(() => expect(sceneModuleLoaded).toHaveBeenCalledTimes(1));
      expect(screen.queryByText("三维场景已就绪")).toBeNull();
    } finally {
      (window as any).BABYLON = {};
      fireEvent.load(script);
    }
    expect(await screen.findByText("三维场景已就绪")).toBeTruthy();
  });
  it("脚本失败后移除失效节点，重试能重新加载", async () => {
    const instance = new PlanetariumMain({});
    const first = instance.loadBabylonRuntime();
    const failed = document.querySelector('script[data-xuanyu-babylon="1"]')!;
    fireEvent.error(failed);
    await expect(first).rejects.toThrow();
    expect(document.querySelector('script[data-xuanyu-babylon="1"]')).toBeNull();

    const retry = instance.loadBabylonRuntime();
    const next = document.querySelector('script[data-xuanyu-babylon="1"]')!;
    expect(next).not.toBe(failed);
    (window as any).BABYLON = {};
    fireEvent.load(next);
    await expect(retry).resolves.toBeUndefined();
  });

  it("加载失败时提供重新尝试，并在成功后进入三维场景", async () => {
    vi.spyOn(PlanetariumMain.prototype, "loadBabylonRuntime")
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(undefined);
    render(<PlanetariumMain active />);
    const button = await screen.findByRole("button", { name: "重新加载三维场景" });
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByText("三维场景已就绪")).toBeTruthy());
    expect(screen.queryByText(/三维渲染核心载入失败/)).toBeNull();
  });
});
