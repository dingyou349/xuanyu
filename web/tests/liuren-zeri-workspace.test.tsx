import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ZeriBoard } from "../src/renderers/zeri/ZeriBoard";
import { archiveRepository } from "../src/archive/repository";
import { computeLiurengScanPan } from "../src/platform/zeri/liurengZeriScanV3132.js";

vi.mock("../src/components/time/TimePlaceControls", () => ({
  parseCoordinateDegrees: (v: unknown) => v === "" || v == null ? undefined : Number(v),
  TimePlaceControls: ({ value, onChange, label }: any) => label === "卜卦人出生" ? <div>出生资料</div> : <div>
    <output data-testid="liureng-time">{JSON.stringify(value)}</output>
    <button onClick={() => onChange({ ...value, time: "13:00:00" })}>调整课盘时间</button>
  </div>,
}));
vi.mock("../src/renderers/liuren/LiuRenSquareBoard", () => ({
  LiuRenSquareBoard: ({ computed }: any) => <output data-testid="liureng-board">{JSON.stringify(computed)}</output>,
}));
vi.mock("../src/renderers/liuren/LiuRenRightDeck", () => ({
  LiuRenRightDeck: ({ panels }: any) => <output data-testid="liureng-deck">{JSON.stringify(panels.engine)}</output>,
}));
vi.mock("../src/renderers/zeri/LiuRenZeriPanel", () => ({
  LiuRenZeriPanel: ({ initialScanOptions, onPickSearch }: any) => <div>
    <output data-testid="liureng-search-options">{JSON.stringify(initialScanOptions)}</output>
    <button onClick={() => onPickSearch({ moment: "2026-11-07 23:30:00", dateStr: "2026-11-07", timeStr: "23:30:00", zone: "+00:00", latitude: -33.9, longitude: 0, pos: "搜索地点" },
      { guirengType: 0, yueMode: "jieqi", yinyangSystem: "yinyang", after23NewDay: 0, lateZiHourUseNextDay: 0 })}>选择冻结结果</button>
  </div>,
}));

