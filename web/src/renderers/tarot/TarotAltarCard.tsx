import React, { useRef, type CSSProperties } from "react";
import { BookOpen } from "lucide-react";
import { RitualCard3D, useRitualMotion } from "@/components/ritual";
import { isTrumpArcana } from "./engine/cardSchema.js";
import { TarotCardBack } from "./TarotCardBack";
import { TarotVectorCardFace } from "./TarotVectorCardFace";
import type { TarotCardRecord } from "./tarotTypes";

export interface TarotAltarCardProps {
  index: number;
  total: number;
  seedKey: string;
  deckId: string;
  card: TarotCardRecord;
  label: string;
  position: string;
  orientation: string;
  art: string | null;
  artKey: string;
  crossed: boolean;
  reversed: boolean;
  selected: boolean;
  isFaceDown: boolean;
  dense: boolean;
  isPhone: boolean;
  inCarousel: boolean;
  isJustRevealed: boolean;
  isDealingEntry: boolean;
  dignityStrength: string;
  dignityTone: string;
  highlightState?: "focus" | "dim" | null;
  slotStyle?: CSSProperties;
  onBrokenArt: (artKey: string) => void;
  onHoverChange: (index: number | null) => void;
  onSelect: (index: number) => void;
  onRevealCard?: (index: number) => void;
  onOpenCardDetail?: (card: TarotCardRecord, opener?: HTMLButtonElement) => void;
}

/**
 * Interactive tactile Tarot card mounted on the spread altar:
 * - True double-sided 3D flip (`RitualCard3D`)
 * - Pointer-tracked 3D micro-tilt + warm gold foil specular sheen (fine pointer, motion-safe)
 * - Major Arcana golden reveal glow & staggered deal entrance
 * - Non-overlapping top-left quick detail trigger & uncut card artwork
 */
