import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { validateChart } from "../src/archive/types";

/**
 * 奇门重算链路（`useTechniqueCalculation` 的 qimen 分支）集成测试（task-28）。
 *
 * 判据与参考端 `DunJiaCalc.js::isQimenLocalRoute` 同源（本端 route.ts 直接委派它）：
 *  - 年/月/日/刻/金函家、盘式飞盘/混合、阴盘报数、七组本地专有口径任一非缺省 → **不发核心请求**，走本地引擎并打 provenance；
 *  - 时家/综合 + 转盘 + 全缺省口径 → 先取历法再走参考端协议 `/qimen/pan`；
 *  - 核心请求失败 → 回落本地引擎并给出 notice（不静默失败）。
 */

const qimenRpcMock = vi.fn();
const computeQimenFullMock = vi.fn((_params: Record<string, any>, _calendar?: unknown) => ({
  pan: { cells: Array.from({ length: 9 }, (_, i) => ({ palaceNum: i + 1, door: "休门" })), juText: "阳遁一局" },
  ninePalaces: [],
  mode: "hour",
  ju: "阳遁一局",
}));

vi.mock("../src/platform/tauriBridge", async importOriginal => ({
  ...await importOriginal<typeof import("../src/platform/tauriBridge")>(),
  invokeUniversalBackendRpc: (...args: unknown[]) => qimenRpcMock(...args),
}));
vi.mock("../src/platform/qimen/qimenAdapter", async importOriginal => ({
  ...await importOriginal<typeof import("../src/platform/qimen/qimenAdapter")>(),
  computeQimenFull: (params: Record<string, any>, calendar?: unknown) => computeQimenFullMock(params, calendar),
}));

import { useTechniqueCalculation } from "../src/hooks/useTechniqueCalculation";

const activeProfile = {
  name: "测试",
  date: "1990-01-01",
  time: "12:00",
  zone: "+08:00",
  latitude: 39.9,
  longitude: 116.4,
  gender: "male",
  cityName: "北京",
} as any;

const qimenModule = { kind: "qimen", label: "奇门遁甲", optionFields: [{ key: "paiPanType" }] } as any;

function mount() {
  const openResult = vi.fn();
  openResult.mockImplementation((chart: unknown) => { validateChart(chart); });
  const setters = {
    setKind: vi.fn(),
    setMobileView: vi.fn(),
    setShowTimeEdit: vi.fn(),
    setCoordinatesCollapsed: vi.fn(),
    setWorkspaceWide: vi.fn(),
    setNotice: vi.fn(),
    openResult,
  };
  const hook = renderHook(() =>
    useTechniqueCalculation({
      modules: [qimenModule],
      chart: null,
      activeProfile,
      ...setters,
    }),
  );
  const trigger = (params: Record<string, any>) =>
    act(() => {
      hook.result.current.triggerTechnique("qimen", params as any);
    });
  return { ...hook, ...setters, trigger };
}

const baseOptions = { qijuMethod: "chaibu", school: "转盘" };
const baseInput = (options: Record<string, any>) => ({
  date: "2026-06-21",
  time: "23:30",
  zone: "+08:00",
  longitude: 116.4,
  latitude: 39.9,
  gender: "male",
  paiPanType: options.paiPanType,
  qijuMethod: options.qijuMethod,
  options,
});

beforeEach(() => {
  qimenRpcMock.mockReset();
  qimenRpcMock.mockImplementation(async (endpoint, params) => {
    if (endpoint === "nongli/time") return { Result: {
      birth: params.timeAlg === 0 ? "2026-11-20 12:10:20" : `${params.date} ${params.time}`,
      jiedelta: "立冬后第13天",
    } };
    return { Result: { selected: { 排局: "陰遁五局上元" } } };
  });
  computeQimenFullMock.mockClear();
});

