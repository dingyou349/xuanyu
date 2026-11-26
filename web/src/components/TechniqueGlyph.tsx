import type { FC, SVGProps } from "react";
import {
  ThemeType,
  TechniqueThemedStyle,
  getTechniqueThemedStyle,
  getTechniqueIconGradient,
} from "./glyph/techniqueThemes";
import { renderGlyphSvg } from "./glyph/GlyphSvgElements";

export type { ThemeType, TechniqueThemedStyle };
export { getTechniqueThemedStyle, getTechniqueIconGradient };

export interface TechniqueGlyphProps extends SVGProps<SVGSVGElement> {
  kind: string;
  theme?: ThemeType | string;
  size?: number | string;
  className?: string;
}

/**
 * 技法入口图形组件
 * ------------------------------------------------------------------
 * 27 个技法入口与全部子页技法，共用一枚 24 × 24 的线描符号：
 * 描边 1.5px、圆头圆角、无填充、单色（继承 currentColor），
 * 图形语义取自该技法自身的盘式——星盘、式盘、爻画、策柱、历象，
 * 而不是通用小图标。舞台层（底色、描边、圆角）不在本组件内，
 * 由 techniqueThemes 给出、由调用方容器渲染。
 */
export const TechniqueGlyph: FC<TechniqueGlyphProps> = ({
  kind,
  theme = "ink",
  size = 22,
  className = "",
  style,
  ...props
}) => {
  const themed = getTechniqueThemedStyle(kind, theme);
  const color = (style?.color as string) || themed.color;

  const baseSvgProps = {
    viewBox: "0 0 24 24",
    width: size,
    height: size,
    fill: "none",
    stroke: color,
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: `technique-vector-glyph glyph-${kind} ${className}`,
    style: { ...style, color },
    "aria-hidden": true,
    ...props,
  };

  return renderGlyphSvg(kind, baseSvgProps);
};
