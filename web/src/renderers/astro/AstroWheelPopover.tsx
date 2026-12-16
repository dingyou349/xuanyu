import { useBoundedFloating } from "@/components/shared/floatingPosition";
import { ZodiacIcon } from "../../components/shared/ZodiacIcon";
import { PlanetIcon } from "../../components/shared/PlanetIcon";
import { AspectIcon, MotionIcon } from "../../components/shared/AspectIcon";
import React, { useRef } from "react";
import { UNICODE_FALLBACK, HOUSE_ZH_NAMES, formatRulership } from "./astroConstants";
import { formatSignDms } from "../shared/angleFormat";
import type { AspectLineItem } from "./astroWheelMath";
import type { AstroWheelPlanet } from "./astroTypes";

export interface AstroWheelPopoverProps {
  activeHover: string | null;
  hoverPos: { x: number; y: number } | null;
  containerRef: React.RefObject<HTMLDivElement | null>;
  sortedPlanets: AstroWheelPlanet[];
  aspectsList: AspectLineItem[];
}

export function AstroWheelPopover({
  activeHover,
  hoverPos,
  containerRef,
  sortedPlanets,
  aspectsList,
}: AstroWheelPopoverProps) {
  const floatingRef = useRef<HTMLDivElement>(null);
  const p = sortedPlanets.find((item) => item.id === activeHover);
  const position = useBoundedFloating(floatingRef, activeHover && p ? hoverPos ?? {x:16,y:16} : null,
    {margin:12,gapX:18,gapY:-30,flipX:true,flipY:true}, activeHover, containerRef);
  if (!activeHover || !p) return null;

  const pAspects = aspectsList.filter(
    (asp) => asp.p1.id === p.id || asp.p2.id === p.id
  );
  const houseLabel = p.house == null ? "未提供" : (HOUSE_ZH_NAMES[p.house] || `第${p.house}宫`);

  const popoverStyle: React.CSSProperties = {
    position: "absolute", zIndex: "var(--xy-z-tooltip)", pointerEvents: "none", ...position,
  };

  const displayGlyph = UNICODE_FALLBACK.planets[p.id] || p.glyph;

  return (
    <div ref={floatingRef} className="wheel-planet-popover" data-glassy-float style={popoverStyle} role="tooltip">
      <div className="popover-header">
        <div className="popover-title-row">
          <span
            className="popover-glyph"
            style={{ color: p.signColor }}
          >
            <PlanetIcon
              planet={p.id}
              size={18}
              fallback={
                <span
                  style={{
                    fontFamily: displayGlyph.length > 1 ? "var(--font-mono), sans-serif" : "ywastrochart, sans-serif",
                    fontSize: displayGlyph.length > 1 ? "14px" : "18px",
                    fontWeight: displayGlyph.length > 1 ? "700" : "normal",
                  }}
                >
                  {displayGlyph}
                </span>
              }
            />
          </span>
          <span className="popover-title">
            {p.zh} <small className="popover-latin">({p.id})</small>
          </span>
        </div>
        {p.motionState === "retrograde" ? (
          <span className="popover-retro"><MotionIcon motion="retrograde" size={12} /> 逆行</span>
        ) : p.motionState === "direct" ? (
          <span className="popover-direct">顺行</span>
        ) : p.motionState === "stationary" ? (
          <span><MotionIcon motion="stationary" size={12} /> 留驻</span>
        ) : (
          <span>运行状态未提供</span>
        )}
      </div>
      <div className="popover-body">
        <div className="popover-kv">
          <span className="kv-label">落座</span>
          <span className="kv-val inline-flex items-center gap-1" style={{ color: p.signColor }}>
            <ZodiacIcon sign={p.sign || p.signZh} size={13} />
            <span>{formatSignDms(p.lon)}</span>
          </span>
        </div>
        <div className="popover-kv">
          <span className="kv-label">宫位</span>
          <span className="kv-val">{houseLabel}</span>
        </div>
        <div className="popover-kv">
          <span className="kv-label">黄经</span>
          <span className="kv-val mono">{p.lon.toFixed(4)}°</span>
        </div>
        {Boolean(p.rulership) && (
          <div className="popover-kv">
            <span className="kv-label">尊贵</span>
            <span className="kv-val dignity">{formatRulership(p.rulership)}</span>
          </div>
        )}
        {pAspects.length > 0 && (
          <div className="popover-aspects">
            <span className="kv-label">核心相位</span>
            <div className="popover-aspect-chips">
              {pAspects.slice(0, 4).map((asp, idx) => {
                const other = asp.p1.id === p.id ? asp.p2 : asp.p1;
                return (
                  <span
                    key={idx}
                    className="popover-asp-chip"
                    style={{ borderColor: asp.color }}
                  >
                    <span style={{ color: asp.color, marginRight: 3, fontWeight: "bold" }}>
                      <AspectIcon aspect={asp.aspDeg} size={12} fallback={asp.sym} />
                    </span>
                    <span>{other.zh}</span>
                    <small style={{ marginLeft: 3, opacity: 0.8 }}>{asp.aspDeg}°</small>
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
