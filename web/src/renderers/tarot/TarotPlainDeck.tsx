import React, { useMemo } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import {
  StudioReadingCard,
  StudioReadingDeck,
  type StudioReadingTabItem,
} from "../../components/workbench/StudioReadingDeck";
import {
  StarqueLenormand,
  StarquePairs,
  StarqueSpecialDraws,
  StarqueSynthesis,
} from "./StarqueNativeInsights";
import { TarotDailyCard } from "./TarotDailyCard";
import { TarotPlainSummaryTab } from "./TarotPlainSummaryTab";
import { TarotPlainCardsTab } from "./TarotPlainCardsTab";
import type { NativeStarqueResult, SourceDeck } from "./starqueNativeContract";
import type { TarotCardRecord, TarotDraw } from "./tarotTypes";

export type TarotPlainTab = "summary" | "cards" | "story" | "daily";

export interface TarotPlainDeckProps {
  deck: SourceDeck;
  spreadLabel: string;
  question: string;
  result: NativeStarqueResult | null;
  previousResult?: NativeStarqueResult | null;
  cardStyle: "symbol" | "real";
  selectedIdx: number;
  onSelectCard: (idx: number) => void;
  activeTab: TarotPlainTab;
  onTabChange: (tab: TarotPlainTab) => void;
  clarifier: boolean;
  onToggleClarifier: (next: boolean) => void;
  busy: boolean;
  dailySeed?: string;
  dailyReversals?: boolean;
  dailyReversalMode?: string;
  onOpenCardDetail?: (card: TarotCardRecord, opener?: HTMLButtonElement) => void;
  onAskAiPrompt: (prompt: string) => void;
  onSwitchToPro: () => void;
  revealedIndices?: ReadonlySet<number> | null;
  onRevealCard?: (idx: number) => void;
  onRevealAll?: () => void;
  soundEnabled?: boolean;
  dailyInteractiveFlip?: boolean;
  inspector?: React.ReactNode;
}

/**
 * Beginner-friendly 4-tab Tarot reading deck built on shared `StudioReadingDeck`:
 * 1) 直断总览 (verdict hero + real energy bars + quick AI prompts + position jump list;
 *    respects unflipped ritual cards so no spoiler appears before the user flips them)
 * 2) 逐牌精读 (narrative card cards + self-reflection questions + encyclopedia CTA)
 * 3) 牌阵脉络 (pairs / Lenormand combos / synthesis / 1-click clarifier)
 * 4) 今日一牌 (deluxe daily card, Tarot decks only)
 */
