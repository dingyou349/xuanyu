import { Button as ShadcnButton } from "@/components/ui/button";
import { Minus, Plus, RotateCcw, Sparkles, X } from "lucide-react";
import React from "react";
import { ASP_COLORS, UNICODE_FALLBACK } from "./astroConstants";
import { astroBodyLabelZh } from "./astroMobileAspectModel";
import { AstrolabeAspectGlyph } from "./astroGlyphVectors";
import { AspectIcon } from "../../components/shared/AspectIcon";
import { CanvasFloatControls } from "../../components/workbench/CanvasFloatControls";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import type { SelectedAspectDetail } from "./AstrolabeWheelSvg";
import type { AspectLineItem } from "./astroWheelMath";
import type { AstrolabePalette } from "./astroWheelPalettes";
import type { AstroWheelPlanet } from "./astroTypes";
import type { usePanZoomViewport } from "../../hooks/usePanZoomViewport";

const ASPECT_ZH_MAP: Record<number, string> = {
  0: "合相",
  45: "半刑",
  60: "六合",
  90: "刑相",
  120: "拱相",
  180: "冲相",
};

export function AstroWheelPanZoomFrame({
  panZoom,
  isPhoneWheel,
  zoomHudMode,
  onQuickAsk,
  children,
}: {
  panZoom: ReturnType<typeof usePanZoomViewport>;
  isPhoneWheel: boolean;
  zoomHudMode: "always" | "zoomed-only";
  onQuickAsk?: () => void;
  children: React.ReactNode;
}) {
  const zoomPercent = Math.round((panZoom.scale || 1) * 100);
  return (
    <div
      className="astro-wheel-pan-zoom xy-pan-zoom-stage"
      ref={panZoom.viewportRef}
      role="group"
      aria-label="星盘缩放与拖动"
      aria-description="加减键缩放，方向键移动，数字 0 还原；手机支持双指捏合与双击缩放"
      tabIndex={0}
      {...panZoom.viewportEvents}
    >
      <div className="astro-wheel-pan-zoom-content xy-pan-zoom-content" ref={panZoom.contentRef}>
        {children}
      </div>
      {isPhoneWheel ? (
        <CanvasFloatControls
          zoomed={panZoom.zoomed}
          scale={panZoom.scale}
          onResetZoom={() => panZoom.resetView(true)}
          onQuickAsk={onQuickAsk}
          ariaLabel="星盘画布控制"
        />
      ) : zoomHudMode === "always" || panZoom.zoomed ? (
        <div
          className="wheel-zoom-hud"
          data-canvas-float-controls=""
          data-zoomed={panZoom.zoomed ? "true" : undefined}
          role="group"
          aria-label="星盘缩放读数"
        >
          <ShadcnButton
            variant="ghost"
            size="icon-xs"
            type="button"
            className="wheel-zoom-hud-btn"
            aria-label="缩小星盘"
            title="缩小星盘（-）"
            disabled={panZoom.scale <= 1.005}
            onClick={() => panZoom.zoomAt(1 / 1.25, undefined, { animate: true })}
          >
            <Minus size={12} aria-hidden="true" />
          </ShadcnButton>
          <span className="wheel-zoom-hud-readout xy-telemetry-num" aria-live="off">
            {zoomPercent}%
          </span>
          <ShadcnButton
            variant="ghost"
            size="icon-xs"
            type="button"
            className="wheel-zoom-hud-btn"
            aria-label="放大星盘视角"
            title="放大星盘（+）"
            disabled={panZoom.scale >= 3.95}
            onClick={() => panZoom.zoomAt(1.25, undefined, { animate: true })}
          >
            <Plus size={12} aria-hidden="true" />
          </ShadcnButton>
          {panZoom.zoomed && (
            <ShadcnButton
              variant="ghost"
              size="xs"
              type="button"
              className="wheel-zoom-hud-reset"
              aria-label="回正星盘缩放"
              title="还原 100% 居中（数字 0）"
              onClick={() => panZoom.resetView(true)}
            >
              <RotateCcw size={11} aria-hidden="true" />
              <span>回正</span>
            </ShadcnButton>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function AstroWheelMobileHudCorners({
  hudHouseLabel,
  hudZodiacLabel,
  hasRealSect,
  isDiurnal,
  sectTitle,
  toggleSect,
  hudDayer,
  hudTimer,
  showMobileMatrix,
  onOpenMatrix,
}: {
  hudHouseLabel: string | null;
  hudZodiacLabel: string | null;
  hasRealSect: boolean;
  isDiurnal: boolean;
  sectTitle: string;
  toggleSect: () => void;
  hudDayer: string | null;
  hudTimer: string | null;
  showMobileMatrix: boolean;
  onOpenMatrix: () => void;
}) {
  return (
    <>
      {(hudHouseLabel || hudZodiacLabel) && (
        <div className="astro-mobile-hud-corner astro-mobile-hud-tl" aria-label="盘面口径">
          {hudHouseLabel && <strong>{hudHouseLabel}</strong>}
          {hudZodiacLabel && <span>{hudZodiacLabel}</span>}
        </div>
      )}
      {(hasRealSect || hudDayer || hudTimer) && (
        <div className="astro-mobile-hud-corner astro-mobile-hud-tr" aria-label="昼夜与主星">
          {hasRealSect && (
            <button type="button" className="astro-mobile-hud-sect-btn" aria-label={sectTitle} onClick={toggleSect}>
              {isDiurnal ? "日生盘" : "夜生盘"}
            </button>
          )}
          {hudDayer && <span className="astro-mobile-hud-star">日主：{astroBodyLabelZh(hudDayer)}</span>}
          {hudTimer && <span className="astro-mobile-hud-star">时主：{astroBodyLabelZh(hudTimer)}</span>}
        </div>
      )}
      <div className="astro-mobile-hud-corner astro-mobile-hud-bl">
        <button
          type="button"
          className="astro-mobile-matrix-toggle"
          aria-label="主要相位矩阵"
          aria-pressed={showMobileMatrix}
          title="切换至下三角主要相位矩阵"
          onClick={onOpenMatrix}
        >
          <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true">
            <path d="M4 5h5v5H4zM4 10h5v5H4zM9 10h5v5H9zM4 15h5v5H4zM9 15h5v5H9zM14 15h5v5h-5z" />
          </svg>
        </button>
      </div>
    </>
  );
}

export function AstroWheelTelemetryHud({
  focusedPlanet,
  focusedAspects,
  pinnedHudId,
  effectiveShowAspects,
  natalPresentation,
  onMouseEnter,
  onMouseLeave,
  onUnpin,
  onDismiss,
}: {
  focusedPlanet: AstroWheelPlanet;
  focusedAspects: readonly AspectLineItem[];
  pinnedHudId: string | null;
  effectiveShowAspects: boolean;
  natalPresentation: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onUnpin: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      className={`wheel-telemetry-hud${pinnedHudId ? " is-pinned" : ""}`}
      data-wheel-telemetry-hud="single"
      data-hud-pinned={pinnedHudId ? "true" : undefined}
      role={pinnedHudId ? "dialog" : "status"}
      aria-label="星曜遥测读数"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div className="wheel-telemetry-head">
        <span className="wheel-telemetry-glyph" style={{ color: focusedPlanet.signColor }} aria-hidden="true">
          {UNICODE_FALLBACK.planets[focusedPlanet.id] || focusedPlanet.glyph}
        </span>
        <span className="wheel-telemetry-name">{focusedPlanet.zh}</span>
        <span className="wheel-telemetry-coord xy-telemetry-num">
          {focusedPlanet.signZh || focusedPlanet.sign} {String(focusedPlanet.deg).padStart(2, "0")}°
          {String(focusedPlanet.min).padStart(2, "0")}′
        </span>
        {focusedPlanet.house != null && (
          <span className="wheel-telemetry-house xy-telemetry-num">{focusedPlanet.house}宫</span>
        )}
        {focusedPlanet.isRetrograde && <span className="xy-seal-badge wheel-telemetry-retro">℞ 逆行</span>}
        <button
          type="button"
          className="xy-ask-phenomenon-btn"
          title="将当前星曜与相位坐标注入问策"
          onClick={() => {
            const coord = `${focusedPlanet.signZh || focusedPlanet.sign} ${String(focusedPlanet.deg).padStart(2, "0")}°${String(focusedPlanet.min).padStart(2, "0")}′`;
            const houseText = focusedPlanet.house != null ? `落第${focusedPlanet.house}宫` : "";
            const retroText = focusedPlanet.isRetrograde ? "（逆行）" : "";
            const aspText = focusedAspects
              .slice(0, 4)
              .map((a) => `${a.sym}${(a.p1.id === focusedPlanet.id ? a.p2 : a.p1).zh}`)
              .join("、");
            dispatchOracleAsk({
              label: `${focusedPlanet.zh} · ${coord}${houseText ? ` · ${focusedPlanet.house}宫` : ""}`,
              prompt: `请深度解读星盘中的「${focusedPlanet.zh}${retroText}」：落于${coord}${houseText}${aspText ? `，关键相位：${aspText}` : ""}。它在性格底色、事业格局与现实境遇上意味着什么？`,
              technique: "astrology",
              anchor: focusedPlanet.zh,
            });
            onUnpin();
          }}
        >
          ✦ 追问
        </button>
        {pinnedHudId && (
          <button type="button" className="wheel-telemetry-close-btn" aria-label="关闭星曜遥测" onClick={onDismiss}>
            <X size={13} aria-hidden="true" />
          </button>
        )}
      </div>
      {effectiveShowAspects && focusedAspects.length > 0 && (
        <div className="wheel-telemetry-aspects">
          {focusedAspects.slice(0, 4).map((asp, idx) => {
            const partner = asp.p1.id === focusedPlanet.id ? asp.p2 : asp.p1;
            const aspectColor = natalPresentation ? `var(--xy-natal-aspect-${asp.aspDeg}, ${asp.color})` : asp.color;
            return (
              <span
                key={`${partner.id}-${asp.aspDeg}-${idx}`}
                className="wheel-telemetry-asp-chip xy-telemetry-num"
                style={{ borderColor: aspectColor }}
              >
                <em style={{ color: aspectColor }}>{asp.sym}</em>
                <span>{partner.zh}</span>
                <small>{asp.aspDeg}°</small>
              </span>
            );
          })}
          {focusedAspects.length > 4 && (
            <span className="wheel-telemetry-asp-more xy-telemetry-num">+{focusedAspects.length - 4}</span>
          )}
        </div>
      )}
    </div>
  );
}

export function AstroWheelSingleAspectBar({
  selectedAspect,
  onClose,
}: {
  selectedAspect: SelectedAspectDetail;
  onClose: () => void;
}) {
  return (
    <div className="wheel-single-aspect-bar" role="status" aria-label="当前聚焦相位">
      <div className="wheel-single-aspect-copy">
        <span
          className="wheel-single-aspect-badge"
          style={{ color: selectedAspect.color, borderColor: selectedAspect.color }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <AstrolabeAspectGlyph
              degree={selectedAspect.aspDeg}
              x={12}
              y={12}
              size={18}
              color={selectedAspect.color}
              strokeWidth={2.2}
            />
          </svg>
          <span>{ASPECT_ZH_MAP[selectedAspect.aspDeg] || `${selectedAspect.aspDeg}°`}</span>
        </span>
        <strong>
          {selectedAspect.p1Zh} — {selectedAspect.p2Zh}
        </strong>
        {typeof selectedAspect.orb === "number" && (
          <span className="wheel-single-aspect-orb xy-telemetry-num">
            误差 {selectedAspect.orb.toFixed(2)}°
          </span>
        )}
      </div>
      <div className="wheel-single-aspect-actions">
        <ShadcnButton
          type="button"
          size="xs"
          variant="secondary"
          onClick={() => {
            const aspName = ASPECT_ZH_MAP[selectedAspect.aspDeg] || `${selectedAspect.aspDeg}°`;
            const orbStr =
              typeof selectedAspect.orb === "number" ? `（容许度 ${selectedAspect.orb.toFixed(2)}°）` : "";
            dispatchOracleAsk({
              label: `${selectedAspect.p1Zh} ${aspName} ${selectedAspect.p2Zh}`,
              prompt: `请用通俗清晰且专业的方式解读本命盘中的「${selectedAspect.p1Zh}${aspName}${selectedAspect.p2Zh}」相位${orbStr}：它在性格特质、天赋优势与日常人际/情感上会如何体现？`,
              technique: "astrology",
              anchor: `${selectedAspect.p1Zh}${aspName}${selectedAspect.p2Zh}`,
            });
          }}
        >
          <Sparkles size={12} aria-hidden="true" />
          <span>问此相位</span>
        </ShadcnButton>
        <ShadcnButton type="button" size="icon-xs" variant="ghost" aria-label="关闭聚焦相位" onClick={onClose}>
          <X size={13} aria-hidden="true" />
        </ShadcnButton>
      </div>
    </div>
  );
}

export function AstroWheelAspectLegend({
  natalLegend,
  effectiveShowAspects,
  useAstrolabeRenderer,
  astrolabePalette,
  activeAspectFilter,
  onToggleFilter,
}: {
  natalLegend: ReadonlyArray<{ id: string; degree: number; name: string; glyph?: string }> | null;
  effectiveShowAspects: boolean;
  useAstrolabeRenderer: boolean;
  astrolabePalette: AstrolabePalette;
  activeAspectFilter: number | null;
  onToggleFilter: (degree: number) => void;
}) {
  if (natalLegend) {
    if (!effectiveShowAspects || natalLegend.length === 0) return null;
    return (
      <div className="wheel-aspect-legend" aria-label="盘面相位图例">
        {natalLegend.map(({ id, degree, name }) => {
          const isFiltered = activeAspectFilter === degree;
          const color = useAstrolabeRenderer
            ? astrolabePalette.aspects[degree] || ASP_COLORS[degree]
            : `var(--xy-natal-aspect-${degree}, ${ASP_COLORS[degree] ?? "#d7a94f"})`;
          return useAstrolabeRenderer ? (
            <button
              type="button"
              key={id}
              className={`legend-item legend-item-btn${isFiltered ? " is-active" : ""}`}
              aria-pressed={isFiltered}
              title={isFiltered ? "点击显示全部相位" : `仅高亮显示${name} (${degree}°)`}
              onClick={() => onToggleFilter(degree)}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true">
                <AstrolabeAspectGlyph degree={degree} x={12} y={12} size={18} color={color} strokeWidth={2.2} />
              </svg>
              <span>
                {name} {degree}°
              </span>
            </button>
          ) : (
            <span className="legend-item" key={id}>
              <AspectIcon aspect={degree} size={13} style={{ color }} />
              {name} {degree}°
            </span>
          );
        })}
      </div>
    );
  }

  return (
    <div className="wheel-aspect-legend">
      {(
        [
          [120, "拱 120°"],
          [60, "六合 60°"],
          [90, "刑 90°"],
          [180, "冲 180°"],
          [0, "合 0°"],
        ] as const
      ).map(([deg, label]) => (
        <span key={deg} className="legend-item">
          <i className="legend-dot" style={{ background: `var(--xy-chart-aspect-${deg})` }} />
          <AspectIcon aspect={deg} size={13} /> {label}
        </span>
      ))}
    </div>
  );
}
