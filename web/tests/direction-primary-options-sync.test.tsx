import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AstroPrimaryDirectionTable } from "../src/direction/AstroPrimaryDirectionTable";
import { PrimaryDirChartPanel, PrimaryDirSpherePanel } from "../src/direction/AstroPrimarySkyOriginalPanels";
import { PrimaryDateChartPanel } from "../src/direction/AstroPrimaryDateChartPanel";
import { SUPPORTED_PD_TIME_KEYS, PD_TIME_KEY_LABELS, pdPresetOf } from "../src/direction/directionConstants";
import { getPdTimeKeyLabel, pdPairParamsFor } from "../src/ai/original/astro/primaryDirectionSync";
import { buildPrimaryDirectSnapshotText } from "../src/ai/original/astro/primaryDirectSnapshot";
import { readOriginalPdSettings } from "../src/direction/pdOriginalSettings";
import { writePdSession } from "../src/direction/pdSettingsSession";
import { projectionChoices } from "../src/direction/pdProjectionChoices";
import { primarySourceText, primaryStarFilterOptions } from "../src/direction/pdOriginalTable";
import { primaryEventPdOptions } from "../src/direction/primaryEventSelection";
import { supportsPdAspectSide } from "../src/direction/pdAspectSide";
import { supportsPdPointOptions } from "../src/direction/pdPointOptions";
import { supportsPdTradConverse } from "../src/direction/pdTradConverse";
import type { PdEventRow } from "../src/direction/primaryDirectionEngine";
import { chooseOpenValue, chooseSelectElementValue } from "./helpers/select";

const mock = vi.hoisted(() => ({ rpc: vi.fn(), snapshot: vi.fn(), chartSnapshot: vi.fn() }));
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative: mock.rpc }));
vi.mock("../src/ai/original/astro/primaryDirectPersist", () => ({ savePrimaryDirectSnapshotFor: mock.snapshot }));
vi.mock("../src/ai/original/astro/primaryDirChartPersist", () => ({ savePrimaryDirChartSnapshotFor: mock.chartSnapshot }));
vi.mock("../src/direction/AstroOriginalPrimaryEvent3DSphere", () => ({ AstroOriginalPrimaryEvent3DSphere: () => null }));
vi.mock("../src/direction/AstroReturnComparisonWheel", () => ({ AstroReturnComparisonWheel: () => <div>主限双盘</div> }));
vi.mock("../src/direction/ReturnMobilePositions", () => ({ ReturnMobilePositions: () => null }));

const PARAMS = { date: "1990/01/01", time: "02:15:00", zone: "+08:00", lat: "30n00", lon: "120e00" };
const HOUSES = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 }));
const CHART = { params: PARAMS, result: { chart: { objects: [{ id: "Sun", lon: 15 }] } } };
const DATE_CHART = { params: PARAMS, result: { chart: { objects: [{ id: "Sun", lon: 15 }], houses: HOUSES } } };
const ROWS_Z = { pd: [[8.5, "D_Saturn_90", "N_Sun_0", "Z", "1998-07-01 12:00:00"]] };
const ROWS_M = { pd: [[8.5, "D_Saturn_90", "N_Sun_0", "M", "1998-07-01 12:00:00"]] };
const DERIVED_DATE = { arc: 8.5, date: "1998-07-01 12:00:00", chart: { objects: [{ id: "Sun", lon: 20 }], houses: HOUSES } };

const openMoreParams = () => { const btn = screen.getByRole("button", { name: "更多参数" }); if (btn.getAttribute("aria-expanded") !== "true") fireEvent.click(btn); };
const openExt = () => { fireEvent.click(screen.getByRole("button", { name: /^扩展/ })); return screen.getByRole("dialog", { name: "主限应星与迫星扩展" }); };
const applyExt = (panel: HTMLElement) => fireEvent.click(within(panel).getByRole("button", { name: "应用并重新计算" }));
const expectRpc = (method: string, params: Record<string, unknown>, last = true) =>
  waitFor(() => expect(mock.rpc)[last ? "toHaveBeenLastCalledWith" : "toHaveBeenCalledWith"]("astro_predictive_native", expect.objectContaining({ method, params: expect.objectContaining(params) })));
const expectSnap = (params: Record<string, unknown>) =>
  waitFor(() => expect(mock.snapshot).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining(params) })));
const expectChartSnap = (pdOptions: Record<string, unknown>) =>
  waitFor(() => expect(mock.chartSnapshot).toHaveBeenCalledWith(expect.objectContaining({ pdOptions: expect.objectContaining(pdOptions) })));
const expectSphere = (view: ReturnType<typeof render>, params: Record<string, unknown>) => {
  view.unmount();
  render(<PrimaryDirSpherePanel chart={CHART} />);
  return expectRpc("pd_sky_geometry", params, false);
};
const expectFullSync = async (view: ReturnType<typeof render>, params: Record<string, unknown>, snap = true) => {
  await expectRpc("primary_direction", params);
  if (snap) await expectSnap(params);
  await expectSphere(view, params);
};
const clickChecks = (panel: HTMLElement, names: string[]) => {
  for (const name of names) {
    const el = within(panel).getByRole("checkbox", { name });
    expect(el).not.toHaveAttribute("aria-disabled", "true");
    fireEvent.click(el);
  }
};
const expectDisabledChecks = (panel: HTMLElement, names: string[]) => {
  for (const name of names) expect(within(panel).getByRole("checkbox", { name })).toHaveAttribute("aria-disabled", "true");
};
const mockDateRpc = (rows: any = ROWS_Z) =>
  mock.rpc.mockImplementation(async (_endpoint, args) => (args.method === "primary_direction" ? rows : DERIVED_DATE));
const mockSkyRpc = (rows: any = ROWS_Z) =>
  mock.rpc.mockImplementation(async (_endpoint, args) => (args.method === "primary_direction" ? rows : { frame: {}, points: {}, circles: {}, rows: [] }));

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); vi.clearAllMocks(); mockSkyRpc(); });

