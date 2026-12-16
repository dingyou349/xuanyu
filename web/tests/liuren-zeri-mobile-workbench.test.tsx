import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LiuRenZeriWorkspace } from "../src/renderers/zeri/LiuRenZeriWorkspace";
import { chooseSelectValue } from "./helpers/select";

vi.mock("../src/components/time/TimePlaceControls", () => ({
  parseCoordinateDegrees: (v: unknown) => v === "" || v == null ? undefined : Number(v),
  TimePlaceControls: ({ value, label }: any) => <output data-testid={label === "卜卦人出生" ? "birth-time-place" : "time-place"}>{`${value.date} ${value.time}`}</output>,
}));
vi.mock("../src/renderers/liuren/LiuRenSquareBoard", () => ({
  LiuRenSquareBoard: ({ computed }: any) => <output data-testid="board">{JSON.stringify(computed.sanChuan)}</output>,
}));
vi.mock("../src/renderers/liuren/LiuRenRightDeck", () => ({
  LiuRenRightDeck: ({ activeTab, onTabChange }: any) => <div>
    <button onClick={() => onTabChange("meta")}>信息</button><output data-testid="details-tab">{activeTab}</output>
  </div>,
}));
vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => false,
  calculateChartNative: vi.fn().mockResolvedValue({ result: { liureng: { fourColumns: { year: { ganzi: "庚午" } } } } }),
}));
vi.mock("../src/renderers/zeri/LiuRenZeriPanel", () => ({
  LiuRenZeriPanel: ({ initialScanOptions, onPickSearch }: any) => <div>
    <output data-testid="search-options">{JSON.stringify(initialScanOptions)}</output>
    <button onClick={() => onPickSearch({ dateStr: "2026-11-08", timeStr: "13:00:00", zone: "+08:00", latitude: 30, longitude: 120, pos: "测试" }, { yueMode: "jieqi" })}>选用时刻</button>
    <button onClick={() => onPickSearch({ dateStr: "2026-11-08", timeStr: "13:00:00", zone: "+08:00", latitude: 30, longitude: 120, pos: "测试" }, {
      _natal: { mingZhi: "午", bornYear: 1990, male: true, birth: { date: "1990-05-18", time: "08:30:00", zone: "+08:00" } },
    })}>选用含本命的时刻</button>
  </div>,
}));

let media: { matches: boolean; addEventListener: ReturnType<typeof vi.fn>; removeEventListener: ReturnType<typeof vi.fn> };
const viewportListeners = new Set<() => void>();
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-07T02:00:00Z"));
  viewportListeners.clear();
  media = { matches: true, addEventListener: vi.fn((_name, callback) => { viewportListeners.add(callback); }), removeEventListener: vi.fn((_name, callback) => { viewportListeners.delete(callback); }) };
  vi.stubGlobal("matchMedia", () => media);
});

it("选用找局结果后，出生资料编辑区显示当次冻结的本命", async () => {
  render(<LiuRenZeriWorkspace chart={{ params: { zone: "+08:00", latitude: 30, longitude: 120 } }} zone="+08:00" />);
  fireEvent.click(screen.getByRole("button", { name: "六壬择日参数" }));
  const settings = screen.getByRole("dialog", { name: "六壬择日参数" });
  expect(within(settings).getByTestId("birth-time-place")).not.toHaveTextContent("1990-05-18");
  fireEvent.click(within(settings).getByRole("button", { name: "六壬择日…" }));
  const search = await screen.findByRole("dialog", { name: "六壬择日·择时工作台" });
  fireEvent.click(within(search).getByRole("button", { name: "选用含本命的时刻" }));
  const updatedSettings = await screen.findByRole("dialog", { name: "六壬择日参数" });
  expect(within(updatedSettings).getByTestId("birth-time-place")).toHaveTextContent("1990-05-18 08:30:00");
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); viewportListeners.clear(); });

it("手机先显示课盘，参数、找局及判读保持同一时刻与状态", async () => {
  render(<LiuRenZeriWorkspace chart={{ params: { zone: "+08:00", latitude: 30, longitude: 120 } }} zone="+08:00" />);
  const board = screen.getByTestId("board");
  expect(board).toBeVisible();
  expect(screen.getByRole("region", { name: "六壬课盘，可横向滚动" })).toBeVisible();
  expect(screen.getByText("六壬设置")).not.toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "六壬择日参数" }));
  let settings = screen.getByRole("dialog", { name: "六壬择日参数" });
  chooseSelectValue("换将", "jieqi");
  fireEvent.click(within(settings).getByRole("button", { name: "六壬择日…" }));
  const search = await screen.findByRole("dialog", { name: "六壬择日·择时工作台" });
  expect(JSON.parse(within(search).getByTestId("search-options").textContent!)).toMatchObject({ yueMode: "jieqi" });
  fireEvent.click(within(search).getByRole("button", { name: "选用时刻" }));
  settings = await screen.findByRole("dialog", { name: "六壬择日参数" });
  expect(within(settings).getByTestId("time-place")).toHaveTextContent("2026-11-08 13:00:00");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  expect(board).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "六壬择日判读" }));
  let details = screen.getByRole("dialog", { name: "六壬择日判读" });
  fireEvent.click(within(details).getByRole("button", { name: "信息" }));
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "六壬择日判读" }));
  details = screen.getByRole("dialog", { name: "六壬择日判读" });
  expect(within(details).getByTestId("details-tab")).toHaveTextContent("meta");
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));

  act(() => { media.matches = false; viewportListeners.forEach((cb) => cb()); });
  expect(screen.getByTestId("board")).toBe(board);
  await waitFor(() => expect(screen.getByText("六壬设置")).toBeVisible());
  expect(screen.getByTestId("time-place")).toHaveTextContent("2026-11-08 13:00:00");
  expect(screen.getByTestId("details-tab")).toHaveTextContent("meta");
  expect(screen.getByLabelText("换将")).toHaveAttribute("data-value", "jieqi");
});
