import { chooseOpenOption, chooseSelectOption, openSelect } from "./helpers/select";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const bridge = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  invoke: vi.fn(),
}));

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: bridge.isTauri,
  invokeUniversalBackendRpc: bridge.invoke,
}));

import { TarotSpreadBoard } from "../src/renderers/tarot/TarotSpread";
import { FieldSelect } from "../src/components/shared";
import { StarqueSynthesis } from "../src/renderers/tarot/StarqueNativeInsights";
import { TarotDailyCard } from "../src/renderers/tarot/TarotDailyCard";
import {
  READING_ONLY_DECK_IDS,
  READING_ONLY_TEXT,
  STARQUE_SPREADS,
  isReadingOnlyDeck,
  nativeEndpoint,
  sourceDeck,
  sourceSpreadCount,
  sourceTabsFor,
} from "../src/renderers/tarot/starqueNativeContract";
import { STARQUE_ARCHIVE_KEY } from "../src/renderers/tarot/starqueNativeArchive";
import { STARQUE_PREFS_KEY } from "../src/renderers/tarot/starqueUiPrefs";
import { DAILY_LOG_KEY } from "../src/renderers/tarot/engine/dailyCourse.js";
import { buildDailyCourse, todayStr } from "../src/renderers/tarot/tarotDaily";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import type { Chart } from "../src/types";

function mockCard(index: number, deckId: string) {
  return {
    id: index,
    sid: `mock_${deckId}_${index}`,
    name_cn: `模拟牌${index}`,
    name_en: `Mock ${index}`,
    symbol: "✦",
    arcana: "major",
    number: index,
    element: "fire",
    keywords_upright: [`正键${index}`],
    keywords_reversed: [`逆键${index}`],
    meaningsManual: { up: `正位义${index}`, rev: `逆位义${index}` },
    astro: "Aries",
  };
}

function makeReading(request: any, extra: Record<string, any> = {}) {
  const spread = STARQUE_SPREADS[request.spreadType];
  const draws = Array.from({ length: spread.count }, (_, index) => ({
    position: {
      ...spread.positions[index],
      i: index + 1,
      label: spread.positions[index]?.label || `牌位${index + 1}`,
    },
    cardId: index,
    isReversed: index === 1,
    card: mockCard(index, request.deckId),
  }));
  return {
    deckId: request.deckId,
    spreadType: request.spreadType,
    seed: request.seed,
    draws,
    ...extra,
  };
}

function mockResponse(request: any, extra: Record<string, any> = {}) {
  const reading = makeReading(request, extra);
  const endpoint = nativeEndpoint(request.deckId);
  if (["tarot/historical-reading", "tarot/continental-reading"].includes(endpoint)) {
    return { ResultCode: 0, Result: reading };
  }
  const flag = endpoint === "tarot/complete-core-reading"
    ? "completeCoreReportAvailable"
    : endpoint === "tarot/bota-full-report"
      ? "completeBotaReportAvailable"
    : endpoint === "tarot/etteilla-full-report"
      ? "completeEtteillaReportAvailable"
      : endpoint === "tarot/historical-full-report"
        ? "completeHistoricalReportAvailable"
      : endpoint === "tarot/oracle36-full-report"
        ? "completeOracle36ReportAvailable"
        : "completeOracle52ReportAvailable";
  return {
    ResultCode: 0,
    Result: {
      reading,
      reportPreview: "[牌阵综览]\n原生测试报告",
      [flag]: true,
    },
  };
}

