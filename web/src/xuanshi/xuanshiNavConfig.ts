import {
  BookOpen,
  Bookmark,
  CalendarDays,
  Clock3,
  Compass,
  LibraryBig,
  MapPin,
  Network,
  ScrollText,
  Search,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { FacetSelection } from "./XuanShiFacetSearch";
import type { XuanShiEventsPersistState } from "./XuanShiEvents";
import type { XuanShiCelestialPersistState } from "./XuanShiCelestial";

export type XuanShiChartTarget = "astrochart" | "guolao" | "planetarium";

export type SubpageKey =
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

export const NAV_GROUPS = ["史料", "天象", "图谱", "检索与收藏"] as const;

export type SubpageItem = {
  key: SubpageKey;
  label: string;
  icon: LucideIcon;
  group?: (typeof NAV_GROUPS)[number];
};

export const SUBPAGES: SubpageItem[] = [
  { key: "overview", label: "总览", icon: Compass },
  { key: "events", label: "玄学万象", icon: ScrollText, group: "史料" },
  { key: "celestial", label: "星象大典", icon: Sparkles, group: "天象" },
  { key: "micro", label: "天象微年表", icon: CalendarDays, group: "天象" },
  { key: "figures", label: "人物列传", icon: Users, group: "史料" },
  { key: "map", label: "玄学地图", icon: MapPin, group: "图谱" },
  { key: "persons", label: "人物关系", icon: Network, group: "图谱" },
  { key: "stories", label: "故事专题", icon: BookOpen, group: "史料" },
  { key: "timeline", label: "朝代时间轴", icon: Clock3, group: "图谱" },
  { key: "encyclopedia", label: "词条百科", icon: LibraryBig, group: "史料" },
  { key: "search", label: "统一搜索", icon: Search, group: "检索与收藏" },
  { key: "desk", label: "案头", icon: Bookmark, group: "检索与收藏" },
];

export const NAV_SECTIONS = NAV_GROUPS.map((group) => ({
  group,
  items: SUBPAGES.filter((item) => item.group === group),
}));

export const XUANSHI_STATE_KEY = "horosa.xuanshi.state.v1";

const SUBPAGE_KEYS = new Set<string>(SUBPAGES.map((s) => s.key));

export interface XuanShiUiState {
  events?: XuanShiEventsPersistState;
  celestial?: XuanShiCelestialPersistState;
  figures?: { dynasty?: string; q?: string; page?: number };
  micro?: { history?: string; omen?: string; decade?: number | null };
  map?: { period?: string };
  persons?: { topN?: number; minWeight?: number };
  stories?: { dynasty?: string; q?: string; page?: number };
  timeline?: { macro?: string | null };
  encyclopedia?: { cat?: string };
  search?: {
    q?: string;
    tradition?: string;
    dynasty?: string[];
    technique?: string[];
    history?: string[];
    evidence?: string;
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** 读取已持久化的子页 + 各子页筛选（同键同形，浅合并）。 */
export function loadXuanshiBoot(): { subpage: SubpageKey; ui: XuanShiUiState } {
  let saved: Record<string, unknown> = {};
  try {
    if (typeof localStorage !== "undefined") {
      const parsed: unknown = JSON.parse(localStorage.getItem(XUANSHI_STATE_KEY) || "{}");
      if (isPlainRecord(parsed)) saved = parsed;
    }
  } catch {
    saved = {};
  }
  const savedSubpage = typeof saved.subpage === "string" ? saved.subpage : "";
  let subpage: SubpageKey = SUBPAGE_KEYS.has(savedSubpage) ? (savedSubpage as SubpageKey) : "overview";
  // 可分享深链 /xuanshi/<subpage>
  try {
    const m = /\/xuanshi\/([a-z]+)/.exec(typeof location !== "undefined" ? location.pathname : "");
    if (m && SUBPAGE_KEYS.has(m[1])) subpage = m[1] as SubpageKey;
  } catch {
    /* noop */
  }
  const rest: Record<string, unknown> = { ...saved };
  delete rest.subpage;
  return { subpage, ui: rest as XuanShiUiState };
}

export const XUANSHI_SIDEBAR_COLLAPSED_KEY = "horosa.xuanshi.sidebar.collapsed.v1";

export function loadXuanshiSideCollapsed(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(XUANSHI_SIDEBAR_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveXuanshiSideCollapsed(collapsed: boolean): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(XUANSHI_SIDEBAR_COLLAPSED_KEY, collapsed ? "1" : "0");
    }
  } catch {
    /* noop */
  }
}

export function buildInitialSearchSelection(ui: XuanShiUiState): FacetSelection {
  const saved = ui.search || {};
  return {
    tradition: saved.tradition !== undefined ? saved.tradition : "正史",
    q: saved.q || "",
    dynasty: Array.isArray(saved.dynasty) ? saved.dynasty.slice() : [],
    technique: Array.isArray(saved.technique) ? saved.technique.slice() : [],
    history: Array.isArray(saved.history) ? saved.history.slice() : [],
    evidence: saved.evidence || "",
  };
}
