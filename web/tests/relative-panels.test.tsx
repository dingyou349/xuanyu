import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { RelativeComparePanel } from "../src/renderers/relative/RelativeComparePanel";
import { RelativeTimeSpacePanel } from "../src/renderers/relative/RelativeTimeSpacePanel";
import { RelativeMarksPanel } from "../src/renderers/relative/RelativeMarksPanel";
import { RelativeScorePanel } from "../src/renderers/relative/RelativeScorePanel";
import { invokeRustBackend, invokeUniversalBackendRpc, isTauri, calculateChartNative } from "../src/platform/tauriBridge";
import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: vi.fn(),
  invokeRustBackend: vi.fn(),
  invokeUniversalBackendRpc: vi.fn(),
  calculateChartNative: vi.fn(),
}));

/**
 * 合盘未尽诸法面板 · 真实值 / 未取数 / AI 快照。
 *
 * 断言所用的「真实值」全部取自 web/tests/fixtures/relative-extra-original-source-oracle.json
 * 的 cases.pairs[0]（原版 astropy 五法等在真出生对上的逐例输出；与 Rust 金标 75.1/68/20/16 同源），
 * 面板只被喂这些真实数据（或按其派生），不得出现任何示例/估算值。
 */
const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/relative-extra-original-source-oracle.json"), "utf8"),
);
const PAIR0 = oracle.cases.pairs[0];
const COMP = PAIR0.expected.comp;
const SCORE = PAIR0.expected.score;

const PARTNERS = {
  a: { name: "甲", date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4 },
  b: { name: "乙", date: "2000-08-12", time: "06:30:00", zone: "+08:00", latitude: 31.233333333333334, longitude: 121.46666666666667 },
};

/** 原版响应形状的合盘结果（raw = ChartComp 输出摘要；score = score_relative_comp 输出）。 */
const COMPARE_RESULT = { score: SCORE.score, aspects: SCORE.aspects, highlights: SCORE.highlights, challenges: SCORE.challenges, raw: COMP };

/** 原生本命盘响应形状（星位取自原版 timespace/marks 输出，绝不改数）。 */
function nativeResponse(objects: Array<{ id: string; lon: number; sign?: string }>, birth?: string, lat?: string, lon?: string) {
  return {
    result: {
      chart: {
        objects: objects.map((o) => ({ id: o.id, lon: o.lon, sign: o.sign ?? "", signlon: o.lon % 30, ra: o.lon })),
        houses: Array.from({ length: 12 }, (_v, i) => ({ id: `House${i + 1}`, lon: i * 30 })),
        params: birth ? { birth, lat, lon } : undefined,
      },
    },
  };
}

const TS_OBJECTS = PAIR0.expected.timespace.chart.objects.map((o: any) => ({ id: o.id, lon: o.lon, sign: o.sign }));

beforeEach(() => {
  vi.resetAllMocks();
  __resetAiSnapshots();
  vi.mocked(isTauri).mockReturnValue(true);
});

describe("影响盘（比较工具）面板 · 真实值/未取数/AI 快照", () => {
  it("直接喂原版 ChartComp 输出：分数、双向相位、映点、中点均按真实值渲染", () => {
    render(<RelativeComparePanel partners={PARTNERS as any} result={COMPARE_RESULT} />);
    expect(screen.getByText("75.1 / 100")).toBeTruthy();
    // A→B：Moon 90° Mercury 误差 0.43646077431537833（原版真实行）
    expect(screen.getAllByText(/月亮/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/0\.436/).length).toBeGreaterThan(0);
    // 映点：Moon 与 Juno 0.670
    expect(screen.getAllByText(/0\.67/).length).toBeGreaterThan(0);
    // 中点：Sun 落 Saturn|Uranus 中点（90°，误差 0.569）
    expect(screen.getAllByText(/0\.569/).length).toBeGreaterThan(0);
  });

  it("页签切到 B：显示 B→A 方向（IC 与 Venus 合相 0.596）", async () => {
    const { container } = render(<RelativeComparePanel partners={PARTNERS as any} result={COMPARE_RESULT} />);
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "双盘切换" })).getByRole("radio", { name: /乙/ }));
    await waitFor(() => expect(container.textContent).toContain("乙 → 甲（影响源 → 承受盘）"));
    expect(container.textContent).toContain("0.596"); // IC·Venus 0.5958736085938483（原版 outToInAsp 真实行）
  });

  it("缺两盘资料：显式未取数，不渲染任何盘面", () => {
    render(<RelativeComparePanel />);
    expect(screen.getByRole("status").textContent).toContain("未取数");
    expect(screen.queryByText(/误差/)).toBeNull();
  });

  it("注册 AI 快照 relative.compare（含真实误差值，非占位文案）", () => {
    render(<RelativeComparePanel partners={PARTNERS as any} result={COMPARE_RESULT} />);
    const snap = collectAiSnapshots().find((s) => s.id === "relative.compare");
    expect(snap).toBeTruthy();
    expect(snap!.title).toContain("影响盘");
    // 原版 buildRelativeSnapshotText 同律：误差取 3 位（0.43646077431537833 → 0.436）
    expect(snap!.text).toContain("0.436");
    expect(snap!.text).toContain("75.1");
  });

  it("未取数时不注册快照（没有结果不算) ", () => {
    render(<RelativeComparePanel />);
    expect(collectAiSnapshots().some((s) => s.id === "relative.compare")).toBe(false);
  });
});

