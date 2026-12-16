import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VedicStudio } from "../src/renderers/vedic/VedicStudio";
import {
  VEDIC_NOTATION_STORAGE_KEY,
  VEDIC_PINNED_SIDEBAR_STORAGE_KEY,
  VEDIC_VIEW_MODE_STORAGE_KEY,
} from "../src/renderers/vedic/vedicPlainGuide";
import { GLOBAL_SETUP_STORAGE_KEY } from "../src/shell/globalSettings";
import * as oracleBridge from "../src/ai/oracleBridge";
import { enterVedicProMode, openVedicDeckTab } from "./helpers/vedic";
import moduleResults from "./fixtures/module-results.json";

const rawFixture = (moduleResults as any).india;

describe("印度占星双视角（小白简明解读 + 专业研盘）与双向联动交互", () => {
  const fixture = {
    ...rawFixture,
    chart: {
      ...rawFixture.chart,
      objects: [
        { id: "Asc", lon: 15.2, signlon: 15.2, sign: "Aries", lonspeed: 1 },
        { id: "Sun", lon: 222.4, signlon: 12.4, sign: "Scorpio", lonspeed: 1 },
        { id: "Moon", lon: 305.06, signlon: 5.06, sign: "Aquarius", lonspeed: 13 },
        { id: "Mars", lon: 342.1, signlon: 12.1, sign: "Pisces", lonspeed: 0.7 },
        { id: "Jupiter", lon: 131.2, signlon: 11.2, sign: "Leo", lonspeed: -0.05 },
        { id: "Venus", lon: 245.5, signlon: 5.5, sign: "Sagittarius", lonspeed: 1.2 },
        { id: "Saturn", lon: 78.3, signlon: 18.3, sign: "Gemini", lonspeed: -0.02 },
      ],
    },
  };
  const chart = { kind: "india", params: { date: "2003-11-28", time: "16:30:25", zone: "+08:00", hsys: 0 } };

  beforeEach(() => { localStorage.clear(); });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it("默认进入简明解读：展示四大核心、当前大运、九曜中文简称与一分钟词典，并可一键切换专业研盘且持久化", () => {
    const view = render(<VedicStudio chart={chart} result={fixture} />);
    expect(screen.getByRole("radio", { name: "简明解读" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("vedic-plain-deck")).toBeInTheDocument();
    expect(screen.getByText("命盘四大核心")).toBeInTheDocument();
    expect(screen.getByText("上升命宫 Lagna")).toBeInTheDocument();
    expect(screen.getByText("月亮星座 Rāśi")).toBeInTheDocument();
    expect(screen.getByText("本命星宿 Nakshatra")).toBeInTheDocument();
    expect(screen.getByText("灵魂星 Atmakaraka")).toBeInTheDocument();

    const board = screen.getByRole("region", { name: "印度星盘" });
    expect(board.textContent).toContain("日");
    expect(board.textContent).toContain("白羊");

    fireEvent.click(screen.getByRole("tab", { name: "格局词典" }));
    expect(screen.getByText("一分钟读懂印度占星")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "大运走势" }));
    expect(screen.getByText("120 年大运时间轴")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    expect(localStorage.getItem(VEDIC_VIEW_MODE_STORAGE_KEY)).toBe("pro");
    expect(screen.getByRole("group", { name: "印占分析分组" })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "盘面视图" })).toBeInTheDocument();

    view.unmount();
    render(<VedicStudio chart={chart} result={fixture} />);
    expect(screen.getByRole("radio", { name: "专业研盘" })).toHaveAttribute("aria-checked", "true");
  });

  it("三态星曜标注（中 / Su / 符）实时切换并同步南/北/东三盘式", () => {
    render(<VedicStudio chart={chart} result={fixture} />);
    const board = screen.getByRole("region", { name: "印度星盘" });
    fireEvent.click(screen.getByRole("radio", { name: "Su" }));
    expect(localStorage.getItem(VEDIC_NOTATION_STORAGE_KEY)).toBe("abbr");
    expect(board.textContent).toContain("Su");
    fireEvent.click(screen.getByRole("radio", { name: "北印" }));
    expect(board.querySelector(".xuanyu-india-north-board")).toBeTruthy();
    expect(board.textContent).toContain("Su");
    fireEvent.click(screen.getByRole("radio", { name: "东印" }));
    expect(board.querySelector(".xuanyu-india-east-board")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "中" }));
    expect(board.textContent).toContain("日");
  });

  it("盘面点击星曜与点击宫位弹出停靠式精判卡，支持一键 AI 深解与右侧反向聚焦", () => {
    const askSpy = vi.spyOn(oracleBridge, "dispatchOracleAsk").mockImplementation(() => {});
    render(<VedicStudio chart={chart} result={fixture} />);
    const board = screen.getByRole("region", { name: "印度星盘" });
    fireEvent.click(within(board).getByRole("button", { name: /太阳/ }));
    const card = screen.getByTestId("vedic-inspector-card");
    expect(card).toHaveTextContent("太阳");
    expect(card).toHaveTextContent("相映照见宫位");

    fireEvent.click(within(card).getByRole("button", { name: /AI 深解/ }));
    expect(askSpy).toHaveBeenCalledTimes(1);
    expect(askSpy.mock.calls[0][0].technique).toBe("india");
    expect(askSpy.mock.calls[0][0].prompt).toContain("太阳");

    fireEvent.click(within(card).getByRole("button", { name: "关闭印占精判卡" }));
    expect(screen.queryByTestId("vedic-inspector-card")).toBeNull();

    fireEvent.click(within(board).getByRole("button", { name: /查看第 1 宫/ }));
    const houseCard = screen.getByTestId("vedic-inspector-card");
    expect(houseCard).toHaveTextContent("第 1 宫 · 命宫");
    expect(houseCard).toHaveTextContent("宫主星");
  });

  it("PC 专业模式支持一键固定左侧参数栏与分类筛选，且无未接入的禁用下拉", () => {
    localStorage.setItem(VEDIC_VIEW_MODE_STORAGE_KEY, "pro");
    render(<VedicStudio chart={chart} result={fixture} />);
    expect(screen.queryByRole("combobox", { name: "流派" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "固定参数栏" }));
    expect(localStorage.getItem(VEDIC_PINNED_SIDEBAR_STORAGE_KEY)).toBe("1");
    expect(screen.getAllByRole("button", { name: "收起参数栏" }).length).toBeGreaterThan(0);
    expect(screen.getByRole("combobox", { name: "流派" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "高阶算法" }));
    expect(screen.getByText(/自然大运算法当前固定采用 Varahamihira/)).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "自然大运算法" })).toBeNull();
  });

  it("移动端采用自然纵向信息流与「盘面｜星表」切换，点星表直接呼出精判卡", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    render(<VedicStudio chart={chart} result={fixture} />);
    expect(screen.getByRole("region", { name: "印度星盘" })).toBeVisible();
    expect(screen.getByTestId("vedic-plain-deck")).toBeVisible();
    expect(screen.queryByRole("dialog", { name: "印占" })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /星表/ }));
    const list = screen.getByTestId("vedic-mobile-planet-list");
    expect(list).toBeVisible();
    fireEvent.click(within(list).getByRole("button", { name: /月亮/ }));
    expect(screen.getByTestId("vedic-inspector-card")).toHaveTextContent("月亮");
  });

  it("真值缺失时不编造灵魂星、大运或格局数据", () => {
    render(<VedicStudio chart={chart} result={{ chart: { objects: [] }, jyotish: {} }} />);
    expect(screen.getByTestId("vedic-plain-deck")).toHaveTextContent("暂无数据");
    expect(screen.getByText(/当前时段无匹配大运/)).toBeInTheDocument();
  });
});

