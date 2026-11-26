import { useMediaQuery } from "../hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "../design/breakpoints";
export const DESKTOP_QUERY = RESPONSIVE_QUERIES.shellDesktop;
/** Keep one rendered navigation and the resize/orientation fallback. */
export function useDesktopLayout(): boolean { return useMediaQuery(DESKTOP_QUERY, false); }
