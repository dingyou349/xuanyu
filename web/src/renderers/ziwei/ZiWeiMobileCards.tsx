import React, { useRef } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { HolographicLayers, useHolographicMotion } from "@/components/ui/holographic-surface";
import { DI_ZI, type ZiWeiChartData } from "./ziweiConstants";

export interface ZiWeiMobileCardsProps {
  chartData: ZiWeiChartData;
  selectedZi: number;
  onSelectZi: (ziIdx: number) => void;
  mobileView: "grid" | "cards";
  /** 流派叠层（见 `ziweiOverlayState.ts`）：角标 / 借宫 / 活盘重排宫名。 */
  overlayMarksByZi?: Map<number, { text: string; color: string; slot: number }[]>;
  borrowedByZi?: Map<number, any[]>;
  houseNameByZi?: Map<number, string>;
}

export const ZiWeiMobileCards: React.FC<ZiWeiMobileCardsProps> = ({
  chartData,
  selectedZi,
  onSelectZi,
  mobileView,
  overlayMarksByZi,
  borrowedByZi,
  houseNameByZi,
}) => {
  const cardsRef = useRef<HTMLDivElement>(null);
  useHolographicMotion(cardsRef, "material");

  return (
    <div
      className={`ziwei-mobile-cards-list ${
        mobileView === "grid" ? "desktop-only-hidden" : ""
      }`}
    >
      <div ref={cardsRef} className="cards-scroll-container">
        {chartData.houses.map((h, idx) => {
          const ziChar = h.ganzi?.slice(-1);
          const zIdx = DI_ZI.indexOf(ziChar);
          const isSelected = selectedZi === (zIdx >= 0 ? zIdx : idx);

          return (
            <ShadcnButton unstyled render={<div />} nativeButton={false}
              key={`card-${idx}`}
              className={`ziwei-mobile-card xy-holographic-card ${isSelected ? "active-card" : ""} ${
                h.isLife ? "life-house" : ""
              }`}
              onClick={() => onSelectZi(zIdx >= 0 ? zIdx : idx)}
              aria-pressed={isSelected}
            >
              <HolographicLayers />
              <div className="card-top">
                <div className="card-title-group">
                  <strong className="card-house-name">
                    {houseNameByZi?.get(zIdx >= 0 ? zIdx : idx) || h.name}
                  </strong>
                  <span className="card-ganzi">{h.ganzi}</span>
                  {h.isLife && (
                    <span className="badge-chip life-badge">命宫</span>
                  )}
                  {h.isBody && (
                    <span className="badge-chip body-badge">身宫</span>
                  )}
                  {(overlayMarksByZi?.get(zIdx >= 0 ? zIdx : idx) || [])
                    .slice()
                    .sort((a, b) => a.slot - b.slot)
                    .map((mark, mIdx) => (
                      <span
                        key={`ov-${mIdx}`}
                        className="overlay-corner-tag"
                        style={{ color: mark.color, borderColor: mark.color }}
                      >
                        {mark.text}
                      </span>
                    ))}
                </div>
                {Array.isArray(h.direction) && (
                  <span className="card-limit">
                    {h.direction[0]} ~ {h.direction[1]} 岁
                  </span>
                )}
              </div>

              <div className="card-stars-preview">
                {Array.isArray(h.starsMain) &&
                  h.starsMain.map((s, si) => (
                    <span key={si} className="star-tag main">
                      {s.name} {s.starlight || ""}
                    </span>
                  ))}
                {Array.isArray(h.starsAssist) &&
                  h.starsAssist.map((s, si) => (
                    <span key={si} className="star-tag assist">
                      {s.name}
                    </span>
                  ))}
                {Array.isArray(h.starsEvil) &&
                  h.starsEvil.map((s, si) => (
                    <span key={si} className="star-tag evil">
                      {s.name}
                    </span>
                  ))}
                {(borrowedByZi?.get(zIdx >= 0 ? zIdx : idx) || []).length > 0 && (
                  <span className="star-tag borrowed">
                    借：
                    {(borrowedByZi?.get(zIdx >= 0 ? zIdx : idx) || [])
                      .map((s: any) => String(s.name || "").replace(/^副/, ""))
                      .join(" ")}
                  </span>
                )}
              </div>
            </ShadcnButton>
          );
        })}
      </div>
    </div>
  );
};
