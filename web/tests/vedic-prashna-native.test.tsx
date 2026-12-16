import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { VedicKpHoraryPanel } from "../src/renderers/vedic/VedicKpHoraryPanel";
import { VedicParashariHoraryPanel } from "../src/renderers/vedic/VedicParashariHoraryPanel";
import { VedicTajikaHoraryPanel } from "../src/renderers/vedic/VedicTajikaHoraryPanel";
import {
  VedicUnifiedPrashnaPanel,
  kpHousesByPlanet,
  kpJudgeInputs,
  moonLonOf,
} from "../src/renderers/vedic/VedicUnifiedPrashnaPanel";
import { invokeUniversalBackendRpc } from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge", () => ({
  invokeUniversalBackendRpc: vi.fn(),
}));

const sharedFields = {
  date: "1987/9/4",
  time: "23:48:51",
  latitude: 19.076,
  longitude: 72.8777,
  indiaAyanamsa: "lahiri",
  hsys: 0,
};
const sharedParams = { zone: "+05:30" };

describe("KP 星阙问数宫始原生服务消费", () => {
  const fields = { indiaAyanamsa: "lahiri", latitude: 19.076, longitude: 72.8777 };
  const sourceActive = [
    ["Maha", "Mars", "2022-07-27 18:28", "2029-07-27 12:28", "2022-07-27T18:28:55.663326", "2029-07-27T12:28:55.663326"],
    ["Antar", "Mercury", "2026-01-26 03:28", "2027-01-23 08:25", "2026-01-26T03:28:55.663326", "2027-01-23T08:25:55.663326"],
    ["Pratyantar", "Jupiter", "2026-10-09 16:59", "2026-11-27 00:02", "2026-10-09T16:59:18.163326", "2026-11-27T00:02:54.163326"],
    ["Sookshma", "Jupiter", "2026-10-09 16:59", "2026-10-16 03:31", "2026-10-09T16:59:18.163326", "2026-10-16T03:31:46.963326"],
    ["Prana", "Saturn", "2026-10-10 13:35", "2026-10-11 14:03", "2026-10-10T13:35:38.003326", "2026-10-11T14:03:46.563326"],
  ];
  const sourceDashaUI = {
    available: true,
    seedLord: "Mars",
    yearLengthDays: 365.25,
    moonNakshatra: {},
    levels: sourceActive.map(([levelName, lord, start, end, startIso, endIso], i) => ({
      level: i + 1,
      levelName,
      periods: Array.from({ length: 9 }, (_, j) => ({
        lord, start, end, startIso, endIso, ...(j === 0 ? { active: true } : {}),
      })),
    })),
  };
  const sourceWindowUI = [
    { level: 5, levelName: "Prana", lord: "Jupiter", start: "2026-10-09 16:59", end: "2026-10-10 13:35", active: false, score: 2.5, reasons: ["窗主 Jupiter ∈ RP"] },
    { level: 5, levelName: "Prana", lord: "Mercury", start: "2026-10-11 14:03", end: "2026-10-12 11:57", active: false, score: 2.5, reasons: ["窗主 Mercury ∈ RP"] },
  ];
  const original = {
    available: true,
    number: 1,
    targetLon: 0.38888888888888895,
    dashaPath: sourceDashaUI,
    timingWindows: sourceWindowUI,
    cuspMode: "asc_driven_placidus",
    cuspAscMismatchDeg: null,
    kpFrame: { indiaAyanamsa: "krishnamurti", indiaHsys: 3 },
    ownHousesBasis: "cusp",
    cusps: [
      0.388889, 32.20228, 58.716436, 83.742202, 110.841646, 143.063499,
      180.388889, 212.20228, 238.716436, 263.742202, 290.841646, 323.063499,
    ],
    notes: ["KP 框架强制:KP Ayanamsa + Placidus(与页面岁差选择解耦)"],
    invariantCslMatchesSegment: true,
    vara: { civil: "Sun", sunrise: "Sun", basisUsed: "sunrise", note: "日界=日出;民用日口径并列回显,二者不同时以日出为准" },
    rulingPlanets: {
      lagnaSignLord: "Jupiter", lagnaNakLord: "Venus", moonSignLord: "Venus", moonNakLord: "Mars",
      weekdayLord: "Sun", lagnaSubLord: "Venus", moonSubLord: "Mercury",
      set: ["Jupiter", "Venus", "Mars", "Sun", "Mercury"],
      components7: ["lagnaSignLord", "lagnaNakLord", "moonSignLord", "moonNakLord", "weekdayLord", "lagnaSubLord", "moonSubLord"],
    },
    segment: { starLord: "Ketu", subLord: "Ketu" },
    significators: {
      Sun: { A: [1, 4, 8, 9], B: [6], C: [6], D: [], ranked: [1, 4, 8, 9, 6] },
      Moon: { A: [1, 4, 8, 9], B: [7], C: [5], D: [], ranked: [1, 4, 8, 9, 7, 5] },
      Mars: { A: [11, 12], B: [4], C: [1, 8, 9], D: [5, 6, 7, 11], ranked: [11, 12, 4, 1, 8, 9, 5, 6, 7] },
      Mercury: { A: [11], B: [7], C: [4], D: [5, 10], ranked: [11, 7, 4, 5, 10] },
      Jupiter: { A: [4, 7], B: [5], C: [10], D: [], ranked: [4, 7, 5, 10] },
      Venus: { A: [11], B: [7], C: [2, 3, 7], D: [], ranked: [11, 7, 2, 3] },
      Saturn: { A: [11, 12], B: [12], C: [11, 12], D: [1, 4, 8, 9], ranked: [11, 12, 1, 4, 8, 9] },
      Rahu: { A: [1, 4, 8, 9], B: [11], C: [], D: [2, 3, 4, 7], ranked: [1, 4, 8, 9, 11, 2, 3, 7] },
      Ketu: { A: [5], B: [5], C: [], D: [], ranked: [5] },
    },
    nodeProxy: { Rahu: { basis: "signLord", houses: [11, 12] }, Ketu: { basis: "signLord", houses: [6] } },
    judgement: {
      available: true, matter: "general", label: "通用(不裁决)", verdict: "undetermined", primaryHouse: 1,
      chain: ["通用问事不设宫组,不作成否裁决", "第 1 宫 CSL = Ketu"], cslSigTiers: { A: [5], B: [5], C: [], D: [] },
    },
    cuspalSubLords: [
      [0.38888892231287286, "Ketu", "Ketu"], [32.20227985923161, "Sun", "Jupiter"],
      [58.71643603546113, "Mars", "Saturn"], [83.74220239491605, "Jupiter", "Saturn"],
      [110.84164579946089, "Mercury", "Venus"], [143.06349935393865, "Venus", "Saturn"],
      [180.38888892231287, "Mars", "Mercury"], [212.2022798592316, "Jupiter", "Rahu"],
      [238.71643603546113, "Mercury", "Saturn"], [263.74220239491603, "Venus", "Saturn"],
      [290.8416457994609, "Moon", "Venus"], [323.06349935393865, "Jupiter", "Saturn"],
    ].map(([cuspLon, starLord, subLord], i) => ({ house: i + 1, cuspLon, starLord, subLord })),
  };
  beforeEach(() => { vi.mocked(invokeUniversalBackendRpc).mockReset(); });

  it("问数与冻结问时实时透传且渲染原版十二宫始", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: original, completePrashnaAvailable: false });
    render(<VedicKpHoraryPanel fields={fields} chartParams={sharedParams} />);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"), { target: { value: "2026-10-11T12:34" } });
    fireEvent.change(screen.getByLabelText("KP 问数"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "计算 KP 十二宫始" }));
    const result = await screen.findByLabelText("KP 十二宫始");
    expect(result.querySelectorAll(":scope > ol > li")).toHaveLength(12);
    expect(result.textContent).toContain("32.202280");
    const csl = screen.getByRole("table", { name: "KP 问事十二宫 CSL" });
    expect(csl.querySelectorAll("tbody tr")).toHaveLength(12);
    expect(csl.textContent).toContain("32.20227986");
    expect(result.textContent).toContain("问数子主星与第一宫 CSL：一致");
    expect(screen.getByRole("table", { name: "KP 九曜 Significator" }).querySelectorAll("tbody tr")).toHaveLength(9);
    expect(screen.getByLabelText("KP CSL 问事裁决").textContent).toContain("第 1 宫 CSL = Ketu");
    const rp = screen.getByLabelText("KP 日出星期主星与七项 Ruling Planets");
    expect(rp.textContent).toContain("最近日出曜日：Sun");
    expect(rp.textContent).toContain("lagnaSubLord");
    expect(rp.textContent).toContain("Jupiter、Venus、Mars、Sun、Mercury");
    const dasha = screen.getByLabelText("KP 问事五层 Vimshottari 运期");
    expect(dasha.querySelectorAll("details")).toHaveLength(5);
    expect(dasha.textContent).toContain("Prana");
    expect(dasha.textContent).toContain("Saturn");
    const timing = screen.getByLabelText("KP 问事应期候选窗口");
    expect(timing.querySelectorAll("ol li")).toHaveLength(2);
    expect(timing.textContent).toContain("2026-10-11 14:03");
    expect(timing.textContent).toContain("窗主 Mercury ∈ RP");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/kp-cusps", expect.objectContaining({
      prashnaTime: "2026-10-11 12:34:00", prashnaNumber: 1, prashnaCuspMode: "asc_driven_placidus",
      indiaAyanamsa: "lahiri", lat: 19.076, lon: 72.8777, zone: "+05:30",
    }));
  });

  it("事项和自选主判宫变化进入原生 RPC，不保留旧判事链", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: original, completePrashnaAvailable: false });
    render(<VedicKpHoraryPanel fields={fields} chartParams={sharedParams} />);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"), { target: { value: "2026-10-11T12:34" } });
    fireEvent.change(screen.getByLabelText("KP 问事主题"), { target: { value: "marriage" } });
    fireEvent.change(screen.getByLabelText("KP 主判宫"), { target: { value: "7" } });
    fireEvent.click(screen.getByRole("button", { name: "计算 KP 十二宫始" }));
    await screen.findByLabelText("KP 十二宫始");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/kp-cusps", expect.objectContaining({ prashnaMatter: "marriage", prashnaPrimaryHouse: 7 }));
    fireEvent.change(screen.getByLabelText("KP 问事主题"), { target: { value: "wealth" } });
    expect(screen.queryByLabelText("KP CSL 问事裁决")).toBeNull();
  });

  it("运年长度透传 Rust 且变动后清空旧应期", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: original, completePrashnaAvailable: false });
    render(<VedicKpHoraryPanel fields={fields} chartParams={sharedParams} />);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"), { target: { value: "2026-10-11T12:34" } });
    fireEvent.change(screen.getByLabelText("KP 运年长度"), { target: { value: "360" } });
    fireEvent.click(screen.getByRole("button", { name: "计算 KP 十二宫始" }));
    await screen.findByLabelText("KP 问事应期候选窗口");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/kp-cusps", expect.objectContaining({ dashaYearLength: 360 }));
    fireEvent.change(screen.getByLabelText("KP 运年长度"), { target: { value: "365.25" } });
    expect(screen.queryByLabelText("KP 问事应期候选窗口")).toBeNull();
  });

  it("五层运期缺失时拒绝构造占位预测应期", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { ...original, dashaPath: null }, completePrashnaAvailable: false });
    render(<VedicKpHoraryPanel fields={fields} chartParams={sharedParams} />);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"), { target: { value: "2026-10-11T12:34" } });
    fireEvent.click(screen.getByRole("button", { name: "计算 KP 十二宫始" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("宫位数据异常"));
    expect(screen.queryByLabelText("KP 问事应期候选窗口")).toBeNull();
  });

  it("CSL 字段缺失时立即拒绝显示看似完整的结果", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { ...original, cuspalSubLords: [] }, completePrashnaAvailable: false });
    render(<VedicKpHoraryPanel fields={fields} chartParams={sharedParams} />);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"), { target: { value: "2026-10-11T12:34" } });
    fireEvent.click(screen.getByRole("button", { name: "计算 KP 十二宫始" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("宫位数据异常"));
    expect(screen.queryByLabelText("KP 十二宫始")).toBeNull();
  });

  it("排名窗口结构不完整时拒绝展示无依据的评分", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { ...original, timingWindows: [{ level: 5, lord: "Mars", score: 5 }] }, completePrashnaAvailable: false });
    render(<VedicKpHoraryPanel fields={fields} chartParams={sharedParams} />);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"), { target: { value: "2026-10-11T12:34" } });
    fireEvent.click(screen.getByRole("button", { name: "计算 KP 十二宫始" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("宫位数据异常"));
    expect(screen.queryByLabelText("KP 问事应期候选窗口")).toBeNull();
  });

  it("原生日出曜日缺失时不能借民用日星期冒充完整 RP", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { ...original, vara: null }, completePrashnaAvailable: false });
    render(<VedicKpHoraryPanel fields={fields} chartParams={sharedParams} />);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"), { target: { value: "2026-10-11T12:34" } });
    fireEvent.click(screen.getByRole("button", { name: "计算 KP 十二宫始" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("宫位数据异常"));
    expect(screen.queryByLabelText("KP 日出星期主星与七项 Ruling Planets")).toBeNull();
  });

  it("Significator 响应缺九曜时拒绝展示并报错", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { ...original, significators: { Sun: original.significators.Sun } }, completePrashnaAvailable: false });
    render(<VedicKpHoraryPanel fields={fields} chartParams={sharedParams} />);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"), { target: { value: "2026-10-11T12:34" } });
    fireEvent.click(screen.getByRole("button", { name: "计算 KP 十二宫始" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("宫位数据异常"));
    expect(screen.queryByLabelText("KP 九曜 Significator")).toBeNull();
  });

  it("网页本地服务不可达时如实上屏，不构造虚构分宫", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error("[TauriBridge] 本地预测服务不可达（india/prashna/kp-cusps）：Failed to fetch"));
    render(<VedicKpHoraryPanel fields={fields} chartParams={sharedParams} />);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"), { target: { value: "2026-10-11T12:34" } });
    fireEvent.click(screen.getByRole("button", { name: "计算 KP 十二宫始" }));
    expect((await screen.findByRole("alert")).textContent).toContain("本地预测服务不可达");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/kp-cusps", expect.objectContaining({ prashnaNumber: 127 }));
  });

  it("后端缺少十二宫始立即报错，不渲染不完整的数据", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { ...original, cusps: [0, 30] }, completePrashnaAvailable: false });
    render(<VedicKpHoraryPanel fields={fields} chartParams={sharedParams} />);
    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"), { target: { value: "2026-10-11T12:34" } });
    fireEvent.click(screen.getByRole("button", { name: "计算 KP 十二宫始" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("宫位数据异常"));
    expect(screen.queryByLabelText("KP 十二宫始")).toBeNull();
  });
});

