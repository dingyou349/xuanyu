import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { chooseSelectOption } from "./helpers/select";

const bridge = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  invoke: vi.fn(),
}));

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: bridge.isTauri,
  invokeUniversalBackendRpc: bridge.invoke,
}));

import { TarotSpreadBoard } from "../src/renderers/TarotSpread";
import {
  STARQUE_SPREADS,
  nativeEndpoint,
  originalDefaults,
  sourceDeck,
  validateNativeStarqueResult,
} from "../src/renderers/tarot/starqueNativeContract";
import { STARQUE_PREFS_KEY } from "../src/renderers/tarot/starqueUiPrefs";
import { STARQUE_ARCHIVE_KEY } from "../src/renderers/tarot/starqueNativeArchive";

function card(id: number, name: string) {
  return {
    id, sid: `sid_${id}`, name_cn: name, name_en: name, arcana: "major",
    number: id, element: "fire", keywords_upright: [`${name}正`],
    keywords_reversed: [`${name}逆`], meaningsManual: { up: `${name}正位`, rev: `${name}逆位` },
    astro: "Aries",
  };
}

const STRUCTURED = {
  summary: {
    total: 3, suitCount: { wands: 1, cups: 0, swords: 0, pentacles: 0 },
    elemCount: { fire: 1, water: 0, air: 0, earth: 0 },
    majors: 1, courts: 0, reversed: 0, domElement: "fire", domElementCn: "火",
    repeats: {}, activePassive: { yang: 1, yin: 0, verdict: "主动出击期" },
    reversalDiagnosis: null, modeCount: { 本位: 0, 固定: 0, 变动: 0 },
    planetGroups: [], signGroups: [], oddEven: { odd: 0, even: 0 },
    phaseTally: { "上升(初发)": 0, "续座(全盛)": 0, "下降(收变)": 0 },
    majorRatioNote: null, elementInteraction: null,
  },
  verdict: {
    mode: "majority", label: "YES 是", score: 2, note: null,
    quintMode: "standard",
    quint: { cardId: 8, card: card(8, "力量") },
    theosophical: null,
  },
  quint: { cardId: 8, card: card(8, "力量") },
  timing: {
    method: "suit_unit", label: "花色单位",
    lines: ["位置1:愚者 → 大牌:时机由命运定,难以精确计时"],
  },
  comboHints: [{
    key: "wish", theme: "许愿牌", matched: ["圣杯九"],
    hint: "心愿之牌在场(正位尤吉)——所求有成的传统吉征。", guard: null,
  }],
  birthCards: {
    personality: { number: 4, cardId: 3, card: card(3, "皇帝") },
    soul: { number: 4, cardId: 3, card: card(3, "皇帝") },
    year: null,
  },
};

function readingFor(deckId: string, spreadType: string, seed: string) {
  const spread = STARQUE_SPREADS[spreadType];
  return {
    deckId, spreadType, seed,
    draws: Array.from({ length: spread.count }, (_, index) => ({
      position: { ...spread.positions[index], i: index + 1 },
      cardId: index, isReversed: false, card: card(index, `原生牌${index}`),
    })),
    settings: { verdictMode: "majority", quintMode: "standard",
      timingMethod: "suit_unit", timingUnit: "周", birth: {} },
    restIds: [], ...STRUCTURED,
  };
}

beforeEach(() => {
  bridge.isTauri.mockReturnValue(true);
  bridge.invoke.mockReset();
  localStorage.removeItem(STARQUE_PREFS_KEY);
  localStorage.removeItem(STARQUE_ARCHIVE_KEY);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("塔罗结构化报告接线", () => {
  it("BOTA 走 tarot/bota-full-report，并从 wrapper 读取真实结构化字段", () => {
    const deck = sourceDeck("bota");
    const request = {
      deckId: "bota", spreadType: "three", seed: "bota-seed",
      settings: originalDefaults(deck), reportOptions: { clarifier: false },
    };
    expect(nativeEndpoint("bota")).toBe("tarot/bota-full-report");
    const reading = readingFor("bota", "three", "bota-seed");
    const validated = validateNativeStarqueResult({
      ResultCode: 0,
      Result: {
        reading, reportPreview: "[牌阵综览]\nBOTA 原生报告",
        completeBotaReportAvailable: true, ...STRUCTURED,
      },
    }, request);
    expect(validated.reportLevel).toBe("complete-native-report");
    expect(validated.structured.verdict!.label).toBe("YES 是");
    expect(validated.structured.quint!.card.name_cn).toBe("力量");
    expect(validated.structured.timing!.lines[0]).toContain("时机由命运定");
    expect(validated.structured.comboHints![0].theme).toBe("许愿牌");
    expect(validated.structured.birthCards!.personality.card.name_cn).toBe("皇帝");
    expect(() => validateNativeStarqueResult({
      ResultCode: 0,
      Result: { reading, reportPreview: "x", completeBotaReportAvailable: false },
    }, request)).toThrow("完整报告");
  });

  it("历史牌组完整报告继续渲染 Rust structured 综合/定局/计时/组合/生命牌", async () => {
    bridge.invoke.mockImplementation(async (_endpoint: string, request: any) => {
      if (request.deckId === "bota") {
        return { ResultCode: 0, Result: {
          reading: readingFor("bota", request.spreadType, request.seed),
          reportPreview: "[牌阵综览]\nBOTA 原生报告",
          completeBotaReportAvailable: true, ...STRUCTURED,
        } };
      }
      if (request.deckId === "minchiate") {
        return { ResultCode: 0, Result: {
          reading: readingFor("minchiate", request.spreadType, request.seed),
          reportPreview: "[牌阵综览]\n历史牌组原生报告", completeHistoricalReportAvailable: true,
        } };
      }
      return { ResultCode: 0, Result: {
        reading: readingFor("rws", request.spreadType, request.seed),
        reportPreview: "[牌阵综览]\nRWS 原生报告", completeCoreReportAvailable: true,
      } };
    });
    render(<TarotSpreadBoard />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(1));

    chooseSelectOption(/流派 \/ 牌组/, `${sourceDeck("minchiate").title} (${sourceDeck("minchiate").count}张)`);
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith(
      "tarot/historical-full-report", expect.objectContaining({ deckId: "minchiate" }),
    ));

    fireEvent.click(screen.getByRole("tab", { name: "综合" }));
    await waitFor(() => expect(screen.getByText("总牌数 3")).toBeDefined());
    expect(screen.queryByText(/未取数：该牌组无完整文本报告/)).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "定局" }));
    await waitFor(() => expect(screen.getByText("定局（原生 Rust）")).toBeDefined());
    const verdictText = document.body.textContent || "";
    expect(verdictText).toContain("Yes/No：YES 是");
    expect(verdictText).toContain("精华牌：力量");
    expect(verdictText).toContain("时机由命运定");
    expect(verdictText).toContain("许愿牌");

    fireEvent.click(screen.getByRole("tab", { name: "生命牌" }));
    await waitFor(() => expect(screen.getByText("生命牌（原生 Rust）")).toBeDefined());
    expect(screen.getAllByText(/皇帝/).length).toBeGreaterThan(0);

    chooseSelectOption(/流派 \/ 牌组/, `${sourceDeck("bota").title} (${sourceDeck("bota").count}张)`);
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith(
      "tarot/bota-full-report", expect.objectContaining({ deckId: "bota" }),
    ));
    fireEvent.click(screen.getByRole("tab", { name: "定局" }));
    await waitFor(() => expect(screen.getByText("定局（原生 Rust）")).toBeDefined());
    expect(document.body.textContent).toContain("Yes/No：YES 是");
  });
});
