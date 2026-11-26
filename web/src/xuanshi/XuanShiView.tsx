import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { ArrowRight, BookOpen, Bookmark, CalendarDays, Clock3, Compass, LibraryBig, MapPin, Network, ScrollText, Search, Sparkles, Users, type LucideIcon } from "lucide-react";
import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import type { ThemeId } from "../theme";
import type { UserProfile } from "../profile/profileManager";
import { Button } from "../components/ui/button";
import { triggerHaptic } from "../platform/tauriBridge";
import {
  getCoreBundle,
  isXuanshiFallbackActive,
  getAllFigures,
  getAllEvents,
  getAllCelestial,
  getFigureDetail,
  getBookmarks,
  saveBookmark,
  removeBookmark,
  isBookmarked,
  getSearchHistory,
  pushSearchHistory,
  clearSearchHistory,
  convertEventToProfile,
  convertCelestialToProfile,
  getTimelineData,
  getDecadeOmensData,
  fetchSummary,
  fetchEvents,
  fetchFigures,
  fetchDaily,
  formatCount,
  FALLBACK_CORE,
  DYNASTY_CAPITALS,
  getCapitalForYear,
  type CoreBundle,
  type FigureItem,
  type XuanxueEventItem,
  type CelestialEventItem,
  type StoryItem,
  type TechniqueItem,
  type DynastyItem,
  type CelestialTermItem,
  type BookmarkItem,
  type SearchHistoryEntry,
  type TimelineData,
  type DecadeOmensData,
  type FacetsData,
} from "./dataService";
import { dynClass } from "./xuanshiDynClass";
import {
  resolveChartDate,
  gregYearShort,
  gregYearLabel,
  celestialDateWithCalendar,
  collapseSoftBreaks,
  chartDateExactLabel,
  celestialCalendarLabel,
} from "./xuanshiDate";
import { listBookmarks, removeBookmark as removeBM, subscribeBookmarks } from "./xuanshiBookmarks";
import XuanShiStar from "./XuanShiStar";
import XuanShiFacetSearch, { type FacetSelection } from "./XuanShiFacetSearch";
import XuanShiMap from "./XuanShiMap";
import XuanShiPersons from "./XuanShiPersons";
import XuanShiFigures from "./XuanShiFigures";
import XuanShiEvents from "./XuanShiEvents";
import XuanShiCelestial from "./XuanShiCelestial";
import XuanShiMicro from "./XuanShiMicro";
import XuanShiTimeline from "./XuanShiTimeline";
import XuanShiSearch from "./XuanShiSearch";
import XuanShiStories from "./XuanShiStories";
import XuanShiEncyclopedia from "./XuanShiEncyclopedia";
import XuanShiDesk from "./XuanShiDesk";
import { renderMarkdown } from "./xuanshiMarkdown";
import "../styles/modules/xuanshi/xuanshi.css";
import "./xuanshi-navigation.css";

export type XuanShiChartTarget = "astrochart" | "guolao" | "planetarium";

export interface XuanShiViewProps {
  theme?: ThemeId;
  /** When hosted in the main shell, navigation and title already exist there. */
  embedded?: boolean;
  onNavigateBack?: () => void;
  onProfileImported?: (profile: UserProfile, target?: XuanShiChartTarget) => void;
  notice?: (msg: string) => void;
}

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

const NAV_GROUPS = ["史料", "天象", "图谱", "检索与收藏"] as const;
type SubpageItem = { key: SubpageKey; label: string; icon: LucideIcon; group?: typeof NAV_GROUPS[number] };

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

const NAV_SECTIONS = NAV_GROUPS.map(group => ({ group, items: SUBPAGES.filter(item => item.group === group) }));
const XUANSHI_STATE_KEY = "horosa.xuanshi.state.v1";
const SUBPAGE_KEYS = new Set<string>(SUBPAGES.map((s) => s.key));

/** 读取已持久化的子页 + 各子页筛选（原版 utils/xuanshiState.js 同键同形，浅合并）。 */
function loadXuanshiBoot(): { subpage: SubpageKey; ui: Record<string, any> } {
  let saved: any = {};
  try {
    if (typeof localStorage !== "undefined") {
      saved = JSON.parse(localStorage.getItem(XUANSHI_STATE_KEY) || "{}") || {};
    }
  } catch {
    saved = {};
  }
  let subpage: SubpageKey = SUBPAGE_KEYS.has(saved?.subpage) ? saved.subpage : "overview";
  // 可分享深链 #xuanshi/<subpage>（App 只认 #xuanshi；此处补子页段，不改 App 路由）。
  try {
    const m = /^#xuanshi\/([a-z]+)/.exec(typeof location !== "undefined" ? location.hash : "");
    if (m && SUBPAGE_KEYS.has(m[1])) subpage = m[1] as SubpageKey;
  } catch {
    /* noop */
  }
  const { subpage: _savedSubpage, ...ui } = saved || {};
  return { subpage, ui: ui && typeof ui === "object" ? ui : {} };
}

export const DYNASTY_PILLS = [
  "全部",
  "先秦两汉",
  "东汉",
  "三国",
  "两晋",
  "南北朝",
  "隋",
  "唐",
  "五代",
  "宋",
  "辽金",
  "元",
  "明",
  "清",
];

export const MAP_DYNASTIES = [
  "全部",
  "西周",
  "春秋",
  "战国",
  "秦",
  "西汉",
  "新莽",
  "东汉",
  "三国",
  "西晋",
  "东晋",
  "十六国",
  "南朝",
  "北朝",
  "隋",
  "唐",
  "五代",
  "北宋",
  "南宋",
  "辽",
  "金",
  "西夏",
  "元",
  "明",
  "清",
];

