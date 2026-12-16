import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const api = vi.hoisted(() => ({
  mode: "inspector" as "inspector" | "mobile" | "settings" | "toggle" | "restore",
  pc: vi.fn(),
  chart: vi.fn(),
}));

vi.mock("../src/hooks/useDesktopLayout", async (original) => {
  const actual = await original<typeof import("../src/hooks/useDesktopLayout")>();
  return {
    ...actual,
    useDesktopLayout: () => (api.mode === "settings" || api.mode === "toggle" ? true : actual.useDesktopLayout()),
  };
});

vi.mock("../src/platform/tauriBridge", async (original) => ({
  ...(await original<typeof import("../src/platform/tauriBridge")>()),
  pcOperation: (...args: unknown[]) => api.pc(...args),
  calculateChartNative: (...args: unknown[]) => api.chart(...args),
}));

vi.mock("../src/renderers/astro/AstroWheel", async (original) => {
  const actual = await original<typeof import("../src/renderers/astro/AstroWheel")>();
  return {
    ...actual,
    AstroWheel: (props: any) => {
      if (api.mode === "inspector" || api.mode === "restore") return <div>轮盘</div>;
      if (api.mode === "mobile") return <div aria-label="单轮盘">{props.chartData.result.chart.objects[0].lon}</div>;
      if (api.mode === "settings") {
        return (
          <div
            aria-label="测试轮盘"
            data-lines={String(props.settings.showAspectLines)}
            data-aspects={JSON.stringify(props.settings.referenceAspects.enabled)}
          />
        );
      }
      return <actual.AstroWheel {...props} />;
    },
  };
});

vi.mock("../src/renderers/astro/AstroInfoDeck", async (original) => {
  const actual = await original<typeof import("../src/renderers/astro/AstroInfoDeck")>();
  return {
    ...actual,
    AstroInfoDeck: (props: any) => {
      if (api.mode === "mobile") {
        const [tab, setTab] = useState(props.initialTab || "info");
        return (
          <div aria-label="单盘信息">
            <span>星位 {props.chartData.result.chart.objects[0].lon}</span>
            <div role="tablist" aria-label="单盘判读页签">
              {[["info", "信息"], ["aspects", "相位"], ["planets", "行星"]].map(([id, name]) => (
                <button type="button" role="tab" key={id} aria-selected={tab === id} onClick={() => { setTab(id); props.onTabChange?.(id); }}>
                  {name}
                </button>
              ))}
            </div>
          </div>
        );
      }
      if (api.mode === "settings" || api.mode === "toggle") return <div>信息</div>;
      return <actual.AstroInfoDeck {...props} />;
    },
  };
});

vi.mock("../src/renderers/deck/DeckPatternsTab", async (original) => {
  const actual = await original<typeof import("../src/renderers/deck/DeckPatternsTab")>();
  return {
    ...actual,
    DeckPatternsTab: (props: any) => (api.mode === "inspector" ? <div>格局内容</div> : <actual.DeckPatternsTab {...props} />),
  };
});

import { SynastryBoard } from "../src/renderers/relative/SynastryBoard";
import { ReferenceSingleWheel } from "../src/renderers/relative/ReferenceSingleWheel";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import {
  __resetClassicalGlobalsCacheForTest,
  getClassicalChartGlobals,
  setClassicalChartGlobal,
} from "../src/renderers/astroClassical/classicalChartGlobals.js";

