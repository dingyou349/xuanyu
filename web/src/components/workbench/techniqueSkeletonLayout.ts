export type SkeletonLayout =
  | "wheel" | "palaces" | "nine-palaces" | "four-pillars" | "hexagram"
  | "six-palaces" | "shield" | "cards" | "table" | "timeline" | "calendar" | "catalog" | "list"
  | "chat" | "form" | "reading" | "map" | "sky" | "multi-board" | "coins" | "dice" | "graph";

/** Minimal universal Apple geometry primitives powering all cold-start fallbacks. */
export type SkeletonPrimitive = "wheel" | "grid" | "table" | "cards" | "reading";

/** Describe the pending content independently of its translated title. */
export interface SkeletonSpec {
  kind?: string;
  variant?: string;
  directionTab?: string;
  page?: string;
  layout?: SkeletonLayout;
  /** Existing workbenches already own their settings and inspector. */
  scope?: "workspace" | "stage";
  columns?: number;
  rows?: number;
  itemCount?: number;
}

export interface SkeletonFallbackPreset {
  layout: SkeletonLayout;
  primitive: SkeletonPrimitive;
  cols: number;
  rows: number;
  count: number;
  ring?: boolean;
  composer?: boolean;
  workbench: boolean;
  sidebar: boolean;
  inspector: boolean;
}

const KIND_LAYOUTS: Record<string, SkeletonLayout> = {
  astrology: "wheel", bazi: "four-pillars", ziwei: "palaces", qimen: "nine-palaces",
  taiyi: "wheel", "liureng-gods": "palaces", liureng: "palaces", liuren: "palaces",
  qizheng: "wheel", qizhengkin: "wheel", india: "palaces", germany: "wheel",
  harmonic: "wheel", draconic: "wheel", relocation: "wheel", secondary: "wheel",
  synastry: "wheel", composite: "wheel", profection: "wheel", solararc: "wheel",
  solarreturn: "wheel", lunarreturn: "wheel", planetaryarc: "wheel", zodiacalrelease: "wheel",
  chart3d: "sky", planetarium: "sky", analysis: "reading", guazhan: "hexagram",
  calendar: "calendar", nongli: "calendar", fenzhi: "four-pillars", tarot: "cards",
  fengshui: "wheel", sanshi: "multi-board", zeri: "wheel", jinkou: "four-pillars",
  suzhan: "palaces", tongshefa: "table", "cetian-yiyu": "palaces", xianqin: "palaces",
  yizhangjing: "palaces", dongya: "wheel", zhufang: "wheel", shusuan: "reading",
  shaozi: "reading", tieban: "reading", fendjing: "reading", beiji: "reading",
  nanji: "reading", chunzi: "reading", canping: "table", heluo: "hexagram",
  zhengchuan: "reading", wangji: "hexagram", wuzhao: "reading", taixuan: "reading",
  jingjue: "reading", shenyishu: "reading", guice: "table", xiaoliuren: "six-palaces",
  xiaochengtu: "nine-palaces", feigong: "nine-palaces", geomancy: "shield",
  lingqijing: "coins", "auxiliary-gong12": "palaces", "auxiliary-pithy": "reading",
  "auxiliary-guasym": "catalog",
};

const ZERI_LAYOUTS: Record<string, SkeletonLayout> = {
  tianxing: "wheel", qimenzeri: "nine-palaces", huanglizeri: "calendar",
  bazizeri: "four-pillars", taiyizeri: "wheel", ziweizeri: "palaces",
  liurengzeri: "palaces", sanshizeri: "multi-board", qizhengzeri: "wheel", indiazeri: "palaces",
};

const DIRECTION_LAYOUTS: Record<string, SkeletonLayout> = {
  primarydirect: "table", jaynesprog: "wheel", vedicprog: "wheel", progressions: "wheel",
  distributions: "table", agepoint: "wheel", ephemeris: "table", returntimeline: "timeline",
  primarydirchart: "wheel", primarydirsphere: "sky", persiandirected: "wheel",
  planetaryarc: "wheel", profection: "wheel", solararc: "wheel", solarreturn: "wheel",
  lunarreturn: "wheel", givenyear: "wheel", firdaria: "table", decennials: "table",
  zodialrelease: "wheel", planetaryages: "timeline", yearsystem129: "table", balbillus: "table",
  triplicityrulers: "table", keypoints: "table", lunationphase: "timeline",
  prenatalsyzygy: "wheel", extrareturns: "table", neroman: "wheel", bezzafigure: "wheel",
  jayprofection: "wheel", michon: "wheel", timelords: "table",
};