describe("direction-primary-along-v313", () => {
  const rows = { pd: [[-8.5, "D_Saturn_90", "N_Sun_0", "Z", "1998-07-01 12:00:00"]] };
  const options = { pdProjection: "in_zodiaco_lon", pdTradConverse: 0, pdAspectSide: 1, pdIgnoreSigLat: 0, pdIgnorePromLat: 0, pdLunarParallax: 1, pdTruePosition: 1 };
  beforeEach(() => { mockSkyRpc(rows); });

  it("允许选择逆向、相位侧和取点，并同步年表、事件、会话、天球与 AI", async () => {
    const view = render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    chooseSelectElementValue(screen.getByRole("combobox", { name: "主限弧算法" }), "in_zodiaco_lon");
    const panel = openExt();
    clickChecks(panel, ["传统逆向"]);
    const side = within(panel).getByRole("combobox", { name: "相位侧" });
    expect(side).toBeEnabled(); chooseSelectElementValue(side, "1");
    expectDisabledChecks(panel, ["忽略应星黄纬", "忽略迫星黄纬"]);
    clickChecks(panel, ["月亮视差", "真位置"]);
    applyExt(panel);
    await expectRpc("primary_direction", options);
    await expectSnap(options);
    expect(readOriginalPdSettings(CHART, {})).toMatchObject({
      pdProjection: "in_zodiaco_lon", pdTradConverse: false, pdAspectSide: 1,
      pdPointOptions: { pdIgnoreSigLat: false, pdIgnorePromLat: false, pdLunarParallax: true, pdTruePosition: true },
    });
    await expectSphere(view, options);
  });

  it("切换投影后已开启的忽略黄纬可关闭，关闭后不可再开启", async () => {
    render(<AstroPrimaryDirectionTable chart={{ ...CHART, params: { ...PARAMS, pdIgnoreSigLat: 1, pdIgnorePromLat: 1 } }} />);
    await screen.findByRole("button", { name: "已同步" });
    chooseSelectElementValue(screen.getByRole("combobox", { name: "主限弧算法" }), "in_zodiaco_lon");
    const panel = openExt();
    for (const label of ["忽略应星黄纬", "忽略迫星黄纬"]) {
      const input = within(panel).getByRole("checkbox", { name: label });
      expect(input).toBeChecked(); expect(input).not.toHaveAttribute("aria-disabled", "true"); fireEvent.click(input);
      expect(input).not.toBeChecked(); expect(input).toHaveAttribute("aria-disabled", "true");
    }
  });

  it("日期法盘切到 Along Ecliptic 后重算年表时继续传入所选设置", async () => {
    mockDateRpc(rows);
    render(<PrimaryDateChartPanel chart={{ ...CHART, params: { ...PARAMS, ...options }, result: { chart: { objects: [{ id: "Sun", lon: 15 }], houses: HOUSES } } }} />);
    await expectRpc("primary_direction", options, false);
  });
});

describe("direction-primary-aspect-latitude-v313", () => {
  it("提供五档，按选择解锁忽略迫星黄纬并同步年表、事件、天球和 AI", async () => {
    const view = render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    const panel = openExt();
    fireEvent.click(within(panel).getByRole("combobox", { name: "相位点黄纬" }));
    for (const label of ["在黄道上", "合冲带黄纬", "余弦递减", "线性递减", "按宫位"]) expect(screen.getByRole("option", { name: label })).toBeInTheDocument();
    const ignore = within(panel).getByRole("checkbox", { name: "忽略迫星黄纬" });
    expect(ignore).toHaveAttribute("aria-disabled", "true"); chooseOpenValue("2"); expect(ignore).not.toHaveAttribute("aria-disabled", "true");
    applyExt(panel);
    await expectRpc("primary_direction", { pdPromAspectLat: 2 });
    expect(readOriginalPdSettings(CHART, {})).toMatchObject({ pdPromAspectLat: 2, pdPreset: "custom" });
    await expectSnap({ pdPromAspectLat: 2 });
    expect(buildPrimaryDirectSnapshotText({ params: { pdPromAspectLat: 2 }, predictives: { primaryDirection: ROWS_Z.pd } })).toContain("相位点黄纬：余弦递减");
    await expectSphere(view, { pdPromAspectLat: 2 });
  });

  it("不支持的方向按默认计算并保留选择，切回后恢复", async () => {
    render(<AstroPrimaryDirectionTable chart={{ ...CHART, params: { ...PARAMS, pdPromAspectLat: 4 } }} />);
    await screen.findByRole("button", { name: "已同步" });
    openMoreParams();
    const direction = screen.getByRole("combobox", { name: "主限方向" });
    chooseSelectElementValue(direction, "2");
    const panel = openExt();
    expect(within(panel).getByRole("combobox", { name: "相位点黄纬" })).toHaveAttribute("data-value", "4");
    applyExt(panel);
    await expectRpc("primary_direction", { pdtype: 2, pdPromAspectLat: 0 });
    chooseSelectElementValue(direction, "0");
    expect(within(openExt()).getByRole("combobox", { name: "相位点黄纬" })).toHaveAttribute("data-value", "4");
  });

  it("日期法盘取首条事件与重算年表沿用该档，流派预设可恢复默认档", async () => {
    mockDateRpc(); writePdSession(PARAMS, { pdPromAspectLat: 3 });
    const view = render(<PrimaryDateChartPanel chart={DATE_CHART} />);
    await expectRpc("primary_direction", { pdPromAspectLat: 3 }, false);
    view.unmount(); render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    const preset = screen.getByRole("combobox", { name: "主限流派" });
    expect(preset).toHaveAttribute("data-value", "custom"); chooseSelectElementValue(preset, "horosa");
    expect(within(openExt()).getByRole("combobox", { name: "相位点黄纬" })).toHaveAttribute("data-value", "0");
  });
});

describe("direction-primary-aspect-side-v313", () => {
  it("恢复合法数值和字符串，忽略无效的存档值", () => {
    expect(readOriginalPdSettings({ ...CHART, params: { ...PARAMS, pdAspectSide: "2" } }, {}).pdAspectSide).toBe(2);
    expect(readOriginalPdSettings({ ...CHART, params: { ...PARAMS, pdAspectSide: 7 } }, {}).pdAspectSide).toBe(0);
  });

  it("选择右旋后同步计算、会话、事件、天球和 AI", async () => {
    const view = render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    const panel = openExt();
    const side = within(panel).getByRole("combobox", { name: "相位侧" });
    chooseSelectElementValue(side, "1"); expect(side).toHaveAttribute("data-value", "1");
    applyExt(panel);
    await expectRpc("primary_direction", { pdAspectSide: 1 });
    await waitFor(() => expect(readOriginalPdSettings(CHART, {}).pdAspectSide).toBe(1));
    await expectSnap({ pdAspectSide: 1 });
    expect(primaryEventPdOptions({ pdAspectSide: 1 })).toEqual({ pdAspectSide: 1 });
    expect(buildPrimaryDirectSnapshotText({ params: { pdAspectSide: 1 }, predictives: { primaryDirection: ROWS_Z.pd } })).toContain("相位侧：只出右旋");
    await expectSphere(view, { pdAspectSide: 1 });
  });

  it("界限向运禁用相位侧，返回相位主限后保留选择", async () => {
    render(<AstroPrimaryDirectionTable chart={{ ...CHART, params: { ...PARAMS, pdAspectSide: 2 } }} />);
    await screen.findByRole("button", { name: "已同步" });
    openMoreParams();
    const direction = screen.getByRole("combobox", { name: "主限方向" });
    chooseSelectElementValue(direction, "2");
    const panel = openExt();
    const side = within(panel).getByRole("combobox", { name: "相位侧" });
    expect(side).toBeDisabled(); expect(side).toHaveAttribute("data-value", "0");
    expect(within(panel).getByText(/此算法暂不支持相位侧/)).toBeInTheDocument();
    applyExt(panel);
    await expectRpc("primary_direction", { pdtype: 2, pdAspectSide: 0 });
    chooseSelectElementValue(direction, "0");
    expect(within(openExt()).getByRole("combobox", { name: "相位侧" })).toHaveAttribute("data-value", "2");
  });
});

