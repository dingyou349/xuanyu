import { chooseSelectValue } from "./helpers/select";
import { afterEach, describe, expect, it, beforeEach, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BabylonPanel, babylonJdnOf, babylonResultOf } from "../src/renderers/babylon/BabylonPanel";
import { __resetAiSnapshots, collectAiSnapshots } from "../src/ai/snapshotRegistry";
import * as Babylon from "../src/platform/babylon";
import * as tauriBridge from "../src/platform/tauriBridge";
import { clearBabylonSkyCache } from "../src/platform/babylon/babylonSkyStore";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const nativeInvoke = vi.hoisted(() => vi.fn(async (_cmd: string, _args?: any) => ({} as any)));
vi.mock("@tauri-apps/api/core", () => ({ invoke: nativeInvoke }));

/**
 * 巴比伦占星面板：真实值 / 未取数 / 口径闸 / AI 快照。
 *
 * 输入为构造的恒星黄道盘（与 /chart Result 同形）；断言一律取自逐字随包引擎的实算输出，
 * 面板不得出现写死值、示例值或估算值；缺盘缺历日一律显式「未取数」。
 */

const SIDEREAL_LONS: Record<string, number> = {
  Moon: 100.25, Sun: 15.5, Jupiter: 200.1, Venus: 50.75, Mercury: 20.4, Saturn: 300.9, Mars: 195.2,
};

function mkChart({ sidereal = true, date = "2026-10-17" } = {}) {
  const objects = Object.entries(SIDEREAL_LONS).map(([id, lon]) => ({
    id, lon, sign: "Aries", signlon: lon % 30, house: "House1", movedir: "Direct", lonspeed: 1,
  }));
  const result = {
    isDiurnal: true,
    chart: {
      zodiacal: sidereal ? "Sidereal" : "Tropical",
      siderealAyanamsa: sidereal ? "aldebaran_15tau" : "",
      objects, houses: [], antiscias: { antiscia: [], cantiscia: [] },
    },
    params: { date, time: "12:00:00", zone: "+08:00" },
  };
  return { kind: "astrology", name: "测试盘", params: { date }, result };
}

const jdnOfTest = Babylon.julianDayIndex(2026, 10, 17);

beforeEach(() => { __resetAiSnapshots(); });
afterEach(() => { cleanup(); __resetAiSnapshots(); });

describe("巴比伦占星面板 · 取数与口径", () => {
  it("无星盘、无历日：显式未取数，不生成示例盘", () => {
    render(<BabylonPanel />);
    expect(screen.getByLabelText("巴比伦口径状态").textContent).toContain("未取数");
    // 个人星盘页在无 JDN 时不给任何位置读数
    expect(document.body.textContent).toContain("未取数：缺出生历日");
    expect(screen.queryByRole("img", { name: /恒星黄道星盘/ })).toBeNull();
  });

  it("恒星黄道（毕宿锚）盘：口径闸通过并给出真实读数（与引擎实算一致）", () => {
    const chart = mkChart();
    render(<BabylonPanel chart={chart} />);
    expect(screen.getByLabelText("巴比伦口径状态").textContent).toContain("✓ 口径");
    const wheel=screen.getByRole("img",{name:"恒星黄道星盘（12 宫楔文名环 + 七曜 + 距星）"});
    expect(wheel.querySelector("circle")?.getAttribute("stroke")).toBe("var(--theme-ring-stroke, #C2A05A)");
    expect(wheel.querySelector('[data-wheel-point="sun"]')?.textContent).toBe("A");
    const bab = Babylon.buildHoroscope(Babylon.chartToLons(chart.result), jdnOfTest, { dodecaVariant: "B" });
    expect(document.body.textContent).toContain(bab.babylonianDateText);
    // 七曜按宫：太阳行的宫/度与引擎一致
    const sun = bab.rows.find((r: any) => r.key === "sun");
    expect(document.body.textContent).toContain(`${sun.signInfo.cn} ${Math.floor(sun.deg)}°`);
    // 分至与天狼星（图式方案）
    expect(document.body.textContent).toContain(bab.uruk.text.ve);
    expect(document.body.textContent).toContain(bab.uruk.text.siriusRise);
  });

  it("非毕宿锚口径盘：显式警告且不以后者冒充（位置类读数标注未取数）", () => {
    const chart = mkChart({ sidereal: false });
    render(<BabylonPanel chart={chart} />);
    expect(screen.getByLabelText("巴比伦口径状态").textContent).toContain("○");
    expect(document.body.textContent).toContain("非「恒星黄道 · 毕宿锚」");
    expect(document.body.textContent).toContain("下列位置读数不作为巴比伦星盘呈现");
  });

  it("实算历象段在服务不可达时显式「未取数」，不估算朔望/食/NA·KUR", () => {
    render(<BabylonPanel chart={mkChart()} />);
    expect(document.body.textContent).toContain("未取数：历象数据暂不可用");
    expect(document.body.textContent).not.toContain("推定朔望");
  });

  it("babylonResultOf / babylonJdnOf：信封与裸 Result 皆可，历日缺则 null", () => {
    const chart = mkChart();
    expect(babylonResultOf(chart).result).toBeTruthy();
    expect(babylonResultOf(chart.result).result).toBeTruthy();
    expect(babylonResultOf(null).result).toBeNull();
    expect(babylonJdnOf(chart.result)).toBe(jdnOfTest);
    expect(babylonJdnOf(null, "2026-10-17")).toBe(jdnOfTest);
    expect(babylonJdnOf(null, "")).toBeNull();
  });
});

