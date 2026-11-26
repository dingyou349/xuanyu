import { chooseSelectOption } from "./helpers/select";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), pc: vi.fn(), rpc: vi.fn(), recalculate: vi.fn(), single: vi.fn() }));
vi.mock("../src/archive/repository", () => ({ archiveRepository: { listLocal: mocks.list, getLocal: mocks.get } }));
vi.mock("../src/profile/profileManager", () => ({ getStoredProfiles: () => [] }));
vi.mock("../src/platform/tauriBridge", async importOriginal => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()), pcOperation: mocks.pc,
  invokeUniversalBackendRpc: mocks.rpc, isTauri: () => false,
}));
vi.mock("../src/renderers/AstroWheel", () => ({ AstroWheel: () => <div aria-label="测试轮盘" /> }));
vi.mock("../src/renderers/AstroInfoDeck", () => ({ AstroInfoDeck: () => <div aria-label="测试信息" /> }));

import { RelativeWorkbench } from "../src/renderers/relative/RelativeWorkbench";

const body = { params: {}, chart: { objects: [{ id: "Sun", lon: 40 }], houses: [{ id: "House1", lon: 30 }] } };
const chart = { kind: "synastry", name: "旧甲", params: {
  name: "旧甲", date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119, gender: "male", hsys: 1, zodiacal: 0,
  options: { secondName: "旧乙", secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00", secondLatitude: 26, secondLongitude: 119, secondGender: "female" },
}, result: { inner: body, outer: body } } as any;

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); vi.clearAllMocks();
  mocks.list.mockResolvedValue([{ id: "b", name: "新乙", recordType: "chart", chart: {} }]);
  mocks.get.mockResolvedValue({ recordType: "chart", name: "新乙", chart: { kind: "astrology", params: {
    date: "1980-04-05", time: "06:30:00", zone: "+05:30", latitude: 35.2, longitude: -118.5, gender: "female", cityName: "测试地",
  } } });
  mocks.pc.mockResolvedValue({ response: { ResultCode: 0, Result: body } });
  mocks.rpc.mockImplementation(async (_endpoint, request) => ({ ResultCode: 0, Result: request.method === "relative_compare"
    ? { inner: body, outer: body, inToOutAsp: [], outToInAsp: [], inToOutAnti: [], outToInAnti: [],
      inToOutCAnti: [], outToInCAnti: [], inToOutMidpoint: {}, outToInMidpoint: {} }
    : { score: 72, highlights: [], challenges: [], aspects: [] } }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); sessionStorage.clear(); });