describe("direction-primary-custom-key-sync-v313", () => {
  it("主限表未指定自定义速率进入法盘时显示默认一度并保持同步", async () => {
    const objects = [{ id: "Asc", lon: 10 }, { id: "Sun", lon: 90 }];
    const chart = { params: { date: "1990/01/01", time: "12:00:00", zone: "+08:00", lat: "30n00", lon: "120e00" }, chart: { objects, houses: HOUSES }, predictives: { primaryDirection: [] } };
    mock.rpc.mockReset().mockResolvedValue({ arc: 10, date: "1990-01-02 12:00:00", chart: { objects, houses: HOUSES } });
    writePdSession(chart.params, { ...readOriginalPdSettings(chart, {}, false), pdTimeKey: "User", pdTimeKeyCustom: null }, 1);
    expect(readOriginalPdSettings(chart, {}).pdTimeKeyCustom).toBeNull();
    render(<PrimaryDirChartPanel chart={chart} />);
    expect((await screen.findByLabelText("自定义每年度数") as HTMLInputElement).value).toBe("1.00");
    expect(await screen.findByRole("button", { name: "已同步" })).toBeDisabled();
    await expectRpc("primary_directed_chart", { pdTimeKey: "User", pdTimeKeyCustom: 1 }, false);
  });
});

describe("direction-primary-edmund-v313", () => {
  const options = { pdProjection: "in_zodiaco_abs", pdGeometry: "classic", pdAspectSide: 2, pdIgnoreSigLat: 1, pdIgnorePromLat: 0, pdLunarParallax: 1, pdTruePosition: 1 };

  it("显示改进与经典选项，并将经典、相位侧和取点传递到年表、事件、天球和 AI", async () => {
    const view = render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    fireEvent.click(screen.getByRole("combobox", { name: "主限弧算法" }));
    expect(screen.getByRole("option", { name: "琼斯法（Edmund Jones）（改进）" })).toBeInTheDocument();
    chooseOpenValue("in_zodiaco_abs|classic");
    const panel = openExt();
    expectDisabledChecks(panel, ["传统逆向", "忽略迫星黄纬"]);
    chooseSelectElementValue(within(panel).getByRole("combobox", { name: "相位侧" }), "2");
    clickChecks(panel, ["忽略应星黄纬", "月亮视差", "真位置"]);
    applyExt(panel);
    await expectFullSync(view, options);
  });

  it("从其他投影带入的非传统逆向可恢复默认，恢复后锁定", async () => {
    render(<AstroPrimaryDirectionTable chart={{ ...CHART, params: { ...PARAMS, pdTradConverse: 0 } }} />);
    await screen.findByRole("button", { name: "已同步" });
    chooseSelectElementValue(screen.getByRole("combobox", { name: "主限弧算法" }), "in_zodiaco_abs");
    const input = within(openExt()).getByRole("checkbox", { name: "传统逆向" });
    expect(input).not.toBeChecked(); expect(input).not.toHaveAttribute("aria-disabled", "true"); fireEvent.click(input);
    expect(input).toBeChecked(); expect(input).toHaveAttribute("aria-disabled", "true");
  });

  it("日期法盘重算年表时继续传入经典及所选设置", async () => {
    mockDateRpc();
    render(<PrimaryDateChartPanel chart={{ ...CHART, params: { ...PARAMS, ...options }, result: { chart: { objects: [{ id: "Sun", lon: 15 }], houses: HOUSES } } }} />);
    await expectRpc("primary_direction", options, false);
  });
});

describe("direction-primary-field-plane-v313", () => {
  it("场平面与选项同步至年表、事件和天球", async () => {
    const view = render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    openMoreParams();
    chooseSelectElementValue(screen.getByRole("combobox", { name: "主限方向" }), "4");
    fireEvent.click(screen.getByRole("combobox", { name: "主限弧算法" }));
    expect(screen.getByRole("option", { name: "Ptolemy（半弧）（经典）" })).toBeInTheDocument();
    chooseOpenValue("ptolemy|classic");
    const panel = openExt();
    expect(within(panel).getByLabelText("相位点黄纬")).toBeDisabled();
    expectDisabledChecks(panel, ["忽略迫星黄纬"]);
    fireEvent.click(within(panel).getByRole("checkbox", { name: "真位置" }));
    expectDisabledChecks(panel, ["传统逆向"]);
    chooseSelectElementValue(within(panel).getByLabelText("相位侧"), "2");
    applyExt(panel);
    await expectFullSync(view, { pdProjection: "ptolemy", pdtype: 4, pdGeometry: "classic", pdPromAspectLat: 0, pdIgnorePromLat: 0, pdTruePosition: 1, pdTradConverse: 1, pdAspectSide: 2 });
  });
});

describe("direction-primary-geometry-v313", () => {
  const mChart = { params: { ...PARAMS, pdtype: 1 }, result: CHART.result };
  const mRows = { pd: [[8.5, "N_Saturn_0", "N_Sun_0", "M", "1998-07-01 12:00:00"]] };
  beforeEach(() => { mock.rpc.mockResolvedValue(mRows); });

  it("世界平行的反宿命点使用参考端名称", () => { expect(primarySourceText("N_Antivertex_0")).toBe("反宿命点"); });

  it("主限表及筛选菜单使用参考端的宿命点名称", () => {
    expect(primarySourceText("N_Vertex_0")).toBe("宿命点");
    expect(primarySourceText("D_Vertex_90")).toBe("宿命点 的 □90 度右相位处");
    expect(primaryStarFilterOptions([{ promittorId: "N_Vertex_0", significatorId: "N_Sun_0" } as PdEventRow])).toContainEqual({ value: "Vertex", label: "宿命点" });
  });

  it("字符串形式的平行开关也能在 AI 快照中标明经典口径", () => {
    expect(buildPrimaryDirectSnapshotText({
      params: { pdtype: 1, pdProjection: "ptolemy", pdFrame: "meridian", pdGeometry: "classic", pdParallel: "true" },
      predictives: { primaryDirection: mRows.pd },
    })).toContain("弧算法（投影）：Ptolemy（半弧）（经典）");
  });

  it("桌面选择经典口径后，实际请求、同盘设置、事件和 AI 快照一致", async () => {
    render(<AstroPrimaryDirectionTable chart={mChart} />);
    await screen.findByRole("button", { name: "已同步" });
    expect([...document.querySelectorAll(".pd-tool-group")].find(e => e.querySelector("label")?.textContent?.trim() === "弧算法")).toBeTruthy();
    fireEvent.click(screen.getByRole("combobox", { name: "主限弧算法" }));
    expect(screen.getByRole("option", { name: "Ptolemy（半弧）（经典）" })).toBeInTheDocument();
    chooseOpenValue("ptolemy|classic");
    const recalc = screen.getByRole("button", { name: "重新计算" });
    expect(recalc).toBeEnabled(); fireEvent.click(recalc);
    await expectRpc("primary_direction", { pdtype: 1, pdProjection: "ptolemy", pdGeometry: "classic" });
    await waitFor(() => expect(readOriginalPdSettings(mChart, {})).toMatchObject({ pdGeometry: "classic" }));
    await expectSnap({ pdGeometry: "classic" });
    expect(primaryEventPdOptions({ pdGeometry: "classic" })).toEqual({ pdGeometry: "classic" });
    expect(buildPrimaryDirectSnapshotText({ params: { pdtype: 1, pdProjection: "ptolemy", pdFrame: "alcabitius", pdGeometry: "classic" }, predictives: { primaryDirection: mRows.pd } })).toContain("弧算法（投影）：Ptolemy（半弧）（经典）");
  });

  it("手机抽屉可以选择并应用经典口径", async () => {
    render(<AstroPrimaryDirectionTable chart={mChart} />);
    await screen.findByRole("button", { name: "已同步" });
    fireEvent.click(within(document.querySelector(".mobile-pd-compact-ribbon") as HTMLElement).getByRole("button", { name: /参数/ }));
    const drawer = within(screen.getByRole("dialog", { name: "主限法运算参数配置" }));
    expect([...document.querySelectorAll(".drawer-item")].find(e => e.querySelector("label")?.textContent?.trim() === "弧算法")).toBeTruthy();
    chooseSelectElementValue(drawer.getByRole("combobox", { name: "手机主限弧算法" }), "ptolemy|classic");
    expect(within(document.querySelector(".mobile-pd-compact-ribbon") as HTMLElement).getByText(/Ptolemy（半弧）（经典）/)).toBeInTheDocument();
    fireEvent.click(drawer.getByRole("button", { name: "确定并计算" }));
    await expectRpc("primary_direction", { pdtype: 1, pdGeometry: "classic" });
  });
});

