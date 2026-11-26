import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/moduleForm/completeModuleDirectory";
import { sanitizeCalculateBody } from "../src/platform/calculateContractParams";
import { useTechniqueCalculation } from "../src/hooks/useTechniqueCalculation";

const api = vi.hoisted(() => ({ publicApi: vi.fn() }));
vi.mock("../src/api", async (original) => ({ ...(await original<typeof import("../src/api")>()), publicApi: api.publicApi }));

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
  gender: "male", hsys: 0, zodiacal: 0, options: { seed: 19900101, question: "测试",
    castNumbers: "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16", direction: "RTL", reconciler: false } };
const chart = { kind: "geomancy", name: "测试", params, result: {} } as any;

describe("地占重算请求链", () => {
  it("合并现有报数并清除覆盖，迟到的旧响应和失败不会替换当前盘", async () => {
    const requests: Array<{ body: any; resolve: (value: any) => void; reject: (error: Error) => void }> = [];
    api.publicApi.mockReset().mockImplementation((_path, _method, body) => new Promise((resolve, reject) => requests.push({ body, resolve, reject })));
    const openResult = vi.fn();
    const setNotice = vi.fn();
    const hook = renderHook(() => useTechniqueCalculation({
      modules: COMPLETE_MODULE_DIRECTORY, chart, activeProfile: { ...params, name: "测试" } as any,
      setKind: vi.fn(), setMobileView: vi.fn(), setShowTimeEdit: vi.fn(), setCoordinatesCollapsed: vi.fn(),
      setWorkspaceWide: vi.fn(), setNotice, openResult,
    }));
    act(() => hook.result.current.triggerTechnique("geomancy", { options: { seed: 19900101, direction: undefined } } as any, undefined, { force: true }));
    expect(hook.result.current.calculating).toBe(true);
    const first = sanitizeCalculateBody(requests[0].body) as any;
    expect(first.params.options).toEqual({ seed: 19900101, question: "测试", castNumbers: params.options.castNumbers, reconciler: false });
    act(() => hook.result.current.triggerTechnique("geomancy", { options: { seed: 19900101, tradition: "arabic_raml", direction: undefined, reconciler: undefined } } as any, undefined, { force: true }));
    const second = sanitizeCalculateBody(requests[1].body) as any;
    expect(second.params.options).toEqual({ seed: 19900101, question: "测试", castNumbers: params.options.castNumbers, tradition: "arabic_raml" });
    await act(async () => requests[1].resolve({ ...chart, params: second.params, result: { profile: "arabic_raml" } }));
    await waitFor(() => expect(hook.result.current.calculating).toBe(false));
    expect(openResult).toHaveBeenCalledTimes(1);
    expect(openResult.mock.calls[0][0].result).toEqual({ profile: "arabic_raml" });
    await act(async () => requests[0].resolve({ ...chart, params: first.params, result: { profile: "stale" } }));
    expect(openResult).toHaveBeenCalledTimes(1);
    act(() => hook.result.current.triggerTechnique("geomancy", { options: { seed: 19900101, direction: "LTR" } } as any, undefined, { force: true }));
    await act(async () => requests[2].reject(new Error("测试失败")));
    await waitFor(() => expect(hook.result.current.calculating).toBe(false));
    expect(openResult).toHaveBeenCalledTimes(1);
    expect(setNotice).toHaveBeenLastCalledWith(expect.stringContaining("测试失败"));
  });
});
