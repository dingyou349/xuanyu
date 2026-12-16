import { renderWorkspace } from "./helpers/render-workspace";
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { SuZhanPanel } from "../src/renderers/suzhan/SuZhanPanel";
import { chooseSelectOption } from "./helpers/select";
import { ModuleResults } from "../src/ModuleResults";
import { Su28 } from "../src/platform/suzhan/Su28Helper.js";
import { calculateChartNative, invokeRustBackend, invokeUniversalBackendRpc, isTauri } from "../src/platform/tauriBridge";
import { __resetAiSnapshots, collectAiSnapshots, collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot, saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: vi.fn(), invokeRustBackend: vi.fn(), invokeUniversalBackendRpc: vi.fn(), calculateChartNative: vi.fn(),
}));
vi.mock("../src/components/CityPickerModal", () => ({
  CityPickerModal: ({ isOpen, onConfirm }: any) => isOpen && <button type="button" onClick={() => onConfirm({
    latitude: 51.5, longitude: -0.12, zone: "+00:00", city: "伦敦", fullName: "伦敦",
  })}>选取伦敦</button>,
}));

const birth = { date: "2026-12-31", time: "23:58:00", zone: "+08:00", lon: "120e00", lat: "30n00" };
const signs = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
function nativeResponse() {
  const fixedStarSu28 = Su28.map((name: string, index: number) => ({ name, ra: index * 360 / 28, lon: index * 360 / 28 }));
  const objects = ["Sun", "Moon", "Mars"].map((id, index) => ({
    id, name: id, ra: index * 40, lon: index * 40, signlon: index * 10,
    sign: "Aries", lonspeed: 1, su28: fixedStarSu28[index * 3].name, house: "House1",
  }));
  return { chart: { chart: { objects, fixedStarSu28, signsRA: signs.map((id, i) => ({ id, ra: i * 30, decl: 0 })),
    houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30, ra: i * 30, sign: "Aries" })) },
    aspects: {}, lots: [] } };
}
function baziResponse() {
  const pillar = (ganzi: string) => ({ ganzi, naying: "白蜡金", branch: { cell: ganzi.slice(1) } });
  return { result: { bazi: { nongli: { year: "二〇二六", month: "冬月", day: "初一", leap: false,
    birth: "2026-12-31 23:58:00", solarTime: "2026-12-31 23:58:00" },
    fourColumns: { year: pillar("丙午"), month: pillar("庚子"), day: pillar("己酉"), time: pillar("甲子") } } } };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  __resetAiSnapshots();
  __resetTechniqueSnapshots();
  vi.mocked(isTauri).mockReturnValue(true);
  vi.mocked(calculateChartNative).mockImplementation(async (request: any) => {
    if (request.kind === "bazi") return baziResponse() as any;
    const response: any = await invokeRustBackend("astro.chart", request);
    return { result: response.chart } as any;
  });
  vi.mocked(invokeRustBackend).mockResolvedValue(nativeResponse() as any);
});

it("手机端先显示盘面，参数和判读通过底部抽屉进入并保留选择", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const view = render(<SuZhanPanel birth={birth} standalone />);
  try {
    expect(screen.getByRole("region", { name: "宿盘盘面" })).toBeVisible();
    await waitFor(() => expect(view.container.querySelector("svg.suzhan-board-svg")).toBeTruthy());
    const chart = view.container.querySelector("svg.suzhan-board-svg");
    fireEvent.click(screen.getByRole("button", { name: "放大盘面" }));
    expect(screen.getByRole("button", { name: "适合屏幕" })).toBeVisible();
    expect(view.container.querySelector("svg.suzhan-board-svg")).toBe(chart);
    expect(screen.queryByRole("region", { name: "宿盘设置" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "宿盘参数" }));
    const settings = screen.getByRole("dialog", { name: "宿盘参数" });
    expect(within(settings).getByRole("combobox", { name: "宿盘时间步长" })).toBeVisible();
    chooseSelectOption("宿盘时间步长", "一小时");
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "宿盘参数" }));
    expect(screen.getByRole("combobox", { name: "宿盘时间步长" })).toHaveTextContent("一小时");
    fireEvent.click(within(screen.getByRole("dialog", { name: "宿盘参数" })).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "宿盘判读" }));
    expect(within(screen.getByRole("dialog", { name: "宿盘判读" })).getByRole("tab", { name: "宫宿" })).toBeVisible();
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
});

