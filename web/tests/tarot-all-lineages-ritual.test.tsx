import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";

const bridge = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => true,
  invokeUniversalBackendRpc: bridge.invoke,
}));

import {
  STARQUE_DECKS,
  STARQUE_SPREADS,
  nativeEndpoint,
  originalDefaults,
  sourceDeck,
} from "../src/renderers/tarot/starqueNativeContract";
import { getTarotRitualProfile } from "../src/renderers/tarot/tarotRitualLineages";
import { TarotRitualStage } from "../src/renderers/tarot/TarotRitualStage";
import { TarotCardsStage } from "../src/renderers/tarot/TarotCardsStage";
import { TarotSpreadBoard } from "../src/renderers/tarot/TarotSpread";

function makeCard(id: number, sid: string, nameCn: string, arcana = "major") {
  return {
    id,
    sid,
    name_cn: nameCn,
    name_en: sid,
    arcana,
    symbol: "✦",
    element: "fire",
    keywords_upright: ["清晰", "行动"],
    keywords_reversed: ["内省", "迟缓"],
    meaningsManual: { up: "正位启示", rev: "逆位启示" },
  };
}

function makeMockResponse(request: any) {
  const endpoint = nativeEndpoint(request.deckId);
  const flag =
    endpoint === "tarot/complete-core-reading"
      ? "completeCoreReportAvailable"
      : endpoint === "tarot/oracle36-full-report"
        ? "completeOracle36ReportAvailable"
        : "completeHistoricalReportAvailable";

  if (request.spreadType === "opening_of_key") {
    const sig = makeCard(35, "wands_king", "权杖国王", "court");
    return {
      ResultCode: 0,
      Result: {
        reading: {
          deckId: request.deckId,
          spreadType: "opening_of_key",
          seed: request.seed,
          draws: [],
          significator: { card: sig, isReversed: false },
          ook: {
            sigId: 35,
            operations: [
              {
                op: 1,
                name: "四元素 / YHVH 四界",
                pileLabel: "火·权杖界(Yod)",
                pileIndex: 0,
                pileSize: 20,
                chain: [
                  { card: sig, isReversed: false },
                  { card: makeCard(1, "the_magician", "魔术师"), isReversed: false },
                ],
                pairs: [{ a: sig, b: makeCard(19, "the_sun", "太阳"), strength: "友善增力" }],
              },
              {
                op: 2,
                name: "黄道十二宫",
                pileLabel: "第 5 宫/旬",
                pileIndex: 4,
                pileSize: 7,
                chain: [{ card: sig, isReversed: false }],
                pairs: [],
              },
            ],
            op5: { op: 5, name: "细化 / 收束", summary: "五操作最终合流于创造与显化。" },
          },
        },
        reportPreview: "[开钥五操作测试报告]",
        [flag]: true,
      },
    };
  }

  if (request.spreadType === "first_reversal") {
    const hitCard = makeCard(12, "the_hanged_man", "倒吊人");
    return {
      ResultCode: 0,
      Result: {
        reading: {
          deckId: request.deckId,
          spreadType: "first_reversal",
          seed: request.seed,
          draws: [
            {
              cardId: 12,
              isReversed: true,
              position: { i: 1, label: "首张逆位", meaning: "当前最需觉察的逆向能量" },
              card: hitCard,
            },
          ],
          firstReversal: {
            count: 3,
            level: "中等在场",
            note: "数张内现逆位：议题在场，可正常展开解读。",
          },
          summary: { total: 1, majors: 1, courts: 0, reversed: 1, domElementCn: "水" },
        },
        reportPreview: "[单张首逆测试报告]",
        [flag]: true,
      },
    };
  }

  if (request.spreadType === "grand_tableau") {
    const draws = Array.from({ length: 36 }, (_, idx) => ({
      cardId: idx + 1,
      isReversed: false,
      position: { i: idx + 1, label: `第 ${idx + 1} 宫`, meaning: "" },
      card: makeCard(
        idx + 1,
        `lenormand_${String(idx + 1).padStart(2, "0")}`,
        idx === 4 ? "男人" : idx === 11 ? "女人" : `雷诺曼${idx + 1}`,
        "lenormand",
      ),
    }));
    return {
      ResultCode: 0,
      Result: {
        reading: {
          deckId: request.deckId,
          spreadType: "grand_tableau",
          seed: request.seed,
          draws,
          lenormand: {
            kind: "gt",
            gt: {
              cols: 8,
              man: { row: 0, col: 4, idx: 4 },
              woman: { row: 1, col: 3, idx: 11 },
              manName: "男人",
              womanName: "女人",
              corners: ["雷诺曼1", "雷诺曼8", "雷诺曼33", "雷诺曼36"],
              houses: draws.map((_, i) => ({ pos: i + 1, house: `宫${i + 1}`, card: `牌${i + 1}`, read: "" })),
            },
          },
        },
        reportPreview: "[36张大牌阵测试报告]",
        [flag]: true,
      },
    };
  }

  const spread = STARQUE_SPREADS[request.spreadType];
  const count = spread?.count || 3;
  const draws = Array.from({ length: count }, (_, idx) => ({
    cardId: idx,
    isReversed: false,
    position: {
      i: idx + 1,
      label: spread?.positions?.[idx]?.label || `牌位${idx + 1}`,
      meaning: spread?.positions?.[idx]?.meaning || "",
    },
    card: makeCard(idx, `card_${idx}`, `牌${idx + 1}`),
  }));
  return {
    ResultCode: 0,
    Result: {
      reading: {
        deckId: request.deckId,
        spreadType: request.spreadType,
        seed: request.seed,
        draws,
        cutCard: request.settings?.showCutCard
          ? { card: makeCard(17, "the_star", "星星"), isReversed: false }
          : null,
        bottomCard: request.settings?.showBottomCard
          ? { card: makeCard(18, "the_moon", "月亮"), isReversed: true }
          : null,
      },
      reportPreview: "[通用牌阵测试报告]",
      [flag]: true,
    },
  };
}

