import { useBoundedFloating } from "@/components/shared/floatingPosition";
import React, { useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { getZiWeiStarInfo } from "./ziweiStarInfo";

export interface ZiWeiStarPopoverProps {
  starName: string;
  starlight?: string;
  houseName: string;
  houseGanzi: string;
  houseBranch: string;
  sihuaBadges?: { type: string; isSelf?: boolean }[];
  luckHua?: { hua: string };
  pos: { x: number; y: number };
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

export const ZiWeiStarPopover: React.FC<ZiWeiStarPopoverProps> = ({
  starName,
  starlight,
  houseName,
  houseGanzi,
  houseBranch,
  sihuaBadges,
  luckHua,
  pos,
  onMouseEnter,
  onMouseLeave,
}) => {
  const info = useMemo(() => {
    return getZiWeiStarInfo(starName, houseName, starlight, sihuaBadges, luckHua);
  }, [starName, houseName, starlight, sihuaBadges, luckHua]);

  const popup = useRef<HTMLDivElement>(null);
  const { left, top } = useBoundedFloating(popup, pos, { margin:14, gapX:16, gapY:16, flipX:true, flipY:true }, info);
  if (typeof document === "undefined" || !document.body) return null;

  // 类别对应的语义配色徽章（三主题自适应）
  let catBadgeColor = "var(--ziwei-star-main, var(--xy-accent))";
  let catBg = "color-mix(in srgb, var(--xy-accent) 14%, transparent)";
  if (info.category === "evil") {
    catBadgeColor = "var(--ziwei-star-evil, var(--xy-danger))";
    catBg = "color-mix(in srgb, var(--xy-danger) 14%, transparent)";
  } else if (info.category === "assist") {
    catBadgeColor = "var(--ziwei-star-assist, var(--xy-info))";
    catBg = "color-mix(in srgb, var(--xy-info) 14%, transparent)";
  } else if (info.category === "minor_good") {
    catBadgeColor = "var(--ziwei-star-assist, var(--xy-success))";
    catBg = "color-mix(in srgb, var(--xy-success) 14%, transparent)";
  } else if (info.category === "minor_bad") {
    catBadgeColor = "var(--ziwei-star-evil, var(--xy-warning))";
    catBg = "color-mix(in srgb, var(--xy-warning) 14%, transparent)";
  }
  const categoryBackground = `var(--ziwei-star-category-fill, ${catBg})`;

  return createPortal(
    <div
      ref={popup}
      className="ziwei-star-hover-popover"
      data-glassy-float
      style={{
        position: "fixed",
        left: `${left}px`,
        top: `${top}px`,
        zIndex: "var(--xy-z-tooltip)",
      }}
      role="tooltip"
      aria-label={`${starName}星曜详细信息`}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div className="ziwei-star-popover-scroll">
      {/* 头部标题与类别 */}
      <div className="star-popover-header">
        <div className="star-popover-title-row">
          <strong className="star-title-name">{info.name}</strong>
          {info.currentStarlight && (
            <span
              className={`star-light-tag ${
                info.currentStarlight === "庙" || info.currentStarlight === "旺"
                  ? "is-bright"
                  : info.currentStarlight === "陷"
                  ? "is-dim"
                  : ""
              }`}
            >
              {info.currentStarlight}
            </span>
          )}
          <span
            className="star-cat-pill"
            style={{ "--star-tone": catBadgeColor, backgroundColor: categoryBackground } as React.CSSProperties}
          >
            {info.categoryZh}
          </span>
        </div>
        <div className="star-house-context">
          落 {houseName} · {houseGanzi} ({houseBranch})
        </div>
      </div>

      {/* 核心元属性：五行、斗属、化气、司职 */}
      <div className="star-popover-meta-grid">
        {info.wuxing && (
          <div className="meta-pill">
            <span className="meta-k">五行</span>
            <span className="meta-v">{info.wuxing}</span>
          </div>
        )}
        {info.dou && (
          <div className="meta-pill">
            <span className="meta-k">斗属</span>
            <span className="meta-v">{info.dou}</span>
          </div>
        )}
        {info.huaqi && (
          <div className="meta-pill">
            <span className="meta-k">化气</span>
            <span className="meta-v">{info.huaqi}</span>
          </div>
        )}
        {info.zhu && (
          <div className="meta-pill">
            <span className="meta-k">司职</span>
            <span className="meta-v">{info.zhu}</span>
          </div>
        )}
      </div>

      {/* 庙旺评价 */}
      {info.brightnessDesc && (
        <div className="star-popover-bright-row">
          <span className="bright-prefix">✦ 庙旺之机：</span>
          <span className="bright-text">{info.brightnessDesc}</span>
        </div>
      )}

      {/* 四化引动状态 (生年四化 / 宫干自化 / 运限四化) */}
      {info.sihuaList && info.sihuaList.length > 0 && (
        <div className="star-popover-sihua-box">
          {info.sihuaList.map((sh, idx) => (
            <div key={idx} className="sihua-item-line">
              <span
                className="sihua-pill-chip"
                style={{ "--star-tone": sh.color } as React.CSSProperties}
              >
                {sh.label}
              </span>
              <span className="sihua-desc-text">{sh.desc}</span>
            </div>
          ))}
        </div>
      )}

      {/* 宫位互涉解说 */}
      {info.palaceNote && (
        <div className="star-popover-palace-section">
          <div className="section-label">入宫解评：</div>
          <p className="section-content">{info.palaceNote}</p>
        </div>
      )}

      {/* 性情特征 */}
      <div className="star-popover-nature-section">
        <div className="section-label">星曜本性：</div>
        <p className="section-content">{info.nature}</p>
      </div>

      {/* 古籍赋文精萃 */}
      {info.classicQuote && (
        <div className="star-popover-quote">
          <small>{info.classicQuote}</small>
        </div>
      )}
      </div>
    </div>,
    document.body
  );
};