describe("合盘侧栏操作", () => {
  it("显示盘型与双方，并通过单盘入口返回占星工作台", async () => {
    render(<RelativeWorkbench chart={chart} variant="composite" onRecalculate={mocks.recalculate} onOpenSingle={mocks.single} />);
    await screen.findByLabelText("测试轮盘");
    expect(screen.getByRole("complementary", { name: "合盘设置" })).toHaveTextContent("合盘设置");
    expect(screen.getByRole("button", { name: "选择星盘A" })).toHaveTextContent("旧甲");
    expect(screen.getByRole("button", { name: "选择星盘B" })).toHaveTextContent("旧乙");
    expect(screen.getByRole("button", { name: "多盘" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "单盘" }));
    expect(mocks.single).toHaveBeenCalledTimes(1);
  });

  it("从合盘进入单盘时传递当前流派的完整口径，包括单盘所需容许度", async () => {
    render(<RelativeWorkbench chart={chart} variant="composite" onRecalculate={mocks.recalculate} onOpenSingle={mocks.single} />);
    await screen.findByLabelText("测试轮盘");
    chooseSelectOption("合盘流派预设", "Ptolemy");
    fireEvent.click(screen.getByRole("button", { name: "单盘" }));
    expect(mocks.single).toHaveBeenLastCalledWith(expect.objectContaining({
      hsys: 9, termsVariant: 1, triplicity: "Ptolemaic", lotReversal: 0,
      sectBuffer: "ptolemy5", orbs: { Venus: 7 },
    }));
    chooseSelectOption("合盘流派预设", "Brennan");
    fireEvent.click(screen.getByRole("button", { name: "单盘" }));
    expect(mocks.single).toHaveBeenLastCalledWith(expect.objectContaining({
      hsys: 1, termsVariant: 0, triplicity: "Dorothean", lotReversal: 1, orbs: null,
    }));
  });

  it("左栏重算提交待选双方，并携带当前盘制和黄道", async () => {
    render(<RelativeWorkbench chart={chart} variant="composite" onRecalculate={mocks.recalculate} onOpenSingle={mocks.single} />);
    await screen.findByLabelText("测试轮盘");
    chooseSelectOption("合盘宫制", "Whole Sign");
    chooseSelectOption("合盘黄道", "恒星黄道 · fagan bradley");
    fireEvent.click(screen.getByRole("button", { name: "选择星盘B" }));
    const dialog = await screen.findByRole("dialog", { name: "星盘查找" });
    fireEvent.click(await within(dialog).findByRole("radio", { name: /新乙/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "确定" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "选择星盘B" })).toHaveTextContent("新乙"));
    expect(mocks.recalculate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "重算合盘" }));
    expect(mocks.recalculate).toHaveBeenCalledWith(expect.objectContaining({
      hsys: 0, zodiacal: 1, siderealAyanamsa: "fagan_bradley", secondName: "新乙", secondDate: "1980-04-05",
      secondLatitude: 35.2, secondLongitude: -118.5,
      options: expect.objectContaining({ secondName: "新乙", secondDate: "1980-04-05" }),
    }), "旧甲");
  });

  it("手机从参数抽屉选择双方，切换视口时保留尚未排盘的资料", async () => {
    let phone = true;
    const listeners = new Set<() => void>();
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query,
      get matches() { return phone && query === "(max-width: 767px)"; },
      addEventListener: (_event: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_event: string, listener: () => void) => listeners.delete(listener) }));
    const view = render(<RelativeWorkbench chart={chart} variant="composite" onRecalculate={mocks.recalculate} onOpenSingle={mocks.single} />);
    await screen.findByLabelText("测试轮盘");
    expect(screen.queryByRole("button", { name: "选择星盘B" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "组合盘参数" }));
    let settings = screen.getByRole("dialog", { name: "组合盘参数" });
    fireEvent.click(within(settings).getByRole("button", { name: "选择星盘B" }));
    const picker = await screen.findByRole("dialog", { name: "星盘查找" });
    fireEvent.click(await within(picker).findByRole("radio", { name: /新乙/ }));
    fireEvent.click(within(picker).getByRole("button", { name: "确定" }));
    await waitFor(() => expect(within(settings).getByRole("button", { name: "选择星盘B" })).toHaveTextContent("新乙"));
    expect(mocks.recalculate).not.toHaveBeenCalled();
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    act(() => { phone = false; listeners.forEach(listener => listener()); });
    expect(screen.getByRole("button", { name: "选择星盘B" })).toHaveTextContent("新乙");
    act(() => { phone = true; listeners.forEach(listener => listener()); });
    fireEvent.click(screen.getByRole("button", { name: "组合盘参数" }));
    settings = screen.getByRole("dialog", { name: "组合盘参数" });
    expect(within(settings).getByRole("button", { name: "选择星盘B" })).toHaveTextContent("新乙");
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    view.rerender(<RelativeWorkbench chart={chart} variant="synastry" onRecalculate={mocks.recalculate} onOpenSingle={mocks.single} />);
    fireEvent.click(await screen.findByRole("button", { name: "比较盘参数" }));
    expect(within(screen.getByRole("dialog", { name: "比较盘参数" })).getByRole("button", { name: "选择星盘B" })).toHaveTextContent("新乙");
    fireEvent.click(within(screen.getByRole("dialog", { name: "比较盘参数" })).getByRole("button", { name: "关闭" }));
    view.rerender(<RelativeWorkbench chart={chart} variant="scoring" onRecalculate={mocks.recalculate} onOpenSingle={mocks.single} />);
    fireEvent.click(await screen.findByRole("button", { name: "关系量化参数" }));
    expect(within(screen.getByRole("dialog", { name: "关系量化参数" })).getByRole("button", { name: "选择星盘B" })).toHaveTextContent("新乙");
    fireEvent.click(within(screen.getByRole("dialog", { name: "关系量化参数" })).getByRole("button", { name: "关闭" }));
    view.rerender(<RelativeWorkbench chart={chart} variant="composite" onRecalculate={mocks.recalculate} onOpenSingle={mocks.single} />);
    fireEvent.click(await screen.findByRole("button", { name: "组合盘参数" }));
    settings = screen.getByRole("dialog", { name: "组合盘参数" });
    fireEvent.click(within(settings).getByRole("button", { name: "重算合盘" }));
    expect(mocks.recalculate).toHaveBeenCalledWith(expect.objectContaining({ secondName: "新乙", secondDate: "1980-04-05" }), "旧甲");
  });

  it("手机未取得双盘结果时仍可打开资料并重新排盘", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    render(<RelativeWorkbench chart={{ ...chart, result: {} }} variant="composite" onRecalculate={mocks.recalculate} />);
    expect(screen.getByRole("status")).toHaveTextContent("缺少双方真实出生星盘");
    fireEvent.click(screen.getByRole("button", { name: "组合盘参数" }));
    const settings = screen.getByRole("dialog", { name: "组合盘参数" });
    expect(within(settings).getByRole("button", { name: "选择星盘B" })).toHaveTextContent("旧乙");
    fireEvent.click(within(settings).getByRole("button", { name: "排盘" }));
    expect(mocks.recalculate).toHaveBeenCalledOnce();
  });
});
