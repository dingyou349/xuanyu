import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const hapticSpy = vi.hoisted(() => vi.fn());
vi.mock("../src/mobile/mobileHaptics", () => ({
  haptic: hapticSpy,
}));

const nativeInvoke = vi.hoisted(() => vi.fn(async () => ({} as any)));
vi.mock("@tauri-apps/api/core", () => ({ invoke: nativeInvoke }));

import {
  RitualCard3D,
  createRitualDialPhysics,
  snapAngleToDetent,
} from "../src/components/ritual";
import {
  LIUYAO_COIN_DURATION_MS,
  LIUYAO_TOSS_TOTAL_MS,
  LiuYaoCoinRitualStage,
} from "../src/renderers/liuyao/LiuYaoCoinRitualStage";
import { TarotRitualStage } from "../src/renderers/tarot/TarotRitualStage";
import { TarotCardsStage } from "../src/renderers/tarot/TarotCardsStage";
import { sourceDeck } from "../src/renderers/tarot/starqueNativeContract";
import { LingQiChessBoard } from "../src/renderers/lingqi/LingQiChessBoard";
import { DicePanel } from "../src/renderers/dice/DicePanel";

const WEB_SRC = path.resolve(__dirname, "../src");
const readSrc = (rel: string) => fs.readFileSync(path.join(WEB_SRC, rel), "utf8");

