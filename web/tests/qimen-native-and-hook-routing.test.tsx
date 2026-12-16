import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { validateChart } from "../src/archive/types";

const state = vi.hoisted(() => ({
  isTauri: true,
  useAdapterMock: false,
  rpc: vi.fn(),
  computeQimenFull: vi.fn((_params: Record<string, any>, _calendar?: unknown) => ({
    pan: { cells: Array.from({ length: 9 }, (_, i) => ({ palaceNum: i + 1, door: "休门" })), juText: "阳遁一局" },
    ninePalaces: [],
    mode: "hour",
    ju: "阳遁一局",
  })),
}));

vi.mock("../src/platform/tauriBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()),
  isTauri: () => state.isTauri,
  invokeUniversalBackendRpc: (...args: unknown[]) => state.rpc(...args),
}));

vi.mock("../src/platform/qimen/qimenAdapter", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/platform/qimen/qimenAdapter")>();
  return {
    ...actual,
    computeQimenFull: (params: Record<string, any>, calendar?: Parameters<typeof actual.computeQimenFull>[1]) =>
      state.useAdapterMock ? state.computeQimenFull(params, calendar) : actual.computeQimenFull(params, calendar),
  };
});

import { QiMenFaP1NativePanel } from "../src/renderers/qimen/QiMenFaP1NativePanel";
import { useTechniqueCalculation } from "../src/hooks/useTechniqueCalculation";

