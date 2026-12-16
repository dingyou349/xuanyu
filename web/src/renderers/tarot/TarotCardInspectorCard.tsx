import React from "react";
import { BookOpen } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { StudioInspectorCard, type InspectorBadgeItem } from "../../components/workbench/StudioInspectorCard";
import { sourceCardArtUrl } from "./starqueCardArt";
import { TarotVectorCardFace } from "./TarotVectorCardFace";
import {
  drawOrientation,
  nativeCardKeywords,
  nativeCardManualMeaning,
  nativeCardName,
} from "./tarotCardFields";
import { displayNameCn } from "./engine/cardSchema.js";
import type { SourceDeck } from "./starqueNativeContract";
import type { TarotCardRecord, TarotDisplayRow, TarotDraw } from "./tarotTypes";

export interface TarotCardInspectorCardProps {
  draw: TarotDraw | null;
  displayRow?: TarotDisplayRow;
  deck: SourceDeck;
  cardStyle: "symbol" | "real";
  index: number;
  total: number;
  showCorrespondences?: boolean;
  showDignities?: boolean;
  onOpenDetail?: (card: TarotCardRecord, opener?: HTMLButtonElement) => void;
  onAskAi?: (prompt: string) => void;
}

/**
 * Lightweight inline card inspector docked at the top of the reading deck.
 * Gives instant position + card meaning on first click without hijacking the
 * entire screen, with a one-click jump to the full 8-dimension encyclopedia.
 */
export function TarotCardInspectorCard({
  draw,
  displayRow,
  deck,
  cardStyle,
  index,
  total,
  showCorrespondences = false,
  showDignities = false,
  onOpenDetail,
  onAskAi,
}: TarotCardInspectorCardProps) {
  if (!draw?.card) return null;

  const card = draw.card;
  const reversed = draw.isReversed === true;
  const crossed = draw.crossed === true;
  const orientation = drawOrientation(draw);
  const nameCn =
    (displayRow?.cardId === draw.cardId && displayRow?.nameCn) ||
    displayNameCn(card, deck) ||
    nativeCardName(card);
  const nameEn =
    (displayRow?.cardId === draw.cardId && displayRow?.nameEn) ||
    (typeof card.name_en === "string" ? card.name_en : "");
  const positionLabel = draw.position?.label || `牌位 ${index + 1}`;
  const positionMeaning = typeof draw.position?.meaning === "string" ? draw.position.meaning : "";
  const meaningText =
    (displayRow?.cardId === draw.cardId && displayRow?.meaning) ||
    nativeCardManualMeaning(card, reversed) ||
    "";
  const keywords = nativeCardKeywords(card, reversed);
  const artUrl = cardStyle === "real" ? sourceCardArtUrl(deck.id, card) : null;

  const badges: InspectorBadgeItem[] = [
    {
      key: "orientation",
      label: orientation,
      tone: crossed ? "warn" : reversed ? "cinnabar" : "safe",
    },
  ];
  if (typeof card.element === "string" && card.element) {
    const elemLabel: Record<string, string> = {
      fire: "火元素",
      water: "水元素",
      air: "风元素",
      earth: "土元素",
      spirit: "以太",
    };
    badges.push({
      key: "element",
      label: elemLabel[card.element.toLowerCase()] || card.element,
      tone: "bronze",
    });
  }
  if (showDignities && draw.dignity?.strength) {
    badges.push({
      key: "dignity",
      label: `尊位 · ${draw.dignity.strength}`,
      tone: /强|增|友善/.test(String(draw.dignity.strength))
        ? "safe"
        : /弱|损|敌/.test(String(draw.dignity.strength))
          ? "cinnabar"
          : "neutral",
    });
  }

  return (
    <StudioInspectorCard
      testId="tarot-card-inspector"
      ariaLabel={`当前选中牌精判：${nameCn}`}
      eyebrow={`第 ${index + 1}/${Math.max(1, total)} 牌 · ${positionLabel}`}
      leading={
        onOpenDetail ? (
          <button
            type="button"
            className="tarot-inspector-thumb tarot-inspector-thumb-btn"
            aria-label={`查看${nameCn}单卡全景详情`}
            title="点击查看单卡全典与高清牌画"
            onClick={(event) => onOpenDetail(card, event.currentTarget)}
          >
            {artUrl ? (
              <img
                src={artUrl}
                alt=""
                className={reversed ? "is-reversed" : undefined}
                loading="lazy"
              />
            ) : (
              <TarotVectorCardFace card={card} deckId={deck.id} isReversed={reversed} compact />
            )}
          </button>
        ) : (
          <div className="tarot-inspector-thumb" aria-hidden="true">
            {artUrl ? (
              <img
                src={artUrl}
                alt=""
                className={reversed ? "is-reversed" : undefined}
                loading="lazy"
              />
            ) : (
              <TarotVectorCardFace card={card} deckId={deck.id} isReversed={reversed} compact />
            )}
          </div>
        )
      }
      title={nameCn}
      subtitle={nameEn || undefined}
      badges={badges}
      actions={
        onOpenDetail ? (
          <ShadcnButton
            type="button"
            variant="outline"
            size="xs"
            onClick={(event) => onOpenDetail(card, event.currentTarget)}
          >
            <BookOpen size={13} aria-hidden="true" />
            <span>单卡全典</span>
          </ShadcnButton>
        ) : undefined
      }
      askAi={
        onAskAi
          ? {
              label: "问 AI 此牌",
              onClick: () =>
                onAskAi(
                  `请结合当前牌阵中的「${positionLabel}」位置，深入解读「${nameCn}（${orientation}）」对所问之事的具体含义与行动建议。`,
                ),
            }
          : undefined
      }
    >
      {positionMeaning ? (
        <p className="tarot-inspector-pos-note">牌位含义：{positionMeaning}</p>
      ) : null}
      {meaningText ? (
        <p className="tarot-inspector-meaning">{meaningText}</p>
      ) : null}
      {showCorrespondences && displayRow?.correspondence ? (
        <p className="tarot-inspector-pos-note">对应：{displayRow.correspondence}</p>
      ) : null}
      {keywords.length > 0 ? (
        <div className="tarot-inspector-keywords" aria-label="核心关键词">
          {keywords.slice(0, 6).map((kw, i) => (
            <span key={`${kw}-${i}`} className="tarot-kw-chip">
              {kw}
            </span>
          ))}
        </div>
      ) : null}
    </StudioInspectorCard>
  );
}
