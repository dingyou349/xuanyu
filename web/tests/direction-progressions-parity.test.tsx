import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AstroUnifiedProgressionPanel, SecondaryProgressionPanel } from "../src/direction/AstroUnifiedProgressionPanel";
import { SwissProgressionPanel } from "../src/direction/AstroSwissOriginalPanels";
import { AstroDeclinationOriginalPanel } from "../src/direction/AstroDeclinationOriginalPanel";
import { AstroSiderealProgressionPanel } from "../src/direction/AstroSiderealProgressionPanel";
import {
  __resetTechniqueSnapshots,
  loadTechniqueSnapshot,
  resolveTechniqueSnapshotForChart,
} from "../src/ai/techniqueSnapshots";
import { sourceSignature } from "../src/ai/sourceIdentity";
import { writeAstroMeaning } from "../src/renderers/astroSettings/astroMeaningStore";
import {setProgressionTime} from "./helpers/progressionTime";
import {chooseSelectOption,chooseSelectValue} from "./helpers/select";

// 恒星制一级页签由规范实现 AstroSiderealProgressionPanel 承载（见 direction-original-three-panels 套件）；
// 本套件直接验证新统一面板本体，避免把两套实现的标题混为一谈。
const SiderealPanelUnderTest = (props: any) => <AstroUnifiedProgressionPanel mode="sidereal" {...props} />;

const native = vi.hoisted(() => ({
  enabled: true,
  invoke: vi.fn(),
  chart: vi.fn(),
}));

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => native.enabled,
  invokeUniversalBackendRpc: native.invoke,
  calculateChartNative: native.chart,
}));

const mockNatalObjects = [
  { id: "Sun", lon: 280.111111, sign: "射手", signlon: 10.11 },
  { id: "Moon", lon: 125.8, sign: "天蝎", signlon: 5.8 },
  { id: "Mercury", lon: 295.3, sign: "射手", signlon: 17.45 },
  { id: "Venus", lon: 268.5, sign: "天蝎", signlon: 0.05 },
  { id: "Mars", lon: 215.1, sign: "双鱼", signlon: 8.82 },
  { id: "Jupiter", lon: 85.0, sign: "狮子", signlon: 24.69 },
  { id: "Saturn", lon: 355.0, sign: "双子", signlon: 16.72 },
  { id: "Asc", lon: 100.5, sign: "牡羊", signlon: 11.9 },
  { id: "MC", lon: 10.0, sign: "摩羯", signlon: 0.19 },
];

const mockChart = {
  params: {
    name: "李晓敏",
    pos: "黄岩区",
    date: "2003/11/28",
    time: "16:30:00",
    zone: "+08:00",
    lat: "28n39",
    lon: "121e15",
    hsys: 10,
    zodiacal: 0,
    isDiurnal: true,
  },
  result: {
    chart: {
      isDiurnal: true,
      objects: mockNatalObjects,
      houses: [
        { id: "House1", lon: 100.5 },
        { id: "House2", lon: 130.0 },
        { id: "House3", lon: 160.0 },
        { id: "House4", lon: 190.0 },
        { id: "House5", lon: 220.0 },
        { id: "House6", lon: 250.0 },
        { id: "House7", lon: 280.5 },
        { id: "House8", lon: 310.0 },
        { id: "House9", lon: 340.0 },
        { id: "House10", lon: 10.0 },
        { id: "House11", lon: 40.0 },
        { id: "House12", lon: 70.0 },
      ],
    },
  },
};