describe("巴比伦占星面板 · 八文类子页签（原版结构）", () => {
  it("子页签齐全：个人星盘/数理星历/图式天文/微黄道/医疗占星/天象预兆/年历预测/吉日历", () => {
    render(<BabylonPanel chart={mkChart()} />);
    for (const label of ["个人星盘", "数理星历", "图式天文", "微黄道", "医疗占星", "天象预兆", "年历预测", "吉日历"]) {
      expect(screen.getByRole("tab", { name: label }), label).toBeTruthy();
    }
  });

  it("图式天文页：Mul.Apin 三道星空与偕日升表为随包数据真值", () => {
    render(<BabylonPanel chart={mkChart()} />);
    fireEvent.click(screen.getByRole("tab", { name: "图式天文" }));
    expect(document.body.textContent).toContain(Babylon.MULAPIN.paths.enlil.cn);
    expect(document.body.textContent).toContain(String(Babylon.MULAPIN.paths.enlil.count));
    expect(document.body.textContent).toContain(Babylon.MULAPIN.heliacal[0].stars);
    expect(document.body.textContent).toContain(Babylon.BABYLON_ZIQPU_MULAPIN[0]);
  });

  it("微黄道页：三算法读出与 144 微段网格来自引擎实算", () => {
    render(<BabylonPanel chart={mkChart()} />);
    fireEvent.click(screen.getByRole("tab", { name: "微黄道" }));
    const lon = SIDEREAL_LONS.Moon;
    const dd = Babylon.dodeca12(lon, "B");
    const d13 = Babylon.kalendertextD(lon);
    expect(document.body.textContent).toContain(`×13（图式月）：13×L mod 360 = ${d13.toFixed(1)}°`);
    expect(document.body.textContent).toContain(`第 ${dd.microIndex} 段`);
    // 144 单元按钮（12×12）
    const gridButtons = document.querySelectorAll("button[title*='段（']");
    expect(gridButtons.length).toBe(144);
  });

  it("吉日历页：30 格月历 + 生日高亮 + 理想满月/凶日标注", () => {
    render(<BabylonPanel chart={mkChart()} />);
    fireEvent.click(screen.getByRole("tab", { name: "吉日历" }));
    const bab = Babylon.buildHoroscope(Babylon.chartToLons(mkChart().result), jdnOfTest, { dodecaVariant: "B" });
    expect(document.body.textContent).toContain("出生日");
    expect(document.body.textContent).toContain(String(bab.babylonianDate.day));
    expect(document.body.textContent).toContain("理想满月");
    expect(document.body.textContent).toContain("满月落此凶");
    expect(document.body.textContent).toContain(Babylon.HEMEROLOGY.iqqurIpus);
  });

  it("数理星历页：五星现象序列表（System A/B）与月亮多列来自引擎", () => {
    render(<BabylonPanel chart={mkChart()} />);
    fireEvent.click(screen.getByRole("tab", { name: "数理星历" }));
    const anchor = SIDEREAL_LONS.Jupiter;
    const series = Babylon.jupiterSeriesA(anchor, 24);
    expect(document.body.textContent).toContain(`${series[0].lon.toFixed(2)}°`);
    expect(document.body.textContent).toContain(`${series[0].months} 月 + ${Babylon.sexFormat(series[0].tithi, { frac: 2 })} t`);
    for (const c of Babylon.verifyPeriods()) expect(c.ok, `周期恒等式 ${c.name}`).toBe(true);
  });

  it("医疗占星/天象预兆/年历预测三页：随包数据真值（宫→部位、四国、目标年周期）", () => {
    render(<BabylonPanel chart={mkChart()} />);
    fireEvent.click(screen.getByRole("tab", { name: "医疗占星" }));
    expect(document.body.textContent).toContain(Babylon.BABYLON_SIGNS[0].body);
    // 初始选中 = 本盘月亮所在宫（月 100.25° → 巨蟹，第 4 宫）的楔文部位
    expect(document.body.textContent).toContain(Babylon.BABYLON_SIGNS[3].bodyAkk);
    expect(document.body.textContent).toContain(Babylon.NOTES.melothesia);
    fireEvent.click(screen.getByRole("tab", { name: "天象预兆" }));
    expect(document.body.textContent).toContain(Babylon.FOUR_LANDS[0].land.split("(")[0]);
    expect(document.body.textContent).toContain(Babylon.EAE.mechanism);
    expect(document.body.textContent).toContain(Babylon.EAE.examples[0].text);
    fireEvent.click(screen.getByRole("tab", { name: "年历预测" }));
    expect(document.body.textContent).toContain(Babylon.GOAL_YEAR[0].cn);
    expect(document.body.textContent).toContain(Babylon.SAROS.days);
    expect(document.body.textContent).toContain(Babylon.LUNAR_SIX[0].cune);
  });

  it("派系三档：切换 systemB 后数理星历递推口径与读数随之改变（真实生效项）", () => {
    render(<BabylonPanel chart={mkChart()} />);
    fireEvent.click(screen.getByRole("tab", { name: "数理星历" }));
    chooseSelectValue("巴比伦派系", "systemB");
    expect(document.body.textContent).toContain("锯齿函数（System B · 木星表）");
    const seriesB = Babylon.jupiterSeriesB(SIDEREAL_LONS.Jupiter, 24);
    expect(document.body.textContent).toContain(`${seriesB[0].lon.toFixed(2)}°`);
  });
});

