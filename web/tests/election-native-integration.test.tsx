import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ElectionPanel } from "../src/renderers/election/ElectionPanel";
import { __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { calculateChartNative, invokeUniversalBackendRpc } from "../src/platform/tauriBridge";
import { buildFacts } from "../src/renderers/astroClassical/chartFacts.js";
import { mundaneIntegration, natalIntegration } from "../src/platform/election";
import moment from "../src/platform/election/adapters/momentCompat.js";
import { generateCandidates } from "../src/platform/election/workflow.js";
import { natalParamsOf, fetchElectionPdHits } from "../src/platform/election/electionNative";
import { chooseSelectOption } from "./helpers/select";

const { runElectionScanSpy } = vi.hoisted(() => ({ runElectionScanSpy: vi.fn() }));
vi.mock("../src/platform/election", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/platform/election")>();
  return { ...actual, runElectionScan: (...args: Parameters<typeof actual.runElectionScan>) => {
    runElectionScanSpy(...args);
    return actual.runElectionScan(...args);
  } };
});

/**
 * 择日合参四段 + 择优扫描的真实取数测试。
 *
 * tauriBridge 用真实端点信封 mock：
 *   - calculateChartNative → { kind, params, result: /chart Result }
 *   - invokeUniversalBackendRpc → astroextra/ephemeris / jieqi/24-real-swiss 的 { ResultCode, Result }
 * 断言的是「调用了哪个端点、以什么参数、渲染了引擎/端点返回的哪些真实字段」；
 * 每个失败路径都必须 fail-closed（显式未取数，不出现伪造结论）。
 */
vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: vi.fn(() => false),
  calculateChartNative: vi.fn(),
  invokeUniversalBackendRpc: vi.fn(),
  invokeRustBackend: vi.fn(),
}));

const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/election-original-source-oracle.json"), "utf8"),
);
const CHART = oracle.charts.c1;

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
const chartEnvelope = (params: Record<string, any>, extra?: Record<string, any>) => ({
  kind: "astrology",
  name: "mock-chart",
  params,
  result: { ...clone(CHART), ...(extra || {}), params },
});

function renderPanel() {
  return render(
    <ElectionPanel
      chart={{ kind: "astrology", result: CHART }}
      dateStr="2026-01-01"
      timeStr="12:00:00"
      zone="+08:00"
      lon={116.4}
      lat={39.9}
    />,
  );
}

function clickHeshen() {
  fireEvent.click(screen.getByRole("tab", { name: "合参" }));
}

beforeEach(() => {
  __resetAiSnapshots();
  vi.clearAllMocks();
  vi.mocked(calculateChartNative).mockImplementation(async (payload: any) => chartEnvelope(payload.params) as any);
});

afterEach(() => {
  __resetAiSnapshots();
});

describe("择日合参 · 本命过运（宿主本命盘 × 真实择日盘）", () => {
  it("按择日时刻走 calculateChartNative，并把 vendored natalIntegration 的真实注记渲染出来", async () => {
    renderPanel();
    fireEvent.change(screen.getByLabelText("择日日期"), { target: { value: "2026-01-02" } });
    fireEvent.click(screen.getByRole("button", { name: "按择日时刻排盘并判定" }));

    await waitFor(() => {
      expect(vi.mocked(calculateChartNative)).toHaveBeenCalled();
    });
    const call = vi.mocked(calculateChartNative).mock.calls[0][0] as any;
    expect(call.kind).toBe("astrology");
    expect(call.params).toMatchObject({ date: "2026/01/02", time: "12:00:00", zone: "+08:00", lat: "39.9", lon: "116.4" });

    const elecResult = { ...clone(CHART), params: { ...CHART.params, date: "2026/01/02", time: "12:00:00" } };
    const expected = natalIntegration(buildFacts(CHART), buildFacts(elecResult)) as any;
    expect(expected.available).toBe(true);
    expect(expected.notes.length).toBeGreaterThan(0);

    clickHeshen();
    await waitFor(() => {
      expect(document.body.textContent).toContain(expected.notes[0].text);
    });
    // 已有独立事盘 → 不再是「同刻不做自相对过运」。
    expect(document.body.textContent).not.toContain("本命与择日同刻（");
    expect(document.body.textContent).toContain("一 · 本命过运");
  });

  it("排盘失败 fail-closed：报错且不显示本命过运结论", async () => {
    vi.mocked(calculateChartNative).mockRejectedValue(new Error("本机排盘失败"));
    renderPanel();
    fireEvent.change(screen.getByLabelText("择日日期"), { target: { value: "2026-01-02" } });
    fireEvent.click(screen.getByRole("button", { name: "按择日时刻排盘并判定" }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("排盘失败");
    });
    clickHeshen();
    expect(document.body.textContent).toContain("本命与择日同刻");
    expect(document.body.textContent).not.toContain("本命为昼盘");
  });
});