const FIGURE_QUICKLINKS = [
  { label: "今日观象", key: "overview" },
  { label: "术数百科", key: "encyclopedia" },
  { label: "星象大典", key: "celestial" },
  { label: "灵异秘录", key: "stories" },
  { label: "朝代游历", key: "events" },
];

const DESK_QUICKLINKS = [
  { label: "今日", key: "overview" },
  { label: "玄学万象", key: "events" },
  { label: "名家", key: "figures" },
  { label: "术数", key: "encyclopedia" },
  { label: "探索", key: "search" },
];

export const XuanShiView: React.FC<XuanShiViewProps> = ({
  theme,
  embedded = false,
  onNavigateBack,
  onProfileImported,
  notice,
}) => {
  const desktop = useMediaQuery(RESPONSIVE_QUERIES.shellDesktop, false, { widthFallback: true });
  const compactNavigation = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
  const stageRef = useRef<HTMLDivElement>(null);
  const navListRef = useRef<HTMLDivElement>(null);
  const [boot] = useState(loadXuanshiBoot);
  const [subpage, setSubpageState] = useState<SubpageKey>(boot.subpage);
  /** 各子页筛选状态（原版 ui 对象；组件经 ui/onPersist 双向接线）。 */
  const [uiState, setUiState] = useState<Record<string, any>>(boot.ui);
  const [coreBundle, setCoreBundle] = useState<CoreBundle>(FALLBACK_CORE);
  const [loading, setLoading] = useState<boolean>(true);

  const lastSubpageRef = useRef(subpage);
  useEffect(() => {
    if (lastSubpageRef.current === subpage) return;
    lastSubpageRef.current = subpage;
    const stage = stageRef.current;
    if (!stage) return;
    stage.scrollTop = 0;
    if (embedded && !desktop) stage.parentElement?.scrollIntoView?.({ block: "start", behavior: "instant" });
  }, [subpage, embedded, desktop]);

  useEffect(() => {
    const list = navListRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !active) return;

    const revealCurrent = () => {
      // Leave space for the keyboard focus ring at either end of the list.
      const inset = 4;
      const top = active.offsetTop - inset;
      const bottom = active.offsetTop + active.offsetHeight + inset;
      if (top < list.scrollTop) list.scrollTop = top;
      else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
    };
    revealCurrent();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(revealCurrent);
    observer.observe(list);
    observer.observe(active);
    return () => observer.disconnect();
  }, [compactNavigation, subpage]);

  const isMountedRef = useRef<boolean>(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // 总览板块核心状态
  const [summary, setSummary] = useState<any | null>(FALLBACK_CORE.summary || null);
  const [summaryLoading, setSummaryLoading] = useState<boolean>(false);
  const [summaryErr, setSummaryErr] = useState<string>("");
  const [featuredEvents, setFeaturedEvents] = useState<any[]>([]);
  const [figuresTop, setFiguresTop] = useState<any[]>([]);
  const [dailyPick, setDailyPick] = useState<any | null>(null);
  const [openEventId, setOpenEventId] = useState<string | null>(null);
  const [openFigureSlug, setOpenFigureSlug] = useState<string | null>(null);
  const [searchSelection, setSearchSelection] = useState<any>(() => {
    const saved = boot.ui?.search || {};
    return {
      tradition: saved.tradition !== undefined ? saved.tradition : "正史",
      q: saved.q || "",
      dynasty: Array.isArray(saved.dynasty) ? saved.dynasty.slice() : [],
      technique: Array.isArray(saved.technique) ? saved.technique.slice() : [],
      history: Array.isArray(saved.history) ? saved.history.slice() : [],
      evidence: saved.evidence || "",
    };
  });

  // 列表全量数据
  const [figuresList, setFiguresList] = useState<FigureItem[]>([]);
  const [eventsList, setEventsList] = useState<XuanxueEventItem[]>([]);
  const [celestialList, setCelestialList] = useState<CelestialEventItem[]>([]);
  const [storiesList, setStoriesList] = useState<StoryItem[]>([]);

  // 详情打开状态
  const [selectedFigure, setSelectedFigure] = useState<FigureItem | null>(null);
  const [selectedFigureSlug, setSelectedFigureSlug] = useState<string | undefined>(undefined);
  const [selectedEvent, setSelectedEvent] = useState<XuanxueEventItem | null>(null);
  const [selectedCelestial, setSelectedCelestial] = useState<string | null>(null);
  const [selectedStory, setSelectedStory] = useState<StoryItem | null>(null);
  const [openStorySlug, setOpenStorySlug] = useState<string | null>(null);
  const [openEncEntry, setOpenEncEntry] = useState<{ cat: string; slug: string } | null>(null);
  const [openCelestialEvent, setOpenCelestialEvent] = useState<string | null>(null);

  // 搜索与过滤
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedDynasty, setSelectedDynasty] = useState<string>("全部");
  const [selectedTradition, setSelectedTradition] = useState<string>("正史");
  const [density, setDensity] = useState<"compact" | "medium" | "spacious">("medium");
  const [eventsPage, setEventsPage] = useState<number>(1);
  const [figuresPage, setFiguresPage] = useState<number>(1);
  const [celestialPage, setCelestialPage] = useState<number>(1);

  // 词条百科与案头
  const [encyclopediaTab, setEncyclopediaTab] = useState<"techniques" | "dynasties" | "terms">(() => {
    const saved = boot.ui?.encyclopedia?.cat;
    return saved === "dynasties" || saved === "terms" ? saved : "techniques";
  });
  const [selectedEncyclopediaItem, setSelectedEncyclopediaItem] = useState<any>(null);
  const [deskFilter, setDeskFilter] = useState<string>("all");
  const [bookmarks, setBookmarks] = useState(listBookmarks());
  const [searchHistory, setSearchHistory] = useState<SearchHistoryEntry[]>(getSearchHistory());

  // 地图、关系网、时间轴状态
  const [mapFilterDynasty, setMapFilterDynasty] = useState<string>("全部");

  const [timelineData, setTimelineData] = useState<TimelineData>({ series: [], top_techs: [], total: 0, classified: 0, unclassified: 0, matrix: [] });
  const [selectedTimelineDynasty, setSelectedTimelineDynasty] = useState<string | null>(null);

  const [decadeOmens, setDecadeOmens] = useState<DecadeOmensData>({ decades: [], top_omens: [], series: [] });
  const [selectedDecade, setSelectedDecade] = useState<number | null>(null);

  // 悬停卡状态

  /** 子页筛选回写（各组件 onPersist 统一入口；浅合并，不覆盖其它子页）。 */
  const persistUi = useCallback((key: string, patch: any) => {
    if (!key) return;
    setUiState((prev) => ({ ...prev, [key]: { ...(prev[key] || {}), ...(patch || {}) } }));
  }, []);

  // 当前子页 + 各子页筛选持久化（原版同键 horosa.xuanshi.state.v1 / 同扁平形）。
  useEffect(() => {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(XUANSHI_STATE_KEY, JSON.stringify({ subpage, ...uiState }));
      }
    } catch {
      /* 存储不可用：保持内存态，不阻断页面 */
    }
  }, [subpage, uiState]);

  // 统一搜索的选择也纳入持久化（Search 的 onPersist 与这里同键合并）。
  useEffect(() => {
    setUiState((prev) => ({ ...prev, search: { ...(prev.search || {}), ...searchSelection } }));
  }, [searchSelection]);

  // 切换子馆
  const setSubpage = (key: SubpageKey) => {
    triggerHaptic();
    setSubpageState(key);
    // 子页深链（不改 App 路由；#xuanshi/<key> 刷新后由 loadXuanshiBoot 读回）。
    try {
      if (typeof history !== "undefined") history.replaceState(history.state, "", `#xuanshi/${key}`);
    } catch {
      /* noop */
    }
    if (key !== "figures") {
      setSelectedFigureSlug(undefined);
      setOpenFigureSlug(null);
    }
    if (key !== "events") {
      setOpenEventId(null);
    }
    if (key !== "stories") {
      setOpenStorySlug(null);
    }
    if (key !== "encyclopedia") {
      setOpenEncEntry(null);
    }
    if (key !== "celestial") {
      setOpenCelestialEvent(null);
      setSelectedCelestial(null);
    }
    setSelectedFigure(null);
    setSelectedEvent(null);
    setSelectedStory(null);
    setSelectedEncyclopediaItem(null);
  };

  // 导航辅助函数 (1:1 对齐星阙端)
  const goEvent = (id: string) => {
    setOpenEventId(id);
    setSelectedEvent(eventsList.find((e) => e.event_id === id) || ({ event_id: id } as any));
    setSubpageState("events");
  };

  const goFigure = (slug: string) => {
    setSelectedFigureSlug(slug);
    setOpenFigureSlug(slug);
    setSubpageState("figures");
  };

  // 案头·私藏点开 → 按 kind 路由到对应子页并自动打开该条详情 (1:1 对齐星阙端)
  const goBookmark = (kind: string, ref: string | number) => {
    setOpenEventId(null);
    setOpenFigureSlug(null);
    setSelectedFigureSlug(undefined);
    setOpenStorySlug(null);
    setOpenEncEntry(null);
    setOpenCelestialEvent(null);
    setSelectedCelestial(null);
    setSelectedEvent(null);

    if (kind === "event") {
      goEvent(String(ref));
      return;
    }
    if (kind === "figure") {
      setOpenFigureSlug(String(ref));
      setSelectedFigureSlug(String(ref));
      setSubpageState("figures");
      return;
    }
    if (kind === "story") {
      setOpenStorySlug(String(ref));
      setSubpageState("stories");
      return;
    }
    if (kind === "celestial") {
      setOpenCelestialEvent(String(ref));
      setSelectedCelestial(String(ref));
      setSubpageState("celestial");
      return;
    }
    if (kind === "technique" || kind === "dynasty" || kind === "celestial_term") {
      const catMap: Record<string, string> = {
        technique: "techniques",
        dynasty: "dynasties",
        celestial_term: "terms",
      };
      const cat = catMap[kind] || "techniques";
      setOpenEncEntry({ cat, slug: String(ref) });
      setSubpageState("encyclopedia");
      return;
    }
    setSubpageState("overview");
  };

  const goFacetSearch = (sel: Partial<FacetSelection>) => {
    const fullSel: FacetSelection = {
      tradition: sel.tradition || "正史",
      q: sel.q || "",
      dynasty: Array.isArray(sel.dynasty) ? sel.dynasty : [],
      technique: Array.isArray(sel.technique) ? sel.technique : [],
      history: Array.isArray(sel.history) ? sel.history : [],
      evidence: sel.evidence || "",
    };
    setSearchSelection(fullSel);
    if (sel.q) {
      pushSearchHistory(sel.q, fullSel);
      setSearchHistory(getSearchHistory());
    }
    setSubpageState("search");
  };

  // 顶栏全局检索框 → 统一搜索子页（原版入口为首页 facets「去检索」；这里等价地把关键词送进
  // 统一搜索页。纯关键词检索不限传统 —— 与 XuanShiSearch 的缺省 tradition '' 一致）。
  const goTopbarSearch = (kw: string) => {
    const trimmed = (kw || "").trim();
    if (!trimmed) return;
    const sel = { tradition: "", q: trimmed, dynasty: [], technique: [], history: [], evidence: "" };
    setSearchSelection(sel);
    pushSearchHistory(trimmed, sel);
    setSearchHistory(getSearchHistory());
    setSubpageState("search");
  };

  // 加载总览统计与甄选卡片数据 (1:1 星阙端 loadSummary 并行拉取)
  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    setSummaryErr("");

    // 并行拉取甄选事件(6条)、玄学名家(6位)和今日精选
    fetchEvents({ page: 1, page_size: 6 })
      .then((r) => {
        if (!isMountedRef.current) return;
        if (r && r.items && r.items.length > 0) setFeaturedEvents(r.items);
      })
      .catch(() => {});

    fetchFigures({ status: "all", limit: 6 })
      .then((r) => {
        if (!isMountedRef.current) return;
        if (r && (r.items || r.figures)) setFiguresTop(r.items || r.figures);
      })
      .catch(() => {});

    fetchDaily()
      .then((d) => {
        if (!isMountedRef.current) return;
        if (d && !d.err && (d.title || d.blurb)) setDailyPick(d);
      })
      .catch(() => {});

    try {
      const sum = await fetchSummary();
      if (!isMountedRef.current) return;
      setSummary(sum);
      setSummaryLoading(false);
    } catch (err: any) {
      if (!isMountedRef.current) return;
      setSummaryLoading(false);
      setSummaryErr(err?.message || String(err));
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  // 订阅书签变更
  useEffect(() => {
    const unsub = subscribeBookmarks(() => {
      setBookmarks(listBookmarks());
    });
    return () => unsub();
  }, []);

  // 载入初始核心数据
  useEffect(() => {
    let isMounted = true;
    (async () => {
      setLoading(true);
      try {
        const bundle = await getCoreBundle();
        if (isMounted && bundle) {
          setCoreBundle(bundle);
          if (bundle.stories) setStoriesList(bundle.stories);
        }
      } catch (err) {
        console.warn("XuanShi core bundle load error:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  // 按需拉取列表
  useEffect(() => {
    if (subpage === "figures" && figuresList.length === 0) {
      getAllFigures().then((figs) => setFiguresList(figs)).catch(() => {});
    } else if (subpage === "events" && eventsList.length === 0) {
      getAllEvents().then((evs) => setEventsList(evs)).catch(() => {});
    } else if ((subpage === "celestial" || subpage === "micro") && celestialList.length === 0) {
      getAllCelestial().then((cels) => setCelestialList(cels)).catch(() => {});
    } else if (subpage === "timeline" && timelineData.series.length === 0) {
      getTimelineData().then((t) => setTimelineData(t)).catch(() => {});
    } else if ((subpage === "celestial" || subpage === "micro") && decadeOmens.decades.length === 0) {
      getDecadeOmensData().then((d) => setDecadeOmens(d)).catch(() => {});
    }
  }, [subpage, figuresList.length, eventsList.length, celestialList.length, timelineData.series.length, decadeOmens.decades.length]);

  // 排盘导入与反馈
  const handleImportProfile = (prof: UserProfile, label: string, target?: XuanShiChartTarget) => {
    triggerHaptic();
    if (onProfileImported) {
      onProfileImported(prof, target);
    }
    if (notice) {
      notice(`正在打开「${label}」`);
    }
  };


  // 过滤后的事件列表
  const filteredEvents = useMemo(() => {
    let list = eventsList.length > 0 ? eventsList : (coreBundle.featured_events || []);
    if (selectedTradition) {
      list = list.filter((e) => (e.tradition || "正史") === selectedTradition);
    }
    if (selectedDynasty && selectedDynasty !== "全部") {
      list = list.filter((e) => (e.dynasty && e.dynasty.includes(selectedDynasty)) || (e.period && e.period.includes(selectedDynasty)));
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((e) =>
        (e.title && e.title.toLowerCase().includes(q)) ||
        (e.original_text && e.original_text.toLowerCase().includes(q)) ||
        (e.modern_text && e.modern_text.toLowerCase().includes(q)) ||
        (e.operators && e.operators.toLowerCase().includes(q)) ||
        (e.techniques && e.techniques.toLowerCase().includes(q))
      );
    }
    return list;
  }, [eventsList, coreBundle.featured_events, selectedTradition, selectedDynasty, searchQuery]);

  // 过滤后的人物列表
  const filteredFigures = useMemo(() => {
    let list = figuresList.length > 0 ? figuresList : (coreBundle.top_figures || []);
    if (selectedDynasty && selectedDynasty !== "全部") {
      list = list.filter((f) => f.dynasty && f.dynasty.includes(selectedDynasty));
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((f) =>
        (f.name && f.name.toLowerCase().includes(q)) ||
        (f.one_liner && f.one_liner.toLowerCase().includes(q)) ||
        (f.biography_md && f.biography_md.toLowerCase().includes(q))
      );
    }
    return list;
  }, [figuresList, coreBundle.top_figures, selectedDynasty, searchQuery]);

  // 过滤后的天象列表
  const filteredCelestial = useMemo(() => {
    let list = celestialList.length > 0 ? celestialList : (coreBundle.featured_celestial || []);
    if (selectedDynasty && selectedDynasty !== "全部") {
      list = list.filter((c) => c.dynasty && c.dynasty.includes(selectedDynasty));
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((c) =>
        (c.omen && c.omen.toLowerCase().includes(q)) ||
        (c.original && c.original.toLowerCase().includes(q)) ||
        (c.modern && c.modern.toLowerCase().includes(q)) ||
        (c.interpretation && c.interpretation.toLowerCase().includes(q))
      );
    }
    return list;
  }, [celestialList, coreBundle.featured_celestial, selectedDynasty, searchQuery]);

  // 案头书签根据分类过滤
  const filteredBookmarks = useMemo(() => {
    if (deskFilter === "all") return bookmarks;
    return bookmarks.filter((b) => b.kind === deskFilter);
  }, [bookmarks, deskFilter]);

  // 分页截断
  const PAGE_SIZE_EV = 20;
  const pagedEvents = useMemo(() => {
    const from = (eventsPage - 1) * PAGE_SIZE_EV;
    return filteredEvents.slice(from, from + PAGE_SIZE_EV);
  }, [filteredEvents, eventsPage]);
  const totalEventPages = Math.ceil(filteredEvents.length / PAGE_SIZE_EV) || 1;

  const PAGE_SIZE_FIG = 30;
  const pagedFigures = useMemo(() => {
    const from = (figuresPage - 1) * PAGE_SIZE_FIG;
    return filteredFigures.slice(from, from + PAGE_SIZE_FIG);
  }, [filteredFigures, figuresPage]);
  const totalFigurePages = Math.ceil(filteredFigures.length / PAGE_SIZE_FIG) || 1;

  const PAGE_SIZE_CEL = 20;
  const pagedCelestial = useMemo(() => {
    const from = (celestialPage - 1) * PAGE_SIZE_CEL;
    return filteredCelestial.slice(from, from + PAGE_SIZE_CEL);
  }, [filteredCelestial, celestialPage]);
  const totalCelestialPages = Math.ceil(filteredCelestial.length / PAGE_SIZE_CEL) || 1;

  // ========================================================================
  // 子页 1：总览 (Overview) - 1:1 对齐星阙端 XuanShiMain.js
  // ========================================================================
  const renderOverview = () => {
    if (summaryLoading && !summary && !featuredEvents.length) {
      return (
        <div className="xuanshi-center" style={{ padding: "64px 0" }}>
          <span style={{ color: "var(--ink-muted)", fontSize: 14 }}>载入玄学史…</span>
        </div>
      );
    }
    if (summaryErr && !summary) {
      return (
        <div className="xuanshi-center" style={{ padding: "64px 0" }}>
          <div style={{ color: "var(--vermilion)", marginBottom: 8, fontSize: 14 }}>
            总览载入失败: {summaryErr}
          </div>
          <ShadcnButton unstyled type="button"
            className="xuanshi-link"
            onClick={() => loadSummary()}
            style={{ cursor: "pointer" }}
          >
            重试
          </ShadcnButton>
        </div>
      );
    }

    // 计数一律取自真实 summary/coreBundle（含离线兜底包的真实计数）；取不到即由 formatCount 显「—」，
    // 不再补任何固定计数兜底（旧 total_records 120000 为编造值已删；正史/野载/图鉴/天象/古籍各项兜底同批移除）。
    const c: any = summary?.counts || coreBundle.summary?.counts || {};
    const trad: Record<string, number> = summary?.events_by_tradition || coreBundle.summary?.events_by_tradition || {};
    const ed: any = summary?.editorial || {};
    // 原版 XuanShiMain.js:239：histCount = summary.event_facets.histories.length（queries.event_facets 全传统口径，
    // 见 scripts/extract-xuanshi-event-facets.cjs）。event_facets 缺失则退 counts.histories_count
    //（同为真实库抽取值），再缺即「—」。
    const histCount =
      ((summary?.event_facets || {}).histories || []).length ||
      c.histories_count ||
      undefined;

    const toolCards = [
      { key: "celestial", name: "星象大典", sub: "27K 天象事件", accent: "var(--vermilion)" },
      { key: "timeline", name: "朝代时间轴", sub: "三千年事件分布", accent: "var(--gold)" },
      { key: "micro", name: "天象微年表", sub: "逐年逐旬观象", accent: "var(--gold)" },
      { key: "map", name: "地理地图", sub: "分野与地脉", accent: "var(--jade)" },
      { key: "persons", name: "人物关系图", sub: "史料共现网络", accent: "var(--jade)" },
    ];

    // 名家列传取编辑层 figures_total（原版 XuanShiMain.js:252 `ed.figures_total || 0`；不与公开层
    // counts.figures_total 相混——两者口径差即未成稿 stub 图鉴的条数）。
    const collection = [
      { num: trad["正史"], label: "正史玄学", accent: "var(--vermilion)" },
      { num: trad["野载"], label: "野载玄学", accent: "var(--vermilion)" },
      { num: histCount, label: "索引古籍" },
      { num: ed.figures_total, label: "名家列传" },
      { num: c.celestial_events, label: "天象记录" },
    ];

    const feat = featuredEvents.length > 0 ? featuredEvents : (coreBundle.featured_events || []).slice(0, 6);
    const figs = figuresTop.length > 0 ? figuresTop : (coreBundle.top_figures || []).slice(0, 6);

    return (
      <div>
        <header className="xuanshi-overview-head">
          <div>
            <h1 className="xuanshi-display is-hero">中国玄学史</h1>
            <p className="xuanshi-overview-lead">卜筮 · 占梦 · 相术 · 道术 · 风水 · 天象</p>
          </div>
          <div className="xuanshi-overview-actions">
            <Button type="button" size="field" aria-label="浏览玄学万象" onClick={() => setSubpage("events")}>玄学万象 <ArrowRight aria-hidden="true" /></Button>
            <Button type="button" size="field" variant="outline" aria-label="查看星象大典" onClick={() => setSubpage("celestial")}>星象大典</Button>
            <Button type="button" size="field" variant="outline" onClick={() => setSubpage("figures")}>名家列传</Button>
          </div>
        </header>

        <section className="xuanshi-card xuanshi-overview-search" aria-label="多维检索大典">
          <div className="xuanshi-eyebrow">多维检索大典</div>
          <XuanShiFacetSearch
            onSearch={goFacetSearch}
            tradition={searchSelection?.tradition || selectedTradition || "正史"}
          />
        </section>

        {/* 玄典甄选 + 玄学名家 (1:1 星阙端) */}
        <div className="xuanshi-home-taster">
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                marginBottom: 14,
              }}
            >
              <h2 className="xuanshi-display is-h2" style={{ margin: 0 }}>
                玄典甄选
              </h2>
              <ShadcnButton unstyled type="button"
                className="xuanshi-link"
                style={{ cursor: "pointer" }}
                onClick={() => setSubpage("events")}
              >
                看更多 →
              </ShadcnButton>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
                gap: 14,
              }}
            >
              {feat.slice(0, 6).map((e: any) => (
                <ShadcnButton unstyled type="button"
                  className="xuanshi-card is-link xuanshi-action-card"
                  key={e.event_id}
                  onClick={() => goEvent(e.event_id)}
                >
                  <span
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      gap: 6,
                      flexWrap: "wrap",
                      marginBottom: 8,
                    }}
                  >
                    {e.dynasty ? <span className="xuanshi-chip is-ink">{e.dynasty}</span> : null}
                    {e.techniques ? (
                      <span className="xuanshi-chip is-jade">
                        {String(e.techniques).split(/[;,、，]/)[0]}
                      </span>
                    ) : null}
                    {e.history ? (
                      <span className="xuanshi-stat-sub" style={{ marginLeft: "auto", fontSize: 10 }}>
                        《{e.history}》{e.volume_no ? `卷${e.volume_no}` : ""}
                      </span>
                    ) : null}
                  </span>
                  <span className="xuanshi-display is-h2" style={{ display: "block", fontSize: 15, lineHeight: 1.4 }}>
                    {e.title}
                  </span>
                  <span
                    className="xuanshi-stat-sub"
                    style={{
                      marginTop: 8,
                      fontSize: 12,
                      lineHeight: 1.6,
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    {e.outcome || e.procedure || e.trigger || e.modern_text || ""}
                  </span>
                </ShadcnButton>
              ))}
            </div>
          </div>

          <aside>
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                marginBottom: 14,
              }}
            >
              <h2 className="xuanshi-display is-h2" style={{ margin: 0 }}>
                玄学名家
              </h2>
              <ShadcnButton unstyled type="button"
                className="xuanshi-link"
                style={{ cursor: "pointer" }}
                onClick={() => setSubpage("figures")}
              >
                全部 →
              </ShadcnButton>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12 }}>
              {figs.slice(0, 6).map((f: any) => (
                <ShadcnButton unstyled type="button"
                  className="xuanshi-card is-link xuanshi-action-card"
                  key={f.slug || f.id || f.name}
                  style={{ padding: 14 }}
                  onClick={() => goFigure(f.slug || f.name)}
                >
                  <span style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                    <span
                      className="xuanshi-fig-seal"
                      style={{
                        width: 40,
                        height: 40,
                        flex: "0 0 40px",
                        fontSize: (f.name || "").length >= 3 ? 12 : 15,
                      }}
                    >
                      {f.name}
                    </span>
                    <span style={{ display: "block", minWidth: 0 }}>
                      <span className="xuanshi-display" style={{ display: "block", fontSize: 14, color: "var(--ink)" }}>
                        {f.name}
                      </span>
                      {f.dynasty ? (
                        <span className="xuanshi-stat-sub" style={{ display: "block", fontSize: 10, marginTop: 1 }}>
                          {f.dynasty}
                        </span>
                      ) : null}
                    </span>
                  </span>
                  {f.one_liner ? (
                    <span
                      className="xuanshi-stat-sub"
                      style={{
                        fontSize: 11,
                        marginTop: 8,
                        lineHeight: 1.5,
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                      }}
                    >
                      {f.one_liner}
                    </span>
                  ) : null}
                </ShadcnButton>
              ))}
            </div>
          </aside>
        </div>

        {/* 图谱工具 (1:1 星阙端) */}
        <h2 className="xuanshi-display is-h2" style={{ marginTop: 36 }}>
          图谱工具
        </h2>
        <div className="xuanshi-tool-grid">
          {toolCards.map((t) => (
            <ShadcnButton unstyled type="button"
              className="xuanshi-tool-card xuanshi-action-card"
              key={t.key}
              style={{ "--accent": t.accent } as React.CSSProperties}
              onClick={() => setSubpage(t.key as SubpageKey)}
            >
              <span className="xuanshi-tool-name">{t.name}</span>
              <span className="xuanshi-tool-sub">{t.sub}</span>
            </ShadcnButton>
          ))}
        </div>

        {/* 馆藏 (1:1 星阙端) */}
        <h2 className="xuanshi-display is-h2" style={{ marginTop: 36 }}>
          馆藏
        </h2>
        <div className="xuanshi-collection">
          {collection.map((s) => (
            <div className="xuanshi-coll-cell" key={s.label}>
              <div className="xuanshi-coll-num" style={s.accent ? { color: s.accent } : undefined}>
                {formatCount(s.num)}
              </div>
              <div className="xuanshi-coll-label">{s.label}</div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  // ========================================================================
  // 子页 2：玄学万象 (Events)
  // ========================================================================
  const renderEvents = () => {
    return (
      <XuanShiEvents
        openEventId={openEventId || selectedEvent?.event_id || null}
        uiState={uiState}
        onPersist={persistUi}
        onHome={() => {
          setSelectedEvent(null);
          setOpenEventId(null);
          setSubpage("overview");
        }}
        onImportProfile={(prof, title) => handleImportProfile(prof, title || "事件档案")}
        onChartLink={(ev, target) => {
          const prof = convertEventToProfile(ev);
          if (!prof) {
            notice?.("这条事件缺少可用于排盘的日期。");
            return;
          }
          const tag = target === "guolao" ? "七政四余" : target === "planetarium" ? "天文馆" : "占星盘";
          handleImportProfile(prof, `事件·${ev.title}·${tag}`, target);
        }}
      />
    );
  };

  // ========================================================================
  // 子页 3：星象大典 (Celestial) - 1:1 对齐星阙端 XuanShiCelestial.js
  // ========================================================================
  const renderCelestial = () => {
    return (
      <XuanShiCelestial
        ui={uiState}
        onPersist={persistUi}
        onHome={() => setSubpage("overview")}
        onImportProfile={(prof, title) => handleImportProfile(prof, title || "天象档案")}
        onChartLink={(d, target) => {
          const prof = convertCelestialToProfile(d);
          if (!prof) {
            notice?.("这条天象记录缺少可用于排盘的日期。");
            return;
          }
          const tag = target === "astrochart" ? "占星盘" : target === "guolao" ? "七政四余" : "天文馆";
          handleImportProfile(prof, `天象·${d.date_phrase || d.omen || ""}·${tag}`, target);
        }}
        openCelestialEvent={openCelestialEvent || selectedCelestial}
      />
    );
  };

  // ========================================================================
  // 子页 4：人物列传 (Figures)
  // ========================================================================
  const renderFigures = () => {
    return (
      <XuanShiFigures
        openFigureSlug={openFigureSlug || selectedFigureSlug}
        ui={uiState}
        onPersist={persistUi}
        onOpenEvent={(id) => goEvent(id)}
        onNav={(key) => {
          if (key !== "figures") {
            setSelectedFigureSlug(undefined);
            setOpenFigureSlug(null);
          }
          setSubpage(key as SubpageKey);
        }}
        onHome={() => {
          setSelectedFigureSlug(undefined);
          setOpenFigureSlug(null);
          setSubpage("overview");
        }}
        onImportProfile={(prof, title) => handleImportProfile(prof, title || "事件档案")}
      />
    );
  };

  // ========================================================================
  // 子页 5：天象微年表 (Micro)
  // ========================================================================
  const renderMicro = () => {
    return (
      <XuanShiMicro
        ui={uiState}
        onPersist={persistUi}
        onOpenCelestial={(id) => goBookmark("celestial", id)}
        onHome={() => setSubpage("overview")}
        onImportProfile={(prof, title) => {
          onProfileImported?.(prof);
          notice?.(`已成功导入${title || "天象档案"}至档案库`);
        }}
      />
    );
  };

  // ========================================================================
  // 子页 6：玄学地图 (Map)
  // ========================================================================
  const renderMap = () => {
    return (
      <XuanShiMap
        ui={uiState}
        onPersist={persistUi}
        onHome={() => setSubpage("overview")}
      />
    );
  };

  // ========================================================================
  // 子页 7：人物关系 (Persons)
  // ========================================================================
  const renderPersons = () => {
    return (
      <XuanShiPersons
        ui={uiState}
        onPersist={persistUi}
        onHome={() => setSubpage("overview")}
        onOpenPerson={(name) => {
          setSelectedFigureSlug(name);
          setSubpage("figures");
        }}
      />
    );
  };

  // ========================================================================
  // 子页 8：秘录故事 (Stories)
  // ========================================================================
  const renderStories = () => {
    return (
      <XuanShiStories
        ui={uiState}
        openStorySlug={openStorySlug}
        onPersist={persistUi}
        onHome={() => setSubpage("overview")}
      />
    );
  };

  // ========================================================================
  // 子页 9：朝代时间轴 (Timeline)
  // ========================================================================
  const renderTimeline = () => {
    return (
      <XuanShiTimeline
        initialMacro={uiState.timeline?.macro || null}
        onPersist={persistUi}
        onHome={() => setSubpage("overview")}
        onOpenEvent={(eventId) => goEvent(eventId)}
        onImportProfile={(prof, label) => handleImportProfile(prof, label || "事件档案")}
      />
    );
  };

  // ========================================================================
  // 子页 10：词条百科 (Encyclopedia)
  // ========================================================================
  const renderEncyclopedia = () => {
    return (
      <XuanShiEncyclopedia
        ui={{ ...uiState, encyclopedia: { ...(uiState.encyclopedia || {}), cat: encyclopediaTab } }}
        openEncEntry={openEncEntry}
        onPersist={(k, p) => {
          persistUi(k, p);
          if (p?.cat) setEncyclopediaTab(p.cat);
        }}
      />
    );
  };

  // ========================================================================
  // 子页 11：统一搜索 (Search)
  // ========================================================================
  const renderSearch = () => {
    return (
      <XuanShiSearch
        ui={{ ...uiState, search: searchSelection }}
        onPersist={persistUi}
        onHome={() => setSubpageState("overview")}
        onOpenEvent={goEvent}
        onOpenFigure={goFigure}
        onOpenRef={(kind, ref) => goBookmark(kind, ref)}
      />
    );
  };

  // ========================================================================
  // 子页 12：案头 (Desk)
  // ========================================================================
  const renderDesk = () => {
    return (
      <XuanShiDesk
        onHome={() => setSubpage("overview")}
        onNav={(k) => setSubpage(k as SubpageKey)}
        onOpen={goBookmark}
        onSearchHistory={(h) => {
          if (h && h.sel) {
            goFacetSearch(h.sel);
          } else {
            goFacetSearch({ tradition: "正史", q: (h && h.q) || `${h || ""}` });
          }
        }}
      />
    );
  };

  // 根据当前子馆渲染内容
  const renderSubpageContent = () => {
    switch (subpage) {
      case "overview":
        return renderOverview();
      case "events":
        return renderEvents();
      case "celestial":
        return renderCelestial();
      case "micro":
        return renderMicro();
      case "figures":
        return renderFigures();
      case "map":
        return renderMap();
      case "persons":
        return renderPersons();
      case "stories":
        return renderStories();
      case "timeline":
        return renderTimeline();
      case "encyclopedia":
        return renderEncyclopedia();
      case "search":
        return renderSearch();
      case "desk":
        return renderDesk();
      default:
        return renderOverview();
    }
  };

  const renderNavItem = ({ key, label, icon: Icon }: SubpageItem) => (
    <Button type="button" key={key} size="sm" variant="ghost"
      className={`xuanshi-nav-item${subpage === key ? " is-active" : ""}`} aria-current={subpage === key ? "page" : undefined} onClick={() => setSubpage(key)}>
      <span className="xuanshi-nav-icon" aria-hidden="true"><Icon /></span>
      {label}
    </Button>
  );
  const CurrentSubpageIcon = SUBPAGES.find(item => item.key === subpage)?.icon ?? Compass;

  return (
    <div
      className={`xuanshi-root theme-${theme || "ink"}${embedded ? " is-embedded" : ""}`}
      data-theme={theme || "ink"}
    >
      {!embedded && <div className="xuanshi-topbar">
        <div className="xuanshi-brand-group">
          {onNavigateBack && (
            <ShadcnButton unstyled
              type="button"
              className="xuanshi-btn"
              onClick={onNavigateBack}
              style={{ padding: "4px 8px", marginRight: 4 }}
            >
              ← 返回
            </ShadcnButton>
          )}
          <span className="xuanshi-seal">玄</span>
          <div className="xuanshi-title-wrap">
            <h1 className="xuanshi-title">玄学史</h1>
            <span className="xuanshi-subtitle">CHINESE METAPHYSICS HISTORY</span>
          </div>
        </div>
        <div className="xuanshi-topbar-search-wrap" style={{ flex: 1, maxWidth: 360, marginLeft: "auto" }}>
          <ShadcnInput unstyled
            type="text"
            className="input"
            placeholder="考索史实、天象、宗师…" aria-label="搜索玄学史"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                goTopbarSearch(searchQuery);
              }
            }}
          />
        </div>
      </div>}

      {isXuanshiFallbackActive() && (
        <div
          role="status"
          className="xuanshi-fallback-banner"
        >
          当前展示离线兜底数据（核心数据集未能加载）：以下列表为随包数据的子集，条目与计数可能不完整，联网或重新载入后恢复为全量数据。
        </div>
      )}
      <div className="xuanshi-app" data-theme={theme || "ink"}>
        {compactNavigation ? (
          <nav className="xuanshi-mobile-navigation" aria-label="玄学史分馆导航">
            <div className="xuanshi-mobile-picker">
              <span className="xuanshi-nav-icon" aria-hidden="true"><CurrentSubpageIcon /></span>
              <NativeSelect className="w-full" aria-label="玄学史分馆"
                value={subpage} onChange={(event) => setSubpage(event.target.value as SubpageKey)}>
                <NativeSelectOption value="overview">总览</NativeSelectOption>
                {NAV_SECTIONS.map(({ group, items }) => (
                  <NativeSelectOptGroup label={group} key={group}>
                    {items.map(item => <NativeSelectOption key={item.key} value={item.key}>{item.label}</NativeSelectOption>)}
                  </NativeSelectOptGroup>
                ))}
              </NativeSelect>
            </div>
            <Button variant="outline" size="icon" type="button" className="xuanshi-mobile-search"
              aria-label="打开统一搜索" aria-current={subpage === "search" ? "page" : undefined} onClick={() => setSubpage("search")}>
              <Search aria-hidden="true" />
            </Button>
          </nav>
        ) : <nav className="xuanshi-side" aria-label="玄学史分馆">
          <div className="xuanshi-nav-panel">
            <div className="xuanshi-brand">
              <span className="xuanshi-seal" aria-hidden="true">玄</span>
              <span className="xuanshi-brand-name">玄学史</span>
            </div>
            <div ref={navListRef} className="xuanshi-nav-list">
              {renderNavItem(SUBPAGES[0])}
              {NAV_SECTIONS.map(({ group, items }) => (
                <div className="xuanshi-nav-group" key={group} role="group" aria-label={group}>
                  <div className="xuanshi-nav-label" aria-hidden="true">{group}</div>
                  {items.map(renderNavItem)}
                </div>
              ))}
            </div>
          </div>
        </nav>}

        {/* 主舞台 */}
        <div ref={stageRef} className="xuanshi-stage" data-subpage={subpage}
          role="region" aria-label="玄学史正文" tabIndex={desktop ? 0 : undefined}>
          <div className="xuanshi-stage-inner">
            {renderSubpageContent()}
          </div>
        </div>
      </div>
    </div>
  );
};

export default XuanShiView;