describe("Parashari 原生问时 Panchanga、Arudha 和本命月亮", () => {
  const valid = {
    available: true,
    frame: "page",
    lagna: { sign: "Sagittarius", signLabel: "射手", lon: 255.4421281641854 },
    moon: { nakshatra: { index: 14, name: "Chitra", label: "亢", lord: "Mars", pada: 3 }, tithi: { name: "Pratipada", index: 1, paksha: "Shukla", progress: 0.63 }, paksha: null },
    yogas: [],
    arudha: { lagnaSign: "Sagittarius", houseArudhas: Array.from({ length: 12 }, (_, i) => ({ house: i + 1, label: "A" + (i + 1), sign: "Aquarius" })) },
    supplementaryLagnas: {
      chandraLagna: { sign: "Libra", signLabel: "天秤" }, paakaLagna: { sign: "Cancer", signLabel: "巨蟹" },
      karakamsa: { sign: "Pisces", signLabel: "双鱼" }, swamsa: { sign: "Pisces", signLabel: "双鱼" },
      induLagna: { sign: "Scorpio", signLabel: "天蝎" }, varnadaLagna: { sign: "Aquarius", signLabel: "水瓶" },
    },
    taraBala: { count: 21, taraNumber: 3, key: "vipat", name: "Vipat", label: "危宿", quality: "bad" },
    chandraBala: { house: 10, good: true },
  };
  const freeze = () => fireEvent.change(screen.getByLabelText("Parashari 问事时刻"), { target: { value: "2026-10-11T12:34" } });
  beforeEach(() => { vi.mocked(invokeUniversalBackendRpc).mockReset(); });

  it("显示本命月亮关联、12 宫 Arudha 和特殊 Lagna，向 Rust 传出生日期", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: valid, completePrashnaAvailable: false });
    render(<VedicParashariHoraryPanel fields={sharedFields} chartParams={sharedParams} />);
    freeze();
    fireEvent.click(screen.getByRole("button", { name: "计算 Parashari 问事" }));
    const result = await screen.findByLabelText("Parashari 问事分析");
    expect(result.textContent).toContain("Chitra");
    expect(result.textContent).toContain("Vipat");
    expect(result.textContent).toContain("Chandra");
    expect(result.textContent).toContain("天秤");
    expect(result.textContent).toContain("A12");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/parashari-page", expect.objectContaining({
      date: "1987/9/4", time: "23:48:51", lat: 19.076, lon: 72.8777, prashnaTime: "2026-10-11 12:34:00", withNatalMoon: true,
    }));
  });

  it("关闭本命月亮参照时重算不复用旧本命 Tara", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: valid, completePrashnaAvailable: false });
    render(<VedicParashariHoraryPanel fields={sharedFields} chartParams={sharedParams} />);
    freeze();
    fireEvent.click(screen.getByRole("button", { name: "计算 Parashari 问事" }));
    await screen.findByLabelText("Parashari 问事分析");
    fireEvent.click(screen.getByLabelText("Parashari 包含本命月亮"));
    expect(screen.queryByLabelText("Parashari 问事分析")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "计算 Parashari 问事" }));
    await screen.findByLabelText("Parashari 问事分析");
    expect(invokeUniversalBackendRpc).toHaveBeenLastCalledWith("india/prashna/parashari-page", expect.objectContaining({ withNatalMoon: false }));
  });

  it("没有本命月亮时明确显示两个 null，而不生成假的 Tara", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { ...valid, taraBala: null, chandraBala: null }, completePrashnaAvailable: false });
    render(<VedicParashariHoraryPanel fields={sharedFields} chartParams={sharedParams} />);
    freeze();
    fireEvent.click(screen.getByRole("button", { name: "计算 Parashari 问事" }));
    const result = await screen.findByLabelText("Parashari 问事分析");
    expect(result.textContent).toContain("本命月亮未提供或无法计算");
  });

  it("关键宫位字段缺失时拒绝展示，避免示例盘冒充原版", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { ...valid, arudha: null }, completePrashnaAvailable: false });
    render(<VedicParashariHoraryPanel fields={sharedFields} chartParams={sharedParams} />);
    freeze();
    fireEvent.click(screen.getByRole("button", { name: "计算 Parashari 问事" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("字段缺失"));
    expect(screen.queryByLabelText("Parashari 问事分析")).toBeNull();
  });

  it("网页本地服务不可达时不得回退静态内置盘", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error("[TauriBridge] 本地预测服务不可达（india/prashna/parashari-page）：Failed to fetch"));
    render(<VedicParashariHoraryPanel fields={sharedFields} chartParams={sharedParams} />);
    freeze();
    fireEvent.click(screen.getByRole("button", { name: "计算 Parashari 问事" }));
    expect((await screen.findByRole("alert")).textContent).toContain("本地预测服务不可达");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/parashari-page", expect.any(Object));
  });
});

