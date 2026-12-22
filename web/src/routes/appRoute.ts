import { quantifiedViewFor, TECHNIQUE_MENU, type QuantifiedView } from "../design/techniqueMenu";
import { resolveRouterBasepath } from "../platform/appBaseUrl";

export type RouteMode = "natal" | "direction";

export type AppPageId =
  | "home"
  | "techniques"
  | "chart"
  | "ai"
  | "community"
  | "lidian"
  | "dianji"
  | "xuanshi"
  | "profile"
  | "member"
  | "payment-return";

export type LidianKnowledgeSubtab = "astrodata" | "planetarium" | "verify";
export const LIDIAN_KNOWLEDGE_SUBTABS = new Set<string>(["astrodata", "planetarium", "verify"]);

export type XuanShiSubtab =
  | "overview"
  | "events"
  | "celestial"
  | "micro"
  | "figures"
  | "map"
  | "persons"
  | "stories"
  | "timeline"
  | "encyclopedia"
  | "search"
  | "desk";
export const XUANSHI_SUBTABS = new Set<string>([
  "overview",
  "events",
  "celestial",
  "micro",
  "figures",
  "map",
  "persons",
  "stories",
  "timeline",
  "encyclopedia",
  "search",
  "desk",
]);

export type ProfileTab = "profiles" | "charts" | "journal" | "settings" | "sages";
export const PROFILE_TABS = new Set<string>(["profiles", "charts", "journal", "settings", "sages"]);

export interface Route {
  page: AppPageId;
  step: "input" | "result";
  /** Chart workbench mode; `direction` identifies the 星运 board. */
  mode?: RouteMode;
  /** Main-menu id (e.g. `auxchart`). */
  menu?: string;
  /** Active sub-tab inside a menu, `/lidian/$subtab`, or `/xuanshi/$subtab`. */
  subtab?: string;
  /** Target view inside 量化盘. */
  view?: QuantifiedView;
  /** Active tab on `/profile?tab=...`. */
  tab?: ProfileTab;
  /** Date carried from 观象 to the matching workbench in browser history. */
  referenceDate?: string;
  /** Selected engine on the input form; retained in this history entry. */
  inputKind?: string;
  viewId?: string;
  localId?: string;
  communityPostId?: string;
  inviteCode?: string;
  modal?: "save" | "auth";
  save?: boolean;
}

const MENU_IDS = new Set<string>(TECHNIQUE_MENU.map((item) => item.id));

export type BottomTab = "home" | "technique" | "ai" | "lidian" | "profile";

export const APP_PAGES = new Set<string>([
  "home",
  "techniques",
  "chart",
  "ai",
  "community",
  "lidian",
  "dianji",
  "xuanshi",
  "profile",
  "member",
  "payment-return",
]);

function chartModeFor(menu?: string): RouteMode | undefined {
  return menu === "direction" ? "direction" : undefined;
}