describe("时空中点盘面板 · 真实值/未取数/AI 快照", () => {
  it("按原版时间/空间中点起盘并渲染真实星位与中点信息", async () => {
    vi.mocked(calculateChartNative).mockResolvedValue(nativeResponse(TS_OBJECTS) as any);
    const { container } = render(<RelativeTimeSpacePanel partners={PARTNERS as any} />);
    await waitFor(() => expect(container.textContent).toContain("14.796196"));
    const text = container.textContent || "";
    // 原版 helper.getMiddleDate/getMiddleSpace 对这对出生资料的真实输出（fixture timespace.params）
    expect(text).toContain("2000/04/22 09:15");
    expect(text).toContain("35n34");
    expect(text).toContain("118e56");
    // 中点信息：由真实星位现算（原版端口），至少有一条 0/90/180 接触
    expect(text).toContain("中点信息（本盘中点表");
    expect(vi.mocked(calculateChartNative)).toHaveBeenCalledTimes(1);
  });

  it("缺两盘资料：显式未取数", () => {
    render(<RelativeTimeSpacePanel />);
    expect(screen.getByRole("status").textContent).toContain("未取数");
  });

  it("浏览器环境：走完整关系盘契约，渲染真实星位", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(calculateChartNative).mockResolvedValue(nativeResponse(TS_OBJECTS) as any);
    const { container } = render(<RelativeTimeSpacePanel partners={PARTNERS as any} />);
    await waitFor(() => expect(container.textContent).toContain("14.796196"));
    expect(vi.mocked(calculateChartNative)).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("2000/04/22 09:15");
    // 完整关系盘契约保留岁差等选项，由 bridge 转成 PC 计算请求。
    const call = vi.mocked(calculateChartNative).mock.calls[0][0] as any;
    expect(call).toMatchObject({ fullAstrology: true, chartDefaults: "relative" });
    expect(call.params).toMatchObject({
      date: "2000-04-22", time: "09:15:00", zone: "+08:00",
      hsys: 1, zodiacal: 0, lat: "35n34", lon: "118e56",
    });
    expect(call.params.latitude).toBeCloseTo(35.5666666, 5);
    expect(call.params.longitude).toBeCloseTo(118.9333333, 5);
    expect(call.params.gender).toBeUndefined();
  });

  it("注册 AI 快照 relative.timespace（含真实起盘时刻与星位）", async () => {
    vi.mocked(calculateChartNative).mockResolvedValue(nativeResponse(TS_OBJECTS) as any);
    render(<RelativeTimeSpacePanel partners={PARTNERS as any} />);
    await waitFor(() => {
      const snap = collectAiSnapshots().find((s) => s.id === "relative.timespace");
      expect(snap).toBeTruthy();
      expect(snap!.text).toContain("2000/04/22");
      expect(snap!.text).toContain("14.796196");
    });
  });
});

