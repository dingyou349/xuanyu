import React from "react";
import { ChevronLeft, ChevronRight, Sparkles, X } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { TarotCardFacePreview } from "./TarotCardFacePreview";
import { TarotVectorCardFace } from "./TarotVectorCardFace";
import { sourceCardArtUrl, sourceDeckArtTierMeta } from "./starqueCardArt";
import type { DrawOrientation } from "./tarotCardFields";
import type { SourceDeck } from "./starqueNativeContract";
import type { TarotCardRecord } from "./tarotTypes";
import type { TarotDetailScaleEntry } from "./TarotCardDetailSections";

const ELEMENT_LABEL_CN: Record<string, string> = {
  fire: "火元素",
  water: "水元素",
  air: "风元素",
  earth: "土元素",
  spirit: "以太",
};

export interface TarotCardDetailGalleryProps {
  card: TarotCardRecord;
  deck: SourceDeck | null | undefined;
  nameCn: string;
  fullDisplayTitle: string;
  shownArtUrl: string | null;
  artFailed?: boolean;
  stepDir?: "prev" | "next" | "none";
  previewOrientation?: DrawOrientation;
  isReversed: boolean;
  isCrossed: boolean;
  dignity?: string;
  scaleRow: TarotDetailScaleEntry[];
  hasSpreadNav: boolean;
  isMobileSheet: boolean;
  safeDrawIdx: number;
  drawsLength: number;
  positionLabel: string;
  onArtFailed: () => void;
  onPreviewOpenChange: (open: boolean) => void;
  onClose: () => void;
  onAskThisCard?: () => void;
  onStepDraw: (delta: number) => void;
  onTouchStart: (event: React.TouchEvent) => void;
  onTouchEnd: (event: React.TouchEvent) => void;
}

export function TarotCardDetailGallery({
  card,
  deck,
  nameCn,
  fullDisplayTitle,
  shownArtUrl,
  artFailed = false,
  stepDir = "none",
  previewOrientation,
  isReversed,
  isCrossed,
  dignity,
  scaleRow,
  hasSpreadNav,
  isMobileSheet,
  safeDrawIdx,
  drawsLength,
  positionLabel,
  onArtFailed,
  onPreviewOpenChange,
  onClose,
  onAskThisCard,
  onStepDraw,
  onTouchStart,
  onTouchEnd,
}: TarotCardDetailGalleryProps) {
  const tierMeta = deck?.id ? sourceDeckArtTierMeta(deck.id) : null;
  const elemText =
    typeof card.element === "string" && card.element
      ? ELEMENT_LABEL_CN[card.element.toLowerCase()] || card.element
      : "";

  return (
    <aside
      className="tarot-detail-gallery"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className="tarot-drawer-grab-pill" aria-hidden="true" />
      <div className="tarot-detail-gallery-top">
        {hasSpreadNav ? (
          <span className="tarot-detail-pos-pill">
            第 {safeDrawIdx + 1}/{drawsLength} 牌 · {positionLabel}
          </span>
        ) : (
          <span className="tarot-detail-pos-pill">{deck?.title?.split(" ")[0] || "单卡全典"}</span>
        )}
        {isMobileSheet ? (
          <ShadcnButton
            variant="ghost"
            size="icon-sm"
            type="button"
            className="tarot-card-detail-close-btn is-mobile-close xy-ios-close-orb size-8 rounded-full border border-xy-border/65 bg-xy-text/[0.08] text-xy-text-secondary"
            onClick={onClose}
            aria-label="关闭详情面板"
          >
            <X size={15} aria-hidden="true" />
          </ShadcnButton>
        ) : null}
      </div>

      <div className="tarot-detail-gallery-main">
        <div
          key={String(card.sid || card.id || nameCn)}
          className={`tarot-detail-art-frame${isCrossed ? " is-crossed" : ""}`}
          data-step-dir={stepDir}
        >
          {shownArtUrl ? (
            <img
              src={shownArtUrl}
              alt={nameCn}
              className={isReversed ? "is-reversed" : undefined}
              decoding="async"
              draggable={false}
              onError={onArtFailed}
            />
          ) : (
            <TarotVectorCardFace card={card} deckId={deck?.id} isReversed={isReversed} />
          )}
          {isCrossed ? (
            <span className="tarot-card-corner-seal is-cross" aria-hidden="true">横</span>
          ) : isReversed ? (
            <span className="tarot-card-corner-seal is-rev" aria-hidden="true">逆</span>
          ) : null}
        </div>

        <div className="tarot-detail-gallery-meta">
          <div className="tarot-detail-title-text">
            {fullDisplayTitle}
            {card.symbol ? <span className="tarot-detail-title-symbol">{card.symbol}</span> : null}
          </div>

          <div className="tarot-detail-badge-row">
            {previewOrientation ? (
              <span
                className={`tarot-detail-pill ${
                  isCrossed ? "is-cross" : isReversed ? "is-rev" : "is-up"
                }`}
              >
                {previewOrientation}
              </span>
            ) : null}
            {elemText ? <span className="tarot-detail-pill">{elemText}</span> : null}
            {dignity ? (
              <span className="tarot-detail-pill is-gold">尊位 · {dignity}</span>
            ) : null}
            {tierMeta ? (
              <span className="tarot-detail-pill is-muted">
                {artFailed ? "流派矢量补面" : tierMeta.badge}
              </span>
            ) : null}
          </div>

          {scaleRow.length > 0 ? (
            <div className="tarot-card-detail-scales" aria-label="四色阶色标">
              {scaleRow.map((x) => (
                <span
                  key={x.sk}
                  title={`${x.meta?.label || ""} ${x.c.name || ""}`}
                  className="scale-color-chip"
                  style={{ background: x.c.hex }}
                />
              ))}
            </div>
          ) : null}

          <div className="tarot-detail-gallery-actions">
            <TarotCardFacePreview
              name={nameCn}
              artUrl={deck?.id ? sourceCardArtUrl(deck.id, card) : null}
              card={card}
              deckId={deck?.id}
              symbol={card.symbol}
              orientation={previewOrientation}
              triggerSize="xs"
              triggerClassName="tarot-detail-zoom-trigger"
              onOpenChange={onPreviewOpenChange}
            />
            {onAskThisCard ? (
              <button
                type="button"
                className="tarot-altar-ghost-btn is-primary tarot-detail-ai-btn"
                onClick={onAskThisCard}
              >
                <Sparkles size={12} aria-hidden="true" />
                <span>问 AI 此牌</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {hasSpreadNav && !isMobileSheet ? (
        <div className="tarot-drawer-spread-nav is-desktop-nav" role="navigation" aria-label="同牌阵卡牌切换">
          <button
            type="button"
            className="tarot-altar-ghost-btn drawer-spread-step-btn"
            onClick={() => onStepDraw(-1)}
          >
            <ChevronLeft size={13} aria-hidden="true" />
            <span>上一牌位</span>
          </button>
          <span className="drawer-spread-pos-badge">
            {`第 ${safeDrawIdx + 1}/${drawsLength} 牌`}
          </span>
          <button
            type="button"
            className="tarot-altar-ghost-btn drawer-spread-step-btn"
            onClick={() => onStepDraw(1)}
          >
            <span>下一牌位</span>
            <ChevronRight size={13} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </aside>
  );
}
