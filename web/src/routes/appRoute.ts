import { quantifiedViewFor, TECHNIQUE_MENU, type QuantifiedView } from "../design/techniqueMenu";

export type RouteMode = "natal" | "direction";

export interface Route {
  page: string;
  step: "input" | "result";
  /** Chart workbench mode; `direction` maps the legacy `#direction` deep link. */
  mode?: RouteMode;
  /** Original main-menu id (30-menu navigation), e.g. `auxchart`. */
  menu?: string;
  /** Active sub-tab inside the menu, e.g. `hellenastro`. */
  subtab?: string;
  /** Target view inside 量化盘. */
  view?: QuantifiedView;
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

/** Bottom navigation tab ids. 历典 is the content root for the reference library. */
export type BottomTab = "home" | "technique" | "ai" | "lidian" | "profile";

export const APP_PAGES = new Set([
  "home",
  "chart",
  "community",
  "direction",
  "history",
  "ai",
  "member",
  "payment-return",
  "profile",
  "techniques",
  "lidian",
  "astrodata",
  "xuanshi",
  "dianji",
  "verify",
  "planetarium",
  "horary",
  "election",
  "mundane",
  "babylon",
]);

/**
 * 星运是独立顶层模块（参考端 `navigationPages` 的 `direction` 同位）。
 * 它和占星共用本命盘的引擎 kind（`astrology`）取基准盘，但模块身份由**菜单 id** 决定：
 * 只要落在 `direction` 菜单，就是星运板；占星菜单永远是本命占星。
 * 因此 mode 只看 menu，不再依赖「direction 菜单的 direction 子页」。
 */
function chartModeFor(menu?: string): RouteMode | undefined {
  return menu === "direction" ? "direction" : undefined;
}

export function readRoute(): Route {
  const hash = location.hash.replace(/^#/, "");
  if (!hash) {
    if (/\/payment-return\/?$/.test(location.pathname)) {
      return { page: "payment-return", step: "input" };
    }
    return { page: "home", step: "input" };
  }

  const parts = hash.split("/");
  const rawPage = parts[0] === "database" ? "astrodata" : parts[0];

  // Legacy standalone star-luck page now lives inside the chart workbench.
  if (rawPage === "direction") {
    return { page: "chart", step: "input", mode: "direction", menu: "direction" };
  }

  // Legacy history page is part of the profile area; keep the page id so the
  // archive tab can open directly, while the bottom bar still highlights 我的.
  if (rawPage === "history") {
    return { page: "history", step: "input" };
  }

  // The old standalone auxiliary panels now live inside the 辅盘 workbench.
  const legacyAux: Record<string, string> = {
    horary: "horary",
    election: "election",
    mundane: "mundane",
    babylon: "babylon",
  };
  if (legacyAux[rawPage]) {
    return {
      page: "chart",
      step: "input",
      menu: "auxchart",
      subtab: legacyAux[rawPage],
    };
  }

  if (rawPage === "chart") {
    if (parts[1] === "direction") {
      return { page: "chart", step: "input", mode: "direction", menu: "direction" };
    }
    if (parts[1] === "local" && parts[2]) {
      return { page: "chart", step: "result", localId: parts[2] };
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
    if (MENU_IDS.has(parts[1])) {
      const subtab = parts[2] || undefined;
      return {
        page: "chart",
        step: "input",
        menu: parts[1],
        ...(subtab ? { subtab } : {}),
        ...(chartModeFor(parts[1]) ? { mode: "direction" } : {}),
      };
    }
    return { page: "chart", step: "input" };
  }

  // 历典是一级内容主场，子栏目（节气通书 / 名人库 / 玄学史 / 天文馆）以 subtab
  // 形式保留在 hash 中；解析只做纯映射，不产生任何导航副作用。
  if (rawPage === "lidian") {
    const subtab = parts[1] || undefined;
    return { page: "lidian", step: "input", ...(subtab ? { subtab } : {}) };
  }

  if (rawPage === "community") {
    if (parts[1] === "post" && parts[2]) {
      return { page: "community", step: "input", communityPostId: decodeURIComponent(parts[2]) };
    }
    if (parts[1] === "invite" && parts[2]) {
      return { page: "community", step: "input", inviteCode: decodeURIComponent(parts[2]) };
    }
    return { page: "community", step: "input" };
  }

  if (!APP_PAGES.has(rawPage)) return { page: "home", step: "input" };
  return { page: rawPage, step: "input" };
}

/** Reuse the current history entry's private identifiers after a reload. */
export function readInitialRoute(): Route {
  const fallback = readRoute();
  try {
    const saved = history.state?.xuanyu as Route | undefined;
    if (saved && APP_PAGES.has(saved.page) && (saved.step === "input" || saved.step === "result") && routeHash(saved) === location.hash) {
      // Modal payloads live in memory and cannot be reconstructed after reload.
      return { ...saved, modal: undefined, save: undefined };
    }
  } catch { /* use the public deep link */ }
  return fallback;
}

export function routeHash(route: Route): string {
  if (route.page === "home") return "#home";
  if (route.page === "chart") {
    if (route.localId) return `#chart/local/${route.localId}`;
    if (route.mode === "direction" || route.menu === "direction") return "#chart/direction";
    const menu = route.menu ? `/${route.menu}` : "";
    const subtab = route.menu && route.subtab ? `/${route.subtab}` : "";
    const view = quantifiedViewFor(route.menu, route.subtab, route.view);
    return `#chart/${route.step}${menu}${subtab}${view ? `/${view}` : ""}`;
  }
  if (route.page === "direction") return "#direction";
  if (route.page === "lidian") {
    return route.subtab ? `#lidian/${route.subtab}` : "#lidian";
  }
  if (route.page === "community") {
    if (route.communityPostId) return `#community/post/${encodeURIComponent(route.communityPostId)}`;
    if (route.inviteCode) return `#community/invite/${encodeURIComponent(route.inviteCode)}`;
    return "#community";
  }
  return `#${route.page}`;
}

export function bottomTabForPage(page: string): BottomTab {
  switch (page) {
    case "home":
      return "home";
    case "chart":
    case "direction":
    case "techniques":
      return "technique";
    case "ai":
      return "ai";
    case "lidian":
    case "astrodata":
    case "xuanshi":
    case "dianji":
    case "verify":
    case "planetarium":
      return "lidian";
    case "profile":
    case "history":
    case "member":
    case "payment-return":
      return "profile";
    default:
      return "profile";
  }
}

/**
 * 二级沉浸页（推栈页）判定：排盘工作台与 3D 天文馆隐藏一级根底栏。
 * 纯判定函数，供 App 壳层传入 `hideBottomBar`；不读 hash、不改历史记录。
 */
export function isPushStackRoute(route: Pick<Route, "page" | "step">): boolean {
  return (
    route.page === "chart" ||
    route.page === "planetarium" ||
    route.page === "xuanshi" ||
    route.page === "astrodata" ||
    route.page === "dianji" ||
    route.page === "verify"
  );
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