const mockProgResponse = {
  ageDays: 8357.8,
  target: {date:"2026-10-17",time:"12:00:00"},
  zodiacal: "Sidereal",
  siderealAyanamsa: "lahiri",
  ayanamsaValue: 24.015,
  methods: [
    {
      method: "secondary",
      label: "Secondary Progression",
      jd: 2452995.07,
      progressedDate: {
        date: "2003-12-21",
        time: "13:41:24",
        timeFull: "13:41:24",
        datetime: "2003-12-21 13:41:24",
      },
      positions: [
        { id: "Sun", lon: 245.01, sign: "射手", signlon: 5.01, speed: 1.0186, lonspeed: 1.0186 },
        { id: "Moon", lon: 214.49, sign: "天蝎", signlon: 4.49, speed: 14.974, lonspeed: 14.974 },
        { id: "Mercury", lon: 257.45, sign: "射手", signlon: 17.45, speed: -0.6828, lonspeed: -0.6828 },
        { id: "Venus", lon: 210.05, sign: "天蝎", signlon: 0.05, speed: 1.2346, lonspeed: 1.2346 },
        { id: "Mars", lon: 338.82, sign: "双鱼", signlon: 8.82, speed: 0.5882, lonspeed: 0.5882 },
        { id: "Jupiter", lon: 144.69, sign: "狮子", signlon: 24.69, speed: 0.0436, lonspeed: 0.0436 },
        { id: "Saturn", lon: 76.72, sign: "双子", signlon: 16.72, speed: -0.08, lonspeed: -0.08 },
        { id: "Asc", lon: 11.9, sign: "牡羊", signlon: 11.9, speed: 0.0, lonspeed: 0.0 },
        { id: "MC", lon: 270.19, sign: "摩羯", signlon: 0.19, speed: 0.0, lonspeed: 0.0 },
      ],
      aspectsToNatal: [
        { a: "Sun", b: "Mercury", aspect: 60, orb: 0.141 },
        { a: "Venus", b: "Mars", aspect: 90, orb: 0.192 },
      ],
    },
    {
      method: "tertiary",
      label: "Tertiary Progression",
      jd: 2453200.0,
      progressedDate: {
        date: "2004-03-15",
        time: "10:00:00",
        datetime: "2004-03-15 10:00:00",
      },
      positions: [
        { id: "Sun", lon: 350.0, sign: "双鱼", signlon: 20.0, speed: 1.0, lonspeed: 1.0 },
      ],
      aspectsToNatal: [],
    },
    {
      method: "minor",
      label: "Minor Progression",
      jd: 2453500.0,
      progressedDate: {
        date: "2005-01-01",
        time: "08:00:00",
        datetime: "2005-01-01 08:00:00",
      },
      positions: [
        { id: "Sun", lon: 280.0, sign: "摩羯", signlon: 10.0, speed: 1.0, lonspeed: 1.0 },
      ],
      aspectsToNatal: [],
    },
  ],
};

beforeEach(() => {
  localStorage.removeItem("horosa.direction.settings.v1");
  __resetTechniqueSnapshots();
  native.enabled = true;
  native.invoke.mockReset().mockResolvedValue(mockProgResponse);
  native.chart.mockReset().mockResolvedValue(mockChart);
});

