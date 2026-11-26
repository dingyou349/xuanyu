import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { nativeRequest } = vi.hoisted(() => ({ nativeRequest: vi.fn() }));
vi.mock("../src/platform/mundane/index", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/platform/mundane/index")>()), nativeRequest,
}));
import { MundaneCyclesPanel } from "../src/renderers/mundane/MundaneCyclesPanel";

const defaultRows = [
  { year: 1980, month: 12, day: 31, hour: 12.5, sign: 6, lon: 189.5 },
  { year: 2000, month: 5, day: 28, hour: 14.25, sign: 1, lon: 52.7 },
  { year: 2020, month: 12, day: 21, hour: 13.375, sign: 10, lon: 300.5 },
  { year: 2040, month: 10, day: 31, hour: 3, sign: 6, lon: 197.9 },
];
const choose = async (label: string, option: string) => {
  fireEvent.click(screen.getByRole("combobox", { name: label }));
  const item = await screen.findByRole("option", { name: option });
  fireEvent.pointerDown(item, { pointerType: "mouse" }); fireEvent.click(item);
};
const casts = vi.fn();
beforeEach(() => {
  nativeRequest.mockReset(); casts.mockReset();
  nativeRequest.mockImplementation(async (url: string) => url.endsWith("greatconj")
    ? { Result: { conjunctions: defaultRows } }
    : url.endsWith("planetcycles")
      ? { Result: { events: [{ year: 2005, month: 6, day: 20, hour: 5, sign: 3, lon: 91.2 }, { year: 2007, month: 8, day: 1, hour: 6, sign: 4, lon: 121 }] } }
      : { Result: { maxIndex: 540, points: [{ year: 2000, month: 1, index: 100 }, { year: 2000, month: 7, index: 300 }, { year: 2001, month: 1, index: 200 }] } });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("世俗盘行星周期参考操作", () => {
  it('sends the selected Barbault harmonic and clears the previous curve when it changes',async()=>{
    render(<MundaneCyclesPanel active activeTab="barbault" rulesetKey="modern" onCast={casts}/>);
    await choose('Barbault 谐波','4 次谐波');
    fireEvent.click(screen.getByRole('button',{name:'绘制'}));
    await waitFor(()=>expect(nativeRequest).toHaveBeenCalledWith('/astroextra/barbault',expect.objectContaining({body:JSON.stringify({startYear:1900,endYear:2050,stepMonths:6,planets:['Jupiter','Saturn','Uranus','Neptune','Pluto'],harm:4})})));
    await screen.findByRole('img',{name:'Barbault 行星周期指数曲线'});
    await choose('Barbault 谐波','原指数');
    expect(screen.queryByRole('img',{name:'Barbault 行星周期指数曲线'})).toBeNull();
  });
  it("以实际木土合相分组和分期，可选择会合精确时刻起盘", async () => {
    render(<MundaneCyclesPanel active activeTab="cycles" rulesetKey="modern" onCast={casts} />);
    expect(await screen.findByRole("button", { name: /2020-12.*会合盘/ })).toBeTruthy();
    expect(nativeRequest).toHaveBeenCalledWith("/astroextra/greatconj", expect.objectContaining({ body: JSON.stringify({ startYear: 1300, endYear: 2200 }) }));
    expect(screen.getByLabelText("历史会合分期时间轴")).toBeTruthy();
    expect(screen.getByLabelText("历史会合变迁点")).toHaveTextContent("2020 → 风象 变迁");
    expect(screen.getByLabelText("历史会合变迁点")).not.toHaveTextContent("stable_shift");
    expect(screen.getByRole("button", { name: /1980-12.*会合盘/ })).toHaveTextContent("过渡");
    fireEvent.click(screen.getByRole("button", { name: /2020-12.*会合盘/ }));
    expect(casts).toHaveBeenCalledWith(expect.objectContaining({ year: 2020, month: 12, day: 21, hour: 13.375 }));
  });

  it("星对、相位、日心及年段发送真实周期请求；切换输入不会显示旧结果", async () => {
    render(<MundaneCyclesPanel active activeTab="cycles" rulesetKey="modern" onCast={casts} />);
    await screen.findByRole("button", { name: /2020-12.*会合盘/ });
    await choose("行星周期星对", "土 ✕ 冥王");
    await choose("行星周期相位", "对分 180°");
    await choose("行星周期中心", "日心");
    fireEvent.change(screen.getByLabelText("周期起始年"), { target: { value: "2000" } });
    fireEvent.change(screen.getByLabelText("周期结束年"), { target: { value: "2010" } });
    expect(screen.queryByRole("button", { name: /2020-12.*会合盘/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "计算" }));
    await waitFor(() => expect(nativeRequest).toHaveBeenCalledWith("/astroextra/planetcycles", expect.objectContaining({ body: JSON.stringify({ startYear: 2000, endYear: 2010, p1: "Saturn", p2: "Pluto", aspect: 180, center: "helio" }) })));
    expect(await screen.findByRole("button", { name: /2005-06.*会合盘/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "计算命中年" }));
    await waitFor(() => expect(nativeRequest).toHaveBeenCalledWith("/astroextra/planetcycles", expect.objectContaining({ body: JSON.stringify({ startYear: 2000, endYear: 2010, p1: "Mars", p2: "Saturn", aspect: 0 }) })));
    expect(await screen.findByLabelText("土火合巨蟹结果")).toHaveTextContent("2005-06");
  });

  it("未完成的旧周期请求不能覆盖新设置的结果", async () => {
    let finish!: (value: unknown) => void;
    nativeRequest.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<MundaneCyclesPanel active activeTab="cycles" rulesetKey="modern" onCast={casts} />);
    await waitFor(() => expect(nativeRequest).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText("周期起始年"), { target: { value: "2000" } });
    fireEvent.click(screen.getByRole("button", { name: "计算" }));
    await screen.findByRole("button", { name: /2020-12.*会合盘/ });
    await act(async () => finish({ Result: { conjunctions: [{ year: 1901, month: 1, day: 1, hour: 0, sign: 0, lon: 0 }] } }));
    expect(screen.queryByRole("button", { name: /1901-01.*会合盘/ })).toBeNull();
  });

  it("Barbault 组合与年段控制请求和曲线，大年页可切换岁差体系", async () => {
    const view = render(<MundaneCyclesPanel active activeTab="barbault" rulesetKey="modern" onCast={casts} />);
    await choose("Barbault 星体组合", "仅外三星 ♅♆♇（最平滑）");
    fireEvent.change(screen.getByLabelText("Barbault 起始年"), { target: { value: "2000" } });
    fireEvent.change(screen.getByLabelText("Barbault 结束年"), { target: { value: "2001" } });
    fireEvent.click(screen.getByRole("button", { name: "绘制" }));
    await waitFor(() => expect(nativeRequest).toHaveBeenCalledWith("/astroextra/barbault", expect.objectContaining({ body: JSON.stringify({ startYear: 2000, endYear: 2001, stepMonths: 3, planets: ["Uranus", "Neptune", "Pluto"] }) })));
    const graph = await screen.findByLabelText("Barbault 行星周期指数曲线");
    expect(within(graph).getByText("540")).toBeTruthy();
    expect(screen.getByText(/最深谷.*2000-01/)).toBeTruthy();
    view.rerender(<MundaneCyclesPanel active activeTab="greatyear" rulesetKey="modern" onCast={casts} />);
    const summary = screen.getByLabelText("当前大年时代").textContent;
    await choose("大年差值体系", "Lahiri");
    expect(screen.getByLabelText("当前大年时代").textContent).not.toBe(summary);
  });
});