describe("奇门法奇门 P1 全盘分析 Windows 源/移动输入交互", () => {
  const base = ({ key, tian, di, men, god = "", xing = "蓬", danger = false }: any) => ({
    pKey: key, tian, di, men, xing, shen: god, jiXing: danger, ruMu: false, menPo: false,
    isKong: false, isMa: false, pm: { key, number: 4, name: key, direction: "正东" }, isZF: false, isZS: false, interaction: null,
  });
  const evaluations: any[] = [
    base({ key: "巽", tian: "甲", di: "己", men: "休", god: "符", danger: true }),
    base({ key: "離", tian: "丁", di: "壬", men: "生" }),
    base({ key: "坤", tian: "庚", di: "乙", men: "伤", god: "虎" }),
    base({ key: "震", tian: "丙", di: "辛", men: "杜" }),
    base({ key: "中", tian: "己", di: "甲", men: "景" }),
    base({ key: "兌", tian: "乙", di: "庚", men: "死" }),
    base({ key: "艮", tian: "壬", di: "丁", men: "惊" }),
    base({ key: "坎", tian: "辛", di: "丙", men: "开" }),
    base({ key: "乾", tian: "戊", di: "癸", men: "休" }),
  ];

  beforeEach(() => {
    state.isTauri = true;
    state.useAdapterMock = false;
    state.rpc.mockReset();
    state.rpc.mockImplementation(async (action: string, query: any) => {
      expect(action).toBe("dunjia/fa-p1-original-native");
      const { method, family, args } = query as any;
      expect(method).toBe("buildFaP1P2NativeBatch");
      expect(family).toBe("calc");
      expect(args[0].cells[0]).toMatchObject({ palaceNum: 1, tianGan: "甲", diGan: "己", door: "休" });
      expect(args[0].jiXingPalaces).toContain(1);
      const out = {
        dangers: [{ type: "击刑", oneChar: "刑", symbol: "甲", severity: 6, note: "争执损耗", palaceName: "巽" }],
        wuHe: { pairs: [{ ganA: "甲", ganB: "己", palaceA: 1, palaceB: 5, nameA: "巽", nameB: "中", sameP: false }], tianDiHe: [] },
        panType: { type: "伏吟", text: "天地盘干重叠" },
        guGua: [],
        jieHua: [{ palaceName: "巽", tianGan: "甲", worstSeverity: 6, mie: ["移出危险物"], placements: [{ where: "本宫", text: "古籍解化" }], notes: ["击刑危害最烈"] }],
        protect: [{ label: args[1].topic, gan: "甲", palaceNum: 1, palaceName: "巽", advice: "宜解化" }],
        doc: ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"].map((gan) => ({ gan, text: gan + "物象" })),
      };
      return { ResultCode: 0, Result: out, fullQimenModuleAvailable: false } as any;
    });
  });

  it("一盘八宫映射→危险五合伏反吟→本宫筛选→十干物象，全部从原生 RPC", async () => {
    render(<QiMenFaP1NativePanel evaluations={evaluations} />);
    fireEvent.click(screen.getByRole("button", { name: "计算荀爽法判读" }));
    await waitFor(() => expect(screen.getByLabelText("奇门荀爽法计算结果")).toBeTruthy());
    expect(screen.getByText(/伏吟／反吟：伏吟/)).toBeTruthy();
    expect(screen.getByText(/六害：1条/)).toBeTruthy();
    expect(screen.getByLabelText("荀爽六害本宫原文").textContent).toContain("争执损耗");
    const first = screen.getByRole("radio", { name: "巽宫", checked: true });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    await waitFor(() => expect(screen.getByRole("radio", { name: "离宫", checked: true })).toHaveFocus());
    expect(screen.getByLabelText("荀爽六害本宫原文").textContent).toContain("当前无六害");
    expect(screen.queryByLabelText("荀爽法结构化结果")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("十干五合、天地合宫和孤寡化解"));
    expect(screen.getByText(/甲己：巽1／中5/)).toBeVisible();
    expect(state.rpc.mock.calls).toHaveLength(1);
    expect(screen.getByLabelText("荀爽法解化方案").textContent).toContain("无解化条目");
    fireEvent.click(screen.getByRole("radio", { name: "巽宫" }));
    expect(screen.getByLabelText("荀爽法解化方案").textContent).toContain("移出危险物");
  });

  it("切换成新的真实盘时撤销旧判读，必须重新调用 Rust，不自动伪造", async () => {
    const { rerender } = render(<QiMenFaP1NativePanel evaluations={evaluations} />);
    fireEvent.click(screen.getByRole("button", { name: "计算荀爽法判读" }));
    await waitFor(() => expect(screen.getByLabelText("奇门荀爽法计算结果")).toBeTruthy());
    const next = evaluations.map((x) => ({ ...x }));
    next[0].tian = "壬";
    rerender(<QiMenFaP1NativePanel evaluations={next} />);
    await waitFor(() => expect(screen.queryByLabelText("奇门荀爽法计算结果")).toBeNull());
  });

  it("主题及命事模式真正传保护清单，切换选项会撤销过期判读", async () => {
    render(<QiMenFaP1NativePanel evaluations={evaluations} />);
    fireEvent.click(screen.getByRole("button", { name: "计算荀爽法判读" }));
    await waitFor(() => expect(screen.getByLabelText("奇门荀爽法计算结果")).toBeTruthy());
    fireEvent.change(screen.getByLabelText("荀爽法奇门预测主题"), { target: { value: "career" } });
    fireEvent.change(screen.getByLabelText("荀爽法奇门命事盘"), { target: { value: "ming" } });
    expect(screen.queryByLabelText("奇门荀爽法计算结果")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "计算荀爽法判读" }));
    await waitFor(() => expect(screen.getByLabelText("奇门荀爽法计算结果")).toBeTruthy());
    const call = state.rpc.mock.calls[state.rpc.mock.calls.length - 1];
    expect(call?.[1]).toMatchObject({ family: "calc", method: "buildFaP1P2NativeBatch", args: [expect.anything(), { topic: "career", chartCategory: "ming" }] });
  });

  it("带真实四柱盘时走 P3 全入口，呈现财富事业婚恋而非伪造", async () => {
    const pan = {
      cells: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((palaceNum, i) => ({
        palaceNum, tianGan: "甲乙丙丁戊己庚辛壬"[i], diGan: "戊", door: "生", god: i === 0 ? "符" : "合",
      })),
      ganzhi: { year: "甲子", month: "庚申", day: "乙酉", time: "丁亥" },
    };
    state.rpc.mockImplementationOnce(async (action: string, query: any) => {
      expect(action).toBe("dunjia/fa-p1-original-native");
      expect(query).toMatchObject({ family: "calc", method: "buildFaQimenAnalysis", args: [pan, { topic: "wealth", chartCategory: "shi" }] });
      return {
        ResultCode: 0,
        fullQimenModuleAvailable: false,
        Result: {
          dangers: [], wuHe: { pairs: [], tianDiHe: [] }, panType: { type: null, text: "" }, guGua: [], jieHua: [], protect: [],
          yongShen: { yongShenText: "用神：乙干", dayGan: { symbol: "乙", palaceName: "离" }, timeGan: { symbol: "丁", palaceName: "震" } },
          wealth: { month: { zhi: "申", relation: "月令克用神" }, industryHint: "行业取象", items: [{ name: "戊·本钱", note: "存款", symbol: "戊", palaceName: "中", hazards: [] }], ganCai: [] },
          career: { industryHint: "事业原文", items: [], fuShi: [], zhuGan: [] },
          romance: { zhengYuan: [], taoHua: { muYu: { zhi: "巳", palaceName: "巽" } }, trouble: ["伏吟原文"], zhanTaoHua: "守正缘" },
        },
      } as any;
    });
    render(<QiMenFaP1NativePanel evaluations={evaluations} pan={pan} />);
    fireEvent.click(screen.getByRole("button", { name: "计算荀爽法判读" }));
    await waitFor(() => expect(screen.getByLabelText("荀爽法奇门P3分论")).toBeTruthy());
    expect(screen.getByText("用神：乙干")).toBeTruthy();
    const originalP3 = screen.getByLabelText("荀爽法奇门P3分论").textContent || "";
    expect(originalP3).toContain("戊·本钱");
    expect(originalP3).toContain("事业原文");
    expect(originalP3).toContain("守正缘");
    expect(screen.queryByText(/分论需要完整四柱/)).toBeNull();
  });

  it("原始盘四柱缺失或非法时严格不触发 P3，而只使用既有 P1/P2", async () => {
    const pan = { cells: Array.from({ length: 9 }, (_, i) => ({ palaceNum: i + 1, tianGan: "甲", diGan: "己" })), ganzhi: { year: "甲子", month: "乙丑", day: "甲卯", time: "丁亥" } };
    state.rpc.mockImplementationOnce(async (_action: string, query: any) => {
      expect(query).toMatchObject({ family: "calc", method: "buildFaP1P2NativeBatch", args: [pan, { topic: "wealth", chartCategory: "shi" }] });
      return { ResultCode: 0, fullQimenModuleAvailable: false, Result: { dangers: [], wuHe: { pairs: [], tianDiHe: [] }, panType: { type: null, text: "" }, jieHua: [], protect: [], guGua: [], doc: [] } } as any;
    });
    render(<QiMenFaP1NativePanel evaluations={evaluations} pan={pan} />);
    expect(screen.getByText(/分论需要完整四柱/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "计算荀爽法判读" }));
    await waitFor(() => expect(screen.getByLabelText("奇门荀爽法计算结果")).toBeTruthy());
    expect(screen.queryByLabelText("荀爽法奇门P3分论")).toBeNull();
  });

  it("不足八宫拒绝发送，网页路径也不会伪造判读", () => {
    state.isTauri = false;
    render(<QiMenFaP1NativePanel evaluations={[evaluations[0]]} />);
    fireEvent.click(screen.getByRole("button", { name: "计算荀爽法判读" }));
    expect(screen.getByRole("status").textContent).toContain("不足八宫");
    expect(state.rpc).not.toHaveBeenCalled();
  });
});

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