describe("巴比伦占星面板 · AI 快照", () => {
  const skyCase = JSON.parse(readFileSync(resolve(process.cwd(), "../rust/horosa-western/test-data/babylon-tables-v314.json"), "utf8")).cases[0];
  function chartWithSky(sidereal = true) {
    const chart = mkChart({ sidereal, date: skyCase.params.date });
    chart.params = { ...skyCase.params };
    chart.result.params = { ...skyCase.params };
    return chart;
  }
  beforeEach(() => {
    clearBabylonSkyCache();
    vi.spyOn(tauriBridge, "invokeUniversalBackendRpc").mockImplementation(async endpoint => {
      if (endpoint === "astroextra/babylontables") return { ResultCode: 0, Result: structuredClone(skyCase.result) };
      throw new Error("This sky-table case does not provide the separate ephemeris dependency");
    });
  });
  afterEach(() => { vi.restoreAllMocks(); clearBabylonSkyCache(); });

  it("拿到 bab 与实算天象后注册 babylon.chart，文本含正文与口径说明", async () => {
    const chart = chartWithSky();
    render(<BabylonPanel chart={chart} />);
    await waitFor(() => {
      const snaps = collectAiSnapshots();
      expect(snaps.map((s) => s.id)).toContain("babylon.chart");
    });
    expect(tauriBridge.invokeUniversalBackendRpc).toHaveBeenCalledWith("astroextra/babylontables", expect.objectContaining(skyCase.params));
    const snap = collectAiSnapshots().find((s) => s.id === "babylon.chart")!;
    const [year, month, day] = skyCase.params.date.split("/").map(Number);
    const bab = Babylon.buildHoroscope(Babylon.chartToLons(chart.result), Babylon.julianDayIndex(year, month, day), { dodecaVariant: "B" });
    expect(snap.text).toContain("[起盘信息]");
    expect(snap.text).toContain(bab.babylonianDateText);
    expect(snap.text).toContain("恒星黄道 · 毕宿锚");
    expect(snap.text).toContain("实算历象（朔望/邻近食/NA·KUR）：未取数");
    expect(snap.text).toContain("不估算");
    expect(snap.text).toContain("[天象实算]");
  });

  it("缺少天象表所需的时空参数时不注册完整快照", () => {
    render(<BabylonPanel chart={mkChart()} />);
    expect(collectAiSnapshots().map((s) => s.id)).not.toContain("babylon.chart");
    expect(vi.mocked(tauriBridge.invokeUniversalBackendRpc).mock.calls.filter(([endpoint]) => endpoint === "astroextra/babylontables")).toHaveLength(0);
  });

  it("无盘时不注册快照（严禁无结果注册）", () => {
    render(<BabylonPanel />);
    expect(collectAiSnapshots().map((s) => s.id)).not.toContain("babylon.chart");
  });

  it("非毕宿锚口径：快照显式写入警告，不冒充", async () => {
    render(<BabylonPanel chart={chartWithSky(false)} />);
    await waitFor(() => {
      expect(collectAiSnapshots().map((s) => s.id)).toContain("babylon.chart");
    });
    const snap = collectAiSnapshots().find((s) => s.id === "babylon.chart")!;
    expect(snap.text).toContain("警告：本盘非恒星黄道（毕宿锚）口径");
  });
});

