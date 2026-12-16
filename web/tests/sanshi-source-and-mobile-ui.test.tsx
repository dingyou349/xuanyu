import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectOption } from "./helpers/select";

const mocks = vi.hoisted(() => ({
  calculate: vi.fn(),
  compute: vi.fn(),
  calendar: vi.fn(),
  qimen: vi.fn(),
}));

vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative: mocks.calculate }));
vi.mock("../src/platform/qimen/qimenWorkspace", () => ({
  resolveQimenCalendar: mocks.calendar,
  requestQimenWorkspacePan: mocks.qimen,
}));
vi.mock("../src/platform/sanshi/compute", () => ({ computeSanshiUnited: mocks.compute }));
vi.mock("../src/renderers/horary/DivinationTimeField", () => ({ DivinationTimeField: () => null }));
vi.mock("../src/components/CityPickerModal", () => ({
  CityPickerModal: ({ onConfirm }: any) => (
    <button type="button" onClick={() => onConfirm({ latitude: 31, longitude: 121, zone: "+08:00", fullName: "上海" })}>
      确认测试地点
    </button>
  ),
}));

import { SanShiUnitedPanel } from "../src/renderers/sanshi/SanShiUnitedPanel";

describe("三式同课异步源码联动", () => {
  const source = {
    kind: "sanshi",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male", options: { keep: "saved" } },
    result: {},
  };
  const props = { chart: source, dateStr: source.params.date, timeStr: source.params.time, zone: source.params.zone, lon: 120, lat: 30 };
  const astro = (marker: string) => ({ result: { chart: { isDiurnal: true, objects: [{ id: "Sun", sign: "Capricorn", marker }] } } });
  const taiyi = (marker: string) => ({ result: { palace16: [], kook: { text: marker } } });
  const ziwei = (marker: string) => ({
    result: { chart: { marker, houses: Array.from({ length: 12 }, () => ({ ganzi: "庚午", direction: [6, 15] })) } },
  });

  beforeEach(() => {
    mocks.calculate.mockReset();
    mocks.calendar.mockReset().mockImplementation(async ({ date, time }: any) => ({
      nongli: { birth: `${date} ${time}` },
      displaySolarTime: `${date} ${time}`,
    }));
    mocks.qimen.mockReset().mockResolvedValue({ pan: { selected: { marker: "同课奇门" } } });
    mocks.compute.mockReset().mockImplementation((input: any) => {
      const marker = input.chart?.result?.chart?.objects?.[0]?.marker;
      const backend = input.taiyiBackendPan?.kook?.text;
      return {
        ok: true,
        snapshot: `【概览】\n${marker || "无星历"} ${backend || "无后端太乙"}`,
        unavailable: [],
        yuejiangSource: marker ? "chart" : "zhongqi",
        taiyiSource: backend ? "backend" : "local",
        outerData: marker ? { housesByBranch: { 子: ["1"] }, starsByBranch: { 子: [marker] }, starsByBranchFull: { 子: [marker] } } : null,
      };
    });
  });

  it("时地变化后只使用同一课的星历、太乙、紫微和奇门，迟到的旧盘不会覆盖", async () => {
    const pending: Array<{ request: any; resolve: (value: any) => void }> = [];
    mocks.calculate.mockImplementation((request: any) => new Promise((resolve) => pending.push({ request, resolve })));
    const changingQimen: Array<(value: any) => void> = [];
    mocks.qimen.mockImplementation(() => new Promise((resolve) => changingQimen.push(resolve)));
    const workspace = vi.fn(), options = vi.fn();
    render(<SanShiUnitedPanel {...props} onWorkspaceChange={workspace} onOptionsChange={options} />);
    await waitFor(() => expect(pending).toHaveLength(3));
    await waitFor(() => expect(mocks.qimen).toHaveBeenCalledTimes(1));
    expect(pending.find((item) => item.request.kind === "astrology")?.request.params).toMatchObject({
      date: "1990-01-01", time: "12:00:00", zone: "+08:00", lat: 30, lon: 120,
    });
    expect(pending.find((item) => item.request.kind === "taiyi")?.request.params.options).toMatchObject({ style: 3, tn: 0, includeDisplayMetadata: true });
    expect(pending.find((item) => item.request.kind === "ziwei")?.request).toMatchObject({
      contractZiwei: true,
      params: { gender: "male", options: { timeAlg: 0, after23NewDay: true, lateZiHourUseNextDay: true } },
    });

    fireEvent.click(screen.getByRole("button", { name: "三式时间向后" }));
    await waitFor(() => expect(pending).toHaveLength(6));
    await waitFor(() => expect(changingQimen).toHaveLength(2));
    expect(workspace).toHaveBeenLastCalledWith(source, { date: "1990-01-01", time: "12:04:00", zone: "+08:00" });
    await act(async () => {
      pending.find((item) => item.request.kind === "astrology" && item.request.params.time === "12:04:00")!.resolve(astro("新星历"));
      pending.find((item) => item.request.kind === "taiyi" && item.request.params.time === "12:04:00")!.resolve(taiyi("新太乙"));
      pending.find((item) => item.request.kind === "ziwei" && item.request.params.time === "12:04:00")!.resolve(ziwei("新紫微"));
      changingQimen[1]({ pan: { selected: { marker: "同课奇门" } } });
    });
    await waitFor(() => expect(screen.getByLabelText("三式星曜外圈")).toHaveTextContent("新星历"));
    expect(mocks.compute.mock.calls.at(-1)?.[0].taiyiBackendPan.kook.text).toBe("新太乙");
    expect(mocks.compute.mock.calls.at(-1)?.[0].ziweiBackendChart.marker).toBe("新紫微");
    expect(mocks.compute.mock.calls.at(-1)?.[0].qimenCalendar).toMatchObject({
      nongli: { birth: "1990-01-01 12:04:00" },
      backendPan: { selected: { marker: "同课奇门" } },
    });
    await act(async () => {
      pending.find((item) => item.request.kind === "astrology" && item.request.params.time === "12:00:00")!.resolve(astro("旧星历"));
      pending.find((item) => item.request.kind === "taiyi" && item.request.params.time === "12:00:00")!.resolve(taiyi("旧太乙"));
      pending.find((item) => item.request.kind === "ziwei" && item.request.params.time === "12:00:00")!.resolve(ziwei("旧紫微"));
      changingQimen[0]({ pan: { selected: { marker: "旧奇门" } } });
    });
    expect(screen.getByLabelText("三式星曜外圈")).toHaveTextContent("新星历");
    expect(mocks.compute.mock.calls.at(-1)?.[0].taiyiBackendPan.kook.text).toBe("新太乙");
    expect(mocks.compute.mock.calls.at(-1)?.[0].qimenCalendar.backendPan.selected.marker).toBe("同课奇门");

    fireEvent.click(screen.getByRole("button", { name: "三式选择地点" }));
    fireEvent.click(screen.getByRole("button", { name: "确认测试地点" }));
    expect(workspace).toHaveBeenLastCalledWith(source, expect.objectContaining({ latitude: 31, longitude: 121, cityName: "上海" }));
    await waitFor(() => expect(pending).toHaveLength(9));
    expect(pending[6].request.params).toMatchObject({ time: "12:04:00" });
    expect(screen.queryByLabelText("三式星曜外圈")).toBeNull();
  });
});