describe("奇门重算链路：月家/日家走本地引擎", () => {
  it("月家(paiPanType=1)：只请求历法，本地引擎出盘（不再上屏来源说明）", async () => {
    const v = mount();
    v.trigger(baseInput({ ...baseOptions, paiPanType: 1 }));

    await waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(qimenRpcMock.mock.calls.map(([endpoint]) => endpoint)).toEqual(["nongli/time"]);
    expect(computeQimenFullMock).toHaveBeenCalledTimes(1);
    expect(computeQimenFullMock.mock.calls[0][0]).toMatchObject({ options: { paiPanType: 1 } });
    const chart = v.openResult.mock.calls[0][0];
    // 出处仍在数据里（provenance），只是不渲染、不弹提示条 —— 用户要求「无需说明计算来源」。
    expect(chart.provenance?.source).toBe("local-original-engine");
    expect(chart.provenance?.reason).toBe("month-local-only");
    expect(chart.result?.pan?.cells).toHaveLength(9);
    // 每次重算开头会 setNotice("") 清空，故不能断言「从未被调用」；
    // 要断言的是「没有弹出任何来源说明」。
    expect(v.setNotice.mock.calls.some(([msg]) => String(msg).includes("本地引擎"))).toBe(false);
  });

  it("日家(paiPanType=2)：同样走本地引擎（核心不支持日家）", async () => {
    const v = mount();
    v.trigger(baseInput({ ...baseOptions, paiPanType: 2 }));
    await waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(qimenRpcMock.mock.calls.map(([endpoint]) => endpoint)).toEqual(["nongli/time"]);
    expect(v.openResult.mock.calls[0][0].provenance?.reason).toBe("day-local-only");
  });

  // 参考端 isKinqimenMode=(3||5)，年/刻/金函家同样走本地全盘（各家局法与各柱锚点只在本地实现）。
  // 此前本端把它们发去后端（year/minute/golden 模式），与参考端分叉。
  it.each([
    [0, "paipan-local-only"],
    [4, "paipan-local-only"],
    [6, "paipan-local-only"],
  ])("年/刻/金函家(paiPanType=%i)：走本地引擎（%s）", async (paiPanType, reason) => {
    const v = mount();
    v.trigger(baseInput({ ...baseOptions, paiPanType }));
    await waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(qimenRpcMock.mock.calls.map(([endpoint]) => endpoint)).toEqual(["nongli/time"]);
    expect(computeQimenFullMock).toHaveBeenCalledTimes(1);
    expect(v.openResult.mock.calls[0][0].provenance?.reason).toBe(reason);
  });

  it.each(["飞盘", "混合"])("盘式 %s：走本地引擎（核心只承接转盘默认口径）", async (school) => {
    const v = mount();
    v.trigger(baseInput({ ...baseOptions, paiPanType: 3, school }));
    await waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(qimenRpcMock.mock.calls.map(([endpoint]) => endpoint)).toEqual(["nongli/time"]);
    expect(v.openResult.mock.calls[0][0].provenance?.reason).toBe("school-local-only");
  });

  it.each([
    ["anGanMode", "dipan"],
    ["godsPreset", "gouchen_zhuque"],
    ["jiGongMode", "gen"],
    ["zhiShiType", 1],
    ["kongMarkBoth", true],
  ])("本地专有口径 %s=%s：走本地引擎（后端白名单不收，走后端会页面按缺省出盘）", async (key, value) => {
    const v = mount();
    v.trigger(baseInput({ ...baseOptions, paiPanType: 3, [key]: value }));
    await waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(qimenRpcMock.mock.calls.map(([endpoint]) => endpoint)).toEqual(["nongli/time"]);
    expect(v.openResult.mock.calls[0][0].provenance?.reason).toBe("local-only-override");
  });

  // 茅山/无闰不是本地口径：两端后端都认，故与参考端一样走核心。
  it.each(["maoshan", "wurun"])("口径 %s 由核心计算", async (qijuMethod) => {
    const v = mount();
    v.trigger(baseInput({ ...baseOptions, paiPanType: 3, qijuMethod, school: "转盘" }));
    await vi.waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(qimenRpcMock).toHaveBeenCalledWith("qimen/pan", expect.objectContaining({ qijuMethod }));
  });
});

describe("奇门重算链路：本地口径不得偷换", async () => {
  // 只有阴盘报数(shuzi)是真正的本地口径；茅山/无闰两端后端都认（webqimensrv _qm_option_map /
  // 契约 QIJU_METHODS），故它们走核心而非本地 —— 见下一条 describe。
  it("口径 shuzi：走本地引擎，provenance 保留原口径", async () => {
    const v = mount();
    v.trigger(baseInput({ paiPanType: 3, qijuMethod: "shuzi", school: "转盘" }));
    await waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(qimenRpcMock.mock.calls.map(([endpoint]) => endpoint)).toEqual(["nongli/time"]);
    const chart = v.openResult.mock.calls[0][0];
    expect(chart.provenance?.source).toBe("local-original-engine");
    expect(chart.provenance?.qijuMethod).toBe("shuzi");
    expect(chart.provenance?.reason).toBe("qiju-method-local-only");
  });
});

