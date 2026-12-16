import React from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { SuZhanPanel } from "../src/renderers/suzhan/SuZhanPanel";
import { archiveRepository } from "../src/archive/repository";
import { calculateChartNative, invokeRustBackend, isTauri } from "../src/platform/tauriBridge";
import { Su28 } from "../src/platform/suzhan/Su28Helper.js";
import { IDBFactory } from "fake-indexeddb";
import { chooseSelectOption, chooseSelectValue } from "./helpers/select";
import { buildBoardChart } from "../src/platform/suzhan/adapters";
import { buildSuzhanFields } from "../src/platform/suzhan/fieldsAdapter";
import { buildSuzhanSnapshotText } from "../src/platform/suzhan/suzhanCore.js";
import { parseSuZhanCase } from "../src/platform/suzhan/suzhanCase";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: vi.fn(), invokeRustBackend: vi.fn(), invokeUniversalBackendRpc: vi.fn(), calculateChartNative: vi.fn(),
}));
vi.mock("../src/archive/repository", () => ({
  archiveRepository: { saveLocal: vi.fn(), listLocal: vi.fn(), getLocal: vi.fn() },
}));

const birth = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", lon: "120e00", lat: "30n00", cityName: "杭州", gender: -1 as const };
const settings = { szchart: 7, szshape: 0, doubingSu28: 2, houseStartMode: 1, hsys: 3, zodiacal: 1,
  siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 24.5 };
const signs = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
function nativeResponse() {
  const fixedStarSu28 = Su28.map((name: string, i: number) => ({ name, ra: i * 360 / 28, lon: i * 360 / 28 }));
  const objects = ["Sun", "Moon", "Mars"].map((id, i) => ({ id, name: id, ra: i * 40, lon: i * 40,
    signlon: i * 10, sign: "Aries", lonspeed: 1, su28: fixedStarSu28[i * 3].name, house: "House1" }));
  return { chart: { chart: { objects, fixedStarSu28, signsRA: signs.map((id, i) => ({ id, ra: i * 30, decl: 0 })),
    houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30, ra: i * 30, sign: "Aries" })) },
    aspects: {}, lots: [] } };
}
function baziResponse() {
  const pillar = (ganzi: string) => ({ ganzi, naying: "白蜡金", branch: { cell: ganzi.slice(1) } });
  return { result: { bazi: { nongli: { year: "己巳", month: "腊月", day: "初五", leap: false,
    birth: "1990-01-01 12:00:00", solarTime: "1990-01-01 12:00:00" },
    fourColumns: { year: pillar("己巳"), month: pillar("丙子"), day: pillar("丙寅"), time: pillar("甲午") } } } };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}
let saved: any;
beforeEach(() => {
  vi.resetAllMocks(); saved = undefined;
  localStorage.clear();
  vi.mocked(isTauri).mockReturnValue(true);
  vi.mocked(invokeRustBackend).mockResolvedValue(nativeResponse() as any);
  vi.mocked(calculateChartNative).mockImplementation(async (request: any) => {
    if (request.kind === "bazi") return baziResponse() as any;
    const response: any = await invokeRustBackend("astro.chart", request);
    return { result: response.chart } as any;
  });
  vi.mocked(archiveRepository.saveLocal).mockImplementation(async (chart, metadata) => {
    saved = { id: "case-1", name: metadata!.name, recordType: metadata!.recordType, settings: metadata!.settings, chart };
    return saved;
  });
  vi.mocked(archiveRepository.listLocal).mockImplementation(async () => saved ? [{ id: saved.id, name: saved.name } as any] : []);
  vi.mocked(archiveRepository.getLocal).mockImplementation(async () => saved);
});
async function saveCurrent() {
  await waitFor(() => expect(screen.getByRole("button", { name: "宿盘存为事件盘" })).not.toBeDisabled());
  fireEvent.click(screen.getByRole("button", { name: "宿盘存为事件盘" }));
  const dialog = await screen.findByRole("dialog", { name: "存为宿盘事盘" });
  fireEvent.change(within(dialog).getByLabelText("事件名称"), { target: { value: "合成宿盘事盘" } });
  fireEvent.change(within(dialog).getByLabelText("备注"), { target: { value: "测试备注" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "保存到本地" }));
  await waitFor(() => expect(archiveRepository.saveLocal).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "存为宿盘事盘" })).toBeNull());
}

