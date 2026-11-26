import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AstroOriginalSynastryNative } from "../src/components/result/AstroOriginalSynastryNative";
import { calculateChartNative, invokeUniversalBackendRpc, invokeRustBackend, isTauri, pcOperation } from "../src/platform/tauriBridge";
import { chooseSelectOption } from "./helpers/select";

vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative: vi.fn(), pcOperation: vi.fn(), isTauri: vi.fn(() => false),
  invokeUniversalBackendRpc: vi.fn(), invokeRustBackend: vi.fn(),
}));
vi.mock("../src/renderers/AstroInfoDeck", () => ({ AstroInfoDeck: () => null }));
vi.mock("../src/renderers/AstroWheel", () => ({ AstroWheel: ({ chartData }: any) =>
  <div aria-label="派生星盘">{chartData?.result?.chart?.objects?.[0]?.lon}</div> }));
vi.mock("../src/direction/AstroReturnComparisonWheel", () => ({ AstroReturnComparisonWheel: ({ natal, returned }: any) =>
  <div aria-label="比较双轮">{returned?.chart?.objects?.[0]?.lon} / {natal?.chart?.objects?.[0]?.lon}</div> }));

const a = { id: "a", name: "甲", gender: "male" as const, date: "1991-08-21", time: "14:30:00",
  zone: "+08:00", latitude: 31.23, longitude: 121.48, createdAt: 1, updatedAt: 1 };
const b = { id: "b", name: "乙", gender: "female" as const, date: "1993-12-04", time: "09:03:00",
  zone: "+05:30", latitude: 0, longitude: 0, createdAt: 2, updatedAt: 2 };
const c = { ...b, id: "c", name: "丙", date: "1997-02-03", latitude: -33.8, longitude: 151.2 };
const natal = (lon: number) => ({ result: { chart: { objects: [
  { id: "Sun", lon }, { id: "Moon", lon: lon + 30 },
], houses: [{ id: "House1", lon: 0 }] } } });
const body = (lon: number) => ({ chart: { objects: [{ id: "Sun", lon }], houses: [{ id: "House1", lon: 0 }] }, params: {} });
const comparison = { inner: body(10), outer: body(91), inToOutAsp: [], outToInAsp: [],
  inToOutAnti: [], outToInAnti: [], inToOutCAnti: [], outToInCAnti: [], inToOutMidpoint: {}, outToInMidpoint: {} };
const siderealLon = (date: string) => date === a.date ? 256.47 : date === b.date ? 76.5 : 136.25;
const tropicalLon = (date: string) => date === a.date ? 280.47 : date === b.date ? 100.5 : 160.25;
const changed = (name: string, nativeValue: string, label: string) => {
  const select = screen.getByRole("combobox", { name });
  if (select.tagName === "SELECT") fireEvent.change(select, { target: { value: nativeValue } });
  else chooseSelectOption(name, label);
};
const natalRequests = () => vi.mocked(calculateChartNative).mock.calls.map(([req]: any[]) => req)
  .filter((req: any) => req.name === a.name || req.name === b.name || req.name === c.name);

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear(); vi.clearAllMocks();
  vi.mocked(isTauri).mockReturnValue(false);
  vi.mocked(calculateChartNative).mockImplementation(async ({ params }: any) =>
    natal(params.zodiacal === 1 ? siderealLon(params.date) : tropicalLon(params.date)) as any);
  vi.mocked(pcOperation).mockImplementation(async (req: any) => ({ response: { ResultCode: 0,
    Result: req.params.relative === 2 ? { inner: body(88), outer: body(89) } : body(88) } }) as any);
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (_endpoint, req: any) => {
    if (req.method !== "relative_compare") return { score: req.params.zodiacal === 1 ? 80.5 : 70.5, aspects: [], highlights: [], challenges: [] };
    const longitude = req.params.zodiacal === 1 ? siderealLon : tropicalLon;
    return { ...comparison,
      inner: body(longitude(req.params.inner.date.replaceAll("/", "-"))),
      outer: body(longitude(req.params.outer.date.replaceAll("/", "-"))) } as any;
  });
  vi.mocked(invokeRustBackend).mockResolvedValue(comparison as any);
});
afterEach(() => { cleanup(); vi.resetAllMocks(); sessionStorage.clear(); localStorage.clear(); });