const host = { kind: "zeri", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, cityName: "测试地点" } };
const board = () => JSON.parse(screen.getByTestId("liureng-board").textContent!);
const time = () => JSON.parse(screen.getByTestId("liureng-time").textContent!);
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-11-07T02:00:00Z")); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("六壬择日工作台", () => {
  it("独立使用当前时刻，并以搜索冻结的时地与选项回盘，信息栏与主盘同课", async () => {
    render(<ZeriBoard chart={host} initialTab="liurengzeri" externalTabs />);
    await screen.findByTestId("liureng-time");
    expect(time()).toMatchObject({ date: "2026-11-07", time: "10:00:00" });
    expect(Number(time().latitude)).toBe(30);
    expect(Number(time().longitude)).toBe(120);
    fireEvent.click(screen.getByRole("button", { name: "六壬择日…" }));
    const dialog = await screen.findByRole("dialog", { name: "六壬择日·择时工作台" });
    expect(JSON.parse(within(dialog).getByTestId("liureng-search-options").textContent!)).toMatchObject({ guirengType: 2, yueMode: "zhongqi" });
    fireEvent.click(within(dialog).getByRole("button", { name: "选择冻结结果" }));
    expect(time()).toMatchObject({ date: "2026-11-07", time: "23:30:00", zone: "+00:00", latitude: -33.9, longitude: 0, cityName: "搜索地点" });
    const options = { guirengType: 0, yueMode: "jieqi", yinyangSystem: "yinyang", after23NewDay: 0, lateZiHourUseNextDay: 0 };
    const pan = computeLiurengScanPan({ zone: "+00:00", lat: -33.9, lon: 0, gpsLat: -33.9, gpsLon: 0, ad: 1 }, options, "2026-11-07", "23:30:00");
    expect(board().sanChuan).toEqual(pan.sanChuan);
    expect(board().layout).toEqual(pan.layout);
    const deck = JSON.parse(screen.getByTestId("liureng-deck").textContent!);
    expect(deck.sanChuan).toEqual(pan.sanChuan);
    expect(deck.layout).toEqual(pan.layout);
  });

  it("保存并恢复事件盘的时地与口径", async () => {
    const save = vi.spyOn(archiveRepository, "saveLocal").mockResolvedValue({} as any);
    const view = render(<ZeriBoard chart={host} initialTab="liurengzeri" externalTabs />);
    fireEvent.click(await screen.findByRole("button", { name: "调整课盘时间" }));
    fireEvent.click(screen.getByRole("button", { name: "存为事盘" }));
    const dialog = await screen.findByRole("dialog", { name: "存为事盘" });
    fireEvent.change(within(dialog).getByLabelText("事件名称"), { target: { value: "六壬事件" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "保存事盘" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    const [saved, metadata] = save.mock.calls[0];
    expect(saved.params).toMatchObject({ date: "2026-11-07", time: "13:00:00", options: { guirengType: 2 } });
    expect(metadata).toMatchObject({ recordType: "case", settings: { schema: "zeri-liureng-v1", module: "liurengzeri" } });
    view.unmount();
    render(<ZeriBoard chart={{ ...saved, recordType: "case", settings: metadata?.settings }} initialTab="liurengzeri" externalTabs />);
    await screen.findByTestId("liureng-time");
    expect(time()).toMatchObject({ date: "2026-11-07", time: "13:00:00", cityName: "测试地点" });
  });

  it("页面口径进入找局并保留到事件盘", async () => {
    const save = vi.spyOn(archiveRepository, "saveLocal").mockResolvedValue({} as any);
    render(<ZeriBoard chart={host} initialTab="liurengzeri" externalTabs />);
    fireEvent.click(await screen.findByLabelText("分昼夜"));
    const yinshen = await screen.findByRole("option", { name: "寅申分昼夜" });
    fireEvent.pointerDown(yinshen, { pointerType: "mouse" }); fireEvent.click(yinshen);
    fireEvent.click(screen.getByLabelText("涉害取舍"));
    const standard = await screen.findByRole("option", { name: "标准深浅两向" });
    fireEvent.pointerDown(standard, { pointerType: "mouse" }); fireEvent.click(standard);
    fireEvent.click(screen.getByRole("button", { name: "六壬择日…" }));
    const search = await screen.findByRole("dialog", { name: "六壬择日·择时工作台" });
    expect(JSON.parse(within(search).getByTestId("liureng-search-options").textContent!)).toMatchObject({ fenZhouYe: "yinshen", seHaiMethod: "standard" });
    fireEvent.click(within(search).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "存为事盘" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "存为事盘" })).getByRole("button", { name: "保存事盘" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect((save.mock.calls[0][0] as any).params.options).toMatchObject({ fenZhouYe: "yinshen", seHaiMethod: "standard" });
  });

  it("分昼夜与涉害口径用于实际起课", () => {
    const geo = { zone: "+08:00", lat: 30, lon: 120, gpsLat: 30, gpsLon: 120, ad: 1 };
    const maoYou = computeLiurengScanPan(geo, { guirengType: 0, fenZhouYe: "maoyou" }, "2026-11-07", "03:00:00");
    const yinShen = computeLiurengScanPan(geo, { guirengType: 0, fenZhouYe: "yinshen", seHaiMethod: "standard", seHaiBoundary: "both", shiRuKe: true }, "2026-11-07", "03:00:00");
    expect(maoYou.diurnal).toBe(false);
    expect(yinShen.diurnal).toBe(true);
    expect(yinShen.castOverride.seHaiOpts).toEqual({ method: "standard", boundary: "both", shiRuKe: true });
    expect(yinShen.layout).not.toEqual(maoYou.layout);
    const merged = computeLiurengScanPan(geo, { guirengType: 2, shiRuKe: false }, "2026-11-01", "00:00:00");
    const separate = computeLiurengScanPan(geo, { guirengType: 2, shiRuKe: true }, "2026-11-01", "00:00:00");
    expect(merged.sanChuan.name).toBe("重审课");
    expect(separate.sanChuan.name).toBe("始入课");
  });
});