describe("direction-primary-mundane-baseline-v313", () => {
  beforeEach(() => { mockSkyRpc(ROWS_M); });

  it.each(["release", "bounds"])("%s 框架仍可按原版编辑并保存取点与方向选项", async framework => {
    render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    chooseSelectElementValue(screen.getByLabelText("主限计算框架"), framework);
    const panel = openExt();
    const side = within(panel).getByLabelText("相位侧"); expect(side).toBeEnabled(); chooseSelectElementValue(side, "1");
    const latitude = within(panel).getByLabelText("相位点黄纬"); expect(latitude).toBeEnabled(); chooseSelectElementValue(latitude, "2");
    clickChecks(panel, ["传统逆向", "忽略应星黄纬", "忽略迫星黄纬", "月亮视差", "真位置"]);
    applyExt(panel);
    const options = { pdFramework: framework, pdAspectSide: 1, pdTradConverse: 0, pdPromAspectLat: 2, pdIgnoreSigLat: 1, pdIgnorePromLat: 1, pdLunarParallax: 1, pdTruePosition: 1 };
    await expectRpc("primary_direction", options);
    await expectSnap(options);
    chooseSelectElementValue(screen.getByLabelText("主限计算框架"), "aspect");
    const reopened = openExt();
    expect(within(reopened).getByLabelText("相位侧")).toHaveAttribute("data-value", "1");
    expect(within(reopened).getByRole("checkbox", { name: "真位置" })).toBeChecked();
  });

  it("Horosa 原方法按已计算的算法显示赤经和原版度分，未应用的切换不改旧表", async () => {
    mockSkyRpc({ pd: [[-0.5411, "D_Saturn_90", "N_Sun_0", "M", "1990-07-17 13:06:30"], [12.9999, "S_Moon_60", "N_Sun_0", "M", "2003-01-01 12:00:00"]] });
    render(<AstroPrimaryDirectionTable chart={{ ...CHART, params: { ...PARAMS, pdtype: 1, pdProjection: "horosa_legacy" } }} />);
    await screen.findByRole("button", { name: "已同步" });
    const table = screen.getByRole("region", { name: "主限推运数据表格" });
    expect(within(table).getByText("赤经")).toBeInTheDocument(); expect(within(table).getByText("0度32分")).toBeInTheDocument(); expect(within(table).getByText("13度0分")).toBeInTheDocument();
    chooseSelectElementValue(screen.getByRole("combobox", { name: "主限弧算法" }), "ra_direct");
    expect(within(table).getByText("赤经")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "重新计算" }));
    await screen.findByRole("button", { name: "已同步" });
    expect(within(table).getByText("Arc")).toBeInTheDocument(); expect(within(table).getByText("-0度32分")).toBeInTheDocument();
  });

  it.each(["placidus", "regiomontanus", "campanus", "topocentric", "morinus", "koch", "wholesign"])("Ptolemy + %s 定局支持已验证的方向及取点选项", frame => {
    for (const supports of [supportsPdPointOptions, supportsPdAspectSide, supportsPdTradConverse]) expect(supports(1, "aspect", "ptolemy", frame)).toBe(true);
  });

  it.each(["zodiacal", "ra_direct"])("%s 黄道向运保留原版禁用状态和先前设置", async projection => {
    const view = render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    const selector = screen.getByRole("combobox", { name: "主限弧算法" });
    chooseSelectElementValue(selector, projection);
    let panel = openExt();
    expectDisabledChecks(panel, ["忽略应星黄纬", "忽略迫星黄纬"]);
    expect(within(panel).getByLabelText("相位点黄纬")).toBeDisabled();
    for (const name of ["月亮视差", "真位置", "传统逆向"]) expect(within(panel).getByRole("checkbox", { name })).toBeEnabled();
    applyExt(panel);
    chooseSelectElementValue(selector, "ptolemy");
    panel = openExt();
    chooseSelectElementValue(within(panel).getByLabelText("相位点黄纬"), "3");
    clickChecks(panel, ["忽略应星黄纬", "忽略迫星黄纬", "月亮视差", "真位置", "传统逆向"]);
    const side = within(panel).getByLabelText("相位侧"); expect(side).toBeEnabled(); chooseSelectElementValue(side, "2");
    applyExt(panel);
    chooseSelectElementValue(selector, projection);
    panel = openExt();
    for (const name of ["忽略应星黄纬", "忽略迫星黄纬"]) expect(within(panel).getByRole("checkbox", { name })).toBeChecked();
    expect(within(panel).getByLabelText("相位点黄纬")).toHaveAttribute("data-value", "3");
    applyExt(panel);
    await expectFullSync(view, { pdProjection: projection, pdtype: 0, pdIgnoreSigLat: 1, pdIgnorePromLat: 1, pdLunarParallax: 1, pdTruePosition: 1, pdTradConverse: 0, pdAspectSide: 2, pdPromAspectLat: 3 });
  });

  it("Horosa 原方法允许选择相位侧，并保留之前的取点设置", async () => {
    const view = render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    const selector = screen.getByRole("combobox", { name: "主限弧算法" });
    chooseSelectElementValue(selector, "horosa_legacy");
    let panel = openExt();
    const side = within(panel).getByLabelText("相位侧"); expect(side).toBeEnabled(); chooseSelectElementValue(side, "1");
    expectDisabledChecks(panel, ["传统逆向", "忽略应星黄纬", "忽略迫星黄纬", "月亮视差", "真位置"]);
    expect(within(panel).getByLabelText("相位点黄纬")).toBeDisabled();
    applyExt(panel);
    await expectRpc("primary_direction", { pdProjection: "horosa_legacy", pdAspectSide: 1 });
    chooseSelectElementValue(selector, "ptolemy");
    panel = openExt();
    chooseSelectElementValue(within(panel).getByLabelText("相位点黄纬"), "2");
    for (const name of ["传统逆向", "忽略应星黄纬", "忽略迫星黄纬", "月亮视差", "真位置"]) fireEvent.click(within(panel).getByRole("checkbox", { name }));
    applyExt(panel);
    chooseSelectElementValue(selector, "horosa_legacy");
    panel = openExt();
    expect(within(panel).getByLabelText("相位侧")).toHaveAttribute("data-value", "1");
    expect(within(panel).getByRole("checkbox", { name: "传统逆向" })).not.toBeChecked();
    for (const name of ["忽略应星黄纬", "忽略迫星黄纬", "月亮视差", "真位置"]) expect(within(panel).getByRole("checkbox", { name })).toBeChecked();
    expect(within(panel).getByLabelText("相位点黄纬")).toHaveAttribute("data-value", "2");
    applyExt(panel);
    await expectFullSync(view, { pdProjection: "horosa_legacy", pdtype: 0, pdAspectSide: 1, pdTradConverse: 0, pdPromAspectLat: 2, pdIgnoreSigLat: 1, pdIgnorePromLat: 1, pdLunarParallax: 1, pdTruePosition: 1 }, false);
  });

  it.each([
    ["zodiacal", "纯黄道（斜升差）"], ["ra_direct", "赤经直推"], ["in_zodiaco_lon", "沿黄道推运（Along Ecliptic）"],
    ["in_zodiaco_abs", "琼斯法（Edmund Jones）"], ["placidus_under_pole", "Placidus under-pole（极下法）"], ["horosa_legacy", "古典原法"],
  ])("%s 的选项贯通表格、事件、天球与 AI", async (projection, label) => {
    const view = render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    openMoreParams();
    chooseSelectElementValue(screen.getByRole("combobox", { name: "主限方向" }), "1");
    fireEvent.click(screen.getByRole("combobox", { name: "主限弧算法" }));
    expect(screen.getByRole("option", { name: label })).not.toBeDisabled();
    chooseOpenValue(projection);
    const panel = openExt();
    clickChecks(panel, ["忽略应星黄纬", "忽略迫星黄纬", "月亮视差", "真位置", "传统逆向"]);
    const side = within(panel).getByLabelText("相位侧"); expect(side).toBeEnabled(); chooseSelectElementValue(side, "2");
    applyExt(panel);
    await expectFullSync(view, { pdProjection: projection, pdtype: 1, pdIgnoreSigLat: 1, pdIgnorePromLat: 1, pdLunarParallax: 1, pdTruePosition: 1, pdTradConverse: 0, pdAspectSide: 2 });
  });
});

