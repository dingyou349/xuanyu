import { renderWorkspace } from "./helpers/render-workspace";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, renderHook, screen } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ nativeInvoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.nativeInvoke }));

const publicApiMock = vi.hoisted(() => vi.fn());
vi.mock("../src/api", () => ({ publicApi: publicApiMock }));

import { ModuleResults } from "../src/ModuleResults";
import { useTechniqueCalculation } from "../src/hooks/useTechniqueCalculation";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import { syntheticAstrology } from "./fixtures/syntheticNatalResponses";

/**
 * 模块目录里的推运/派生 kind 在原生端（Tauri）必须改走已有的原生面板，
 * 而不是旧的"后端结果块"（那些块在原生端恒为空 → 死入口）。
 * 每个面板自带原生 RPC（astro_predictive_native / western/timing），由本命参数真实计算。
 */
const baseChart = (kind: string) => ({
  kind,
  name: kind,
  params: {
    date: "2000-01-01",
    time: "12:00:00",
    zone: "+08:00",
    latitude: 30,
    longitude: 120,
    gender: "female",
  },
  coreVersion: "v1",
  calculatedAt: "2026-10-17",
  result: {},
}) as any;

const CASES: Array<[string, RegExp]> = [
  ["solararc", /太阳弧推运/],
  ["planetaryarc", /行星弧/],
  ["solarreturn", /太阳返照/],
  ["lunarreturn", /月亮返照/],
  ["profection", /小限法/],
  ["secondary", /次限／三限／次要推运/],
  ["zodiacalrelease", /黄道星释/],
];

describe("推运/派生 kind 的原生面板路由（模块目录入口）", () => {
  beforeEach(() => {
    mocks.nativeInvoke.mockReset();
    mocks.nativeInvoke.mockImplementation(async (command, args) => {
      if (command === "pc_operation") {
        const input = args.request.params;
        return {
          coreVersion: "fixture",
          receivedAt: "2026-10-17T00:00:00Z",
          response: { ResultCode: 0, Result: syntheticAstrology({ ...input, lat: 30, lon: 120 }) },
        };
      }
      return { ResultCode: 0, Result: {} };
    });
    (window as any).__TAURI_INTERNALS__ = {};
  });
  afterEach(() => {
    delete (window as any).__TAURI_INTERNALS__;
  });

  for (const [kind, marker] of CASES) {
    it(`${kind} 在原生端渲染真实面板而非空的后端结果块`, async () => {
      await renderWorkspace(<ModuleResults chart={baseChart(kind)} />);
      expect((await screen.findAllByText(marker, {}, { timeout: 10000 })).length).toBeGreaterThan(0);
      expect(mocks.nativeInvoke).toHaveBeenCalledWith("pc_operation",
        { request: expect.objectContaining({ operation: "astro.chart" }) });
    });
  }

  describe("派生盘 kind：面板按 kind 预选方法（谐波/龙首/迁移）", () => {
    for (const kind of ["harmonic", "draconic", "relocation"]) {
      it(`${kind} 在原生端渲染派生面板并以该 kind 作为初始方法`, async () => {
        const { container } = await renderWorkspace(<ModuleResults chart={baseChart(kind)} />);
        const select = container.querySelector("select") as HTMLSelectElement | null;
        expect(select, "派生面板应有方法选择器").toBeTruthy();
        expect(select!.value).toBe(kind);
      });
    }
  });

  describe("入口建盘：不经过 calculate_chart 白名单", () => {
    const cases = ["solararc", "planetaryarc", "solarreturn", "lunarreturn", "profection", "secondary", "zodiacalrelease", "harmonic", "draconic", "relocation"];
    for (const kind of cases) {
      it(`${kind} 在原生端直接生成客户端盘（不再报 not yet implemented）`, () => {
        const openResult = vi.fn();
        const { result } = renderHook(() =>
          useTechniqueCalculation({
            modules: COMPLETE_MODULE_DIRECTORY,
            chart: null as any,
            activeProfile: {
              date: "2000-01-01", time: "12:00:00", zone: "+08:00",
              latitude: 30, longitude: 120, gender: "female", name: "甲", cityName: "台州",
            } as any,
            setKind: vi.fn(), setMobileView: vi.fn(), setShowTimeEdit: vi.fn(),
            setCoordinatesCollapsed: vi.fn(), setWorkspaceWide: vi.fn(),
            setNotice: vi.fn(), openResult,
          }),
        );
        act(() => { result.current.triggerTechnique(kind); });
        expect(mocks.nativeInvoke).not.toHaveBeenCalled();
        expect(publicApiMock).not.toHaveBeenCalled();
        expect(openResult.mock.calls[0][0].kind).toBe(kind);
      });
    }
  });
});