describe("奇门重算链路的时间基准与核心请求", () => {
  it.each([0, 1])("外地刻家用历法起局，保留独立的真太阳时（时间算法 %i）", async (timeAlg) => {
    const v = mount();
    const local = "1988-12-03 20:15:00";
    const apparent = "1988-12-03 20:28:49";
    qimenRpcMock.mockImplementation(async (endpoint, input) => {
      if (endpoint !== "nongli/time") throw new Error(`Unexpected endpoint ${endpoint}`);
      return { Result: { birth: input.timeAlg === 0 ? apparent : local, jiedelta: "小雪后第11天" } };
    });
    v.trigger({ ...baseInput({ paiPanType: 4, timeAlg }), date: "1988-12-03", time: "20:15:00", zone: "-05:00", longitude: -74, latitude: 40.7 });

    await waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(qimenRpcMock).toHaveBeenCalledWith("nongli/time", expect.objectContaining({ zone: "-05:00", lon: -74, timeAlg }));
    expect(qimenRpcMock.mock.calls.map(([endpoint]) => endpoint)).toEqual(timeAlg === 0 ? ["nongli/time"] : ["nongli/time", "nongli/time"]);
    expect(computeQimenFullMock.mock.calls[0][1]).toMatchObject({
      nongli: { birth: timeAlg === 0 ? apparent : local }, displaySolarTime: apparent,
    });
  });

  // 参考端 isKinqimenMode = (type===3 || type===5)：年/月/日/刻/金函家一律走本地全盘。
  it.each([
    [3, "hour"],
    [5, "overall"],
  ])("盘家 %i 使用核心模式 %s 和校正后的时刻", async (paiPanType, qimenMode) => {
    const v = mount();
    v.trigger({ ...baseInput({ paiPanType }), date: "2026-11-20", time: "11:58:35" });

    await vi.waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(qimenRpcMock).toHaveBeenNthCalledWith(1, "nongli/time", expect.objectContaining({ timeAlg: 0 }));
    expect(qimenRpcMock).toHaveBeenNthCalledWith(2, "qimen/pan", {
      year: 2026, month: 11, day: 20, hour: 12, minute: 10, second: 20, zone: "+08:00",
      date: "2026-11-20", time: "11:58:35",
      qimenMode, qijuMethod: "zhirun", realSunTime: "2026-11-20 12:10:20", jiedelta: "立冬后第13天",
      after23NewDay: 1, lateZiHourUseNextDay: 1,
    });
    expect(v.openResult.mock.calls[0][0].params.time).toBe("11:58:35");
  });

  it("直接时间按钟表时刻起局并保留真太阳时和两个日界设置", async () => {
    const v = mount();
    v.trigger({ ...baseInput({ paiPanType: 3, timeAlg: 1, after23NewDay: 0, lateZiHourUseNextDay: 0 }), date: "2026-11-20", time: "11:58:35" });
    await vi.waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(qimenRpcMock).toHaveBeenNthCalledWith(1, "nongli/time", expect.objectContaining({ timeAlg: 1 }));
    expect(qimenRpcMock).toHaveBeenNthCalledWith(2, "nongli/time", expect.objectContaining({ timeAlg: 0 }));
    expect(qimenRpcMock).toHaveBeenNthCalledWith(3, "qimen/pan", expect.objectContaining({
      hour: 11, minute: 58, realSunTime: "2026-11-20 12:10:20", after23NewDay: 0, lateZiHourUseNextDay: 0,
    }));
  });

  it("核心请求失败 → 回落本地引擎并给 notice（不静默失败）", async () => {
    qimenRpcMock.mockRejectedValue(new Error("network down"));
    const v = mount();
    v.trigger(baseInput({ ...baseOptions, paiPanType: 5 }));
    // 等待 promise 链（catch → useLocalEngine）
    await vi.waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    const chart = v.openResult.mock.calls[0][0];
    expect(chart.provenance?.source).toBe("local-original-engine");
    expect(chart.provenance?.reason).toBe("backend-unavailable");
    expect(v.setNotice).toHaveBeenCalledWith(expect.stringContaining("本地引擎"));
  });
});
