import { useMediaQuery } from "../../hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "../../design/breakpoints";
/** Older environments retain the expanded domain controls. */
export function useMinWidth(query: string, fallback = true): boolean { return useMediaQuery(query, fallback); }
export const LIUREN_WIDE_QUERY = RESPONSIVE_QUERIES.liurenWide;