describe("宿盘工作台 · 参考端时间地点和信息栏", () => {
  it("ASC 起盘可切换真赤经与经典东点，并同步盘面、宫宿和快照而不重新取盘", async () => {
    const response = nativeResponse();
    (response.chart.chart.objects as any[]).push({ id: "Asc", name: "Asc", ra: 35, eastPointLon: 95,
      lon: 35, signlon: 5, sign: "Taurus", lonspeed: 0, su28: Su28[2], house: "House1" });
    vi.mocked(invokeRustBackend).mockResolvedValue(response as any);
    const { container, unmount } = render(<SuZhanPanel birth={birth} standalone initialOptions={{ houseStartMode: 1 }} />);
    await waitFor(() => expect(container.querySelector("svg.suzhan-board-svg")).toBeTruthy());
    fireEvent.click(screen.getByRole("tab", { name: "快照" }));
    const improved = screen.getByTestId("suzhan-snapshot").textContent || "";
    expect(improved).toContain("上升取法：改进");
    chooseSelectOption("上升取法", "经典（东点黄经）");
    const classic = screen.getByTestId("suzhan-snapshot").textContent || "";
    expect(classic).toContain("上升取法：经典");
    expect(classic).not.toBe(improved.replace(/上升取法：改进[^\n]*/, "上升取法：经典"));
    expect(invokeRustBackend).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem("horosa.suzhan.settings.v1") || "{}").values.ascRaMode).toBe("classic");
    unmount();
    render(<SuZhanPanel birth={birth} standalone initialOptions={{ houseStartMode: 1 }} />);
    expect(screen.getByRole("combobox", { name: "上升取法" })).toHaveTextContent("经典");
  });

  it("八字起盘不显示上升取法，缺少东点时经典档如实标明回落", async () => {
    const response = nativeResponse();
    (response.chart.chart.objects as any[]).push({ id: "Asc", name: "Asc", ra: 35,
      lon: 35, signlon: 5, sign: "Taurus", lonspeed: 0, su28: Su28[2], house: "House1" });
    vi.mocked(invokeRustBackend).mockResolvedValue(response as any);
    const { unmount } = render(<SuZhanPanel birth={birth} standalone />);
    expect(screen.queryByRole("combobox", { name: "上升取法" })).toBeNull();
    unmount();
    render(<SuZhanPanel birth={birth} standalone initialOptions={{ houseStartMode: 1 }} />);
    chooseSelectOption("上升取法", "经典（东点黄经）");
    fireEvent.click(screen.getByRole("tab", { name: "快照" }));
    await waitFor(() => expect(screen.getByTestId("suzhan-snapshot").textContent).toContain("本盘未带东点黄经"));
  });

  it("嵌入宿盘沿用独立页保存的上升取法，但不显示或改写该设置", async () => {
    const response = nativeResponse();
    (response.chart.chart.objects as any[]).push({ id: "Asc", name: "Asc", ra: 35, eastPointLon: 95,
      lon: 35, signlon: 5, sign: "Taurus", lonspeed: 0, su28: Su28[2], house: "House1" });
    vi.mocked(invokeRustBackend).mockResolvedValue(response as any);
    const stored = JSON.stringify({ v: 1, values: { ascRaMode: "classic" } });
    localStorage.setItem("horosa.suzhan.settings.v1", stored);
    render(<SuZhanPanel birth={birth} initialOptions={{ houseStartMode: 1 }} />);
    await waitFor(() => expect(screen.getByTestId("suzhan-snapshot").textContent).toContain("上升取法：经典"));
    expect(screen.queryByRole("combobox", { name: "上升取法" })).toBeNull();
    expect(localStorage.getItem("horosa.suzhan.settings.v1")).toBe(stored);
  });

  it("保留外盘、时间步长和信息页签，重算与重新进入都使用同一组设置", async () => {
    const onRecalculate = vi.fn();
    const onSanshiOptionsChange = vi.fn();
    const chart = { kind: "suzhan", result: {}, params: { ...birth, options: {} } } as any;
    const view = await renderWorkspace(<ModuleResults chart={chart} onRecalculate={onRecalculate} onSanshiOptionsChange={onSanshiOptionsChange} />);
    chooseSelectOption("宿盘外盘型", "分野外盘");
    chooseSelectOption("宿盘时间步长", "一小时");
    fireEvent.click(screen.getByRole("tab", { name: "宫宿" }));
    expect(onSanshiOptionsChange).toHaveBeenLastCalledWith(chart, expect.objectContaining({
      szchart: 6, suzhanStep: "1h", suzhanInfoTab: "houses",
    }));
    fireEvent.click(screen.getByRole("button", { name: "宿盘时间向后" }));
    expect(onRecalculate).toHaveBeenLastCalledWith(expect.objectContaining({
      date: "2027-01-01", time: "00:58:00",
      options: expect.objectContaining({ szchart: 6, suzhanStep: "1h", suzhanInfoTab: "houses" }),
    }));
    const options = onSanshiOptionsChange.mock.calls.at(-1)?.[1];
    view.unmount();
    await renderWorkspace(<ModuleResults chart={{ ...chart, params: { ...chart.params, options } }} />);
    expect(screen.getByRole("combobox", { name: "宿盘外盘型" }).textContent).toContain("分野外盘");
    expect(screen.getByRole("combobox", { name: "宿盘时间步长" }).textContent).toContain("一小时");
    expect(screen.getByRole("tab", { name: "宫宿" }).getAttribute("aria-selected")).toBe("true");
  });

  it("宿盘盘面和宫宿信息独立于西洋占星隐藏星体设置", async () => {
    localStorage.setItem("xuanyu.astro.visibleStars", JSON.stringify(["Moon"]));
    render(<SuZhanPanel birth={birth} standalone />);
    fireEvent.click(screen.getByRole("tab", { name: "宫宿" }));
    await waitFor(() => expect(screen.getByTestId("suzhan-house-su-lines").textContent).toContain("星曜：月"));
    expect(screen.getByTestId("suzhan-house-su-lines").textContent).toContain("星曜：日");
  });

  it("提供独立的设置、盘面和信息区域，宫宿与快照切换读取同一结果", async () => {
    const { container } = render(<SuZhanPanel birth={birth} standalone />);
    expect(screen.getByRole("region", { name: "宿盘设置" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "宿盘信息" })).toBeTruthy();
    await waitFor(() => expect(container.querySelector("svg.suzhan-board-svg")?.textContent).toContain("角"));
    expect(screen.getByTestId("suzhan-info-起盘时间").textContent).toBe("2026-12-31 23:58:00");
    fireEvent.click(screen.getByRole("tab", { name: "宫宿" }));
    expect(screen.getByTestId("suzhan-house-su-lines").textContent).toContain("宫位：");
    fireEvent.click(screen.getByRole("tab", { name: "快照" }));
    expect(screen.getByTestId("suzhan-snapshot").textContent).toContain("2026-12-31 23:58:00");
  });

  it("跨年步进和选地点按新时地重算，并将相同参数传给工作台存档", async () => {
    const onRecalculate = vi.fn();
    render(<SuZhanPanel birth={birth} standalone onRecalculate={onRecalculate} />);
    await waitFor(() => expect(screen.getByTestId("suzhan-info-起盘时间").textContent).toBe("2026-12-31 23:58:00"));
    fireEvent.click(screen.getByRole("button", { name: "宿盘时间向后" }));
    await waitFor(() => expect(vi.mocked(invokeRustBackend).mock.calls.at(-1)?.[1]?.params).toMatchObject({
      date: "2027-01-01", time: "00:02:00", zone: "+08:00",
    }));
    expect(onRecalculate).toHaveBeenCalledWith(expect.objectContaining({ date: "2027-01-01", time: "00:02:00" }));
    fireEvent.click(screen.getByRole("button", { name: "选择地点" }));
    fireEvent.click(screen.getByRole("button", { name: "选取伦敦" }));
    await waitFor(() => expect(vi.mocked(invokeRustBackend).mock.calls.at(-1)?.[1]?.params).toMatchObject({
      date: "2027-01-01", time: "00:02:00", zone: "+00:00", lon: -0.12, lat: 51.5,
    }));
    expect(onRecalculate).toHaveBeenLastCalledWith(expect.objectContaining({ zone: "+00:00", longitude: -0.12, latitude: 51.5 }));
  });

  it("连续改时刻时隐藏旧快照，迟到的旧请求不能覆盖最后一次结果", async () => {
    const second = deferred<any>(), third = deferred<any>();
    vi.mocked(invokeRustBackend).mockResolvedValueOnce(nativeResponse() as any)
      .mockReturnValueOnce(second.promise).mockReturnValueOnce(third.promise);
    render(<SuZhanPanel birth={birth} standalone />);
    await waitFor(() => expect(collectMountedAiSnapshots().some((item) => item.id === "suzhan.pan")).toBe(true));
    fireEvent.click(screen.getByRole("button", { name: "宿盘时间向后" }));
    await waitFor(() => expect(invokeRustBackend).toHaveBeenCalledTimes(2));
    expect(collectMountedAiSnapshots().some((item) => item.id === "suzhan.pan")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "宿盘时间向后" }));
    await waitFor(() => expect(invokeRustBackend).toHaveBeenCalledTimes(3));
    third.resolve(nativeResponse());
    await waitFor(() => expect(screen.getByTestId("suzhan-info-起盘时间").textContent).toBe("2027-01-01 00:06:00"));
    second.resolve(nativeResponse());
    await waitFor(() => expect(collectMountedAiSnapshots().find((item) => item.id === "suzhan.pan")?.text).toContain("2027-01-01 00:06:00"));
    expect(screen.getByTestId("suzhan-info-起盘时间").textContent).toBe("2027-01-01 00:06:00");
  });
});