describe("direction-primary-new-circles-mundane-v313", () => {
  beforeEach(() => { mockSkyRpc(ROWS_M); });

  it("选择的经典／改进口径随参考端支持矩阵和世俗平行变化", () => {
    const values = (parallel: boolean) => projectionChoices({ pdtype: 1, pdFrame: "alcabitius", pdParallel: parallel })
      .filter(c => ["morinus", "horizontal", "koch"].some(p => c.value.startsWith(p))).map(c => [c.value, c.disabled]);
    expect(values(false)).toEqual([["morinus", false], ["horizontal", false], ["horizontal|classic", false], ["koch", false]]);
    expect(values(true)).toEqual([["morinus", false], ["morinus|classic", false], ["horizontal", false], ["horizontal|classic", false], ["koch", false]]);
  });

  it("世俗制无效选项置灰，但已经选中的值仍可撤销", async () => {
    render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    openMoreParams();
    chooseSelectElementValue(screen.getByRole("combobox", { name: "主限方向" }), "1");
    const selector = screen.getByRole("combobox", { name: "主限弧算法" });
    chooseSelectElementValue(selector, "topocentric");
    let panel = openExt();
    clickChecks(panel, ["忽略应星黄纬"]);
    for (const label of ["下降 DSC", "天底 IC"]) fireEvent.click(within(panel).getByRole("checkbox", { name: label }));
    fireEvent.click(within(panel).getByRole("button", { name: "关闭" }));
    chooseSelectElementValue(selector, "horizontal");
    panel = openExt();
    for (const label of ["下降 DSC", "天底 IC"]) {
      const input = within(panel).getByRole("checkbox", { name: label });
      expect(input).toBeChecked(); expect(input).not.toHaveAttribute("aria-disabled", "true"); fireEvent.click(input); expect(input).toHaveAttribute("aria-disabled", "true");
    }
    fireEvent.click(within(panel).getAllByText("全选")[0]);
    for (const label of ["下降 DSC", "天底 IC"]) expect(within(panel).getByRole("checkbox", { name: label })).not.toBeChecked();
    fireEvent.click(within(panel).getByRole("button", { name: "关闭" }));
    chooseSelectElementValue(selector, "morinus");
    panel = openExt();
    const retained = within(panel).getByRole("checkbox", { name: "忽略应星黄纬" });
    expect(retained).toBeChecked(); expect(retained).not.toHaveAttribute("aria-disabled", "true"); fireEvent.click(retained);
    expect(retained).not.toBeChecked(); expect(retained).toHaveAttribute("aria-disabled", "true");
    expectDisabledChecks(panel, ["下降 DSC", "天底 IC"]);
  });

  it("主限天球同样保留可撤销的旧值，并在全选时跳过无效应星", async () => {
    writePdSession(CHART.params, { pdtype: 1, pdProjection: "morinus", pdSignificators: ["Desc"] });
    render(<PrimaryDirSpherePanel chart={CHART} />);
    fireEvent.click(await screen.findByRole("button", { name: /天球扩展/ }));
    const desc = screen.getByRole("checkbox", { name: "下降 DSC" }), ic = screen.getByRole("checkbox", { name: "天底 IC" });
    expect(desc).toBeChecked(); expect(desc).not.toHaveAttribute("aria-disabled", "true"); expect(ic).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(desc); expect(desc).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(screen.getByRole("button", { name: "应星扩展全选" }));
    expect(desc).not.toBeChecked(); expect(ic).not.toBeChecked(); expect(screen.getByRole("checkbox", { name: "精神点" })).toBeChecked();
  });

  it.each([["morinus", "Morinus（黄极圈）", "improved"], ["horizontal", "Horizontal（地平经圈）（经典）", "classic"], ["koch", "Koch（出生地）", "improved"]])(
    "%s 的选项同步到年表、事件、天球与 AI",
    async (projection, label, geometry) => {
      const view = render(<AstroPrimaryDirectionTable chart={CHART} />);
      await screen.findByRole("button", { name: "已同步" });
      openMoreParams();
      chooseSelectElementValue(screen.getByRole("combobox", { name: "主限方向" }), "1");
      fireEvent.click(screen.getByRole("combobox", { name: "主限弧算法" }));
      expect(screen.getByRole("option", { name: label })).not.toHaveAttribute("aria-disabled", "true");
      chooseOpenValue(geometry === "classic" ? `${projection}|classic` : projection);
      const panel = openExt();
      for (const name of ["忽略应星黄纬", "忽略迫星黄纬", "真位置", "传统逆向", "急动"]) {
        const input = within(panel).getByRole("checkbox", { name });
        if (projection === "morinus" && name === "忽略应星黄纬") { expect(input).toHaveAttribute("aria-disabled", "true"); continue; }
        expect(input).not.toHaveAttribute("aria-disabled", "true"); fireEvent.click(input);
      }
      chooseSelectElementValue(within(panel).getByLabelText("相位侧"), "2");
      applyExt(panel);
      await expectFullSync(view, {
        pdProjection: projection, pdtype: 1, pdGeometry: geometry,
        pdIgnoreSigLat: projection === "morinus" ? 0 : 1, pdIgnorePromLat: 1, pdTruePosition: 1, pdTradConverse: 0, pdAspectSide: 2, pdRaptParallel: 1,
      });
    },
  );
});

