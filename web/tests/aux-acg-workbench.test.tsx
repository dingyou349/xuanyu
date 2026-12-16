import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import oracle from "./fixtures/acg-original-source-oracle.json";
import { AcgPanel } from "../src/renderers/acg/AcgPanel";
import { AuxiliaryChartBoard } from "../src/renderers/auxiliary/AuxiliaryChartBoard";
import { TechniqueVisibility } from "../src/pages/technique/TechniqueVisibility";
import { __resetAiSnapshots, collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { chooseSelectOption } from "./helpers/select";

const { rpc, mapZoom } = vi.hoisted(() => ({ rpc: vi.fn(), mapZoom: { scaleBy: vi.fn(), transform: vi.fn() } }));
vi.mock("../src/platform/tauriBridge", async (importOriginal) => ({
  ...await importOriginal<typeof import("../src/platform/tauriBridge")>(),
  invokeUniversalBackendRpc: rpc,
}));
vi.mock("../src/platform/acg/AcgD3Map.jsx", async () => {
  const React = await import("react");
  return {
    STYLES: { classic: { name: "标准" }, minimal: { name: "简约" } },
    acgColors: () => ({}),
    default: React.forwardRef(({ value, projection, onMapClick }: any, ref) => {
      const svg = React.useRef<SVGSVGElement>(null);
      React.useImperativeHandle(ref, () => ({ svgRef: svg, zoomBehavior: mapZoom }));
      return (
        <div data-testid="actual-map" data-mode={value?.meta?.mode || ""} aria-label="占星地图画布">
          {projection}<svg ref={svg} />
          <button onClick={() => onMapClick(10, 20)}>地图点一</button>
          <button onClick={() => onMapClick(30, 40)}>地图点二</button>
          <button onClick={() => onMapClick(30, 40)}>选择地图落点</button>
        </div>
      );
    }),
  };
});

const baseData: any = (oracle as any).acgBackend.full[0].data;
const input = { chart: { kind: "astrology", params: { ad: 1 } }, dateStr: "1990-01-01", timeStr: "12:00:00", zone: "+08:00", lat: 30, lon: 120 };
const data = (mode: string) => ({ ...baseData, meta: { ...baseData.meta, mode } });
const deferred = () => {
  let resolve!: (v: any) => void, reject!: (r: any) => void;
  return { promise: new Promise<any>((ok, fail) => { resolve = ok; reject = fail; }), resolve, reject };
};
const dlg = (name: string) => screen.getByRole("dialog", { name });
const closeDlg = (name: string) => fireEvent.click(within(dlg(name)).getByRole("button", { name: "关闭" }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.removeItem("horosa.acg.settings.v1"); __resetAiSnapshots(); });

describe("aux-acg-workbench-v313", () => {
  beforeEach(() => {
    localStorage.removeItem("horosa.acg.settings.v1");
    __resetAiSnapshots();
    rpc.mockReset().mockImplementation(async (endpoint: string, payload: any) => {
      if (endpoint === "/location/acg") return { Result: data(payload.mode) };
      if (endpoint === "/location/acgpoint") return { Result: { lat: payload.clickLat, lon: payload.clickLon, orb: payload.orb, hits: [] } };
      if (endpoint === "/location/acgevent") return { Result: { kind: payload.kind, jd: 2460000, date: "2026/03/20", time: "22:45:57", zone: payload.zone } };
      throw new Error(`unexpected endpoint ${endpoint}`);
    });
  });

  it("地图选择控件保留宫制、数值谐波、空值与抽屉中的选项联动", async () => {
    const { container } = render(<AcgPanel {...input} referenceLayout />);
    await waitFor(() => expect(screen.getByTestId("actual-map").getAttribute("data-mode")).toBe("mundo"));
    expect(screen.getByTestId("actual-map").closest('[data-workbench-canvas="flow"]')).toBeInTheDocument();
    expect(container.querySelector("select")).toBeNull();
    chooseSelectOption("地图宫制", "宫制·整宫");
    expect(screen.getByRole("combobox", { name: "地图宫制" })).toHaveAttribute("data-value", "whole");
    fireEvent.click(screen.getByRole("button", { name: "图层与设置" }));
    const panel = dlg("图层与设置");
    expect(within(panel).getByRole("radiogroup", { name: "投影口径" })).toBeInTheDocument();
    expect(within(panel).getByRole("radiogroup", { name: "投影口径" }).closest("span")).toBeNull();
    expect(within(panel).getByRole("radiogroup", { name: "观测中心" })).toBeInTheDocument();
    chooseSelectOption("恒星黄道读数", "Lahiri");
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith("/location/acg", expect.objectContaining({ hsys: "whole", ayanamsa: "lahiri" })));
    chooseSelectOption("谐波", "H3");
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith("/location/acg", expect.objectContaining({ harmonic: "3" })));
    expect(screen.getByRole("combobox", { name: "谐波" })).toHaveAttribute("data-value", "3");
    chooseSelectOption("恒星黄道读数", "回归(默认)");
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith("/location/acg", expect.objectContaining({ ayanamsa: "", harmonic: "3" })));
    fireEvent.click(within(panel).getByRole("checkbox", { name: "福点 / 精神点" }));
    chooseSelectOption("自定义点", "爱欲(ASC+♀−☉)");
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith("/location/acg", expect.objectContaining({ lotsCustom: "asc,venus,sun,sect" })));
    chooseSelectOption("自定义点", "无");
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith("/location/acg", expect.objectContaining({ lotsCustom: "" })));
    expect(panel.querySelector("select")).toBeNull();
  });

  it("键盘调整容许度会用新数值重算已选地点", async () => {
    render(<AcgPanel {...input} referenceLayout />);
    await waitFor(() => expect(screen.getByTestId("actual-map").getAttribute("data-mode")).toBe("mundo"));
    fireEvent.click(screen.getByRole("button", { name: "地图点一" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("/location/acgpoint", expect.objectContaining({ clickLat: 10, clickLon: 20, orb: 2 })));
    closeDlg("落点分析");
    fireEvent.click(screen.getByRole("button", { name: "图层与设置" }));
    const panel = dlg("图层与设置");
    fireEvent.click(within(panel).getByRole("switch", { name: "影响带" }));
    expect(within(panel).getByRole("slider", { name: "影响带宽度" })).toBeInTheDocument();
    fireEvent.keyDown(within(panel).getByRole("slider", { name: "容许度 orb" }), { key: "ArrowRight" });
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith("/location/acgpoint", expect.objectContaining({ clickLat: 10, clickLon: 20, orb: 2.5 })));
  });

  it("真实请求驱动画面；图层口径与时间地图可以设置并保存", async () => {
    const { unmount } = render(<AcgPanel {...input} referenceLayout />);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("/location/acg", expect.objectContaining({ date: "1990/01/01", time: "12:00:00", zone: "+08:00", lat: "30n00", lon: "120e00", mode: "mundo" })));
    await waitFor(() => expect(screen.getByTestId("actual-map").getAttribute("data-mode")).toBe("mundo"));
    expect(screen.getByText("1990-01-01 12:00:00")).toBeTruthy();
    expect(screen.getByRole("button", { name: "行星线选择" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "图层与设置" }));
    const panel = dlg("图层与设置");
    for (const name of ["地理参考线", "本地空间线", "影响带", "固定星线(18 亮星)", "寻宝图评分热力", "地理等价线"]) {
      expect(within(panel).getByRole("switch", { name })).toBeInTheDocument();
    }
    fireEvent.click(within(panel).getByRole("radio", { name: "黄道度" }));
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith("/location/acg", expect.objectContaining({ mode: "zodiac" })));
    fireEvent.change(within(panel).getByPlaceholderText("选择日期"), { target: { value: "2026-02-21" } });
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith("/location/acg", expect.objectContaining({ mode: "zodiac", ccgDate: "2026/02/21", ccgMix: "mixed" })));
    expect(collectMountedAiSnapshots().find((s) => s.id === "acg.map")?.text).toContain("【占星地图】");
    unmount(); rpc.mockClear();
    render(<AcgPanel {...input} referenceLayout />);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("/location/acg", expect.objectContaining({ mode: "zodiac" })));
  });

  it("连续切换口径和地点时仅显示最新响应，错误可见并可重试", async () => {
    const slow = deferred(), fast = deferred(), firstPoint = deferred(), secondPoint = deferred();
    let maps = 0, points = 0;
    rpc.mockImplementation((endpoint: string) => {
      if (endpoint === "/location/acg") return ++maps === 1 ? Promise.resolve({ Result: data("mundo") }) : maps === 2 ? slow.promise : fast.promise;
      if (endpoint === "/location/acgpoint") return ++points === 1 ? firstPoint.promise : secondPoint.promise;
      throw new Error("unexpected");
    });
    render(<AcgPanel {...input} referenceLayout />);
    await waitFor(() => expect(screen.getByTestId("actual-map").getAttribute("data-mode")).toBe("mundo"));
    fireEvent.click(screen.getByRole("button", { name: "图层与设置" }));
    const panel = dlg("图层与设置");
    fireEvent.click(within(panel).getByRole("radio", { name: "黄道度" }));
    fireEvent.click(within(panel).getByRole("radio", { name: "本体" }));
    await act(async () => { fast.resolve({ Result: data("latest") }); await fast.promise; });
    await act(async () => { slow.resolve({ Result: data("stale") }); await slow.promise; });
    expect(screen.getByTestId("actual-map").getAttribute("data-mode")).toBe("latest");
    closeDlg("图层与设置");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "图层与设置" })).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "地图点一" }));
    closeDlg("落点分析");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "落点分析" })).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "地图点二" }));
    await act(async () => { secondPoint.resolve({ Result: { lat: 30, lon: 40, orb: 2, hits: [] } }); await secondPoint.promise; });
    await act(async () => { firstPoint.resolve({ Result: { lat: 10, lon: 20, orb: 2, hits: [] } }); await firstPoint.promise; });
    const point = dlg("落点分析");
    expect(point.textContent).toContain("30.00°N 40.00°E");
    expect(point.textContent).not.toContain("10.00°N 20.00°E");
  });

  it("世运事件精确时刻进入 CCG；手动更改日期后不接受旧事件响应", async () => {
    const event = deferred();
    rpc.mockImplementation((endpoint: string, payload: any) => endpoint === "/location/acgevent" ? event.promise : Promise.resolve({ Result: data(payload.mode) }));
    render(<AcgPanel {...input} referenceLayout />);
    await waitFor(() => expect(screen.getByTestId("actual-map").getAttribute("data-mode")).toBe("mundo"));
    fireEvent.click(screen.getByRole("button", { name: "图层与设置" }));
    const panel = dlg("图层与设置");
    chooseSelectOption("世运事件", "春分入境");
    expect(rpc).toHaveBeenCalledWith("/location/acgevent", { kind: "aries_ingress", direction: "next", fromDate: "1990/01/01", zone: "+08:00" });
    fireEvent.change(within(panel).getByPlaceholderText("选择日期"), { target: { value: "2026-05-01" } });
    await act(async () => { event.resolve({ Result: { kind: "aries_ingress", jd: 2460000, date: "2026/03/20", time: "22:45:57", zone: "+08:00" } }); await event.promise; });
    expect(within(panel).getByPlaceholderText("选择日期")).toHaveProperty("value", "2026-05-01");
    expect(rpc).toHaveBeenLastCalledWith("/location/acg", expect.objectContaining({ ccgDate: "2026/05/01" }));
  });

  it("事件查询的精确时刻进入时间地图", async () => {
    render(<AcgPanel {...input} referenceLayout />);
    await waitFor(() => expect(screen.getByTestId("actual-map").getAttribute("data-mode")).toBe("mundo"));
    fireEvent.click(screen.getByRole("button", { name: "图层与设置" }));
    chooseSelectOption("世运事件", "春分入境");
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith("/location/acg", expect.objectContaining({ ccgDate: "2026/03/20", ccgTime: "22:45:57", ccgMix: "transit" })));
    expect(within(dlg("图层与设置")).getByPlaceholderText("选择日期")).toHaveProperty("value", "2026-03-20");
  });

  it("方向经纬和公元前资料原样送入计算，无效经纬不发送", async () => {
    const source = { ...input, chart: { kind: "astrology", params: { ad: -1 } }, dateStr: "-0044-03-15", lat: "31s14:30" as any, lon: "74w00" as any };
    const { rerender } = render(<AcgPanel {...source} referenceLayout />);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("/location/acg", expect.objectContaining({ date: "-0044/03/15", ad: -1, lat: "31s14:30", lon: "74w00" })));
    rpc.mockClear();
    rerender(<AcgPanel {...source} lat={"90n01" as any} referenceLayout />);
    expect(screen.getByRole("alert").textContent).toContain("纬度");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("请求失败不会保留旧图，重试可恢复；更换出生资料重新请求", async () => {
    rpc.mockRejectedValueOnce(new Error("连接失败"));
    const { rerender } = render(<AcgPanel {...input} referenceLayout />);
    expect((await screen.findByRole("alert")).textContent).toContain("连接失败");
    expect(screen.getByTestId("actual-map").getAttribute("data-mode")).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    await waitFor(() => expect(screen.getByTestId("actual-map").getAttribute("data-mode")).toBe("mundo"));
    rerender(<AcgPanel {...input} dateStr="1991-01-02" referenceLayout />);
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith("/location/acg", expect.objectContaining({ date: "1991/01/02" })));
  });

  it("辅盘切页保留地图设置，隐藏时不产生 AI 快照，换命盘时重算", async () => {
    const chart = { kind: "astrology", params: { ...input, chart: undefined, ad: 1, date: input.dateStr, time: input.timeStr }, result: { chart: { objects: [] } } } as any;
    const { rerender } = render(<AuxiliaryChartBoard chart={chart} variant="acg" />);
    await waitFor(() => expect(screen.getByTestId("actual-map").getAttribute("data-mode")).toBe("mundo"));
    fireEvent.click(screen.getByRole("button", { name: "图层与设置" }));
    fireEvent.click(within(dlg("图层与设置")).getByRole("radio", { name: "黄道度" }));
    await waitFor(() => expect(screen.getByTestId("actual-map").getAttribute("data-mode")).toBe("zodiac"));
    closeDlg("图层与设置");
    const mapCalls = () => rpc.mock.calls.filter(([endpoint]) => endpoint === "/location/acg").length;
    const before = mapCalls();
    rerender(<AuxiliaryChartBoard chart={chart} variant="dice" />);
    await waitFor(() => expect(screen.getByTestId("actual-map").closest('section[aria-label="占星地图"]')).toHaveAttribute("hidden"));
    expect(collectMountedAiSnapshots().find((s) => s.id === "acg.map")).toBeUndefined();
    rerender(<AuxiliaryChartBoard chart={chart} variant="acg" />);
    await waitFor(() => expect(screen.getByTestId("actual-map").closest('section[aria-label="占星地图"]')).not.toHaveAttribute("hidden"));
    expect(screen.getByTestId("actual-map").getAttribute("data-mode")).toBe("zodiac");
    expect(mapCalls()).toBe(before);
    expect(collectMountedAiSnapshots().find((s) => s.id === "acg.map")).toBeTruthy();
    rerender(<AuxiliaryChartBoard chart={{ ...chart, params: { ...chart.params, date: "1991-01-02" } }} variant="acg" />);
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith("/location/acg", expect.objectContaining({ date: "1991/01/02", mode: "zodiac" })));
  });

  it("时间轴从月末播放时不会跳过下个月", async () => {
    render(<AcgPanel {...input} referenceLayout />);
    await waitFor(() => expect(screen.getByTestId("actual-map").getAttribute("data-mode")).toBe("mundo"));
    fireEvent.click(screen.getByRole("button", { name: "图层与设置" }));
    const panel = dlg("图层与设置");
    fireEvent.change(within(panel).getByPlaceholderText("选择日期"), { target: { value: "2025-01-31" } });
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith("/location/acg", expect.objectContaining({ ccgDate: "2025/01/31" })));
    fireEvent.click(within(panel).getByRole("button", { name: /播放/ }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("/location/acg", expect.objectContaining({ ccgDate: "2025/02/28" })), { timeout: 4000 });
    fireEvent.click(within(panel).getByRole("button", { name: /暂停/ }));
    expect(within(panel).getByPlaceholderText("选择日期")).toHaveProperty("value", "2025-02-28");
  });
});