describe("宿盘工作台 · 实际结果分发与重算", () => {
  it("保留原始方向坐标和盘式，并将完整的新时地与已有选项传回工作台", async () => {
    const onRecalculate = vi.fn();
    await renderWorkspace(<ModuleResults chart={{ kind: "suzhan", result: {}, params: {
      date: birth.date, time: birth.time, zone: birth.zone, lon: birth.lon, lat: birth.lat,
      cityName: "杭州", options: { szchart: 7, szshape: 0, houseStartMode: 1, unrelated: "keep" },
    } } as any} onRecalculate={onRecalculate} />);
    expect(screen.getByRole("region", { name: "宿盘设置" })).toBeTruthy();
    await waitFor(() => expect(vi.mocked(invokeRustBackend).mock.calls.at(-1)?.[1]?.params)
      .toMatchObject({ lon: "120e00", lat: "30n00" }));
    expect(screen.getByRole("button", { name: "选择地点" }).textContent).toContain("杭州");
    fireEvent.click(screen.getByRole("button", { name: "宿盘时间向后" }));
    expect(onRecalculate).toHaveBeenLastCalledWith(expect.objectContaining({
      date: "2027-01-01", time: "00:02:00", zone: "+08:00", longitude: 120, latitude: 30,
      cityName: "杭州", options: expect.objectContaining({ szchart: 7, szshape: 0, houseStartMode: 1, unrelated: "keep" }),
    }));
  });

  it("时间或地点不完整时不发出宿盘请求", async () => {
    await renderWorkspace(<ModuleResults chart={{ kind: "suzhan", result: {}, params: {
      date: birth.date, time: birth.time, zone: birth.zone, lon: birth.lon,
    } } as any} />);
    expect(screen.getByRole("region", { name: "宿盘设置" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toMatch(/暂无数据/);
    expect(invokeRustBackend).not.toHaveBeenCalled();
  });
});


it("缺失入宿数据的星曜被选中时不画错误盘，可见星曜改变后即时检查", async () => {
  const response = nativeResponse();
  response.chart.chart.objects[1].su28 = "未声明宿";
  vi.mocked(invokeRustBackend).mockResolvedValue(response as any);
  const { container, rerender } = render(<SuZhanPanel birth={birth} planetDisplay={["Sun"]} standalone />);
  await waitFor(() => expect(container.querySelector("svg.suzhan-board-svg")?.textContent).toContain("角"));
  rerender(<SuZhanPanel birth={birth} planetDisplay={["Sun", "Moon"]} standalone />);
  expect(container.querySelector("svg.suzhan-board-svg")).toBeNull();
  expect(screen.getByRole("note").textContent).toMatch(/Moon.*入宿/);
  expect(collectMountedAiSnapshots().some((item) => item.id === "suzhan.pan")).toBe(false);
});


it("性别包括未知，并在工作台参数更新与恢复后保持选择", async () => {
  const onRecalculate = vi.fn();
  const params = { date: birth.date, time: birth.time, zone: birth.zone, lon: birth.lon, lat: birth.lat,
    gender: "male", options: { szchart: 1 } };
  const { rerender } = await renderWorkspace(<ModuleResults chart={{ kind: "suzhan", result: {}, params } as any} onRecalculate={onRecalculate} />);
  await waitFor(() => expect(calculateChartNative).toHaveBeenCalled());
  const gender = screen.getByRole("combobox", { name: "宿盘性别" });
  expect(gender.textContent).toContain("男");
  chooseSelectOption("宿盘性别", "未知");
  await waitFor(() => expect(onRecalculate).toHaveBeenLastCalledWith(expect.objectContaining({
    options: expect.objectContaining({ suzhanGender: -1 }), longitude: 120, latitude: 30,
  })));
  rerender(<ModuleResults chart={{ kind: "suzhan", result: {}, params: { ...params, options: { ...params.options, suzhanGender: -1 } } } as any} onRecalculate={onRecalculate} />);
  expect(screen.getByRole("combobox", { name: "宿盘性别" }).textContent).toContain("未知");
  chooseSelectOption("宿盘性别", "女");
  await waitFor(() => expect(vi.mocked(calculateChartNative).mock.calls.at(-1)?.[0]?.params).toMatchObject({ gender: "female" }));
  expect(onRecalculate).toHaveBeenLastCalledWith(expect.objectContaining({ options: expect.objectContaining({ suzhanGender: 0 }) }));
});


it("切换档案后重算保留该档案当前的其他选项", async () => {
  const onRecalculate = vi.fn();
  const params = { date: birth.date, time: birth.time, zone: birth.zone, lon: birth.lon, lat: birth.lat,
    options: { szchart: 1, unrelated: "旧档案" } };
  const { rerender } = await renderWorkspace(<ModuleResults chart={{ kind: "suzhan", result: {}, params } as any} onRecalculate={onRecalculate} />);
  await waitFor(() => expect(calculateChartNative).toHaveBeenCalled());
  rerender(<ModuleResults chart={{ kind: "suzhan", result: {}, params: { ...params, options: { ...params.options, unrelated: "新档案" } } } as any} onRecalculate={onRecalculate} />);
  chooseSelectOption("宿盘外盘型", "无外盘");
  await waitFor(() => expect(onRecalculate).toHaveBeenLastCalledWith(expect.objectContaining({
    options: expect.objectContaining({ unrelated: "新档案", szchart: 0 }),
  })));
});

it("档案时地变化时不暴露旧快照，失败后可用当前输入重试", async () => {
  const next = deferred<any>();
  vi.mocked(invokeRustBackend).mockResolvedValueOnce(nativeResponse() as any).mockReturnValueOnce(next.promise)
    .mockRejectedValueOnce(new Error("模拟取数失败")).mockResolvedValue(nativeResponse() as any);
  const { rerender, container } = render(<SuZhanPanel birth={birth} standalone />);
  await waitFor(() => expect(collectMountedAiSnapshots().some((item) => item.id === "suzhan.pan")).toBe(true));
  rerender(<SuZhanPanel birth={{ ...birth, date: "2026-12-30" }} standalone />);
  expect(container.querySelector("svg.suzhan-board-svg")).toBeNull();
  expect(collectMountedAiSnapshots().some((item) => item.id === "suzhan.pan")).toBe(false);
  next.resolve(nativeResponse());
  await waitFor(() => expect(collectMountedAiSnapshots().find((item) => item.id === "suzhan.pan")?.text).toContain("2026-12-30"));
  fireEvent.click(screen.getByRole("button", { name: "宿盘时间向后" }));
  await waitFor(() => expect(screen.getByRole("status").textContent).toContain("模拟取数失败"));
  expect(collectMountedAiSnapshots().some((item) => item.id === "suzhan.pan")).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "确定" }));
  await waitFor(() => expect(collectMountedAiSnapshots().find((item) => item.id === "suzhan.pan")?.text).toContain("2026-12-31 00:02:00"));
});


