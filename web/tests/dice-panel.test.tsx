import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DicePanel } from "../src/renderers/dice/DicePanel";
import { buildDiceSnapshotText, msg, rollDice } from "../src/platform/dice/index";
import * as AstroText from "../src/renderers/astroClassical/astroText.js";
import { collectAiSnapshots, collectMountedAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";

const nativeInvoke = vi.hoisted(() => vi.fn(async (_cmd: string, _args?: any) => ({} as any)));
vi.mock("@tauri-apps/api/core", () => ({ invoke: nativeInvoke }));

/**
 * 骰子占移动端面板：输入（所问之事 / 起盘时地 / 掷星星池）→ 真实投掷结果 + 原版释义 + 两盘取数。
 *
 * 投掷走原版 genParams 的逐字抽签段（diceCore.rollDice），随机源可注入（random 入参）。
 * 天象盘 = 该起盘时地的真实星盘：Tauri 走原生 calculate_chart(astrology)，浏览器走
 * /predict/dice 的 chart（未投掷时用固定探针三要素过入参校验，后端计算 chart 前会移除
 * planet/sign/house，故 chart 与掷骰无关；探针响应的 diceChart 一律丢弃）。
 * 骰子盘 = 投掷后 /predict/dice 的 predict.getDiceChart 重定位盘（Tauri 进程内 / 浏览器同源 HTTP）。
 * 缺时地 / 端点未返回 / 结构不符 → 「未取数」；请求或引擎算失败 → 「取数失败：<后端真实原因>」。绝不画近似盘。
 */

const DRAWS = [0.51234, 0.07891, 0.64012];
function seededRandom(draws: number[]) {
  let at = 0;
  return () => draws[at++ % draws.length];
}

const BIRTH = { dateStr: "2026-10-17", timeStr: "20:00:00", zone: "+08:00", lat: "31n14", lon: "121e28" };

/** 原生 calculate_chart(astrology) 的真实返回形状（宫位/星体/相位键与 Rust astro_engine 一致）。 */
function nativeSkyChart() {
  const objects = [
    { id: "Sun", type: "Planet", lon: 15.5, sign: "Aries", signlon: 15.5, house: "House1", lonspeed: 1.01 },
    { id: "Moon", type: "Planet", lon: 100.25, sign: "Cancer", signlon: 10.25, house: "House4", lonspeed: 13.2 },
    { id: "Mercury", type: "Planet", lon: 20.4, sign: "Aries", signlon: 20.4, house: "House1", lonspeed: -0.53 },
    { id: "Asc", type: "Angle", lon: 0, sign: "Aries", signlon: 0, house: "House1" },
  ];
  const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, type: "House", lon: i * 30, size: 30 }));
  return {
    kind: "astrology",
    name: "骰子天象盘",
    params: { date: "2026/10/17", time: "20:00:00", zone: "+08:00" },
    result: {
      isDiurnal: true,
      params: { birth: "2026/10/17 20:00:00", hsys: 0 },
      chart: { zodiacal: "Tropical", hsys: "Whole Sign", objects, houses },
      aspects: { normalAsp: { Sun: { Applicative: [{ asp: 120, id: "Moon", orb: 0.5 }] } } },
    },
  };
}

/** 原版 /predict/dice 响应：真实本命盘 + 重定位盘（测试金标形状）。 */
function diceEnvelopeFor(payload: any) {
  const chart = nativeSkyChart().result;
  return {
    ResultCode: 0,
    Result: { chart, diceChart: chart, planet: payload.planet, sign: payload.sign, house: payload.house },
  };
}

function installNativeMock() {
  nativeInvoke.mockReset();
  nativeInvoke.mockImplementation(async (cmd: string, args?: any) => {
    if (cmd === "universal_backend_rpc") {
      return diceEnvelopeFor(args?.payload || {});
    }
    return nativeSkyChart();
  });
}

let fetchMock: ReturnType<typeof vi.fn>;