describe("aux-acg-mobile-workbench", () => {
  beforeEach(() => {
    localStorage.removeItem("horosa.acg.settings.v1");
    mapZoom.scaleBy.mockReset(); mapZoom.transform.mockReset();
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)", addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
    rpc.mockReset().mockImplementation(async (endpoint: string) => ({ Result: endpoint === "/location/acg" ? baseData : { lat: 30, lon: 40, orb: 2, hits: [] } }));
  });

  it("手机以地图为主，底部入口保留线、图层和其余地图选项", async () => {
    const view = render(<TechniqueVisibility.Provider value><AcgPanel {...input} referenceLayout /></TechniqueVisibility.Provider>);
    expect(await screen.findByLabelText("占星地图画布")).toHaveTextContent("equirect");
    const canvas = screen.getByLabelText("占星地图画布").closest('[data-workbench-canvas="flow"]');
    expect(canvas).toBeInTheDocument();
    expect(canvas).not.toContainElement(screen.getByRole("button", { name: "放大地图" }));
    expect(mapZoom.scaleBy).toHaveBeenCalledWith(expect.anything(), 2);
    fireEvent.click(screen.getByRole("button", { name: "放大地图" }));
    expect(mapZoom.scaleBy).toHaveBeenLastCalledWith(expect.anything(), 1.5);
    fireEvent.click(screen.getByRole("button", { name: "缩小地图" }));
    expect(mapZoom.scaleBy).toHaveBeenLastCalledWith(expect.anything(), 1 / 1.5);
    fireEvent.click(screen.getByRole("button", { name: "显示地图全图" }));
    expect(mapZoom.transform).toHaveBeenCalled();
    const dock = screen.getByRole("group", { name: "占星地图操作" });
    fireEvent.click(within(dock).getByRole("button", { name: "行星线选择" }));
    const lines = dlg("行星线选择");
    const sunRising = within(lines).getByRole("checkbox", { name: "太阳 上升线" });
    expect(sunRising).toHaveAttribute("aria-checked", "true");
    fireEvent.click(sunRising); expect(sunRising).toHaveAttribute("aria-checked", "false");
    expect(within(lines).getByRole("checkbox", { name: "谷神星 天底线" })).toHaveAttribute("aria-checked", "false");
    fireEvent.click(sunRising); closeDlg("行星线选择");
    fireEvent.click(within(dock).getByRole("button", { name: "图层与设置" }));
    expect(within(dlg("图层与设置")).getByText("口径与坐标系")).toBeVisible();
    closeDlg("图层与设置");
    fireEvent.click(within(dock).getByRole("button", { name: "更多地图操作" }));
    const quick = dlg("地图快捷操作");
    fireEvent.click(within(quick).getByRole("button", { name: "等距投影" }));
    expect(screen.getByLabelText("占星地图画布")).toHaveTextContent("mercator");
    chooseSelectOption("地图宫制", "宫制·整宫");
    expect(within(quick).getByRole("combobox", { name: "地图宫制" })).toHaveAttribute("data-value", "whole");
    closeDlg("地图快捷操作");
    fireEvent.click(screen.getByRole("button", { name: "选择地图落点" }));
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith("/location/acgpoint", expect.objectContaining({ hsys: "whole", clickLat: 30, clickLon: 40 })));
    closeDlg("落点分析");
    fireEvent.click(within(dock).getByRole("button", { name: "图层与设置" }));
    expect(dlg("图层与设置")).toBeVisible();
    view.rerender(<TechniqueVisibility.Provider value={false}><AcgPanel {...input} referenceLayout /></TechniqueVisibility.Provider>);
    expect(screen.queryByRole("group", { name: "占星地图操作" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "图层与设置" })).not.toBeInTheDocument();
    view.rerender(<TechniqueVisibility.Provider value><AcgPanel {...input} referenceLayout /></TechniqueVisibility.Provider>);
    expect(screen.getByLabelText("占星地图画布")).toHaveTextContent("mercator");
    expect(screen.getByRole("group", { name: "占星地图操作" })).toBeVisible();
  });
});