it("事盘保留上升取法，旧版 ASC 事盘校验后按经典口径重算", async () => {
  const response = nativeResponse();
  (response.chart.chart.objects as any[]).push({ id: "Asc", name: "Asc", ra: 35, eastPointLon: 95,
    lon: 35, signlon: 5, sign: "Taurus", lonspeed: 0, su28: Su28[2], house: "House1" });
  vi.mocked(invokeRustBackend).mockResolvedValue(response as any);
  const onRecalculate = vi.fn();
  render(<SuZhanPanel birth={birth} standalone initialOptions={settings} onRecalculate={onRecalculate} />);
  chooseSelectOption("上升取法", "经典（东点黄经）");
  await saveCurrent();
  expect(saved.chart.result.source.options.ascRaMode).toBe("classic");
  expect(saved.settings.aiSnapshot).toContain("上升取法：经典");
  expect(parseSuZhanCase(saved).options.ascRaMode).toBe("classic");

  const legacy = structuredClone(saved);
  delete legacy.chart.result.source.options.ascRaMode;
  delete legacy.chart.params.options.ascRaMode;
  const originalAsc = legacy.chart.result.chartValue.chart.objects.find((item: any) => item.id === "Asc");
  originalAsc.ra = originalAsc.eastPointLon;
  delete originalAsc.eastPointLon;
  const oldBoard = buildBoardChart(legacy.chart.result.chartValue);
  oldBoard.nongli = legacy.chart.result.nongli;
  const oldFields = buildSuzhanFields(birth, settings, { hsys: settings.hsys, zodiacal: settings.zodiacal });
  legacy.settings.aiSnapshot = buildSuzhanSnapshotText({ chart: oldBoard, nongli: oldBoard.nongli }, oldFields, legacy.chart.result.source.planetDisplay);
  expect(parseSuZhanCase(legacy).options.ascRaMode).toBe("classic");

  chooseSelectOption("上升取法", "改进（真赤经）");
  saved = legacy;
  fireEvent.click(screen.getByRole("button", { name: "载入宿盘事盘" }));
  const dialog = await screen.findByRole("dialog", { name: "载入宿盘事盘" });
  await waitFor(() => expect(within(dialog).getByRole("button", { name: "载入并重算" })).not.toBeDisabled());
  fireEvent.click(within(dialog).getByRole("button", { name: "载入并重算" }));
  await waitFor(() => expect(onRecalculate).toHaveBeenCalledWith(expect.objectContaining({
    options: expect.objectContaining({ ascRaMode: "classic" }),
  })));
  expect(screen.getByRole("combobox", { name: "上升取法" })).toHaveTextContent("经典");
  expect(JSON.parse(localStorage.getItem("horosa.suzhan.settings.v1") || "{}").values.ascRaMode).toBe("improved");
});

