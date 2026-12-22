import { menuById } from "../design/workbench";
import { warmTechniqueOnPointerIntent } from "../techniquePrewarm";
import { preloadResultWorkspace, resultPanelWorkspace } from "../resultWorkspaceLoaders";
import { stripAppBasepath } from "./appRoute";
import { getQuickAccessTechniques } from "./recentTechniques";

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
      prefetchOnce("result-panel", () => resultPanelWorkspace.preload());
      return;
    case "lidian":
      prefetchOnce("lidian", () => import("../pages/lidian/LidianRootShell"));
      return;
    case "xuanshi":
      prefetchOnce("xuanshi", () => import("../xuanshi/XuanShiView"));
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

export function prefetchTechniqueWorkspace(kind?: string, variant?: string, menuId?: string): void {
  if (!isFastConnection()) return;
  prefetchRouteChunk("chart");
  if (menuId === "direction") {
    prefetchOnce("astro-direct-board", () => import("../direction/AstroDirectBoard"));
  }
  if (kind) {
    preloadResultWorkspace(kind, variant);
    warmTechniqueOnPointerIntent(kind);
    if (kind === "bazi") {
      prefetchOnce("bazi-enrich", () => import("../platform/bazi/baziChartEnrich"));
    }
  }
}

export function prefetchQuickAccessWorkspaces(limit = 4): void {
  if (!isFastConnection()) return;
  prefetchRouteChunk("chart");
  for (const item of getQuickAccessTechniques(limit)) {
    const menu = menuById(item.menuId);
    const tab = item.subtabId ? menu?.subtabs?.find((sub) => sub.id === item.subtabId) : menu?.subtabs?.[0];
    const targetKind = tab?.kind ?? menu?.kind ?? "";
    const targetVariant = tab?.variant ?? (targetKind === "zeri" ? tab?.id : undefined);
    prefetchTechniqueWorkspace(targetKind, targetVariant, item.menuId);
  }
}

/**
 * 首屏稳定空闲后，在非省流/非慢速网络下静默预热最高频下一跳（排盘中心与常用技法），
 * 保持冷启动零冗余流量、同时让用户点击“排盘”与进入技法工作台时几乎零等待。
 */
export function scheduleIdleRoutePrefetch(): void {
  if (!isFastConnection()) return;
  const localPath = stripAppBasepath(window.location.pathname).replace(/^\/+/, "");
  if (!localPath || localPath === "home" || localPath === "index.html") {
    prefetchRouteChunk("techniques");
    prefetchRouteChunk("chart");
  } else if (localPath === "techniques") {
    prefetchQuickAccessWorkspaces(4);
  }
}
