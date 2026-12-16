import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Chart } from "../src/types";
import { SpaceChartWorkspace } from "../src/renderers/space/SpaceChartWorkspace";
import { spaceGeometry } from "../src/renderers/space/spaceGeometry";

const native = vi.hoisted(() => vi.fn());
vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative: native, isTauri: () => false }));
vi.mock("../src/components/CityPickerModal", () => ({
  CityPickerModal: ({ onConfirm }: any) => <button onClick={() => onConfirm({
    latitude: 51.5, longitude: -0.12, zone: "+00:00", city: "伦敦",
  })}>更改三维地点</button>,
}));

function chart(date = "1990-01-01", jd = 2447892.6666666665): Chart {
  return {
    kind: "chart3d", name: "样本", coreVersion: "test", calculatedAt: "2026-01-01",
    params: { date, time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
      gender: "male", hsys: 1, zodiacal: 0, options: { center: "geo" } },
    result: { center: "geo", jd, eps: 23.44, bodies: [{ id: "Sun", lon: 280, lat: 0, dist: 1 }], orbits: {} },
  } as Chart;
}
function natal(jd: number, id = "Saturn") {
  return { result: {
    chart: { date: { jd }, geo: { lat: 30, lon: 120 }, objects: [
      { id: "Sun", lon: 280, lat: 0, lonspeed: 1, house: "House10" },
      { id: "MC", lon: 279, lat: 0 }, { id: "Asc", lon: 15, lat: 0 },
    ] },
    aspects: { normalAsp: { Sun: { Applicative: [{ id, asp: 0, orb: 1.2 }],
      Exact: [], Separative: [], None: [], Obvious: [{ id, asp: 0, orb: 1.2 }] } } },
    lots: [{ id: "Pars Spirit", lon: 326.92, house: "House11" }],
  } };
}
const deferred = () => {
  let resolve!: (value: any) => void;
  const promise = new Promise<any>(done => { resolve = done; });
  return { promise, resolve };
};

const choose = async (label: string, option: string) => {
  fireEvent.click(screen.getByRole("combobox", { name: label }));
  const item = await screen.findByRole("option", { name: option });
  fireEvent.pointerDown(item, { pointerType: "mouse" });
  fireEvent.click(item);
};

beforeEach(() => native.mockReset());