it("把同一次实算的时地、盘式、原始盘和快照存为本地事盘，并能显式载入重算", async () => {
  const onRecalculate = vi.fn();
  render(<SuZhanPanel birth={birth} standalone initialOptions={settings} onRecalculate={onRecalculate} />);
  await saveCurrent();
  expect(saved.recordType).toBe("case");
  expect(saved.name).toBe("合成宿盘事盘");
  expect(saved.chart.kind).toBe("suzhan");
  expect(saved.chart.params).toMatchObject({ date: birth.date, time: birth.time, zone: birth.zone,
    latitude: 30, longitude: 120, options: expect.objectContaining({ ...settings, suzhanGender: -1 }) });
  expect(saved.chart.result.chartValue.chart.fixedStarSu28).toHaveLength(28);
  expect(saved.settings.aiSnapshot).toContain("1990-01-01 12:00:00");
  expect(saved.settings.aiSnapshot).toContain("宿盘宫位与二十八宿星曜");
  fireEvent.click(screen.getByRole("button", { name: "宿盘时间向后" }));
  await waitFor(() => expect(screen.getByTestId("suzhan-info-起盘时间").textContent).toContain("12:04:00"));
  fireEvent.click(screen.getByRole("button", { name: "载入宿盘事盘" }));
  const dialog = await screen.findByRole("dialog", { name: "载入宿盘事盘" });
  await waitFor(() => expect(within(dialog).getByRole("button", { name: "载入并重算" })).not.toBeDisabled());
  fireEvent.click(within(dialog).getByRole("button", { name: "载入并重算" }));
  await waitFor(() => expect(onRecalculate).toHaveBeenLastCalledWith(expect.objectContaining({
    date: birth.date, time: birth.time, zone: birth.zone, latitude: 30, longitude: 120,
    options: expect.objectContaining({ ...settings, suzhanGender: -1 }),
  })));
  await waitFor(() => expect(vi.mocked(invokeRustBackend).mock.calls.at(-1)?.[1]?.params)
    .toMatchObject({ date: birth.date, time: birth.time, zodiacal: 1, siderealAyanamsa: "user" }));
});

it("从多个宿盘事盘中选择指定档案后载入", async () => {
  const onRecalculate = vi.fn();
  render(<SuZhanPanel birth={birth} standalone initialOptions={settings} onRecalculate={onRecalculate} />);
  await saveCurrent();
  vi.mocked(archiveRepository.listLocal).mockResolvedValueOnce([
    { id: "case-1", name: "第一个宿盘" }, { id: "case-2", name: "第二个宿盘" },
  ] as any);
  vi.mocked(archiveRepository.getLocal).mockImplementation(async id => id === "case-2" ? { ...saved, id } : undefined);
  fireEvent.click(screen.getByRole("button", { name: "载入宿盘事盘" }));
  const dialog = await screen.findByRole("dialog", { name: "载入宿盘事盘" });
  await waitFor(() => expect(within(dialog).getByRole("combobox", { name: "已存宿盘事盘" })).toBeEnabled());
  chooseSelectValue("已存宿盘事盘", "case-2");
  expect(within(dialog).getByRole("combobox", { name: "已存宿盘事盘" })).toHaveAttribute("data-value", "case-2");
  fireEvent.click(within(dialog).getByRole("button", { name: "载入并重算" }));
  await waitFor(() => expect(archiveRepository.getLocal).toHaveBeenCalledWith("case-2"));
  await waitFor(() => expect(onRecalculate).toHaveBeenCalledWith(expect.objectContaining({ date: birth.date, time: birth.time })));
});

it("重算未完成或打开保存表单后盘面变化时，不能保存旧结果", async () => {
  const first = deferred<any>();
  vi.mocked(invokeRustBackend).mockReturnValueOnce(first.promise);
  const { rerender } = render(<SuZhanPanel birth={birth} standalone initialOptions={settings} />);
  expect(screen.getByRole("button", { name: "宿盘存为事件盘" })).toBeDisabled();
  first.resolve(nativeResponse());
  await waitFor(() => expect(screen.getByRole("button", { name: "宿盘存为事件盘" })).not.toBeDisabled());
  fireEvent.click(screen.getByRole("button", { name: "宿盘存为事件盘" }));
  const dialog = await screen.findByRole("dialog", { name: "存为宿盘事盘" });
  rerender(<SuZhanPanel birth={{ ...birth, time: "13:00:00" }} standalone initialOptions={settings} />);
  expect(within(dialog).getByRole("button", { name: "保存到本地" })).toBeDisabled();
  expect(within(dialog).getByText(/盘面已变化/)).toBeTruthy();
  expect(archiveRepository.saveLocal).not.toHaveBeenCalled();
});

