import React, { type ReactNode } from "react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { displayNameCn } from "./engine/cardSchema.js";
import { sourceCardArtUrl } from "./starqueCardArt";
import { TarotCardArtImage } from "./TarotCardArtImage";
import type { SourceDeck } from "./starqueNativeContract";
import { drawOrientation, nativeCardKeywords, nativeCardName } from "./tarotCardFields";
import type { TarotDraw, TarotGrandTableauData } from "./tarotTypes";

export function TarotStageHeader({
  title,
  deckTitle,
  detail,
  action,
  compactHeading = false,
}: {
  title: string;
  deckTitle?: string;
  detail: ReactNode;
  action?: ReactNode;
  compactHeading?: boolean;
}) {
  return (
    <header
      className={`tarot-altar-header tarot-native-stage-header${compactHeading ? " is-streamlined" : ""}`}
    >
      <div className="tarot-altar-heading-wrap">
        {compactHeading ? (
          <h3 className="tarot-altar-title tarot-stage-spread-title sr-only">
            {title}
            {deckTitle ? ` · ${deckTitle}` : ""}
          </h3>
        ) : (
          <div className="tarot-altar-title-row">
            <h3 className="tarot-altar-title tarot-stage-spread-title">{title}</h3>
            {deckTitle ? <span className="tarot-altar-deck-tag">{deckTitle}</span> : null}
          </div>
        )}
        <div className="tarot-altar-meta tarot-stage-meta">{detail}</div>
      </div>
      {action}
    </header>
  );
}

export function TarotStageLayoutToggle({
  canChooseGeometry,
  showCarouselOption,
  value,
  onChange,
}: {
  canChooseGeometry: boolean;
  showCarouselOption: boolean;
  value: "altar" | "grid" | "carousel";
  onChange: (next: "altar" | "grid" | "carousel") => void;
}) {
  if (!canChooseGeometry && !showCarouselOption) return null;
  return (
    <RadioGroup<"altar" | "grid" | "carousel">
      className="tarot-altar-view-seg tarot-stage-view-toggle"
      aria-label="牌阵布局"
      value={value}
      onValueChange={onChange}
    >
      {canChooseGeometry ? (
        <RadioGroupItem
          variant="segment"
          nativeButton
          render={<button type="button" />}
          value="altar"
          className="tarot-view-mode-btn"
          aria-label="几何阵形"
          title="几何阵形"
        >
          阵形
        </RadioGroupItem>
      ) : null}
      <RadioGroupItem
        variant="segment"
        nativeButton
        render={<button type="button" />}
        value="grid"
        className="tarot-view-mode-btn"
        aria-label="平铺矩阵"
        title="平铺矩阵"
      >
        平铺
      </RadioGroupItem>
      {showCarouselOption ? (
        <RadioGroupItem
          variant="segment"
          nativeButton
          render={<button type="button" />}
          value="carousel"
          className="tarot-view-mode-btn"
          aria-label="单牌横滑"
          title="单牌横滑精览"
        >
          滑卡
        </RadioGroupItem>
      ) : null}
    </RadioGroup>
  );
}

export function TarotHoverLoupe({
  draw,
  hoveredIdx,
  deck,
  cardStyle,
  gtData,
}: {
  draw: TarotDraw | null;
  hoveredIdx: number | null;
  deck: SourceDeck;
  cardStyle: "symbol" | "real";
  gtData: TarotGrandTableauData | null;
}) {
  if (!draw?.card) return null;
  const hoveredArt = cardStyle === "real" ? sourceCardArtUrl(deck.id, draw.card) : null;
  return (
    <aside className="tarot-hover-loupe" aria-hidden="true">
      <div className="tarot-hover-loupe-art">
        <TarotCardArtImage
          card={draw.card}
          deckId={deck.id}
          artUrl={hoveredArt}
          isReversed={Boolean(draw.isReversed)}
          compact
        />
      </div>
      <div className="tarot-hover-loupe-copy">
        <span className="tarot-hover-loupe-pos">
          {gtData?.houses?.[hoveredIdx ?? -1]?.house
            ? `第 ${(hoveredIdx ?? 0) + 1} 宫「${gtData.houses[hoveredIdx ?? 0].house}」`
            : draw.position?.label || `牌位 ${(hoveredIdx ?? 0) + 1}`} · {drawOrientation(draw)}
        </span>
        <strong className="tarot-hover-loupe-name">
          {displayNameCn(draw.card, deck) || nativeCardName(draw.card)}
        </strong>
        <span className="tarot-hover-loupe-kws">
          {nativeCardKeywords(draw.card, Boolean(draw.isReversed)).slice(0, 4).join(" · ")}
        </span>
      </div>
    </aside>
  );
}