describe("择日合参 · 回归盘与主限（真实端点）", () => {
  it("本命自定义岁差的历元与角度传入主限请求", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { pdlist: [] } } as any);
    const params = natalParamsOf({ params: { zodiacal: "Sidereal", siderealAyanamsa: "user" } }, {
      date: "1990-01-01", time: "12:00:00", zone: "+08:00", lat: "30n00", lon: "120e00",
      options: { userAyanT0: 2451545, userAyanDeg: 0 },
    });
    expect(params).toMatchObject({ zodiacal: "Sidereal", siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 0 });
    await fetchElectionPdHits(params!, "2026-11-03");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({
      method: "primary_direction", params: expect.objectContaining({ userAyanT0: 2451545, userAyanDeg: 0 }),
    }));
  });
  it("日/月返回推与主限命中均走真实排盘/预测端点，并渲染行字段", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0,
      Result: {
        pdlist: [
          [12.5, "Mars", "Sun", "P", "2026-01-05"],
          [40.1, "Venus", "Moon", "C", "2026-05-01"],
          [80.2, "Jupiter", "Asc", "P", "2027-06-01"],
        ],
        count: 3,
        projection: "ptolemy",
      },
    } as any);

    renderPanel();
    clickHeshen();

    fireEvent.click(screen.getByRole("button", { name: "拉日/月返盘" }));
    await waitFor(() => {
      expect(document.body.textContent).toContain("日返时刻");
      expect(document.body.textContent).toContain("月返时刻");
    });
    // 日返 + 月返各至少一次 R0 + 收敛排盘。
    expect(vi.mocked(calculateChartNative).mock.calls.length).toBeGreaterThanOrEqual(4);
    expect(vi.mocked(calculateChartNative)).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "astrology",
        params: expect.objectContaining({ date: "2026/01/01", time: "12:00:00", zone: "+08:00" }),
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "拉主限命中" }));
    await waitFor(() => {
      expect(document.body.textContent).toContain("2026-01-05");
      expect(document.body.textContent).toContain("Sun ← Mars");
    });
    expect(vi.mocked(invokeUniversalBackendRpc)).toHaveBeenCalledWith(
      "astro_predictive_native",
      expect.objectContaining({
        method: "primary_direction",
        params: expect.objectContaining({
          includePrimaryDirection: true,
          pdTimeKey: "Ptolemy",
          predictive: 1,
          date: "2026/01/01",
        }),
      }),
    );
    // ±240 日之外的主限行被过滤，不得显示。
    expect(document.body.textContent).not.toContain("2027-06-01");
  });

  it("主限端点失败 → 显式未取数，不显示任何命中行", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error("predict service down"));
    renderPanel();
    clickHeshen();
    fireEvent.click(screen.getByRole("button", { name: "拉主限命中" }));
    await waitFor(() => {
      const alertText = screen.getByRole("alert").textContent;
      expect(alertText).toContain("主限计算暂未完成");
      expect(alertText).toContain("predict service down");
    });
    expect(document.body.textContent).not.toContain("±240 日内最近");
  });
});

describe("择日合参 · 时势盘（真实星历 + 逐事件排盘）", () => {
  it("astroextra/ephemeris 与 jieqi/24-real-swiss 均被调用，事件盘参与 mundaneIntegration", async () => {
    const lunarPhases = [
      { phase: "New Moon", datetime: "2025-12-20 12:00:00", moonLon: 268, sunLon: 268, signlon: 28 },
      { phase: "Full Moon", datetime: "2026-01-01 12:00:00", moonLon: 100, sunLon: 280, signlon: 10 },
    ];
    const eclipses = [{ type: "solar_eclipse", datetime: "2025-10-01 12:00:00", lon: 190, signlon: 10 }];
    const terms = Array.from({ length: 24 }, (_, index) => ({
      jieqi: index === 3 ? "春分" : `term${index}`,
      time: index === 3 ? "2026-03-20 12:00:00" : `2026-01-${String(index + 1).padStart(2, "0")} 00:00:00`,
    }));
    vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (endpoint: string) => {
      if (endpoint === "astroextra/ephemeris") return { ResultCode: 0, Result: { lunarPhases, eclipses } } as any;
      if (endpoint === "jieqi/24-real-swiss") return { ResultCode: 0, Result: { fenzhi: { terms } } } as any;
      throw new Error(`unexpected endpoint ${endpoint}`);
    });

    renderPanel();
    clickHeshen();
    fireEvent.click(screen.getByRole("button", { name: "拉时势盘合参" }));

    await waitFor(() => {
      expect(document.body.textContent).toContain("事件时刻：新月 2025-12-20 12:00:00");
    });
    const ephemerisCalls = vi.mocked(invokeUniversalBackendRpc).mock.calls.filter(([endpoint]) => endpoint === "astroextra/ephemeris");
    expect(ephemerisCalls).toHaveLength(2);
    expect(vi.mocked(invokeUniversalBackendRpc)).toHaveBeenCalledWith(
      "jieqi/24-real-swiss",
      expect.objectContaining({ year: 2026, zone: "+08:00" }),
    );
    // 新月/满月/食/春分各独立排一盘。
    const chartDates = vi.mocked(calculateChartNative).mock.calls.map(([payload]) => (payload as any).params.date);
    expect(chartDates).toEqual(expect.arrayContaining(["2025/12/20", "2026/01/01", "2025/10/01", "2026/03/20"]));

    const facts = buildFacts(CHART);
    const expected = mundaneIntegration(facts, {
      ingress: facts, newMoon: facts, fullMoon: facts, eclipse: facts,
    }) as any;
    expect(expected.available).toBe(true);
    if (expected.notes.length) {
      expect(document.body.textContent).toContain(expected.notes[0].text);
    } else {
      expect(document.body.textContent).toContain("未见明显时势合参要点");
    }
  });

  it("星历端点失败 → 显式未取数，不渲染时势结论", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 9, Result: null } as any);
    renderPanel();
    clickHeshen();
    fireEvent.click(screen.getByRole("button", { name: "拉时势盘合参" }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("朔望星历数据暂未就绪");
    });
    expect(document.body.textContent).not.toContain("事件时刻：");
  });
});

