import source from "./starqueRegistry.generated.json";
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import { buildReading } from "./engine/reading.js";
import { drawnFits } from "./engine/manualDraw.js";
import { getDeckCards } from "./engine/deckRegistry.js";
import { displayNameCn, displayNameEn, cardMeaning, correspondenceCell } from "./engine/cardSchema.js";
import { yesNo, quintessence } from "./engine/verdict.js";
import { computeTimingLines } from "./engine/timingMethods.js";
import { asRecord } from "./tarotRecordHelpers";
import {
  restoreSpreadMatrix,
  type SourceSpread,
  type SourceSpreadMatrix,
  type SourceSpreadPosition,
} from "./starqueMatrixLayouts";
import type {
  TarotBirthCardsData,
  TarotComboHint,
  TarotDisplayRow,
  TarotDraw,
  TarotQuintResult,
  TarotReadingRecord,
  TarotReadingSummary,
  TarotTimingData,
  TarotVerdictData,
} from "./tarotTypes";
export type { SourceSpread, SourceSpreadMatrix, SourceSpreadPosition };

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
export const STARQUE_SOURCE = source;
export const STARQUE_DECK_GROUPS = source.groups as unknown as {
  group: string;
  items: SourceDeck[];
}[];
export const STARQUE_DECKS = STARQUE_DECK_GROUPS.flatMap(group => group.items);
const STARQUE_SPREAD_GROUPS = source.spreadGroups;

