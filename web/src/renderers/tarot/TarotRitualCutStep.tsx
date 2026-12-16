import React, { useEffect, useRef, useState } from "react";
import { RotateCcw, Scissors } from "lucide-react";
import { TarotCardBack } from "./TarotCardBack";
import { playTarotCue } from "./tarotRitualAudio";
import type { RitualCutPileSpec, RitualCutStyle } from "./tarotRitualLineages";

const DEFAULT_PILES: readonly RitualCutPileSpec[] = [
  { id: 1, label: "左叠", sub: "第一堆" },
  { id: 2, label: "中叠", sub: "第二堆" },
  { id: 3, label: "右叠", sub: "第三堆" },
];

const MERGE_SETTLE_MS = 420;
const ORDER_BADGES = ["①", "②", "③", "④"] as const;

export interface TarotRitualCutStepProps {
  deckId: string;
  cutStyle?: RitualCutStyle;
  piles?: readonly RitualCutPileSpec[];
  title?: string;
  subtitle?: string;
  quickLabel?: string;
  showCutCardHint?: boolean;
  nextStepHint?: string;
  reducedMotion: boolean;
  soundEnabled: boolean;
  busy: boolean;
  onFireDetentCue: () => void;
  onFireLandCue: () => void;
  onCompleteCut: (cutOrder: number[]) => void;
}

/**
 * Act 3 · Lineage-authentic tactile cut:
 * - `three_pile`: classic 3-pile Tarot cut
 * - `left_hand_three`: French / salon left-hand 3-pile cut (La Coupe)
 * - `yhvh_four`: Golden Dawn / Thoth Opening of the Key 4-pile YHVH cut (right-to-left Hebrew order)
 */
export function TarotRitualCutStep({
  deckId,
  cutStyle = "three_pile",
  piles = DEFAULT_PILES,
  title,
  subtitle,
  quickLabel = "顺手一刀切开",
  showCutCardHint = false,
  nextStepHint = "牌堆已收拢归位，即将为你展开抽牌步骤。",
  reducedMotion,
  soundEnabled,
  busy,
  onFireDetentCue,
  onFireLandCue,
  onCompleteCut,
}: TarotRitualCutStepProps) {
  const [order, setOrder] = useState<number[]>([]);
  const [merging, setMerging] = useState(false);
  const mergeTimerRef = useRef<number | null>(null);
  const pileCount = piles.length;

  useEffect(() => {
    setOrder([]);
    setMerging(false);
  }, [cutStyle, pileCount]);

  useEffect(
    () => () => {
      if (mergeTimerRef.current !== null) {
        window.clearTimeout(mergeTimerRef.current);
      }
    },
    [],
  );

  const finishOrder = (nextOrder: number[]) => {
    setOrder(nextOrder);
    setMerging(true);
    playTarotCue("cut", soundEnabled);
    onFireLandCue();
    mergeTimerRef.current = window.setTimeout(
      () => {
        onCompleteCut(nextOrder);
      },
      reducedMotion ? 40 : MERGE_SETTLE_MS,
    );
  };

  const handlePickPile = (pileId: number) => {
    if (busy || merging || order.includes(pileId)) return;
    const next = [...order, pileId];
    onFireDetentCue();
    if (next.length >= pileCount) {
      finishOrder(next);
    } else {
      playTarotCue("cut", soundEnabled);
      setOrder(next);
    }
  };

  const handleQuickCut = () => {
    if (busy || merging) return;
    const defaultSequence = cutStyle === "yhvh_four" ? [1, 2, 3, 4] : [2, 3, 1];
    const remaining = defaultSequence.filter((id) => !order.includes(id));
    finishOrder([...order, ...remaining].slice(0, pileCount));
  };

  const headline = merging
    ? cutStyle === "yhvh_four"
      ? "四界牌叠已依序归拢，正在展开开钥五操作…"
      : "正在按你的切牌序合拢整副牌…"
    : title
      ? `${title}（${Math.min(order.length + 1, pileCount)} / ${pileCount}）`
      : `三叠切牌 · 请凭直觉点选第 ${Math.min(order.length + 1, pileCount)} / ${pileCount} 叠`;

  return (
    <div
      className="tarot-ritual-step-body"
      data-testid="tarot-cut-step"
      data-cut-style={cutStyle}
    >
      <h2 className="tarot-ritual-headline">{headline}</h2>
      <p className="tarot-ritual-subtitle">
        {merging
          ? nextStepHint
          : subtitle || "依次轻点下方牌叠，你选择的叠合顺序将锁定牌堆的最终排布。"}
        {!merging && showCutCardHint ? "（已开启切牌心态：切开处的那张牌将在牌桌独立揭晓。）" : ""}
      </p>

      {cutStyle === "yhvh_four" ? (
        <div className="tarot-yhvh-direction-hint" aria-hidden="true">
          <span>← 希伯来圣名自右向左（Yod · Heh · Vav · Heh末）</span>
        </div>
      ) : null}

      <div
        className={`tarot-cut-piles${cutStyle === "yhvh_four" ? " is-yhvh-four" : ""}${
          merging ? " is-merging" : ""
        }`}
        role="group"
        aria-label={cutStyle === "yhvh_four" ? "YHVH 四界切牌区" : "三叠切牌区"}
      >
        {piles.map((pile) => {
          const pickedPos = order.indexOf(pile.id);
          const isPicked = pickedPos >= 0;
          return (
            <button
              key={pile.id}
              type="button"
              className={`tarot-cut-pile-btn${isPicked ? " is-picked" : ""}`}
              data-cut-pile={pile.id}
              disabled={busy || merging || isPicked}
              aria-label={`选择${pile.label}（${pile.sub}）`}
              aria-pressed={isPicked}
              onClick={() => handlePickPile(pile.id)}
            >
              {pile.hebrew ? (
                <span className="tarot-cut-hebrew-glyph" aria-hidden="true">
                  {pile.hebrew}
                </span>
              ) : null}
              <span className="tarot-cut-pile-stack" aria-hidden="true">
                <span className="tarot-cut-pile-layer is-bottom">
                  <TarotCardBack deckId={deckId} compact />
                </span>
                <span className="tarot-cut-pile-layer is-mid">
                  <TarotCardBack deckId={deckId} compact />
                </span>
                <span className="tarot-cut-pile-layer is-top">
                  <TarotCardBack deckId={deckId} compact />
                </span>
              </span>
              <span className="tarot-cut-pile-meta">
                <strong>{pile.label}</strong>
                <span>{isPicked ? `第 ${pickedPos + 1} 叠合拢` : pile.sub}</span>
              </span>
              {isPicked ? (
                <span className="tarot-cut-order-seal" aria-hidden="true">
                  {ORDER_BADGES[pickedPos]}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="tarot-altar-actions">
        {order.length > 0 && !merging ? (
          <button
            type="button"
            className="tarot-altar-ghost-btn"
            disabled={busy}
            onClick={() => setOrder([])}
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>重选切序</span>
          </button>
        ) : null}
        <button
          type="button"
          className="tarot-altar-ghost-btn is-primary"
          disabled={busy || merging}
          onClick={handleQuickCut}
        >
          <Scissors size={13} aria-hidden="true" />
          <span>{order.length > 0 ? "自动合并余叠" : quickLabel}</span>
        </button>
      </div>
    </div>
  );
}