beforeEach(() => {
  bridge.isTauri.mockReturnValue(true);
  bridge.invoke.mockReset().mockImplementation(
    async (_endpoint: string, request: any) => mockResponse(request),
  );
  localStorage.removeItem(STARQUE_PREFS_KEY);
  localStorage.removeItem(STARQUE_ARCHIVE_KEY);
  localStorage.removeItem(DAILY_LOG_KEY);
  writeStudioViewMode("tarot", "pro");
  writeStudioPinnedSidebar("tarot", true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("塔罗 P4 · 契约与页签门控", () => {
  it("补回 7 个 matrix 牌阵的 layout / matrix / row-col，且坐标合法", () => {
    const ids = ["annual", "problem_solving9", "world15", "hero22",
      "choice22", "latent26", "calendar31"];
    for (const id of ids) {
      const spread = STARQUE_SPREADS[id];
      expect(spread.layout, id).toBe("matrix");
      expect(spread.matrix?.cols, id).toBeGreaterThan(0);
      expect(spread.matrix?.rowLabels.length, id).toBeGreaterThan(0);
      expect(spread.positions, id).toHaveLength(spread.count);
      for (const position of spread.positions) {
        expect(position.row, id).toBeGreaterThanOrEqual(0);
        expect(position.col, id).toBeGreaterThanOrEqual(0);
        expect(position.row, id).toBeLessThan(spread.matrix!.rowLabels.length);
        expect(position.col, id).toBeLessThan(spread.matrix!.cols);
      }
    }
    expect(STARQUE_SPREADS.hero22.matrix?.colLabels).toHaveLength(5);
    expect(STARQUE_SPREADS.calendar31.matrix?.cols).toBe(7);
  });

  it("按原版门控：对读/生命牌/日课仅塔罗，组合读法仅 Lenormand，定局在 Lenormand 隐藏，开钥仅 opening_of_key", () => {
    const rws = sourceDeck("rws");
    const lenormand = sourceDeck("lenormand");
    const cartomancy = sourceDeck("cartomancy");
    const rwsKeys = sourceTabsFor(rws, { spreadType: "three" }).map((tab) => tab.key);
    expect(rwsKeys).toEqual(["overview", "positions", "meanings", "synthesis",
      "pairs", "verdict", "birthcards", "daily"]);
    expect(sourceTabsFor(rws, { spreadType: "three" })
      .find((tab) => tab.key === "birthcards")?.label).toBe("生命牌");
    expect(sourceTabsFor(rws, { spreadType: "opening_of_key" })
      .map((tab) => tab.key)).toContain("ook");
    expect(sourceTabsFor(rws, { spreadType: "three" })
      .map((tab) => tab.key)).not.toContain("ook");

    const lenormandKeys = sourceTabsFor(lenormand, { spreadType: "single" });
    expect(lenormandKeys.map((tab) => tab.key)).toContain("lenormand");
    expect(lenormandKeys.find((tab) => tab.key === "lenormand")?.label).toBe("组合读法");
    expect(lenormandKeys.map((tab) => tab.key)).not.toContain("verdict");
    expect(lenormandKeys.map((tab) => tab.key)).not.toContain("pairs");
    expect(lenormandKeys.map((tab) => tab.key)).not.toContain("birthcards");
    expect(lenormandKeys.map((tab) => tab.key)).not.toContain("daily");

    const cartomancyKeys = sourceTabsFor(cartomancy, { spreadType: "single" }).map((tab) => tab.key);
    expect(cartomancyKeys).toContain("verdict");
    expect(cartomancyKeys).not.toContain("lenormand");
    expect(cartomancyKeys).not.toContain("pairs");
  });

  it("「更多 N 阵」用当前牌组真实数量，四个历史牌组有全文报告", () => {
    expect(sourceSpreadCount(sourceDeck("rws"))).toBe(67);
    expect(sourceSpreadCount(sourceDeck("lenormand"))).toBe(4);
    expect(sourceSpreadCount(sourceDeck("etteilla"))).toBe(7);
    expect(READING_ONLY_DECK_IDS).toEqual([]);
    for (const id of ["visconti", "minchiate", "wirth", "egyptian"])
      expect(isReadingOnlyDeck(id), id).toBe(false);
    expect(isReadingOnlyDeck("rws")).toBe(false);
    expect(READING_ONLY_TEXT).toBe("该牌组暂不提供全文报告，下方为你展示逐牌解析与要点");
    expect(isReadingOnlyDeck("bota")).toBe(false);
  });
});

describe("塔罗 P4 · 页面行为", () => {
  it("切换 Lenormand 后只渲染组合读法页签；历史牌组缺结构化字段时显式未取数", async () => {
    render(<TarotSpreadBoard />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(1));

    chooseSelectOption(/流派 \/ 牌组/, `${sourceDeck("lenormand").title} (${sourceDeck("lenormand").count}张)`);
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith(
      "tarot/oracle36-full-report",
      expect.objectContaining({ deckId: "lenormand" }),
    ));
    expect(screen.getByRole("tab", { name: "组合读法" })).toBeDefined();
    expect(screen.queryByRole("tab", { name: "定局" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "对读" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "生命牌" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "日课" })).toBeNull();
    expect(sourceSpreadCount(sourceDeck("lenormand"))).toBe(4);

    chooseSelectOption(/流派 \/ 牌组/, `${sourceDeck("minchiate").title} (${sourceDeck("minchiate").count}张)`);
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith(
      "tarot/historical-full-report",
      expect.objectContaining({ deckId: "minchiate" }),
    ));
    fireEvent.click(screen.getByRole("tab", { name: "综合" }));
    await waitFor(() => expect(
      screen.getAllByText(/当前牌组暂不提供综合分析/).length,
    ).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole("tab", { name: "定局" }));
    await waitFor(() => expect(
      screen.getAllByText(/当前牌组暂未提供定局解读/).length,
    ).toBeGreaterThan(0));
    expect(screen.queryByText(/该牌组无完整文本报告/)).toBeNull();
  });

  it("牌义页展示全部抽牌并读取 keywords_upright/keywords_reversed/meaningsManual/astro", async () => {
    render(<TarotSpreadBoard />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("tab", { name: "牌义" }));

    const table = document.querySelector(".starque-meanings-table") as HTMLElement;
    expect(table).not.toBeNull();
    const scope = within(table);
    expect(scope.getByText(/模拟牌0/)).toBeDefined();
    expect(scope.getByText(/模拟牌1/)).toBeDefined();
    expect(scope.getByText(/模拟牌2/)).toBeDefined();
    expect(scope.getByText("正键0")).toBeDefined();
    expect(scope.getByText("逆键1")).toBeDefined();
    expect(scope.getByText(/正位义0/)).toBeDefined();
    expect(scope.getByText(/逆位义1/)).toBeDefined();
    expect(scope.getAllByText(/Aries/).length).toBeGreaterThan(0);
    expect(table.querySelectorAll("tbody tr")).toHaveLength(3);
  });

  it("综合页补齐重复数字、三态、奇偶/旬相、行星/星座、四要素互动", async () => {
    const summary = {
      total: 5,
      suitCount: { wands: 1, cups: 2, swords: 1, pentacles: 1 },
      elemCount: { fire: 1, water: 2, air: 1, earth: 1 },
      majors: 1,
      courts: 1,
      reversed: 2,
      domElement: "fire",
      domElementCn: "火",
      majorRatioNote: "大牌比例注",
      reversalDiagnosis: { note: "逆位诊断文本" },
      activePassive: { yang: 2, yin: 3, verdict: "接受沉淀期" },
      repeats: { "3": 2 },
      modeCount: { 本位: 1, 固定: 2, 变动: 1 },
      planetGroups: [{ cn: "水星", count: 2, theme: "沟通" }],
      signGroups: [{ cn: "白羊", count: 2, brief: "开创" }],
      oddEven: { odd: 2, even: 3 },
      phaseTally: { "上升(初发)": 1, "续座(全盛)": 2, "下降(收变)": 1 },
      elementInteraction: { improve: ["火+风"], worsen: ["火+水"], missing: ["土"] },
    };
    bridge.invoke.mockImplementation(async (_endpoint: string, request: any) =>
      mockResponse(request, { summary }));
    render(<TarotSpreadBoard />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("tab", { name: "综合" }));
    const text = document.querySelector(".lens-pane")?.textContent || "";
    expect(text).toContain("主导元素：火（行动/意志）");
    expect(text).toContain("大牌占比：20%");
    expect(text).toContain("重复数字：3×2");
    expect(text).toContain("三态：本位(发起) 1 · 固定(坚持) 2 · 变动(变通) 1");
    expect(text).toContain("行星主题线：水星×2（沟通）");
    expect(text).toContain("星座聚集：白羊×2（开创）");
    expect(text).toContain("奇偶：奇(行动) 2 · 偶(承受) 3");
    expect(text).toContain("旬相：初发 1 · 全盛 2 · 收变 1");
    expect(text).toContain("同类同现 火+风=气机相生");
    expect(text).toContain("异类同现 火+水=相制费力");
    expect(text).toContain("缺土=缺该性质");
  });

  it("综合页字段缺失时逐项写「暂无数据」，reading-only 直接显式提示", () => {
    render(<StarqueSynthesis summary={{ total: 3 }} />);
    expect(screen.getAllByText("暂无数据").length).toBeGreaterThan(3);
    cleanup();
    render(<StarqueSynthesis summary={undefined} readingOnly deckTitle="维尔特" />);
    expect(screen.getByText(/该牌组暂不提供全文报告/)).toBeDefined();
  });

  it("总览与牌位展示切牌、底牌、指示牌、首逆、覆盖牌", async () => {
    bridge.invoke.mockImplementation(async (_endpoint: string, request: any) => {
      const reading = makeReading(request, {
        firstReversal: { count: 2, level: "强而活跃", note: "前两张即现逆位" },
        cutCard: { card: { ...mockCard(90, "rws"), name_cn: "切牌卡" }, isReversed: true },
        bottomCard: { card: { ...mockCard(91, "rws"), name_cn: "底牌卡" }, isReversed: false },
        significator: { card: { ...mockCard(92, "rws"), name_cn: "指示卡" } },
        summary: { total: 3, majors: 1, courts: 0, reversed: 1 },
      });
      (reading.draws[0] as any).overlay = {
        card: { ...mockCard(93, "rws"), name_cn: "覆盖卡" },
        isReversed: false,
      };
      return {
        ResultCode: 0,
        Result: {
          reading,
          reportPreview: "[牌阵综览]\n原生测试报告",
          completeCoreReportAvailable: true,
        },
      };
    });
    render(<TarotSpreadBoard />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(1));

    const overviewText = document.querySelector(".lens-pane")?.textContent || "";
    expect(overviewText).toContain("切牌卡");
    expect(overviewText).toContain("底牌卡");
    expect(overviewText).toContain("指示卡");
    expect(overviewText).toContain("首逆");
    expect(overviewText).toContain("覆盖牌");
    expect(overviewText).toContain("翻至第 2 张现逆位");
    expect(overviewText).toContain("覆盖卡");

    fireEvent.click(screen.getByRole("tab", { name: "牌位" }));
    const positionsText = document.querySelector(".lens-pane")?.textContent || "";
    expect(positionsText).toContain("切牌卡");
    expect(positionsText).toContain("底牌卡");
    expect(positionsText).toContain("指示卡");
    expect(positionsText).toContain("覆盖卡");
  });

  it("日课使用固定的时地种子并沿用当前逆位选项", async () => {
    const chart: Chart = {
      kind: "tarot", name: "日课样本", calculatedAt: "2026-11-01T00:00:00Z", coreVersion: "test",
      params: { date: "1990-01-01", time: "08:15:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "female" },
      result: {},
    };
    const dailyBaseSeed = "日课样本|1990-01-01|08:15:00|30n00|120e00";
    render(<TarotSpreadBoard chart={chart} />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(1));
    expect(bridge.invoke.mock.calls[0][1]).not.toHaveProperty("seed", dailyBaseSeed);
    fireEvent.click(screen.getByRole("checkbox", { name: "逆位" }));
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole("tab", { name: "日课" }));

    const expected = buildDailyCourse({
      dateStr: todayStr(), baseSeed: dailyBaseSeed, deckId: "rws", reversals: false,
    });
    expect(expected).not.toBeNull();
    await waitFor(() => expect(screen.getByTestId("tarot-daily-name").textContent)
      .toContain(expected!.nameCn));
    expect(screen.getByTestId("tarot-daily-name").textContent)
      .toContain(expected!.orientation);
  });

  it("历史牌组的今日牌可以记入日课日志", () => {
    render(<TarotDailyCard today="2026-10-17" baseSeed="x" deckId="minchiate" />);
    fireEvent.click(screen.getByRole("button", { name: "记入日课" }));
    expect(JSON.parse(localStorage.getItem(DAILY_LOG_KEY)!)).toMatchObject([
      { d: "2026-10-17", deck: "minchiate" },
    ]);
  });

  it("牌面样式默认真实牌面，完整和仅大牌的牌组显示对应说明", async () => {
    render(<TarotSpreadBoard />);
    await waitFor(() => expect(screen.getByRole("radio", { name: "简约符号" })).toBeDefined());
    expect(screen.getByRole("radio", { name: "真实牌面" })
      .getAttribute("aria-checked")).toBe("true");

    chooseSelectOption(/流派 \/ 牌组/, `${sourceDeck("thoth").title} (${sourceDeck("thoth").count}张)`);
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith(
      "tarot/complete-core-reading",
      expect.objectContaining({ deckId: "thoth" }),
    ));
    expect(screen.queryByRole("radio", { name: "简约符号" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "真实牌面" })).toBeNull();

    chooseSelectOption(/流派 \/ 牌组/, `${sourceDeck("tdm").title} (${sourceDeck("tdm").count}张)`);
    await waitFor(() => expect(screen.getByRole("radio", { name: "真实牌面" })).toBeDefined());
    fireEvent.click(screen.getByRole("radio", { name: "真实牌面" }));
    expect(screen.getByText(/马赛牌面为 Jean Noblet 木刻复原/)).toBeDefined();
    expect(screen.queryByText(/真实牌面仅收录 22 张大牌/)).toBeNull();

    chooseSelectOption(/流派 \/ 牌组/, `${sourceDeck("wirth").title} (${sourceDeck("wirth").count}张)`);
    expect(await screen.findByText(/真实牌面仅收录 22 张大牌/)).toBeDefined();
  });

  it("牌阵选择器可按关键词搜索且保留分组", async () => {
    render(<TarotSpreadBoard />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(1));
    openSelect("牌阵模式");

    const search = await screen.findByPlaceholderText("搜索牌阵…");
    fireEvent.change(search, { target: { value: "凯尔特" } });
    const popover = document.querySelector('[role="listbox"]') as HTMLElement;
    expect(within(popover).getByText("结构大阵")).toBeDefined();
    expect(within(popover).getAllByText(STARQUE_SPREADS.celtic.label).length)
      .toBeGreaterThan(0);
    expect(within(popover).queryByText(STARQUE_SPREADS.single.label)).toBeNull();
  });

  it("窄屏下搜索和选择牌阵保持可用", () => {
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 320 });
    const { unmount } = render(
      <FieldSelect
        label="牌阵模式"
        searchable
        groups={[{
          header: "结构大阵",
          options: [
            { value: "celtic", label: STARQUE_SPREADS.celtic.label },
            { value: "three", label: STARQUE_SPREADS.three.label },
          ],
        }]}
      />,
    );
    openSelect("牌阵模式");
    fireEvent.change(screen.getByPlaceholderText("搜索…"), { target: { value: "凯尔特" } });
    chooseOpenOption(STARQUE_SPREADS.celtic.label);
    expect(screen.getByRole("combobox", { name: "牌阵模式" })).toHaveTextContent(STARQUE_SPREADS.celtic.label);
    unmount();
    Object.defineProperty(window, "innerWidth", { configurable: true, value: originalWidth });
  });

  it("matrix 牌阵按原版行列标签渲染", async () => {
    render(<TarotSpreadBoard />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(1));
    chooseSelectOption("牌阵模式", STARQUE_SPREADS.hero22.label);
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith(
      "tarot/complete-core-reading",
      expect.objectContaining({ spreadType: "hero22" }),
    ));
    await waitFor(() => expect(document.querySelector(".tarot-matrix-grid")).not.toBeNull());
    expect(document.querySelectorAll(".tarot-matrix-cell.has-card")).toHaveLength(22);
    expect(screen.getByText("本质(首尾)")).toBeDefined();
    expect(screen.getByText("现状")).toBeDefined();
  });
});