it("恒星黄道的岁差选项随档案变化进入真实请求并随重算保存", async () => {
  const onRecalculate = vi.fn();
  const params = { date: birth.date, time: birth.time, zone: birth.zone, lon: birth.lon, lat: birth.lat,
    zodiacal: 1, hsys: 3, siderealAyanamsa: "raman", options: { szchart: 1 } };
  const { rerender } = await renderWorkspace(<ModuleResults chart={{ kind: "suzhan", result: {}, params } as any} onRecalculate={onRecalculate} />);
  await waitFor(() => expect(vi.mocked(invokeRustBackend).mock.calls.at(-1)?.[1]?.params)
    .toMatchObject({ zodiacal: 1, hsys: 3, siderealAyanamsa: "raman" }));
  rerender(<ModuleResults chart={{ kind: "suzhan", result: {}, params: { ...params,
    siderealAyanamsa: "user", userAyanT0: "2451545", userAyanDeg: "24.5",
    options: { ...params.options, siderealAyanamsa: "raman" } } } as any} onRecalculate={onRecalculate} />);
  await waitFor(() => expect(vi.mocked(invokeRustBackend).mock.calls.at(-1)?.[1]?.params)
    .toMatchObject({ zodiacal: 1, hsys: 3, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 24.5 }));
  fireEvent.click(screen.getByRole("button", { name: "宿盘时间向后" }));
  expect(onRecalculate).toHaveBeenLastCalledWith(expect.objectContaining({
    zodiacal: 1, hsys: 3, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 24.5,
    options: expect.objectContaining({ siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 24.5 }),
  }));
});