describe("vedic-mobile-workbench", () => {
  const chart = { kind: "india", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00" } };
  const result = {
    ...rawFixture,
    chart: {
      ...rawFixture.chart,
      objects: [
        { id: "Asc", lon: 335 }, { id: "Sun", lon: 250 }, { id: "Moon", lon: 305 }, { id: "Pluto", lon: 200 },
      ],
    },
    lots: [{ id: "Pars Venus", lon: 42 }],
  };

  beforeEach(() => { localStorage.clear(); localStorage.removeItem(GLOBAL_SETUP_STORAGE_KEY); });
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.removeItem(GLOBAL_SETUP_STORAGE_KEY);
    localStorage.removeItem("xuanyu.astro.visibleStars");
    localStorage.removeItem("xuanyu.astro.visibleLots");
  });

  it("手机采用自然纵向信息流：盘面与判读直接可见，参数抽屉保留草稿且顶栏直切南北印", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const recalculate = vi.fn();
    render(<VedicStudio chart={chart} result={result} onRecalculate={recalculate} />);

    const board = screen.getByRole("region", { name: "印度星盘" });
    expect(board).toBeVisible();
    expect(screen.queryByRole("dialog", { name: "印占" })).toBeNull();
    expect(screen.getByTestId("vedic-plain-deck")).toBeVisible();
    expect(within(board).getByRole("button", { name: /太阳/ })).toBeVisible();
    expect(within(board).queryByRole("button", { name: /冥王星/ })).toBeNull();
    expect(within(board).queryByRole("button", { name: /Pars Venus/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "放大盘面" }));
    expect(screen.getByRole("button", { name: "适合屏幕" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "参数" }));
    const drawer = await screen.findByRole("dialog", { name: "印占设置" });
    fireEvent.doubleClick(within(drawer).getByRole("button", { name: "时间" }));
    fireEvent.change(within(drawer).getByRole("textbox", { name: "印占快捷时间" }), { target: { value: "20010203040506" } });
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({ date: "2001-02-03", time: "04:05:06" }));
    fireEvent.click(within(drawer).getByRole("radio", { name: "北印" }));
    fireEvent.click(within(drawer).getByRole("button", { name: "关闭抽屉" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "印占设置" })).toBeNull());
    expect(board.querySelector(".xuanyu-india-north-board")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "参数" }));
    const reopened = await screen.findByRole("dialog", { name: "印占设置" });
    expect(within(reopened).getByRole("button", { name: "时间" })).toHaveTextContent("2001-02-03 04:05:06");
    fireEvent.click(within(reopened).getByRole("button", { name: "关闭抽屉" }));

    fireEvent.click(screen.getByRole("radio", { name: "专业" }));
    const vargasTab = openVedicDeckTab("分盘");
    expect(vargasTab).toHaveAttribute("aria-selected", "true");
  });

  it("手机可在盘面切换分盘，等待重算时保留已计算盘并可撤回选择", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const recalculate = vi.fn();
    const d1 = { ...result, params: { ...result.params, chartnum: 1 } };
    const { rerender } = render(<VedicStudio chart={chart} result={d1} onRecalculate={recalculate} />);
    const shortcuts = screen.getByRole("radiogroup", { name: "快捷分盘" });
    const stage = screen.getByRole("region", { name: "印度星盘" }).querySelector<HTMLElement>(".vedic-chart-stage")!;
    const natalBoard = stage.querySelector(".xuanyu-india-square-board");
    expect(natalBoard).toBeVisible();
    const natal = within(shortcuts).getByRole("radio", { name: "D1 命盘" });
    const navamsha = within(shortcuts).getByRole("radio", { name: "D9 合作" });
    expect(natal).toBeChecked();

    fireEvent.click(navamsha);
    expect(navamsha).toBeChecked();
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ chartnum: 9 }));
    expect(screen.getByLabelText("当前印占盘面")).toHaveTextContent("D1");
    expect(within(stage).queryByRole("status")).toBeNull();
    rerender(<VedicStudio chart={chart} result={d1} onRecalculate={recalculate} loading />);
    expect(screen.getByRole("status")).toHaveTextContent("正在计算 D9");
    expect(stage.querySelector(".xuanyu-india-square-board")).toBe(natalBoard);

    fireEvent.click(natal);
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ chartnum: 1 }));
    expect(natal).toBeChecked();
    fireEvent.click(navamsha);
    const d9 = { ...result, params: { ...result.params, chartnum: 9 } };
    rerender(<VedicStudio chart={chart} result={d9} onRecalculate={recalculate} />);
    expect(screen.getByLabelText("当前印占盘面")).toHaveTextContent("D9");
    expect(navamsha).toBeChecked();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("分盘计算失败后可以重新选择并重试", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const recalculate = vi.fn();
    const d1 = { ...result, params: { ...result.params, chartnum: 1 } };
    const view = render(<VedicStudio chart={chart} result={d1} onRecalculate={recalculate} loading={false} />);
    const navamsha = screen.getByRole("radio", { name: "D9 合作" });
    fireEvent.click(navamsha);
    view.rerender(<VedicStudio chart={chart} result={d1} onRecalculate={recalculate} loading />);
    view.rerender(<VedicStudio chart={chart} result={d1} onRecalculate={recalculate} loading={false} />);
    expect(screen.getByRole("radio", { name: "D1 命盘" })).toBeChecked();
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(navamsha);
    expect(recalculate).toHaveBeenCalledTimes(2);
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ chartnum: 9 }));
  });

  it("印占盘面独立于西洋占星隐藏星体设置，西占隐藏月亮不会隐藏印占月亮或改变大运", () => {
    localStorage.setItem("xuanyu.astro.visibleStars", JSON.stringify(["Asc", "Sun", "Pluto"]));
    localStorage.setItem("xuanyu.astro.visibleLots", JSON.stringify(["Pars Venus"]));
    const view = render(<VedicStudio chart={chart} result={result} />);
    enterVedicProMode(false);
    const board = view.container.querySelector(".vedic-chart-stage")!;
    expect(within(board as HTMLElement).getByRole("button", { name: /月亮/ })).toBeInTheDocument();
    expect(within(board as HTMLElement).getByRole("button", { name: /太阳/ })).toBeInTheDocument();
    expect(screen.getByText(/Vimshottari 大运/)).toBeInTheDocument();
  });

  it("西占隐藏星体设置不影响印占以月亮为参照的宫位", () => {
    localStorage.setItem("xuanyu.astro.visibleStars", JSON.stringify(["Sun"]));
    const view = render(<VedicStudio chart={{ ...chart, params: { ...chart.params, indiaLagnaRef: "moon" } }} result={result} />);
    const board = view.container.querySelector(".vedic-chart-stage")! as HTMLElement;
    expect(within(board).getByRole("button", { name: /月亮/ })).toBeInTheDocument();
    expect(within(board).getByRole("group", { name: "双鱼座 · 第 2 宫" })).toBeInTheDocument();
  });

  it("移动端支持盘面与星表双视图方向键切换", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    render(<VedicStudio chart={chart} result={result} />);
    const views = screen.getByRole("radiogroup", { name: "移动端主视图" });
    const current = within(views).getByRole("radio", { name: /盘面/, checked: true });
    current.focus();
    fireEvent.keyDown(current, { key: "ArrowRight" });
    const listRadio = within(views).getByRole("radio", { name: /星表/ });
    await waitFor(() => expect(listRadio).toHaveFocus());
    expect(listRadio).toBeChecked();
    expect(screen.getByTestId("vedic-mobile-planet-list")).toBeVisible();
  });

  it("桌面和手机之间切换时保留印占判读的当前页签", () => {
    let phone = false;
    const listeners = new Map<string, Set<() => void>>();
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query,
      get matches() { return query === "(max-width: 767px)" && phone; },
      addEventListener: (_: string, listener: () => void) => {
        if (!listeners.has(query)) listeners.set(query, new Set());
        listeners.get(query)!.add(listener);
      },
      removeEventListener: (_: string, listener: () => void) => listeners.get(query)?.delete(listener),
    }));
    const resize = (next: boolean) => act(() => {
      phone = next;
      for (const callbacks of listeners.values()) for (const listener of callbacks) listener();
    });
    render(<VedicStudio chart={chart} result={result} />);
    enterVedicProMode(false);
    openVedicDeckTab("五支");
    resize(true);
    expect(screen.getByRole("tab", { name: "五支" })).toHaveAttribute("aria-selected", "true");
    openVedicDeckTab("分盘");
    resize(false);
    expect(screen.getByRole("tab", { name: "分盘" })).toHaveAttribute("aria-selected", "true");
  });
});