it("载入缺损或与来源时地不一致的事盘时拒绝覆盖当前盘", async () => {
  const onRecalculate = vi.fn();
  render(<SuZhanPanel birth={birth} standalone initialOptions={settings} onRecalculate={onRecalculate} />);
  await saveCurrent();
  saved = { ...saved, chart: { ...saved.chart, params: { ...saved.chart.params, time: "02:00:00" } } };
  fireEvent.click(screen.getByRole("button", { name: "载入宿盘事盘" }));
  const dialog = await screen.findByRole("dialog", { name: "载入宿盘事盘" });
  await waitFor(() => expect(within(dialog).getByRole("button", { name: "载入并重算" })).not.toBeDisabled());
  fireEvent.click(within(dialog).getByRole("button", { name: "载入并重算" }));
  await waitFor(() => expect(within(dialog).getByRole("alert").textContent).toMatch(/不一致|无效|缺失/));
  expect(onRecalculate).not.toHaveBeenCalled();
  expect(screen.getByTestId("suzhan-info-起盘时间").textContent).toContain("12:00:00");
});

it("载入请求期间切换档案时，不让迟到结果覆盖新盘", async () => {
  const onRecalculate = vi.fn(), pending = deferred<any>();
  const { rerender } = render(<SuZhanPanel birth={birth} standalone initialOptions={settings} onRecalculate={onRecalculate} />);
  await saveCurrent();
  vi.mocked(archiveRepository.getLocal).mockReturnValueOnce(pending.promise);
  fireEvent.click(screen.getByRole("button", { name: "载入宿盘事盘" }));
  const dialog = await screen.findByRole("dialog", { name: "载入宿盘事盘" });
  await waitFor(() => expect(within(dialog).getByRole("button", { name: "载入并重算" })).not.toBeDisabled());
  fireEvent.click(within(dialog).getByRole("button", { name: "载入并重算" }));
  rerender(<SuZhanPanel birth={{ ...birth, time: "13:00:00" }} standalone initialOptions={settings} onRecalculate={onRecalculate} />);
  pending.resolve(saved);
  await waitFor(() => expect(within(dialog).getByRole("alert").textContent).toMatch(/盘面已变化/));
  expect(onRecalculate).not.toHaveBeenCalled();
});

it("分至嵌入盘不显示独立事盘入口", async () => {
  render(<SuZhanPanel birth={birth} />);
  await waitFor(() => expect(invokeRustBackend).toHaveBeenCalled());
  expect(screen.queryByRole("button", { name: "宿盘存为事件盘" })).toBeNull();
});


it("实际本地档案事务保存后可查询、读取并校验完整事盘", async () => {
  const { createArchiveRepository } = await vi.importActual<typeof import("../src/archive/repository")>("../src/archive/repository");
  const repo = createArchiveRepository({ indexedDB: new IDBFactory(), databaseName: "suzhan-case-test" });
  vi.mocked(archiveRepository.saveLocal).mockImplementation((chart, metadata) => repo.saveLocal(chart, metadata));
  vi.mocked(archiveRepository.listLocal).mockImplementation((query) => repo.listLocal(query));
  vi.mocked(archiveRepository.getLocal).mockImplementation((id) => repo.getLocal(id));
  const onRecalculate = vi.fn();
  render(<SuZhanPanel birth={birth} standalone initialOptions={settings} onRecalculate={onRecalculate} />);
  await saveCurrent();
  const rows = await repo.listLocal({ kind: "suzhan", recordType: "case" });
  expect(rows).toHaveLength(1);
  const stored = await repo.getLocal(rows[0].id);
  expect(stored?.chart?.result).toMatchObject({ schema: "suzhan-case-v1", source: { birth, options: settings } });
  fireEvent.click(screen.getByRole("button", { name: "载入宿盘事盘" }));
  const dialog = await screen.findByRole("dialog", { name: "载入宿盘事盘" });
  await waitFor(() => expect(within(dialog).getByRole("button", { name: "载入并重算" })).not.toBeDisabled());
  fireEvent.click(within(dialog).getByRole("button", { name: "载入并重算" }));
  await waitFor(() => expect(onRecalculate).toHaveBeenCalledWith(expect.objectContaining({
    date: birth.date, time: birth.time, options: expect.objectContaining(settings),
  })));
});