describe("马克斯盘面板 · 真实值/未取数/AI 快照", () => {
  const INNER = PAIR0.expected.marks.inner.objects.map((o: any) => ({ id: o.id, lon: o.lon, sign: o.sign }));
  const OUTER = PAIR0.expected.marks.outer.objects.map((o: any) => ({ id: o.id, lon: o.lon, sign: o.sign }));

  it("两张盘各按原版双重中点起盘，起盘时刻/地点与 fixture 逐字一致", async () => {
    vi.mocked(calculateChartNative)
      .mockResolvedValueOnce(nativeResponse(INNER) as any)
      .mockResolvedValueOnce(nativeResponse(OUTER) as any);
    const { container } = render(<RelativeMarksPanel partners={PARTNERS as any} />);
    await waitFor(() => expect(container.textContent).toContain("10.668793"));
    const text = container.textContent || "";
    // fixture：marks.innerParams / outerParams（原版 helper 输出）
    expect(text).toContain("2000/02/26 10:38");
    expect(text).toContain("37n44");
    expect(text).toContain("117e40");
    expect(text).toContain("2000/06/17 07:53");
    expect(text).toContain("33n24");
    expect(text).toContain("120e12");
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "双盘切换" })).getByRole("radio", { name: /乙/ }));
    await waitFor(() => expect(container.textContent).toContain("90.318551"));
  });

  it("缺两盘资料：显式未取数，不调原生", () => {
    render(<RelativeMarksPanel />);
    expect(screen.getByRole("status").textContent).toContain("未取数");
    expect(vi.mocked(calculateChartNative)).not.toHaveBeenCalled();
  });

  it("浏览器环境：A′/B′ 两张盘均走完整关系盘契约", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(calculateChartNative)
      .mockResolvedValueOnce(nativeResponse(INNER) as any)
      .mockResolvedValueOnce(nativeResponse(OUTER) as any);
    const { container } = render(<RelativeMarksPanel partners={PARTNERS as any} />);
    await waitFor(() => expect(container.textContent).toContain("10.668793"));
    expect(vi.mocked(calculateChartNative)).toHaveBeenCalledTimes(2);
    for (const call of vi.mocked(calculateChartNative).mock.calls) {
      const request = call[0] as any;
      const params = request.params;
      expect(request).toMatchObject({ fullAstrology: true, chartDefaults: "relative" });
      expect(params.gender).toBeUndefined();
      expect(params.birth).toBeTruthy();
      expect(Number.isFinite(params.latitude)).toBe(true);
      expect(Number.isFinite(params.longitude)).toBe(true);
    }
  });

  it("注册 AI 快照 relative.marks（含真实 A′/B′ 起盘参）", async () => {
    vi.mocked(calculateChartNative)
      .mockResolvedValueOnce(nativeResponse(INNER) as any)
      .mockResolvedValueOnce(nativeResponse(OUTER) as any);
    render(<RelativeMarksPanel partners={PARTNERS as any} />);
    await waitFor(() => {
      const snap = collectAiSnapshots().find((s) => s.id === "relative.marks");
      expect(snap).toBeTruthy();
      expect(snap!.text).toContain("2000/02/26");
      expect(snap!.text).toContain("2000/06/17");
    });
  });
});

describe("关系量化面板 · 真实值/未取数/AI 快照", () => {
  it("直接喂原版评分输出：分数与权重明细按真实值渲染", () => {
    render(<RelativeScorePanel partners={PARTNERS as any} result={{ score: SCORE.score, aspects: SCORE.aspects, highlights: SCORE.highlights, challenges: SCORE.challenges }} />);
    expect(screen.getByText("75.1")).toBeTruthy();
    expect(screen.getByText("75.1 / 100")).toBeTruthy();
    expect(screen.getAllByText("5.5531").length).toBeGreaterThan(0); // IC·Venus impact
    expect(screen.getAllByText("-4.6276").length).toBeGreaterThan(0); // MC·Venus impact
    expect(screen.getByText("全部权重相位（68）")).toBeTruthy();
  });

  it("缺两盘资料：显式未取数，不渲染分数", () => {
    render(<RelativeScorePanel />);
    expect(screen.getByRole("status").textContent).toContain("未取数");
    expect(screen.queryByText("75.1")).toBeNull();
  });

  it("仅给分数不给两盘：仍渲染分数但不注册快照（身份未取数）", () => {
    render(<RelativeScorePanel result={{ score: SCORE.score, aspects: SCORE.aspects, highlights: SCORE.highlights, challenges: SCORE.challenges }} />);
    expect(screen.getByText("75.1")).toBeTruthy();
    expect(collectAiSnapshots().some((s) => s.id === "relative.score")).toBe(false);
  });

  it("注册 AI 快照 relative.score（含真实分数与权重）", () => {
    render(<RelativeScorePanel partners={PARTNERS as any} result={{ score: SCORE.score, aspects: SCORE.aspects, highlights: SCORE.highlights, challenges: SCORE.challenges }} />);
    const snap = collectAiSnapshots().find((s) => s.id === "relative.score");
    expect(snap).toBeTruthy();
    expect(snap!.text).toContain("契合分数：75.1");
    expect(snap!.text).toContain("5.5531");
  });
});

