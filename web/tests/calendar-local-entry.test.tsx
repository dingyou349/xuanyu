import { renderWorkspace } from "./helpers/render-workspace";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, renderHook, screen } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ publicApi: vi.fn(), nativeInvoke: vi.fn() }));
vi.mock("../src/api", () => ({ publicApi: mocks.publicApi }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.nativeInvoke }));

import { useTechniqueCalculation } from "../src/hooks/useTechniqueCalculation";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import { ModuleResults } from "../src/ModuleResults";

/**
 * 黄历/农历入口在原生端的可达性：
 * nongli/calendar 是纯历法计算（本地 lunar-javascript 引擎），
 * 不得再走 calculate_chart 白名单（旧行为：真机点击报 not yet implemented）。
 */
describe("黄历/农历本地入口（原生可达）", () => {
  beforeEach(() => {
    mocks.publicApi.mockReset();
    mocks.nativeInvoke.mockReset();
    (window as any).__TAURI_INTERNALS__ = {};
  });
  afterEach(() => {
    delete (window as any).__TAURI_INTERNALS__;
  });

  it("原生端点「农历」不调用建盘接口，直接生成客户端盘", () => {
    const openResult = vi.fn();
    const { result } = renderHook(() =>
      useTechniqueCalculation({
        modules: COMPLETE_MODULE_DIRECTORY,
        chart: null as any,
        activeProfile: {
          date: "2026-10-17",
          time: "12:00:00",
          zone: "+08:00",
          latitude: 30,
          longitude: 120,
          gender: "female",
          name: "甲",
          cityName: "台州",
        } as any,
        setKind: vi.fn(),
        setMobileView: vi.fn(),
        setShowTimeEdit: vi.fn(),
        setCoordinatesCollapsed: vi.fn(),
        setWorkspaceWide: vi.fn(),
        setNotice: vi.fn(),
        openResult,
      }),
    );
    act(() => {
      result.current.triggerTechnique("nongli");
    });
    expect(mocks.nativeInvoke).not.toHaveBeenCalled();
    expect(mocks.publicApi).not.toHaveBeenCalled();
    expect(openResult).toHaveBeenCalledTimes(1);
    expect(openResult.mock.calls[0][0].kind).toBe("nongli");
  });

  it("kind=nongli 且结果为空时，结果页本地生成真实月历与老黄历（含 甲子日/寒露）", async () => {
    await renderWorkspace(
      <ModuleResults
        chart={{
          kind: "nongli",
          name: "农历",
          params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00" },
          coreVersion: "client-interactive-1.0",
          calculatedAt: "2026-10-17T00:00:00Z",
          result: {},
        } as any}
      />,
    );
    expect(screen.getByRole("grid", { name: "农历整月网格" })).toBeTruthy();
    expect(screen.getAllByText("甲子").length).toBeGreaterThan(0);
    expect(screen.getAllByText("寒露").length).toBeGreaterThan(0);
    expect(screen.getAllByText("初八").length).toBeGreaterThan(0);
  });

  it("黄历结果页收到目录指定的日子馆视图时，直接显示个性化择日", async () => {
    await renderWorkspace(<ModuleResults variant="rizi" chart={{
      kind: "calendar", name: "黄历", coreVersion: "client-interactive-1.0", calculatedAt: "2026-10-17T00:00:00Z",
      params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00" }, result: {},
    } as any} />);
    expect(await screen.findByLabelText("日子馆事项")).toBeVisible();
  });
});
