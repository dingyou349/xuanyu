import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { FenZhiJieQiBoard } from "../src/renderers/fenzhi/FenZhiJieQiBoard";
import { invokeUniversalBackendRpc, isTauri } from "../src/platform/tauriBridge";
import { clearJieqiYearCache } from "../src/platform/jieqiYear";
import { QUICK_ASK_EVENT, type QuickAskRequestOptions } from "../src/ai/quickAskBridge";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";
import referenceYear from "./fixtures/fenzhi-reference-year-fuzhou.json";

vi.mock("../src/platform/tauriBridge", () => ({
  invokeUniversalBackendRpc: vi.fn(),
  invokeRustBackend: vi.fn(),
  calculateChartNative: vi.fn(),
  isTauri: vi.fn(),
}));
vi.mock("../src/renderers/astro/AstroWheel", () => ({
  AstroWheel: () => <div data-testid="real-astro-wheel">真实交节星盘</div>,
}));
vi.mock("../src/SpaceChart", () => ({
  SpaceChart: () => <div data-testid="real-3d-wheel">真实三维盘</div>,
}));
vi.mock("../src/renderers/suzhan/SuZhanPanel", () => ({
  SuZhanPanel: () => <div data-testid="real-suzhan-panel">真实宿盘</div>,
  SuZhanProInspector: () => <div data-testid="real-suzhan-inspector">专业宿盘资料</div>,
}));

