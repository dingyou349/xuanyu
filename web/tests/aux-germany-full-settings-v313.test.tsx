import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ publicApi: vi.fn(), calculateChartNative: vi.fn() }));
vi.mock("../src/api", () => ({ publicApi: mocks.publicApi }));
vi.mock("../src/platform/tauriBridge", async importOriginal => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()),
  calculateChartNative: mocks.calculateChartNative,
}));
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/moduleForm/completeModuleDirectory";
import { useTechniqueCalculation } from "../src/hooks/useTechniqueCalculation";

const initialParams = { date: "1990-01-01", time: "12:04:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male", hsys: 0, zodiacal: 0 };
const chart = { kind: "germany", name: "测试", params: initialParams, result: { midpoints: [] } } as any;
beforeEach(() => {
  vi.clearAllMocks();
  // The ordinary HTTP contract echoes only its permitted parameters.
  mocks.publicApi.mockResolvedValue({ ...chart, params: initialParams });
  mocks.calculateChartNative.mockImplementation(async ({ params }: any) => ({ ...chart, params, result: { midpoints: [{ id: "real" }] } }));
});

it("辅盘流派重算走完整量化接口，保留并计算选中的古典口径", async () => {
  const openResult = vi.fn();
  const hook = renderHook(() => useTechniqueCalculation({
    modules: COMPLETE_MODULE_DIRECTORY, chart, activeProfile: { ...initialParams, name: "测试" } as any,
    setKind: vi.fn(), setMobileView: vi.fn(), setShowTimeEdit: vi.fn(), setCoordinatesCollapsed: vi.fn(),
    setWorkspaceWide: vi.fn(), setNotice: vi.fn(), openResult,
  }));
  const selected = { ...initialParams, termsVariant: 0, triplicity: "Dorothean", lotReversal: 1,
    sectBuffer: "geo", aspectModel: "degree", orbs: { Venus: 7 },
    options: { termsVariant: 0, triplicity: "Dorothean", lotReversal: 1, sectBuffer: "geo", aspectModel: "degree", orbs: { Venus: 7 } } };
  act(() => hook.result.current.triggerTechnique("germany", selected as any, undefined, { force: true }));
  await waitFor(() => expect(openResult).toHaveBeenCalledTimes(1));
  expect(mocks.calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ kind: "germany", fullGermany: true, params: expect.objectContaining(selected) }));
  expect(openResult.mock.calls[0][0].params).toMatchObject(selected);
  expect(mocks.publicApi).not.toHaveBeenCalled();
});

it("辅盘缓存区分完整计算口径，不复用不同交点类型的结果", async () => {
  const openResult = vi.fn();
  const hook = renderHook(() => useTechniqueCalculation({
    modules: COMPLETE_MODULE_DIRECTORY, chart, activeProfile: { ...initialParams, name: "测试" } as any,
    setKind: vi.fn(), setMobileView: vi.fn(), setShowTimeEdit: vi.fn(), setCoordinatesCollapsed: vi.fn(),
    setWorkspaceWide: vi.fn(), setNotice: vi.fn(), openResult,
  }));
  act(() => hook.result.current.triggerTechnique("germany", { ...initialParams, westNodeType: "mean" } as any));
  await waitFor(() => expect(openResult).toHaveBeenCalledTimes(1));
  act(() => hook.result.current.triggerTechnique("germany", { ...initialParams, westNodeType: "true" } as any));
  await waitFor(() => expect(openResult).toHaveBeenCalledTimes(2));
  expect(mocks.calculateChartNative).toHaveBeenCalledTimes(2);
  expect(openResult.mock.calls[1][0].params.westNodeType).toBe("true");
});

it("切回缓存命盘后，较晚返回的上一请求不能覆盖当前结果", async () => {
  const openResult = vi.fn();
  let finishSecond!: (value: any) => void;
  mocks.calculateChartNative
    .mockResolvedValueOnce({ ...chart, params: initialParams, name: "A" })
    .mockImplementationOnce(() => new Promise(resolve => { finishSecond = resolve; }));
  const hook = renderHook(() => useTechniqueCalculation({
    modules: COMPLETE_MODULE_DIRECTORY, chart, activeProfile: { ...initialParams, name: "测试" } as any,
    setKind: vi.fn(), setMobileView: vi.fn(), setShowTimeEdit: vi.fn(), setCoordinatesCollapsed: vi.fn(),
    setWorkspaceWide: vi.fn(), setNotice: vi.fn(), openResult,
  }));
  act(() => hook.result.current.triggerTechnique("germany", initialParams as any, "A"));
  await waitFor(() => expect(openResult).toHaveBeenCalledTimes(1));
  act(() => hook.result.current.triggerTechnique("germany", { ...initialParams, date: "1991-01-01" } as any, "B"));
  await waitFor(() => expect(mocks.calculateChartNative).toHaveBeenCalledTimes(2));
  act(() => hook.result.current.triggerTechnique("germany", initialParams as any, "A"));
  expect(openResult).toHaveBeenCalledTimes(2);
  await act(async () => finishSecond({ ...chart, params: { ...initialParams, date: "1991-01-01" }, name: "B" }));
  expect(openResult).toHaveBeenCalledTimes(2);
  expect(openResult.mock.calls[1][0].name).toBe("A");
});


it("单盘完整计算不复用窄接口缓存，并区分不同恒星黄道和古典口径", async () => {
  const openResult = vi.fn();
  const hook = renderHook(() => useTechniqueCalculation({
    modules: COMPLETE_MODULE_DIRECTORY, chart, activeProfile: { ...initialParams, name: "测试" } as any,
    setKind: vi.fn(), setMobileView: vi.fn(), setShowTimeEdit: vi.fn(), setCoordinatesCollapsed: vi.fn(),
    setWorkspaceWide: vi.fn(), setNotice: vi.fn(), openResult,
  }));
  const first = { ...initialParams, zodiacal: 1, siderealAyanamsa: "fagan_bradley", termsVariant: 0 };
  const second = { ...first, siderealAyanamsa: "lahiri", termsVariant: 1 };
  act(() => hook.result.current.triggerTechnique("astrology", first as any));
  await waitFor(() => expect(openResult).toHaveBeenCalledTimes(1));
  act(() => hook.result.current.triggerTechnique("astrology", first as any, undefined, { fullAstrology: true }));
  await waitFor(() => expect(openResult).toHaveBeenCalledTimes(2));
  expect(mocks.calculateChartNative).toHaveBeenCalledTimes(1);
  act(() => hook.result.current.triggerTechnique("astrology", second as any, undefined, { fullAstrology: true }));
  await waitFor(() => expect(openResult).toHaveBeenCalledTimes(3));
  expect(mocks.calculateChartNative).toHaveBeenCalledTimes(2);
  expect(mocks.calculateChartNative.mock.calls[1][0].params).toMatchObject(second);
});