describe("direction-primary-new-circles-zodiacal-v313", () => {
  it("旧版 Morinus 方法在缺失投影或定局时恢复原版映射，显式值优先", () => {
    expect(readOriginalPdSettings({ ...CHART, params: { ...PARAMS, pdMethod: "morinus" } }, {})).toMatchObject({ pdProjection: "morinus", pdFrame: "morinus" });
    expect(readOriginalPdSettings({ ...CHART, params: { ...PARAMS, pdMethod: "morinus", pdProjection: "horizontal" } }, {})).toMatchObject({ pdProjection: "horizontal", pdFrame: "morinus" });
    expect(readOriginalPdSettings({ ...CHART, params: { ...PARAMS, pdMethod: "morinus", pdFrame: "koch" } }, {})).toMatchObject({ pdProjection: "morinus", pdFrame: "koch" });
    expect(pdPairParamsFor("morinus", "ptolemy", "alcabitius")).toEqual({ pdProjection: "morinus", pdFrame: "morinus" });
  });

  it.each([["morinus", "Morinus（黄极圈）", "improved"], ["horizontal", "Horizontal（地平经圈）（经典）", "classic"], ["koch", "Koch（出生地）（经典）", "classic"]])(
    "%s 的参数同步到年表、事件、天球与 AI",
    async (projection, label, geometry) => {
      const view = render(<AstroPrimaryDirectionTable chart={CHART} />);
      await screen.findByRole("button", { name: "已同步" });
      fireEvent.click(screen.getByRole("combobox", { name: "主限弧算法" }));
      expect(screen.getByRole("option", { name: label })).not.toBeDisabled();
      chooseOpenValue(geometry === "classic" ? `${projection}|classic` : projection);
      const panel = openExt();
      const ignoreSig = within(panel).getByRole("checkbox", { name: "忽略应星黄纬" });
      if (projection === "morinus") expect(ignoreSig).toHaveAttribute("aria-disabled", "true");
      else { expect(ignoreSig).not.toHaveAttribute("aria-disabled", "true"); fireEvent.click(ignoreSig); }
      expectDisabledChecks(panel, ["忽略迫星黄纬"]);
      chooseSelectElementValue(within(panel).getByLabelText("相位点黄纬"), "4");
      expect(within(panel).getByRole("checkbox", { name: "忽略迫星黄纬" })).not.toHaveAttribute("aria-disabled", "true");
      fireEvent.click(within(panel).getByRole("checkbox", { name: "传统逆向" }));
      fireEvent.click(within(panel).getByRole("checkbox", { name: "真位置" }));
      chooseSelectElementValue(within(panel).getByLabelText("相位侧"), "2");
      applyExt(panel);
      await expectFullSync(view, {
        pdProjection: projection, pdtype: 0, pdGeometry: geometry, pdPromAspectLat: 4,
        pdIgnoreSigLat: projection === "morinus" ? 0 : 1, pdIgnorePromLat: 0, pdTruePosition: 1, pdTradConverse: 0, pdAspectSide: 2,
      });
    },
  );
});

describe("direction-primary-point-options-v313", () => {
  const keys = { pdIgnoreSigLat: 1, pdIgnorePromLat: 1, pdLunarParallax: 1, pdTruePosition: 1 };

  it("选择后同步年表、同盘会话、事件、天球与 AI", async () => {
    const view = render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    const panel = openExt();
    expectDisabledChecks(panel, ["忽略迫星黄纬"]);
    for (const label of ["忽略应星黄纬", "月亮视差", "真位置"]) fireEvent.click(within(panel).getByRole("checkbox", { name: label }));
    applyExt(panel);
    await expectRpc("primary_direction", { ...keys, pdIgnorePromLat: 0 });
    expect(readOriginalPdSettings(CHART, {}).pdPointOptions).toEqual({ pdIgnoreSigLat: true, pdIgnorePromLat: false, pdLunarParallax: true, pdTruePosition: true });
    expect(primaryEventPdOptions(keys)).toEqual(keys);
    await expectSnap({ ...keys, pdIgnorePromLat: 0 });
    const snapshot = buildPrimaryDirectSnapshotText({ params: keys, predictives: { primaryDirection: ROWS_Z.pd } });
    for (const label of ["忽略应星黄纬", "忽略迫星黄纬", "月亮视差", "真位置"]) expect(snapshot).toContain(`${label}：开`);
    await expectSphere(view, { ...keys, pdIgnorePromLat: 0 });
  });

  it("不支持的组合停止传入选项并保留原设置，返回后恢复", async () => {
    render(<AstroPrimaryDirectionTable chart={{ ...CHART, params: { ...PARAMS, ...keys } }} />);
    await screen.findByRole("button", { name: "已同步" });
    openMoreParams();
    const selector = screen.getByRole("combobox", { name: "主限方向" });
    chooseSelectElementValue(selector, "2");
    const panel = openExt();
    const checkbox = within(panel).getByRole("checkbox", { name: "真位置" });
    expect(checkbox).toHaveAttribute("aria-disabled", "true"); expect(checkbox).not.toBeChecked();
    applyExt(panel);
    await expectRpc("primary_direction", { pdtype: 2, pdIgnoreSigLat: 0, pdIgnorePromLat: 0, pdLunarParallax: 0, pdTruePosition: 0 });
    chooseSelectElementValue(selector, "0");
    expect(within(openExt()).getByRole("checkbox", { name: "真位置" })).toBeChecked();
  });

  it("日期法盘获取首条事件和切换算法重算时保留并传入设置", async () => {
    mockDateRpc(); writePdSession(PARAMS, { ...keys, pdAspectSide: 1 });
    render(<PrimaryDateChartPanel chart={DATE_CHART} />);
    await expectRpc("primary_direction", { ...keys, pdAspectSide: 1 }, false);
    chooseSelectElementValue(screen.getByRole("combobox", { name: "主限盘弧算法" }), "horosa_legacy");
    fireEvent.click(screen.getByRole("button", { name: "计算" }));
    await expectRpc("primary_direction", { pdProjection: "horosa_legacy", pdAspectSide: 1, ...keys }, false);
    await waitFor(() => expect(screen.getByRole("button", { name: "已同步" })).toBeDisabled());
    expect(readOriginalPdSettings(DATE_CHART, {})).toMatchObject({ pdAspectSide: 1, pdPointOptions: { pdIgnoreSigLat: true, pdIgnorePromLat: true, pdLunarParallax: true, pdTruePosition: true } });
    chooseSelectElementValue(screen.getByRole("combobox", { name: "主限盘弧算法" }), "ptolemy");
    fireEvent.click(screen.getByRole("button", { name: "重新计算" }));
    await expectRpc("primary_direction", { pdProjection: "ptolemy", ...keys, pdAspectSide: 1 }, false);
  });
});

