import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ZeriBoard } from "../src/renderers/zeri/ZeriBoard";
import { archiveRepository } from "../src/archive/repository";
import { validateCalculation } from "../src/archive/types";
import { computeSanshiScanPan, explainSanshiAt, sanshiKeyMaskOf, scanSanshi } from "../src/platform/zeri/sanshiZeriScanV3132.js";
import { scanSanshi as scanAllFamilies } from "../src/platform/zeri/sanshiZeriScanEngine.js";
import * as qimenScan from "../src/platform/zeri/qimenScanEngine.js";
import * as taiyiScan from "../src/platform/zeri/taiyiZeriScanEngine.js";

vi.mock("../src/renderers/sanshi/SanShiUnitedPanel", () => ({
  SanShiUnitedPanel: ({ chart, sidebarExtra, onOptionsChange, onWorkspaceChange, onSnapshotChange }: any) => {
    useEffect(() => {
      onOptionsChange(chart, { guireng: 2, yueJiangMethod: "zhongqi", ...chart.params.options });
      onSnapshotChange(chart, `三式结果 ${chart.params.date} ${chart.params.time}`);
    }, [chart, onOptionsChange, onSnapshotChange]);
    return <div>{sidebarExtra}<output data-testid="sanshi-chart">{JSON.stringify(chart)}</output>
      <button onClick={() => onWorkspaceChange(chart, { time: "13:00:00" })}>调整时间</button></div>;
  },
}));
vi.mock("../src/renderers/zeri/SanshiZeriPanel", () => ({
  SanshiZeriPanel: ({ initialScanOptions, onPickSearch }: any) => <div>
    <output data-testid="sanshi-search-options">{JSON.stringify(initialScanOptions)}</output>
    <button onClick={() => onPickSearch({ moment: "2026-11-07 23:30:00", dateStr: "2026-11-07", timeStr: "23:30:00", zone: "+00:00", latitude: -33.9, longitude: 0, pos: "搜索地点" },
      { guirengType: 0, yueMode: "jieqi", timeAlg: 1, fenZhouYe: "yinshen", seHaiMethod: "standard", after23NewDay: 0 })}>选择冻结结果</button>
  </div>,
}));

