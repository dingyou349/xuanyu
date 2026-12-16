import React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";

const api = vi.hoisted(() => ({
  isTauri: true,
  rpc: vi.fn(),
  rust: vi.fn(),
  chart: vi.fn(),
}));

vi.mock("../src/platform/tauriBridge", async (original) => ({
  ...(await original<typeof import("../src/platform/tauriBridge")>()),
  isTauri: () => api.isTauri,
  invokeRustBackend: (...args: unknown[]) => api.rust(...args),
  invokeUniversalBackendRpc: (...args: unknown[]) => api.rpc(...args),
  calculateChartNative: (...args: unknown[]) => api.chart(...args),
}));

import { RelativeAshtakootaPanel } from "../src/renderers/relative/RelativeAshtakootaPanel";
import { calculateAshtakoota } from "../src/platform/relative/ashtakoota";
import { computeRelativeMount } from "../src/ai/relativeMountComputation";
import { pairComputationSignature } from "../src/ai/pairContext";
import { useProgressionDateRevision } from "../src/ai/useProgressionDateRevision";
import { SynastryBoard } from "../src/renderers/relative/SynastryBoard";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";
import { RelativeComparePanel } from "../src/renderers/relative/RelativeComparePanel";
import { RelativeScorePanel } from "../src/renderers/relative/RelativeScorePanel";
import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";

