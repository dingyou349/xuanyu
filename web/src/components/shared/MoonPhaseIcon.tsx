import type { CSSProperties } from "react";
import {
  computeMoonTerminator,
  moonPhaseFromElongation,
  resolveMoonPhase,
  type MoonPhaseId,
} from "../../../../shared/design/celestialGlyphs";
import "./celestial-icon.css";

export type MoonPhaseIconVariant = "glyph" | "medallion";

export interface MoonPhaseIconProps {
  /** 连续日月黄经差（0°–360°），优先于 phase 别名 */
  elongation?: number | null;
  /** 传统月相名 / 英文键 / Emoji 别名（如 "上弦"、"既望"、"full"、"🌗"） */
  phase?: MoonPhaseId | string | null;
  size?: number | string;
  variant?: MoonPhaseIconVariant;
  className?: string;
  style?: CSSProperties;
  label?: string;
  decorative?: boolean;
  title?: string;
}

/**
 * 全站统一高定天文月相矢量组件（HTML / UI 表面）。
 *
 * - 支持任意连续日月黄经差（0°–360°）精确球面明暗界线渲染；
 * - 默认 `glyph` 为紧凑月轮，可直接并排嵌入黄历日课、星象胶囊、时间轴；
 * - `medallion` 为制表刻度月相勋章（外圈细度环 + 四极刻度 + 球面月轮），适配月相推运主卡。
 */
export function MoonPhaseIcon({
  elongation,
  phase,
  size = "1em",
  variant = "glyph",
  className,
  style,
  label,
  decorative,
  title,
}: MoonPhaseIconProps) {
  let resolvedElong: number | null = null;
  let phaseSpec = null;

  if (typeof elongation === "number" && Number.isFinite(elongation)) {
    resolvedElong = ((elongation % 360) + 360) % 360;
    phaseSpec = moonPhaseFromElongation(resolvedElong);
  } else {
    const resolved = resolveMoonPhase(phase);
    if (resolved) {
      resolvedElong = resolved.elongation;
      phaseSpec = resolved.spec;
    }
  }

  if (resolvedElong === null || !phaseSpec) return null;

  const isMedallion = variant === "medallion";
  const moonRadius = isMedallion ? 7.6 : 9.3;
  const geom = computeMoonTerminator(resolvedElong, 12, 12, moonRadius);
  const isDecorative = decorative ?? !label;
  const computedSize = typeof size === "number" ? `${size}px` : size;
  const illumPct = Math.round(geom.illumination * 100);
  const ariaLabel = label ?? `${phaseSpec.nameZh}（照明 ${illumPct}%）`;

  const classes = [
    "xy-celestial-icon",
    "xy-celestial-icon--moon",
    `xy-celestial-icon--${variant}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <svg
      viewBox="0 0 24 24"
      width={computedSize}
      height={computedSize}
      fill="none"
      className={classes}
      style={style}
      role={isDecorative ? undefined : "img"}
      aria-label={isDecorative ? undefined : ariaLabel}
      aria-hidden={isDecorative ? "true" : undefined}
      focusable="false"
      data-moon-phase={phaseSpec.id}
      data-moon-elongation={geom.normalizedDeg.toFixed(1)}
      data-moon-illumination={String(illumPct)}
      data-moon-variant={variant}
    >
      {title ? <title>{title}</title> : null}

      {isMedallion ? (
        <g aria-hidden="true">
          <circle
            cx="12"
            cy="12"
            r="11.15"
            stroke="var(--xy-moon-rim)"
            strokeWidth="0.85"
          />
          <circle
            cx="12"
            cy="12"
            r="9.55"
            stroke="var(--xy-moon-rim)"
            strokeOpacity="0.45"
            strokeWidth="0.55"
            strokeDasharray="1.4 1.6"
          />
          {/* 制表四极刻度 */}
          <line x1="12" y1="0.85" x2="12" y2="2.55" stroke="var(--xy-moon-rim)" strokeWidth="0.9" />
          <line x1="12" y1="21.45" x2="12" y2="23.15" stroke="var(--xy-moon-rim)" strokeWidth="0.9" />
          <line x1="0.85" y1="12" x2="2.55" y2="12" stroke="var(--xy-moon-rim)" strokeWidth="0.9" />
          <line x1="21.45" y1="12" x2="23.15" y2="12" stroke="var(--xy-moon-rim)" strokeWidth="0.9" />
        </g>
      ) : null}

      {/* 暗面月盘底盘 */}
      <circle
        cx="12"
        cy="12"
        r={moonRadius}
        fill="var(--xy-moon-dark)"
      />

      {/* 球面投影亮面 */}
      {geom.isFull ? (
        <circle cx="12" cy="12" r={moonRadius} fill="var(--xy-moon-lit)" />
      ) : geom.litPath ? (
        <path d={geom.litPath} fill="var(--xy-moon-lit)" />
      ) : null}

      {/* 精雕月缘外轮廓环，确保新月与低对比月相在宣纸/银灰/松墨三套主题下清晰锐利 */}
      <circle
        cx="12"
        cy="12"
        r={moonRadius}
        fill="none"
        stroke="var(--xy-moon-rim)"
        strokeWidth={isMedallion ? 0.8 : 1.05}
      />
    </svg>
  );
}

export {
  type MoonPhaseId,
} from "../../../../shared/design/celestialGlyphs";