it("盘面在异步载入过程中改变后又改回原值时，迟到的载入仍不能覆盖输入", async () => {
  const onRecalculate = vi.fn(), pending = deferred<any>();
  const { rerender } = render(<SuZhanPanel birth={birth} standalone initialOptions={settings} onRecalculate={onRecalculate} />);
  await saveCurrent();
  vi.mocked(archiveRepository.getLocal).mockReturnValueOnce(pending.promise);
  fireEvent.click(screen.getByRole("button", { name: "载入宿盘事盘" }));
  const dialog = await screen.findByRole("dialog", { name: "载入宿盘事盘" });
  await waitFor(() => expect(within(dialog).getByRole("button", { name: "载入并重算" })).not.toBeDisabled());
  fireEvent.click(within(dialog).getByRole("button", { name: "载入并重算" }));
  rerender(<SuZhanPanel birth={{ ...birth, time: "13:00:00" }} standalone initialOptions={settings} onRecalculate={onRecalculate} />);
  rerender(<SuZhanPanel birth={birth} standalone initialOptions={settings} onRecalculate={onRecalculate} />);
  pending.resolve(saved);
  await waitFor(() => expect(within(dialog).getByRole("alert").textContent).toMatch(/盘面已变化/));
  expect(onRecalculate).not.toHaveBeenCalled();
});

it("本地档案写入失败会提示并允许重试，不伪报已保存", async () => {
  vi.mocked(archiveRepository.saveLocal).mockRejectedValueOnce(new Error("模拟磁盘写入失败"));
  render(<SuZhanPanel birth={birth} standalone initialOptions={settings} />);
  await waitFor(() => expect(screen.getByRole("button", { name: "宿盘存为事件盘" })).not.toBeDisabled());
  fireEvent.click(screen.getByRole("button", { name: "宿盘存为事件盘" }));
  const dialog = await screen.findByRole("dialog", { name: "存为宿盘事盘" });
  fireEvent.change(within(dialog).getByLabelText("事件名称"), { target: { value: "测试保存失败" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "保存到本地" }));
  await waitFor(() => expect(within(dialog).getByRole("alert").textContent).toContain("模拟磁盘写入失败"));
  expect(screen.queryByText("宿盘事盘已保存到本地档案。")).toBeNull();
  fireEvent.click(within(dialog).getByRole("button", { name: "保存到本地" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "存为宿盘事盘" })).toBeNull());
  expect(screen.getByText("宿盘事盘已保存到本地档案。")).toBeTruthy();
  expect(archiveRepository.saveLocal).toHaveBeenCalledTimes(2);
});


it("数据库只读时给出可理解的原因", async () => {
  vi.mocked(archiveRepository.saveLocal).mockRejectedValueOnce(new Error("attempt to write a readonly database"));
  render(<SuZhanPanel birth={birth} standalone initialOptions={settings} />);
  await waitFor(() => expect(screen.getByRole("button", { name: "宿盘存为事件盘" })).not.toBeDisabled());
  fireEvent.click(screen.getByRole("button", { name: "宿盘存为事件盘" }));
  const dialog = await screen.findByRole("dialog", { name: "存为宿盘事盘" });
  fireEvent.click(within(dialog).getByRole("button", { name: "保存到本地" }));
  await waitFor(() => expect(within(dialog).getByRole("alert").textContent).toContain("只读"));
});
