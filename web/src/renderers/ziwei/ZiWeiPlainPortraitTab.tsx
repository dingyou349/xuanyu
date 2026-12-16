import { ArrowRight } from "lucide-react";
import React from "react";
import type { LifePortraitSummary } from "./ziweiPlainGuide";
import type { SelectedZiWeiStar } from "./ZiWeiStarInspectorCard";

export interface ZiWeiPlainPortraitTabProps {
  portrait: LifePortraitSummary;
  backendHouseSummary?: string | null;
  onSelectZi: (ziIdx: number) => void;
  onSelectStar: (star: SelectedZiWeiStar | null) => void;
}

export const ZiWeiPlainPortraitTab: React.FC<ZiWeiPlainPortraitTabProps> = ({
  portrait,
  backendHouseSummary,
  onSelectZi,
  onSelectStar,
}) => {
  return (
    <>
      <article className="ziwei-plain-hero-card is-editorial-hero">
        <div className="ziwei-plain-hero-kicker">
          <span>{portrait.wuxingJuText}</span>
          <span>命主 {portrait.lifeMaster}</span>
          <span>身主 {portrait.bodyMaster}</span>
          {portrait.borrowedFromOpposite && (
            <span className="is-borrow-chip">空宫借对宫星</span>
          )}
        </div>

        {portrait.effectiveStars.length > 0 && (
          <div className="ziwei-plain-hero-stars-banner">
            <div className="ziwei-plain-hero-main-names">
              {portrait.effectiveStars.map((st) => st.name).join(" · ")}
            </div>
            <div className="ziwei-plain-hero-keywords">
              {portrait.effectiveStars.map((st) => (
                <span key={st.name} className="ziwei-plain-keyword-pill">
                  {st.keyword}
                </span>
              ))}
            </div>
          </div>
        )}

        <h4 className="ziwei-plain-hero-title">{portrait.headline}</h4>
        <p className="ziwei-plain-hero-sub">{portrait.bodyNote}</p>
        {backendHouseSummary && (
          <div className="ziwei-plain-meta-foot" data-testid="ziwei-backend-house-index">
            命宫/身宫：{backendHouseSummary}
          </div>
        )}
      </article>

      {/* 生年四化 2×2 能量罗盘 */}
      <section className="ziwei-plain-section">
        <div className="ziwei-plain-section-head">
          <h5 className="ziwei-plain-section-title">生年四化 · 四大能量罗盘</h5>
          <span className="ziwei-plain-section-tip">点任意卡片直跳落宫</span>
        </div>
        <div className="ziwei-plain-compass-grid" data-testid="ziwei-plain-sihua-compass">
          {portrait.natalSihuaCards.map((card) => (
            <button
              key={card.hua}
              type="button"
              className={`ziwei-plain-compass-card is-hua-${card.hua}`}
              onClick={() => onSelectZi(card.ziIndex)}
            >
              <div className="ziwei-plain-compass-top">
                <span className={`ziwei-hua-seal is-hua-${card.hua}`}>{card.hua}</span>
                <div className="ziwei-plain-compass-id">
                  <strong>{card.star}</strong>
                  <small>{card.tone}</small>
                </div>
              </div>
              <div className="ziwei-plain-compass-palace">
                <span>落 {card.palaceName}</span>
                <ArrowRight size={11} aria-hidden="true" />
              </div>
              <p className="ziwei-plain-compass-desc">
                {card.palaceDomain} · {card.hint}
              </p>
            </button>
          ))}
        </div>
      </section>

      {portrait.effectiveStars.length > 0 && (
        <section className="ziwei-plain-section">
          <div className="ziwei-plain-section-head">
            <h5 className="ziwei-plain-section-title">核心性格底色</h5>
            <span className="ziwei-plain-section-tip">点击星曜看详细星情</span>
          </div>
          <div className="ziwei-plain-star-list">
            {portrait.effectiveStars.map((st) => (
              <button
                key={st.name}
                type="button"
                className="ziwei-plain-star-card"
                onClick={() => {
                  const targetHouse = portrait.lifeHouse;
                  if (!targetHouse) return;
                  onSelectStar({
                    starName: st.name,
                    starlight: st.starlight,
                    houseName: targetHouse.name,
                    houseGanzi: targetHouse.ganzi,
                    houseBranch: targetHouse.ganzi?.slice(-1) || "",
                  });
                }}
              >
                <div className="ziwei-plain-star-head">
                  <strong className="ziwei-plain-star-name">{st.name}</strong>
                  {st.starlight && <span className="ziwei-plain-star-light">{st.starlight}</span>}
                  <span className="ziwei-plain-star-kw">{st.keyword}</span>
                </div>
                <p className="ziwei-plain-star-desc">{st.plain}</p>
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
};
