import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";

const api = vi.hoisted(() => ({ score: vi.fn(), chart: vi.fn(async () => { throw Error("Expected shared score endpoint"); }) }));
vi.mock("../src/platform/tauriBridge", async original => ({
  ...(await original<typeof import("../src/platform/tauriBridge")>()), invokeUniversalBackendRpc: api.score,
  calculateChartNative: api.chart,
}));
import { RelativeAshtakootaPanel } from "../src/renderers/relative/RelativeAshtakootaPanel";
import { calculateAshtakoota } from "../src/platform/relative/ashtakoota";
import { computeRelativeMount } from "../src/ai/relativeMountComputation";
import { pairComputationSignature } from "../src/ai/pairContext";
import { useProgressionDateRevision } from "../src/ai/useProgressionDateRevision";
import { SynastryBoard } from "../src/renderers/SynastryBoard";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";

const chart = { params: { date:"2000-01-01", time:"12:00:00", zone:"+08:00", latitude:30, longitude:120,
  gender:"female", secondDate:"1987-03-15", secondTime:"12:00:00", secondZone:"+08:00", secondLatitude:26,
  secondLongitude:119, secondGender:"male", siderealAyanamsa:"raman", topocentricMoon:1 } } as any;
const score = (side: string, inner: number, outer: number) => ({
  ResultCode: 0, Result: { ...(side === "inner" ? calculateAshtakoota(inner, outer) : calculateAshtakoota(outer, inner)),
    maleSide: side, ayanamsa: "Raman" },
});
beforeEach(() => {
  api.score.mockReset(); api.chart.mockClear(); sessionStorage.clear(); localStorage.clear();
  api.score.mockImplementation(async (_endpoint, params) => score(params.maleSide, 10, 100));
});
afterEach(() => { cleanup(); sessionStorage.clear(); localStorage.clear(); });

describe("3.14 八重合页面", () => {
  it("合盘导航可以打开新技法", async () => {
    const relative = TECHNIQUE_MENU.find(menu => menu.id === "relativechart");
    expect(relative?.subtabs).toContainEqual(expect.objectContaining({ id:"Ashtakoota", variant:"ashtakoota" }));
    render(<SynastryBoard chart={chart} variant="ashtakoota" />);
    expect(await screen.findByRole("table", { name:"八重合评分表" })).toBeVisible();
  });
  it("由本地参考端点一次返回两套得分，默认男方和切换沿用同一端点", async () => {
    render(<RelativeAshtakootaPanel chart={chart} />);
    const expected = calculateAshtakoota(100, 10);
    expect(await screen.findByText(`${expected.total} / 36`)).toBeVisible();
    expect(screen.getByRole("combobox", { name:"男方" })).toHaveTextContent("星盘 B");
    expect(screen.getByRole("table", { name:"八重合评分表" }).querySelectorAll("tbody tr")).toHaveLength(8);
    expect(api.chart).not.toHaveBeenCalled();
    expect(api.score).toHaveBeenCalledExactlyOnceWith("astroextra/ashtakoota", {
      inner: expect.objectContaining({ date: "2000/01/01" }), outer: expect.objectContaining({ date: "1987/03/15" }),
      siderealAyanamsa: "raman", maleSide: "outer",
    });
    expect(api.score.mock.calls[0][1].inner).not.toHaveProperty("topocentricMoon");
    chooseSelectValue("男方", "inner");
    expect(await screen.findByText(`${calculateAshtakoota(10, 100).total} / 36`)).toBeVisible();
    expect(api.score.mock.calls[1][1].maleSide).toBe("inner");
    chooseSelectValue("男方", "outer");
    expect(await screen.findByText(`${expected.total} / 36`)).toBeVisible();
  });

  it("页面选中的男方会刷新同一双盘的 AI 口径，并按交换后的双方请求同一端点", async () => {
    const self = { params: { ...chart.params, date: "2000/01/01", time: "12:00", latitude: "30n00", longitude: "120e00" } };
    const partner = { params: { date: "1987/03/15", time: "12:00", zone: "+08:00", latitude: "26n00", longitude: "119e00",
      gender: "male", siderealAyanamsa: "raman" } };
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
      expect(api.score.mock.calls.at(-1)).toEqual(api.score.mock.calls.at(-2));
      const reversed = await computeRelativeMount(partner.params, self.params, "relative", opts);
      expect(reversed.sections.at(-1)?.content).toContain("男方:星盘 B");
      expect(api.score.mock.calls.at(-1)?.[1]).toMatchObject({ maleSide: "outer", inner: { date: "1987/03/15" } });
    } finally {
      chooseSelectValue("男方", "outer");
    }
    await waitFor(() => expect(pairComputationSignature(self, partner, ["relative"])).toBe(before));
  });

  it("切换人物时隐藏旧结果且忽略迟到的请求", async () => {
    const pending: Array<(value: unknown) => void> = [];
    api.score.mockImplementation(() => new Promise(resolve => pending.push(resolve)));
    const view = render(<RelativeAshtakootaPanel chart={chart} />);
    await waitFor(() => expect(pending).toHaveLength(1));
    view.rerender(<RelativeAshtakootaPanel chart={{ ...chart, params: { ...chart.params, secondDate:"1999-01-01" } }} />);
    await waitFor(() => expect(pending).toHaveLength(2));
    pending[1](score("outer", 10, 150));
    const expected = calculateAshtakoota(150, 10);
    expect(await screen.findByText(`${expected.total} / 36`)).toBeVisible();
    pending[0](score("outer", 1, 2));
    await waitFor(() => expect(screen.getByText(`${expected.total} / 36`)).toBeVisible());
  });

  it("缺少完整评分时明确报错并允许重新计算", async () => {
    api.score.mockResolvedValueOnce({ ResultCode: 0, Result: { rows: [] } });
    render(<RelativeAshtakootaPanel chart={chart} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("完整评分");
    fireEvent.click(screen.getByRole("button", { name:"重新计算" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(screen.getByRole("table", { name:"八重合评分表" })).toBeVisible();
  });
});