describe("本命入口双人合盘的共享设置", () => {
  it("侧栏改为恒星黄道后双方、中点盘与比较盘使用新位置", async () => {
    render(<AstroOriginalSynastryNative partnerA={a} partnerB={b} baseParams={{ hsys: 1, zodiacal: 0 }} />);
    await screen.findByText(/双方星体分别由原生瑞士星历计算/);
    fireEvent.click(screen.getByRole("tab", { name: "组合盘" }));
    await screen.findByLabelText("派生星盘");
    changed("合盘宫制", "3", "Placidus");
    changed("合盘黄道", "sidereal:lahiri", "恒星黄道 · lahiri");
    await waitFor(() => {
      const recent = natalRequests().slice(-2);
      expect(recent).toHaveLength(2);
      expect(recent.map((req: any) => req.params)).toEqual([
        expect.objectContaining({ date: a.date, hsys: 3, zodiacal: 1, siderealAyanamsa: "lahiri" }),
        expect.objectContaining({ date: b.date, hsys: 3, zodiacal: 1, siderealAyanamsa: "lahiri" }),
      ]);
    });
    fireEvent.click(screen.getByRole("tab", { name: "时空中点盘" }));
    expect(await screen.findByLabelText("派生星盘")).toHaveTextContent("136.25");
    expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ name: "时空中点盘",
      params: expect.objectContaining({ hsys: 3, zodiacal: 1, siderealAyanamsa: "lahiri" }) }));
    fireEvent.click(screen.getByRole("tab", { name: "比较盘" }));
    expect(await screen.findByLabelText("比较双轮")).toHaveTextContent("256.47 / 76.5");
    fireEvent.click(screen.getByRole("radio", { name: "乙" }));
    expect(screen.getByLabelText("比较双轮")).toHaveTextContent("76.5 / 256.47");
    fireEvent.click(screen.getByRole("tab", { name: "关系量化" }));
    expect(await screen.findByText(/80.5 \/ 100/)).toBeVisible();
  });

  it("互换和替换档案时保留黄道与宫制，重算后的会话可继续恢复", async () => {
    const view = render(<AstroOriginalSynastryNative partnerA={a} partnerB={b} baseParams={{ hsys: 1, zodiacal: 0 }} />);
    await screen.findByText(/双方星体分别由原生瑞士星历计算/);
    fireEvent.click(screen.getByRole("tab", { name: "组合盘" }));
    await screen.findByLabelText("派生星盘");
    changed("合盘宫制", "3", "Placidus");
    changed("合盘黄道", "sidereal:lahiri", "恒星黄道 · lahiri");
    await screen.findByText(/80.5 \/ 100/);
    view.rerender(<AstroOriginalSynastryNative partnerA={b} partnerB={a} baseParams={{ hsys: 1, zodiacal: 0 }} />);
    await waitFor(() => expect(natalRequests().slice(-2).map((req: any) => req.params)).toEqual([
      expect.objectContaining({ date: b.date, hsys: 3, zodiacal: 1, siderealAyanamsa: "lahiri" }),
      expect.objectContaining({ date: a.date, hsys: 3, zodiacal: 1, siderealAyanamsa: "lahiri" }),
    ]));
    expect(await screen.findByText(/80.5 \/ 100/)).toBeVisible();
    await waitFor(() => expect(pcOperation).toHaveBeenLastCalledWith(expect.objectContaining({ params: expect.objectContaining({
      relative: 1, hsys: 3, zodiacal: 1, siderealAyanamsa: "lahiri",
      inner: expect.objectContaining({ date: "1993/12/04" }), outer: expect.objectContaining({ date: "1991/08/21" }),
    }) })));
    view.rerender(<AstroOriginalSynastryNative partnerA={b} partnerB={c} baseParams={{ hsys: 1, zodiacal: 0 }} />);
    await waitFor(() => expect(natalRequests().slice(-2).map((req: any) => req.params)).toEqual([
      expect.objectContaining({ date: b.date, hsys: 3, zodiacal: 1, siderealAyanamsa: "lahiri" }),
      expect.objectContaining({ date: c.date, hsys: 3, zodiacal: 1, siderealAyanamsa: "lahiri" }),
    ]));
    await screen.findByText(/80.5 \/ 100/);
    view.unmount();
    const restored = render(<AstroOriginalSynastryNative partnerA={b} partnerB={c} baseParams={{ hsys: 1, zodiacal: 0 }} />);
    expect(await screen.findByText(/80.5 \/ 100/)).toBeVisible();
    restored.unmount();
    render(<AstroOriginalSynastryNative partnerA={a} partnerB={b} baseParams={{ hsys: 1, zodiacal: 0 }} />);
    expect(await screen.findByText(/70.5 \/ 100/)).toBeVisible();
  });

  it("连续更改设置时隐藏过期位置，迟到的旧双盘不能覆盖最新位置", async () => {
    const pending: Record<string, Record<string, (v: any) => void>> = { old: {}, current: {} };
    vi.mocked(calculateChartNative).mockImplementation(({ name, params }: any) => {
      if ((name === a.name || name === b.name) && params.hsys === 3) {
        const key = params.zodiacal === 1 ? "current" : "old";
        return new Promise(resolve => { pending[key][name] = resolve; });
      }
      return Promise.resolve(natal(params.zodiacal === 1 ? siderealLon(params.date) : tropicalLon(params.date)) as any);
    });
    render(<AstroOriginalSynastryNative partnerA={a} partnerB={b} baseParams={{ hsys: 1, zodiacal: 0 }} />);
    await screen.findByText(/双方星体分别由原生瑞士星历计算/);
    fireEvent.click(screen.getByRole("tab", { name: "组合盘" }));
    await screen.findByLabelText("派生星盘");
    changed("合盘宫制", "3", "Placidus");
    await waitFor(() => expect(Object.keys(pending.old)).toHaveLength(2));
    changed("合盘黄道", "sidereal:lahiri", "恒星黄道 · lahiri");
    await waitFor(() => expect(Object.keys(pending.current)).toHaveLength(2));
    fireEvent.click(screen.getByRole("tab", { name: "时空中点盘" }));
    expect(screen.queryByLabelText("派生星盘")).toBeNull();
    await act(async () => {
      pending.current.甲(natal(256.47)); pending.current.乙(natal(76.5));
    });
    expect(await screen.findByLabelText("派生星盘")).toHaveTextContent("136.25");
    await act(async () => {
      pending.old.甲(natal(280.47)); pending.old.乙(natal(100.5));
    });
    expect(screen.getByLabelText("派生星盘")).toHaveTextContent("136.25");
    fireEvent.click(screen.getByRole("tab", { name: "比较盘" }));
    expect(await screen.findByLabelText("比较双轮")).toHaveTextContent("256.47 / 76.5");
  });
});
