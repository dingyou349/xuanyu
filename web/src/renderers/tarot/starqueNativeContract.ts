import source from "./starqueRegistry.generated.json";
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";

export interface SourceDeck {
  id: string;
  title: string;
  count: number;
  caps: {
    spreads: string[];
    readingMethod: string;
    reversals?: boolean;
    dignities?: boolean;
    variant?: boolean;
    significator?: boolean;
    numOverride?: boolean;
    ook?: boolean;
    blank?: boolean;
    colorScale?: boolean;
    etteillaDual?: boolean;
    dummett?: boolean;
  };
  usesReversals: boolean;
  dignities: boolean;
  variant: string;
  nameKey: string;
  meaningDefault: string;
  summary: string;
}
export interface SourceSpreadPosition {
  i: number; key: string; label: string; meaning: string;
  x?: number; y?: number; row?: number; col?: number;
  crossFixed: boolean; alwaysUpright: boolean;
}
export interface SourceSpreadMatrix {
  cols: number;
  rowLabels: string[];
  colLabels?: string[];
}
export interface SourceSpread {
  label: string;
  count: number;
  fixedCenter?: string;
  positions: SourceSpreadPosition[];
  layout?: "matrix";
  matrix?: SourceSpreadMatrix;
}

export const STARQUE_SOURCE = source;
export const STARQUE_DECK_GROUPS = source.groups as unknown as {
  group: string;
  items: SourceDeck[];
}[];
export const STARQUE_DECKS = STARQUE_DECK_GROUPS.flatMap(group => group.items);
export const STARQUE_SPREAD_GROUPS = source.spreadGroups;

/* The generated registry intentionally keeps only source card/position facts and
 * strips the presentation-only `layout`/`matrix` fields. Restore the original
 * matrix tables here so the frontend never invents a layout at render time. */
const MATRIX_LAYOUTS: Record<string, {
  matrix: SourceSpreadMatrix;
  at: (index: number) => { row: number; col: number };
}> = {
  annual: {
    matrix: { cols: 4, rowLabels: ["年度主题", "一–四月", "五–八月", "九–十二月"] },
    at: (i) => i === 0 ? { row: 0, col: 0 }
      : { row: 1 + Math.floor((i - 1) / 4), col: (i - 1) % 4 },
  },
  problem_solving9: {
    matrix: { cols: 3, rowLabels: ["界定", "描述", "出路", "愿望"] },
    at: (i) => {
      const cells = [[0, 0], [0, 1], [1, 0], [1, 1], [1, 2],
        [2, 0], [2, 1], [2, 2], [3, 1]];
      const [row, col] = cells[i] || [0, 0];
      return { row, col };
    },
  },
  world15: {
    matrix: {
      cols: 3,
      rowLabels: ["本质·高我", "智力(鹰)", "情感(天使)", "性/创造(狮)", "物质(牛)"],
    },
    at: (i) => ({ row: Math.floor(i / 3), col: i % 3 }),
  },
  hero22: {
    matrix: {
      cols: 5,
      rowLabels: ["本质(首尾)", "智力(头)", "情感(心)", "性/创造(盆)", "物质(足)"],
      colLabels: ["现状", "内在障碍", "外在障碍", "钥匙/盟友", "目标"],
    },
    at: (i) => i < 2 ? { row: 0, col: i === 0 ? 0 : 4 }
      : { row: 1 + Math.floor((i - 2) / 5), col: (i - 2) % 5 },
  },
  choice22: {
    matrix: {
      cols: 5,
      rowLabels: ["本质(首尾)", "智力", "情感", "性/创造", "物质"],
      colLabels: ["承受·一", "承受·二", "现状", "主动·一", "主动·二"],
    },
    at: (i) => i < 2 ? { row: 0, col: i === 0 ? 0 : 4 }
      : { row: 1 + Math.floor((i - 2) / 5), col: (i - 2) % 5 },
  },
  latent26: {
    matrix: {
      cols: 5,
      rowLabels: ["意念/灵感(火)", "感受/幻想(水)", "头脑/态度(风)",
        "物质/结果(土)", "潜在动机", "更深之因"],
      colLabels: ["遥远过去", "最近过去", "现在", "将临未来", "更远未来"],
    },
    at: (i) => i < 25 ? { row: Math.floor(i / 5), col: i % 5 } : { row: 5, col: 2 },
  },
  calendar31: {
    matrix: { cols: 7, rowLabels: ["一", "二", "三", "四", "五"] },
    at: (i) => ({ row: Math.floor(i / 7), col: i % 7 }),
  },
};
const RAW_SPREADS = source.spreads as unknown as Record<string, SourceSpread>;
function restoreMatrix(id: string, spread: SourceSpread): SourceSpread {
  const spec = MATRIX_LAYOUTS[id];
  if (!spec) return spread;
  return {
    ...spread,
    layout: "matrix",
    matrix: spec.matrix,
    positions: spread.positions.map((position, index) => ({
      ...position, ...spec.at(index),
    })),
  };
}
export const STARQUE_SPREADS: Record<string, SourceSpread> = Object.fromEntries(
  Object.entries(RAW_SPREADS).map(([id, spread]) => [id, restoreMatrix(id, spread)]),
);