describe("Tajika 问时页面原生服务", () => {
  const fields = { indiaAyanamsa: "lahiri", indiaHsys: 0, latitude: 19.076, longitude: 72.8777 };
  const source = {
    available: true, frame: "page", lagnaLord: "Jupiter", karyaLord: "Mercury", primaryHouse: 7,
    note: "Tājika 分块不含罗计(SEVEN_PLANETS 既有口径)",
    ithasala: { aspect: "square", nature: "malefic_weak", withinOrb: false, applying: true, type: null, advDiff: 8.3818, faster: "Mercury", slower: "Jupiter" },
    higherYogas: null,
    saham: { key: "vivaha", label: "婚姻", lon: 131.90256919739483, sign: "Leo", signLon: 11.9026 },
  };
  const enterTime = () => fireEvent.change(screen.getByLabelText("Tajika 问事时刻"), { target: { value: "2026-10-11T12:34" } });
  beforeEach(() => { vi.mocked(invokeUniversalBackendRpc).mockReset(); });

  it("使用原版页面问时而非 KP 问数，经 Rust 返回 Ithasala 与 Saham", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: source, completePrashnaAvailable: false });
    render(<VedicTajikaHoraryPanel fields={fields} chartParams={sharedParams} />);
    enterTime();
    fireEvent.change(screen.getByLabelText("Tajika 问事事项"), { target: { value: "marriage" } });
    fireEvent.click(screen.getByRole("button", { name: "计算 Tajika 问事" }));
    const result = await screen.findByLabelText("Tajika 问事分析");
    expect(result.textContent).toContain("Jupiter");
    expect(result.textContent).toContain("Mercury");
    expect(result.textContent).toContain("131.90256920°");
    expect(result.textContent).toContain("8.3818°");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/tajika-page", expect.objectContaining({
      lat: 19.076, lon: 72.8777, indiaHsys: 0, prashnaTime: "2026-10-11 12:34:00", prashnaMatter: "marriage", prashnaPrimaryHouse: null,
    }));
  });

  it("变更事项／主判宫透传 Rust 并清除旧判断", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: source, completePrashnaAvailable: false });
    render(<VedicTajikaHoraryPanel fields={fields} chartParams={sharedParams} />);
    enterTime();
    fireEvent.change(screen.getByLabelText("Tajika 主判宫"), { target: { value: "7" } });
    fireEvent.click(screen.getByRole("button", { name: "计算 Tajika 问事" }));
    await screen.findByLabelText("Tajika 问事分析");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/tajika-page", expect.objectContaining({ prashnaPrimaryHouse: 7 }));
    fireEvent.change(screen.getByLabelText("Tajika 问事事项"), { target: { value: "wealth" } });
    expect(screen.queryByLabelText("Tajika 问事分析")).toBeNull();
  });

  it("网页本地服务不可达时拒绝本地占位算法", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error("[TauriBridge] 本地预测服务不可达（india/prashna/tajika-page）：Failed to fetch"));
    render(<VedicTajikaHoraryPanel fields={fields} chartParams={sharedParams} />);
    enterTime();
    fireEvent.click(screen.getByRole("button", { name: "计算 Tajika 问事" }));
    expect((await screen.findByRole("alert")).textContent).toContain("本地预测服务不可达");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/tajika-page", expect.any(Object));
  });

  it("缺少 Saham 或上升主星时不显示错误的有效盘", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { ...source, saham: null }, completePrashnaAvailable: false });
    render(<VedicTajikaHoraryPanel fields={fields} chartParams={sharedParams} />);
    enterTime();
    fireEvent.click(screen.getByRole("button", { name: "计算 Tajika 问事" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("字段缺失"));
    expect(screen.queryByLabelText("Tajika 问事分析")).toBeNull();
  });

  it("显示新版传光、集光和月助瑜伽，区分无命中与未取数", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0,
      Result: {
        ...source,
        higherYogas: [
          { type: "nakta", label: "传光 Nakta", a: "Jupiter", b: "Mercury", via: "Moon" },
          { type: "kamboola", label: "月助 Kamboola", a: "Jupiter", b: "Mercury", via: "Moon", moonWith: "Jupiter" },
        ],
      },
      completePrashnaAvailable: false,
    });
    render(<VedicTajikaHoraryPanel fields={fields} chartParams={sharedParams} />);
    enterTime();
    fireEvent.click(screen.getByRole("button", { name: "计算 Tajika 问事" }));
    const result = await screen.findByLabelText("Tajika 问事分析");
    expect(result).toHaveTextContent("传光 Nakta");
    expect(result).toHaveTextContent("月助 Kamboola");
    expect(result).not.toHaveTextContent("保持 null");
  });
});