describe("三维星盘同源工作台", () => {
  it("用同一时地取完整命盘，显示分组相位、行星和希腊点", async () => {
    const source = chart();
    native.mockResolvedValue(natal((source.result as any).jd));
    render(<SpaceChartWorkspace chart={source} onRecalculate={vi.fn()} />);
    await waitFor(() => expect(native).toHaveBeenCalledWith(expect.objectContaining({
      kind: "astrology", fullAstrology: true,
      params: expect.objectContaining({ date: "1990-01-01", latitude: 30, longitude: 120, hsys: 1 }),
    })));
    await within(screen.getByRole("tabpanel", { name: "信息" })).findByText("1990-01-01 12:00:00");
    const tabs = within(screen.getByRole("tablist", { name: "3D 星盘页签" }));
    await waitFor(() => expect(screen.queryByText(/正在读取同一时地/)).toBeNull());
    fireEvent.click(tabs.getByRole("tab", { name: "相位" }));
    const aspect = screen.getByRole("table", { name: "3D 星盘相位表" });
    expect(aspect.querySelectorAll("tbody tr")).toHaveLength(1); // Obvious is a duplicate bucket.
    expect(aspect.textContent).toContain("土星");
    expect(aspect.textContent).toContain("1.20°");
    fireEvent.click(tabs.getByRole("tab", { name: "行星" }));
    expect(screen.getByLabelText("行星卡 Sun").textContent).toContain("House10");
    fireEvent.click(tabs.getByRole("tab", { name: "希腊点" }));
    expect(screen.getByRole("table", { name: "3D 星盘希腊点表" }).textContent).toContain("Pars Spirit");
  });

  it("时地与设置提交给主盘，旧请求不能覆盖新盘", async () => {
    const first = deferred(), second = deferred(), change = vi.fn();
    native.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const original = chart(), newer = chart("1990-01-02", 2447893.6666666665);
    const view = render(<SpaceChartWorkspace chart={original} onRecalculate={change} />);
    fireEvent.click(screen.getByRole("button", { name: "三维星盘选择地点" }));
    fireEvent.click(screen.getByText("更改三维地点"));
    expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ latitude: 51.5, longitude: -0.12,
      lat: 51.5, lon: -0.12, zone: "+00:00", cityName: "伦敦" }));
    await choose("三维星盘黄道", "恒星黄道");
    expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ zodiacal: 1, siderealAyanamsa: "lahiri" }));
    await choose("三维星盘中心", "火星心");
    expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ options: expect.objectContaining({ center: "mars", includeMoon: true }) }));
    view.rerender(<SpaceChartWorkspace chart={newer} onRecalculate={change} />);
    first.resolve(natal((original.result as any).jd, "Mars"));
    await waitFor(() => expect(native).toHaveBeenCalledTimes(2));
    expect(screen.getByText(/正在读取同一时地/)).toBeTruthy();
    second.resolve(natal((newer.result as any).jd, "Jupiter"));
    await waitFor(() => expect(screen.queryByText(/正在读取同一时地/)).toBeNull());
    fireEvent.click(within(screen.getByRole("tablist", { name: "3D 星盘页签" })).getByRole("tab", { name: "相位" }));
    expect(screen.getByRole("table", { name: "3D 星盘相位表" }).textContent).toContain("木星");
    expect(screen.queryByText("火星")).toBeNull();
  });

  it("三维时间和南纬星座设置使用可访问控件并提交真实参数", async () => {
    const source = chart(), change = vi.fn();
    native.mockResolvedValue(natal((source.result as any).jd));
    const view = render(<SpaceChartWorkspace chart={source} onRecalculate={change} />);
    expect(screen.getByRole("combobox", { name: "三维星盘南天星座" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "三维星盘时间" }));
    await choose("月份", "2月");
    expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ date: "1990-02-01" }));
    const southern = chart();
    (southern.params as any).latitude = -33.86;
    (southern.params as any).longitude = 151.2;
    view.rerender(<SpaceChartWorkspace chart={southern} onRecalculate={change} />);
    expect(screen.getByRole("combobox", { name: "三维星盘南天星座" })).toBeEnabled();
    await choose("三维星盘南天星座", "涵义星座");
    expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ southchart: 1 }));
  });

  it("直接确认尚未失焦的年份时使用输入值，非法年份不发起计算", () => {
    const source = chart(), change = vi.fn();
    native.mockResolvedValue(natal((source.result as any).jd));
    render(<SpaceChartWorkspace chart={source} onRecalculate={change} />);
    fireEvent.click(screen.getByRole("button", { name: "三维星盘时间" }));
    const editor = within(screen.getByRole("dialog", { name: "三维星盘时间编辑器" }));
    const year = editor.getByRole("spinbutton", { name: "年份" });
    fireEvent.change(year, { target: { value: "2001" } });
    fireEvent.click(editor.getByRole("button", { name: "确定" }));
    expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ date: "2001-01-01" }));
    change.mockClear();
    fireEvent.change(year, { target: { value: "16800" } });
    fireEvent.click(editor.getByRole("button", { name: "确定" }));
    expect(change).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("年份");
    fireEvent.click(screen.getByRole("button", { name: "前进1天" }));
    expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ date: "2001-01-02" }));
  });

  it("拒绝不同时刻的明细并支持重试；日心场景说明明细仍为地心", async () => {
    const source = chart();
    (source.result as any).center = "helio";
    native.mockResolvedValueOnce(natal(1)).mockResolvedValueOnce(natal((source.result as any).jd));
    render(<SpaceChartWorkspace chart={source} />);
    await screen.findByText(/计算时刻不一致/);
    expect(screen.getByText(/下方信息、相位、行星和希腊点来自同一时地的地心命盘/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "重试明细" }));
    await waitFor(() => expect(screen.queryByText(/计算时刻不一致/)).toBeNull());
  });
});

describe("三维圈层的来源", () => {
  it("从真实黄赤交角和同盘轴点得到互相垂直的观察者平面", () => {
    const space = { center: "geo", eps: 23.4, bodies: [{ id: "Sun", lon: 10 }] };
    // The natal chart is sidereal by 30° relative to the 3D scene.
    const natalResult = { chart: { geo: { lat: 0 }, objects: [
      { id: "Sun", lon: 340 }, { id: "MC", lon: 330 }, { id: "Asc", lon: 60 },
    ] } };
    const g = spaceGeometry(space, natalResult);
    const dot = (a: number[], b: number[]) => a.reduce((sum, value, i) => sum + value * b[i], 0);
    expect(dot(g.horizon!, g.ascendant!)).toBeCloseTo(0, 10);
    expect(dot(g.horizon!, g.meridian!)).toBeCloseTo(0, 10);
    expect(dot(g.horizon!, g.primeVertical!)).toBeCloseTo(0, 10);
    expect(dot(g.meridian!, g.primeVertical!)).toBeCloseTo(0, 10);
    expect(g.equator![1]).toBeCloseTo(Math.cos(23.4 * Math.PI / 180), 10);
    expect(spaceGeometry({ ...space, center: "helio" }, natalResult).horizon).toBeNull();
    expect(spaceGeometry({ center: "geo", bodies: [] }, natalResult).equator).toBeNull();
  });
});
