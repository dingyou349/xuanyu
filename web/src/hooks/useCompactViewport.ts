import { useMediaQuery } from "./useMediaQuery";
import { RESPONSIVE_QUERIES } from "../design/breakpoints";

const COMPACT_VIEWPORT_QUERY = RESPONSIVE_QUERIES.shellCompact;

export function useCompactViewport(query: string = COMPACT_VIEWPORT_QUERY): boolean {
  return useMediaQuery(query, false);
}