describe("direction-primary-regio-zodiacal-v313", () => {
  it("经典口径与方向、相位侧和取点选项同步至年表、事件和天球", async () => {
    const view = render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    fireEvent.click(screen.getByRole("combobox", { name: "主限弧算法" }));
    expect(screen.getByRole("option", { name: "Regiomontanus（改进）" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Campanus（经典）" })).toBeInTheDocument();
    chooseOpenValue("regiomontanus|classic");
    const panel = openExt();
    const selector = within(panel).getByLabelText("相位点黄纬"), ignore = within(panel).getByRole("checkbox", { name: "忽略迫星黄纬" });
    expect(ignore).toHaveAttribute("aria-disabled", "true"); chooseSelectElementValue(selector, "4"); expect(ignore).not.toHaveAttribute("aria-disabled", "true");
    fireEvent.click(ignore); fireEvent.click(within(panel).getByRole("checkbox", { name: "真位置" })); fireEvent.click(within(panel).getByRole("checkbox", { name: "传统逆向" }));
    chooseSelectElementValue(within(panel).getByLabelText("相位侧"), "2");
    applyExt(panel);
    await expectFullSync(view, { pdProjection: "regiomontanus", pdGeometry: "classic", pdPromAspectLat: 4, pdIgnorePromLat: 1, pdTruePosition: 1, pdTradConverse: 0, pdAspectSide: 2 });
  });

  it("Gouchon 预设写入并识别完整的原版组合", async () => {
    render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    fireEvent.click(screen.getByRole("combobox", { name: "主限流派" }));
    expect(screen.getByRole("option", { name: "Gouchon" })).toBeInTheDocument();
    chooseOpenValue("gouchon");
    const panel = openExt();
    expect(within(panel).getByLabelText("相位点黄纬")).toHaveAttribute("data-value", "1");
    applyExt(panel);
    const options = { pdProjection: "regiomontanus", pdFrame: "regiomontanus", pdtype: 0, pdDirect: 1, pdConverse: 1, pdTimeKey: "TrueSolarArc", pdFramework: "aspect", pdParallel: 0, pdPromAspectLat: 1 };
    await expectRpc("primary_direction", options);
    expect(pdPresetOf(options)).toBe("gouchon");
    expect(readOriginalPdSettings(CHART, {}).pdPreset).toBe("gouchon");
  });
});

describe("direction-primary-semiarc-zodiacal-v313", () => {
  it.each([["placidus", "Placidus（半弧严密）"], ["topocentric", "Topocentric"]])("%s 经典口径和选项同步至年表、事件和天球", async (projection, label) => {
    const view = render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    fireEvent.click(screen.getByRole("combobox", { name: "主限弧算法" }));
    expect(screen.getByRole("option", { name: `${label}（改进）` })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: `${label}（经典）` })).toBeInTheDocument();
    chooseOpenValue(`${projection}|classic`);
    const panel = openExt();
    const latitude = within(panel).getByLabelText("相位点黄纬"), ignore = within(panel).getByRole("checkbox", { name: "忽略迫星黄纬" });
    expect(ignore).toHaveAttribute("aria-disabled", "true"); chooseSelectElementValue(latitude, "4"); expect(ignore).not.toHaveAttribute("aria-disabled", "true");
    fireEvent.click(ignore); fireEvent.click(within(panel).getByRole("checkbox", { name: "真位置" })); fireEvent.click(within(panel).getByRole("checkbox", { name: "传统逆向" }));
    chooseSelectElementValue(within(panel).getByLabelText("相位侧"), "2");
    applyExt(panel);
    await expectFullSync(view, { pdProjection: projection, pdGeometry: "classic", pdPromAspectLat: 4, pdIgnorePromLat: 1, pdTruePosition: 1, pdTradConverse: 0, pdAspectSide: 2 });
  });
});

describe("direction-primary-timekeys-v313", () => {
  const fullChart = { ...DATE_CHART, predictives: { primaryDirection: [] } };
  const tRows = { pd: [[8.5, "N_Saturn_0", "N_Sun_0", "Z", "1998-07-01 12:00:00"]] };

  it("显示原版 38 种钥匙和兼容旧存档的一种，并在 AI 使用相同标签", () => {
    const added = ["TrueSolarArcMean", "BirthdaySunLon", "KeplerClassic", "BraheClassic", "VerticalArc", "WollnerClassic", "SynodicYearClassic", "SymbolicMoonClassic", "SymbolicWeek", "Septenary", "NovenaryClassic", "SubDuodenary"];
    expect(SUPPORTED_PD_TIME_KEYS).toHaveLength(39);
    for (const key of added) { expect(SUPPORTED_PD_TIME_KEYS).toContain(key); expect(getPdTimeKeyLabel(key)).toBe(PD_TIME_KEY_LABELS[key]); }
  });

  it("仅适用的太阳钥匙启用开关，应用后同步表格、事件和法盘", async () => {
    mockDateRpc(tRows);
    const view = render(<AstroPrimaryDirectionTable chart={fullChart} />);
    await within(screen.getByRole("region", { name: "主限推运数据表格" })).findByText("1998-07-01 12:00:00");
    let panel = openExt();
    expectDisabledChecks(panel, ["逆向弧用出生前太阳"]);
    fireEvent.click(within(panel).getByRole("button", { name: "关闭" }));
    openMoreParams();
    chooseSelectElementValue(screen.getByRole("combobox", { name: "主限时间钥匙" }), "TrueSolarArc");
    panel = openExt();
    clickChecks(panel, ["逆向弧用出生前太阳"]);
    expect(mock.rpc).toHaveBeenCalledTimes(1);
    applyExt(panel);
    await expectRpc("primary_direction", { pdTimeKey: "TrueSolarArc", pdSolarArcRegressive: 1 }, false);
    await waitFor(() => expect(readOriginalPdSettings(fullChart, {})).toMatchObject({ pdSolarArcRegressive: true }));
    await expectSnap({ pdSolarArcRegressive: 1 });
    expect(primaryEventPdOptions({ pdSolarArcRegressive: 1 })).toEqual({ pdSolarArcRegressive: 1 });
    view.unmount(); render(<PrimaryDateChartPanel chart={fullChart} />);
    await expectRpc("primary_directed_chart", { pdTimeKey: "TrueSolarArc", pdSolarArcRegressive: 1 }, false);
    await expectChartSnap({ pdSolarArcRegressive: 1 });
  });
});

describe("direction-primary-trad-converse-v313", () => {
  const rows = { pd: [[-8.5, "D_Saturn_90", "N_Sun_0", "Z", "1998-07-01 12:00:00"]] };
  beforeEach(() => { mockSkyRpc(rows); });

  it("默认开启，仅显式的假值关闭", () => {
    expect(readOriginalPdSettings(CHART, {}).pdTradConverse).toBe(true);
    for (const value of [false, 0, "0", "false"]) expect(readOriginalPdSettings({ ...CHART, params: { ...PARAMS, pdTradConverse: value } }, {}).pdTradConverse).toBe(false);
    expect(readOriginalPdSettings({ ...CHART, params: { ...PARAMS, pdTradConverse: "other" } }, {}).pdTradConverse).toBe(true);
  });

  it("扩展徽标统计偏离默认的方向与取点选项", async () => {
    render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    const panel = openExt();
    fireEvent.click(within(panel).getByRole("checkbox", { name: "传统逆向" }));
    fireEvent.click(within(panel).getByRole("checkbox", { name: "月亮视差" }));
    chooseSelectElementValue(within(panel).getByLabelText("相位侧"), "1");
    chooseSelectElementValue(within(panel).getByLabelText("日期年长"), "1");
    expect(screen.getByRole("button", { name: "扩展·4" })).toBeInTheDocument();
  });

  it("扩展面板按原版分组排列取点与方向及附加促发", async () => {
    render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    expect([...openExt().querySelectorAll(".modal-body-grid > .modal-col > .col-title")].map(node => node.textContent?.replace(/全选\|清空/g, "").trim()))
      .toEqual(["应星扩展", "迫星扩展", "取点与方向", "附加促发"]);
  });

  it("关闭后同步年表、事件、同盘会话、天球与 AI", async () => {
    const view = render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    const panel = openExt();
    const input = within(panel).getByRole("checkbox", { name: "传统逆向" });
    expect(input).toBeChecked(); fireEvent.click(input);
    applyExt(panel);
    await expectRpc("primary_direction", { pdTradConverse: 0 });
    expect(readOriginalPdSettings(CHART, {}).pdTradConverse).toBe(false);
    expect(primaryEventPdOptions({ pdTradConverse: 0 })).toEqual({ pdTradConverse: 0 });
    await expectSnap({ pdTradConverse: 0 });
    expect(buildPrimaryDirectSnapshotText({ params: { pdTradConverse: 0 }, predictives: { primaryDirection: rows.pd } })).toContain("传统逆向：关");
    await expectSphere(view, { pdTradConverse: 0 });
  });

  it("不支持的方向使用默认值但保留选择，切回后恢复", async () => {
    render(<AstroPrimaryDirectionTable chart={{ ...CHART, params: { ...PARAMS, pdTradConverse: 0 } }} />);
    await screen.findByRole("button", { name: "已同步" });
    openMoreParams();
    const selector = screen.getByRole("combobox", { name: "主限方向" });
    chooseSelectElementValue(selector, "2");
    const panel = openExt();
    const input = within(panel).getByRole("checkbox", { name: "传统逆向" });
    expect(input).toHaveAttribute("aria-disabled", "true"); expect(input).toBeChecked();
    applyExt(panel);
    await expectRpc("primary_direction", { pdtype: 2, pdTradConverse: 1 });
    expect(readOriginalPdSettings(CHART, {}).pdTradConverse).toBe(false);
    chooseSelectElementValue(selector, "0");
    expect(within(openExt()).getByRole("checkbox", { name: "传统逆向" })).not.toBeChecked();
  });

  it("日期法盘取首条事件和重算时发送有效值并保留原选择", async () => {
    mockDateRpc(rows); writePdSession(PARAMS, { pdTradConverse: 0 });
    render(<PrimaryDateChartPanel chart={DATE_CHART} />);
    await expectRpc("primary_direction", { pdTradConverse: 0 }, false);
    chooseSelectElementValue(screen.getByRole("combobox", { name: "主限盘弧算法" }), "horosa_legacy");
    fireEvent.click(screen.getByRole("button", { name: "计算" }));
    await expectRpc("primary_direction", { pdProjection: "horosa_legacy", pdTradConverse: 0 }, false);
    await waitFor(() => expect(screen.getByRole("button", { name: "已同步" })).toBeDisabled());
    expect(readOriginalPdSettings(DATE_CHART, {}).pdTradConverse).toBe(false);
    chooseSelectElementValue(screen.getByRole("combobox", { name: "主限盘弧算法" }), "ptolemy");
    fireEvent.click(screen.getByRole("button", { name: "重新计算" }));
    await expectRpc("primary_direction", { pdProjection: "ptolemy", pdTradConverse: 0 }, false);
  });
});

describe("direction-primary-under-pole-zodiacal-v313", () => {
  it("极下法与选项同步至年表、事件和天球", async () => {
    const view = render(<AstroPrimaryDirectionTable chart={CHART} />);
    await screen.findByRole("button", { name: "已同步" });
    fireEvent.click(screen.getByRole("combobox", { name: "主限弧算法" }));
    expect(screen.getByRole("option", { name: "Placidus under-pole（极下法）" })).toBeInTheDocument();
    chooseOpenValue("placidus_under_pole");
    const panel = openExt();
    const latitude = within(panel).getByLabelText("相位点黄纬"), ignore = within(panel).getByRole("checkbox", { name: "忽略迫星黄纬" });
    expect(ignore).toHaveAttribute("aria-disabled", "true"); chooseSelectElementValue(latitude, "4"); expect(ignore).not.toHaveAttribute("aria-disabled", "true");
    fireEvent.click(ignore); fireEvent.click(within(panel).getByRole("checkbox", { name: "真位置" })); fireEvent.click(within(panel).getByRole("checkbox", { name: "传统逆向" }));
    chooseSelectElementValue(within(panel).getByLabelText("相位侧"), "2");
    applyExt(panel);
    await expectFullSync(view, { pdProjection: "placidus_under_pole", pdGeometry: "improved", pdPromAspectLat: 4, pdIgnorePromLat: 1, pdTruePosition: 1, pdTradConverse: 0, pdAspectSide: 2 });
  });
});

describe("direction-primary-year-days-v313", () => {
  const fullChart = { ...DATE_CHART, predictives: { primaryDirection: [] } };
  const yRows = { pd: [[8.5, "N_Saturn_0", "N_Sun_0", "Z", "1998-07-01 12:00:00"]] };

  it("修改扩展草稿后应用，再由同盘法盘和 AI 接收同一设置", async () => {
    mockDateRpc(yRows);
    const view = render(<AstroPrimaryDirectionTable chart={fullChart} />);
    await within(screen.getByRole("region", { name: "主限推运数据表格" })).findByText("1998-07-01 12:00:00");
    const panel = openExt();
    const selector = within(panel).getByLabelText("日期年长");
    expect(selector).toHaveAttribute("data-value", "0"); chooseSelectElementValue(selector, "1");
    expect(mock.rpc).toHaveBeenCalledTimes(1); expect(screen.getByRole("button", { name: "重新计算" })).toBeEnabled();
    applyExt(panel);
    await expectRpc("primary_direction", { pdYearDays: 1 }, false);
    await waitFor(() => expect(readOriginalPdSettings(fullChart, {})).toMatchObject({ pdYearDays: 1 }));
    await expectSnap({ pdYearDays: 1 });
    expect(primaryEventPdOptions({ pdYearDays: 1 })).toEqual({ pdYearDays: 1 });
    view.unmount(); render(<PrimaryDateChartPanel chart={fullChart} />);
    await expectRpc("primary_directed_chart", { pdYearDays: 1 }, false);
    expect(within(screen.getByRole("table", { name: "主限法盘当前状态" })).getByRole("row", { name: /^日期年长 / })).toHaveTextContent("365 / 366（随主限法表「扩展」）");
    await expectChartSnap({ pdYearDays: 1 });
  });

  it("旧命盘缺省为实际天数，非法持久值也回落", () => {
    expect(readOriginalPdSettings(fullChart, {})).toMatchObject({ pdYearDays: 0 });
    expect(readOriginalPdSettings({ ...fullChart, params: { ...PARAMS, pdYearDays: 3 } }, {})).toMatchObject({ pdYearDays: 0 });
  });
});