describe("vedic-prashna-panel", () => {
  const sig = (b: number[], c: number[]) => ({ A: [], B: b, C: c, D: [], ranked: [...new Set([...b, ...c])] });
  function kpBlock() {
    const significators: Record<string, unknown> = {
      Sun: sig([1], [5]), Moon: sig([4], [4]), Mars: sig([3], [1, 8]), Mercury: sig([6], [3, 6]),
      Jupiter: sig([9], [9, 12]), Venus: sig([7], [2, 11]), Saturn: sig([10], [10, 11]), Rahu: sig([5], []), Ketu: sig([11], []),
    };
    return {
      available: true, number: 127, targetLon: 123.85, matter: "marriage", primaryHouse: 7,
      cuspalSubLords: Array.from({ length: 12 }, (_, i) => ({ house: i + 1, cuspLon: i * 30, nakIndex: i + 1, starLord: "Mars", subLord: i === 6 ? "Venus" : "Moon" })),
      significators,
      nodeProxy: { Rahu: { basis: "conjunct", houses: [5] }, Ketu: { basis: "conjunct", houses: [11] } },
      rulingPlanets: { set: ["Mars", "Venus", "Jupiter"], components7: ["lagnaSignLord", "lagnaNakLord", "moonSignLord", "moonNakLord", "weekdayLord", "lagnaSubLord", "moonSubLord"] },
      dashaPath: { available: true, seedLord: "Venus", moonNakshatra: { index: 11, progress: 0.25, name: "Magha", lord: "Ketu" }, levels: [{ level: 1, levelName: "Maha", periods: [{}, {}] }] },
      timingWindows: [{ lord: "Mars", start: "2026-10-11 12:34", end: "2026-10-12 13:00", score: 2.5 }],
      judgement: { verdict: "favorable" },
    };
  }
  function fullResult(overrides: Record<string, unknown> = {}) {
    return {
      available: true, questionTime: "2026-10-11 12:34:00", matter: "marriage", schools: ["kp", "parashari", "tajika"],
      kp: kpBlock(),
      parashari: { available: true, lagna: { sign: "Sagittarius", signLabel: "射手" }, moon: { nakshatra: { name: "Chitra", index: 11, progress: 0.25 }, tithi: { name: "Pratipada" } }, taraBala: { label: "危宿" }, chandraBala: { house: 7 } },
      tajika: { available: true, lagnaLord: "Jupiter", karyaLord: "Mercury", ithasala: { type: "Ithasala", aspect: "trine" }, saham: { key: "vivaha", lon: 121.12 } },
      ...overrides,
    };
  }
  const SEGMENT = { ResultCode: 0, Result: { available: true, targetLon: 123.85, segment: { index: 127, signNo: 5, nakIndex: 10, nakName: "Magha", starLord: "Ketu", subLord: "Venus", startLon: 123.5, endLon: 124.2, widthDeg: 0.7 } } };
  const JUDGE = { ResultCode: 0, Result: { available: true, matter: "marriage", label: "婚姻", verdict: "favorable", primaryHouse: 7, houses: [2, 7, 11], negation: [1, 6, 10], hit: [7], negationHit: [], chain: ["主判宫 = 第 7 宫(婚姻;可手改)", "第 7 宫 CSL = Venus", "结论:成(命中事项宫组且无阻碍)"], cslSigTiers: { A: [7], B: [2], C: [11], D: [] } } };
  const TIMING = { ResultCode: 0, Result: { path: { available: true, seedLord: "Venus", yearLengthDays: 365.25, levels: [{ level: 1, levelName: "Maha", periods: [{}, {}] }] }, timingWindows: [{ level: 1, levelName: "Maha", lord: "Venus", start: "2026-10-11 12:34", end: "2027-01-01 00:00", active: true, score: 3.1, reasons: ["窗主 Venus ∈ RP"] }] } };
  const TAJAKA = { ResultCode: 0, Result: { available: true, tajakaYear: 2026, annualType: "varsha", ageCompleted: 39, dayBirth: true, annualLagnaSign: "Leo", yearLord: "Jupiter", muntha: { sign: "Sagittarius", lord: "Jupiter", houseFromNatalLagna: 3 }, sahams: { vivaha: 121.12, putra: 88.4 }, yogas: { position: [], pairwise: [], higher: [], catalog: [] }, dasas: [{}], tripatakiNak: { available: true, baseNak: "Chitra" } } };
  type Router = (endpoint: string, payload: any) => any;
  const route = (handler: Router) => { vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (endpoint: string, payload: any) => handler(endpoint, payload)); };
  const enterAndSubmit = () => {
    fireEvent.change(screen.getByLabelText("Prashna 冻结问事时刻"), { target: { value: "2026-10-11T12:34" } });
    fireEvent.change(screen.getByLabelText("Prashna 事项"), { target: { value: "marriage" } });
    fireEvent.click(screen.getByRole("button", { name: "计算统一 Prashna" }));
  };
  beforeEach(() => { vi.mocked(invokeUniversalBackendRpc).mockReset(); });

  describe("Prashna 三段式端点（segment / judge / timing）", () => {
    it("命中：三段分别调原生端点并按真实字段渲染（分段行 / 判词判链 / 应期窗口）", async () => {
      route((endpoint) => {
        if (endpoint === "india/prashna/full") return { ResultCode: 0, Result: fullResult(), completePrashnaAvailable: true };
        if (endpoint === "india/prashna/segment") return SEGMENT;
        if (endpoint === "india/prashna/judge") return JUDGE;
        if (endpoint === "india/prashna/timing") return TIMING;
        throw new Error(`unexpected endpoint ${endpoint}`);
      });
      render(<VedicUnifiedPrashnaPanel fields={sharedFields} chartParams={sharedParams} />);
      enterAndSubmit();

      const seg = await screen.findByLabelText("Prashna 分段取用");
      await waitFor(() => expect(seg.textContent).toContain("Ketu"));
      expect(seg.textContent).toContain("Venus");
      expect(seg.textContent).toContain("123.500000° – 124.200000°");
      expect(seg.textContent).toContain("123.850000°");
      expect(vi.mocked(invokeUniversalBackendRpc)).toHaveBeenCalledWith("india/prashna/segment", expect.objectContaining({ number: 127, prashnaNumber: 127 }));

      const judge = await screen.findByLabelText("Prashna 判词");
      await waitFor(() => expect(judge.textContent).toContain("favorable"));
      expect(judge.textContent).toContain("第 7 宫 CSL = Venus");
      expect(judge.textContent).toContain("A=7");
      expect(vi.mocked(invokeUniversalBackendRpc)).toHaveBeenCalledWith("india/prashna/judge", expect.objectContaining({ matter: "marriage", primaryCslHouses: [7, 2, 11], primaryHouse: 7 }));

      const timing = await screen.findByLabelText("Prashna 应期");
      await waitFor(() => expect(timing.textContent).toContain("Venus"));
      expect(timing.textContent).toContain("3.10");
      expect(timing.textContent).toContain("窗主 Venus ∈ RP");
      const timingCall = (vi.mocked(invokeUniversalBackendRpc).mock.calls as any[]).find((call) => call[0] === "india/prashna/timing");
      expect(timingCall).toBeTruthy();
      expect(timingCall[1].rulingPlanets).toEqual(["Mars", "Venus", "Jupiter"]);
      expect(timingCall[1].matterHouses).toEqual([2, 7, 11]);
      expect(timingCall[1].housesByPlanet.Venus).toEqual([2, 7, 11]);
      expect(timingCall[1].housesByPlanet.Rahu).toEqual([5]);
      expect(Math.abs(timingCall[1].moonLon - 10.25 * (360 / 27))).toBeLessThan(1e-9);
      expect(timingCall[1].questionTime).toBe("2026-10-11 12:34:00");
    });

    it("缺字段：kp 段缺失（未勾 KP）→ judge/timing 显式未取数说明缺什么，segment 照常取数", async () => {
      route((endpoint) => {
        if (endpoint === "india/prashna/full") return { ResultCode: 0, completePrashnaAvailable: true, Result: fullResult({ schools: ["tajika"], kp: undefined, parashari: undefined, tajika: { available: true, lagnaLord: "Jupiter", karyaLord: "Mercury" } }) };
        if (endpoint === "india/prashna/segment") return SEGMENT;
        throw new Error(`unexpected endpoint ${endpoint}`);
      });
      render(<VedicUnifiedPrashnaPanel fields={sharedFields} chartParams={sharedParams} />);
      fireEvent.change(screen.getByLabelText("Prashna 冻结问事时刻"), { target: { value: "2026-10-11T12:34" } });
      fireEvent.click(screen.getByRole("checkbox", { name: "KP 问数" }));
      fireEvent.click(screen.getByRole("checkbox", { name: "Parāśarī 问时" }));
      fireEvent.click(screen.getByRole("button", { name: "计算统一 Prashna" }));
      const judge = await screen.findByLabelText("Prashna 判词");
      await waitFor(() => expect(judge.textContent).toContain("暂无数据"));
      expect(judge.textContent).toContain("缺少主判宫设置");
      const timing = await screen.findByLabelText("Prashna 应期");
      expect(timing.textContent).toContain("暂无数据");
      expect(timing.textContent).toContain("事项宫组");
      const endpoints = (vi.mocked(invokeUniversalBackendRpc).mock.calls as any[]).map((c) => c[0]);
      expect(endpoints).not.toContain("india/prashna/judge");
      expect(endpoints).not.toContain("india/prashna/timing");
    });

    it("available:false 分支：分段/判词/应期路径三处都有显式文案", async () => {
      route((endpoint) => {
        if (endpoint === "india/prashna/full") return { ResultCode: 0, Result: fullResult(), completePrashnaAvailable: true };
        if (endpoint === "india/prashna/segment") return { ResultCode: 0, Result: { available: false, segment: null, targetLon: null } };
        if (endpoint === "india/prashna/judge") return { ResultCode: 0, Result: { available: false, reason: "unknown_matter" } };
        if (endpoint === "india/prashna/timing") return { ResultCode: 0, Result: { path: { available: false, reason: "missing_moon_or_time" }, timingWindows: [] } };
        throw new Error(`unexpected endpoint ${endpoint}`);
      });
      render(<VedicUnifiedPrashnaPanel fields={sharedFields} chartParams={sharedParams} />);
      enterAndSubmit();
      const seg = await screen.findByLabelText("Prashna 分段取用");
      await waitFor(() => expect(seg.textContent).toContain("该问数超出 249 分段范围，暂无法匹配分段。"));
      const judge = screen.getByLabelText("Prashna 判词");
      await waitFor(() => expect(judge.textContent).toContain("当前事项暂无对应宫组，无法给出判词"));
      const timing = screen.getByLabelText("Prashna 应期");
      await waitFor(() => expect(timing.textContent).toContain("缺少月亮位置或问事时刻，暂无法推算应期路径。"));
    });

    it("RPC 失败：该块显式失败原因且不渲染任何推测值", async () => {
      route((endpoint) => {
        if (endpoint === "india/prashna/full") return { ResultCode: 0, Result: fullResult(), completePrashnaAvailable: true };
        if (endpoint === "india/prashna/segment") return SEGMENT;
        if (endpoint === "india/prashna/judge") return JUDGE;
        if (endpoint === "india/prashna/timing") throw new Error("Swiss Ephemeris: sepl_18.se1 missing");
        throw new Error(`unexpected endpoint ${endpoint}`);
      });
      render(<VedicUnifiedPrashnaPanel fields={sharedFields} chartParams={sharedParams} />);
      enterAndSubmit();
      const timing = await screen.findByLabelText("Prashna 应期");
      await waitFor(() => expect(timing.textContent).toContain("计算暂未完成"));
      expect(timing.textContent).not.toContain("窗主");
    });

    it("网页服务失败：问事与年盘均如实上屏，不构造示例盘", async () => {
      vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error("[TauriBridge] 本地预测服务不可达：Failed to fetch"));
      render(<VedicUnifiedPrashnaPanel fields={sharedFields} chartParams={sharedParams} />);
      enterAndSubmit();
      expect((await screen.findByRole("alert")).textContent).toContain("本地预测服务不可达");
      expect(vi.mocked(invokeUniversalBackendRpc)).toHaveBeenCalledWith("india/prashna/full", expect.any(Object));
      fireEvent.click(screen.getByRole("button", { name: "计算年度 Tajaka 年盘" }));
      expect(await screen.findByText(/计算暂未完成/)).toBeTruthy();
      expect(vi.mocked(invokeUniversalBackendRpc)).toHaveBeenCalledWith("india/tajaka", expect.any(Object));
    });
  });

  describe("Tajaka 年度卡（india/tajaka）", () => {
    it("命中：按本命参数调原生端点，并按真实字段渲染年主/年盘上升/Muntha/各段", async () => {
      route((endpoint, payload) => {
        if (endpoint === "india/tajaka") {
          expect(payload).toMatchObject({ date: "1987/9/4", lat: 19.076, lon: 72.8777, zone: "+05:30" });
          return TAJAKA;
        }
        if (endpoint === "india/prashna/full") return { ResultCode: 0, Result: fullResult(), completePrashnaAvailable: true };
        if (endpoint === "india/prashna/segment") return SEGMENT;
        if (endpoint === "india/prashna/judge") return JUDGE;
        if (endpoint === "india/prashna/timing") return TIMING;
        throw new Error(`unexpected endpoint ${endpoint}`);
      });
      render(<VedicUnifiedPrashnaPanel fields={sharedFields} chartParams={sharedParams} />);
      fireEvent.click(screen.getByRole("button", { name: "计算年度 Tajaka 年盘" }));
      const card = await screen.findByLabelText("Tajaka 年度卡结果");
      expect(card.textContent).toContain("Jupiter");
      expect(card.textContent).toContain("Leo");
      expect(card.textContent).toContain("Sagittarius");
      expect(card.textContent).toContain("第 3 宫");
      expect(card.textContent).toContain("2026");
      expect(card.textContent).toContain("共 2 项");
      expect(card.textContent).toContain("Chitra");
    });

    it("端点报错（如年度 Tajaka 不适用本请求）→ 显式失败原因，不画示例年盘", async () => {
      route((endpoint) => {
        if (endpoint === "india/tajaka") throw new Error("Native Tajaka is unavailable for this request");
        throw new Error(`unexpected endpoint ${endpoint}`);
      });
      render(<VedicUnifiedPrashnaPanel fields={sharedFields} chartParams={sharedParams} />);
      fireEvent.click(screen.getByRole("button", { name: "计算年度 Tajaka 年盘" }));
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain("计算暂未完成");
      expect(alert.textContent).toContain("Native Tajaka is unavailable");
      expect(screen.queryByLabelText("Tajaka 年度卡结果")).toBeNull();
    });

    it("年盘缺字段：逐项「未取数」，不补值", async () => {
      route((endpoint) => {
        if (endpoint === "india/tajaka") return { ResultCode: 0, Result: { available: true, tajakaYear: 2026 } };
        throw new Error(`unexpected endpoint ${endpoint}`);
      });
      render(<VedicUnifiedPrashnaPanel fields={sharedFields} chartParams={sharedParams} />);
      fireEvent.click(screen.getByRole("button", { name: "计算年度 Tajaka 年盘" }));
      const card = await screen.findByLabelText("Tajaka 年度卡结果");
      expect(card.textContent).toContain("暂无数据");
      expect(card.textContent).not.toContain("undefined");
    });
  });

  describe("三段式输入还原（纯函数，便于复核口径）", () => {
    it("kpJudgeInputs 取主判宫与 CSL 分层指示宫；缺段给出具体原因", () => {
      expect(kpJudgeInputs(kpBlock())).toEqual({ primaryHouse: 7, cslHouses: [7, 2, 11] });
      expect(kpJudgeInputs(undefined)).toEqual({ reason: "缺少主判宫设置" });
      expect(kpJudgeInputs({ primaryHouse: 7 })).toEqual({ reason: "缺少十二宫子主星数据" });
    });

    it("kpHousesByPlanet 还原「本宫 ∪ 落宫」（罗计并入 nodeProxy 代理宫）", () => {
      const byPlanet = kpHousesByPlanet(kpBlock())!;
      expect(byPlanet.Venus).toEqual([2, 7, 11]);
      expect(byPlanet.Mars).toEqual([1, 3, 8]);
      expect(byPlanet.Rahu).toEqual([5]);
      expect(byPlanet.Ketu).toEqual([11]);
      expect(kpHousesByPlanet({})).toBeNull();
    });

    it("moonLonOf 为 nakshatra_from_lon 的逆运算；缺 index/progress 返回 null", () => {
      expect(moonLonOf({ index: 11, progress: 0.25 })).toBeCloseTo(10.25 * (360 / 27), 10);
      expect(moonLonOf({ index: 0, progress: 0.2 })).toBeNull();
      expect(moonLonOf({ index: 27, progress: 2 })).toBeNull();
      expect(moonLonOf({ name: "Chitra" })).toBeNull();
    });
  });
});