function stubMatchMedia(matcher: (query: string) => boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    matches: matcher(query),
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

beforeEach(() => {
  hapticSpy.mockReset();
  nativeInvoke.mockReset();
  stubMatchMedia(() => false);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Wave 6 · Shared Ritual Physics & Haptics Primitives", () => {
  it("RitualCard3D mounts both front and back faces, toggles 3D flip state, and fires haptic cue", () => {
    const { container, rerender } = render(
      <RitualCard3D
        revealed={false}
        front={<span>牌面正面</span>}
        back={<span>烫金牌背</span>}
      />,
    );
    const scene = container.querySelector(".xy-ritual-card-scene");
    const flipper = container.querySelector(".xy-ritual-card-flipper");
    const frontFace = container.querySelector('[data-ritual-face="front"]');
    const backFace = container.querySelector('[data-ritual-face="back"]');

    expect(scene).toHaveAttribute("data-revealed", "false");
    expect(flipper).toHaveAttribute("data-face", "back");
    expect(frontFace).toHaveClass("xy-ritual-card-face", "xy-ritual-card-face--front");
    expect(backFace).toHaveClass("xy-ritual-card-face", "xy-ritual-card-face--back");
    expect(frontFace).toHaveAttribute("aria-hidden", "true");
    expect(backFace).not.toHaveAttribute("aria-hidden");
    expect(hapticSpy).not.toHaveBeenCalled();

    rerender(
      <RitualCard3D
        revealed={true}
        front={<span>牌面正面</span>}
        back={<span>烫金牌背</span>}
      />,
    );
    expect(scene).toHaveAttribute("data-revealed", "true");
    expect(flipper).toHaveAttribute("data-face", "front");
    expect(frontFace).not.toHaveAttribute("aria-hidden");
    expect(backFace).toHaveAttribute("aria-hidden", "true");
    expect(hapticSpy).toHaveBeenCalledWith("light");
  });

  it("RitualCard3D honors prefers-reduced-motion: reduce and suppresses haptic flip", () => {
    stubMatchMedia((q) => q.includes("prefers-reduced-motion: reduce"));
    const { container, rerender } = render(
      <RitualCard3D revealed={false} front={<span>前</span>} back={<span>背</span>} />,
    );
    const flipper = container.querySelector(".xy-ritual-card-flipper");
    expect(flipper).toHaveAttribute("data-reduced-motion", "true");

    rerender(<RitualCard3D revealed={true} front={<span>前</span>} back={<span>背</span>} />);
    expect(flipper).toHaveAttribute("data-face", "front");
    expect(hapticSpy).not.toHaveBeenCalled();
  });

  it("RitualDialPhysics snaps 15°/30° detents, emits detent cues, and settles instantly under reduced motion", () => {
    expect(snapAngleToDetent(22, 15)).toBe(15);
    expect(snapAngleToDetent(24, 15)).toBe(30);
    expect(snapAngleToDetent(47, 30)).toBe(60);

    const detents: number[] = [];
    const settled: number[] = [];
    const dial = createRitualDialPhysics({
      initialAngle: 0,
      detentStepDeg: 15,
      reducedMotion: false,
      onDetentCross: (idx) => detents.push(idx),
      onSettle: (deg) => settled.push(deg),
    });

    dial.rotateByDelta(16);
    expect(detents).toEqual([1]);
    expect(hapticSpy).toHaveBeenCalledWith("selection");

    dial.setReducedMotion(true);
    dial.springToAngle(90);
    expect(dial.getAngle()).toBe(90);
    expect(settled[settled.length - 1]).toBe(90);
  });

  it("ritual-physics.css enforces perspective, preserve-3d, backface-visibility: hidden, and reduced-motion", () => {
    const css = readSrc("components/ritual/ritual-physics.css");
    expect(css).toContain("perspective:");
    expect(css).toContain("transform-style: preserve-3d");
    expect(css).toContain("backface-visibility: hidden");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });
});

describe("Wave 6 · Tarot 3D Flip, Cascade Shuffle, Touch Fan Scrub & CSS Hygiene", () => {
  it("TarotCardsStage mounts true double-sided RitualCard3D faces for unrevealed cards", () => {
    const onRevealCard = vi.fn();
    const { container } = render(
      <TarotCardsStage
        spread={[]}
        selectedIdx={0}
        setSelectedIdx={vi.fn()}
        school="rws"
        cardStyle="symbol"
        handleToggleCardOrientation={vi.fn()}
        native={{
          deckId: "rws",
          spreadId: "single",
          onUnsupportedOrientation: vi.fn(),
          revealedIndices: new Set<number>(),
          onRevealCard,
          reading: {
            seed: "test-seed",
            draws: [
              {
                cardId: 0,
                isReversed: false,
                position: { i: 1, label: "核心启示" },
                card: { id: 0, sid: "the_fool", name_cn: "愚者", name_en: "The Fool", arcana: "major", number: 0 },
              },
            ],
          },
        }}
      />,
    );

    const ritualCard = container.querySelector('[data-ritual-card="true"]');
    expect(ritualCard).toHaveAttribute("data-revealed", "false");
    expect(container.querySelector('[data-ritual-face="front"]')).toBeTruthy();
    expect(container.querySelector('[data-ritual-face="back"]')).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "翻开核心启示牌位牌背" }));
    expect(onRevealCard).toHaveBeenCalledWith(0);
  });

  it("TarotRitualStage renders 5-card cascade shuffle and mobile touch fan scrub preview", async () => {
    vi.useFakeTimers();
    stubMatchMedia((q) => q.includes("pointer: coarse") || q.includes("max-width: 767px"));
    const onCompleteRitual = vi.fn();
    const { container } = render(
      <TarotRitualStage
        deck={sourceDeck("rws")}
        spreadId="single"
        questionDraft=""
        busy={false}
        hasExistingReading={false}
        onQuestionChange={vi.fn()}
        onSelectSpread={vi.fn()}
        onOpenPicker={vi.fn()}
        onCompleteRitual={onCompleteRitual}
        onSkipToDirectDraw={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /开始洗牌/ }));
    const shuffleStage = screen.getByTestId("tarot-cascade-shuffle");
    expect(shuffleStage.querySelectorAll(".tarot-shuffle-card")).toHaveLength(5);

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });

    fireEvent.click(screen.getByRole("button", { name: /完成洗牌/ }));
    fireEvent.click(screen.getByRole("button", { name: /选择左叠/ }));
    fireEvent.click(screen.getByRole("button", { name: /选择中叠/ }));
    fireEvent.click(screen.getByRole("button", { name: /选择右叠/ }));
    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    const thirdCard = screen.getByRole("button", { name: "抽取扇面第 3 张牌" });
    fireEvent.focus(thirdCard);
    expect(thirdCard).toHaveAttribute("data-scrub-active", "true");
    const preview = screen.getByTestId("tarot-fan-touch-preview");
    expect(preview).toHaveTextContent("扇面第 3 张牌");

    fireEvent.click(screen.getByRole("button", { name: "抽取此牌" }));
    await act(async () => {
      vi.advanceTimersByTime(350);
    });
    expect(onCompleteRitual).toHaveBeenCalledTimes(1);
    expect(onCompleteRitual.mock.calls[0][0].seed).toMatch(/^pick:03\|/);
    expect(container.querySelector('[data-testid="tarot-fan-touch-preview"]')).toBeNull();
  });

  it("TarotNativeBoard has zero WebView jargon and Tarot CSS is decomposed <= 500L with 3-theme altar tokens", () => {
    const boardSrc = readSrc("renderers/tarot/TarotNativeBoard.tsx");
    expect(boardSrc).not.toContain("WebView");
    expect(boardSrc).toContain("已保存到本机，如未看到请刷新列表");

    const tokensCss = readSrc("styles/modules/tarot/tarot-tokens.css");
    expect(tokensCss).toContain(':root[data-theme="ink"]');
    expect(tokensCss).toContain(':root[data-theme="paper"]:not([data-xuanyu-tone="snow"])');
    expect(tokensCss).toContain(':root[data-theme="paper"][data-xuanyu-tone="snow"]');

    const nonTokenCssFiles = [
      "styles/modules/tarot/tarot-studio.css",
      "styles/modules/tarot/tarot-altar.css",
      "styles/modules/tarot/tarot-cards.css",
      "styles/modules/tarot/tarot-vector-art.css",
      "styles/modules/tarot/tarot-ritual.css",
      "styles/modules/tarot/tarot-reading.css",
      "styles/modules/tarot/tarot-picker.css",
      "styles/modules/tarot/tarot-detail.css",
      "styles/modules/tarot/tarot-detail-mobile.css",
      "renderers/tarot/tarot-parity.css",
    ];
    for (const rel of nonTokenCssFiles) {
      const css = readSrc(rel);
      const lines = css.split(/\r?\n/).length;
      expect(lines, `${rel} exceeds 500L`).toBeLessThanOrEqual(500);
      expect(css, `${rel} contains stale 银灰/Silver`).not.toMatch(/银灰|silver/i);
      const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
      expect(stripped, `${rel} leaks raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
    expect(readSrc("styles/modules/tarot/tarot-cards.css")).toContain("@media (prefers-reduced-motion: reduce)");
    expect(readSrc("styles/modules/tarot/tarot-ritual.css")).toContain("@media (prefers-reduced-motion: reduce)");
  });
});

describe("Wave 6 · LiuYao Staggered 3D Coin Toss & Copy Hygiene", () => {
  it("LiuYaoCoinRitualStage uses non-clipped >= 380ms auto-cast timing and 3D perspective CSS", async () => {
    expect(LIUYAO_COIN_DURATION_MS).toBeGreaterThanOrEqual(380);
    expect(LIUYAO_TOSS_TOTAL_MS).toBeGreaterThanOrEqual(420);

    const css = readSrc("styles/modules/liuyao/liuyao-studio.css");
    expect(css).toContain("perspective: 700px");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);

    expect(readSrc("renderers/liuyao/LiuYaoNativeBoard.tsx")).not.toContain("原版引擎实算");
    expect(readSrc("renderers/liuyao/liuyaoExport.ts")).not.toContain("原版引擎实算");
    expect(readSrc("renderers/liuyao/LiuYaoNativeBoard.tsx")).toContain("传统纳甲实算");
    expect(readSrc("renderers/liuyao/liuyaoExport.ts")).toContain("传统纳甲实算");

    vi.useFakeTimers();
    const onComplete = vi.fn();
    render(
      <LiuYaoCoinRitualStage
        question="近期是否顺利"
        onQuestionChange={vi.fn()}
        askType="self"
        onAskTypeChange={vi.fn()}
        coinFace="standard"
        randomAlgo="coins"
        hasExistingReading={false}
        onCompleteRitual={onComplete}
        onUseTimeCast={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "一键连掷六爻" }));
    // At 180ms the first toss must still be in-flight (not clipped early at 180ms!)
    await act(async () => {
      vi.advanceTimersByTime(180);
    });
    expect(screen.getByRole("status")).toHaveTextContent("铜钱落盘中…");
    expect(onComplete).not.toHaveBeenCalled();

    await act(async () => {
      await vi.runAllTimersAsync();
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(hapticSpy).toHaveBeenCalled();
  });
});

describe("Wave 6 · LingQi 3D Piece Flip & AstroDice Async Tumble", () => {
  it("LingQiChessBoard mounts double-sided 3D flippers and lingqi-workspace.css fixes dead border-color hover", () => {
    const css = readSrc("renderers/lingqi/lingqi-workspace.css");
    expect(css).not.toContain(".lingqi-coin:enabled:hover { border-color:");
    expect(css).toContain("backface-visibility: hidden");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");

    const { container } = render(
      <LingQiChessBoard
        coins={{
          upper: [true, false, false, false],
          middle: [true, false, false, false],
          lower: [true, false, false, false],
        }}
        counts={{ u: 1, m: 1, l: 1 }}
        toggleCoin={vi.fn()}
        manualMode={true}
        gua={{ index: 1, name: "大通", pattern: "上1中1下1", xiang: "升腾", attr: "吉" } as any}
        busy={false}
        tossing={false}
        status=""
      />,
    );

    expect(container.querySelectorAll(".lingqi-coin-flipper")).toHaveLength(12);
    expect(container.querySelectorAll(".lingqi-coin-face--front")).toHaveLength(12);
    expect(container.querySelectorAll(".lingqi-coin-face--back")).toHaveLength(12);
  });

  it("DicePanel uses corrected 命·辅盘·骰子 header, unique rollKeys, styled cast button, and rolling 3D tumble while pending", async () => {
    let resolveDice!: (value: any) => void;
    const pendingFetch = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveDice = resolve;
        }),
    );
    vi.stubGlobal("fetch", pendingFetch);

    const constantRandom = () => 0.1;
    const { container } = render(
      <DicePanel
        random={constantRandom}
        dateStr="2026-10-17"
        timeStr="20:00:00"
        zone="+08:00"
        lat="31n14"
        lon="121e28"
      />,
    );

    expect(screen.getByRole("heading", { name: "占星骰子" })).toBeVisible();
    expect(container.textContent).not.toContain("卜·其他");
    expect(container.textContent).not.toContain("抽签段");
    expect(container.textContent).not.toContain("AI 快照");

    const castBtn = screen.getByRole("button", { name: "投掷六面骰" });
    expect(castBtn).toHaveAttribute("data-solid-glass", "button");

    // First roll triggers async pending 3D rolling tumble
    fireEvent.click(castBtn);
    const firstSection = screen.getByLabelText("骰子结果");
    const firstRollId = firstSection.getAttribute("data-roll-id");
    expect(firstRollId).toBeTruthy();
    expect(firstSection.textContent).not.toContain("宫位键");
    await waitFor(() => {
      expect(container.querySelector(".xy-dice-triad--rolling")).toBeTruthy();
    });

    // Resolve first roll and roll again with identical RNG output -> unique rollId!
    resolveDice({ ok: false, status: 500, json: async () => ({ message: "retry" }) });
    await waitFor(() => expect(castBtn).toBeEnabled());

    fireEvent.click(castBtn);
    const secondRollId = screen.getByLabelText("骰子结果").getAttribute("data-roll-id");
    expect(secondRollId).toBeTruthy();
    expect(secondRollId).not.toBe(firstRollId);

    const diceCss = readSrc("components/shared/astro-dice.css");
    expect(diceCss).not.toMatch(/银灰|silver/i);
    expect(diceCss).toContain("perspective:");
    expect(diceCss).toContain(".xy-dice-triad--rolling");
    expect(diceCss).toContain("@media (prefers-reduced-motion: reduce)");
    expect(diceCss.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