it("自定义岁差缺少历元或角度时明确失败，不按默认岁差起盘", async () => {
  const { rerender } = render(<SuZhanPanel birth={birth} standalone initialOptions={{ zodiacal: 1, siderealAyanamsa: "user" } as any} />);
  await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/自定义岁差/));
  expect(invokeRustBackend).not.toHaveBeenCalled();
  rerender(<ModuleResults chart={{ kind: "suzhan", result: {}, params: {
    ...birth, zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: "",
  } } as any} />);
  await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/自定义岁差/));
  expect(invokeRustBackend).not.toHaveBeenCalled();
});

it("损坏档案中的数组或对象不能被转换成自定义岁差数字", async () => {
  const params = { ...birth, zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: [] };
  const { rerender } = await renderWorkspace(<ModuleResults chart={{ kind: "suzhan", result: {}, params } as any} />);
  await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/自定义岁差/));
  expect(invokeRustBackend).not.toHaveBeenCalled();
  rerender(<ModuleResults chart={{ kind: "suzhan", result: {}, params: {
    ...params, userAyanT0: [2451545], userAyanDeg: 24.5,
  } } as any} />);
  await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/自定义岁差/));
  expect(invokeRustBackend).not.toHaveBeenCalled();
  rerender(<ModuleResults chart={{ kind: "suzhan", result: {}, params: {
    ...params, userAyanDeg: { value: 24.5 },
  } } as any} />);
  await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/自定义岁差/));
  expect(invokeRustBackend).not.toHaveBeenCalled();
});