/**
 * T3/B2 原生接线：`calculate_chart(astrology)` + zodiacal=1 + siderealAyanamsa='aldebaran_15tau'。
 * Rust 的真实返回形状：口径自报在 `result.chart.zodiacal` 与 `result.params.siderealAyanamsa`
 * （astro_engine.rs:826）；只有两者同时匹配才渲染位置读数，否则保持「未取数」。
 */
function nativeChartResult({ sidereal = true, ayanamsa = "aldebaran_15tau" }: { sidereal?: boolean; ayanamsa?: string } = {}) {
  const objects = Object.entries(SIDEREAL_LONS).map(([id, lon]) => ({
    id, type: "Planet", lon, sign: "Aries", signlon: lon % 30, house: "House1", movedir: "Direct", lonspeed: 1,
  }));
  return {
    isDiurnal: true,
    params: {
      birth: "2026/10/17 12:00:00", hsys: 0,
      zodiacal: sidereal ? "Sidereal" : "Tropical",
      siderealAyanamsa: sidereal ? ayanamsa : "",
    },
    chart: { zodiacal: sidereal ? "Sidereal" : "Tropical", objects, houses: [], antiscias: { antiscia: [], cantiscia: [] } },
  };
}

const NATIVE_INPUT = { dateStr: "2026-10-17", timeStr: "12:00:00", zone: "+08:00", lon: 116.4, lat: 39.9 };