describe("Unified three-school original Prashna RPC consumer", () => {
  const expected = {
    available: true, questionTime: "2026-10-11 12:34:00", matter: "marriage", schools: ["kp", "parashari", "tajika"],
    kp: { available: true, number: 127, judgement: { verdict: "favorable" }, timingWindows: [{ lord: "Mars", start: "2026-10-11 12:34", end: "2026-10-12 13:00", score: 2.5 }] },
    parashari: { available: true, lagna: { sign: "Sagittarius", signLabel: "射手" }, moon: { nakshatra: { name: "Chitra" }, tithi: { name: "Pratipada" } }, taraBala: { label: "危宿" }, chandraBala: { house: 7 } },
    tajika: { available: true, lagnaLord: "Jupiter", karyaLord: "Mercury", ithasala: { type: "Ithasala", aspect: "trine" }, saham: { key: "vivaha", lon: 121.12 } },
  };
  const enter = () => fireEvent.change(screen.getByLabelText("Prashna 冻结问事时刻"), { target: { value: "2026-10-11T12:34" } });
  const submit = () => fireEvent.click(screen.getByRole("button", { name: "计算统一 Prashna" }));
  beforeEach(() => { vi.mocked(invokeUniversalBackendRpc).mockReset(); });

  it("统一问事传递参考端的宫始定法和主判宫", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: expected, completePrashnaAvailable: true });
    render(<VedicUnifiedPrashnaPanel fields={sharedFields} chartParams={sharedParams} />);
    enter();
    fireEvent.change(screen.getByLabelText("Prashna 宫始定法"), { target: { value: "time_placidus" } });
    fireEvent.change(screen.getByLabelText("Prashna 主判宫"), { target: { value: "9" } });
    submit();
    await screen.findByLabelText("Prashna 三流派结果");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/full", expect.objectContaining({ prashnaCuspMode: "time_placidus", prashnaPrimaryHouse: 9 }));
  });

  it("主判宫允许留空，但不允许越界", () => {
    render(<VedicUnifiedPrashnaPanel fields={sharedFields} chartParams={sharedParams} />);
    enter();
    const primary = screen.getByLabelText("Prashna 主判宫");
    fireEvent.change(primary, { target: { value: "13" } });
    expect(screen.getByRole("button", { name: "计算统一 Prashna" })).toBeDisabled();
    fireEvent.change(primary, { target: { value: "" } });
    expect(screen.getByRole("button", { name: "计算统一 Prashna" })).toBeEnabled();
  });

  it("清空保存的主判宫时使用事项默认宫", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: expected, completePrashnaAvailable: true });
    render(<VedicUnifiedPrashnaPanel fields={sharedFields} chartParams={{ ...sharedParams, prashnaPrimaryHouse: 9 }} />);
    enter();
    fireEvent.change(screen.getByLabelText("Prashna 主判宫"), { target: { value: "" } });
    submit();
    await screen.findByLabelText("Prashna 三流派结果");
    const fullCall = vi.mocked(invokeUniversalBackendRpc).mock.calls.find((call) => call[0] === "india/prashna/full");
    expect(fullCall?.[1]).not.toHaveProperty("prashnaPrimaryHouse");
  });

  it("计算期间更改宫始定法不会显示旧结果", async () => {
    let resolve!: (value: any) => void;
    vi.mocked(invokeUniversalBackendRpc).mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    render(<VedicUnifiedPrashnaPanel fields={sharedFields} chartParams={sharedParams} />);
    enter();
    submit();
    fireEvent.change(screen.getByLabelText("Prashna 宫始定法"), { target: { value: "time_placidus" } });
    await act(async () => resolve({ ResultCode: 0, Result: expected, completePrashnaAvailable: true }));
    expect(screen.queryByLabelText("Prashna 三流派结果")).toBeNull();
    expect(screen.getByRole("button", { name: "计算统一 Prashna" })).toBeEnabled();
  });

  it("冻结一次问时组合三个流派及实际本命出生参数", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: expected, completePrashnaAvailable: true });
    render(<VedicUnifiedPrashnaPanel fields={sharedFields} chartParams={sharedParams} />);
    enter();
    fireEvent.change(screen.getByLabelText("Prashna 事项"), { target: { value: "marriage" } });
    submit();
    const result = await screen.findByLabelText("Prashna 三流派结果");
    expect(result.textContent).toContain("危宿");
    expect(result.textContent).toContain("Ithasala");
    expect(result.textContent).toContain("候选应期：1 项");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/full", expect.objectContaining({
      prashnaTime: "2026-10-11 12:34:00", prashnaNumber: 127, prashnaSchools: "kp,parashari,tajika",
      prashnaMatter: "marriage", date: "1987/9/4", lon: 72.8777,
    }));
  });

  it("可以只选择 Tajika；流派切换清除旧结果", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { ...expected, schools: ["tajika"], kp: undefined, parashari: undefined }, completePrashnaAvailable: true });
    render(<VedicUnifiedPrashnaPanel fields={sharedFields} chartParams={sharedParams} />);
    enter();
    fireEvent.click(screen.getByText("KP 问数", { selector: "label" }));
    expect(screen.getByRole("checkbox", { name: "KP 问数" })).not.toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: "Parāśarī 问时" }));
    submit();
    await screen.findByLabelText("Prashna 三流派结果");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/full", expect.objectContaining({ prashnaSchools: "tajika" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "KP 问数" }));
    expect(screen.queryByLabelText("Prashna 三流派结果")).toBeNull();
  });

  it("缺本命时传显式 null，防止借问时月亮构造 Tara", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { ...expected, parashari: { ...expected.parashari, taraBala: null, chandraBala: null } }, completePrashnaAvailable: true });
    render(<VedicUnifiedPrashnaPanel fields={sharedFields} chartParams={sharedParams} />);
    enter();
    fireEvent.click(screen.getByLabelText("Prashna 使用真实本命盘"));
    submit();
    const result = await screen.findByLabelText("Prashna 三流派结果");
    expect(result.textContent).toContain("无本命月亮／不可用");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/full", expect.objectContaining({ natal: null }));
  });

  it("网页环境同样经统一 RPC 取数（不因非 Tauri 提前拒绝）", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: expected, completePrashnaAvailable: true });
    render(<VedicUnifiedPrashnaPanel fields={sharedFields} chartParams={sharedParams} />);
    enter();
    submit();
    await screen.findByLabelText("Prashna 三流派结果");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/full", expect.objectContaining({ prashnaSchools: "kp,parashari,tajika" }));
  });

  it("统一响应缺一流派时拒绝显示完整结果", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { ...expected, tajika: undefined }, completePrashnaAvailable: true });
    render(<VedicUnifiedPrashnaPanel fields={sharedFields} chartParams={sharedParams} />);
    enter();
    submit();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("三流派问事推算结果不完整，请稍后重试"));
    expect(screen.queryByLabelText("Prashna 三流派结果")).toBeNull();
  });
});