describe("合盘信息页会话状态", () => {
  const body = (lon: number) => ({ params: {}, chart: { objects: [{ id: "Sun", lon }], houses: [{ id: "House1", lon: 30 }] } });
  const chart = {
    params: {
      date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119, hsys: 1, zodiacal: 0,
      options: { secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00", secondLatitude: 26, secondLongitude: 119 },
    },
    result: { inner: body(40), outer: body(60) },
  } as any;
  const envelope = (result: unknown) => ({ response: { ResultCode: 0, Result: result } });

  beforeEach(() => {
    api.mode = "inspector";
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
    writeStudioViewMode("relative", "pro");
    writeStudioPinnedSidebar("relative", true);
    api.pc.mockImplementation(async ({ params }: any) => envelope(params.relative === 1 ? body(10) : { inner: body(20), outer: body(30) }));
    api.chart.mockImplementation(async ({ params }: any) => ({ params, result: body(50) }));
  });

  afterEach(() => {
    cleanup();
  });

  it.each([
    { variant: "composite", both: false },
    { variant: "davison", both: true },
    { variant: "midpoint", both: false },
    { variant: "marks", both: true },
  ] as const)("$variant 的行星页保留逐星信息但不另占希腊点区域", async ({ variant, both }) => {
    const withLots = (lon: number) => ({ ...body(lon), lots: [{ id: "Pars Spirit", lon: 85, sign: "Gemini", signlon: 25, house: "House3" }] });
    api.pc.mockImplementation(async ({ params }: any) => envelope(params.relative === 1 ? withLots(10) : { inner: withLots(20), outer: withLots(30) }));
    api.chart.mockImplementation(async ({ params }: any) => ({ params, result: withLots(50) }));
    render(<SynastryBoard chart={chart} variant={variant} />);

    fireEvent.click(await screen.findByRole("tab", { name: "行星" }));
    expect(screen.getByRole("region", { name: "行星信息列表" })).toHaveTextContent("(日)");
    expect(screen.queryByRole("region", { name: "希腊点列表" })).toBeNull();
    if (both) {
      fireEvent.click(screen.getByRole("radio", { name: "星盘B" }));
      fireEvent.click(await screen.findByRole("tab", { name: "行星" }));
      expect(screen.getByRole("region", { name: "行星信息列表" })).toHaveTextContent("(日)");
      expect(screen.queryByRole("region", { name: "希腊点列表" })).toBeNull();
    }
  });

  it("影响盘和马克斯盘的人物页签位于主舞台顶部并显示双方名称", async () => {
    const namedChart = { ...chart, name: "对照样例A", params: { ...chart.params, options: { ...chart.params.options, secondName: "对照样例B" } } };
    const view = render(<SynastryBoard chart={namedChart} variant="davison" />);
    const tabs = screen.getByRole("radiogroup", { name: "双盘切换" });
    const shell = tabs.closest(".relative-studio-shell");
    expect(shell).not.toBeNull();
    expect(tabs).toHaveClass("relative-compare-person-tabs");
    expect(shell?.querySelector(".relative-settings")).not.toBeNull();
    expect(shell?.querySelector(".relative-studio-wheel-frame")).not.toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "对照样例B" }));
    expect(screen.getByRole("radio", { name: "对照样例B" })).toHaveAttribute("aria-checked", "true");
    view.rerender(<SynastryBoard chart={namedChart} variant="marks" />);
    expect(screen.getByRole("radiogroup", { name: "双盘切换" }).closest(".relative-studio-shell")).not.toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "对照样例B" }));
    expect(screen.getByRole("radio", { name: "对照样例B" })).toHaveAttribute("aria-checked", "true");
  });

  it("各盘型分别保留所选信息页", async () => {
    const view = render(<SynastryBoard chart={chart} variant="composite" />);
    fireEvent.click(await screen.findByRole("tab", { name: "相位" }));
    view.rerender(<SynastryBoard chart={chart} variant="midpoint" />);
    fireEvent.click(await screen.findByRole("tab", { name: "格局" }));
    view.rerender(<SynastryBoard chart={chart} variant="composite" />);
    expect(await screen.findByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true");
    view.rerender(<SynastryBoard chart={chart} variant="midpoint" />);
    expect(await screen.findByRole("tab", { name: "格局" })).toHaveAttribute("aria-selected", "true");
  });

  it("影响盘双方分别保留信息页、侧栏和当前选中人", async () => {
    const view = render(<SynastryBoard chart={chart} variant="davison" />);
    fireEvent.click(await screen.findByRole("tab", { name: "古典" }));
    fireEvent.click(screen.getByRole("radio", { name: "星盘B" }));
    fireEvent.click(screen.getByRole("tab", { name: "相位" }));
    fireEvent.click(screen.getByRole("button", { name: "星盘样式" }));
    expect(screen.getByRole("button", { name: "星盘样式" })).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(screen.getByRole("radio", { name: "星盘A" }));
    expect(screen.getByRole("tab", { name: "古典" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "星盘样式" })).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(screen.getByRole("radio", { name: "星盘B" }));
    view.rerender(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByRole("tab", { name: "信息" });
    view.rerender(<SynastryBoard chart={chart} variant="davison" />);
    expect(await screen.findByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("radio", { name: "星盘B" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("button", { name: "星盘样式" })).toHaveAttribute("aria-expanded", "false");
  });

  it("影响盘双方和切换盘型后分别保留埃及子页及输入", async () => {
    const detailed = (lon: number) => ({
      ...body(lon),
      chart: { ...body(lon).chart, geo: { lat: 26, lon: 119 }, date: { jd: 2447892.5, utcoffset: { value: 8 } } },
    });
    api.pc.mockImplementation(async ({ params }: any) => envelope(params.relative === 1 ? detailed(10) : { inner: detailed(20), outer: detailed(30) }));
    const view = render(<SynastryBoard chart={chart} variant="davison" />);
    fireEvent.click(await screen.findByRole("tab", { name: /^埃及$/ }));
    fireEvent.click(screen.getByRole("tab", { name: "数字占" }));
    fireEvent.change(screen.getByLabelText("希腊名字"), { target: { value: "αβ" } });
    fireEvent.change(screen.getByLabelText("Petosiris月日"), { target: { value: "31" } });
    fireEvent.click(screen.getByRole("radio", { name: "星盘B" }));
    fireEvent.click(await screen.findByRole("tab", { name: /^埃及$/ }));
    fireEvent.click(screen.getByRole("tab", { name: "共升星" }));
    fireEvent.change(screen.getByLabelText("埃及共升星容许度"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("radio", { name: "星盘A" }));
    expect(screen.getByRole("tab", { name: "数字占" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("希腊名字")).toHaveValue("αβ");
    expect(screen.getByLabelText("Petosiris月日")).toHaveValue(31);
    view.rerender(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByRole("tab", { name: "信息" });
    view.rerender(<SynastryBoard chart={chart} variant="davison" />);
    fireEvent.click(await screen.findByRole("radio", { name: "星盘B" }));
    expect(await screen.findByRole("tab", { name: "共升星" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("埃及共升星容许度")).toHaveValue("3");
  });

  it("马克斯盘双方与时空中点盘分别保留信息页", async () => {
    const view = render(<SynastryBoard chart={chart} variant="marks" />);
    fireEvent.click(await screen.findByRole("tab", { name: "格局" }));
    fireEvent.click(screen.getByRole("radio", { name: "星盘B" }));
    fireEvent.click(screen.getByRole("tab", { name: "相位" }));
    fireEvent.click(screen.getByRole("radio", { name: "星盘A" }));
    expect(screen.getByRole("tab", { name: "格局" })).toHaveAttribute("aria-selected", "true");
    view.rerender(<SynastryBoard chart={chart} variant="midpoint" />);
    fireEvent.click(await screen.findByRole("tab", { name: "古典" }));
    view.rerender(<SynastryBoard chart={chart} variant="marks" />);
    expect(await screen.findByRole("tab", { name: "格局" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("radio", { name: "星盘B" }));
    expect(screen.getByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true");
    view.rerender(<SynastryBoard chart={chart} variant="midpoint" />);
    expect(await screen.findByRole("tab", { name: "古典" })).toHaveAttribute("aria-selected", "true");
  });

  it("重算隐藏旧结果后保留当前信息页", async () => {
    let finish!: (value: unknown) => void;
    api.pc.mockResolvedValueOnce(envelope(body(10))).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    render(<SynastryBoard chart={chart} variant="composite" />);
    fireEvent.click(await screen.findByRole("tab", { name: "格局" }));
    fireEvent.click(screen.getByRole("button", { name: "重算合盘" }));
    await waitFor(() => expect(api.pc).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("格局内容")).toBeNull();
    await act(async () => finish(envelope(body(11))));
    expect(await screen.findByRole("tab", { name: "格局" })).toHaveAttribute("aria-selected", "true");
  });

  it("合盘信息使用当前结果参数，不把 A 方名称地点带入 B 方或组合盘", async () => {
    const named = { ...chart, name: "对照样例A", params: { ...chart.params, cityName: "杭州", options: { ...chart.params.options, secondName: "对照样例B" } } };
    const a = { ...body(20), params: { birth: "1990-01-01 12:00:00", zone: "+08:00" } };
    const b = { ...body(30), params: { birth: "1987-03-15 12:00:00", zone: "+08:00" } };
    api.pc.mockImplementation(async ({ params }: any) => envelope(params.relative === 1 ? a : { inner: a, outer: b }));
    const view = render(<SynastryBoard chart={named} variant="composite" />);
    let info = await screen.findByRole("region", { name: "星盘完整资料" });
    expect(info).toHaveTextContent("名称本命盘");
    expect(info).toHaveTextContent("地点未命名地点");
    expect(info).not.toHaveTextContent("杭州");
    view.rerender(<SynastryBoard chart={named} variant="davison" />);
    fireEvent.click(await screen.findByRole("radio", { name: "对照样例B" }));
    info = await screen.findByRole("region", { name: "星盘完整资料" });
    expect(info).toHaveTextContent("名称本命盘");
    expect(info).toHaveTextContent("1987-03-15 12:00:00");
    expect(info).toHaveTextContent("地点未命名地点");
    expect(info).not.toHaveTextContent("对照样例A");
  });
});

describe("合盘单轮手机工作台", () => {
  const params = {
    date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119, gender: "male", hsys: 1, zodiacal: 0,
    options: { secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00", secondLatitude: 26, secondLongitude: 119, secondGender: "female" },
  };
  const chart = { params, result: { inner: { chart: { objects: [{ id: "Sun", lon: 4 }] } }, outer: { chart: { objects: [{ id: "Sun", lon: 10 }] } } } } as any;
  const body = (lon: number) => ({ chart: { objects: [{ id: "Sun", lon }], houses: [{ id: "House1", lon: 30 }] }, params: { hsys: 1 } });

  beforeEach(() => {
    api.mode = "mobile";
    api.pc.mockReset();
    api.chart.mockReset();
    localStorage.clear();
    writeStudioViewMode("relative", "pro");
    writeStudioPinnedSidebar("relative", true);
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 767px)", addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
  });

  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("组合盘先显示真实轮盘，设置与判读抽屉保留选择", async () => {
    api.pc.mockResolvedValue({ response: { ResultCode: 0, Result: body(41) } } as any);
    render(<SynastryBoard chart={chart} variant="composite" />);
    expect(await screen.findByLabelText("单轮盘")).toHaveTextContent("41");
    expect(screen.queryByRole("complementary", { name: "合盘设置" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "组合盘参数" }));
    const settings = screen.getByRole("dialog", { name: "组合盘参数" });
    const degrees = within(settings).getByRole("checkbox", { name: "度数" });
    const previous = degrees.getAttribute("aria-checked") === "true";
    fireEvent.click(degrees);
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "组合盘参数" }));
    expect(within(screen.getByRole("dialog", { name: "组合盘参数" })).getByRole("checkbox", { name: "度数" }).getAttribute("aria-checked")).toBe(String(!previous));
    fireEvent.click(within(screen.getByRole("dialog", { name: "组合盘参数" })).getByRole("button", { name: "关闭" }));
    fireEvent.click(await screen.findByRole("button", { name: "组合盘判读" }));
    const details = screen.getByRole("dialog", { name: "组合盘判读" });
    expect(within(details).getByLabelText("单盘信息")).toHaveTextContent("星位 41");
    fireEvent.click(within(details).getByRole("tab", { name: "相位" }));
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "组合盘判读" }));
    expect(within(screen.getByRole("dialog", { name: "组合盘判读" })).getByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true");
    expect(api.pc).toHaveBeenCalledTimes(1);
  });

  it("影响盘切换双方时盘面和各自判读页签保持对应", async () => {
    api.pc.mockResolvedValue({ response: { ResultCode: 0, Result: { inner: body(41), outer: body(62) } } } as any);
    render(<SynastryBoard chart={chart} variant="davison" />);
    expect(await screen.findByLabelText("单轮盘")).toHaveTextContent("41");
    fireEvent.click(await screen.findByRole("button", { name: "影响盘判读" }));
    let details = screen.getByRole("dialog", { name: "影响盘判读" });
    fireEvent.click(within(details).getByRole("tab", { name: "相位" }));
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("radio", { name: "星盘B" }));
    expect(screen.getByLabelText("单轮盘")).toHaveTextContent("62");
    fireEvent.click(await screen.findByRole("button", { name: "影响盘判读" }));
    details = screen.getByRole("dialog", { name: "影响盘判读" });
    expect(within(details).getByLabelText("单盘信息")).toHaveTextContent("星位 62");
    fireEvent.click(within(details).getByRole("tab", { name: "行星" }));
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("radio", { name: "星盘A" }));
    fireEvent.click(await screen.findByRole("button", { name: "影响盘判读" }));
    expect(within(screen.getByRole("dialog", { name: "影响盘判读" })).getByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true");
  });

  it("中点盘和马克斯盘在真实计算后提供相同的手机入口", async () => {
    api.chart.mockResolvedValue({ result: body(73) } as any);
    const view = render(<SynastryBoard chart={chart} variant="midpoint" />);
    expect(await screen.findByLabelText("单轮盘")).toHaveTextContent("73");
    expect(screen.getByRole("button", { name: "时空中点盘参数" })).toBeVisible();
    expect(await screen.findByRole("button", { name: "时空中点盘判读" })).toBeVisible();
    view.rerender(<SynastryBoard chart={chart} variant="marks" />);
    expect(await screen.findByRole("button", { name: "马克斯盘判读" })).toBeVisible();
    expect(screen.getByRole("button", { name: "马克斯盘参数" })).toBeVisible();
  });

  it("桌面双向盘采用统一 Studio 工作台结构，方向切换位于主舞台轮盘上方", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    api.pc.mockResolvedValue({ response: { ResultCode: 0, Result: { inner: body(41), outer: body(62) } } } as any);
    const { container } = render(<SynastryBoard chart={chart} variant="davison" />);
    await screen.findByLabelText("单轮盘");
    const shell = container.querySelector(".relative-studio-shell")!;
    expect(shell).not.toBeNull();
    expect(shell.querySelector(".relative-settings")).not.toBeNull();
    expect(shell.querySelector(".relative-direction-bar")).not.toBeNull();
    expect(shell.querySelector(".relative-studio-wheel-frame")).not.toBeNull();
  });
});

describe("参考轮盘的设置入口", () => {
  const body = { chart: { objects: [{ id: "Sun", lon: 0 }, { id: "Moon", lon: 60 }], houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 })) }, params: { hsys: 1 } };
  const chart = {
    kind: "synastry",
    params: {
      date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119, hsys: 1, zodiacal: 0,
      options: { secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00", secondLatitude: 26, secondLongitude: 119 },
    },
    result: { inner: body, outer: body },
  } as any;

  beforeEach(() => {
    api.mode = "settings";
    localStorage.clear();
    sessionStorage.clear();
    __resetClassicalGlobalsCacheForTest();
    vi.clearAllMocks();
    writeStudioViewMode("relative", "pro");
    writeStudioPinnedSidebar("relative", true);
    api.pc.mockImplementation(async ({ params }: any) => ({ response: { ResultCode: 0, Result: params.relative === 2 ? { inner: body, outer: body } : body } }));
    api.chart.mockResolvedValue({ params: chart.params, result: body });
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    sessionStorage.clear();
    __resetClassicalGlobalsCacheForTest();
  });

  it.each(["composite", "davison", "midpoint", "marks"] as const)("%s 提供星盘和相位抽屉", async (variant) => {
    render(<SynastryBoard chart={chart} variant={variant} />);
    await screen.findByLabelText("测试轮盘");
    fireEvent.click(screen.getByRole("button", { name: "相位设置" }));
    const aspects = await screen.findByRole("dialog", { name: "相位设置" });
    const selection = within(aspects).getByRole("checkbox", { name: /45°/ });
    expect(selection).not.toBeChecked();
    fireEvent.click(selection);
    expect(JSON.parse(screen.getByLabelText("测试轮盘").getAttribute("data-aspects") || "[]")).toContain("Asp45");
    fireEvent.click(within(aspects).getByRole("button", { name: "关闭抽屉" }));
    fireEvent.click(screen.getByRole("button", { name: "星盘设置" }));
    const settings = await screen.findByRole("dialog", { name: "星盘设置" });
    const lines = within(settings).getByRole("checkbox", { name: "相位线" });
    fireEvent.click(lines);
    expect(screen.getByLabelText("测试轮盘")).toHaveAttribute("data-lines", "false");
    expect(within(screen.getByRole("complementary", { name: "合盘设置", hidden: true })).getByRole("checkbox", { name: "相位线", hidden: true })).not.toBeChecked();
  });

  it("抽屉中的古典口径重排当前盘并在等待结果时保持打开", async () => {
    let finish!: (value: any) => void;
    api.pc.mockResolvedValueOnce({ response: { ResultCode: 0, Result: body } }).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    render(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByLabelText("测试轮盘");
    fireEvent.click(screen.getByRole("button", { name: "星盘设置" }));
    const dialog = await screen.findByRole("dialog", { name: "星盘设置" });
    fireEvent.click(within(dialog).getByRole("button", { name: "古典" }));
    const group = within(dialog).getByRole("radiogroup", { name: "月交点（真 / 平 · 全盘随动）" });
    fireEvent.click(within(group).getByRole("radio", { name: "真交点" }));
    await waitFor(() => expect(api.pc.mock.lastCall?.[0].params.westNodeType).toBe("true"));
    expect(screen.getByRole("dialog", { name: "星盘设置" })).toBeVisible();
    finish({ response: { ResultCode: 0, Result: body } });
    await screen.findByLabelText("测试轮盘");
    expect(screen.getByRole("dialog", { name: "星盘设置" })).toBeVisible();
  });
});

describe("轮盘相位线控制与共享设置", () => {
  const result = { chart: { objects: [{ id: "Sun", lon: 0 }, { id: "Moon", lon: 60 }], houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 })), isDiurnal: true }, params: { hsys: 1 }, aspects: { normalAsp: {} } };
  const chart = {
    kind: "synastry",
    params: {
      date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119, hsys: 1, zodiacal: 0,
      options: { secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00", secondLatitude: 26, secondLongitude: 119 },
    },
    result: { inner: result, outer: result },
  } as any;

  beforeEach(() => {
    api.mode = "toggle";
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
    writeStudioViewMode("relative", "pro");
    writeStudioPinnedSidebar("relative", true);
    api.pc.mockResolvedValue({ response: { ResultCode: 0, Result: result } });
    api.chart.mockResolvedValue({ params: chart.params, result });
  });

  afterEach(() => {
    cleanup();
  });

  it.each(["composite", "midpoint", "marks"] as const)("%s 轮盘按钮与侧栏双向同步", async (variant) => {
    render(<SynastryBoard chart={chart} variant={variant} />);
    const open = await screen.findByRole("button", { name: "星盘设置" });
    const sidebar = screen.getByRole("checkbox", { name: "相位线" });
    expect(sidebar).toBeChecked();
    fireEvent.click(open);
    const drawer = await screen.findByRole("dialog", { name: "星盘设置" });
    const toggle = within(drawer).getByRole("checkbox", { name: "相位线" });
    fireEvent.click(toggle);
    await waitFor(() => expect(sidebar).not.toBeChecked());
    fireEvent.click(within(drawer).getByRole("button", { name: "关闭抽屉" }));
    fireEvent.click(sidebar);
    fireEvent.click(open);
    await waitFor(() => expect(within(screen.getByRole("dialog", { name: "星盘设置" })).getByRole("checkbox", { name: "相位线" })).toBeChecked());
  });
});

describe("轮盘设置恢复", () => {
  function Workbench({ revision }: { revision: number }) {
    getClassicalChartGlobals();
    return <div data-revision={revision}><ReferenceSingleWheel settings={{}} chartData={{}} /></div>;
  }

  beforeEach(() => {
    api.mode = "restore";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    __resetClassicalGlobalsCacheForTest();
  });

  it("外部恢复全局设置后更新抽屉，不在其他组件渲染期间更新轮盘", async () => {
    __resetClassicalGlobalsCacheForTest();
    let now = 10_000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    setClassicalChartGlobal("westNodeType", "mean");
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const view = render(<Workbench revision={0} />);
    fireEvent.click(screen.getByRole("button", { name: "星盘设置" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "星盘设置" })).getByRole("button", { name: "古典" }));
    expect(screen.getByRole("radio", { name: "平交点" })).toBeChecked();

    localStorage.setItem("horosa.chart.classicalGlobals.v1", JSON.stringify({ westNodeType: "true" }));
    now += 2_000;
    view.rerender(<Workbench revision={1} />);

    await waitFor(() => expect(screen.getByRole("radio", { name: "真交点" })).toBeChecked());
    expect(errors.mock.calls.flat().join(" ")).not.toMatch(/Cannot update a component.*while rendering a different component/);
  });
});