export function sourceDeck(id: string): SourceDeck {
  const deck = STARQUE_DECKS.find(d => d.id === id);
  if (!deck) throw new Error("不包含该牌组：" + id);
  return deck;
}
export function availableSpreads(deck: SourceDeck) {
  return STARQUE_SPREAD_GROUPS.map(group => ({
    group: group.group,
    items: group.items.filter(id => deck.caps.spreads.includes(id))
      .map(id => ({ id, ...STARQUE_SPREADS[id] }))
      .filter(item => Boolean(item.label)),
  })).filter(group => group.items.length > 0);
}
export type NativeStarqueTab =
  | "overview" | "positions" | "meanings" | "synthesis" | "verdict"
  | "birthcards" | "lenormand" | "ook" | "pairs" | "daily";
export const SOURCE_TABS: { key: NativeStarqueTab; label: string }[] = [
  { key: "overview", label: "总览" },
  { key: "positions", label: "牌位" },
  { key: "meanings", label: "牌义" },
  { key: "synthesis", label: "综合" },
  { key: "pairs", label: "对读" },
  { key: "lenormand", label: "组合读法" },
  { key: "verdict", label: "定局" },
  { key: "ook", label: "开钥" },
  { key: "birthcards", label: "生命牌" },
  { key: "daily", label: "日课" },
];

/**
 * The original TarotMain TabPane gating, recovered from the 1114–1120 block:
 * - 对读 / 生命牌 / 日课 exist only for `readingMethod === "tarot"`;
 * - 组合读法 exists only for Lenormand-family decks;
 * - 定局 is hidden for the Lenormand family;
 * - 开钥 exists only when the actual reading used the opening_of_key spread.
 * Tabs that fail these conditions are not rendered at all (no dead tabs).
 */
export function sourceTabsFor(
  deck: SourceDeck,
  reading?: Record<string, any> | null,
  spreadId?: string,
): { key: NativeStarqueTab; label: string }[] {
  const method = deck.caps.readingMethod;
  // Use the actual reading when present; before the first draw the selected
  // spread still determines whether 开钥 is a valid tab.
  const spreadType = reading?.spreadType || spreadId;
  return SOURCE_TABS.filter((tab) => {
    switch (tab.key) {
      case "pairs":
      case "birthcards":
      case "daily":
        return method === "tarot";
      case "lenormand":
        return method === "lenormand";
      case "verdict":
        return method !== "lenormand";
      case "ook":
        return spreadType === "opening_of_key";
      default:
        return true;
    }
  });
}

/** No registered deck currently lacks a native text report. */
export const READING_ONLY_DECK_IDS: readonly string[] = [];
const READING_ONLY_DECK_SET = new Set<string>(READING_ONLY_DECK_IDS);
export function isReadingOnlyDeck(deckId: string): boolean {
  return READING_ONLY_DECK_SET.has(deckId);
}
export const READING_ONLY_TEXT = "未取数：该牌组无完整文本报告，结构化字段以原生 Rust 为准";

/** Actual number of source spreads enabled for this deck (used by 「更多 N 阵」). */
export function sourceSpreadCount(deck: SourceDeck): number {
  return deck.caps.spreads.filter((id) => Boolean(STARQUE_SPREADS[id])).length;
}


