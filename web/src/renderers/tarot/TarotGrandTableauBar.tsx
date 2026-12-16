import React from "react";
import { Compass } from "lucide-react";
import type { TarotDraw, TarotGrandTableauAnchor, TarotGrandTableauData } from "./tarotTypes";

export type GrandTableauLens = "all" | "man" | "woman" | "knight" | "corners" | "destiny";

export interface TarotGrandTableauBarProps {
  gt: TarotGrandTableauData;
  lens: GrandTableauLens;
  onChangeLens: (next: GrandTableauLens) => void;
}

/**
 * Pure index resolver strictly reading the native `reading.lenormand.gt` structure
 * returned by Rust (zero frontend recalculation of Grand Tableau divination).
 */
export function resolveGrandTableauHighlightSet(
  gt: TarotGrandTableauData | null | undefined,
  draws: readonly TarotDraw[],
  lens: GrandTableauLens,
): Set<number> | null {
  if (!gt || lens === "all") return null;
  const cols = Number(gt.cols) || 8;
  const n = draws.length;
  const set = new Set<number>();

  const addCross = (anchor: TarotGrandTableauAnchor | null | undefined) => {
    if (!anchor || typeof anchor.row !== "number" || typeof anchor.col !== "number") return;
    for (let i = 0; i < n; i += 1) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      if (r === anchor.row || c === anchor.col) set.add(i);
    }
  };

  const addKnight = (anchor: TarotGrandTableauAnchor | null | undefined) => {
    if (!anchor || typeof anchor.row !== "number" || typeof anchor.col !== "number") return;
    set.add(anchor.idx);
    const moves = [
      [1, 2],
      [1, -2],
      [-1, 2],
      [-1, -2],
      [2, 1],
      [2, -1],
      [-2, 1],
      [-2, -1],
    ];
    for (const [dr, dc] of moves) {
      const r = anchor.row + dr;
      const c = anchor.col + dc;
      if (r < 0 || c < 0 || c >= cols) continue;
      const idx = r * cols + c;
      if (idx >= 0 && idx < n) set.add(idx);
    }
  };

  if (lens === "man") {
    addCross(gt.man);
  } else if (lens === "woman") {
    addCross(gt.woman);
  } else if (lens === "knight") {
    addKnight(gt.man);
    addKnight(gt.woman);
  } else if (lens === "corners") {
    const lastRowStart = Math.floor((n - 1) / cols) * cols;
    [0, cols - 1, lastRowStart, n - 1].forEach((idx) => {
      if (idx >= 0 && idx < n) set.add(idx);
    });
  } else if (lens === "destiny") {
    for (let i = Math.max(0, n - 4); i < n; i += 1) set.add(i);
  }

  return set.size > 0 ? set : null;
}

const LENS_OPTIONS: readonly { id: GrandTableauLens; label: string }[] = [
  { id: "all", label: "全览 36 宫" },
  { id: "man", label: "男本人四向" },
  { id: "woman", label: "女本人四向" },
  { id: "knight", label: "跳马 L 步" },
  { id: "corners", label: "四角定调" },
  { id: "destiny", label: "命运四底牌" },
];

/**
 * Interactive Grand Tableau perspective bar mounted above the 36-card 8×4+4 altar,
 * highlighting the Significator's past/future/above/below cross, knight's moves,
 * 4 corners, and the bottom 4 Destiny Cards directly on the cards.
 */
export function TarotGrandTableauBar({ gt, lens, onChangeLens }: TarotGrandTableauBarProps) {
  const manLoc = gt.man ? `行${Number(gt.man.row) + 1}·列${Number(gt.man.col) + 1}` : "";
  const womanLoc = gt.woman ? `行${Number(gt.woman.row) + 1}·列${Number(gt.woman.col) + 1}` : "";

  return (
    <div
      className="tarot-gt-lens-bar"
      role="region"
      aria-label="大牌阵透视高亮"
      data-testid="tarot-gt-lens-bar"
    >
      <span className="tarot-gt-lens-lead">
        <Compass size={13} aria-hidden="true" />
        <span>大牌阵透视</span>
      </span>
      <div className="tarot-gt-lens-chips" role="group" aria-label="大牌阵高亮视角">
        {LENS_OPTIONS.map((opt) => {
          const active = lens === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              className={`tarot-gt-lens-btn${active ? " is-active" : ""}`}
              aria-pressed={active}
              onClick={() => onChangeLens(opt.id)}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      {manLoc || womanLoc ? (
        <span className="tarot-gt-anchor-meta">
          {manLoc ? `${gt.manName || "男"} ${manLoc}` : ""}
          {manLoc && womanLoc ? " · " : ""}
          {womanLoc ? `${gt.womanName || "女"} ${womanLoc}` : ""}
        </span>
      ) : null}
    </div>
  );
}