export function TarotPlainDeck({
  deck,
  spreadLabel,
  question,
  result,
  previousResult,
  cardStyle,
  selectedIdx,
  onSelectCard,
  activeTab,
  onTabChange,
  clarifier,
  onToggleClarifier,
  busy,
  dailySeed,
  dailyReversals,
  dailyReversalMode,
  onOpenCardDetail,
  onAskAiPrompt,
  onSwitchToPro,
  revealedIndices = null,
  onRevealCard,
  onRevealAll,
  soundEnabled = true,
  dailyInteractiveFlip = false,
  inspector,
}: TarotPlainDeckProps) {
  const viewResult = result || previousResult || null;
  const reading = viewResult?.reading || null;
  const draws: TarotDraw[] = Array.isArray(reading?.draws) ? reading.draws : [];
  const hasHiddenCards =
    revealedIndices !== null && draws.some((_, idx) => !revealedIndices.has(idx));
  const revealedCount =
    revealedIndices === null
      ? draws.length
      : draws.reduce((acc, _, idx) => acc + (revealedIndices.has(idx) ? 1 : 0), 0);

  const structured = viewResult?.structured;
  const isTarotMethod = deck.caps.readingMethod === "tarot";
  const isLenormand = deck.caps.readingMethod === "lenormand";

  const tabs = useMemo<readonly StudioReadingTabItem<TarotPlainTab>[]>(() => {
    const base: StudioReadingTabItem<TarotPlainTab>[] = [
      { value: "summary", label: "直断总览" },
      { value: "cards", label: "逐牌精读" },
      { value: "story", label: isLenormand ? "组合脉络" : "牌阵脉络" },
    ];
    if (isTarotMethod) {
      base.push({ value: "daily", label: "今日一牌" });
    }
    return base;
  }, [isLenormand, isTarotMethod]);

  const effectiveTab: TarotPlainTab = tabs.some((t) => t.value === activeTab) ? activeTab : "summary";
  const clarifierCard = structured?.clarifier || reading?.clarifier;

  return (
    <StudioReadingDeck<TarotPlainTab>
      testId="tarot-plain-deck"
      ariaLabel="塔罗简明解牌区"
      hero={inspector}
      tabs={tabs}
      activeTab={effectiveTab}
      onTabChange={onTabChange}
      tabsAriaLabel="简明解牌视角"
      proSwitchPrompt={{
        text: "需要元素尊位、13 种逆位读法、八法全判定、传统计时与原版报告？",
        buttonLabel: "切换专业研阵",
        onSwitch: onSwitchToPro,
      }}
    >
      <div key={effectiveTab} className="tarot-pane-swap">
        {effectiveTab === "summary" ? (
          <TarotPlainSummaryTab
            deck={deck}
            spreadLabel={spreadLabel}
            question={question}
            result={result}
            viewResult={viewResult}
            draws={draws}
            selectedIdx={selectedIdx}
            hasHiddenCards={hasHiddenCards}
            revealedCount={revealedCount}
            revealedIndices={revealedIndices}
            busy={busy}
            isTarotMethod={isTarotMethod}
            onSelectCard={onSelectCard}
            onRevealCard={onRevealCard}
            onRevealAll={onRevealAll}
            onAskAiPrompt={onAskAiPrompt}
          />
        ) : null}

        {effectiveTab === "cards" ? (
          <TarotPlainCardsTab
            deck={deck}
            draws={draws}
            viewResult={viewResult}
            cardStyle={cardStyle}
            selectedIdx={selectedIdx}
            revealedIndices={revealedIndices}
            onSelectCard={onSelectCard}
            onOpenCardDetail={onOpenCardDetail}
          />
        ) : null}

        {effectiveTab === "story" ? (
          <div className="tarot-plain-stack">
            {hasHiddenCards ? (
              <StudioReadingCard title="等待全部揭牌">
                <p className="tarot-inspector-pos-note">
                  还有 {draws.length - revealedCount} 张牌尚未翻开，全部揭晓后即可查看完整牌阵脉络与对读分析。
                </p>
                {onRevealAll ? (
                  <div className="pt-2">
                    <ShadcnButton type="button" size="sm" variant="outline" onClick={onRevealAll}>
                      一键全翻
                    </ShadcnButton>
                  </div>
                ) : null}
              </StudioReadingCard>
            ) : reading ? (
              <>
                <StarqueSpecialDraws reading={reading} />
                {isLenormand ? (
                  <StarqueLenormand value={reading.lenormand} />
                ) : (
                  <>
                    <StarquePairs pairs={reading.pairs} />
                    <StarqueSynthesis
                      summary={structured?.summary || reading.summary}
                      deckTitle={reading.deckTitle || deck.title}
                    />
                    <StudioReadingCard
                      eyebrow="补充线索"
                      title="澄清牌"
                      extra={
                        <ShadcnButton
                          type="button"
                          variant="outline"
                          size="xs"
                          disabled={busy || draws.length === 0}
                          onClick={() => onToggleClarifier(!clarifier)}
                        >
                          {clarifier ? "收起澄清牌" : "抽一张澄清牌"}
                        </ShadcnButton>
                      }
                    >
                      {clarifier ? (
                        clarifierCard ? (
                          <div className="flex flex-col gap-1">
                            <strong className="text-sm text-xy-text">{clarifierCard.name}</strong>
                            <p className="tarot-inspector-meaning">{clarifierCard.meaning}</p>
                          </div>
                        ) : (
                          <p className="tarot-inspector-pos-note">
                            {busy ? "正在补抽澄清牌…" : "当前牌阵暂无澄清牌。"}
                          </p>
                        )
                      ) : (
                        <p className="tarot-inspector-pos-note">
                          若对当前结论仍有拿不准的细节，可从余牌中补抽一张澄清牌。
                        </p>
                      )}
                    </StudioReadingCard>
                  </>
                )}
              </>
            ) : (
              <StudioReadingCard title="等待脉络分析">
                <p className="tarot-inspector-pos-note">完成抽牌后，这里将汇总牌阵特殊牌位、相邻对读与综合走势。</p>
              </StudioReadingCard>
            )}
          </div>
        ) : null}

        {effectiveTab === "daily" && isTarotMethod ? (
          <div className="tarot-plain-stack">
            <TarotDailyCard
              deckId={deck.id}
              baseSeed={dailySeed}
              reversals={dailyReversals}
              reversalMode={dailyReversalMode}
              interactiveFlip={dailyInteractiveFlip}
              soundEnabled={soundEnabled}
            />
          </div>
        ) : null}
      </div>
    </StudioReadingDeck>
  );
}
