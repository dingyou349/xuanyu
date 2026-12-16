import type { TarotCardDefinition } from "./tarotData";

export interface SpreadPosition {
  card: TarotCardDefinition;
  isReversed: boolean;
  positionLabel: string;
}

export interface TarotStats {
  wands: number;
  cups: number;
  swords: number;
  pentacles: number;
  major: number;
  court: number;
  fire: number;
  water: number;
  air: number;
  earth: number;
  upright: number;
  reversed: number;
  yang: number;
  yin: number;
  majorPercent: number;
  dominantElement: string;
  lackingText: string;
}

export interface TarotSchoolVariant {
  nameZh: string;
  nameEn: string;
  numeral: string;
}

export interface TarotCardManualMeanings {
  up?: string;
  rev?: string;
  [key: string]: unknown;
}

export interface TarotCardRecord {
  id?: number | string;
  sid?: string;
  name_cn?: string;
  name_en?: string;
  arcana?: string;
  suit?: string;
  court?: string;
  number?: number;
  element?: string;
  hebrew?: string;
  astro?: string;
  astrology?: unknown;
  symbol?: string;
  polarity?: number;
  decanTitle?: string;
  decanPlanet?: string;
  decanSign?: string;
  keywords?: unknown[];
  keywords_upright?: unknown[];
  keywords_reversed?: unknown[];
  meaningsManual?: TarotCardManualMeanings | null;
  [key: string]: unknown;
}

export interface TarotCardHolder {
  card?: TarotCardRecord | null;
  cardId?: number;
  isReversed?: boolean;
  crossed?: boolean;
  [key: string]: unknown;
}

export interface TarotDrawPosition {
  i?: number;
  key?: string;
  label?: string;
  meaning?: string;
  x?: number;
  y?: number;
  row?: number;
  col?: number;
  crossFixed?: boolean;
  alwaysUpright?: boolean;
  [key: string]: unknown;
}

export interface TarotDrawDignity {
  strength?: string;
  [key: string]: unknown;
}

export interface TarotDrawOverlay {
  card?: TarotCardRecord | null;
  isReversed?: boolean;
  crossed?: boolean;
  [key: string]: unknown;
}

export interface TarotDraw {
  cardId?: number;
  card?: TarotCardRecord | null;
  isReversed?: boolean;
  crossed?: boolean;
  position?: TarotDrawPosition | null;
  dignity?: TarotDrawDignity | null;
  overlay?: TarotDrawOverlay | null;
  [key: string]: unknown;
}

export interface TarotDisplayRow {
  cardId: number;
  nameCn: string;
  nameEn: string;
  meaning: string;
  correspondence: string;
  overlayMeaning: string | null;
}

export interface TarotSummarySuitCounts {
  wands?: number;
  cups?: number;
  swords?: number;
  pentacles?: number;
  [key: string]: unknown;
}

export interface TarotSummaryElementCounts {
  fire?: number;
  water?: number;
  air?: number;
  earth?: number;
  [key: string]: unknown;
}

export interface TarotElementInteraction {
  improve?: string[];
  worsen?: string[];
  missing?: string[];
  [key: string]: unknown;
}

export interface TarotPlanetGroup {
  cn?: string;
  count?: number;
  theme?: string;
  [key: string]: unknown;
}

export interface TarotSignGroup {
  cn?: string;
  count?: number;
  brief?: string;
  [key: string]: unknown;
}

export interface TarotReadingSummary {
  total?: number;
  majors?: number;
  courts?: number;
  reversed?: number;
  suitCount?: TarotSummarySuitCounts | null;
  elemCount?: TarotSummaryElementCounts | null;
  domElement?: string;
  domElementCn?: string;
  majorRatioNote?: string;
  reversalDiagnosis?: { note?: string; [key: string]: unknown } | null;
  activePassive?: { yang?: number; yin?: number; verdict?: string; [key: string]: unknown } | null;
  repeats?: Record<string, unknown> | null;
  modeCount?: Record<string, unknown> | null;
  planetGroups?: TarotPlanetGroup[] | unknown;
  signGroups?: TarotSignGroup[] | unknown;
  oddEven?: { odd?: number; even?: number; [key: string]: unknown } | null;
  phaseTally?: Record<string, unknown> | null;
  elementInteraction?: TarotElementInteraction | null;
  [key: string]: unknown;
}

export interface TarotQuintResult {
  card: TarotCardRecord;
  cardId?: number | null;
  number?: number;
  mode?: string;
  [key: string]: unknown;
}

export interface TarotTheosophicalSlot {
  card?: TarotCardRecord | null;
  cardId?: number | null;
  number?: number;
  [key: string]: unknown;
}

