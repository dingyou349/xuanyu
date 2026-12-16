import { FOUR_SYMBOL_MAP, SOLAR_TERM_MAP, WUXING_GLYPH_MAP } from "../../../shared/design/easternGlyphs";
import { PLANET_GLYPH_MAP } from "../../../shared/design/planetGlyphs";

/**
 * Zero-dependency SSR-safe inline vector glyph for the official site,
 * reusing the exact same Single Source of Truth paths from shared/design/.
 */
export function SiteGroupGlyph({
  group,
  size = 13,
}: {
  group: string;
  size?: number;
}) {
  const paths =
    group === "命"
      ? PLANET_GLYPH_MAP.Sun.paths
      : group === "卜"
        ? FOUR_SYMBOL_MAP.azure_dragon.paths
        : group === "工具"
          ? SOLAR_TERM_MAP.chunfen.paths
          : WUXING_GLYPH_MAP.metal.paths;

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      style={{ display: "inline-block", verticalAlign: "-0.16em", flexShrink: 0 }}
    >
      {paths.map((d, idx) => (
        <path key={idx} d={d} fillRule="evenodd" clipRule="evenodd" />
      ))}
    </svg>
  );
}
