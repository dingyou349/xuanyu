import { baseModules } from "../components/module-form/moduleConstants";
import { parseJsonObject, pickEnum } from "../platform/boundarySchema";
import { ARCHIVE_MEMO_KINDS } from "./types";

export type WorkspaceViewMode = "card" | "table";
export type ProfileSortKey = "pinned" | "recent" | "updated" | "name";
export type ArchiveSortKey = "pinned" | "updated" | "created" | "name";

export interface ArchiveWorkspacePrefs {
  profileView: WorkspaceViewMode;
  profileSort: ProfileSortKey;
  archiveView: WorkspaceViewMode;
  archiveSort: ArchiveSortKey;
  railCollapsed: boolean;
}

const PREFS_KEY = "xuanyu.archive_workspace_prefs.v1";

const DEFAULT_PREFS: ArchiveWorkspacePrefs = {
  profileView: "card",
  profileSort: "pinned",
  archiveView: "card",
  archiveSort: "pinned",
  railCollapsed: false,
};

const WORKSPACE_VIEW_MODES = ["card", "table"] as const;
const PROFILE_SORT_KEYS = ["pinned", "recent", "updated", "name"] as const;
const ARCHIVE_SORT_KEYS = ["pinned", "updated", "created", "name"] as const;

export function readArchiveWorkspacePrefs(): ArchiveWorkspacePrefs {
  if (typeof window === "undefined") return { ...DEFAULT_PREFS };
  try {
    const parsed = parseJsonObject(localStorage.getItem(PREFS_KEY));
    if (!parsed) return { ...DEFAULT_PREFS };
    return {
      profileView: pickEnum(parsed.profileView, WORKSPACE_VIEW_MODES, DEFAULT_PREFS.profileView),
      profileSort: pickEnum(parsed.profileSort, PROFILE_SORT_KEYS, DEFAULT_PREFS.profileSort),
      archiveView: pickEnum(parsed.archiveView, WORKSPACE_VIEW_MODES, DEFAULT_PREFS.archiveView),
      archiveSort: pickEnum(parsed.archiveSort, ARCHIVE_SORT_KEYS, DEFAULT_PREFS.archiveSort),
      railCollapsed: Boolean(parsed.railCollapsed),
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function writeArchiveWorkspacePrefs(patch: Partial<ArchiveWorkspacePrefs>): ArchiveWorkspacePrefs {
  const next = { ...readArchiveWorkspacePrefs(), ...patch };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {}
  }
  return next;
}

const EXTRA_KIND_LABELS: Record<string, string> = {
  astrology: "西洋占星",
  bazi: "四柱八字",
  ziwei: "紫微斗数",
  qizhengkin: "七政四余",
  qizheng: "七政四余",
  qimen: "奇门遁甲",
  liuyao: "六爻卦占",
  guazhan: "六爻卦占",
  liureng: "大六壬",
  "liureng-gods": "大六壬",
  taiyi: "太乙神数",
  jinkou: "金口诀",
  tarot: "神秘学塔罗",
  india: "印度占星",
  vedic: "印度占星",
  germany: "汉堡派 / 辅盘",
  synastry: "双人合盘",
  relative: "合盘分析",
  relativechart: "合盘分析",
  direction: "星运推运",
  heluo: "河洛理数",
  zhengchuan: "正传大定",
  canping: "参评八字",
  tieban: "铁板神数",
  shaozi: "邵子神数",
  kinastro: "钦天四化",
  shusuan: "术数合参",
  fengshui: "堪舆风水",
  sanshi: "三式合一",
  yizhangjing: "达摩一掌经",
  xiaochengtu: "小成图",
  tongshefa: "统摄法",
  suzhan: "演禽宿占",
  cetian: "策天十八飞星",
  feigong: "飞宫小奇门",
  guice: "皇极轨策",
  xiaoliuren: "小六壬",
  lingqijing: "灵棋经",
  dice: "占星骰子",
  horary: "卜卦占星",
  election: "择日择时",
  zeri: "择日通书",
  mundane: "世俗占星",
  babylon: "巴比伦星占",
  egypt: "埃及星占",
  acg: "占星地图 ACG",
  planetarium: "3D 天文馆",
  geomancy: "地占术",
  calendar: "历典通书",
};

const MODULE_LABEL_MAP = new Map<string, string>([
  ...ARCHIVE_MEMO_KINDS.map((k) => [k.kind, k.label] as [string, string]),
  ...baseModules.map((m) => [m.kind, m.label] as [string, string]),
  ...Object.entries(EXTRA_KIND_LABELS),
]);

export function archiveKindLabel(kind: string): string {
  if (!kind) return "未知技法";
  const normalized = kind.trim().toLowerCase();
  return MODULE_LABEL_MAP.get(kind) ?? MODULE_LABEL_MAP.get(normalized) ?? kind;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

export function formatArchiveTime(input: string | number | null | undefined, nowMs = Date.now()): {
  relative: string;
  exact: string;
} {
  if (input === null || input === undefined || input === "") {
    return { relative: "—", exact: "" };
  }
  const ts = typeof input === "number" ? input : Date.parse(input);
  if (!Number.isFinite(ts)) {
    return { relative: String(input), exact: String(input) };
  }
  const d = new Date(ts);
  const exact = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const diffSec = Math.floor((nowMs - ts) / 1000);
  if (diffSec < 0) return { relative: exact, exact };
  if (diffSec < 60) return { relative: "刚刚", exact };
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return { relative: `${diffMin} 分钟前`, exact };
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return { relative: `${diffHour} 小时前`, exact };
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return { relative: `${diffDay} 天前`, exact };
  const diffMonth = Math.floor(diffDay / 30);
  if (diffMonth < 12) return { relative: `${diffMonth} 个月前`, exact };
  return { relative: exact.slice(0, 10), exact };
}