export interface TarotVerdictData {
  label?: string;
  verdict?: string;
  mode?: string;
  score?: number | string;
  note?: string;
  quintMode?: string;
  quint?: TarotQuintResult | null;
  theosophical?: Record<string, TarotTheosophicalSlot | null | undefined> | null;
  [key: string]: unknown;
}

export interface TarotTimingData {
  method?: string;
  label?: string;
  lines: string[];
  [key: string]: unknown;
}

export interface TarotComboHint {
  theme?: string;
  matched?: unknown[];
  hint?: string;
  guard?: string;
  [key: string]: unknown;
}

export interface TarotBirthCardSlot {
  card: TarotCardRecord;
  number?: number | string;
  year?: number | string;
  [key: string]: unknown;
}

export interface TarotBirthCardsData {
  personality: TarotBirthCardSlot;
  soul?: TarotBirthCardSlot | null;
  year?: TarotBirthCardSlot | null;
  [key: string]: unknown;
}

export interface TarotClarifierData {
  cardId: number;
  name: string;
  meaning: string;
}

export interface TarotGrandTableauAnchor {
  idx: number;
  row: number;
  col: number;
  [key: string]: unknown;
}

export interface TarotGrandTableauHouse {
  pos?: number | string;
  house?: string;
  read?: string;
  [key: string]: unknown;
}

export interface TarotGrandTableauData {
  cols?: number;
  man?: TarotGrandTableauAnchor | null;
  woman?: TarotGrandTableauAnchor | null;
  manName?: string;
  womanName?: string;
  manLines?: Record<string, string[] | undefined> | null;
  manKnight?: string[];
  corners?: string[];
  houses?: TarotGrandTableauHouse[];
  [key: string]: unknown;
}

export interface TarotLenormandData {
  kind?: string;
  pair?: unknown;
  box9?: {
    center?: TarotCardRecord | null;
    around?: Array<TarotCardRecord | null | undefined>;
    [key: string]: unknown;
  } | null;
  gt?: TarotGrandTableauData | null;
  [key: string]: unknown;
}

export interface TarotPairsData {
  majors?: Array<{ name?: string; text?: string; decNote?: string; [key: string]: unknown }>;
  adjacent?: Array<{
    a?: string;
    b?: string;
    relation?: string;
    couple?: string;
    gaze?: string;
    [key: string]: unknown;
  }>;
  couples?: Array<{ a?: string; b?: string; text?: string; [key: string]: unknown }>;
  [key: string]: unknown;
}

export interface TarotOpeningChainItem {
  card?: TarotCardRecord | null;
  isReversed?: boolean;
  [key: string]: unknown;
}

export interface TarotOpeningPair {
  a?: TarotCardRecord | null;
  b?: TarotCardRecord | null;
  strength?: string;
  [key: string]: unknown;
}

export interface TarotOpeningOperation {
  op?: number;
  name?: string;
  pileIndex?: number;
  pileLabel?: string;
  pileSize?: number;
  chain?: TarotOpeningChainItem[];
  pairs?: TarotOpeningPair[];
  [key: string]: unknown;
}

export interface TarotOpeningData {
  error?: string;
  operations?: TarotOpeningOperation[];
  op5?: { name?: string; summary?: string; [key: string]: unknown } | null;
  [key: string]: unknown;
}

export interface TarotFirstReversalData {
  error?: string;
  count?: number;
  level?: string;
  note?: string;
  [key: string]: unknown;
}

export interface TarotReadingRecord {
  deckId?: string;
  deckTitle?: string;
  spreadType?: string;
  spreadTitle?: string;
  seed?: string;
  manual?: boolean;
  question?: string;
  draws?: TarotDraw[];
  settings?: Record<string, unknown> | null;
  summary?: TarotReadingSummary | null;
  verdict?: TarotVerdictData | null;
  quint?: TarotQuintResult | null;
  timing?: TarotTimingData | null;
  comboHints?: TarotComboHint[] | null;
  birthCards?: TarotBirthCardsData | null;
  clarifier?: TarotClarifierData | null;
  significator?: TarotCardHolder | null;
  cutCard?: TarotCardHolder | null;
  bottomCard?: TarotCardHolder | null;
  firstReversal?: TarotFirstReversalData | null;
  pairs?: TarotPairsData | null;
  lenormand?: TarotLenormandData | null;
  ook?: TarotOpeningData | null;
  restIds?: number[];
  [key: string]: unknown;
}

export interface TarotDailyLogEntry {
  d?: string;
  deck?: string;
  sid?: string;
  rev?: boolean;
  [key: string]: unknown;
}

export interface TarotDailyTopCard {
  name: string;
  count: number;
  [key: string]: unknown;
}
