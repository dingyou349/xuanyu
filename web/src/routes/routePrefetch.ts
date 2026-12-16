/**
 * One-shot intent prefetchers for lazy secondary routes and overlays.
 * Triggered on pointer hover / keyboard focus (and gently during idle on fast
 * networks) so cold boot stays minimal while navigation opens instantaneously.
 */
const prefetched = new Set<string>();

function prefetchOnce(key: string, loader: () => Promise<unknown>): void {
  if (prefetched.has(key)) return;
  prefetched.add(key);
  void loader().catch(() => {
    prefetched.delete(key);
  });
}

export function prefetchRouteChunk(page: string): void {
  switch (page) {
    case "chart":
      prefetchOnce("chart-page", () => import("../pages/technique/TechniquePage"));
      prefetchOnce("chart-input", () => import("../pages/technique/TechniqueInput"));
      return;
    case "lidian":
      prefetchOnce("lidian", () => import("../pages/lidian/LidianRootShell"));
      return;
    case "profile":
    case "history":
      prefetchOnce("profile", () => import("../profile/ProfileCenter"));
      return;
    case "ai":
    case "home":
      prefetchOnce("ai", () => import("../AIPanel"));
      return;
    case "dianji":
      prefetchOnce("dianji", () => import("../dianji/DianJiWorkspace"));
      return;
    case "techniques":
      prefetchOnce("techniques", () => import("../pages/technique/WanxiangPage"));
      return;
    case "community":
      prefetchOnce("community", () => import("../pages/community/CommunityPage"));
      return;
    case "member":
      prefetchOnce("member", () => import("../Membership"));
      return;
    case "planetarium":
      prefetchOnce("planetarium", () => import("../pages/planetarium/PlanetariumPage"));
      return;
    default:
      return;
  }
}

export function prefetchCommandPalette(): void {
  prefetchOnce("command-palette", () => import("../shell/LingShuCommandPalette"));
}

export function prefetchTechniquePicker(): void {
  prefetchOnce("technique-picker", () => import("../pages/technique/TechniquePicker"));
}

export function prefetchSmallTools(): void {
  prefetchOnce("small-tools", () => import("../tools/SmallToolsDialog"));
}

export function prefetchHelpSheet(): void {
  prefetchOnce("help-sheet", () => import("../renderers/help/HelpSheet"));
}

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
}

function isFastConnection(): boolean {
  const conn = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  if (!conn) return true;
  if (conn.saveData) return false;
  return conn.effectiveType !== "slow-2g" && conn.effectiveType !== "2g";
}

/**
 * 首屏稳定空闲后，在非省流/非慢速网络下静默预热最高频下一跳（排盘中心），
 * 保持冷启动零冗余流量、同时让用户点击“排盘”时几乎零等待。
 */
export function scheduleIdleRoutePrefetch(): void {
  if (!isFastConnection()) return;
  const hash = window.location.hash.replace(/^#\/?/, "");
  if (!hash || hash === "home" || hash.startsWith("home?")) {
    prefetchRouteChunk("techniques");
  } else if (hash === "techniques" || hash.startsWith("techniques?")) {
    prefetchRouteChunk("chart");
  }
}