export function TarotAltarCard({
  index,
  total,
  seedKey,
  deckId,
  card,
  label,
  position,
  orientation,
  art,
  artKey,
  crossed,
  reversed,
  selected,
  isFaceDown,
  dense,
  isPhone,
  inCarousel,
  isJustRevealed,
  isDealingEntry,
  dignityStrength,
  dignityTone,
  highlightState = null,
  slotStyle,
  onBrokenArt,
  onHoverChange,
  onSelect,
  onRevealCard,
  onOpenCardDetail,
}: TarotAltarCardProps) {
  const { reducedMotion } = useRitualMotion();
  const tiltRef = useRef<HTMLSpanElement | null>(null);
  const isMajor = isTrumpArcana(card?.arcana);

  const cardLabel = isFaceDown
    ? `翻开${position}牌位牌背`
    : `查看${position}牌位：${label}（${orientation}）`;

  const resetTilt = () => {
    const el = tiltRef.current;
    if (!el) return;
    el.style.setProperty("--tilt-x", "0deg");
    el.style.setProperty("--tilt-y", "0deg");
    el.style.setProperty("--glint-opacity", "0");
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || event.pointerType !== "mouse" || dense) return;
    const el = tiltRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    const tiltY = (px - 0.5) * 11;
    const tiltX = (0.5 - py) * 9;
    el.style.setProperty("--tilt-x", `${tiltX.toFixed(2)}deg`);
    el.style.setProperty("--tilt-y", `${tiltY.toFixed(2)}deg`);
    el.style.setProperty("--glare-x", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--glare-y", `${(py * 100).toFixed(1)}%`);
    el.style.setProperty("--glint-opacity", "1");
  };

  return (
    <div
      key={`${index}-${card?.id ?? index}-${seedKey}`}
      className={`tarot-card-slot${selected ? " is-selected" : ""}${
        crossed && !inCarousel ? " is-crossed-slot" : ""
      }${isJustRevealed && isMajor && !isFaceDown ? " is-major-reveal-glow" : ""}${
        highlightState === "focus" ? " is-gt-focus" : highlightState === "dim" ? " is-gt-dim" : ""
      }`}
      style={slotStyle}
      onMouseEnter={() => {
        if (!isFaceDown) onHoverChange(index);
      }}
      onMouseLeave={() => {
        resetTilt();
        onHoverChange(null);
      }}
      onPointerMove={handlePointerMove}
      onPointerCancel={resetTilt}
    >
      <div
        className={`tarot-card-presence${isDealingEntry ? " is-dealing-entry" : ""}`}
        style={
          {
            "--tarot-deal-index": index,
            animationDelay: `${Math.min(index * 48, 360)}ms`,
          } as CSSProperties
        }
      >
        <div className="tarot-card-flip-shell">
          <button
            type="button"
            className={`tarot-card-body tarot-card-select ${
              isFaceDown ? "is-face-down" : reversed ? "is-reversed" : "is-upright"
            }`}
            aria-label={cardLabel}
            aria-current={selected || undefined}
            title={cardLabel}
            onFocus={() => {
              if (!isFaceDown) onHoverChange(index);
            }}
            onDoubleClick={(event) => {
              if (isFaceDown) return;
              onSelect(index);
              onOpenCardDetail?.(card, event.currentTarget);
            }}
            onKeyDown={(event) => {
              if (isFaceDown || total <= 1) return;
              if (event.key === "ArrowRight") {
                event.preventDefault();
                onSelect((index + 1) % total);
              } else if (event.key === "ArrowLeft") {
                event.preventDefault();
                onSelect((index - 1 + total) % total);
              }
            }}
            onClick={(event) => {
              if (isFaceDown) {
                onRevealCard?.(index);
                onSelect(index);
                return;
              }
              if (isPhone || selected) {
                onSelect(index);
                onOpenCardDetail?.(card, event.currentTarget);
              } else {
                onSelect(index);
              }
            }}
          >
            <span ref={tiltRef} className="tarot-card-tilt-wrap">
              <RitualCard3D
                revealed={!isFaceDown}
                front={
                  <span className="tarot-card-face-surface tarot-card-face-surface--front">
                    <span className="card-illustration-box">
                      {art ? (
                        <img
                          src={art}
                          alt={label}
                          className="card-artwork-img"
                          loading="lazy"
                          decoding="async"
                          draggable={false}
                          onError={() => onBrokenArt(artKey)}
                        />
                      ) : (
                        <TarotVectorCardFace
                          card={card}
                          deckId={deckId}
                          isReversed={reversed}
                          compact={dense}
                        />
                      )}
                      {crossed ? (
                        <span className="tarot-card-corner-seal is-cross" aria-hidden="true">
                          横
                        </span>
                      ) : reversed ? (
                        <span className="tarot-card-corner-seal is-rev" aria-hidden="true">
                          逆
                        </span>
                      ) : null}
                      {dignityStrength ? (
                        <span className={`tarot-card-dignity-badge ${dignityTone}`} aria-hidden="true">
                          {dense ? dignityStrength.slice(0, 1) : dignityStrength}
                        </span>
                      ) : null}
                      <span className="tarot-card-foil-glint" aria-hidden="true" />
                    </span>
                    <span className="tarot-slot-copy">
                      <span className="slot-position-title">{position}</span>
                      <span className="tarot-face-caption">
                        <strong className="card-name-cn">{label}</strong>
                        <span
                          className={`tarot-face-orientation ${
                            crossed ? "cross" : reversed ? "rev" : "up"
                          }`}
                        >
                          {dense ? orientation[0] : orientation}
                        </span>
                      </span>
                    </span>
                  </span>
                }
                back={
                  <span className="tarot-card-face-surface tarot-card-face-surface--back">
                    <span className="card-illustration-box">
                      <TarotCardBack
                        deckId={deckId}
                        prompt={dense ? undefined : "点此翻牌"}
                        compact={dense}
                      />
                      <span className="tarot-card-foil-glint" aria-hidden="true" />
                    </span>
                    <span className="tarot-slot-copy">
                      <span className="slot-position-title">{position}</span>
                      <span className="tarot-face-caption">
                        <strong className="card-name-cn">待揭晓</strong>
                      </span>
                    </span>
                  </span>
                }
              />
            </span>
          </button>
          {!isFaceDown && !isPhone && !dense && onOpenCardDetail ? (
            <button
              type="button"
              className={`tarot-card-quick-detail-btn${dignityStrength ? " has-dignity" : ""}`}
              aria-label={`打开${label}单卡详情`}
              title="查看单卡全典（或双击牌面）"
              onClick={(event) => {
                event.stopPropagation();
                onSelect(index);
                onOpenCardDetail(card, event.currentTarget);
              }}
            >
              <BookOpen size={11} aria-hidden="true" />
              <span>详情</span>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
