import React, { useEffect, useRef, useState } from "react";
import { Layers, Sparkles } from "lucide-react";
import type { SourceDeck, SourceSpread } from "./starqueNativeContract";
import { TarotCardBack } from "./TarotCardBack";
import { TarotRitualMiniSpread } from "./TarotRitualMiniSpread";
import { playTarotCue } from "./tarotRitualAudio";

const ANCHOR_RIBBON_COUNT = 12;
const MAX_INTUITIVE_ANCHORS = 3;

export interface TarotRitualSequentialDealStepProps {
  deckId: string;
  deck: SourceDeck;
  spreadId: string;
  spread?: SourceSpread;
  mode: "grand_tableau" | "large_sequential";
  poolBadge: string;
  reducedMotion: boolean;
  soundEnabled: boolean;
  busy: boolean;
  onFireFlipCue: () => void;
  onFireLandCue: () => void;
  onCompleteDeal: (anchorIndices: number[]) => void;
}

/**
 * Act 4B / 4C · Dedicated authentic dealing step for:
 * - `grand_tableau` (36 cards): row-by-row 8×4 + 4 Destiny Cards rhythmic deal
 * - `large_sequential` (11–31 cards: Zodiac, Annual, World 15, Hero 22, Latent 26, Calendar 31):
 *   pick 1–3 intuitive anchor cards then deal the remaining layout sequentially, or deal all directly.
 */
export function TarotRitualSequentialDealStep({
  deckId,
  deck,
  spreadId,
  spread,
  mode,
  poolBadge,
  reducedMotion,
  soundEnabled,
  busy,
  onFireFlipCue,
  onFireLandCue,
  onCompleteDeal,
}: TarotRitualSequentialDealStepProps) {
  const totalCount = Math.max(11, spread?.count || (mode === "grand_tableau" ? 36 : 12));
  const [anchors, setAnchors] = useState<number[]>([]);
  const [dealtCount, setDealtCount] = useState(0);
  const [dealing, setDealing] = useState(false);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    setAnchors([]);
    setDealtCount(0);
    setDealing(false);
  }, [deckId, spreadId, mode]);

  useEffect(
    () => () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    },
    [],
  );

  const runSequentialWave = (anchorPicks: number[], instant = false) => {
    if (busy || dealing) return;
    setDealing(true);
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];

    if (reducedMotion || instant) {
      setDealtCount(totalCount);
      playTarotCue("deal", soundEnabled);
      onFireLandCue();
      onCompleteDeal(anchorPicks);
      return;
    }

    // Grand Tableau deals in 5 musical waves: Row 1 (8), Row 2 (16), Row 3 (24), Row 4 (32), Destiny 4 (36)
    const checkpoints =
      mode === "grand_tableau"
        ? [8, 16, 24, 32, 36]
        : Array.from({ length: 5 }, (_, k) =>
            Math.min(totalCount, Math.ceil(((k + 1) / 5) * totalCount)),
          );

    checkpoints.forEach((countAtWave, idx) => {
      const id = window.setTimeout(() => {
        setDealtCount(countAtWave);
        onFireFlipCue();
        playTarotCue(idx === checkpoints.length - 1 ? "complete" : "deal", soundEnabled);
        if (idx === checkpoints.length - 1) {
          const finishId = window.setTimeout(() => {
            onFireLandCue();
            onCompleteDeal(anchorPicks);
          }, 260);
          timersRef.current.push(finishId);
        }
      }, idx * 200);
      timersRef.current.push(id);
    });
  };

  const handlePickAnchor = (idx: number) => {
    if (busy || dealing || anchors.includes(idx) || anchors.length >= MAX_INTUITIVE_ANCHORS) return;
    onFireFlipCue();
    playTarotCue("deal", soundEnabled);
    const next = [...anchors, idx];
    setAnchors(next);
    setDealtCount(next.length);
  };

  const isGT = mode === "grand_tableau";
  const stageStatus = dealing
    ? isGT
      ? dealtCount <= 32
        ? `正在逐行铺展第 ${Math.min(4, Math.max(1, Math.ceil(dealtCount / 8)))} 行宫位（${dealtCount} / 36）…`
        : "正在落定底部「命运四底牌」（36 / 36）…"
      : `正在顺次落定整座牌阵（${dealtCount} / ${totalCount}）…`
    : isGT
      ? "36 张全副大牌阵已备妥 · 准备按 8×4 宫格与命运四底牌逐行落阵"
      : `${spread?.label || spreadId}（共 ${totalCount} 张）· 可先选 1–3 张感应锚牌再顺次发满`;

  return (
    <div
      className="tarot-ritual-step-body"
      data-testid={isGT ? "tarot-grand-tableau-deal-step" : "tarot-large-deal-step"}
    >
      <h2 className="tarot-ritual-headline">{stageStatus}</h2>
      <p className="tarot-ritual-subtitle">
        {isGT
          ? "依传统大牌阵礼仪，全副 36 张牌自左向右依次落入 36 宫与四张命运底牌；落桌后可一键高亮本人牌贯穿线、跳马与四角。"
          : "大型牌阵无需繁琐逐张翻找：你可以轻点下方 1–3 张感应牌定锚，或直接从切好的牌堆顶顺次发满整座牌阵。"}
      </p>

      <span className="tarot-ritual-pool-pill">{poolBadge}</span>

      <TarotRitualMiniSpread
        deckId={deckId}
        deck={deck}
        spreadId={spreadId}
        spread={spread}
        targetCount={totalCount}
        pickedCount={dealtCount}
      />

      {!isGT && !dealing ? (
        <div className="tarot-anchor-ribbon" role="group" aria-label="大型牌阵感应锚牌">
          {Array.from({ length: ANCHOR_RIBBON_COUNT }, (_, idx) => {
            const picked = anchors.includes(idx);
            return (
              <button
                key={idx}
                type="button"
                className={`tarot-anchor-card-btn${picked ? " is-picked" : ""}`}
                disabled={busy || picked || anchors.length >= MAX_INTUITIVE_ANCHORS}
                aria-label={`选取第 ${idx + 1} 张感应锚牌`}
                onClick={() => handlePickAnchor(idx)}
              >
                <TarotCardBack deckId={deckId} compact />
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="tarot-altar-actions">
        <button
          type="button"
          className="tarot-altar-ghost-btn is-primary"
          disabled={busy || dealing}
          onClick={() => runSequentialWave(anchors, false)}
        >
          <Layers size={14} aria-hidden="true" />
          <span>
            {isGT
              ? "逐行落阵发牌（36 张）"
              : anchors.length > 0
                ? `顺次发满其余 ${totalCount - anchors.length} 位`
                : `整阵顺次发牌（${totalCount} 张）`}
          </span>
        </button>
        <button
          type="button"
          className="tarot-altar-ghost-btn"
          disabled={busy || dealing}
          onClick={() => runSequentialWave(anchors, true)}
        >
          <Sparkles size={13} aria-hidden="true" />
          <span>直接落满进入牌桌</span>
        </button>
      </div>
    </div>
  );
}
