import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";

const bridge = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => true,
  invokeUniversalBackendRpc: bridge.invoke,
}));

import { TarotSpreadBoard } from "../src/renderers/tarot/TarotSpread";
import { TarotDailyCard } from "../src/renderers/tarot/TarotDailyCard";
import { STARQUE_SPREADS, nativeEndpoint } from "../src/renderers/tarot/starqueNativeContract";
import { TAROT_RITUAL_PREFS_KEY } from "../src/renderers/tarot/tarotRitualPrefs";

function makeMockReading(request: any) {
  const spread = STARQUE_SPREADS[request.spreadType];
  const count = spread?.count || 3;
  const draws = Array.from({ length: count }, (_, idx) => ({
    cardId: idx,
    isReversed: idx === 1,
    position: {
      i: idx + 1,
      label: spread?.positions?.[idx]?.label || `牌位${idx + 1}`,
      meaning: spread?.positions?.[idx]?.meaning || `含义${idx + 1}`,
    },
    card: {
      id: idx,
      sid: idx === 0 ? "the_star" : idx === 1 ? "wands_03" : "the_sun",
      name_cn: idx === 0 ? "星星" : idx === 1 ? "权杖三" : "太阳",
      name_en: idx === 0 ? "The Star" : idx === 1 ? "Three of Wands" : "The Sun",
      arcana: idx === 1 ? "minor" : "major",
      suit: idx === 1 ? "wands" : undefined,
      number: idx === 0 ? 17 : idx === 1 ? 3 : 19,
      element: idx === 0 ? "air" : "fire",
      keywords_upright: ["希望", "明朗"],
      keywords_reversed: ["等待", "蓄力"],
      meaningsManual: { up: "正位指引", rev: "逆位指引" },
    },
  }));
  const endpoint = nativeEndpoint(request.deckId);
  const flag =
    endpoint === "tarot/complete-core-reading"
      ? "completeCoreReportAvailable"
      : "completeHistoricalReportAvailable";
  return {
    ResultCode: 0,
    Result: {
      reading: {
        deckId: request.deckId,
        spreadType: request.spreadType,
        seed: request.seed,
        draws,
        summary: { total: count, majors: 2, courts: 0, reversed: 1, domElementCn: "火" },
        verdict: { label: "光明展开", note: "循序推进" },
      },
      reportPreview: "[牌阵综览]\n五幕仪式测试报告",
      [flag]: true,
    },
  };
}