export type StarqueSettings = {
  question: string; reversals: boolean; reversalGen: string;
  showBottomCard: boolean; showCutCard: boolean; majorsOverlay: boolean;
  timingMethod: string; timingUnit: string; meaningSystem: string;
  reversalMode: string; dignities: boolean; variant: string;
  showCorrespondences: boolean; includeBlank: boolean;
  courtElementSystem: string; courtZodiacSystem: string; edVersion: string;
  astroModern: boolean; suitElementSwap: boolean; crossingUpright: boolean;
  ookTable: string; dummettOrder: string; verdictMode: string; quintMode: string;
  sig: { mode: string; gender: string; age: number | null; sign: string; manualId: string };
  birth: { year: string; month: string; day: string; refYear: string };
};
export function originalDefaults(deck: SourceDeck): StarqueSettings {
  return {
    question: "", reversals: deck.usesReversals, reversalGen: "shuffle",
    showBottomCard: false, showCutCard: false, majorsOverlay: false,
    timingMethod: "suit_unit", timingUnit: "周",
    meaningSystem: deck.meaningDefault, reversalMode: "stored",
    dignities: deck.dignities, variant: deck.variant,
    showCorrespondences: deck.variant === "B" || deck.dignities,
    includeBlank: false, courtElementSystem: "gd",
    courtZodiacSystem: "gd_span", edVersion: "modern",
    astroModern: false, suitElementSwap: false, crossingUpright: true,
    ookTable: "standard", dummettOrder: "C", verdictMode: "majority", quintMode: "standard",
    sig: { mode: "none", gender: "male", age: 30, sign: "", manualId: "wands_king" },
    birth: { year:"",month:"",day:"",refYear:"" },
  };
}
export function enforceSourceCaps(deck: SourceDeck, settings: StarqueSettings, spreadId: string) {
  return {
    ...settings,
    // Original JS source engine uses the names reversals/dignities.
    reversals: deck.caps.reversals === true && settings.reversals,
    dignities: deck.caps.dignities === true && settings.dignities,
    majorsOverlay: settings.majorsOverlay && (STARQUE_SPREADS[spreadId]?.count || 0) >= 4,
    includeBlank: deck.caps.blank === true && settings.includeBlank,
    showCorrespondences: deck.caps.variant === true && settings.showCorrespondences,
  };
}
export type NativeStarqueRequest = {
  deckId: string;
  spreadType: string;
  seed: string;
  settings: StarqueSettings;
  reportOptions: { clarifier: boolean };
};
/** Native structured report block; nulls mean the original has no value. */
export interface NativeStarqueStructured {
  summary: Record<string, any> | null;
  verdict: Record<string, any> | null;
  quint: Record<string, any> | null;
  timing: Record<string, any> | null;
  comboHints: any[] | null;
  birthCards: Record<string, any> | null;
  clarifier?: { cardId: number; name: string; meaning: string } | null;
}
export interface NativeStarqueResult {
  reading: Record<string, any>;
  reportPreview: string | null;
  endpoint: string;
  reportLevel: "complete-native-report" | "native-reading-only";
  structured: NativeStarqueStructured;
  displayRows?: { cardId: number; nameCn: string; nameEn: string; meaning: string;
    correspondence: string; overlayMeaning: string | null }[];
}
const FULL_CORE = ["rws", "tdm", "thoth", "golden_dawn"];
const ORACLE_36 = ["lenormand", "kipper"];
const ORACLE_52 = ["sibilla", "cartomancy"];
const HISTORICAL = ["visconti", "minchiate"];
const CONTINENTAL = ["wirth", "egyptian"];
export function nativeEndpoint(deckId: string) {
  sourceDeck(deckId);
  if (FULL_CORE.includes(deckId)) return "tarot/complete-core-reading";
  if (deckId === "bota") return "tarot/bota-full-report";
  if (deckId === "etteilla") return "tarot/etteilla-full-report";
  if (ORACLE_36.includes(deckId)) return "tarot/oracle36-full-report";
  if (ORACLE_52.includes(deckId)) return "tarot/oracle52-full-report";
  if (HISTORICAL.includes(deckId) || CONTINENTAL.includes(deckId)) return "tarot/historical-full-report";
  throw new Error("该牌系没有可用的原生 Rust 路由");
}
export function structuredFrom(wrapper: Record<string, any>, reading: Record<string, any>):
  NativeStarqueStructured {
  const pick = (key: string) => wrapper?.[key] ?? reading?.[key] ?? null;
  const clarifier = pick("clarifier");
  return {
    summary: pick("summary"),
    verdict: pick("verdict"),
    quint: pick("quint") ?? pick("verdict")?.quint ?? null,
    timing: pick("timing"),
    comboHints: pick("comboHints"),
    birthCards: pick("birthCards"),
    clarifier: Number.isInteger(clarifier?.cardId) && typeof clarifier?.name === "string" &&
      typeof clarifier?.meaning === "string"
      ? { cardId: clarifier.cardId, name: clarifier.name, meaning: clarifier.meaning }
      : null,
  };
}

