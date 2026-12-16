import React, { useRef } from "react";
import { HolographicLayers, useHolographicMotion } from "@/components/ui/holographic-surface";
import { DI_ZI, SI_HUA_COLORS, type ZiWeiChartData } from "./ziweiConstants";
import type { SelectedZiWeiStar } from "./ZiWeiStarInspectorCard";
import type { ZiWeiBorrowedStar } from "./ziweiTypes";

const PALACE_SHORT_NAMES = [
  "命", "兄", "夫", "子", "财", "疾",
  "迁", "友", "官", "田", "福", "父",
];

export interface ZiWeiMobileCardsProps {
  chartData: ZiWeiChartData;
  selectedZi: number;
  onSelectZi: (ziIdx: number) => void;
  mobileView: "grid" | "cards";
  /** 流派叠层（见 `ziweiOverlayState.ts`）：角标 / 借宫 / 活盘重排宫名。 */
  overlayMarksByZi?: Map<number, { text: string; color: string; slot: number }[]>;
  borrowedByZi?: Map<number, ZiWeiBorrowedStar[]>;
  houseNameByZi?: Map<number, string>;
  getStarHuaBadges?: (starName: string, houseGanzi: string) => { type: string; isSelf?: boolean }[];
  luckLabelLayers?: { key: string; prefix: string; mingIndex: number }[];
  onSelectStar?: (star: SelectedZiWeiStar) => void;
}

export const ZiWeiMobileCards: React.FC<ZiWeiMobileCardsProps> = ({
  chartData,
  selectedZi,
  onSelectZi,
  mobileView,
  overlayMarksByZi,
  borrowedByZi,
  houseNameByZi,
  getStarHuaBadges,
  luckLabelLayers = [],
  onSelectStar,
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
          const effectiveZi = zIdx >= 0 ? zIdx : idx;
          const isSelected = selectedZi === effectiveZi;
          const houseLabel = houseNameByZi?.get(effectiveZi) || h.name;
          const dynamicRoles = luckLabelLayers
            .map((layer) => {
              const diff = (effectiveZi - layer.mingIndex + 12) % 12;
              const shortRole = PALACE_SHORT_NAMES[diff];
              return shortRole ? { tag: `${layer.prefix}${shortRole}`, key: layer.key } : null;
            })
            .filter(Boolean) as { tag: string; key: string }[];

          return (
            <article
              key={`card-${idx}`}
              className={`ziwei-mobile-card xy-holographic-card ${isSelected ? "active-card" : ""} ${
                h.isLife ? "life-house" : ""
              }`}
            >
              <HolographicLayers />
              <button
                type="button"
                className="card-top ziwei-mobile-card-head-btn"
                onClick={() => onSelectZi(effectiveZi)}
                aria-pressed={isSelected}
              >
                <div className="card-title-group">
                  <strong className="card-house-name">{houseLabel}</strong>
                  <span className="card-ganzi">{h.ganzi}</span>
                  {h.isLife && <span className="badge-chip life-badge">命宫</span>}
                  {h.isBody && <span className="badge-chip body-badge">身宫</span>}
                  {dynamicRoles.map((dr, rIdx) => (
                    <span key={`dr-${rIdx}`} className={`luck-role-chip ${dr.key}`}>
                      {dr.tag}
                    </span>
                  ))}
                  {(overlayMarksByZi?.get(effectiveZi) || [])
                    .toSorted((a, b) => a.slot - b.slot)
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
              </button>

              <div className="card-stars-preview">
                {([
                  { list: h.starsMain, kind: "main", systemTag: "十四正曜" },
                  { list: h.starsAssist, kind: "assist", systemTag: "六吉辅曜" },
                  { list: h.starsEvil, kind: "evil", systemTag: "六煞星" },
                ] as const).map(({ list, kind, systemTag }) =>
                  Array.isArray(list) &&
                  list.map((s, si) => {
                    const badges =
                      kind === "main" || kind === "assist"
                        ? getStarHuaBadges?.(s.name, h.ganzi) || []
                        : [];
                    const badgeNodes = badges
                      .filter((b) => !b.isSelf)
                      .map((b, bi) => (
                        <i
                          key={bi}
                          className="ziwei-card-hua-dot"
                          style={{
                            backgroundColor: SI_HUA_COLORS[b.type]?.bg,
                            color: SI_HUA_COLORS[b.type]?.text,
                          }}
                        >
                          {b.type}
                        </i>
                      ));
                    const labelText = `${s.name}${s.starlight ? ` ${s.starlight}` : ""}`;

                    if (onSelectStar) {
                      return (
                        <button
                          key={`${kind}-${si}`}
                          type="button"
                          className={`star-tag ${kind} is-clickable`}
                          onClick={() => {
                            onSelectZi(effectiveZi);
                            onSelectStar({
                              starName: s.name,
                              starlight: s.starlight,
                              houseName: houseLabel,
                              houseGanzi: h.ganzi,
                              houseBranch: DI_ZI[effectiveZi],
                              ...(badges.length > 0 ? { sihuaBadges: badges } : {}),
                              systemTag,
                            });
                          }}
                        >
                          {labelText}
                          {badgeNodes}
                        </button>
                      );
                    }

                    return (
                      <span key={`${kind}-${si}`} className={`star-tag ${kind}`}>
                        {labelText}
                        {badgeNodes}
                      </span>
                    );
                  }),
                )}
                {(borrowedByZi?.get(effectiveZi) || []).length > 0 && (
                  <span className="star-tag borrowed">
                    借：
                    {(borrowedByZi?.get(effectiveZi) || [])
                      .map((s) => String(s.name || "").replace(/^副/, ""))
                      .join(" ")}
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