describe("巴比伦占星面板 · 恒星黄道原生 calculate_chart 取数（T3/B2）", () => {
  beforeEach(() => {
    __resetAiSnapshots();
    (window as any).__TAURI_INTERNALS__ = {};
    nativeInvoke.mockReset();
    nativeInvoke.mockImplementation(async () => ({ kind: "astrology", name: "巴比伦", result: nativeChartResult() }));
  });
  afterEach(() => {
    cleanup();
    delete (window as any).__TAURI_INTERNALS__;
    nativeInvoke.mockReset();
    __resetAiSnapshots();
  });

  it("按原版参数调原生端点；口径自报匹配后渲染真实位置读数", async () => {
    render(<BabylonPanel {...NATIVE_INPUT} />);
    fireEvent.click(screen.getByRole("button", { name: /按输入排盘（恒星黄道·毕宿锚）/ }));
    await waitFor(() => expect(screen.getByLabelText("巴比伦口径状态").textContent).toContain("✓ 口径"));
    // 本盘只调一次 calculate_chart（历象段另走 universal_backend_rpc("astroextra/ephemeris")，故按命令过滤）
    const chartCalls = nativeInvoke.mock.calls.filter((call) => call[0] === "calculate_chart");
    expect(chartCalls).toHaveLength(1);
    const args = chartCalls[0][1] as any;
    expect(args.kind).toBe("astrology");
    expect(args.params).toMatchObject({ date: "2026/10/17", zodiacal: 1, siderealAyanamsa: "aldebaran_15tau" });
    // 位置读数与随包引擎实算一致（不是任何示例值）
    const lons = Babylon.chartToLons({ chart: nativeChartResult().chart });
    const bab = Babylon.buildHoroscope(lons, jdnOfTest, { dodecaVariant: "B" });
    const sun = bab.rows.find((r: any) => r.key === "sun");
    expect(document.body.textContent).toContain(`${sun.signInfo.cn} ${Math.floor(sun.deg)}°`);
    expect(document.body.textContent).toContain(bab.uruk.text.ve);
  });

  it("原生返回口径不符（Tropical / 非毕宿锚）→ 显式拒绝，位置类读数保持未取数", async () => {
    nativeInvoke.mockImplementation(async () => ({ kind: "astrology", result: nativeChartResult({ sidereal: false }) }));
    render(<BabylonPanel {...NATIVE_INPUT} />);
    fireEvent.click(screen.getByRole("button", { name: /按输入排盘（恒星黄道·毕宿锚）/ }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("口径不符");
    expect(alert.textContent).toContain("非「恒星黄道 · 毕宿锚」");
    // 口径闸挡下后不渲染任何位置读数（七曜逐行「待星历数据（未取数）」）
    expect(screen.getByLabelText("巴比伦口径状态").textContent).toContain("未取数：尚无星盘");
    expect(document.body.textContent).toContain("待星历数据（未取数）");
  });

  it("岁差制不匹配（Sidereal 但 ayanamsa=lahiri）同样拒绝渲染位置", async () => {
    nativeInvoke.mockImplementation(async () => ({
      kind: "astrology", result: nativeChartResult({ ayanamsa: "lahiri" }),
    }));
    render(<BabylonPanel {...NATIVE_INPUT} />);
    fireEvent.click(screen.getByRole("button", { name: /按输入排盘（恒星黄道·毕宿锚）/ }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("lahiri");
    expect(alert.textContent).toContain("口径不符");
    expect(document.body.textContent).toContain("待星历数据（未取数）");
  });

  it("原生 RPC 失败 → 显式失败原因，位置类读数保持未取数", async () => {
    nativeInvoke.mockImplementation(async () => {
      throw new Error("Swiss Ephemeris: sepl_18.se1 missing");
    });
    render(<BabylonPanel {...NATIVE_INPUT} />);
    fireEvent.click(screen.getByRole("button", { name: /按输入排盘（恒星黄道·毕宿锚）/ }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("sepl_18.se1 missing");
    expect(document.body.textContent).toContain("待星历数据（未取数）");
  });

  it("网页本地服务不可达时显式失败（不以离线/夹具盘顶替恒星黄道盘）", async () => {
    delete (window as any).__TAURI_INTERNALS__;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => {
      throw new Error("connect ECONNREFUSED 127.0.0.1:8090");
    }) as any;
    try {
      render(<BabylonPanel {...NATIVE_INPUT} />);
      fireEvent.click(screen.getByRole("button", { name: /按输入排盘（恒星黄道·毕宿锚）/ }));
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain("无法连接服务");
      expect(nativeInvoke).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain("待星历数据（未取数）");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