export function validateNativeStarqueResult(payload: unknown, request: NativeStarqueRequest): NativeStarqueResult {
  const response = payload as { ResultCode?: number; Result?: Record<string, any> } | null;
  if (response?.ResultCode !== 0 || !response.Result) {
    throw new Error("塔罗 Rust 后端请求失败");
  }
  const endpoint = nativeEndpoint(request.deckId);
  const wrapper = response.Result;
  const full = endpoint.endsWith("full-report") || endpoint === "tarot/complete-core-reading";
  const reading = full ? wrapper.reading : wrapper;
  if (!reading || reading.deckId !== request.deckId || reading.seed !== request.seed ||
    reading.spreadType !== request.spreadType || !Array.isArray(reading.draws)) {
    throw new Error("原生塔罗返回的牌组、种子或牌阵不匹配");
  }
  const spread = STARQUE_SPREADS[request.spreadType];
  if (!spread) throw new Error("缺失牌阵定义");
  // First reversal is variable count/optional no-reversal, opening-of-key uses its own operation pipeline.
  if (!["first_reversal", "opening_of_key"].includes(request.spreadType) &&
    reading.draws.length !== spread.count) {
    throw new Error("原生塔罗牌阵数量与牌阵定义不符");
  }
  const deck = sourceDeck(request.deckId);
  const poolSize = deck.count + (deck.caps.blank === true && request.settings.includeBlank ? 1 : 0);
  if (reading.draws.some((d: any) =>
    !Number.isInteger(d?.cardId) || d.cardId < 0 || d.cardId >= poolSize ||
    !d.card || d.card.id !== d.cardId || typeof d.isReversed !== "boolean" ||
    typeof d.position?.label !== "string")) {
    throw new Error("原生塔罗牌义或位置结构不合法");
  }
  if (new Set(reading.draws.map((d: any) => d.cardId)).size !== reading.draws.length) {
    throw new Error("原生塔罗出现重复牌");
  }
  const report = full && typeof wrapper.reportPreview === "string" && wrapper.reportPreview.length > 0
    ? wrapper.reportPreview : null;
  const flag = endpoint === "tarot/complete-core-reading" ? "completeCoreReportAvailable"
    : endpoint === "tarot/bota-full-report" ? "completeBotaReportAvailable"
    : endpoint === "tarot/etteilla-full-report" ? "completeEtteillaReportAvailable"
    : endpoint === "tarot/historical-full-report" ? "completeHistoricalReportAvailable"
    : endpoint === "tarot/oracle36-full-report" ? "completeOracle36ReportAvailable"
    : endpoint === "tarot/oracle52-full-report" ? "completeOracle52ReportAvailable" : "";
  if (full && (!report || wrapper[flag] !== true)) {
    throw new Error("原生牌系完整报告尚不可用");
  }
  return { reading, reportPreview: report, endpoint,
    reportLevel: full ? "complete-native-report" : "native-reading-only",
    structured: structuredFrom(wrapper, reading),
    ...(Array.isArray(wrapper.displayRows) ? { displayRows: wrapper.displayRows } : {}) };
}
export async function readNativeStarque(request: NativeStarqueRequest): Promise<NativeStarqueResult> {
  const deck = sourceDeck(request.deckId);
  if (!deck.caps.spreads.includes(request.spreadType) || !STARQUE_SPREADS[request.spreadType]) {
    throw new Error("该牌组不支持此牌阵");
  }
  // Desktop and web share the same contract: the bridge calls the in-process
  // Tauri command under Tauri, or POSTs /api/v1/predict/native in a browser.
  const endpoint = nativeEndpoint(request.deckId);
  const payload = await invokeUniversalBackendRpc<unknown>(endpoint, {
    ...request, settings: enforceSourceCaps(deck, request.settings, request.spreadType),
  });
  return validateNativeStarqueResult(payload, request);
}
/** Exact original StarQue birth-seed field ordering for contract tests. */
export function sourceBirthSeed(fields:Record<string,string>) {
  const values=["name","date","time","lat","lon"].map(k=>fields[k]||"").filter(Boolean);
  return values.length?values.join("|"):"horosa-tarot-default";
}