describe("择日 · 本日逐时 / 未来 14 日择优扫描（真实排盘）", () => {
  it("本日 6–22 时共 17 个候选逐一真实排盘并排名", async () => {
    renderPanel();
    chooseSelectOption("择日西方流派", "文艺复兴");
    chooseSelectOption("择日容许度档", "古典 moiety（光半径和收紧）");
    chooseSelectOption("择日用事类型", "买卖交易");
    chooseSelectOption("择日买卖方向", "购入——强货主方（7宫主）");
    fireEvent.click(screen.getByRole("button", { name: "本日逐时择优" }));

    await waitFor(() => {
      expect(vi.mocked(calculateChartNative).mock.calls.length).toBe(17);
    }, { timeout: 8000 });
    expect(runElectionScanSpy).toHaveBeenCalledWith(expect.objectContaining({
      topicId: "trade", geo: expect.objectContaining({ hsys: 2 }),
      runOpts: expect.objectContaining({ westSchool: "renaissance", tradeSide: "buy", electionParams: expect.objectContaining({ orbProfile: "moiety" }) }),
    }));

    await waitFor(() => {
      expect(document.body.textContent).toContain("窗口内较优");
    }, { timeout: 8000 });
    expect(screen.getAllByRole("button", { name: /用此刻/ })).toHaveLength(17);
    expect(document.body.textContent).toContain("06:00");
    expect(document.body.textContent).toContain("22:00");
    const hours = new Set(
      vi.mocked(calculateChartNative).mock.calls.map(([payload]) => (payload as any).params.time),
    );
    expect(hours.size).toBe(17);
  }, 15000);
});

describe("election moment 适配器（returnCharts/workflow 共用）", () => {
  it("generateCandidates：逐时 17 个不同整点，且不污染基准时刻", () => {
    const base = moment("2026-01-01 12:00:00", "YYYY-MM-DD HH:mm:ss");
    const hours = generateCandidates(base, "hours", { startHour: 6, endHour: 22 }) as any[];
    expect(hours).toHaveLength(17);
    expect(hours[0].dt.format("YYYY-MM-DD HH:mm:ss")).toBe("2026-01-01 06:00:00");
    expect(hours[16].dt.format("YYYY-MM-DD HH:mm:ss")).toBe("2026-01-01 22:00:00");
    expect(base.format("YYYY-MM-DD HH:mm:ss")).toBe("2026-01-01 12:00:00");
    expect(hours[0].label).toBe("06:00");
  });

  it("generateCandidates：未来 14 日逐日同时刻", () => {
    const base = moment("2026-01-01 12:00:00", "YYYY-MM-DD HH:mm:ss");
    const days = generateCandidates(base, "days", { days: 14 }) as any[];
    expect(days).toHaveLength(14);
    expect(days[0].dt.format("YYYY-MM-DD HH:mm:ss")).toBe("2026-01-01 12:00:00");
    expect(days[13].dt.format("YYYY-MM-DD HH:mm:ss")).toBe("2026-01-14 12:00:00");
    expect(base.format("YYYY-MM-DD HH:mm:ss")).toBe("2026-01-01 12:00:00");
  });

  it("diff 按 moment 口径向零截断，isAfter 为严格比较", () => {
    const a = moment("2026-01-02 12:00:00");
    const b = moment("2026-01-01 12:00:00");
    expect(a.diff(b, "days")).toBe(1);
    expect(b.diff(a, "days")).toBe(-1);
    expect(a.isAfter(b)).toBe(true);
    expect(b.isAfter(a)).toBe(false);
    expect(moment("not-a-date").isValid()).toBe(false);
  });
});
