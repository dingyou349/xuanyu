import React from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { SpreadPosition } from "./tarotTypes";
import { getCardArtUrl, getCardSchoolVariant } from "./tarotData";

const CARD_ACTION_STYLE: React.CSSProperties = {
  position: "absolute",
  top: -22,
  right: 0,
  bottom: 0,
  left: 0,
  zIndex: 1,
  minWidth: 0,
  minHeight: 0,
  margin: 0,
  padding: 0,
  border: 0,
  background: "transparent",
  cursor: "pointer",
};

export interface TarotLegacyCardsStageProps {
  spread: SpreadPosition[];
  selectedIdx: number;
  setSelectedIdx: (idx: number) => void;
  school: string;
  cardStyle: "symbol" | "real";
  handleToggleCardOrientation: (idx: number) => void;
}

export function TarotLegacyCardsStage({
  spread,
  selectedIdx,
  setSelectedIdx,
  school,
  cardStyle,
  handleToggleCardOrientation,
}: TarotLegacyCardsStageProps) {
  const countTierFallback =
    spread.length === 1
      ? "hero"
      : spread.length <= 3
        ? "large"
        : spread.length <= 6
          ? "medium"
          : "compact";

  return (
    <main className="tarot-cards-stage tarot-altar-surface" aria-label="牌阵视窗">
      <div className="tarot-stage-header-strip">
        <div className="tarot-stage-title-wrap">
          <span className="tarot-stage-deck-badge">✦ {school.toUpperCase()}</span>
          <span className="tarot-stage-spread-title">塔罗牌阵视窗</span>
          {spread.length > 0 && (
            <span className="tarot-stage-count-pill">{spread.length} 张牌</span>
          )}
        </div>
      </div>

      <div className="tarot-stage-canvas-scroller">
        <div className={`cards-spread-row tarot-tier-${countTierFallback} is-adaptive-flow`}>
          {spread.map((item, idx) => {
            const isSelected = selectedIdx === idx;
            const schoolVar = getCardSchoolVariant(item.card, school);
            const kws = item.isReversed
              ? item.card.reversedKeywords
              : item.card.uprightKeywords;
            return (
              <div
                key={`spread-card-${idx}`}
                className={`tarot-card-slot ${isSelected ? "is-selected" : ""}`}
              >
                <div
                  className="tarot-card-presence"
                  style={{ animationDelay: `${Math.min(idx * 40, 500)}ms` }}
                >
                  <div className="slot-position-title">{item.positionLabel}</div>

                  <div
                    className={`tarot-card-body ${
                      item.isReversed ? "is-reversed" : "is-upright"
                    }`}
                  >
                    <ShadcnButton
                      unstyled
                      type="button"
                      className="tarot-card-select"
                      style={CARD_ACTION_STYLE}
                      aria-label={`查看${item.positionLabel}牌位：${schoolVar.nameZh}（${item.isReversed ? "逆位" : "正位"}）`}
                      onClick={() => setSelectedIdx(idx)}
                    />
                    <div className="card-top-row">
                      <span className="card-roman-num">{schoolVar.numeral}</span>
                      <ShadcnButton
                        unstyled
                        type="button"
                        className={`card-orient-badge ${item.isReversed ? "rev" : "up"}`}
                        style={{ position: "relative", zIndex: 2 }}
                        onClick={(event) => {
                          event.stopPropagation();
                          handleToggleCardOrientation(idx);
                        }}
                        title="点击翻转正逆位"
                        aria-label={`翻转${schoolVar.nameZh}正逆位，当前为${item.isReversed ? "逆位" : "正位"}`}
                      >
                        {item.isReversed ? "逆位" : "正位"}
                      </ShadcnButton>
                    </div>

                    <div className="card-illustration-box">
                      {cardStyle === "real" && getCardArtUrl(item.card, school) ? (
                        <img
                          src={getCardArtUrl(item.card, school)!}
                          alt={schoolVar.nameZh}
                          className="card-artwork-img"
                          loading="lazy"
                        />
                      ) : (
                        <span className="card-glyph-large">{item.card.symbol}</span>
                      )}
                    </div>

                    <div className="card-names-block">
                      <strong className="card-name-cn">{schoolVar.nameZh}</strong>
                      <span className="card-name-en">{schoolVar.nameEn}</span>
                      <span className={`orient-indicator ${item.isReversed ? "rev" : "up"}`}>
                        {item.isReversed ? "逆位" : "正位"}
                      </span>
                    </div>

                    <div className="card-keywords-summary">{kws.slice(0, 3).join("、")}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="tarot-footer-citation">
        牌库完备收录全量 78 张牌（22 大阿卡纳 + 56 小阿卡纳：权杖、圣杯、宝剑、星币/圆盘）· 流派支持 RWS / 马赛 / 透特
      </div>
    </main>
  );
}
