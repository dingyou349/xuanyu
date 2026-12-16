import React, { useMemo } from "react";
import { Check, KeyRound } from "lucide-react";
import type { SourceDeck, SourceSpread } from "./starqueNativeContract";
import { getDeckCards } from "./engine/deckRegistry.js";
import { displayNameCn } from "./engine/cardSchema.js";
import { TarotCardBack } from "./TarotCardBack";

export interface TarotRitualMiniSpreadProps {
  deckId: string;
  deck?: SourceDeck;
  spreadId?: string;
  spread?: SourceSpread;
  targetCount: number;
  pickedCount: number;
  isHugeSpread?: boolean;
}

interface MiniPoint {
  index: number;
  xPct: number;
  yPct: number;
  label: string;
  crossed: boolean;
}

/**
 * Live geometric & linear spread-slot landing preview rendered above Act 4:
 * - 1–3 card spreads render clean horizontal labeled mini-cards
 * - 4+ coordinate spreads (Celtic Cross w/ 90° crossing, Tree of Life, Zodiac Ring,
 *   Horseshoe, Marseille Croix, 3×3 Box9, Pyramid, causal7 w/ fixed Seven of Cups key)
 *   render their authentic normalized spread geometry filling live on each draw
 * - Matrix spreads & 36-card Grand Tableau render true row/col outlines
 */