describe("v3.12 问事民用历输入", () => {
  const fields = { date: "1990-01-01", time: "12:00:00", latitude: 30, longitude: 120 };
  const panels = [
    ["KP", VedicKpHoraryPanel, "KP 冻结问事时刻", "计算 KP 十二宫始", "india/prashna/kp-cusps"],
    ["Tajika", VedicTajikaHoraryPanel, "Tajika 问事时刻", "计算 Tajika 问事", "india/prashna/tajika-page"],
    ["Parashari", VedicParashariHoraryPanel, "Parashari 问事时刻", "计算 Parashari 问事", "india/prashna/parashari-page"],
    ["Prashna", VedicUnifiedPrashnaPanel, "Prashna 冻结问事时刻", "计算统一 Prashna", "india/prashna/full"],
  ] as const;

  beforeEach(() => { vi.mocked(invokeUniversalBackendRpc).mockReset().mockResolvedValue(null); });

  it.each(panels)("%s 保留已存问时的秒数", async (_name, Panel, label, button, method) => {
    vi.mocked(invokeUniversalBackendRpc).mockClear();
    render(<Panel fields={fields} chartParams={{ zone: "+08:00", prashnaTime: "2026-10-29 12:34:56" }} />);
    fireEvent.click(screen.getByRole("button", { name: button }));
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(method, expect.objectContaining({ prashnaTime: "2026-10-29 12:34:56" }));
  });

  it.each(panels)("%s 接受公元前与儒略闰日并拒绝1582缺失日期", async (_name, Panel, label, button, method) => {
    vi.mocked(invokeUniversalBackendRpc).mockClear();
    render(<Panel fields={fields} chartParams={{ zone: "+08:00" }} />);
    const input = screen.getByLabelText(label);
    for (const stamp of ["1500-02-29T05:06:07", "-0043-03-15T12:00:00"]) {
      fireEvent.change(input, { target: { value: stamp } });
      expect(screen.getByRole("button", { name: button })).toBeEnabled();
      fireEvent.click(screen.getByRole("button", { name: button }));
      expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(method, expect.objectContaining({ prashnaTime: stamp.replace("T", " ") }));
      await Promise.resolve();
    }
    fireEvent.change(input, { target: { value: "1582-10-10T12:00:00" } });
    expect(screen.getByRole("button", { name: button })).toBeDisabled();
  });
});