const host = { kind: "zeri", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, cityName: "测试地点" } };
const cast = () => JSON.parse(screen.getByTestId("sanshi-chart").textContent!);
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-11-07T02:00:00Z")); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("三式择日工作台", () => {
  it("用当前时刻起盘并以冻结的时地和口径回盘", async () => {
    render(<ZeriBoard chart={host} initialTab="sanshizeri" externalTabs />);
    await screen.findByTestId("sanshi-chart");
    expect(cast().params).toMatchObject({ date: "2026-11-07", time: "10:00:00", latitude: 30, longitude: 120,
      options: { taiyiStyle: 3, taiyiTimeBasis: "direct", gameTheory: 0 } });
    fireEvent.click(screen.getByRole("button", { name: "三式择日…" }));
    const search = await screen.findByRole("dialog", { name: "三式择日·择时工作台" });
    expect(JSON.parse(within(search).getByTestId("sanshi-search-options").textContent!)).toMatchObject({ guirengType: 2, yueMode: "zhongqi" });
    fireEvent.click(within(search).getByRole("button", { name: "选择冻结结果" }));
    expect(cast().params).toMatchObject({ date: "2026-11-07", time: "23:30:00", zone: "+00:00", latitude: -33.9, longitude: 0,
      cityName: "搜索地点", options: { guireng: 0, yueJiangMethod: "jieqi", timeAlg: 1, fenZhouYe: "yinshen", seHaiMethod: "standard", after23NewDay: 0 } });
  });

  it("保存并重新打开所选时地和参数", async () => {
    const save = vi.spyOn(archiveRepository, "saveLocal").mockResolvedValue({} as any);
    const view = render(<ZeriBoard chart={host} initialTab="sanshizeri" externalTabs />);
    fireEvent.click(await screen.findByRole("button", { name: "三式择日…" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "三式择日·择时工作台" })).getByRole("button", { name: "选择冻结结果" }));
    fireEvent.click(screen.getByRole("button", { name: "存为事盘" }));
    const dialog = await screen.findByRole("dialog", { name: "存为事盘" });
    fireEvent.click(within(dialog).getByRole("button", { name: "保存事盘" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    const [saved, metadata] = save.mock.calls[0];
    expect(saved.params).toMatchObject({ time: "23:30:00", zone: "+00:00", options: { guireng: 0, yueJiangMethod: "jieqi" } });
    expect(saved.result).toMatchObject({ snapshot: expect.stringContaining("23:30:00") });
    expect(metadata).toMatchObject({ recordType: "case", settings: { schema: "zeri-sanshi-v1", module: "sanshizeri" } });
    expect(() => validateCalculation(saved)).not.toThrow();
    view.unmount();
    render(<ZeriBoard chart={{ ...saved, recordType: "case", settings: metadata?.settings }} initialTab="sanshizeri" externalTabs />);
    await screen.findByTestId("sanshi-chart");
    expect(cast().params).toMatchObject({ time: "23:30:00", zone: "+00:00", options: { guireng: 0, yueJiangMethod: "jieqi" } });
  });

  it("三式找局只排条件树所需的术式，区间与逐家全排相同", async () => {
    const geoParams = { zone: "+08:00", gpsLat: 31.23, gpsLon: 121.47, lat: "31n13", lon: "121e28", ad: 1 };
    const options = {};
    const cfg = { startDate: "2027-01-05", endDate: "2027-01-05", startTime: "10:10", endTime: "10:20" };
    const tree = { type: "not", conditions: [{ type: "lr_ke_name", params: { values: ["元首课"] } }] };
    const full = await scanAllFamilies({ cfg, geoParams, tree, options });
    const qimen = vi.spyOn(qimenScan, "computeQimenScanPan");
    const taiyi = vi.spyOn(taiyiScan, "computeTaiyiScanPan");
    const seeds = vi.spyOn(qimenScan, "buildQimenScanSeeds");
    expect(sanshiKeyMaskOf(tree).fams).toEqual({ lr: true, qm: false, ty: false });
    const result = await scanSanshi({ cfg, geoParams, tree, options });
    expect(result.intervals).toEqual(full.intervals);
    expect(qimen).not.toHaveBeenCalled();
    expect(taiyi).not.toHaveBeenCalled();
    expect(seeds).not.toHaveBeenCalled();

    explainSanshiAt({ geoParams, options, tree, t: "2027-01-05 10:10:00" });
    expect(qimen).toHaveBeenCalledOnce();
    expect(taiyi).toHaveBeenCalledOnce();
  });

  it("空条件和未知前缀沿用全排", () => {
    for (const conditions of [[], [{ type: "unknown_source" }]]) {
      expect(sanshiKeyMaskOf({ type: "all", conditions }).fams).toEqual({ lr: true, qm: true, ty: true });
    }
  });

  it("找局的六壬分昼夜和涉害选项参与实际起课", () => {
    const geo = { zone: "+08:00", lat: 30, lon: 120, gpsLat: 30, gpsLon: 120, ad: 1 };
    const ctx = { seeds: qimenScan.buildQimenScanSeeds(2026, 2026, "+08:00"), natal: null };
    const mao = computeSanshiScanPan(ctx, geo, { guirengType: 0, fenZhouYe: "maoyou" }, "2026-11-07", "03:00:00");
    const yin = computeSanshiScanPan(ctx, geo, { guirengType: 0, fenZhouYe: "yinshen", seHaiMethod: "standard", seHaiBoundary: "both", shiRuKe: true }, "2026-11-07", "03:00:00");
    expect(mao.liureng.diurnal).toBe(false);
    expect(yin.liureng.diurnal).toBe(true);
    expect(yin.liureng.castOverride.seHaiOpts).toEqual({ method: "standard", boundary: "both", shiRuKe: true });
  });
});