describe("三式移动端工作台与设置抽屉", () => {
  const chart = {
    kind: "sanshi",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male", options: {} },
    result: {},
  };

  beforeEach(() => {
    mocks.calculate.mockReset().mockRejectedValue(new Error("offline"));
    mocks.calendar.mockReset().mockRejectedValue(new Error("offline"));
    mocks.qimen.mockReset();
    mocks.compute.mockReset().mockImplementation(() => ({
      ok: true,
      snapshot: "【概览】\n联合盘\n【太乙】\n太乙概览\n【太乙十六宫】\n十六宫内容",
      unavailable: [],
      yuejiangSource: "zhongqi",
      taiyiSource: "local",
    }));
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query,
      matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
  });

  afterEach(() => {
    localStorage.removeItem("horosa.sidebar.collapse.v1");
    vi.unstubAllGlobals();
  });

  it("手机先显示联合盘，参数与判读抽屉保留当前状态", async () => {
    const onOptionsChange = vi.fn(), onWorkspaceChange = vi.fn();
    render(
      <SanShiUnitedPanel
        chart={chart}
        dateStr="1990-01-01"
        timeStr="12:00:00"
        zone="+08:00"
        lon={120}
        lat={30}
        onOptionsChange={onOptionsChange}
        onWorkspaceChange={onWorkspaceChange}
      />,
    );

    expect(screen.getByTestId("sanshi-stage")).toHaveAttribute("aria-busy", "true");
    expect(await screen.findByLabelText("三式合一盘面")).toBeVisible();
    expect(screen.queryByRole("dialog", { name: "三式合一参数" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "放大盘面" }));
    expect(screen.getByRole("button", { name: "适合屏幕" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "三式合一参数" }));
    let settings = screen.getByRole("dialog", { name: "三式合一参数" });
    const skyOptions = within(settings).getByRole("button", { name: "星盘显示" });
    expect(skyOptions).toHaveAttribute("aria-expanded", "false");
    expect(skyOptions).toHaveTextContent("回归黄道");
    expect(within(settings).queryByRole("combobox", { name: "三式黄道" })).toBeNull();
    fireEvent.click(skyOptions);
    expect(within(settings).getByRole("combobox", { name: "三式黄道" })).toBeVisible();
    chooseSelectOption("三式性别", "女");
    await waitFor(() => expect(onOptionsChange).toHaveBeenLastCalledWith(chart, expect.objectContaining({ sex: 0 })));
    fireEvent.click(within(settings).getByRole("button", { name: "三式选择地点" }));
    fireEvent.click(screen.getByRole("button", { name: "确认测试地点" }));
    expect(onWorkspaceChange).toHaveBeenLastCalledWith(chart, expect.objectContaining({ cityName: "上海", latitude: 31 }));
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "三式合一参数" }));
    settings = screen.getByRole("dialog", { name: "三式合一参数" });
    expect(within(settings).getByRole("button", { name: "星盘显示" })).toHaveAttribute("aria-expanded", "true");
    expect(within(settings).getByRole("combobox", { name: "三式性别" })).toHaveTextContent("女");
    const location = within(settings).getByRole("button", { name: "三式选择地点" });
    expect(location).toBeVisible();
    expect(location).toHaveTextContent("上海");
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));

    fireEvent.click(screen.getByRole("button", { name: "三式合一判读" }));
    let details = screen.getByRole("dialog", { name: "三式合一判读" });
    fireEvent.click(within(details).getByRole("tab", { name: "太乙" }));
    fireEvent.click(within(details).getByRole("tab", { name: "十六宫" }));
    expect(await within(details).findByText("十六宫内容")).toBeVisible();
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "三式合一判读" }));
    details = screen.getByRole("dialog", { name: "三式合一判读" });
    expect(within(details).getByRole("tab", { name: "十六宫" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(details, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "三式合一判读" })).toBeNull();
  });
});