const PAGE_LAYOUTS: Record<string, SkeletonLayout> = {
  home: "cards",
  community: "cards",
  lidian: "cards",
  ai: "chat",
  techniques: "catalog",
  profile: "list",
  history: "list",
  astrodata: "list",
  member: "catalog",
  planetarium: "sky",
  xuanshi: "reading",
  dianji: "cards",
  verify: "list",
  input: "form",
  help: "reading",
};

const WORKBENCH_LAYOUTS = new Set<SkeletonLayout>([
  "wheel", "palaces", "nine-palaces", "six-palaces", "shield", "four-pillars",
  "hexagram", "cards", "table", "timeline", "calendar", "map", "sky",
  "multi-board", "coins", "dice", "graph",
]);

const bounded = (value: number | undefined, fallback: number, max: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.max(1, Math.min(max, Math.round(value)))
    : fallback;

export function resolveSkeletonLayout(spec: SkeletonSpec): SkeletonLayout {
  if (spec.layout) return spec.layout;
  if (spec.page && PAGE_LAYOUTS[spec.page]) return PAGE_LAYOUTS[spec.page];
  if (spec.directionTab && DIRECTION_LAYOUTS[spec.directionTab]) return DIRECTION_LAYOUTS[spec.directionTab];
  if (spec.kind === "germany") {
    if (spec.variant === "acg") return "map";
    if (spec.variant === "dice") return "dice";
  }
  if (spec.kind === "synastry" && ["scoring", "ashtakoota"].includes(spec.variant ?? "")) return "table";
  if (spec.kind === "zeri" && spec.variant && ZERI_LAYOUTS[spec.variant]) return ZERI_LAYOUTS[spec.variant];
  return KIND_LAYOUTS[spec.kind ?? ""] ?? "reading";
}

/** Collapse all legacy layout names into 5 minimal, adaptive Apple geometry primitives. */
export function resolveSkeletonPreset(spec: SkeletonSpec): SkeletonFallbackPreset {
  const layout = resolveSkeletonLayout(spec);
  const scope = spec.scope ?? "workspace";
  const workbench = scope === "workspace" && !spec.page && WORKBENCH_LAYOUTS.has(layout);
  const sidebar = scope === "workspace" && (layout === "chat" || ((spec.page === "xuanshi" || spec.page === "dianji") && layout === "reading"));
  const inspector = workbench || (sidebar && layout === "chat");

  const base = { layout, workbench, sidebar, inspector };

  switch (layout) {
    case "wheel":
    case "sky":
    case "map":
    case "multi-board":
      return { ...base, primitive: "wheel", cols: 1, rows: 1, count: 1 };
    case "four-pillars":
      return { ...base, primitive: "grid", cols: 4, rows: 1, count: 4 };
    case "six-palaces":
      return { ...base, primitive: "grid", cols: 3, rows: 2, count: 6 };
    case "nine-palaces":
      return { ...base, primitive: "grid", cols: 3, rows: 3, count: 9 };
    case "palaces":
      return { ...base, primitive: "grid", cols: 4, rows: 4, count: 12, ring: true };
    case "calendar":
      return { ...base, primitive: "grid", cols: 7, rows: 5, count: 35 };
    case "shield":
      return { ...base, primitive: "grid", cols: 4, rows: 4, count: 16 };
    case "hexagram":
      return { ...base, primitive: "grid", cols: 2, rows: 1, count: 2 };
    case "coins":
      return { ...base, primitive: "grid", cols: 4, rows: 3, count: 12 };
    case "dice":
      return { ...base, primitive: "grid", cols: 3, rows: 1, count: 3 };
    case "table":
    case "timeline":
    case "graph":
      return {
        ...base,
        primitive: "table",
        cols: bounded(spec.columns, layout === "timeline" ? 3 : 6, 12),
        rows: bounded(spec.rows, layout === "timeline" ? 6 : 8, 12),
        count: 0,
      };
    case "cards":
    case "catalog":
    case "list":
      return {
        ...base,
        primitive: "cards",
        cols: layout === "list" ? 1 : 3,
        rows: 1,
        count: bounded(spec.itemCount, layout === "catalog" ? 6 : layout === "list" ? 5 : 3, 18),
      };
    case "chat":
      return { ...base, primitive: "reading", cols: 1, rows: 3, count: 3, composer: true };
    default:
      return { ...base, primitive: "reading", cols: 1, rows: 3, count: 3 };
  }
}
