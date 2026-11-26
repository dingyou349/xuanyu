import React from "react";
import { chooseSelectOption } from "./helpers/select";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AstroOriginalSynastryNative } from "../src/components/result/AstroOriginalSynastryNative";
import { calculateChartNative, invokeUniversalBackendRpc, invokeRustBackend, isTauri, pcOperation } from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative: vi.fn(), pcOperation: vi.fn(), isTauri: vi.fn(() => false),
  invokeUniversalBackendRpc: vi.fn(), invokeRustBackend: vi.fn(),
}));
vi.mock("../src/renderers/AstroInfoDeck", () => ({ AstroInfoDeck: () => null }));
vi.mock("../src/renderers/AstroWheel", () => ({ AstroWheel: ({ chartData }: any) =>
  <div aria-label="派生星盘">{chartData?.result?.chart?.objects?.[0]?.lon}</div> }));

const a = { id: "a", name: "甲", gender: "male" as const, date: "1991-08-21", time: "14:30:00",
  zone: "+08:00", latitude: 31.23, longitude: 121.48, createdAt: 1, updatedAt: 1 };
const b = { id: "b", name: "乙", gender: "female" as const, date: "1993-12-04", time: "09:03:00",
  zone: "+05:30", latitude: 0, longitude: 0, createdAt: 2, updatedAt: 2 };
const c = { ...b, id: "c", name: "丙", date: "1997-02-03", latitude: -33.8, longitude: 151.2 };
const natal = (lon: number) => ({ result: { chart: { objects: [
  { id: "Sun", lon }, { id: "Moon", lon: lon + 30 },
], houses: [{ id: "House1", lon: 0 }] } } });
const body = (lon: number) => ({ chart: { objects: [{ id: "Sun", lon }],
  houses: [{ id: "House1", lon: 0 }] }, params: {} });
const comparison = { inner: body(10), outer: body(91), inToOutAsp: [], outToInAsp: [],
  inToOutAnti: [], outToInAnti: [], inToOutCAnti: [], outToInCAnti: [], inToOutMidpoint: {}, outToInMidpoint: {} };
const operationResult = (relative: number, lon = 88) => ({ response: { ResultCode: 0,
  Result: relative === 2 ? { inner: body(lon), outer: body(lon + 1) } : body(lon) } });

beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(isTauri).mockReturnValue(false);
  vi.mocked(calculateChartNative).mockImplementation(async ({ params }: any) => natal(params.date === a.date ? 10 : 91) as any);
  vi.mocked(pcOperation).mockImplementation(async (request: any) => operationResult(request.params.relative) as any);
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (_endpoint, request: any) => request.method === "relative_compare"
    ? comparison as any : { score: 75.1, aspects: [], highlights: [], challenges: [] });
  vi.mocked(invokeRustBackend).mockResolvedValue(comparison as any);
});
afterEach(() => { cleanup(); vi.resetAllMocks(); sessionStorage.clear(); });