describe("全牌系 · 全牌阵塔罗与神谕交互占卜体系", () => {
  beforeEach(() => {
    localStorage.clear();
    resetStudioPreferencesForTest();
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query,
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    bridge.invoke.mockReset().mockImplementation(async (_ep: string, req: any) => makeMockResponse(req));
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    resetStudioPreferencesForTest();
    vi.unstubAllGlobals();
  });

  it("全部 14 套牌系均具备有效仪轨配置，无失效快捷牌阵 ID，且准确区分 22/36/52/78/97 张池", () => {
    expect(STARQUE_DECKS).toHaveLength(14);
    for (const deck of STARQUE_DECKS) {
      const profile = getTarotRitualProfile(deck, deck.caps.spreads[0], originalDefaults(deck));
      expect(profile.quickSpreadIds.length).toBeGreaterThanOrEqual(4);
      for (const sid of profile.quickSpreadIds) {
        expect(STARQUE_SPREADS[sid]).toBeDefined();
        expect(deck.caps.spreads).toContain(sid);
      }
      for (const prompt of profile.quickPrompts) {
        expect(deck.caps.spreads).toContain(prompt.preferredSpread);
      }
    }

    // 22 Major Arcana decks and causal7 MUST have exact 22-card fan (never 24!)
    const wirth = getTarotRitualProfile(sourceDeck("wirth"), "croix");
    expect(wirth.poolSize).toBe(22);
    expect(wirth.fanCardCount).toBe(22);
    expect(wirth.shuffleStyle).toBe("brassage");
    expect(wirth.cutStyle).toBe("left_hand_three");

    const causal = getTarotRitualProfile(sourceDeck("rws"), "causal7");
    expect(causal.poolSize).toBe(22);
    expect(causal.fanCardCount).toBe(22);

    // 97-card Minchiate Renaissance deck uses overhand shuffle and advertises 97 pool
    const minchiate = getTarotRitualProfile(sourceDeck("minchiate"), "horseshoe");
    expect(minchiate.poolSize).toBe(97);
    expect(minchiate.shuffleStyle).toBe("overhand");
    expect(minchiate.poolBadge).toContain("97");

    // Thoth Opening of the Key requires Significator and YHVH 4-pile right-to-left cut
    const ook = getTarotRitualProfile(sourceDeck("thoth"), "opening_of_key");
    expect(ook.requiresSignificator).toBe(true);
    expect(ook.cutStyle).toBe("yhvh_four");
    expect(ook.cutPiles).toHaveLength(4);
    expect(ook.dealArchetype).toBe("opening_of_key");

    // Lenormand Grand Tableau routes to 36-card sequential deal, not 24-card fan
    const gt = getTarotRitualProfile(sourceDeck("lenormand"), "grand_tableau");
    expect(gt.dealArchetype).toBe("grand_tableau");
    expect(gt.quickSpreadIds).toEqual(["single", "lenormand_3", "lenormand_box9", "grand_tableau"]);

    // RWS fingers3 enables the Three Fingers of Fate ritual step
    const f3 = getTarotRitualProfile(sourceDeck("rws"), "three", {
      reversals: true,
      reversalGen: "fingers3",
    });
    expect(f3.usesFingers3Step).toBe(true);
  });

  it("托特开钥五操作：未选指示牌时拦截，选定后走 YHVH 四界切并进入五操作交互祭台", async () => {
    const deck = sourceDeck("thoth");
    let currentSettings = originalDefaults(deck);
    const onComplete = vi.fn();

    const Wrapper = () => {
      const [settings, setSettings] = React.useState(currentSettings);
      return (
        <TarotRitualStage
          deck={deck}
          spreadId="opening_of_key"
          settings={settings}
          onChangeSetting={(k, v) => {
            setSettings((prev) => {
              const next = { ...prev, [k]: v };
              currentSettings = next;
              return next;
            });
          }}
          questionDraft="开钥全盘测试"
          busy={false}
          hasExistingReading={false}
          soundEnabled={false}
          onQuestionChange={() => {}}
          onSelectSpread={() => {}}
          onOpenPicker={() => {}}
          onCompleteRitual={onComplete}
          onSkipToDirectDraw={() => {}}
          onCancel={() => {}}
        />
      );
    };

    render(<Wrapper />);
    // Start button disabled until Significator is selected
    const startBtn = screen.getByRole("button", { name: /请先在上方选定指示牌/ });
    expect(startBtn).toBeDisabled();

    // Select Court Card Significator inline
    fireEvent.click(screen.getByRole("button", { name: "直选 16 宫廷牌" }));
    const unlockedStart = screen.getByRole("button", { name: /开始洗牌/ });
    expect(unlockedStart).toBeEnabled();
    fireEvent.click(unlockedStart);

    // Shuffle -> YHVH 4-pile Cut
    fireEvent.click(screen.getByRole("button", { name: /完成洗牌/ }));
    const cutStep = screen.getByTestId("tarot-cut-step");
    expect(cutStep).toHaveAttribute("data-cut-style", "yhvh_four");
    expect(within(cutStep).getAllByRole("button", { name: /^选择/ })).toHaveLength(4);
    fireEvent.click(within(cutStep).getByRole("button", { name: /依 YHVH 圣名序合拢/ }));

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(onComplete.mock.calls[0][0].seed).toMatch(/c1234-/);
  });

  it("伟特单张首逆占卜：逆位关闭时给出自动开启守护，切牌后逐张翻过正位并在第 N 张逆位命中", async () => {
    const deck = sourceDeck("rws");
    const onCommit = vi.fn();
    const prepare = vi.fn(async (seed: string) => {
      const resp = makeMockResponse({ deckId: "rws", spreadType: "first_reversal", seed });
      return {
        reading: resp.Result.reading,
        reportPreview: resp.Result.reportPreview,
        endpoint: "tarot/complete-core-reading",
        reportLevel: "complete-native-report" as const,
        structured: { summary: null, verdict: null, quint: null, timing: null, comboHints: null, birthCards: null },
      };
    });

    const Wrapper = () => {
      const [settings, setSettings] = React.useState({ ...originalDefaults(deck), reversals: false });
      return (
        <TarotRitualStage
          deck={deck}
          spreadId="first_reversal"
          settings={settings}
          onChangeSetting={(k, v) => setSettings((prev) => ({ ...prev, [k]: v }))}
          onPrepareFirstReversal={prepare}
          onCommitPreparedReading={onCommit}
          questionDraft="潜藏阻滞是什么？"
          busy={false}
          hasExistingReading={false}
          soundEnabled={false}
          onQuestionChange={() => {}}
          onSelectSpread={() => {}}
          onOpenPicker={() => {}}
          onCompleteRitual={() => {}}
          onSkipToDirectDraw={() => {}}
          onCancel={() => {}}
        />
      );
    };

    render(<Wrapper />);
    expect(screen.getByTestId("tarot-first-rev-guard")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /开始洗牌/ }));
    fireEvent.click(screen.getByRole("button", { name: /完成洗牌/ }));
    fireEvent.click(screen.getByRole("button", { name: /顺手一刀切开/ }));

    const step = await screen.findByTestId("tarot-first-reversal-step");
    await waitFor(() => expect(prepare).toHaveBeenCalledTimes(1));

    // Turn cards 1 and 2 (upright pass-bys), then card 3 hits reversed
    fireEvent.click(within(step).getByRole("button", { name: "翻开第 1 张" }));
    expect(step).toHaveTextContent("已掠过 1 张正位牌");
    fireEvent.click(within(step).getByRole("button", { name: "翻开第 2 张" }));
    expect(step).toHaveTextContent("已掠过 2 张正位牌");
    fireEvent.click(within(step).getByRole("button", { name: "翻开第 3 张" }));

    expect(within(step).getByTestId("tarot-first-rev-hit")).toHaveTextContent("倒吊人（逆位）");
    expect(within(step).getByTestId("tarot-first-rev-hit")).toHaveTextContent("第 3 张命中 · 中等在场");
    fireEvent.click(within(step).getByRole("button", { name: /进入暗夜牌桌详读/ }));
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it("因果七杯（22大牌扇 + 固定图钥圣杯七）、埃蒂拉男女双指示牌与三指定牌完整闭环", async () => {
    const rws = sourceDeck("rws");
    render(
      <TarotRitualStage
        deck={rws}
        spreadId="causal7"
        settings={{ ...originalDefaults(rws), reversals: true, reversalGen: "fingers3" }}
        questionDraft=""
        busy={false}
        hasExistingReading={false}
        soundEnabled={false}
        onQuestionChange={() => {}}
        onSelectSpread={() => {}}
        onOpenPicker={() => {}}
        onCompleteRitual={() => {}}
        onSkipToDirectDraw={() => {}}
        onCancel={() => {}}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /开始洗牌/ }));
    fireEvent.click(screen.getByRole("button", { name: /完成洗牌 · 命运三指/ }));

    // Act 2B Three Fingers of Fate
    const f3 = screen.getByTestId("tarot-fingers3-step");
    fireEvent.click(within(f3).getByRole("button", { name: /随机定下三枚命运之指/ }));

    // Act 3 Cut -> Act 4 Exact 22-card fan + fixed Seven of Cups center
    const cutStep = await screen.findByTestId("tarot-cut-step");
    fireEvent.click(within(cutStep).getByRole("button", { name: /顺手一刀切开/ }));

    const fanStep = await screen.findByTestId("tarot-fan-step");
    expect(fanStep).toHaveAttribute("data-fan-size", "22");
    expect(within(fanStep).getAllByRole("button", { name: /^抽取扇面第 \d+ 张牌$/ })).toHaveLength(22);
    expect(within(fanStep).getByTestId("tarot-mini-fixed-center")).toHaveTextContent("圣杯七");

    // Etteilla dual significator selector
    cleanup();
    const etteilla = sourceDeck("etteilla");
    const onChangeSetting = vi.fn();
    render(
      <TarotRitualStage
        deck={etteilla}
        spreadId="three"
        settings={originalDefaults(etteilla)}
        onChangeSetting={onChangeSetting}
        questionDraft=""
        busy={false}
        hasExistingReading={false}
        soundEnabled={false}
        onQuestionChange={() => {}}
        onSelectSpread={() => {}}
        onOpenPicker={() => {}}
        onCompleteRitual={() => {}}
        onSkipToDirectDraw={() => {}}
        onCancel={() => {}}
      />,
    );
    const dual = screen.getByTestId("tarot-sig-etteilla");
    fireEvent.click(within(dual).getByRole("button", { name: "女问者 · 牌八" }));
    expect(onChangeSetting).toHaveBeenCalledWith(
      "sig",
      expect.objectContaining({ mode: "etteilla", gender: "female" }),
    );
  });

  it("雷诺曼 36 张大牌阵透视高亮栏、开钥五操作分步揭晓与切牌/牌底牌独立翻牌槽", () => {
    const gtResp = makeMockResponse({ deckId: "lenormand", spreadType: "grand_tableau", seed: "gt-1" });
    const { container } = render(
      <TarotCardsStage
        spread={[]}
        selectedIdx={0}
        setSelectedIdx={() => {}}
        school="lenormand"
        cardStyle="symbol"
        handleToggleCardOrientation={() => {}}
        native={{
          reading: gtResp.Result.reading,
          deckId: "lenormand",
          spreadId: "grand_tableau",
          onUnsupportedOrientation: () => {},
          soundEnabled: false,
        }}
      />,
    );

    const gtBar = screen.getByTestId("tarot-gt-lens-bar");
    fireEvent.click(within(gtBar).getByRole("button", { name: "命运四底牌" }));
    expect(container.querySelectorAll(".tarot-card-slot.is-gt-focus")).toHaveLength(4);
    expect(container.querySelectorAll(".tarot-card-slot.is-gt-dim")).toHaveLength(32);

    // Cut Card & Bottom Card sealed flip slots on altar
    cleanup();
    const specialResp = makeMockResponse({
      deckId: "rws",
      spreadType: "three",
      seed: "sp-1",
      settings: { showCutCard: true, showBottomCard: true },
    });
    render(
      <TarotCardsStage
        spread={[]}
        selectedIdx={0}
        setSelectedIdx={() => {}}
        school="rws"
        cardStyle="symbol"
        handleToggleCardOrientation={() => {}}
        native={{
          reading: specialResp.Result.reading,
          deckId: "rws",
          spreadId: "three",
          isRitualDeal: true,
          revealedIndices: new Set<number>(),
          onUnsupportedOrientation: () => {},
          soundEnabled: false,
        }}
      />,
    );
    const cutSlot = screen.getByTestId("tarot-special-slot-cut");
    expect(cutSlot).toHaveTextContent("覆面静候");
    fireEvent.click(cutSlot);
    expect(cutSlot).toHaveTextContent("星星");

    // Opening of the Key step-by-step interactive altar
    cleanup();
    const ookResp = makeMockResponse({ deckId: "thoth", spreadType: "opening_of_key", seed: "ook-1" });
    render(
      <TarotCardsStage
        spread={[]}
        selectedIdx={0}
        setSelectedIdx={() => {}}
        school="thoth"
        cardStyle="symbol"
        handleToggleCardOrientation={() => {}}
        native={{
          reading: ookResp.Result.reading,
          deckId: "thoth",
          spreadId: "opening_of_key",
          isRitualDeal: true,
          onUnsupportedOrientation: () => {},
          soundEnabled: false,
        }}
      />,
    );
    const ookAltar = screen.getByTestId("tarot-opening-altar");
    expect(ookAltar).toHaveTextContent("指示牌落此界");
    fireEvent.click(within(ookAltar).getByRole("button", { name: /展开操作 2/ }));
    expect(ookAltar).toHaveTextContent("黄道十二宫");
  });

  it("从完整工作台切入实体牌模式时，仪式台直接展示逐位录入网格并可无缝切回线上仪式", () => {
    render(<TarotSpreadBoard defaultRitualOnFreshEntry />);
    fireEvent.click(screen.getByRole("button", { name: /我用实体牌抽/ }));
    expect(screen.getByTestId("tarot-physical-step")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /切回线上沉浸仪式/ }));
    expect(screen.getByTestId("tarot-intent-step")).toBeVisible();
  });
});