describe("3.14 八重合页面", () => {
  const chart = {
    params: {
      date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
      gender: "female", secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00",
      secondLatitude: 26, secondLongitude: 119, secondGender: "male", siderealAyanamsa: "raman", topocentricMoon: 1,
    },
  } as any;
  const score = (side: string, inner: number, outer: number) => ({
    ResultCode: 0,
    Result: {
      ...(side === "inner" ? calculateAshtakoota(inner, outer) : calculateAshtakoota(outer, inner)),
      maleSide: side,
      ayanamsa: "Raman",
    },
  });

  beforeEach(() => {
    api.isTauri = false;
    api.rpc.mockReset();
    api.rust.mockReset();
    api.chart.mockReset();
    api.chart.mockImplementation(async () => { throw Error("Expected shared score endpoint"); });
    sessionStorage.clear();
    localStorage.clear();
    api.rpc.mockImplementation(async (_endpoint: string, params: any) => score(params.maleSide, 10, 100));
  });

  it("合盘导航可以打开新技法", async () => {
    const relative = TECHNIQUE_MENU.find((menu) => menu.id === "relativechart");
    expect(relative?.subtabs).toContainEqual(expect.objectContaining({ id: "Ashtakoota", variant: "ashtakoota" }));
    render(<SynastryBoard chart={chart} variant="ashtakoota" />);
    expect(await screen.findByTestId("relative-ashtakoota-plain-deck")).toBeVisible();
    fireEvent.click(screen.getByRole("radio", { name: "专业合盘" }));
    expect(await screen.findByRole("table", { name: "八重合评分表" })).toBeVisible();
  });

  it("由本地参考端点一次返回两套得分，默认男方和切换沿用同一端点", async () => {
    render(<RelativeAshtakootaPanel chart={chart} />);
    const expected = calculateAshtakoota(100, 10);
    expect(await screen.findByText(`${expected.total} / 36`)).toBeVisible();
    expect(screen.getByRole("combobox", { name: "男方" })).toHaveTextContent("星盘 B");
    expect(screen.getByRole("table", { name: "八重合评分表" }).querySelectorAll("tbody tr")).toHaveLength(8);
    expect(api.chart).not.toHaveBeenCalled();
    expect(api.rpc).toHaveBeenCalledExactlyOnceWith("astroextra/ashtakoota", {
      inner: expect.objectContaining({ date: "2000/01/01" }),
      outer: expect.objectContaining({ date: "1987/03/15" }),
      siderealAyanamsa: "raman",
      maleSide: "outer",
    });
    expect(api.rpc.mock.calls[0][1].inner).not.toHaveProperty("topocentricMoon");
    chooseSelectValue("男方", "inner");
    expect(await screen.findByText(`${calculateAshtakoota(10, 100).total} / 36`)).toBeVisible();
    expect(api.rpc.mock.calls[1][1].maleSide).toBe("inner");
    chooseSelectValue("男方", "outer");
    expect(await screen.findByText(`${expected.total} / 36`)).toBeVisible();
  });

  it("页面选中的男方会刷新同一双盘的 AI 口径，并按交换后的双方请求同一端点", async () => {
    const self = { params: { ...chart.params, date: "2000/01/01", time: "12:00", latitude: "30n00", longitude: "120e00" } };
    const partner = {
      params: {
        date: "1987/03/15", time: "12:00", zone: "+08:00", latitude: "26n00", longitude: "119e00",
        gender: "male", siderealAyanamsa: "raman",
      },
    };
    render(<RelativeAshtakootaPanel chart={chart} />);
    const revision = renderHook(() => useProgressionDateRevision(self, partner, ["relative"]));
    const before = pairComputationSignature(self, partner, ["relative"]);
    expect(await screen.findByText(`${calculateAshtakoota(100, 10).total} / 36`)).toBeVisible();
    chooseSelectValue("男方", "inner");
    try {
      expect(await screen.findByText(`${calculateAshtakoota(10, 100).total} / 36`)).toBeVisible();
      expect(revision.result.current).toBeGreaterThan(0);
      expect(pairComputationSignature(self, partner, ["relative"])).not.toBe(before);
      const unavailable = async () => { throw Error("仅核对八重合端点"); };
      const opts = { native: unavailable, pc: unavailable };
      const first = await computeRelativeMount(self.params, partner.params, "relative", opts);
      expect(first.sections.at(-1)?.content).toContain("男方:星盘 A");
      expect(api.rpc.mock.calls.at(-1)).toEqual(api.rpc.mock.calls.at(-2));
      const reversed = await computeRelativeMount(partner.params, self.params, "relative", opts);
      expect(reversed.sections.at(-1)?.content).toContain("男方:星盘 B");
      expect(api.rpc.mock.calls.at(-1)?.[1]).toMatchObject({ maleSide: "outer", inner: { date: "1987/03/15" } });
    } finally {
      chooseSelectValue("男方", "outer");
    }
    await waitFor(() => expect(pairComputationSignature(self, partner, ["relative"])).toBe(before));
  });

  it("切换人物时隐藏旧结果且忽略迟到的请求", async () => {
    const pending: Array<(value: unknown) => void> = [];
    api.rpc.mockImplementation(() => new Promise((resolve) => pending.push(resolve)));
    const view = render(<RelativeAshtakootaPanel chart={chart} />);
    await waitFor(() => expect(pending).toHaveLength(1));
    view.rerender(<RelativeAshtakootaPanel chart={{ ...chart, params: { ...chart.params, secondDate: "1999-01-01" } }} />);
    await waitFor(() => expect(pending).toHaveLength(2));
    pending[1](score("outer", 10, 150));
    const expected = calculateAshtakoota(150, 10);
    expect(await screen.findByText(`${expected.total} / 36`)).toBeVisible();
    pending[0](score("outer", 1, 2));
    await waitFor(() => expect(screen.getByText(`${expected.total} / 36`)).toBeVisible());
  });

  it("缺少完整评分时明确报错并允许重新计算", async () => {
    api.rpc.mockResolvedValueOnce({ ResultCode: 0, Result: { rows: [] } });
    render(<RelativeAshtakootaPanel chart={chart} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("完整评分");
    fireEvent.click(screen.getByRole("button", { name: "重新计算" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(screen.getByRole("table", { name: "八重合评分表" })).toBeVisible();
  });
});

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
const COMPARE_RESULT = { score: SCORE.score, aspects: SCORE.aspects, highlights: SCORE.highlights, challenges: SCORE.challenges, raw: COMP };

function setupPanelMocks() {
  api.rpc.mockReset();
  api.rust.mockReset();
  api.chart.mockReset();
  __resetAiSnapshots();
  api.isTauri = true;
}

describe("影响盘（比较工具）面板 · 真实值/未取数/AI 快照", () => {
  beforeEach(setupPanelMocks);

  it("直接喂原版 ChartComp 输出：分数、双向相位、映点、中点均按真实值渲染", () => {
    render(<RelativeComparePanel partners={PARTNERS as any} result={COMPARE_RESULT} />);
    expect(screen.getByText("75.1 / 100")).toBeTruthy();
    expect(screen.getAllByText(/月亮/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/0\.436/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/0\.67/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/0\.569/).length).toBeGreaterThan(0);
  });

  it("页签切到 B：显示 B→A 方向（IC 与 Venus 合相 0.596）", async () => {
    const { container } = render(<RelativeComparePanel partners={PARTNERS as any} result={COMPARE_RESULT} />);
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "双盘切换" })).getByRole("radio", { name: /乙/ }));
    await waitFor(() => expect(container.textContent).toContain("乙 → 甲（影响源 → 承受盘）"));
    expect(container.textContent).toContain("0.596");
  });

  it("缺两盘资料：显式未取数，不渲染任何盘面", () => {
    render(<RelativeComparePanel />);
    expect(screen.getByRole("status").textContent).toContain("暂无数据");
    expect(screen.queryByText(/误差/)).toBeNull();
  });

  it("注册 AI 快照 relative.compare（含真实误差值，非占位文案）", () => {
    render(<RelativeComparePanel partners={PARTNERS as any} result={COMPARE_RESULT} />);
    const snap = collectAiSnapshots().find((s) => s.id === "relative.compare");
    expect(snap).toBeTruthy();
    expect(snap!.title).toContain("影响盘");
    expect(snap!.text).toContain("0.436");
    expect(snap!.text).toContain("75.1");
  });

  it("未取数时不注册快照（没有结果不算) ", () => {
    render(<RelativeComparePanel />);
    expect(collectAiSnapshots().some((s) => s.id === "relative.compare")).toBe(false);
  });
});