function mountHook() {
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

function setupHookRoutingMocks() {
  state.isTauri = false;
  state.useAdapterMock = true;
  state.rpc.mockReset();
  state.rpc.mockImplementation(async (endpoint: string, params: any) => {
    if (endpoint === "nongli/time") {
      return {
        Result: {
          birth: params.timeAlg === 0 ? "2026-11-20 12:10:20" : `${params.date} ${params.time}`,
          jiedelta: "立冬后第13天",
        },
      };
    }
    return { Result: { selected: { 排局: "陰遁五局上元" } } };
  });
  state.computeQimenFull.mockClear();
}

describe("奇门重算链路：月家/日家走本地引擎", () => {
  beforeEach(setupHookRoutingMocks);

  it("月家(paiPanType=1)：只请求历法，本地引擎出盘（不再上屏来源说明）", async () => {
    const v = mountHook();
    v.trigger(baseInput({ ...baseOptions, paiPanType: 1 }));

    await waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(state.rpc.mock.calls.map(([endpoint]) => endpoint)).toEqual(["nongli/time"]);
    expect(state.computeQimenFull).toHaveBeenCalledTimes(1);
    expect(state.computeQimenFull.mock.calls[0][0]).toMatchObject({ options: { paiPanType: 1 } });
    const chart = v.openResult.mock.calls[0][0];
    expect(chart.provenance?.source).toBe("local-original-engine");
    expect(chart.provenance?.reason).toBe("month-local-only");
    expect(chart.result?.pan?.cells).toHaveLength(9);
    expect(v.setNotice.mock.calls.some(([msg]) => String(msg).includes("本地引擎"))).toBe(false);
  });

  it("日家(paiPanType=2)：同样走本地引擎（核心不支持日家）", async () => {
    const v = mountHook();
    v.trigger(baseInput({ ...baseOptions, paiPanType: 2 }));
    await waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(state.rpc.mock.calls.map(([endpoint]) => endpoint)).toEqual(["nongli/time"]);
    expect(v.openResult.mock.calls[0][0].provenance?.reason).toBe("day-local-only");
  });

  it.each([
    [0, "paipan-local-only"],
    [4, "paipan-local-only"],
    [6, "paipan-local-only"],
  ])("年/刻/金函家(paiPanType=%i)：走本地引擎（%s）", async (paiPanType, reason) => {
    const v = mountHook();
    v.trigger(baseInput({ ...baseOptions, paiPanType }));
    await waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(state.rpc.mock.calls.map(([endpoint]) => endpoint)).toEqual(["nongli/time"]);
    expect(state.computeQimenFull).toHaveBeenCalledTimes(1);
    expect(v.openResult.mock.calls[0][0].provenance?.reason).toBe(reason);
  });

  it.each(["飞盘", "混合"])("盘式 %s：走本地引擎（核心只承接转盘默认口径）", async (school) => {
    const v = mountHook();
    v.trigger(baseInput({ ...baseOptions, paiPanType: 3, school }));
    await waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(state.rpc.mock.calls.map(([endpoint]) => endpoint)).toEqual(["nongli/time"]);
    expect(v.openResult.mock.calls[0][0].provenance?.reason).toBe("school-local-only");
  });

  it.each([
    ["anGanMode", "dipan"],
    ["godsPreset", "gouchen_zhuque"],
    ["jiGongMode", "gen"],
    ["zhiShiType", 1],
    ["kongMarkBoth", true],
  ])("本地专有口径 %s=%s：走本地引擎（后端白名单不收，走后端会页面按缺省出盘）", async (key, value) => {
    const v = mountHook();
    v.trigger(baseInput({ ...baseOptions, paiPanType: 3, [key]: value }));
    await waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(state.rpc.mock.calls.map(([endpoint]) => endpoint)).toEqual(["nongli/time"]);
    expect(v.openResult.mock.calls[0][0].provenance?.reason).toBe("local-only-override");
  });

  it.each(["maoshan", "wurun"])("口径 %s 由核心计算", async (qijuMethod) => {
    const v = mountHook();
    v.trigger(baseInput({ ...baseOptions, paiPanType: 3, qijuMethod, school: "转盘" }));
    await vi.waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(state.rpc).toHaveBeenCalledWith("qimen/pan", expect.objectContaining({ qijuMethod }));
  });
});

describe("奇门重算链路：本地口径不得偷换", () => {
  beforeEach(setupHookRoutingMocks);

  it("口径 shuzi：走本地引擎，provenance 保留原口径", async () => {
    const v = mountHook();
    v.trigger(baseInput({ paiPanType: 3, qijuMethod: "shuzi", school: "转盘" }));
    await waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(state.rpc.mock.calls.map(([endpoint]) => endpoint)).toEqual(["nongli/time"]);
    const chart = v.openResult.mock.calls[0][0];
    expect(chart.provenance?.source).toBe("local-original-engine");
    expect(chart.provenance?.qijuMethod).toBe("shuzi");
    expect(chart.provenance?.reason).toBe("qiju-method-local-only");
  });
});

describe("奇门重算链路的时间基准与核心请求", () => {
  beforeEach(setupHookRoutingMocks);

  it.each([0, 1])("外地刻家用历法起局，保留独立的真太阳时（时间算法 %i）", async (timeAlg) => {
    const v = mountHook();
    const local = "1988-12-03 20:15:00";
    const apparent = "1988-12-03 20:28:49";
    state.rpc.mockImplementation(async (endpoint: string, input: any) => {
      if (endpoint !== "nongli/time") throw new Error(`Unexpected endpoint ${endpoint}`);
      return { Result: { birth: input.timeAlg === 0 ? apparent : local, jiedelta: "小雪后第11天" } };
    });
    v.trigger({ ...baseInput({ paiPanType: 4, timeAlg }), date: "1988-12-03", time: "20:15:00", zone: "-05:00", longitude: -74, latitude: 40.7 });

    await waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(state.rpc).toHaveBeenCalledWith("nongli/time", expect.objectContaining({ zone: "-05:00", lon: -74, timeAlg }));
    expect(state.rpc.mock.calls.map(([endpoint]) => endpoint)).toEqual(timeAlg === 0 ? ["nongli/time"] : ["nongli/time", "nongli/time"]);
    expect(state.computeQimenFull.mock.calls[0][1]).toMatchObject({
      nongli: { birth: timeAlg === 0 ? apparent : local },
      displaySolarTime: apparent,
    });
  });

  it.each([
    [3, "hour"],
    [5, "overall"],
  ])("盘家 %i 使用核心模式 %s 和校正后的时刻", async (paiPanType, qimenMode) => {
    const v = mountHook();
    v.trigger({ ...baseInput({ paiPanType }), date: "2026-11-20", time: "11:58:35" });

    await vi.waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(state.rpc).toHaveBeenNthCalledWith(1, "nongli/time", expect.objectContaining({ timeAlg: 0 }));
    expect(state.rpc).toHaveBeenNthCalledWith(2, "qimen/pan", {
      year: 2026, month: 11, day: 20, hour: 12, minute: 10, second: 20, zone: "+08:00",
      date: "2026-11-20", time: "11:58:35",
      qimenMode, qijuMethod: "zhirun", realSunTime: "2026-11-20 12:10:20", jiedelta: "立冬后第13天",
      after23NewDay: 1, lateZiHourUseNextDay: 1,
    });
    expect(v.openResult.mock.calls[0][0].params.time).toBe("11:58:35");
  });

  it("直接时间按钟表时刻起局并保留真太阳时和两个日界设置", async () => {
    const v = mountHook();
    v.trigger({ ...baseInput({ paiPanType: 3, timeAlg: 1, after23NewDay: 0, lateZiHourUseNextDay: 0 }), date: "2026-11-20", time: "11:58:35" });
    await vi.waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    expect(state.rpc).toHaveBeenNthCalledWith(1, "nongli/time", expect.objectContaining({ timeAlg: 1 }));
    expect(state.rpc).toHaveBeenNthCalledWith(2, "nongli/time", expect.objectContaining({ timeAlg: 0 }));
    expect(state.rpc).toHaveBeenNthCalledWith(3, "qimen/pan", expect.objectContaining({
      hour: 11, minute: 58, realSunTime: "2026-11-20 12:10:20", after23NewDay: 0, lateZiHourUseNextDay: 0,
    }));
  });

  it("核心请求失败 → 回落本地引擎并给 notice（不静默失败）", async () => {
    state.rpc.mockRejectedValue(new Error("network down"));
    const v = mountHook();
    v.trigger(baseInput({ ...baseOptions, paiPanType: 5 }));
    await vi.waitFor(() => expect(v.openResult).toHaveBeenCalledTimes(1));
    const chart = v.openResult.mock.calls[0][0];
    expect(chart.provenance?.source).toBe("local-original-engine");
    expect(chart.provenance?.reason).toBe("backend-unavailable");
    expect(v.setNotice).toHaveBeenCalledWith(expect.stringContaining("离线排盘"));
  });
});
