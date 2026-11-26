import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import oracle from "./fixtures/acg-original-source-oracle.json";
import { chooseSelectOption } from "./helpers/select";

const rpc = vi.hoisted(() => vi.fn());
const mapZoom = vi.hoisted(() => ({ scaleBy: vi.fn(), transform: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({ invokeUniversalBackendRpc: rpc }));
vi.mock("../src/platform/acg/AcgD3Map.jsx", async () => {
  const React = await import("react");
  return { STYLES: { classic: { name: "标准" }, minimal: { name: "简约" } }, acgColors: () => ({}),
    default: React.forwardRef(({ projection, onMapClick }: any, ref) => {
      const svg = React.useRef<SVGSVGElement>(null);
      React.useImperativeHandle(ref, () => ({ svgRef: svg, zoomBehavior: mapZoom }));
      return <div aria-label="占星地图画布">{projection}<svg ref={svg} /><button onClick={() => onMapClick(30, 40)}>选择地图落点</button></div>;
    }) };
});
import { AcgPanel } from "../src/renderers/acg/AcgPanel";
import { TechniqueVisibility } from "../src/pages/technique/TechniqueVisibility";

const input = { chart: { kind: "astrology", params: { ad: 1 } }, dateStr: "1990-01-01", timeStr: "12:00:00", zone: "+08:00", lat: 30, lon: 120 };
beforeEach(() => {
  localStorage.removeItem("horosa.acg.settings.v1");
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
  rpc.mockImplementation(async (endpoint: string) => ({ Result: endpoint === "/location/acg" ? (oracle as any).acgBackend.full[0].data : { lat: 30, lon: 40, orb: 2, hits: [] } }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.resetAllMocks(); localStorage.removeItem("horosa.acg.settings.v1"); });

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
  const lines = screen.getByRole("dialog", { name: "行星线选择" });
  const sunRising = within(lines).getByRole("checkbox", { name: "太阳 上升线" });
  expect(sunRising).toHaveAttribute("aria-checked", "true");
  fireEvent.click(sunRising);
  expect(sunRising).toHaveAttribute("aria-checked", "false");
  expect(within(lines).getByRole("checkbox", { name: "谷神星 天底线" })).toHaveAttribute("aria-checked", "false");
  fireEvent.click(sunRising);
  fireEvent.click(within(lines).getByRole("button", { name: "关闭" }));
  fireEvent.click(within(dock).getByRole("button", { name: "图层与设置" }));
  const layers = screen.getByRole("dialog", { name: "图层与设置" });
  expect(within(layers).getByText("口径与坐标系")).toBeVisible();
  fireEvent.click(within(layers).getByRole("button", { name: "关闭" }));
  fireEvent.click(within(dock).getByRole("button", { name: "更多地图操作" }));
  const quick = screen.getByRole("dialog", { name: "地图快捷操作" });
  fireEvent.click(within(quick).getByRole("button", { name: "等距投影" }));
  expect(screen.getByLabelText("占星地图画布")).toHaveTextContent("mercator");
  chooseSelectOption("地图宫制", "宫制·整宫");
  expect(within(quick).getByRole("combobox", { name: "地图宫制" })).toHaveAttribute("data-value", "whole");
  fireEvent.click(within(quick).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "选择地图落点" }));
  await waitFor(() => expect(rpc).toHaveBeenLastCalledWith("/location/acgpoint", expect.objectContaining({ hsys: "whole", clickLat: 30, clickLon: 40 })));
  fireEvent.click(within(screen.getByRole("dialog", { name: "落点分析" })).getByRole("button", { name: "关闭" }));
  fireEvent.click(within(dock).getByRole("button", { name: "图层与设置" }));
  expect(screen.getByRole("dialog", { name: "图层与设置" })).toBeVisible();
  view.rerender(<TechniqueVisibility.Provider value={false}><AcgPanel {...input} referenceLayout /></TechniqueVisibility.Provider>);
  expect(screen.queryByRole("group", { name: "占星地图操作" })).not.toBeInTheDocument();
  expect(screen.queryByRole("dialog", { name: "图层与设置" })).not.toBeInTheDocument();
  view.rerender(<TechniqueVisibility.Provider value><AcgPanel {...input} referenceLayout /></TechniqueVisibility.Provider>);
  expect(screen.getByLabelText("占星地图画布")).toHaveTextContent("mercator");
  expect(screen.getByRole("group", { name: "占星地图操作" })).toBeVisible();
});