describe("关系量化面板 · 真实值/未取数/AI 快照", () => {
  beforeEach(setupPanelMocks);

  it("直接喂原版评分输出：分数与权重明细按真实值渲染", () => {
    render(<RelativeScorePanel partners={PARTNERS as any} result={{ score: SCORE.score, aspects: SCORE.aspects, highlights: SCORE.highlights, challenges: SCORE.challenges }} />);
    expect(screen.getByText("75.1")).toBeTruthy();
    expect(screen.getByText("75.1 / 100")).toBeTruthy();
    expect(screen.getAllByText("5.5531").length).toBeGreaterThan(0);
    expect(screen.getAllByText("-4.6276").length).toBeGreaterThan(0);
    expect(screen.getByText("全部权重相位（68）")).toBeTruthy();
  });

  it("缺两盘资料：显式未取数，不渲染分数", () => {
    render(<RelativeScorePanel />);
    expect(screen.getByRole("status").textContent).toContain("暂无数据");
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
  beforeEach(setupPanelMocks);

  it("比较面板在无宿主结果时走原生 relative_compare 且参数含两盘真实出生资料", async () => {
    api.rust.mockResolvedValue(COMPARE_RESULT as any);
    const { container } = render(
      <RelativeComparePanel partners={PARTNERS as any} chart={{ params: { hsys: 1, zodiacal: 0 } }} />,
    );
    await waitFor(() => expect(container.textContent).toContain("75.1 / 100"));
    const call = api.rust.mock.calls[0] as any[];
    expect(call[0]).toBe("astro_predictive_native");
    expect(call[1].method).toBe("relative_compare");
    expect(call[1].params.inner.date).toBe("2000/01/01");
    expect(call[1].params.outer.date).toBe("2000/08/12");
    expect(call[1].params.hsys).toBe(1);
  });

  it("浏览器环境：比较面板走 invokeUniversalBackendRpc 的 astro_predictive_native 白名单端点", async () => {
    api.isTauri = false;
    api.rpc.mockResolvedValue({ ResultCode: 0, Result: COMPARE_RESULT, completeModuleAvailable: false } as any);
    const { container } = render(
      <RelativeComparePanel partners={PARTNERS as any} chart={{ params: { hsys: 1, zodiacal: 0 } }} />,
    );
    await waitFor(() => expect(container.textContent).toContain("75.1 / 100"));
    const call = api.rpc.mock.calls[0] as any[];
    expect(call[0]).toBe("astro_predictive_native");
    expect(call[1].method).toBe("relative_compare");
    expect(call[1].params.inner.date).toBe("2000/01/01");
    expect(call[1].params.outer.date).toBe("2000/08/12");
    expect(api.rust).not.toHaveBeenCalled();
  });

  it("浏览器环境：评分面板走 invokeUniversalBackendRpc 并解包 Result 信封", async () => {
    api.isTauri = false;
    api.rpc.mockResolvedValue({
      ResultCode: 0,
      Result: { score: SCORE.score, aspects: SCORE.aspects, highlights: SCORE.highlights, challenges: SCORE.challenges },
      completeModuleAvailable: false,
    } as any);
    const { container } = render(<RelativeScorePanel partners={PARTNERS as any} />);
    await waitFor(() => expect(container.textContent).toContain("75.1 / 100"));
    expect(api.rpc.mock.calls[0][0]).toBe("astro_predictive_native");
    expect(api.rust).not.toHaveBeenCalled();
  });

  it("浏览器环境：服务返回非 0 ResultCode 时显式报错，不显示伪造分数", async () => {
    api.isTauri = false;
    api.rpc.mockResolvedValue({ ResultCode: -1, Result: { err: "invalid pair" } } as any);
    const { container } = render(<RelativeScorePanel partners={PARTNERS as any} />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("关系量化评分暂时未能完成计算"));
    expect(container.textContent).not.toContain("75.1");
  });

  it("从 chart.params 解析两张盘（模块表单键名）", async () => {
    api.rust.mockResolvedValue(COMPARE_RESULT as any);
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
    const call = api.rust.mock.calls[0] as any[];
    expect(call[1].params.inner.lon).toBeCloseTo(116.4, 6);
    expect(call[1].params.outer.lat).toBeCloseTo(31.2333, 6);
  });
});