function installFetchMock() {
  fetchMock = vi.fn(async (_url: string, init?: any) => {
    const body = JSON.parse(init?.body || "{}");
    const chart = nativeSkyChart().result;
    return {
      ok: true,
      status: 200,
      json: async () => ({ chart, diceChart: chart, planet: body.planet, sign: body.sign, house: body.house }),
    };
  });
  vi.stubGlobal("fetch", fetchMock);
}

beforeEach(() => {
  __resetAiSnapshots();
  __resetTechniqueSnapshots();
  installNativeMock();
  installFetchMock();
});

afterEach(() => {
  __resetTechniqueSnapshots();
  delete (window as any).__TAURI_INTERNALS__;
  vi.unstubAllGlobals();
  __resetAiSnapshots();
});

describe("骰子面板 · 未投掷前", () => {
  it("未投掷：无结果、无快照；两盘在缺时地时显式「未取数」并说明骰子盘需后端", () => {
    const view = render(<DicePanel random={seededRandom(DRAWS)} />);
    expect(screen.getByLabelText("骰子未投掷").textContent).toContain("未投掷");
    expect(screen.queryByLabelText("骰子结果")).toBeNull();
    expect(collectAiSnapshots()).toHaveLength(0);
    const charts = screen.getByLabelText("骰子盘与天象盘");
    expect(charts.textContent).toContain("暂无数据");
    expect(charts.textContent).toContain("骰子盘");
    expect(screen.getByLabelText("天象盘暂无数据").textContent).toContain("缺少 ");
    expect(view.container.textContent).not.toContain("undefined");
  });
});

describe("骰子面板 · 投掷（原版抽签段现算）", () => {
  it("投掷结果逐字等于原版 genParams 抽签段（行星/星座/宫位符号同名，来源为 AstroText）", () => {
    render(<DicePanel random={seededRandom(DRAWS)} />);
    fireEvent.click(screen.getByLabelText("投掷六面骰"));
    const expected = rollDice({ tradition: 1 }, seededRandom(DRAWS));
    const result = screen.getByLabelText("骰子结果");
    expect(result.dataset.planetId).toBe(expected.planet);
    expect(result.dataset.signId).toBe(expected.sign);
    expect(result.dataset.houseIndex).toBe(String(expected.house));
    expect(result.textContent).toContain(AstroText.AstroMsg[expected.planet]);
    expect(result.textContent).toContain(AstroText.AstroMsgCN[expected.planet]);
    expect(result.textContent).toContain(AstroText.AstroMsg[expected.sign]);
    expect(result.textContent).toContain(AstroText.AstroMsg["House" + (expected.house + 1)]);
    // 释义来自原版 AstroMeaningData（真实词条，不编造）
    const meaning = screen.getByLabelText("骰子结果释义");
    expect(meaning.textContent!.length).toBeGreaterThan(20);
  });

  it("AI 快照 dice.cast：正文为原版 buildDiceSnapshotText 现算 + 两盘取数状态如实写出", () => {
    render(<DicePanel random={seededRandom(DRAWS)} dateStr="2026-10-17" timeStr="20:00:00" zone="+08:00" />);
    fireEvent.change(screen.getByLabelText("所问之事"), { target: { value: "明日出行顺利吗" } });
    fireEvent.click(screen.getByLabelText("投掷六面骰"));
    const expected = rollDice({ tradition: 1 }, seededRandom(DRAWS));
    const snaps = collectAiSnapshots();
    const mounted = snaps.filter((s) => s.id === "dice.cast");
    expect(mounted).toHaveLength(1);
    expect(mounted[0].title).toContain("骰子");
    const coreText = buildDiceSnapshotText(
      { date: "2026-10-17", time: "20:00:00", zone: "+08:00", lon: "暂无数据", lat: "暂无数据", tradition: 1 },
      { planet: expected.planet, sign: expected.sign, house: expected.house, diceChart: null, chart: null },
      "明日出行顺利吗",
    );
    expect(mounted[0].text.startsWith(coreText)).toBe(true);
    expect(mounted[0].text).toContain("明日出行顺利吗");
    expect(mounted[0].text).toContain("[骰子结果]");
    expect(mounted[0].text).toContain("骰子盘暂无数据");
    expect(mounted[0].text).toContain("天象盘暂无数据");
    expect(mounted[0].text).not.toContain("undefined");
  });

  it("掷星星池切换：传统七政 / 含三王星两档都按原版池现算", () => {
    render(<DicePanel random={seededRandom(DRAWS)} />);
    fireEvent.change(screen.getByLabelText("掷星星池"), { target: { value: "0" } });
    fireEvent.click(screen.getByLabelText("投掷六面骰"));
    expect(screen.getByLabelText("骰子结果").dataset.planetId).toBe(rollDice({ tradition: 0 }, seededRandom(DRAWS)).planet);
    fireEvent.change(screen.getByLabelText("掷星星池"), { target: { value: "1" } });
    fireEvent.click(screen.getByLabelText("投掷六面骰"));
    const trad = rollDice({ tradition: 1 }, seededRandom(DRAWS));
    expect(screen.getByLabelText("骰子结果").dataset.planetId).toBe(trad.planet);
    expect(screen.getByLabelText("起盘信息").textContent).toContain("掷星不含三王星");
  });

  it("缺起盘时地：显式未取数，不臆造「此刻」", () => {
    render(<DicePanel random={seededRandom(DRAWS)} />);
    const info = screen.getByLabelText("起盘信息");
    expect(info.textContent).toContain("暂无数据");
    expect(info.textContent).not.toContain("undefined");
    fireEvent.click(screen.getByLabelText("投掷六面骰"));
    expect(screen.getByLabelText("骰子结果")).toBeTruthy();
  });

  it("卸载后快照注销", () => {
    const view = render(<DicePanel random={seededRandom(DRAWS)} />);
    fireEvent.click(screen.getByLabelText("投掷六面骰"));
    expect(collectMountedAiSnapshots()).toHaveLength(1);
    view.unmount();
    expect(collectMountedAiSnapshots()).toHaveLength(0);
  });
});