describe("塔罗五幕沉浸仪式、桌布氛围、波浪揭牌与今日一牌翻牌仪式", () => {
  beforeEach(() => {
    localStorage.clear();
    resetStudioPreferencesForTest();
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query,
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    bridge.invoke.mockReset().mockImplementation(async (_ep: string, req: any) => makeMockReading(req));
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    localStorage.clear();
    resetStudioPreferencesForTest();
    vi.unstubAllGlobals();
  });

  it("首次进入塔罗默认开启五幕仪式台（零剧透预抽），完成设问 → 叠洗 → 三叠切牌 → 迷你牌阵落位 → 波浪揭牌", async () => {
    render(<TarotSpreadBoard defaultRitualOnFreshEntry />);

    // Fresh entry starts on ritual stage with ZERO premature auto-draw
    const ritual = screen.getByTestId("tarot-ritual-stage");
    expect(ritual).toBeVisible();
    expect(bridge.invoke).not.toHaveBeenCalled();
    expect(ritual.textContent).not.toContain("真随机熵");

    // Independent altar cloth switcher + sound mute toggle inside ambience popover work & persist
    const ambienceBtn = within(ritual).getByRole("button", { name: "桌布与音效氛围设置" });
    fireEvent.click(ambienceBtn);
    expect(ambienceBtn).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(within(ritual).getByRole("radio", { name: /温润檀麻/ }));
    expect(ritual).toHaveAttribute("data-altar-cloth", "linen");
    fireEvent.click(within(ritual).getByRole("button", { name: "关闭塔罗仪式音效" }));
    expect(JSON.parse(localStorage.getItem(TAROT_RITUAL_PREFS_KEY) || "{}")).toMatchObject({
      soundEnabled: false,
      altarCloth: "linen",
    });
    fireEvent.click(ambienceBtn);
    expect(ambienceBtn).toHaveAttribute("aria-expanded", "false");

    // Act 1 -> Act 2: Intent & Interactive Shuffle stacking
    fireEvent.change(within(ritual).getByLabelText("仪式占问主题"), {
      target: { value: "新季度合作走势如何？" },
    });
    fireEvent.click(within(ritual).getByRole("button", { name: /开始洗牌/ }));
    expect(within(ritual).getByTestId("tarot-shuffle-step")).toHaveTextContent("已洗牌 1 次");
    fireEvent.click(within(ritual).getByRole("button", { name: /再搓洗一次/ }));
    expect(within(ritual).getByTestId("tarot-shuffle-step")).toHaveTextContent("已洗牌 2 次");

    // Act 2 -> Act 3: 3-Pile Cut ordering
    fireEvent.click(within(ritual).getByRole("button", { name: /完成洗牌/ }));
    expect(within(ritual).getByTestId("tarot-cut-step")).toBeVisible();
    fireEvent.click(within(ritual).getByRole("button", { name: /选择中叠/ }));
    fireEvent.click(within(ritual).getByRole("button", { name: /选择右叠/ }));
    fireEvent.click(within(ritual).getByRole("button", { name: /选择左叠/ }));

    // Act 3 -> Act 4: Fan pick + live mini-spread preview
    const fanRegion = await within(ritual).findByRole("region", { name: "弧形塔罗摸牌扇面" });
    const miniTray = within(ritual).getByTestId("tarot-mini-spread-tray");
    expect(miniTray.querySelectorAll(".tarot-mini-slot")).toHaveLength(3);

    fireEvent.click(within(fanRegion).getByRole("button", { name: "抽取扇面第 4 张牌" }));
    expect(miniTray.querySelectorAll(".tarot-mini-slot.is-filled")).toHaveLength(1);
    fireEvent.click(within(fanRegion).getByRole("button", { name: "抽取扇面第 11 张牌" }));
    expect(miniTray.querySelectorAll(".tarot-mini-slot.is-filled")).toHaveLength(2);
    fireEvent.click(within(fanRegion).getByRole("button", { name: "抽取扇面第 20 张牌" }));

    // Seed fuses picks + shuffle count + cut order + entropy -> passed straight to native Rust
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(1));
    const req = bridge.invoke.mock.calls[0][1];
    expect(req.seed).toMatch(/^pick:04-11-20\|s2c231-/);
    expect(req.settings.question).toBe("新季度合作走势如何？");

    // Act 5: Altar retains selected cloth and deals all 3 cards face-down
    const altar = await screen.findByRole("main", { name: "牌阵视窗" });
    expect(altar).toHaveAttribute("data-altar-cloth", "linen");
    expect(await screen.findAllByRole("button", { name: /^翻开.*牌背$/ })).toHaveLength(3);

    // Clicking a sealed tile in the right-hand progress deck flips that card directly
    const plainDeck = screen.getByTestId("tarot-plain-deck");
    fireEvent.click(within(plainDeck).getByRole("button", { name: /过去.*待揭晓/ }));
    expect(await screen.findByRole("button", { name: /查看过去牌位：星星（正位）/ })).toBeVisible();

    // Clicking "一键全翻" runs staggered wave reveal and unveils all remaining cards
    fireEvent.click(screen.getByRole("button", { name: /一键全翻 \(2\)/ }));
    await waitFor(
      () => {
        expect(screen.queryByRole("button", { name: /^翻开.*牌背$/ })).toBeNull();
      },
      { timeout: 1500 },
    );
    expect(screen.getByTestId("tarot-plain-deck")).toHaveTextContent("光明展开");
  });

  it("专业研阵模式经由仪式抽牌同样保留扣牌揭晓体验", async () => {
    render(<TarotSpreadBoard />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("radio", { name: "专业研阵" }));
    fireEvent.click(screen.getByRole("button", { name: /新占问/ }));
    const ritual = screen.getByTestId("tarot-ritual-stage");
    fireEvent.click(within(ritual).getByRole("button", { name: /开始洗牌/ }));
    fireEvent.click(within(ritual).getByRole("button", { name: /完成洗牌/ }));
    fireEvent.click(within(ritual).getByRole("button", { name: /顺手一刀切开/ }));
    const fanRegion = await within(ritual).findByRole("region", { name: "弧形塔罗摸牌扇面" });
    fireEvent.click(within(fanRegion).getByRole("button", { name: "抽取扇面第 1 张牌" }));
    fireEvent.click(within(fanRegion).getByRole("button", { name: "抽取扇面第 2 张牌" }));
    fireEvent.click(within(fanRegion).getByRole("button", { name: "抽取扇面第 3 张牌" }));

    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(2));
    expect(await screen.findAllByRole("button", { name: /^翻开.*牌背$/ })).toHaveLength(3);
  });

  it("今日一牌开启每日首次 3D 翻牌仪式：翻开前保密，轻触后揭晓三镜解读并记住当日状态", () => {
    vi.useFakeTimers();
    const { unmount } = render(
      <TarotDailyCard today="2026-12-13" baseSeed="ritual-test" deckId="rws" reversals interactiveFlip soundEnabled={false} />,
    );
    expect(screen.getByTestId("tarot-daily-name")).toHaveTextContent("静候揭晓");
    expect(screen.queryByTestId("tarot-daily-mirror-manual")).toBeNull();
    expect(screen.getByRole("button", { name: "记入日课" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "翻开今日一牌" }));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.getByTestId("tarot-daily-mirror-manual")).toBeVisible();
    expect(screen.getByRole("button", { name: "记入日课" })).toBeEnabled();

    // Re-mounting same day remembers revealed state
    unmount();
    render(
      <TarotDailyCard today="2026-12-13" baseSeed="ritual-test" deckId="rws" reversals interactiveFlip soundEnabled={false} />,
    );
    expect(screen.getByTestId("tarot-daily-mirror-manual")).toBeVisible();
  });
});