it("独立宿盘重算期间旧的持久化快照不可供 AI 使用，成功后恢复新值", async () => {
  const next = deferred<any>(), retry = deferred<any>();
  vi.mocked(invokeRustBackend).mockResolvedValueOnce(nativeResponse() as any).mockReturnValueOnce(next.promise)
    .mockReturnValueOnce(retry.promise);
  render(<SuZhanPanel birth={birth} standalone />);
  await waitFor(() => expect(resolveTechniqueSnapshot("suzhan")?.content).toContain("2026-12-31 23:58:00"));
  fireEvent.click(screen.getByRole("button", { name: "宿盘时间向后" }));
  await waitFor(() => expect(invokeRustBackend).toHaveBeenCalledTimes(2));
  expect(resolveTechniqueSnapshot("suzhan")).toBeNull();
  expect(collectAiSnapshots().some((item) => item.text.includes("2026-12-31 23:58:00"))).toBe(false);
  next.resolve(nativeResponse());
  await waitFor(() => expect(resolveTechniqueSnapshot("suzhan")?.content).toContain("2027-01-01 00:02:00"));
  fireEvent.click(screen.getByRole("button", { name: "宿盘时间向后" }));
  await waitFor(() => expect(invokeRustBackend).toHaveBeenCalledTimes(3));
  retry.reject(new Error("模拟服务失败"));
  await waitFor(() => expect(screen.getByRole("status").textContent).toContain("模拟服务失败"));
  expect(resolveTechniqueSnapshot("suzhan")).toBeNull();
});

it("嵌入式宿盘不覆盖或注册独立宿盘的 AI 快照", async () => {
  saveTechniqueSnapshot("suzhan", "独立宿盘真实结果");
  const { container } = render(<SuZhanPanel birth={birth} />);
  await waitFor(() => expect(container.querySelector("svg.suzhan-board-svg")).toBeTruthy());
  expect(resolveTechniqueSnapshot("suzhan")?.content).toBe("独立宿盘真实结果");
  expect(collectMountedAiSnapshots().some((item) => item.id === "suzhan.pan")).toBe(false);
});
