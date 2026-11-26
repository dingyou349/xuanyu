import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { WangJiBoard } from "../src/renderers/mundane/WangJiBoard";
import { WuZhaoBoard } from "../src/renderers/mundane/WuZhaoBoard";
import { TaiXuanBoard } from "../src/renderers/mundane/TaiXuanBoard";
import { chooseSelectValue } from "./helpers/select";

const result = { raw: { 日期: "1989-01-01 12:00" }, sections: [] };
const chart = {
  kind: "wangji", name: "皇极测试", calculatedAt: "2026-01-01", coreVersion: "test",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
    options: { historyYear: 1990, xinyiMethod: "number", upperNum: 5, lowerNum: 10 } },
  result,
} as any;

beforeEach(() => vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("皇极经世工作台", () => {
  it("历史年和心易数字在有效输入后立即重算，未完成的输入不发请求", () => {
    const request = vi.fn();
    render(<WangJiBoard chart={chart} result={result} onRecalculate={request} />);
    fireEvent.change(screen.getByLabelText("历史年"), { target: { value: "1950" } });
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ options: expect.objectContaining({ historyYear: 1950 }) }));
    fireEvent.change(screen.getByLabelText("上卦数"), { target: { value: "6" } });
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ options: expect.objectContaining({ historyYear: 1950, upperNum: 6 }) }));
    const calls = request.mock.calls.length;
    fireEvent.change(screen.getByLabelText("上卦数"), { target: { value: "" } });
    expect(request).toHaveBeenCalledTimes(calls);
  });

  it("起心易不改变正在阅读的信息页签", () => {
    const request = vi.fn();
    render(<WangJiBoard chart={{ ...chart, name: "页签测试" }} result={result} onRecalculate={request} />);
    const tabs = screen.getByRole("tablist", { name: "皇极信息" });
    fireEvent.click(within(tabs).getByRole("tab", { name: "年表" }));
    fireEvent.click(screen.getByRole("button", { name: "起心易" }));
    expect(request).toHaveBeenCalled();
    expect(within(tabs).getByRole("tab", { name: "年表" }).getAttribute("aria-selected")).toBe("true");
  });

  it("手机盘面优先，参数与年表可在抽屉内保留", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const request = vi.fn();
    render(<WangJiBoard chart={{ ...chart, name: "手机皇极" }} result={result} onRecalculate={request} />);
    expect(screen.getByRole("main", { name: "皇极经世盘面" })).toBeVisible();
    expect(screen.queryByRole("complementary", { name: "皇极经世设置" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "皇极经世参数" }));
    let settings = screen.getByRole("dialog", { name: "皇极经世参数" });
    fireEvent.change(within(settings).getByLabelText("历史年"), { target: { value: "1950" } });
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ options: expect.objectContaining({ historyYear: 1950 }) }));
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "皇极经世参数" }));
    settings = screen.getByRole("dialog", { name: "皇极经世参数" });
    expect(within(settings).getByLabelText("历史年")).toHaveValue(1950);
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "皇极经世判读" }));
    let details = screen.getByRole("dialog", { name: "皇极经世判读" });
    fireEvent.click(within(details).getByRole("tab", { name: "年表" }));
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "起心易" }));
    fireEvent.click(screen.getByRole("button", { name: "皇极经世判读" }));
    details = screen.getByRole("dialog", { name: "皇极经世判读" });
    expect(within(details).getByRole("tab", { name: "年表" })).toHaveAttribute("aria-selected", "true");
  });
});

describe("五兆、太玄与皇极的时地更新", () => {
  it("切换同一工作台中的五兆档案时，重算沿用当前档案的种子", () => {
    const request = vi.fn();
    const archive = {
      ...chart, kind: "wuzhao", recordType: "case", name: "五兆存案回放", id: "wuzhao-first",
      params: { ...chart.params, options: { mode: "ganzhi", number: 7 } },
    };
    const firstResult = { positions: [{ label: "兆", number: 3, element: "木" }], castSeed: "tr1-0102", sections: [] };
    const secondArchive = { ...archive, id: "wuzhao-second", params: { ...archive.params, options: { ...archive.params.options, castSeed: 0 } } };
    const secondResult = { positions: firstResult.positions, sections: [] };
    const { rerender } = render(<WuZhaoBoard chart={{ ...archive, result: firstResult }} result={firstResult} onRecalculate={request} />);
    const recalculate = () => fireEvent.blur(screen.getByLabelText("报数"));
    const expectsSeed = (castSeed: string | number | null) => expect(request).toHaveBeenLastCalledWith(expect.objectContaining({
      options: expect.objectContaining({ mode: "ganzhi", number: 7, castSeed }),
    }));

    recalculate();
    expectsSeed("tr1-0102");
    rerender(<WuZhaoBoard chart={{ ...secondArchive, result: secondResult }} result={secondResult} onRecalculate={request} />);
    recalculate();
    expectsSeed(0);
    const updated = { ...secondResult, castSeed: "TR1-aB03" };
    rerender(<WuZhaoBoard chart={{ ...secondArchive, result: updated }} result={updated} onRecalculate={request} />);
    recalculate();
    expectsSeed("TR1-aB03");
    rerender(<WuZhaoBoard chart={{ ...archive, id: "wuzhao-third", result: secondResult }} result={secondResult} onRecalculate={request} />);
    recalculate();
    expectsSeed(null);
  });

  it.each([
    ["五兆", "wuzhao", WuZhaoBoard, { positions: [{ label: "兆", number: 3, element: "木" }], classic: {}, sections: [] }, { mode: "dunhuang" }],
    ["太玄", "taixuan", TaiXuanBoard, { seed: 123, taixuan: { zhou: "中", gua: { name: "中" } }, sections: [] }, { seed: 123 }],
    ["皇极经世", "wangji", WangJiBoard, result, chart.params.options],
  ])("%s 在时地编辑时使用新时刻重算，保存事盘保持冻结", (label, kind, Board, boardResult, options) => {
    const request = vi.fn();
    const sample = { ...chart, kind, name: `${label}时间测试`, params: { ...chart.params, options }, result: boardResult };
    const view = render(<Board chart={sample as any} result={boardResult as any} onRecalculate={request} />);
    const random = vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation((target: any) => target.fill(128));
    fireEvent.click(screen.getByRole("button", { name: `${label}时间` }));
    chooseSelectValue("分钟", "5");
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ date: "1990-01-01", time: "12:05:00", zone: "+08:00" }));
    if (label === "五兆") {
      expect(random).toHaveBeenCalledTimes(1);
      expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ options: expect.objectContaining({ castSeed: `tr1-${"80".repeat(64)}` }) }));
    }
    random.mockRestore();
    view.unmount();
    request.mockClear();
    render(<Board chart={{ ...sample, name: `${label}冻结事盘`, recordType: "case" } as any}
      result={boardResult as any} onRecalculate={request} />);
    fireEvent.click(screen.getByRole("button", { name: `${label}时间` }));
    chooseSelectValue("分钟", "5");
    fireEvent.click(within(screen.getByLabelText(`${label}时间编辑器`)).getByRole("button", { name: "确定" }));
    expect(request).not.toHaveBeenCalled();
  });
});