describe("AstroUnifiedProgressionPanel 对齐星阙端功能", () => {
  it.each([
    ["旧档案顶层字段", {ayanamsa:"raman"}, "raman"],
    ["旧档案嵌套字段", {options:{ayanamsa:"raman"}}, "raman"],
    ["当前字段", {siderealAyanamsa:"krishnamurti"}, "krishnamurti"],
  ])("桌面恒星推运在请求与双盘重算中继承%s", async (_label, fields, selected) => {
    const chart = {...mockChart, params:{...mockChart.params, zodiacal:1, ...fields}};
    render(<AstroUnifiedProgressionPanel mode="sidereal" chart={chart} />);
    await screen.findByRole("table", {name:"恒星制推运位置"});
    await waitFor(() => expect(native.chart).toHaveBeenCalledTimes(2));
    expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({
      method:"progressions", params:expect.objectContaining({siderealAyanamsa:selected, zodiacal:1}),
    }));
    for (const [request] of native.chart.mock.calls) {
      expect(request.params).toMatchObject({siderealAyanamsa:selected, zodiacal:1});
    }
  });

  it.each(["tropical", "sidereal"] as const)("%s 不完整的推运响应提示错误并可重试", async mode => {
    const incomplete = structuredClone(mockProgResponse);
    delete (incomplete.methods[0] as any).progressedDate;
    native.invoke.mockResolvedValueOnce(incomplete).mockResolvedValue(mockProgResponse);
    const tableName = mode === "sidereal" ? "恒星制推运位置" : "推运位置";
    render(<AstroUnifiedProgressionPanel mode={mode} chart={mockChart} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("推运结果不完整，请重试");
    expect(screen.queryByRole("table", {name:tableName})).toBeNull();
    fireEvent.click(screen.getByRole("button", {name:"确定"}));
    expect(await screen.findByRole("table", {name:tableName})).toBeTruthy();
  });

  it("刷新返回不完整结果时不保留旧快照或发布部分结果", async () => {
    render(<SecondaryProgressionPanel chart={mockChart} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart("prog", mockChart)).not.toBeNull());
    const incomplete = structuredClone(mockProgResponse);
    incomplete.methods = incomplete.methods.slice(0, 1);
    native.invoke.mockResolvedValueOnce(incomplete);
    const detail = {module:"prog", snapshotText:""};
    await act(async () => {
      window.dispatchEvent(new CustomEvent("xuanyu:refresh-module-snapshot", {detail}));
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    expect(resolveTechniqueSnapshotForChart("prog", mockChart)).toBeNull();
    expect(detail.snapshotText).toBe("");
  });

  it("位置表按原返回顺序显示实际核心星体，使用参考标题、字形和缺失速度", async () => {
    const response = structuredClone(mockProgResponse);
    response.methods[0].positions = [response.methods[0].positions[1], {...response.methods[0].positions[0], lonspeed:undefined as any},
      {id:"Uranus", lon:10, sign:"牡羊", signlon:10, speed:0, lonspeed:0}];
    native.invoke.mockResolvedValue(response);
    render(<SecondaryProgressionPanel chart={mockChart} />);
    const table = await screen.findByRole("table", {name:"推运位置"});
    expect(within(table).getByText("推运位置")).toBeTruthy();
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(rows.map(row => row.querySelectorAll("td")[0].textContent)).toEqual(["月 月", "日 日"]);
    expect(rows[1].querySelectorAll("td")[2].textContent).toBe("-");
    expect(rows[0].querySelector('[data-planet-id="Moon"] title')?.textContent).toBe("月");
    expect(screen.getByText(/一日行一年折算/)).toBeTruthy();
  });

  it("推运表星体释义遵循全局开关", async () => {
    writeAstroMeaning(true);
    render(<SecondaryProgressionPanel chart={mockChart} />);
    const table = await screen.findByRole("table", {name:"推运位置"});
    fireEvent.focus(within(table).getByRole("button", {name:"太阳释义"}));
    expect(screen.getByRole("tooltip").textContent).toContain("只有我，没有对立");
    act(() => writeAstroMeaning(false));
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it.each([
    ["tropical", "prog"],
    ["sidereal", "vedicprog"],
  ] as const)("%s 刷新快照重新取数并在失败时使旧结果失效", async (mode, module) => {
    render(<AstroUnifiedProgressionPanel mode={mode} chart={mockChart} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart(module, mockChart)).not.toBeNull());
    const refreshed = structuredClone(mockProgResponse);
    refreshed.methods[1].progressedDate.datetime = "2005-03-15 10:00:00";
    native.invoke.mockClear().mockResolvedValueOnce(refreshed);
    const detail = {module, snapshotText: ""};
    window.dispatchEvent(new CustomEvent("xuanyu:refresh-module-snapshot", {detail}));
    await waitFor(() => expect(detail.snapshotText).toContain("2005-03-15 10:00:00"));
    expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({method:"progressions"}));
    expect(resolveTechniqueSnapshotForChart(module, mockChart)?.content).toBe(detail.snapshotText.trim());
    fireEvent.click(screen.getByRole("radio", {name:"三次推运"}));
    expect(resolveTechniqueSnapshotForChart(module, mockChart)?.content).toBe(detail.snapshotText.trim());
    expect(resolveTechniqueSnapshotForChart(module, mockChart)?.meta?.method).toBe("tertiary");

    native.invoke.mockRejectedValueOnce(new Error("offline"));
    const failed = {module, snapshotText: ""};
    window.dispatchEvent(new CustomEvent("xuanyu:refresh-module-snapshot", {detail:failed}));
    await waitFor(() => expect(resolveTechniqueSnapshotForChart(module, mockChart)).toBeNull());
    expect(failed.snapshotText).toBe("");
    fireEvent.click(screen.getByRole("radio", {name:"三次推运"}));
    expect(resolveTechniqueSnapshotForChart(module, mockChart)).toBeNull();
  });

  it.each([
    ["普通", "prog"],
    ["恒星", "vedicprog"],
  ] as const)("手机%s推运刷新快照并丢弃过期结果", async (kind, module) => {
    const panel = kind === "普通"
      ? <SwissProgressionPanel chart={mockChart} chartParams={mockChart.params} initialTargetMode="date" />
      : <AstroSiderealProgressionPanel chart={mockChart} chartParams={mockChart.params} />;
    render(panel);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart(module, mockChart)).not.toBeNull());
    const fresh = structuredClone(mockProgResponse);
    fresh.methods[1].progressedDate.datetime = "2005-03-15 10:00:00";
    native.invoke.mockResolvedValueOnce(fresh);
    const detail = {module, snapshotText:""};
    window.dispatchEvent(new CustomEvent("xuanyu:refresh-module-snapshot", {detail}));
    await waitFor(() => expect(detail.snapshotText).toContain("2005-03-15 10:00:00"));
    expect(resolveTechniqueSnapshotForChart(module, mockChart)?.content).toBe(detail.snapshotText.trim());

    if (kind === "普通") chooseSelectValue("推运方法", "tertiary");
    else fireEvent.click(screen.getByRole("radio", {name:/三次推运/}));
    expect(resolveTechniqueSnapshotForChart(module, mockChart)?.content).toBe(detail.snapshotText.trim());
    expect(resolveTechniqueSnapshotForChart(module, mockChart)?.meta?.method).toBe("tertiary");

    native.invoke.mockRejectedValueOnce(new Error("offline"));
    const failed = {module, snapshotText:""};
    window.dispatchEvent(new CustomEvent("xuanyu:refresh-module-snapshot", {detail:failed}));
    await waitFor(() => expect(resolveTechniqueSnapshotForChart(module, mockChart)).toBeNull());
    if (kind === "普通") chooseSelectValue("推运方法", "minor");
    else fireEvent.click(screen.getByRole("radio", {name:/小推运/}));
    expect(resolveTechniqueSnapshotForChart(module, mockChart)).toBeNull();

    let finish!: (value: typeof mockProgResponse) => void;
    native.invoke.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const stale = {module, snapshotText:""};
    window.dispatchEvent(new CustomEvent("xuanyu:refresh-module-snapshot", {detail:stale}));
    setProgressionTime(kind === "普通" ? "推运" : "恒星推运", "2030-06-15");
    await waitFor(() => expect(resolveTechniqueSnapshotForChart(module, mockChart)?.content).toContain("2030-06-15"));
    await act(async () => { finish(fresh); });
    expect(stale.snapshotText).toBe("");
    expect(resolveTechniqueSnapshotForChart(module, mockChart)?.content).toContain("2030-06-15");
  });

  it("手机普通推运按年龄计算时使用结果中的目标时刻并保持普通推运快照键", async () => {
    const siderealChart = {...mockChart, params:{...mockChart.params, zodiacal:1}};
    const response = {...structuredClone(mockProgResponse), target:{date:"2029-11-28",time:"10:12:00"}};
    native.invoke.mockResolvedValue(response);
    render(<SwissProgressionPanel chart={siderealChart} chartParams={siderealChart.params} snapshotModule="prog" />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart("prog", siderealChart)?.content)
      .toContain("目标日期：2029-11-28 10:12:00"));
    expect(resolveTechniqueSnapshotForChart("vedicprog", siderealChart)).toBeNull();
    const fresh = {...response, target:{date:"2029-11-28",time:"10:13:00"}};
    native.invoke.mockResolvedValueOnce(fresh);
    const detail = {module:"prog",snapshotText:""};
    window.dispatchEvent(new CustomEvent("xuanyu:refresh-module-snapshot", {detail}));
    await waitFor(() => expect(detail.snapshotText).toContain("目标日期：2029-11-28 10:13:00"));
    expect(native.invoke).toHaveBeenLastCalledWith("astro_predictive_native",
      expect.objectContaining({params:expect.objectContaining({targetAge:expect.any(Number)})}));
  });

  it.each(["普通", "恒星"] as const)("手机%s推运显示真实 lonspeed 和中文星座", async kind => {
    const response = structuredClone(mockProgResponse);
    response.methods[0].positions = [
      {id:"Sun",lon:317.93746,sign:"Aquarius",signlon:17.93746,lonspeed:-0.6828},
      {id:"Asc",lon:1,sign:"Aries",signlon:1,lonspeed:0},
    ] as any;
    native.invoke.mockResolvedValue(response);
    render(kind === "普通"
      ? <SwissProgressionPanel chart={mockChart} chartParams={mockChart.params} initialTargetMode="date" />
      : <AstroSiderealProgressionPanel chart={mockChart} chartParams={mockChart.params} />);
    const table = await screen.findByRole("table", {name:kind === "普通" ? "瑞士星历推进行星表" : "恒星制推运位置"});
    const sun = within(table).getByRole("row", {name:/太阳/});
    expect(sun).toHaveTextContent(kind === "普通" ? "水瓶" : "宝瓶");
    expect(sun).toHaveTextContent(kind === "普通" ? "-0.6828°/日" : "-0.68280°/日");
    expect(sun).toHaveTextContent(/ R/);
    expect(within(table).getByRole("row", {name:/上升点/})).toHaveTextContent(kind === "普通" ? "0.0000°/日" : "0.00000°/日");
  });

  it.each([
    ["tropical", "prog"],
    ["sidereal", "vedicprog"],
  ] as const)("%s 不让旧刷新覆盖更改目标后的快照", async (mode, module) => {
    render(<AstroUnifiedProgressionPanel mode={mode} chart={mockChart} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart(module, mockChart)).not.toBeNull());
    let finish!: (value: typeof mockProgResponse) => void;
    native.invoke.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const detail = {module, snapshotText:""};
    window.dispatchEvent(new CustomEvent("xuanyu:refresh-module-snapshot", {detail}));
    setProgressionTime(mode === "sidereal" ? "恒星推运" : "推运", "2030-06-15");
    await waitFor(() => expect(resolveTechniqueSnapshotForChart(module, mockChart)?.content).toContain("2030-06-15"));
    await act(async () => { finish(mockProgResponse); });
    expect(detail.snapshotText).toBe("");
    expect(resolveTechniqueSnapshotForChart(module, mockChart)?.content).toContain("2030-06-15");
  });

  it("恒星双盘等待同一命主的恒星本命盘，不混用回归或旧命主", async () => {
    let finishNatal!: (value: typeof mockChart) => void;
    native.chart.mockImplementation(({name}: any) => name === '恒星本命盘'
      ? new Promise(resolve => { finishNatal = resolve; }) : Promise.resolve(mockChart));
    const view = render(<SiderealPanelUnderTest chart={mockChart} />);
    await screen.findByText(/22\.88 岁/);
    await waitFor(() => expect(native.chart).toHaveBeenCalledWith(expect.objectContaining({name:'恒星本命盘'})));
    expect(screen.queryByTestId('sidereal-native-wheel')).toBeNull();
    await act(async () => finishNatal(mockChart));
    await screen.findByTestId('sidereal-native-wheel');
    view.rerender(<SiderealPanelUnderTest chart={{...mockChart, params:{...mockChart.params,date:'2004/11/28'}}} />);
    await screen.findByText(/22\.88 岁/);
    expect(screen.queryByTestId('sidereal-native-wheel')).toBeNull();
  });
  it("恒星本命盘失败时可通过计算按钮重试", async () => {
    let natalCalls = 0;
    native.chart.mockImplementation(({name}: any) => {
      if (name !== '恒星本命盘') return Promise.resolve(mockChart);
      return ++natalCalls === 1 ? Promise.reject(new Error('offline')) : Promise.resolve(mockChart);
    });
    render(<SiderealPanelUnderTest chart={mockChart} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('恒星本命盘计算失败');
    fireEvent.click(screen.getByRole('button', {name:'确定'}));
    await screen.findByTestId('sidereal-native-wheel');
    expect(natalCalls).toBe(2);
  });
  it("保存月长并在普通、赤纬、恒星推运间共享", async () => {
    const view = render(<SecondaryProgressionPanel chart={mockChart} />);
    fireEvent.click(screen.getByRole("radio", { name: "小推运" }));
    chooseSelectOption("月长算法", "恒星月每年");
    view.unmount();
    const declination = render(<AstroDeclinationOriginalPanel chart={mockChart} />);
    fireEvent.click(screen.getByRole("radio", { name: "小推运" }));
    expect(screen.getByRole("combobox", {name:"月长算法"})).toHaveTextContent("恒星月每年");
    declination.unmount();
    const sidereal = render(<AstroSiderealProgressionPanel chart={mockChart} />);
    expect(screen.getByRole("combobox", {name:"小推运月长算法"})).toHaveAttribute("data-value", "sidereal");
    sidereal.unmount();
    render(<SecondaryProgressionPanel chart={mockChart} />);
    fireEvent.click(screen.getByRole("radio", { name: "小推运" }));
    expect(screen.getByRole("combobox", {name:"月长算法"})).toHaveTextContent("恒星月每年");
  });

  it("真实推运结果可供 AI 快照读取，换盘时不把旧结果写成新命主", async () => {
    let next!: (value: typeof mockProgResponse) => void;
    native.invoke.mockResolvedValueOnce(mockProgResponse).mockReturnValueOnce(new Promise((resolve) => { next = resolve; }));
    const view = render(<SecondaryProgressionPanel chart={mockChart} />);
    await waitFor(() => expect(loadTechniqueSnapshot("prog")?.content).toContain("2004-03-15"));
    const oldContent = loadTechniqueSnapshot("prog")!.content;
    const nextChart = { ...mockChart, params: { ...mockChart.params, name: "另一位", date: "2004/11/28" } };
    view.rerender(<SecondaryProgressionPanel chart={nextChart} />);
    expect(screen.queryByText(/22\.88 岁/)).toBeNull();
    expect(loadTechniqueSnapshot("prog")!.content).toBe(oldContent);
    const nextResult = structuredClone(mockProgResponse);
    nextResult.methods[1].progressedDate.date = "2005-03-15";
    nextResult.methods[1].progressedDate.datetime = "2005-03-15 10:00:00";
    await act(async () => { next(nextResult); });
    await waitFor(() => expect(loadTechniqueSnapshot("prog")?.content).toContain("2005-03-15"));
  });

  it("推运快照按本命来源绑定，换盘或重算期间不继续使用旧结果", async () => {
    const view = render(<AstroUnifiedProgressionPanel mode="tropical" chart={mockChart} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart("prog", mockChart)).not.toBeNull());
    expect(loadTechniqueSnapshot("prog")?.meta?.sourceSignature).toBe(sourceSignature(mockChart));

    const changed = { ...mockChart, params: { ...mockChart.params, lon: "121e16" } };
    view.rerender(<AstroUnifiedProgressionPanel mode="tropical" chart={changed} />);
    expect(resolveTechniqueSnapshotForChart("prog", changed)).toBeNull();
    expect(loadTechniqueSnapshot("prog")?.invalidated).toBe(true);
  });

  it("实际移动端推运组件也写入同一来源签名并在换盘时失效", async () => {
    const view = render(<SwissProgressionPanel chart={mockChart} chartParams={mockChart.params} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart("prog", mockChart)).not.toBeNull());
    expect(loadTechniqueSnapshot("prog")?.meta?.sourceSignature).toBe(sourceSignature(mockChart));

    const changed = { ...mockChart, params: { ...mockChart.params, lon: "121e16" } };
    view.rerender(<SwissProgressionPanel chart={changed} chartParams={changed.params} />);
    expect(resolveTechniqueSnapshotForChart("prog", changed)).toBeNull();
    expect(loadTechniqueSnapshot("prog")?.invalidated).toBe(true);
  });
  it("将真实后端英文星座显示为参考端中文星座", async () => {
    const response = structuredClone(mockProgResponse);
    response.methods[0].positions[0] = { id: "Sun", lon: 317.93746, sign: "Aquarius", signlon: 17.93746, speed: 1.01288, lonspeed: 1.01288 };
    response.methods[0].positions[1] = { id: "Moon", lon: 169.39, sign: "Virgo", signlon: 19.39, speed: 13, lonspeed: 13 };
    native.invoke.mockResolvedValue(response);
    render(<SecondaryProgressionPanel chart={mockChart} />);
    expect(await screen.findByText("宝瓶 17.94°")).toBeTruthy();
    expect(screen.getByText("室女 19.39°")).toBeTruthy();
  });

  it("推运盘尚未返回时不把本命盘冒充推运盘", async () => {
    native.chart.mockImplementation(() => new Promise(() => {}));
    render(<SecondaryProgressionPanel chart={mockChart} />);
    await screen.findByText(/22\.88 岁/);
    expect(screen.queryByTestId("sidereal-native-wheel")).toBeNull();
    expect(screen.getByText("正在计算推运…")).toBeTruthy();
  });

  it("推运盘取盘失败后，计算按钮可以重试", async () => {
    native.chart.mockRejectedValueOnce(new Error("临时故障")).mockResolvedValue(mockChart);
    render(<SecondaryProgressionPanel chart={mockChart} />);
    expect(await screen.findByText("推运盘计算失败，请检查服务连接。")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "确定" }));
    expect(await screen.findByTestId("sidereal-native-wheel")).toBeTruthy();
    expect(native.chart).toHaveBeenCalledTimes(2);
  });

  it("重试的排盘尚未返回时，相同推运结果不会再发起一次排盘", async () => {
    let finishRetry!: (chart: typeof mockChart) => void;
    native.invoke.mockImplementation(async () => structuredClone(mockProgResponse));
    native.chart.mockRejectedValueOnce(new Error("临时故障"));
    native.chart.mockImplementation(() => new Promise(resolve => { finishRetry ??= resolve; }));
    render(<SecondaryProgressionPanel chart={mockChart} />);
    await screen.findByText("推运盘计算失败，请检查服务连接。");
    fireEvent.click(screen.getByRole("button", { name: "确定" }));
    await waitFor(() => expect(native.invoke).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(native.chart.mock.calls.length).toBeGreaterThanOrEqual(2));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); });
    expect(native.chart).toHaveBeenCalledTimes(2);
    await act(async () => finishRetry(mockChart));
    expect(await screen.findByTestId("sidereal-native-wheel")).toBeTruthy();
  });

  it("双盘显示命盘实际宫制名称", async () => {
    render(<SecondaryProgressionPanel chart={{ ...mockChart, params: { ...mockChart.params, hsys: 1 } }} />);
    expect(await screen.findByText(/回归黄道，Alcabitus/)).toBeTruthy();
  });

  it("月长快速切换时，较晚返回的旧请求不能覆盖新结果", async () => {
    let resolveOld!: (value: typeof mockProgResponse) => void;
    const old = new Promise<typeof mockProgResponse>((resolve) => { resolveOld = resolve; });
    native.invoke.mockReturnValueOnce(old).mockResolvedValue({ ...mockProgResponse, ageDays: 9000 });
    render(<SecondaryProgressionPanel chart={mockChart} />);
    fireEvent.click(screen.getByRole("radio", { name: "小推运" }));
    chooseSelectOption("月长算法", "恒星月每年");
    expect(await screen.findByText(/24\.64 岁/)).toBeTruthy();
    await act(async () => { resolveOld(mockProgResponse); await old; });
    expect(screen.queryByText(/22\.88 岁/)).toBeNull();
    expect(screen.getByText(/24\.64 岁/)).toBeTruthy();
  });

  it("恒星推运：右栏时间控制和年龄显示正确，并向原生传递 zodiacal: 1", async () => {
    render(<SiderealPanelUnderTest chart={mockChart} />);

    // 验证恒星标题（月长算法仅在选择小推运时出现）
    expect(screen.getByRole("region", {name:"恒星推运控制"})).toBeTruthy();
    expect(screen.getByRole("button", {name:"恒星推运目标时间"})).toBeTruthy();
    expect(screen.queryByRole("combobox", {name:"月长算法"})).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "小推运" }));
    expect(screen.getByRole("combobox", {name:"月长算法"})).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "二次推运" }));
    expect(screen.getByRole("button", { name: "确定" })).toBeTruthy();

    // 验证原生调用
    await waitFor(() => {
      expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native", {
        method: "progressions",
        params: expect.objectContaining({
          zodiacal: 1,
          minorVariant: "synodic",
          orb: 1.5,
        }),
      });
    });

    // 验证年龄天数
    expect(await screen.findByText(/22\.88 岁/)).toBeTruthy();

    // 验证三项推运子选项卡
    expect(screen.getByRole("radio", { name: "二次推运" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "三次推运" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "小推运" })).toBeTruthy();

    // 验证右侧推进位置表与相位表
    expect(await screen.findByRole("table", { name: "恒星制推运位置" })).toBeTruthy();
    expect(screen.getByRole("table", { name: "恒星制推运对本命相位" })).toBeTruthy();

    // 验证位置表格内容
    expect(screen.getByText("射手 5.01°")).toBeTruthy();
    expect(screen.getByText("1.0186")).toBeTruthy();

    // 验证推运时刻副标题
    expect(screen.getByText(/推运时刻 2003-12-21 13:41.*一日行一年折算/)).toBeTruthy();

    // 参考端恒星推运重取本命时不带记录姓名与地点，仍显示坐标。
    expect(screen.queryByText("李晓敏")).toBeNull();
    expect(screen.queryByText("黄岩区")).toBeNull();
    expect(screen.getByText(/经度：121e15/)).toBeTruthy();
    expect(within(screen.getByTestId("sidereal-native-wheel")).getByText(/恒星黄道/)).toBeTruthy();
  });

  it("推运（回归黄道）：不显示恒星前缀标题，并向原生传递 zodiacal: 0", async () => {
    native.invoke.mockResolvedValueOnce({
      ...mockProgResponse,
      zodiacal: "Tropical",
    });

    render(<SecondaryProgressionPanel chart={mockChart} />);

    // 回归黄道推运顶栏无「恒星推运（Sidereal）」前缀
    expect(screen.queryByText("恒星推运（Sidereal）")).toBeNull();

    await waitFor(() => {
      expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native", {
        method: "progressions",
        params: expect.objectContaining({
          zodiacal: 0,
        }),
      });
    });

    // 验证左侧双盘显示回归黄道元数据
    expect(await screen.findByText(/回归黄道/)).toBeTruthy();
  });

  it("切换三次推运与小推运子页签，动态切换折算口径与图表刷新", async () => {
    render(<SiderealPanelUnderTest chart={mockChart} />);
    await screen.findByText(/22\.88 岁/);

    // 切换到三次推运
    const tertiaryTab = screen.getByRole("radio", { name: "三次推运" });
    fireEvent.click(tertiaryTab);

    // 验证折算口径更新为日行一月
    expect(await screen.findByText(/日行一月/)).toBeTruthy();

    // 切换到小推运
    const minorTab = screen.getByRole("radio", { name: "小推运" });
    fireEvent.click(minorTab);

    // 验证折算口径更新为月行一年
    expect(await screen.findByText(/月行一年/)).toBeTruthy();
  });
});
