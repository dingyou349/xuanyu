import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

/**
 * 七政 `qizhengkin` 计算路径：
 * 1. 优先 `POST /charts/calculate {kind:"qizhengkin"}`，把契约全段写入 chart.result；
 * 2. 501/NOT_MIGRATED 或结构不可用 → 回退 `qizheng/natal`，并在结果里显式标记
 *    「契约段未取数」，不得补造 dasha/transit/electional/zhangguo/shensha/mansions。
 */
const mocks = vi.hoisted(() => ({
  publicApi: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("../src/api", () => ({ publicApi: mocks.publicApi }));
vi.mock("../src/platform/tauriBridge", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return { ...actual, invokeUniversalBackendRpc: mocks.rpc };
});

import { COMPLETE_MODULE_DIRECTORY } from "../src/components/moduleForm/completeModuleDirectory";
import { validateChart } from "../src/archive/types";
import { useTechniqueCalculation } from "../src/hooks/useTechniqueCalculation";

const activeProfile = {
  name: "测试",
  date: "1990-01-01",
  time: "12:00:00",
  zone: "+08:00",
  latitude: 39.9,
  longitude: 116.4,
  gender: "male",
  cityName: "北京",
} as any;

const CONTRACT_PAN = {
  source: "kinastro",
  engine: "kinastro-qizheng",
  technique: "qizheng",
  title: "七政四余",
  dateStr: "1990-01-01",
  timeStr: "12:00:00",
  gender: "男",
  timezone: 8,
  timezoneText: "UTC+8",
  location: "星阙地点",
  qizheng: {
    chart: {
      julianDay: 2447892.6666666665,
      ascendant: 11.823856520568034,
      ascendantText: "11.82°",
      midheaven: 276.38214038055395,
      midheavenText: "276.38°",
      liming: 342.7785445906367,
      limingText: "342.78°",
      solarMonth: 11,
      hourBranch: 6,
      hourBranchName: "午",
      mingGongBranch: 10,
      mingGongBranchName: "戌",
    },
    bazi: {
      year_pillar: "庚午",
      month_pillar: "戊子",
      day_pillar: "丙寅",
      hour_pillar: "甲午",
    },
    planets: [
      {
        name: "太阳",
        longitude: 280.47443215639436,
        longitudeText: "280.47°",
        latitude: -0.000000144563732,
        latitudeText: "-0.00°",
        signWestern: "摩羯",
        signChinese: "丑宫(星纪)",
        signDegree: 10.474432156394357,
        signDegreeText: "10.47°",
        element: "日",
        retrograde: false,
        status: "顺行",
        palaceIndex: 9,
        mansionName: "室",
        mansionDegree: 0.2969321563943481,
        mansionText: "室0.30°",
        signElement: "土",
        isQidu: true,
        altitude: 26.9,
        altitudeText: "26.90°",
      },
    ],
    houses: [
      {
        index: 0,
        name: "命宫",
        branch: 10,
        branchName: "戌",
        cusp: 0,
        cuspText: "0.00°",
        signWestern: "白羊",
        signChinese: "戌宫(降娄)",
        planets: [],
        shensha: ["岁驾"],
      },
    ],
    shensha: {
      items: [{ name: "岁驾", branch: 6, category: "中", source: "地支", branchName: "午" }],
      branchMap: { 午: ["岁驾"] },
    },
    dasha: {
      periods: [
        {
          palace_index: 0,
          branch: 10,
          branch_name: "戌",
          palace_name: "命宫",
          lord: "火星",
          years: 7,
          start_age: 0,
          end_age: 6,
          start_year: 1990,
          end_year: 1996,
        },
      ],
      currentIndex: 0,
      current: {
        palace_index: 0,
        branch: 10,
        branch_name: "戌",
        palace_name: "命宫",
        lord: "火星",
        years: 7,
        start_age: 0,
        end_age: 6,
        start_year: 1990,
        end_year: 1996,
      },
      currentAge: 36,
      flowYearBranch: 6,
      flowYearBranchName: "午",
      flowYearPalace: "命宫",
    },
    transit: null,
    electional: {
      startDate: "1990-01-01",
      endDate: "1990-01-30",
      criteria: "general",
      criteriaName: "通用",
      bestDate: "1990-01-13",
      ratedDates: [],
    },
    zhangguo: { readings: [], patternCount: 128, patternsByCategory: {} },
    mansions: [],
    mingGong: { branch: "戌", house: "命宫", planets: [], items: [] },
  },
  sections: [{ title: "起盘", rows: [{ label: "命宫地支", value: "戌" }] }],
  snapshot: "[起盘]\n命宫地支：戌",
};

function mount(chart: any = null) {
  const setters = {
    setKind: vi.fn(),
    setMobileView: vi.fn(),
    setShowTimeEdit: vi.fn(),
    setCoordinatesCollapsed: vi.fn(),
    setWorkspaceWide: vi.fn(),
    setNotice: vi.fn(),
    openResult: vi.fn(),
  };
  const hook = renderHook(() => useTechniqueCalculation({
    modules: COMPLETE_MODULE_DIRECTORY,
    chart,
    activeProfile,
    ...setters,
  }));
  const trigger = () => act(() => {
    hook.result.current.triggerTechnique("qizhengkin");
  });
  return { ...hook, ...setters, trigger };
}

beforeEach(() => {
  mocks.publicApi.mockReset();
  mocks.rpc.mockReset();
  delete (window as any).__TAURI_INTERNALS__;
});

describe("七政 qizhengkin 契约优先计算路径", () => {
  it("优先 POST /charts/calculate，完整契约段直接进入 chart.result", async () => {
    const ctx = mount();
    mocks.publicApi.mockResolvedValueOnce({ result: CONTRACT_PAN });

    ctx.trigger();

    await waitFor(() => expect(ctx.openResult).toHaveBeenCalledTimes(1));
    expect(mocks.publicApi).toHaveBeenCalledWith(
      "/charts/calculate",
      "POST",
      expect.objectContaining({ kind: "qizhengkin", name: "测试" }),
    );
    const chart = ctx.openResult.mock.lastCall?.[0];
    expect(chart.kind).toBe("qizhengkin");
    expect(chart.result.qizheng.dasha.periods).toHaveLength(1);
    expect(chart.result.qizheng.zhangguo.patternCount).toBe(128);
    expect(chart.result.qizhengkinContract).toMatchObject({ mode: "contract" });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(ctx.setNotice).toHaveBeenCalledWith("");
  });

  it("override 的流年 options 原样透传 /charts/calculate", async () => {
    const ctx = mount();
    mocks.publicApi.mockResolvedValueOnce({ result: CONTRACT_PAN });

    act(() => {
      ctx.result.current.triggerTechnique("qizhengkin", {
        options: { transitMode: "custom", transitDate: "2026-10-08" },
      } as any);
    });

    await waitFor(() => expect(ctx.openResult).toHaveBeenCalledTimes(1));
    const body = mocks.publicApi.mock.lastCall?.[2];
    expect(body.kind).toBe("qizhengkin");
    expect(body.params.options).toMatchObject({
      transitMode: "custom",
      transitDate: "2026-10-08",
    });
  });

  it("果老盘面字母分宫制不进入坚七政数值契约，但工作台设置随盘保留", async () => {
    const ctx = mount();
    mocks.publicApi.mockResolvedValueOnce({ result: CONTRACT_PAN });

    act(() => {
      ctx.result.current.triggerTechnique("qizhengkin", { hsys: "P", guolaoAyanamsa: "raman" } as any);
    });

    await waitFor(() => expect(ctx.openResult).toHaveBeenCalledTimes(1));
    const body = mocks.publicApi.mock.lastCall?.[2];
    expect(body.params.hsys).toBeUndefined();
    expect(ctx.openResult.mock.lastCall?.[0].params).toMatchObject({ hsys: "P", guolaoAyanamsa: "raman" });
    expect(ctx.setNotice).toHaveBeenLastCalledWith("");
  });

  it("从 Moira 切换坚七政时，盘式和流时选项可用严格 JSON 命盘打开", async () => {
    const ctx = mount();
    ctx.openResult.mockImplementation(validateChart);
    mocks.publicApi.mockResolvedValueOnce({ result: CONTRACT_PAN });
    act(() => ctx.result.current.triggerTechnique("qizhengkin", {
      chartStyle: "qizhengkin", gender: -1, hsys: "P", transitMode: undefined, qizhengKinTransitDate: undefined,
      options: { qizhengKinTransitMode: "same", qizhengKinElectionalStartDate: undefined },
    } as any));

    await waitFor(() => expect(ctx.setNotice).toHaveBeenLastCalledWith(""));
    expect(ctx.openResult).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.publicApi.mock.lastCall?.[2].params.gender).toBe("male");
    const { params } = ctx.openResult.mock.lastCall?.[0];
    expect(params).toMatchObject({ chartStyle: "qizhengkin", gender: "unknown", hsys: "P", options: { qizhengKinTransitMode: "same" } });
    expect(params).not.toHaveProperty("transitMode");
    expect(params.options).not.toHaveProperty("qizhengKinElectionalStartDate");
  });

  it("从七政切换数算时不会把字母分宫制传给数值契约", async () => {
    const ctx = mount({ kind: "qizhengkin", name: "测试", params: { ...activeProfile, hsys: "P" }, result: CONTRACT_PAN });
    mocks.publicApi.mockResolvedValueOnce({ kind: "nanji", params: activeProfile, result: {} });

    act(() => ctx.result.current.triggerTechnique("nanji"));

    await waitFor(() => expect(ctx.openResult).toHaveBeenCalledTimes(1));
    expect(mocks.publicApi.mock.lastCall?.[2]).toMatchObject({ kind: "nanji", params: { hsys: expect.any(Number) } });
  });

  it("501/NOT_MIGRATED → 回退 qizheng/natal 并显式标记契约段未取数", async () => {
    const ctx = mount();
    mocks.publicApi.mockRejectedValueOnce(Object.assign(
      new Error("qizhengkin not migrated"),
      { status: 501, code: "NOT_MIGRATED" },
    ));
    mocks.rpc.mockResolvedValueOnce({
      Result: {
        source: "swiss-ephemeris",
        chart: { julianDay: 2447892.66, ascendant: 11.82, liming: 342.77 },
        planets: [{ id: "Sun", name: "太陽", longitude: 280.47 }],
        houses: [],
      },
    });

    ctx.trigger();

    await waitFor(() => expect(ctx.openResult).toHaveBeenCalledTimes(1));
    expect(mocks.rpc).toHaveBeenCalledWith(
      "qizheng/natal",
      expect.objectContaining({ date: "1990-01-01", time: "12:00:00" }),
    );
    const chart = ctx.openResult.mock.lastCall?.[0];
    // 回退只拿本命盘：契约段不得凭空出现。
    expect(chart.result.qizheng).toBeUndefined();
    expect(chart.result.planets).toHaveLength(1);
    expect(chart.result.qizhengkinContract).toMatchObject({
      mode: "natal-only",
      endpoint: "/charts/calculate",
      fallbackEndpoint: "qizheng/natal",
    });
    expect(chart.result.qizhengkinContract.reason).toContain("501");
    expect(ctx.setNotice.mock.lastCall?.[0]).toContain("七政盘面数据不完整");
  });

  it("契约结构不可用 → 同样回退，不把半截结果当契约", async () => {
    const ctx = mount();
    mocks.publicApi.mockResolvedValueOnce({
      result: { qizheng: { chart: {}, planets: [], houses: [] } },
    });
    mocks.rpc.mockResolvedValueOnce({
      Result: { chart: {}, planets: [{ id: "Sun", longitude: 1 }], houses: [] },
    });

    ctx.trigger();

    await waitFor(() => expect(ctx.openResult).toHaveBeenCalledTimes(1));
    const chart = ctx.openResult.mock.lastCall?.[0];
    expect(chart.result.qizheng).toBeUndefined();
    expect(chart.result.qizhengkinContract.mode).toBe("natal-only");
    expect(chart.result.qizhengkinContract.reason).toContain("契约结构不可用");
    expect(ctx.setNotice.mock.lastCall?.[0]).toContain("契约结构不可用");
  });
});