describe("骰子面板 · 浏览器 /predict/dice 双通道真实取数", () => {
  it("未投掷也先取真实天象盘：探针三要素仅过原版入参校验，chart 与掷骰无关", async () => {
    render(<DicePanel random={seededRandom(DRAWS)} {...BIRTH} />);
    const table = await screen.findByLabelText("天象盘宫位与星体");
    expect(table.textContent).toContain(msg("Sun"));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as any[];
    expect(url).toBe("/api/v1/predict/dice");
    // 天象盘取数时尚未投掷，只能用固定探针三元组通过原版 /predict/dice 的入参校验；
    // 后端在计算 chart 前移除 planet/sign/house，因此 chart 是该时地真实本命盘。
    expect(JSON.parse(init.body)).toMatchObject({
      date: "2026/10/17", time: "20:00:00", zone: "+08:00",
      lat: "31n14", lon: "121e28",
      planet: "Sun", sign: "Aries", house: 0,
      tradition: 0, ad: 1,
    });
    const sky = screen.getByLabelText("天象盘");
    expect(sky.textContent).toContain("骰子盘附带的起占天象盘");
    expect(sky.textContent).not.toContain("calculate_chart");
    // 探针响应的 diceChart 一律丢弃：未投掷前不出现骰子盘。
    expect(screen.queryByLabelText("骰子盘宫位与星体")).toBeNull();
    expect(screen.getByLabelText("骰子未投掷")).toBeTruthy();
  });

  it("投掷后 POST /api/v1/predict/dice，并用真实 diceChart 渲染骰子盘", async () => {
    render(<DicePanel random={seededRandom(DRAWS)} {...BIRTH} />);
    // 先让天象盘探针落定，随后投掷只再发一次真实三元组请求。
    await screen.findByLabelText("天象盘宫位与星体");
    fireEvent.click(screen.getByLabelText("投掷六面骰"));
    const table = await screen.findByLabelText("骰子盘宫位与星体");
    expect(table.textContent).toContain(msg("Sun"));
    const expected = rollDice({ tradition: 1 }, seededRandom(DRAWS));
    await waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(2));
    const [url, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1] as any[];
    expect(url).toBe("/api/v1/predict/dice");
    expect(JSON.parse(init.body)).toMatchObject({
      date: "2026/10/17", time: "20:00:00", zone: "+08:00",
      lat: "31n14", lon: "121e28",
      planet: expected.planet, sign: expected.sign, house: expected.house,
      tradition: 1, ad: 1,
    });
    expect(screen.queryByLabelText("骰子盘暂无数据")).toBeNull();
  });

  it("探针取数失败：天象盘显式计算暂未完成（带后端真实原因），不画近似盘", async () => {
    fetchMock.mockImplementation(async () => ({
      ok: false,
      status: 400,
      json: async () => ({ code: "INVALID_INPUT", message: "dice: 起盘时间非法" }),
    }));
    render(<DicePanel random={seededRandom(DRAWS)} {...BIRTH} />);
    const alert = await screen.findByLabelText("天象盘暂无数据");
    await waitFor(() => expect(alert.textContent).toContain("dice: 起盘时间非法"));
    expect(screen.queryByLabelText("天象盘宫位与星体")).toBeNull();
  });

  it("端点 400：显示后端真实原因，不画骰子盘", async () => {
    fetchMock.mockImplementation(async () => ({
      ok: false,
      status: 400,
      json: async () => ({ code: "INVALID_INPUT", message: "dice: 缺少 time" }),
    }));
    render(<DicePanel random={seededRandom(DRAWS)} {...BIRTH} />);
    fireEvent.click(screen.getByLabelText("投掷六面骰"));
    const alert = await screen.findByLabelText("骰子盘暂无数据");
    await waitFor(() => expect(alert.textContent).toContain("dice:缺少 time"));
    expect(screen.queryByLabelText("骰子盘宫位与星体")).toBeNull();
  });

  it("返回结构不可校验：显式暂无数据，不画残缺盘", async () => {
    fetchMock.mockImplementation(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        chart: { chart: { objects: [], houses: [] } },
        diceChart: { chart: { objects: [], houses: [] } },
        planet: "Sun", sign: "Aries", house: 0,
      }),
    }));
    render(<DicePanel random={seededRandom(DRAWS)} {...BIRTH} />);
    fireEvent.click(screen.getByLabelText("投掷六面骰"));
    const alert = await screen.findByLabelText("骰子盘暂无数据");
    await waitFor(() => expect(alert.textContent).toContain("diceChart 不可用"));
    expect(screen.queryByLabelText("骰子盘宫位与星体")).toBeNull();
  });
});

