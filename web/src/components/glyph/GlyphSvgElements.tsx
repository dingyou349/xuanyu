import React from "react";
import { renderDestinyGlyphBody } from "./glyphElementsDestiny";
import { renderDivinationGlyphBody } from "./glyphElementsDivination";
import { renderCosmosGlyphBody, renderDefaultGlyphBody } from "./glyphElementsCosmos";

/**
 * 技法入口图形（TechniqueGlyph 的图形层）
 * ------------------------------------------------------------------
 * 与 design/icons.tsx 共用同一套线描语法：
 *   · 24 × 24 网格，图形收在 3–21 安全区，视线重心在中宫
 *   · 只用 1.5px 描边、圆头圆角、无填充块、无多色
 *     （颜色一律由外层 svg 的 currentColor 决定）
 *   · 骨架取直线、正圆弧、45° 对角线与等分刻度；
 *     虚线圈只作「内盘 / 刻度」的次级层次，不改线重
 *
 * 每组图形都保留一个可读的「盘」意象：
 *   命理推运 = 天球与周期，三式易卜 = 式盘与爻画，
 *   术数命法 = 策与柱，时空历象 = 历与天象。
 * 未收录的 kind 落到 default 的八角星印，保证任何入口都有图形。
 */

export function renderGlyphSvg(
  kind: string,
  baseSvgProps: React.SVGProps<SVGSVGElement>,
): React.ReactElement {
  const body =
    renderDestinyGlyphBody(kind) ??
    renderDivinationGlyphBody(kind) ??
    renderCosmosGlyphBody(kind) ??
    renderDefaultGlyphBody();

  return <svg {...baseSvgProps}>{body}</svg>;
}