describe("四面板共同 · 原生取数（relative_score_auto / calculateChartNative）", () => {
  it("比较面板在无宿主结果时走原生 relative_compare 且参数含两盘真实出生资料", async () => {
    vi.mocked(invokeRustBackend).mockResolvedValue(COMPARE_RESULT as any);
    const { container } = render(
      <RelativeComparePanel partners={PARTNERS as any} chart={{ params: { hsys: 1, zodiacal: 0 } }} />,
    );
    await waitFor(() => expect(container.textContent).toContain("75.1 / 100"));
    const call = vi.mocked(invokeRustBackend).mock.calls[0] as any[];
    expect(call[0]).toBe("astro_predictive_native");
    expect(call[1].method).toBe("relative_compare");
    expect(call[1].params.inner.date).toBe("2000/01/01");
    expect(call[1].params.outer.date).toBe("2000/08/12");
    expect(call[1].params.hsys).toBe(1);
  });

  it("浏览器环境：比较面板走 invokeUniversalBackendRpc 的 astro_predictive_native 白名单端点", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0,
      Result: COMPARE_RESULT,
      completeModuleAvailable: false,
    } as any);
    const { container } = render(
      <RelativeComparePanel partners={PARTNERS as any} chart={{ params: { hsys: 1, zodiacal: 0 } }} />,
    );
    await waitFor(() => expect(container.textContent).toContain("75.1 / 100"));
    const call = vi.mocked(invokeUniversalBackendRpc).mock.calls[0] as any[];
    expect(call[0]).toBe("astro_predictive_native");
    expect(call[1].method).toBe("relative_compare");
    expect(call[1].params.inner.date).toBe("2000/01/01");
    expect(call[1].params.outer.date).toBe("2000/08/12");
    expect(vi.mocked(invokeRustBackend)).not.toHaveBeenCalled();
  });

  it("浏览器环境：评分面板走 invokeUniversalBackendRpc 并解包 Result 信封", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0,
      Result: { score: SCORE.score, aspects: SCORE.aspects, highlights: SCORE.highlights, challenges: SCORE.challenges },
      completeModuleAvailable: false,
    } as any);
    const { container } = render(<RelativeScorePanel partners={PARTNERS as any} />);
    await waitFor(() => expect(container.textContent).toContain("75.1 / 100"));
    expect(vi.mocked(invokeUniversalBackendRpc).mock.calls[0][0]).toBe("astro_predictive_native");
    expect(vi.mocked(invokeRustBackend)).not.toHaveBeenCalled();
  });

  it("浏览器环境：服务返回非 0 ResultCode 时显式报错，不显示伪造分数", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: -1, Result: { err: "invalid pair" } } as any);
    const { container } = render(<RelativeScorePanel partners={PARTNERS as any} />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("错误码 -1"));
    expect(container.textContent).not.toContain("75.1");
  });

  it("从 chart.params 解析两张盘（模块表单键名）", async () => {
    vi.mocked(invokeRustBackend).mockResolvedValue(COMPARE_RESULT as any);
    const { container } = render(
      <RelativeComparePanel
        chart={{
          params: {
            date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4,
            secondDate: "2000-08-12", secondTime: "06:30:00", secondZone: "+08:00",
            secondLatitude: 31.2333, secondLongitude: 121.4667,
          },
        }}
      />,
    );
    await waitFor(() => expect(container.textContent).toContain("75.1 / 100"));
    const call = vi.mocked(invokeRustBackend).mock.calls[0] as any[];
    expect(call[1].params.inner.lon).toBeCloseTo(116.4, 6);
    expect(call[1].params.outer.lat).toBeCloseTo(31.2333, 6);
  });
});