/** Strips the configured basepath (`/app` or `/`) and returns a canonical leading-slash pathname. */
export function stripAppBasepath(pathname: string): string {
  const clean = pathname.split(/[?#]/, 1)[0] || "/";
  const base = resolveRouterBasepath(clean);
  if (base !== "/" && (clean === base || clean.startsWith(`${base}/`))) {
    const rest = clean.slice(base.length);
    return rest.startsWith("/") ? rest : `/${rest}`;
  }
  return clean.startsWith("/") ? clean : `/${clean}`;
}

/** Prepends the configured basepath (`/app` or `/`) when writing directly to `window.history` or external links. */
export function withAppBasepath(routerHref: string): string {
  const normalized = routerHref.startsWith("/") ? routerHref : `/${routerHref}`;
  const base = resolveRouterBasepath(
    typeof window !== "undefined" ? window.location.pathname : "/",
  );
  if (base === "/") return normalized;
  if (normalized === base || normalized.startsWith(`${base}/`) || normalized.startsWith(`${base}?`)) {
    return normalized;
  }
  return `${base}${normalized}`;
}

/** Parses a clean Browser History pathname + search into a canonical `Route`. Unknown paths resolve to `/home`. */
export function parseRouteFromLocation(pathname = "/", search = ""): Route {
  const localPath = stripAppBasepath(pathname);
  const parts = localPath.split("/").filter(Boolean);
  if (parts.length === 0 || parts[0] === "index.html") {
    return { page: "home", step: "input" };
  }

  const head = parts[0];

  if (head === "chart") {
    if (parts[1] === "direction") {
      return { page: "chart", step: "input", mode: "direction", menu: "direction" };
    }
    if (parts[1] === "local" && parts[2]) {
      return { page: "chart", step: "result", localId: decodeURIComponent(parts[2]) };
    }
    if (parts[1] === "input" || parts[1] === "result") {
      const menu = parts[2] && MENU_IDS.has(parts[2]) ? parts[2] : undefined;
      const subtab = menu && parts[3] ? parts[3] : undefined;
      const view = quantifiedViewFor(menu, subtab, parts[4]);
      return {
        page: "chart",
        step: parts[1],
        ...(menu ? { menu } : {}),
        ...(subtab ? { subtab } : {}),
        ...(view ? { view } : {}),
        ...(chartModeFor(menu) ? { mode: "direction" } : {}),
      };
    }
    return { page: "chart", step: "input" };
  }

  if (head === "lidian") {
    const subtab = parts[1] || undefined;
    return { page: "lidian", step: "input", ...(subtab ? { subtab } : {}) };
  }

  if (head === "dianji") {
    return { page: "dianji", step: "input" };
  }

  if (head === "xuanshi") {
    const rawSub = parts[1];
    const subtab = rawSub && XUANSHI_SUBTABS.has(rawSub) ? rawSub : undefined;
    return { page: "xuanshi", step: "input", ...(subtab ? { subtab } : {}) };
  }

  if (head === "community") {
    if (parts[1] === "post" && parts[2]) {
      return { page: "community", step: "input", communityPostId: decodeURIComponent(parts[2]) };
    }
    if (parts[1] === "invite" && parts[2]) {
      return { page: "community", step: "input", inviteCode: decodeURIComponent(parts[2]) };
    }
    return { page: "community", step: "input" };
  }

  if (head === "profile") {
    const params = new URLSearchParams(search);
    const rawTab = params.get("tab") ?? undefined;
    const tab = rawTab && PROFILE_TABS.has(rawTab) ? (rawTab as ProfileTab) : undefined;
    return { page: "profile", step: "input", ...(tab ? { tab } : {}) };
  }

  if (!APP_PAGES.has(head)) {
    return { page: "home", step: "input" };
  }
  return { page: head as AppPageId, step: "input" };
}

/** Converts a `Route` into a basepath-relative TanStack Router href (`/home`, `/profile?tab=charts`, ...). */
export function routeToRouterPath(route: Route): string {
  if (route.page === "home") return "/home";
  if (route.page === "chart") {
    if (route.localId) return `/chart/local/${encodeURIComponent(route.localId)}`;
    if (route.mode === "direction" || route.menu === "direction") return "/chart/direction";
    const menu = route.menu ? `/${route.menu}` : "";
    const subtab = route.menu && route.subtab ? `/${route.subtab}` : "";
    const view = quantifiedViewFor(route.menu, route.subtab, route.view);
    return `/chart/${route.step}${menu}${subtab}${view ? `/${view}` : ""}`;
  }
  if (route.page === "lidian") {
    return route.subtab ? `/lidian/${route.subtab}` : "/lidian";
  }
  if (route.page === "dianji") {
    return "/dianji";
  }
  if (route.page === "xuanshi") {
    return route.subtab && route.subtab !== "overview" ? `/xuanshi/${route.subtab}` : "/xuanshi";
  }
  if (route.page === "community") {
    if (route.communityPostId) return `/community/post/${encodeURIComponent(route.communityPostId)}`;
    if (route.inviteCode) return `/community/invite/${encodeURIComponent(route.inviteCode)}`;
    return "/community";
  }
  if (route.page === "profile") {
    return route.tab && route.tab !== "profiles" ? `/profile?tab=${encodeURIComponent(route.tab)}` : "/profile";
  }
  return `/${route.page}`;
}

/** Reads the current browser pathname + search as a canonical `Route`. */
export function readRouteFromWindow(): Route {
  if (typeof window === "undefined") return { page: "home", step: "input" };
  return parseRouteFromLocation(window.location.pathname, window.location.search);
}

/** Reads the initial route on app boot, reusing private identifiers in `history.state.xuanyu` when the path matches. */
export function readInitialRoute(): Route {
  const fallback = readRouteFromWindow();
  if (typeof window === "undefined") return fallback;
  try {
    const saved = window.history.state?.xuanyu as Route | undefined;
    const currentHref = `${stripAppBasepath(window.location.pathname)}${window.location.search}`;
    if (
      saved &&
      APP_PAGES.has(saved.page) &&
      (saved.step === "input" || saved.step === "result") &&
      routeToRouterPath(saved) === currentHref
    ) {
      return { ...saved, modal: undefined, save: undefined };
    }
  } catch {
    /* use the URL pathname */
  }
  return fallback;
}

/** Returns whether a route should be treated as a secondary push-stack page (`/chart`, `/lidian/astrodata|planetarium|verify`, `/member`, `/payment-return`). */
export function isPushStackRoute(route: Pick<Route, "page" | "step" | "subtab">): boolean {
  if (route.page === "chart") return true;
  if (route.page === "lidian" && route.subtab && LIDIAN_KNOWLEDGE_SUBTABS.has(route.subtab)) return true;
  if (route.page === "member" || route.page === "payment-return") return true;
  return false;
}

/** Returns whether a route is the embedded planetarium view under `/lidian/planetarium`. */
export function isPlanetariumRoute(route: Pick<Route, "page" | "subtab">): boolean {
  return route.page === "lidian" && route.subtab === "planetarium";
}

export function bottomTabForPage(page: string): BottomTab {
  switch (page) {
    case "home":
      return "home";
    case "chart":
    case "techniques":
      return "technique";
    case "ai":
      return "ai";
    case "lidian":
    case "dianji":
    case "xuanshi":
      return "lidian";
    case "profile":
    case "member":
    case "payment-return":
    default:
      return "profile";
  }
}

export function normalizeXuanShiSubtab(raw?: string): XuanShiSubtab {
  if (raw && XUANSHI_SUBTABS.has(raw)) return raw as XuanShiSubtab;
  return "overview";
}

export const ASTRO_HOUSE_SYSTEMS = [
  { value: 0, label: "0 · 整宫制 (Whole Sign · 希腊古典主流)" },
  { value: 1, label: "1 · 阿尔卡比特制 (Alcabitus · 中世纪阿拉伯)" },
  { value: 2, label: "2 · 芮氏制 (Regiomontanus · 卜卦主流)" },
  { value: 3, label: "3 · 普拉西德制 (Placidus · 现代最常用)" },
  { value: 4, label: "4 · 科赫制 (Koch · 现代精确时)" },
  { value: 5, label: "5 · 费罗等宫制 (Vehlow Equal)" },
  { value: 6, label: "6 · 顶心制 (Polich Page / Topocentric)" },
  { value: 7, label: "7 · 斯里帕蒂制 (Sripati · 吠陀分宫)" },
  { value: 8, label: "8 · 天顶中点等宫制 (Equal MC Middle)" },
  { value: 9, label: "9 · 波菲利制 (Porphyry · 希腊古典象限)" },
  { value: 10, label: "10 · 坎帕努斯制 (Campanus · 地平空间分宫)" },
  { value: 11, label: "11 · 上升等宫制 (Equal · 上升起每宫30度)" },
  { value: 12, label: "12 · 天顶等宫制 (Equal MC · 天顶起算)" },
];

export const ASTRO_RELATED_KINDS = new Set([
  "astrology",
  "analysis",
  "harmonic",
  "draconic",
  "relocation",
  "secondary",
  "synastry",
  "composite",
  "profection",
  "solararc",
  "solarreturn",
  "lunarreturn",
  "planetaryarc",
  "zodiacalrelease",
  "india",
  "germany",
]);