function buildMockSeasonChart(term: string, hsys = "Alcabitus", zodiacal = "回归黄道") {
  return {
    ResultCode: 0,
    completeOriginalJieqiAvailable: false,
    Result: {
      nativeSwiss: true,
      params: {
        date: "2026-03-20",
        time: "22:45:57",
        zone: "+08:00",
        longitude: 119.31666666666666,
        latitude: 26.066666666666666,
        hsys,
        zodiacal,
      },
      result: {
        chart: {
          isDiurnal: false,
          zodiacal,
          hsys,
          objects: [
            { id: "Sun", name: "Sun", lon: 0.0, house: 5, sign: "Aries", lonspeed: 0.99 },
            { id: "Moon", name: "Moon", lon: 15.5, house: 5, sign: "Aries", lonspeed: 13.1 },
            { id: "Jupiter", name: "Jupiter", lon: 105.2, house: 10, sign: "Cancer", lonspeed: 0.08 },
            { id: "Saturn", name: "Saturn", lon: 2.1, house: 1, sign: "Aries", lonspeed: 0.11 },
            { id: "Mars", name: "Mars", lon: 332.4, house: 4, sign: "Pisces", lonspeed: 0.72 },
          ],
          houses: [
            { id: "House1", lon: 215.2 },
            { id: "House2", lon: 245.2 },
            { id: "House3", lon: 275.2 },
            { id: "House4", lon: 305.2 },
            { id: "House5", lon: 335.2 },
            { id: "House6", lon: 5.2 },
            { id: "House7", lon: 35.2 },
            { id: "House8", lon: 65.2 },
            { id: "House9", lon: 95.2 },
            { id: "House10", lon: 125.2 },
            { id: "House11", lon: 155.2 },
            { id: "House12", lon: 185.2 },
          ],
        },
        aspects: {
          normalAsp: {
            Sun: {
              Obvious: [
                { id: "Saturn", asp: 0, orb: 2.1 },
                { id: "Jupiter", asp: 90, orb: 1.45 },
              ],
            },
          },
        },
      },
      term,
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-03-21T02:00:00Z"));
  clearJieqiYearCache();
  resetStudioPreferencesForTest();
  vi.resetAllMocks();
  vi.mocked(isTauri).mockReturnValue(true);
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (cmd: string, params: any) => {
    if (cmd === "jieqi/year") {
      return { ResultCode: 0, Result: { jieqi24: referenceYear.rows } } as any;
    }
    if (cmd === "jieqi/season-real-swiss") {
      return buildMockSeasonChart(String(params?.term ?? "春分")) as any;
    }
    throw Error(`unexpected cmd ${cmd}`);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("分至旗舰双模式工作台（Studio Overhaul）", () => {
  it("默认进入简明节气模式：展示四至卷首、交互式太阳黄经环、全 24 节气典录与单节气精览卡，且参数栏默认收起", async () => {
    render(<FenZhiJieQiBoard />);
    await screen.findByRole("heading", { name: "春分" });

    expect(screen.getByTestId("fenzhi-studio-shell")).toHaveAttribute("data-studio-mode", "plain");
    expect(screen.getByRole("radio", { name: "简明节气" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("fenzhi-solar-ring-stage")).toBeVisible();
    expect(screen.getByRole("region", { name: "岁时二分二至核心入宫" })).toBeVisible();
    expect(screen.getByTestId("fenzhi-term-inspector")).toBeVisible();
    expect(screen.getByTestId("fenzhi-plain-overview-deck")).toBeVisible();
    // 默认收起左侧参数栏，不挤占首屏
    expect(screen.queryByRole("region", { name: "节气时空控制" })).toBeNull();
  });

  it("点击任意非四至节气（白露）同步联动黄经环与右侧精览卡，并可一键排白露交节星盘", async () => {
    render(<FenZhiJieQiBoard />);
    const bailuHeading = await screen.findByRole("heading", { name: "白露" });
    const bailuCard = bailuHeading.closest("article") as HTMLElement;
    fireEvent.click(bailuCard);

    expect(bailuCard).toHaveAttribute("data-selected", "true");
    const inspector = screen.getByTestId("fenzhi-term-inspector");
    expect(inspector).toHaveTextContent("白露交节详览");
    expect(inspector).toHaveTextContent("165°");
    expect(inspector).toHaveTextContent("鸿雁来");

    // 环上点击立春也同步更新
    fireEvent.click(screen.getByRole("button", { name: /选择立春/ }));
    expect(screen.getByTestId("fenzhi-term-inspector")).toHaveTextContent("立春交节详览");

    // 从白露卡片右上角直接排白露星盘
    fireEvent.click(screen.getByRole("button", { name: "打开白露星盘" }));
    await screen.findByTestId("real-astro-wheel");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
      "jieqi/season-real-swiss",
      expect.objectContaining({ term: "白露" }),
    );
  });

  it("简明模式下进入交节星盘展示白话天象甲板（四锚/角宫强星/核心相位），一键 AI 追问携带实算信息", async () => {
    const asked: QuickAskRequestOptions[] = [];
    const onQuickAsk = (event: Event) => asked.push((event as CustomEvent<QuickAskRequestOptions>).detail);
    window.addEventListener(QUICK_ASK_EVENT, onQuickAsk);

    try {
      render(<FenZhiJieQiBoard />);
      await screen.findByRole("heading", { name: "春分" });
      fireEvent.click(screen.getByRole("button", { name: "打开春分星盘" }));
      await screen.findByTestId("real-astro-wheel");

      const plainDeck = screen.getByTestId("fenzhi-plain-ingress-deck");
      expect(plainDeck).toHaveTextContent("春分交节核心四锚");
      expect(plainDeck).toHaveTextContent("天蝎座"); // ASC 215.2°
      expect(plainDeck).toHaveTextContent("强入四轴角宫");

      // 切换「核心相位」页签
      fireEvent.click(within(plainDeck).getByRole("tab", { name: "核心相位" }));
      expect(plainDeck).toHaveTextContent("太阳");
      expect(plainDeck).toHaveTextContent("木星");
      expect(plainDeck).toHaveTextContent("1.45°");

      // 切换「世运追问」并触发一键 AI
      fireEvent.click(within(plainDeck).getByRole("tab", { name: "世运追问" }));
      fireEvent.click(within(plainDeck).getByRole("button", { name: /直断2026 年春分盘主轴/ }));
      expect(asked).toHaveLength(1);
      expect(asked[0].prompt).toContain("春分");
      expect(asked[0].prompt).toContain("上升落天蝎座");
    } finally {
      window.removeEventListener(QUICK_ASK_EVENT, onQuickAsk);
    }
  });

  it("切至专业分至模式可固定左侧三栏参数栏并渲染完整原版 AstroInfoDeck", async () => {
    render(<FenZhiJieQiBoard />);
    await screen.findByRole("heading", { name: "春分" });

    fireEvent.click(screen.getByRole("radio", { name: "专业分至" }));
    expect(screen.getByTestId("fenzhi-studio-shell")).toHaveAttribute("data-studio-mode", "pro");

    // 固定左侧参数栏后出现三栏与全量专业控件
    fireEvent.click(screen.getByRole("button", { name: "固定参数栏" }));
    expect(screen.getByRole("region", { name: "节气时空控制" })).toBeVisible();
    expect(screen.getByRole("combobox", { name: "分宫制" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "打开春分星盘" }));
    await screen.findByTestId("real-astro-wheel");
    // 专业模式右侧替换为 AstroInfoDeck，不再显示简明白话甲板
    expect(screen.queryByTestId("fenzhi-plain-ingress-deck")).toBeNull();
    expect(screen.getByText("基本信息")).toBeVisible();
  });

  it("移动端 390px 顶部快切一步换盘，总览点选节气即时更新盘下内联速览条且零模态弹窗", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(max-width: 767px)",
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    render(<FenZhiJieQiBoard />);
    await screen.findByRole("heading", { name: "芒种" });

    const strip = screen.getByTestId("fenzhi-mobile-term-strip");
    expect(strip).toHaveTextContent("春分");

    // 点击芒种卡片：不弹 dialog，即时更新盘下速览条
    const mangzhongCard = screen.getByRole("heading", { name: "芒种" }).closest("article") as HTMLElement;
    fireEvent.click(mangzhongCard);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(strip).toHaveTextContent("芒种");
    expect(strip).toHaveTextContent("75°");

    // 从盘下内联条一键排芒种宿盘
    fireEvent.click(within(strip).getByRole("button", { name: "宿盘" }));
    await screen.findByTestId("real-suzhan-panel");
  });

  it("年表接口失败时诚实告警，不渲染伪造四至或黄经环", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValueOnce(new Error("星历服务离线（夹具）"));
    render(<FenZhiJieQiBoard />);
    expect(await screen.findByText(/星历服务离线/)).toBeVisible();
    expect(screen.queryByTestId("fenzhi-solar-ring-stage")).toBeNull();
    expect(screen.queryByRole("heading", { name: "春分" })).toBeNull();
  });
});