describe("本命工作台的真实双人派生盘", () => {
  it("档案缺少性别时提示补全，不能默认捏造并请求星盘", () => {
    render(<AstroOriginalSynastryNative partnerA={a} partnerB={{ ...b, gender: undefined } as any} />);
    expect(screen.getByRole("status")).toHaveTextContent("性别");
    expect(calculateChartNative).not.toHaveBeenCalled();
  });

  it("组合与影响请求使用双方出生资料和原计算设置，导航可以往返", async () => {
    render(<AstroOriginalSynastryNative partnerA={a} partnerB={b} baseParams={{
      hsys: 24, zodiacal: 1, siderealAyanamsa: "true_citra",
      date: "1980-01-01", secondDate: "1980-01-02", secondLatitude: 66,
    }} />);
    await screen.findByText(/双方星体分别由原生瑞士星历计算/);
    fireEvent.click(screen.getByRole("tab", { name: "组合盘" }));
    await waitFor(() => expect(pcOperation).toHaveBeenCalledWith(expect.objectContaining({
      operation: "astro.relative", params: expect.objectContaining({
        relative: 1, hsys: 24, zodiacal: 1, siderealAyanamsa: "true_citra",
        inner: expect.objectContaining({ date: "1991/08/21", time: a.time, zone: a.zone, lat: a.latitude, lon: a.longitude, gender: true }),
        outer: expect.objectContaining({ date: "1993/12/04", time: b.time, zone: b.zone, lat: 0, lon: 0, gender: false }),
      }),
    })));
    fireEvent.click(screen.getByRole("tab", { name: "影响盘" }));
    await waitFor(() => expect(pcOperation).toHaveBeenCalledWith(expect.objectContaining({
      params: expect.objectContaining({ relative: 2, inner: expect.objectContaining({ date: "1991/08/21", gender: true }),
        outer: expect.objectContaining({ date: "1993/12/04", lat: 0, lon: 0, gender: false }) }),
    })));
    expect(screen.getByRole("radio", { name: "甲" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "乙" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "比较盘" }));
    expect(await screen.findByRole("img", { name: /比较盘/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "关系量化" }));
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("astro_predictive_native",
      expect.objectContaining({ method: "relative_score_auto", params: expect.objectContaining({
        inner: expect.objectContaining({ date: "1991/08/21" }),
        outer: expect.objectContaining({ date: "1993/12/04" }),
        hsys: 24, siderealAyanamsa: "true_citra",
      }) })));
  });


  it("自动评分和关系量化入口使用参考端的同一评分口径", async () => {
    render(<AstroOriginalSynastryNative partnerA={a} partnerB={b} baseParams={{
      hsys: 1, zodiacal: 1, siderealAyanamsa: "fagan_bradley", topocentricMoon: true,
    }} />);
    await screen.findByText(/双方星体分别由原生瑞士星历计算/);
    await waitFor(() => expect(vi.mocked(invokeUniversalBackendRpc).mock.calls
      .filter(([, request]: any[]) => request.method === "relative_score_auto")).toHaveLength(1));
    fireEvent.click(screen.getByRole("tab", { name: "关系量化" }));
    await waitFor(() => expect(vi.mocked(invokeUniversalBackendRpc).mock.calls
      .filter(([, request]: any[]) => request.method === "relative_score_auto")).toHaveLength(2));
    const calls = vi.mocked(invokeUniversalBackendRpc).mock.calls
      .filter(([, request]: any[]) => request.method === "relative_score_auto")
      .map(([, request]: any[]) => request.params);
    for (const params of calls) {
      expect(params).toMatchObject({ hsys: 1, zodiacal: 1, siderealAyanamsa: "fagan_bradley" });
      expect(params.inner).toMatchObject({ date: "1991/08/21", time: a.time, zone: a.zone, lat: a.latitude, lon: a.longitude });
      expect(params.outer).toMatchObject({ date: "1993/12/04", time: b.time, zone: b.zone, lat: 0, lon: 0 });
      for (const side of [params.inner, params.outer]) {
        expect(side).not.toHaveProperty("siderealAyanamsa");
        expect(side).not.toHaveProperty("topocentricMoon");
        expect(side).not.toHaveProperty("gender");
      }
    }
    expect(calls[0].inner).toEqual(calls[1].inner);
    expect(calls[0].outer).toEqual(calls[1].outer);
  });

  it("侧栏设置改变后自动评分和量化页使用同一宫制，旧分数不残留", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (_endpoint, request: any) => {
      if (request.method === "relative_compare") return comparison as any;
      return { score: request.params.hsys === 3 ? 80.5 : 70.5, aspects: [], highlights: [], challenges: [] };
    });
    render(<AstroOriginalSynastryNative partnerA={a} partnerB={b} baseParams={{ hsys: 1, zodiacal: 0 }} />);
    expect(await screen.findByText(/70.5 \/ 100/)).toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: "组合盘" }));
    await screen.findByLabelText("派生星盘");
    const house = screen.getByRole("combobox", { name: "合盘宫制" });
    if (house.tagName === "SELECT") fireEvent.change(house, { target: { value: "3" } });
    else chooseSelectOption("合盘宫制", "Placidus");
    expect(await screen.findByText(/80.5 \/ 100/)).toBeVisible();
    expect(screen.queryByText(/70.5 \/ 100/)).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "关系量化" }));
    expect(await screen.findByText("80.5")).toBeVisible();
    const calls = vi.mocked(invokeUniversalBackendRpc).mock.calls
      .filter(([, request]: any[]) => request.method === "relative_score_auto");
    expect(calls.slice(-2).map(([, request]: any[]) => request.params.hsys)).toEqual([3, 3]);
  });

  it("侧栏变更后自动评分不接受旧请求的迟到结果", async () => {
    let finishOld!: (value: any) => void;
    let finishNew!: (value: any) => void;
    vi.mocked(invokeUniversalBackendRpc).mockImplementation((_endpoint, request: any) => {
      if (request.method === "relative_compare") return Promise.resolve(comparison as any);
      return new Promise(resolve => {
        if (request.params.hsys === 3) finishNew = resolve;
        else finishOld = resolve;
      });
    });
    render(<AstroOriginalSynastryNative partnerA={a} partnerB={b} baseParams={{ hsys: 1, zodiacal: 0 }} />);
    await screen.findByText(/双方星体分别由原生瑞士星历计算/);
    await waitFor(() => expect(finishOld).toBeTypeOf("function"));
    fireEvent.click(screen.getByRole("tab", { name: "组合盘" }));
    await screen.findByLabelText("派生星盘");
    const house = screen.getByRole("combobox", { name: "合盘宫制" });
    if (house.tagName === "SELECT") fireEvent.change(house, { target: { value: "3" } });
    else chooseSelectOption("合盘宫制", "Placidus");
    await waitFor(() => expect(finishNew).toBeTypeOf("function"));
    await act(async () => finishNew({ score: 80.5, aspects: [], highlights: [], challenges: [] }));
    expect(screen.getByText(/80.5 \/ 100/)).toBeVisible();
    await act(async () => finishOld({ score: 70.5, aspects: [], highlights: [], challenges: [] }));
    expect(screen.getByText(/80.5 \/ 100/)).toBeVisible();
    expect(screen.queryByText(/70.5 \/ 100/)).toBeNull();
  });

  it("时空中点和马克尼斯盘按双方真实出生资料及宫制重算", async () => {
    render(<AstroOriginalSynastryNative partnerA={a} partnerB={b} baseParams={{ hsys: 24, zodiacal: 0 }} />);
    await screen.findByText(/双方星体分别由原生瑞士星历计算/);
    fireEvent.click(screen.getByRole("tab", { name: "时空中点盘" }));
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
      name: "时空中点盘", params: expect.objectContaining({ name: "时空中点盘", date: "1992-10-12", time: "13:02:00", hsys: 24, zodiacal: 0 }),
    })));
    expect(await screen.findByLabelText("派生星盘")).toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: "马克尼斯盘" }));
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
      name: "马克斯盘A", params: expect.objectContaining({ name: "马克斯盘A", date: "1992-03-17", hsys: 24, zodiacal: 0 }),
    })));
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
      name: "马克斯盘B", params: expect.objectContaining({ name: "马克斯盘B", date: "1993-05-09", hsys: 24, zodiacal: 0 }),
    })));
    expect(screen.getByRole("radio", { name: "乙" })).toBeTruthy();
  });

  it("桌面端派生盘保留自定义岁差和两人的性别设置", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    render(<AstroOriginalSynastryNative partnerA={a} partnerB={b} baseParams={{ options: {
      hsys: 24, zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.4,
    } }} />);
    await screen.findByText(/双方星体分别由原生瑞士星历计算/);
    fireEvent.click(screen.getByRole("tab", { name: "时空中点盘" }));
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
      name: "时空中点盘", params: expect.objectContaining({ hsys: 24, zodiacal: 1,
        siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.4, gender: "male" }),
    })));
    fireEvent.click(screen.getByRole("tab", { name: "马克尼斯盘" }));
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
      name: "马克斯盘B", params: expect.objectContaining({ userAyanT0: 2451545, userAyanDeg: 23.4, gender: "female" }),
    })));
  });

  it("自定义岁差设置缺失时提示错误，不请求中点或马克尼斯盘", async () => {
    render(<AstroOriginalSynastryNative partnerA={a} partnerB={b} baseParams={{
      zodiacal: 1, siderealAyanamsa: "user",
    }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("自定义岁差缺少参考历元");
    fireEvent.click(screen.getByRole("tab", { name: "时空中点盘" }));
    expect(screen.getByRole("alert")).toHaveTextContent("自定义岁差缺少参考历元");
    expect(calculateChartNative).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("tab", { name: "马克尼斯盘" }));
    expect(screen.getByRole("alert")).toHaveTextContent("自定义岁差缺少参考历元");
    expect(calculateChartNative).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("tab", { name: "组合盘" }));
    fireEvent.change(screen.getByLabelText("参考历元 JD"), { target: { value: "2451545" } });
    fireEvent.change(screen.getByLabelText("基准岁差角"), { target: { value: "23.4" } });
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
      name: a.name, params: expect.objectContaining({ siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.4 }),
    })));
  });

  it("切档案时丢弃未完成的旧盘与请求，等待新本命盘后才请求新组合盘", async () => {
    let finishOld!: (value: any) => void;
    let finishC!: (value: any) => void;
    vi.mocked(pcOperation).mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }));
    vi.mocked(calculateChartNative).mockImplementation(({ params }: any) => params.date === c.date
      ? new Promise(resolve => { finishC = resolve; }) : Promise.resolve(natal(params.date === a.date ? 10 : 91) as any));
    const view = render(<AstroOriginalSynastryNative partnerA={a} partnerB={b} baseParams={{ hsys: 1 }} />);
    await screen.findByText(/双方星体分别由原生瑞士星历计算/);
    fireEvent.click(screen.getByRole("tab", { name: "组合盘" }));
    await waitFor(() => expect(pcOperation).toHaveBeenCalledTimes(1));
    view.rerender(<AstroOriginalSynastryNative partnerA={a} partnerB={c} baseParams={{ hsys: 1 }} />);
    await waitFor(() => expect(finishC).toBeTypeOf("function"));
    expect(pcOperation).toHaveBeenCalledTimes(1);
    await act(async () => finishOld(operationResult(1, 222)));
    expect(screen.queryByLabelText("派生星盘")).toBeNull();
    await act(async () => finishC(natal(130)));
    await screen.findByText(/双方星体分别由原生瑞士星历计算/);
    fireEvent.click(screen.getByRole("tab", { name: "组合盘" }));
    await waitFor(() => expect(pcOperation).toHaveBeenCalledWith(expect.objectContaining({
      params: expect.objectContaining({ outer: expect.objectContaining({ date: "1997/02/03", lat: -33.8, lon: 151.2 }) }),
    })));
    expect(screen.queryByText("222")).toBeNull();
  });
});