export function TarotRitualMiniSpread({
  deckId,
  deck,
  spreadId,
  spread,
  targetCount,
  pickedCount,
}: TarotRitualMiniSpreadProps) {
  const fixedCenterLabel = useMemo(() => {
    if (!spread?.fixedCenter) return "";
    const cards = getDeckCards(deckId) as Array<{ sid?: string; name_cn?: string }>;
    const found = cards.find((c) => c.sid === spread.fixedCenter);
    if (!found) return "图钥";
    return (deck ? displayNameCn(found, deck) : found.name_cn) || found.name_cn || "图钥";
  }, [deckId, deck, spread?.fixedCenter]);

  const positions = spread?.positions || [];
  const hasCoordinates =
    positions.length >= 4 &&
    positions.every((p) => typeof p.x === "number" && typeof p.y === "number");
  const isMatrix = Boolean(spread?.layout === "matrix" && spread?.matrix);
  const isGrandTableau = spreadId === "grand_tableau";

  // 36-card Grand Tableau 8×4 + 4 Destiny Row miniature preview
  if (isGrandTableau) {
    return (
      <div
        className="tarot-mini-gt-wrap"
        role="list"
        aria-label="36张大牌阵落位预览"
        data-testid="tarot-mini-spread-tray"
      >
        <div className="tarot-mini-gt-grid">
          {Array.from({ length: 32 }, (_, i) => {
            const filled = i < pickedCount;
            const current = i === pickedCount;
            return (
              <span
                key={i}
                role="listitem"
                className={`tarot-mini-slot tarot-mini-gt-cell${filled ? " is-filled" : current ? " is-current" : ""}`}
                title={`第 ${i + 1} 宫`}
              >
                {filled ? <TarotCardBack deckId={deckId} compact /> : <span>{i + 1}</span>}
              </span>
            );
          })}
        </div>
        <div className="tarot-mini-gt-destiny" aria-label="命运四底牌">
          <span className="tarot-mini-gt-destiny-tag">命运四底牌</span>
          <div className="tarot-mini-gt-destiny-row">
            {Array.from({ length: 4 }, (_, k) => {
              const idx = 32 + k;
              const filled = idx < pickedCount;
              const current = idx === pickedCount;
              return (
                <span
                  key={idx}
                  role="listitem"
                  className={`tarot-mini-slot tarot-mini-gt-cell is-destiny${
                    filled ? " is-filled" : current ? " is-current" : ""
                  }`}
                  title={`命运底牌 ${idx + 1}`}
                >
                  {filled ? <TarotCardBack deckId={deckId} compact /> : <span>{idx + 1}</span>}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Matrix spreads (annual, world15, hero22, choice22, latent26, calendar31, problem_solving9)
  if (isMatrix && spread?.matrix) {
    const { cols, rowLabels } = spread.matrix;
    return (
      <div
        className="tarot-mini-matrix-wrap"
        role="list"
        aria-label="矩阵牌阵落位预览"
        data-testid="tarot-mini-spread-tray"
        style={{ "--mini-cols": cols } as React.CSSProperties}
      >
        {rowLabels.map((_, r) =>
          Array.from({ length: cols }, (_, c) => {
            const idx = positions.findIndex((p) => p.row === r && p.col === c);
            if (idx < 0) {
              return <span key={`${r}-${c}`} className="tarot-mini-matrix-blank" aria-hidden="true" />;
            }
            const filled = idx < pickedCount;
            const current = idx === pickedCount;
            return (
              <span
                key={`${r}-${c}`}
                role="listitem"
                className={`tarot-mini-slot tarot-mini-matrix-cell${
                  filled ? " is-filled" : current ? " is-current" : ""
                }`}
                title={positions[idx]?.label || `牌位 ${idx + 1}`}
              >
                {filled ? <TarotCardBack deckId={deckId} compact /> : <span>{idx + 1}</span>}
              </span>
            );
          }),
        )}
      </div>
    );
  }

  // True geometric coordinate spreads (4+ cards: Celtic Cross, Tree of Life, Zodiac, Horseshoe, Box9, causal7, Croix...)
  if (hasCoordinates) {
    const xs = positions.map((p) => p.x as number);
    const ys = positions.map((p) => p.y as number);
    if (spread?.fixedCenter) {
      xs.push(0.5);
      ys.push(0.5);
    }
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanX = maxX - minX || 1;
    const spanY = maxY - minY || 1;
    const toPctX = (x: number) => 11 + ((x - minX) / spanX) * 78;
    const toPctY = (y: number) => 14 + ((y - minY) / spanY) * 72;

    const points: MiniPoint[] = positions.map((p, index) => ({
      index,
      xPct: toPctX(p.x as number),
      yPct: toPctY(p.y as number),
      label: p.label || `牌位 ${index + 1}`,
      crossed: Boolean(p.crossFixed),
    }));
    const compactGeo = positions.length >= 10;

    return (
      <div
        className={`tarot-mini-geo-board${compactGeo ? " is-compact" : ""}`}
        role="list"
        aria-label="真实几何牌阵落位预览"
        data-testid="tarot-mini-spread-tray"
        data-geometry-mode="true"
      >
        {spread?.fixedCenter ? (
          <div
            className="tarot-mini-fixed-center"
            data-testid="tarot-mini-fixed-center"
            style={{ left: `${toPctX(0.5)}%`, top: `${toPctY(0.5)}%` }}
            title={`图钥（固定居中不入抽）：${fixedCenterLabel}`}
          >
            <KeyRound size={10} aria-hidden="true" />
            <span>{fixedCenterLabel}</span>
          </div>
        ) : null}

        {points.map((pt) => {
          const picked = pt.index < pickedCount;
          const current = pt.index === pickedCount;
          return (
            <div
              key={pt.index}
              role="listitem"
              className={`tarot-mini-slot tarot-mini-geo-slot${
                picked ? " is-filled" : current ? " is-current" : ""
              }${pt.crossed ? " is-crossed" : ""}`}
              style={{ left: `${pt.xPct}%`, top: `${pt.yPct}%` }}
              aria-current={current ? "step" : undefined}
              title={`${pt.index + 1}. ${pt.label}`}
            >
              <div className="tarot-mini-slot-frame" aria-hidden="true">
                {picked ? (
                  <span className="tarot-mini-slot-card">
                    <TarotCardBack deckId={deckId} compact />
                    <span className="tarot-mini-slot-check">
                      <Check size={9} strokeWidth={2.8} />
                    </span>
                  </span>
                ) : (
                  <span className="tarot-mini-slot-num">{pt.index + 1}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // Clean horizontal labeled tray for 1–3 card spreads (or linear spreads without coords)
  return (
    <div
      className="tarot-mini-spread-tray"
      role="list"
      aria-label="牌位落阵实时预览"
      data-testid="tarot-mini-spread-tray"
    >
      {Array.from({ length: targetCount }, (_, i) => {
        const pos = positions[i];
        const posLabel = pos?.label || `牌位 ${i + 1}`;
        const picked = i < pickedCount;
        const isCurrent = i === pickedCount;
        const isCrossed = Boolean(pos?.crossFixed);
        return (
          <div
            key={i}
            role="listitem"
            className={`tarot-mini-slot${picked ? " is-filled" : isCurrent ? " is-current" : ""}${
              isCrossed ? " is-crossed" : ""
            }`}
            aria-current={isCurrent ? "step" : undefined}
          >
            <div className="tarot-mini-slot-frame" aria-hidden="true">
              {picked ? (
                <span className="tarot-mini-slot-card">
                  <TarotCardBack deckId={deckId} compact />
                  <span className="tarot-mini-slot-check">
                    <Check size={10} strokeWidth={2.8} />
                  </span>
                </span>
              ) : (
                <span className="tarot-mini-slot-num">{i + 1}</span>
              )}
            </div>
            <span className="tarot-mini-slot-label" title={posLabel}>
              {posLabel}
            </span>
          </div>
        );
      })}
    </div>
  );
}