describe("骰子面板 · 天象盘原生 calculate_chart 取数（T2/B1）", () => {
  beforeEach(() => {
    (window as any).__TAURI_INTERNALS__ = {};
  });
  afterEach(() => {
    installNativeMock();
  });

  it("起盘时地齐全时调原生 calculate_chart(astrology)，并按原版盘面结构渲染真实星体/宫位/相位", async () => {
    render(<DicePanel random={seededRandom(DRAWS)} {...BIRTH} />);
    const table = await screen.findByLabelText("天象盘宫位与星体");
    expect(nativeInvoke).toHaveBeenCalledTimes(1);
    const [cmd, args] = nativeInvoke.mock.calls[0] as any[];
    expect(cmd).toBe("calculate_chart");
    expect(args.kind).toBe("astrology");
    // 原版 dice 参数口径：起盘时地原样下传；背景盘面按完整星集（tradition:0）
    expect(args.params).toMatchObject({
      date: "2026/10/17", time: "20:00:00", zone: "+08:00", lat: "31n14", lon: "121e28", tradition: 0,
    });
    // 盘面真值：House1 的太阳 15° / 月亮落 House4 10° / 水星逆行
    const text = table.textContent || "";
    expect(text).toContain(msg("House1"));
    expect(text).toContain(msg("Sun"));
    expect(text).toContain(msg("Moon"));
    expect(text).toContain("15");
    expect(text).toContain("10");
    expect(text).toContain("逆");
    // 相位段由随包 buildChartAspectLines 产行（原版 DiceMain 同源）
    const aspects = await screen.findByLabelText("天象盘相位");
    expect(aspects.textContent).toContain("120");
    expect(aspects.textContent).toContain("入相");
    // 未投掷前不臆造骰子盘：显式提示投掷后由 /predict/dice 真算。
    expect(screen.getByLabelText("骰子盘暂无数据").textContent).toContain("骰子盘");
  });

  it("两盘真值写入 AI 快照（天象盘 + /predict/dice 骰子盘）", async () => {
    render(<DicePanel random={seededRandom(DRAWS)} {...BIRTH} />);
    await screen.findByLabelText("天象盘宫位与星体");
    fireEvent.click(screen.getByLabelText("投掷六面骰"));
    const diceTable = await screen.findByLabelText("骰子盘宫位与星体");
    expect(diceTable.textContent).toContain(msg("Sun"));
    await waitFor(() => {
      const text = collectAiSnapshots().find((s) => s.id === "dice.cast")?.text || "";
      expect(text).toContain("[骰子盘宫位与星体]");
    });
    const text = collectAiSnapshots().find((s) => s.id === "dice.cast")!.text;
    expect(text).toContain("[天象盘宫位与星体]");
    expect(text).toContain("[天象盘相位]");
    expect(text).toContain("本次起占星盘");
    expect(text).toContain("[骰子盘相位]");
    expect(text).toContain("本次投掷实算");
    expect(text).not.toContain("骰子盘暂无数据");
  });

  it("原生返回结构不完整（缺 12 宫 / 缺 signlon）→ 暂无数据，不画残缺盘面", async () => {
    nativeInvoke.mockImplementation(async () => ({
      kind: "astrology",
      result: { chart: { objects: [{ id: "Sun", type: "Planet", house: "House1" }], houses: [] } },
    }));
    render(<DicePanel random={seededRandom(DRAWS)} {...BIRTH} />);
    const alert = await screen.findByLabelText("天象盘暂无数据");
    expect(alert.textContent).toMatch(/^暂无数据：天象盘——/);
    expect(alert.textContent).toContain("不是 12 宫");
    expect(screen.queryByLabelText("天象盘宫位与星体")).toBeNull();
  });

  it("RPC 失败 → 显式计算暂未完成并带后端真实原因，不画近似盘", async () => {
    nativeInvoke.mockImplementation(async () => {
      throw new Error("Swiss Ephemeris: ephe/ path not configured");
    });
    render(<DicePanel random={seededRandom(DRAWS)} {...BIRTH} />);
    const alert = await screen.findByLabelText("天象盘暂无数据");
    expect(alert.textContent).toMatch(/^计算暂未完成：天象盘——/);
    expect(alert.textContent).toContain("ephe/ path not configured");
    expect(screen.queryByLabelText("天象盘宫位与星体")).toBeNull();
    // 骰子盘同样不因失败而画任何近似盘
    expect(screen.getByLabelText("骰子盘暂无数据")).toBeTruthy();
  });

  it("非原生环境：不调 Tauri calculate_chart，改走 /predict/dice 探针取真实天象盘", async () => {
    delete (window as any).__TAURI_INTERNALS__;
    render(<DicePanel random={seededRandom(DRAWS)} {...BIRTH} />);
    const table = await screen.findByLabelText("天象盘宫位与星体");
    expect(table.textContent).toContain(msg("Sun"));
    expect(nativeInvoke).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("天象盘未取数")).toBeNull();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/predict/dice", expect.anything(),
    ));
  });

  it("宿主已携带原版 diceChart 时直接渲染该真值，不再臆造", async () => {
    delete (window as any).__TAURI_INTERNALS__;
    const host = nativeSkyChart().result;
    render(<DicePanel random={seededRandom(DRAWS)} chart={{ kind: "astrology", result: host, diceChart: host }} {...BIRTH} />);
    const dice = await screen.findByLabelText("骰子盘宫位与星体");
    expect(dice.textContent).toContain(msg("Sun"));
    expect(nativeInvoke).not.toHaveBeenCalled();
  });
});
