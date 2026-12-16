import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { AppModal } from "../src/components/shared";
import { TianxingZeriWorkspace } from "../src/renderers/zeri/TianxingZeriWorkspace";

const api = vi.hoisted(() => ({ calculate: vi.fn() }));
vi.mock("../src/platform/election/electionNative", async (load) => ({
  ...(await load<typeof import("../src/platform/election/electionNative")>()),
  calculateTianxingSelectedChart: api.calculate,
}));
vi.mock("../src/renderers/relative/ReferenceSingleWheel", () => ({
  ReferenceSingleWheel: ({ chartData, placeholder }: any) => <div aria-label="天星星盘">{chartData?.result?.marker || placeholder}<input aria-label="盘面临时选择" defaultValue="初始" /></div>,
}));
vi.mock("../src/renderers/astro/AstroInfoDeck", () => ({
  AstroInfoDeck: ({ chartData }: any) => {
    const [tab, setTab] = useState("信息");
    return <div aria-label="天星信息">{chartData.result.marker}<button onClick={() => setTab("相位")}>切换相位</button><span>{tab}</span></div>;
  },
}));
vi.mock("../src/components/CityPickerModal", () => ({
  CityPickerModal: ({ isOpen, onConfirm, onCancel }: any) => <AppModal open={isOpen} title="地点选择" onClose={onCancel}><button onClick={() => onConfirm({ latitude: -33.9, longitude: 151.2, zone: "+10:00", fullName: "悉尼", city: "悉尼" })}>采用悉尼</button></AppModal>,
}));
vi.mock("../src/renderers/zeri/TianxingZeriPanel", () => ({
  TianxingZeriPanel: () => <label>搜索起始日期<input defaultValue="2026-11-07" /></label>,
}));

let media: { matches: boolean; addEventListener: ReturnType<typeof vi.fn>; removeEventListener: ReturnType<typeof vi.fn> };
const viewportListeners = new Set<() => void>();
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-07T02:00:00Z"));
  viewportListeners.clear();
  media = { matches: true, addEventListener: vi.fn((_name, callback) => { viewportListeners.add(callback); }), removeEventListener: vi.fn((_name, callback) => { viewportListeners.delete(callback); }) };
  vi.stubGlobal("matchMedia", () => media);
  api.calculate.mockReset().mockResolvedValue({ marker: "当前盘", chart: { objects: [{ id: "Sun", longitude: 123 }], houses: [{ longitude: 0 }] }, params: {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); viewportListeners.clear(); });

it("手机先显示盘面，参数、搜索与判读保留状态，并可切回桌面", async () => {
  render(<TianxingZeriWorkspace chart={{ params: { latitude: 31.25, longitude: 121.5, cityName: "上海" } }} zone="+08:00" />);
  const wheel = await screen.findByLabelText("天星星盘");
  expect(wheel).toHaveTextContent("当前盘");
  expect(screen.getByLabelText("择日搜索设置")).not.toBeVisible();
  expect(screen.getByLabelText("天星信息")).not.toBeVisible();
  const temporary = within(wheel).getByLabelText("盘面临时选择");
  fireEvent.change(temporary, { target: { value: "保留" } });

  fireEvent.click(screen.getByRole("button", { name: "天星择日参数" }));
  let settings = screen.getByRole("dialog", { name: "天星择日参数" });
  fireEvent.click(within(settings).getByRole("button", { name: "征象搜索" }));
  let search = await screen.findByRole("dialog", { name: "天星择日·征象搜索" });
  fireEvent.change(within(search).getByLabelText("搜索起始日期"), { target: { value: "2026-11-09" } });
  fireEvent.click(within(search).getByRole("button", { name: "关闭" }));
  settings = await screen.findByRole("dialog", { name: "天星择日参数" });
  fireEvent.click(within(settings).getByRole("button", { name: "时间向后" }));
  await waitFor(() => expect(api.calculate).toHaveBeenLastCalledWith("2026-11-07", "10:04:00", expect.anything()));
  fireEvent.click(within(settings).getByRole("button", { name: /上海/ }));
  fireEvent.click(within(screen.getByRole("dialog", { name: "地点选择" })).getByRole("button", { name: "采用悉尼" }));
  await waitFor(() => expect(api.calculate).toHaveBeenLastCalledWith("2026-11-07", "10:04:00", expect.objectContaining({ lat: "-33.9", lon: "151.2", zone: "+10:00" })));
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));

  fireEvent.click(screen.getByRole("button", { name: "天星择日判读" }));
  let details = screen.getByRole("dialog", { name: "天星择日判读" });
  fireEvent.click(within(details).getByRole("button", { name: "切换相位" }));
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "天星择日判读" }));
  details = screen.getByRole("dialog", { name: "天星择日判读" });
  expect(within(details).getByText("相位")).toBeVisible();
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));

  fireEvent.click(screen.getByRole("button", { name: "天星择日参数" }));
  settings = screen.getByRole("dialog", { name: "天星择日参数" });
  expect(within(settings).getByRole("button", { name: /悉尼/ })).toBeVisible();
  fireEvent.click(within(settings).getByRole("button", { name: "征象搜索" }));
  search = await screen.findByRole("dialog", { name: "天星择日·征象搜索" });
  expect(within(search).getByLabelText("搜索起始日期")).toHaveValue("2026-11-09");
  fireEvent.click(within(search).getByRole("button", { name: "关闭" }));
  settings = await screen.findByRole("dialog", { name: "天星择日参数" });
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  act(() => { media.matches = false; viewportListeners.forEach((cb) => cb()); });
  expect(screen.getByLabelText("盘面临时选择")).toBe(temporary);
  expect(temporary).toHaveValue("保留");
  expect(screen.getByLabelText("择日搜索设置")).toBeVisible();
  expect(screen.getByLabelText("天星信息")).toBeVisible();
});