const RAW_SPREADS = source.spreads as unknown as Record<string, SourceSpread>;
export const STARQUE_SPREADS: Record<string, SourceSpread> = Object.fromEntries(
  Object.entries(RAW_SPREADS).map(([id, spread]) => [id, restoreSpreadMatrix(id, spread)]),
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
  reading?: TarotReadingRecord | null,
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
export const READING_ONLY_TEXT = "该牌组暂不提供全文报告，下方为你展示逐牌解析与要点";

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
export type TarotDrawnEntry = { id: number; reversed: boolean };
export type NativeStarqueRequest = {
  deckId: string;
  spreadType: string;
  seed: string;
  settings: StarqueSettings;
  reportOptions: { clarifier: boolean };
  drawn?: TarotDrawnEntry[];
};
/** Native structured report block; nulls mean the original has no value. */
export interface NativeStarqueStructured {
  summary: TarotReadingSummary | null;
  verdict: TarotVerdictData | null;
  quint: TarotQuintResult | null;
  timing: TarotTimingData | null;
  comboHints: TarotComboHint[] | null;
  birthCards: TarotBirthCardsData | null;
  clarifier?: { cardId: number; name: string; meaning: string } | null;
}
export interface NativeStarqueResult {
  reading: TarotReadingRecord;
  reportPreview: string | null;
  endpoint: string;
  reportLevel: "complete-native-report" | "native-reading-only";
  structured: NativeStarqueStructured;
  displayRows?: TarotDisplayRow[];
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
  throw new Error("当前牌组暂不支持完整报告推算");
}
function structuredFrom(wrapper: Record<string, unknown>, reading: TarotReadingRecord):
  NativeStarqueStructured {
  const pick = (key: string): unknown => wrapper?.[key] ?? reading?.[key] ?? null;
  const clarifier = asRecord(pick("clarifier"));
  const verdict = asRecord(pick("verdict")) as TarotVerdictData | null;
  return {
    summary: asRecord(pick("summary")) as TarotReadingSummary | null,
    verdict,
    quint: (asRecord(pick("quint")) ?? asRecord(verdict?.quint)) as TarotQuintResult | null,
    timing: asRecord(pick("timing")) as TarotTimingData | null,
    comboHints: Array.isArray(pick("comboHints")) ? (pick("comboHints") as TarotComboHint[]) : null,
    birthCards: asRecord(pick("birthCards")) as TarotBirthCardsData | null,
    clarifier: typeof clarifier?.cardId === "number" && Number.isInteger(clarifier.cardId) &&
      typeof clarifier.name === "string" && typeof clarifier.meaning === "string"
      ? { cardId: clarifier.cardId, name: clarifier.name, meaning: clarifier.meaning }
      : null,
  };
}

export function validateNativeStarqueResult(payload: unknown, request: NativeStarqueRequest): NativeStarqueResult {
  const response = payload as { ResultCode?: number; Result?: Record<string, unknown> } | null;
  if (response?.ResultCode !== 0 || !response.Result) {
    throw new Error("当前牌组暂无法完成抽牌计算，请稍后重试");
  }
  const endpoint = nativeEndpoint(request.deckId);
  const wrapper = response.Result;
  const full = endpoint.endsWith("full-report") || endpoint === "tarot/complete-core-reading";
  const reading = (full ? asRecord(wrapper.reading) : wrapper) as TarotReadingRecord | null;
  if (!reading || reading.deckId !== request.deckId || reading.seed !== request.seed ||
    reading.spreadType !== request.spreadType || !Array.isArray(reading.draws)) {
    throw new Error("抽牌结果与本次牌阵设置不一致，请重新抽牌");
  }
  const spread = STARQUE_SPREADS[request.spreadType];
  if (!spread) throw new Error("缺失牌阵定义");
  // First reversal is variable count/optional no-reversal, opening-of-key uses its own operation pipeline.
  if (!["first_reversal", "opening_of_key"].includes(request.spreadType) &&
    reading.draws.length !== spread.count) {
    throw new Error("抽牌张数与当前牌阵不符，请重新抽牌");
  }
  const deck = sourceDeck(request.deckId);
  const poolSize = deck.count + (deck.caps.blank === true && request.settings.includeBlank ? 1 : 0);
  if (reading.draws.some((d: TarotDraw) =>
    typeof d?.cardId !== "number" || !Number.isInteger(d.cardId) || d.cardId < 0 || d.cardId >= poolSize ||
    !d.card || d.card.id !== d.cardId || typeof d.isReversed !== "boolean" ||
    typeof d.position?.label !== "string")) {
    throw new Error("牌面或牌位数据异常，请重新抽牌");
  }
  if (new Set(reading.draws.map((d: TarotDraw) => d.cardId)).size !== reading.draws.length) {
    throw new Error("抽牌结果出现重复牌，请重新抽牌");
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
    throw new Error("当前牌组完整报告暂不可用");
  }
  return { reading, reportPreview: report, endpoint,
    reportLevel: full ? "complete-native-report" : "native-reading-only",
    structured: structuredFrom(wrapper, reading),
    ...(Array.isArray(wrapper.displayRows) ? { displayRows: wrapper.displayRows as TarotDisplayRow[] } : {}) };
}
function buildPhysicalTarotResult(request: NativeStarqueRequest): NativeStarqueResult {
  const deck = sourceDeck(request.deckId);
  const eff = enforceSourceCaps(deck, request.settings, request.spreadType);
  const fit = drawnFits(request.deckId, request.spreadType, request.drawn, eff);
  if (!fit.ok) {
    throw new Error(fit.message || "实体牌录入不符合当前牌阵要求");
  }
  const reading = buildReading(request.deckId, request.spreadType, "", {
    ...eff,
    drawn: request.drawn,
  }) as TarotReadingRecord;
  const deckCards = getDeckCards(deck.id);
  const draws: TarotDraw[] = Array.isArray(reading.draws) ? reading.draws : [];
  const displayRows: TarotDisplayRow[] = draws.map((draw) => ({
    cardId: Number(draw.cardId),
    nameCn: displayNameCn(draw.card, deck) || draw.card?.name_cn || "",
    nameEn: displayNameEn(draw.card, deck) || draw.card?.name_en || "",
    meaning: cardMeaning(draw.card, Boolean(draw.isReversed), eff.meaningSystem, eff.reversalMode),
    correspondence: correspondenceCell(draw.card, deck, eff, deck.caps) || "",
    overlayMeaning: null,
  }));
  const verdict = deck.caps.readingMethod !== "lenormand" ? (yesNo(draws, eff.verdictMode) as TarotVerdictData | null) : null;
  const quint = deck.caps.readingMethod === "tarot" ? (quintessence(draws, deckCards, true, eff.quintMode) as TarotQuintResult | null) : null;
  const timingLines = computeTimingLines(reading, deckCards, eff.timingMethod, { unit: eff.timingUnit }) as string[];
  const previewLines = [
    "[牌阵综览]",
    `【${reading.deckTitle || deck.title}】${reading.spreadTitle || ""}（实体牌：按报出的牌面成阵）`,
    ...(request.settings.question ? [`占问主题：${request.settings.question}`] : []),
    "",
    "[逐牌详解]",
    ...draws.map((draw, idx) => {
      const row = displayRows[idx];
      const orient = draw.crossed ? "横置" : draw.isReversed ? "逆位" : "正位";
      return `${idx + 1}. ${draw.position?.label || `位 ${idx + 1}`}：${row?.nameCn || draw.card?.name_cn || ""}（${orient}）— ${row?.meaning || ""}`;
    }),
    ...(verdict ? ["", "[定局]", `结论：${verdict.verdict}${verdict.note ? `（${verdict.note}）` : ""}`] : []),
    ...(timingLines.length ? ["", "[应期参考]", ...timingLines] : []),
  ];
  return {
    reading,
    reportPreview: previewLines.join("\n"),
    endpoint: "tarot/physical-local",
    reportLevel: "complete-native-report",
    structured: {
      summary: reading.summary || null,
      verdict,
      quint,
      timing: timingLines.length ? { method: eff.timingMethod, lines: timingLines } : null,
      comboHints: null,
      birthCards: null,
      clarifier: null,
    },
    displayRows,
  };
}

export async function readNativeStarque(request: NativeStarqueRequest): Promise<NativeStarqueResult> {
  const deck = sourceDeck(request.deckId);
  if (!deck.caps.spreads.includes(request.spreadType) || !STARQUE_SPREADS[request.spreadType]) {
    throw new Error("该牌组不支持此牌阵");
  }
  if (Array.isArray(request.drawn) && request.drawn.length > 0) {
    return buildPhysicalTarotResult(request);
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
  return values.length?values.join("|"):"xuanyu-tarot-default";
}
