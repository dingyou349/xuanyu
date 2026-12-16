import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LiuRenZeriWorkspace } from "../src/renderers/zeri/LiuRenZeriWorkspace";
import { calculateChartNative } from "../src/platform/tauriBridge";
import { archiveRepository } from "../src/archive/repository";
import { chooseSelectValue } from "./helpers/select";

vi.mock("../src/components/time/TimePlaceControls", () => ({
  parseCoordinateDegrees: (v: unknown) => v === "" || v == null ? undefined : Number(v),
  TimePlaceControls: () => <div>时地编辑</div>,
}));
vi.mock("../src/renderers/jinkou/JinKouBirthSection", () => ({
  readJinKouBirth: (v: unknown) => typeof v === "string" && v ? JSON.parse(v) : null,
  JinKouBirthSection: ({ onConfirm }: any) => <div>
    <button onClick={() => onConfirm({ date: "1990-05-18", time: "08:30:00", zone: "+08:00", latitude: 30, longitude: 120, cityName: "甲地", gender: "male", after23NewDay: true, lateZiHourUseNextDay: true })}>确认甲出生资料</button>
    <button onClick={() => onConfirm({ date: "1992-05-18", time: "08:30:00", zone: "+08:00", latitude: 30, longitude: 120, cityName: "乙地", gender: "female", after23NewDay: true, lateZiHourUseNextDay: true })}>确认乙出生资料</button>
    <button onClick={() => onConfirm(null)}>清除出生资料</button>
  </div>,
}));
vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative: vi.fn(), isTauri: () => false }));
vi.mock("../src/renderers/zeri/LiuRenZeriPanel", () => ({ LiuRenZeriPanel: () => <div>找局</div> }));

const host = { params: { zone: "+08:00", latitude: 30, longitude: 120, cityName: "测试" } };
const request = vi.mocked(calculateChartNative);
const deferred = () => { let resolve!: (value: any) => void; const promise = new Promise<any>(done => { resolve = done; }); return { promise, resolve }; };
const birthResult = (year: string) => ({ result: { liureng: { fourColumns: { year: { ganzi: year } } } } });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-07T02:00:00Z"));
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); request.mockReset(); });

it("方圆盘与取象、占事类型联动，并将选项写入事盘", async () => {
  const save = vi.spyOn(archiveRepository, "saveLocal").mockResolvedValue({} as any);
  render(<LiuRenZeriWorkspace chart={host} zone="+08:00" />);
  chooseSelectValue("取象", "1");
  chooseSelectValue("盘式", "circle");
  const circle = screen.getByRole("group", { name: "六壬圆形盘" });
  const target = within(circle).getAllByRole("button")[0];
  const branch = target.getAttribute("aria-label")!.match(/天盘(.)/)![1];
  fireEvent.keyDown(target, { key: "Enter" });
  expect(screen.getByRole("tab", { name: "取象" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("tabpanel")).toHaveTextContent(branch);
  chooseSelectValue("占事类型", "hunyin");
  expect(screen.getByLabelText("占事类型")).toHaveAttribute("data-value", "hunyin");
  chooseSelectValue("盘式", "square");
  const square = screen.getByRole("region", { name: "大六壬天地盘十二宫方阵" });
  const squareTarget = within(square).getAllByRole("button")[0];
  const squareBranch = squareTarget.getAttribute("aria-label")!.match(/天盘(.)/)![1];
  fireEvent.keyDown(squareTarget, { key: "Enter" });
  expect(screen.getByRole("tabpanel")).toHaveTextContent(squareBranch);
  fireEvent.click(screen.getByRole("button", { name: "存为事盘" }));
  fireEvent.click(within(screen.getByRole("dialog", { name: "存为事盘" })).getByRole("button", { name: "保存事盘" }));
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect((save.mock.calls[0][0] as any).params.options).toMatchObject({ liurengStyle: "square", xiangOn: true, zhanCategory: "hunyin" });
});

it("出生资料以最新确认结果计算本命与行年，并可清除", async () => {
  const first = deferred(), second = deferred();
  request.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  render(<LiuRenZeriWorkspace chart={host} zone="+08:00" />);
  fireEvent.click(screen.getByRole("button", { name: "确认甲出生资料" }));
  fireEvent.click(screen.getByRole("button", { name: "确认乙出生资料" }));
  expect(request).toHaveBeenCalledTimes(2);
  await act(async () => { second.resolve(birthResult("壬申")); await second.promise; });
  fireEvent.click(screen.getByRole("tab", { name: "信息" }));
  let info = screen.getByRole("tabpanel", { name: "信息" });
  expect(info).toHaveTextContent("本命申");
  expect(info).not.toHaveTextContent("本命午");
  await act(async () => { first.resolve(birthResult("庚午")); await first.promise; });
  info = screen.getByRole("tabpanel", { name: "信息" });
  expect(info).toHaveTextContent("本命申");
  fireEvent.click(screen.getByRole("button", { name: "清除出生资料" }));
  expect(screen.getByRole("tabpanel", { name: "信息" })).not.toHaveTextContent("本命申");
});
