import React, { useEffect, useRef, useState } from "react";
import { RotateCw, Sparkles } from "lucide-react";
import { TarotCardBack } from "./TarotCardBack";
import { playTarotCue } from "./tarotRitualAudio";

const FINGER_RIBBON_COUNT = 9;
const TARGET_FINGERS = 3;
const SETTLE_MS = 460;

export interface TarotRitualFingersStepProps {
  deckId: string;
  reducedMotion: boolean;
  soundEnabled: boolean;
  busy: boolean;
  onFireDetentCue: () => void;
  onFireLandCue: () => void;
  onCompleteFingers: (indices: number[]) => void;
}

/**
 * Act 2B · Mary Greer's "Three Fingers of Fate" (`fingers3`) reversal ritual:
 * Lets the querent intuitively invert 3 face-down cards 180° back into the deck
 * before cutting, folding their intuitive selection into the deterministic seed.
 */
export function TarotRitualFingersStep({
  deckId,
  reducedMotion,
  soundEnabled,
  busy,
  onFireDetentCue,
  onFireLandCue,
  onCompleteFingers,
}: TarotRitualFingersStepProps) {
  const [selected, setSelected] = useState<number[]>([]);
  const [settling, setSettling] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const commit = (indices: number[]) => {
    setSelected(indices);
    setSettling(true);
    playTarotCue("major", soundEnabled);
    onFireLandCue();
    timerRef.current = window.setTimeout(
      () => onCompleteFingers(indices),
      reducedMotion ? 40 : SETTLE_MS,
    );
  };

  const handleTapCard = (idx: number) => {
    if (busy || settling || selected.includes(idx)) return;
    onFireDetentCue();
    playTarotCue("flip", soundEnabled);
    const next = [...selected, idx];
    if (next.length >= TARGET_FINGERS) {
      commit(next);
    } else {
      setSelected(next);
    }
  };

  const handleAutoPick = () => {
    if (busy || settling) return;
    const defaults = [1, 4, 7];
    const next = [...selected];
    for (const candidate of defaults) {
      if (next.length >= TARGET_FINGERS) break;
      if (!next.includes(candidate)) next.push(candidate);
    }
    for (let i = 0; i < FINGER_RIBBON_COUNT && next.length < TARGET_FINGERS; i += 1) {
      if (!next.includes(i)) next.push(i);
    }
    commit(next.slice(0, TARGET_FINGERS));
  };

  return (
    <div className="tarot-ritual-step-body" data-testid="tarot-fingers3-step">
      <h2 className="tarot-ritual-headline">
        {settling
          ? "三枚命运之指已翻转入堆，即将切牌…"
          : `三指定牌 · 请凭直觉翻转第 ${Math.min(selected.length + 1, TARGET_FINGERS)} / ${TARGET_FINGERS} 张逆位牌`}
      </h2>
      <p className="tarot-ritual-subtitle">
        全副牌先归正位，再由你亲手选出三张旋转 180° 放回牌堆——若在牌阵中现身，便是关键的「命运之指」。
      </p>

      <div className="tarot-fingers-ribbon" role="group" aria-label="三指定牌翻转区">
        {Array.from({ length: FINGER_RIBBON_COUNT }, (_, idx) => {
          const inverted = selected.includes(idx);
          const orderNum = selected.indexOf(idx) + 1;
          return (
            <button
              key={idx}
              type="button"
              className={`tarot-finger-card-btn${inverted ? " is-inverted" : ""}`}
              data-finger-index={idx}
              aria-pressed={inverted}
              aria-label={`翻转第 ${idx + 1} 张牌为命运之指`}
              disabled={busy || settling || inverted}
              onClick={() => handleTapCard(idx)}
            >
              <span className="tarot-finger-card-inner" aria-hidden="true">
                <TarotCardBack deckId={deckId} compact />
              </span>
              {inverted ? (
                <span className="tarot-finger-seal" aria-hidden="true">
                  <RotateCw size={10} />
                  <span>{orderNum}</span>
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="tarot-altar-actions">
        <button
          type="button"
          className="tarot-altar-ghost-btn is-primary"
          disabled={busy || settling}
          onClick={handleAutoPick}
        >
          <Sparkles size={13} aria-hidden="true" />
          <span>{selected.length > 0 ? "自动补选余下之指" : "随机定下三枚命运之指"}</span>
        </button>
      </div>
    </div>
  );
}
