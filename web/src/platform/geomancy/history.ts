import {
  GEOMANCY_GRANULAR, GEOMANCY_QUESTION_HOUSES, GEOMANCY_QUESTION_TYPES,
  GEOMANCY_SCOPES, GEOMANCY_TRADITIONS, GEOMANCY_ZODIACS,
} from "./options";
import { planetaryResultMatches } from "./planetary";
import { parseCastSeed } from "../castRandom";
import { projectionResultMatches } from "./projection";
import { hakataResultMatches } from "./hakata";
import { sikidyResultMatches } from "./sikidy";
import { ifaResultMatches } from "./ifa";

// The reference uses this registered user-data key. Do not clear malformed
// values or other keys on quota errors: they may contain the user's only copy.
export const GEOMANCY_HISTORY_KEY = "horosaGeomancyHistory";
export const GEOMANCY_HISTORY_VISIBLE_MAX = 30;

type JsonRecord = Record<string, unknown>;
export type GeomancyHistoryState = {
  entries: unknown[];
  status: "ready" | "invalid" | "unavailable" | "write-failed";
};

const record = (value: unknown): JsonRecord | null =>
  value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : null;
const choice = (value: unknown, options: { value: string }[]) =>
  typeof value === "string" && options.some((option) => option.value === value);

function storage(): Storage | null {
  try { return typeof window === "undefined" ? null : window.localStorage; }
  catch { return null; }
}

export function readGeomancyHistory(): GeomancyHistoryState {
  const target = storage();
  if (!target) return { entries: [], status: "unavailable" };
  try {
    const raw = target.getItem(GEOMANCY_HISTORY_KEY);
    if (raw === null) return { entries: [], status: "ready" };
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? { entries: parsed, status: "ready" } : { entries: [], status: "invalid" };
  } catch (error) {
    return { entries: [], status: error instanceof SyntaxError ? "invalid" : "unavailable" };
  }
}

// Preserve decimal strings: JS numbers outside its safe range cannot recover
// the parity of the original 64-bit integer used by the casting engine.
function castNumbers(value: unknown): string[] | null {
  const parts: unknown[] = typeof value === "string"
    ? value.trim().split(/[\s,，、]+/).filter(Boolean) : Array.isArray(value) ? value : [];
  if (parts.length !== 16) return null;
  const result: string[] = [];
  for (const item of parts) {
    if (typeof item === "number" && (!Number.isSafeInteger(item) || item < 1)) return null;
    const text = typeof item === "number" || typeof item === "string" ? String(item).trim() : "";
    if (!/^\d+$/.test(text)) return null;
    try {
      const n = BigInt(text);
      if (n < 1n || n > 9223372036854775807n) return null;
      result.push(n.toString());
    } catch { return null; }
  }
  return result;
}

function source(value: JsonRecord): { seed: number | string; method: string; numbers: string[] | null } | null {
  const seed = parseCastSeed(value.seed, 2147483647);
  if (seed === null) return null;
  const rawMethod = value.castMethod;
  const numbers = castNumbers(value.castNumbers);
  const method = rawMethod === "random" ? "rng" : rawMethod === "time_seed" ? "time"
    : rawMethod == null || rawMethod === "" ? (numbers ? "numbers" : "manual") : rawMethod;
  if (typeof method !== "string" || !["manual", "rng", "time", "numbers", "dice", "coins", "sand", "tablets"].includes(method)) return null;
  if (method === "numbers" && !numbers) return null;
  return { seed, method, numbers: method === "numbers" ? numbers : null };
}

export type GeomancyReplay = { options: Record<string, unknown>; method: string; seed: number | string; numbers: string[] | null };

/** Accept reference records only when all options needed for a faithful replay are supported. */
export function geomancyHistoryReplay(value: unknown): { replay: GeomancyReplay | null; reason?: string } {
  const entry = record(value), cast = entry && source(entry);
  if (!entry || !cast) return { replay: null, reason: "起卦来源不完整，暂不能回放" };
  const planetaryChart = entry.planetaryChart ?? false, planetaryChartZodiac = entry.planetaryChartZodiac ?? "classical";
  const planetaryChartNodes = entry.planetaryChartNodes ?? false, planetaryChartExtras = entry.planetaryChartExtras ?? false;
  if (typeof planetaryChart !== "boolean" || !["classical", "planetary_alt"].includes(String(planetaryChartZodiac))
      || typeof planetaryChartZodiac !== "string" || typeof planetaryChartNodes !== "boolean" || typeof planetaryChartExtras !== "boolean") {
    return { replay: null, reason: "行星地占盘选项无效，暂不能回放" };
  }
  const rawTurn = entry.turnTo;
  const turn = rawTurn == null ? undefined : typeof rawTurn === "number" ? rawTurn
    : typeof rawTurn === "string" && /^\d+$/.test(rawTurn) ? Number(rawTurn) : NaN;
  if (turn !== undefined && (!Number.isInteger(turn) || turn < 1 || turn > 12)) {
    return { replay: null, reason: "转宫无效，暂不能回放" };
  }
  const tradition = entry.tradition ?? "european_classical";
  const scope = entry.readingScope ?? "L3", zodiac = entry.zodiacSystem ?? "classical";
  const qType = entry.questionType ?? "custom";
  if (!choice(tradition, GEOMANCY_TRADITIONS) || !choice(scope, GEOMANCY_SCOPES)
      || !choice(zodiac, GEOMANCY_ZODIACS) || !choice(qType, GEOMANCY_QUESTION_TYPES)) {
    return { replay: null, reason: "包含当前暂不支持的流派或选项" };
  }
  if (entry.question != null && (typeof entry.question !== "string" || entry.question.length > 1000)) {
    return { replay: null, reason: "问题内容无效，暂不能回放" };
  }
  const fallbackHouse = GEOMANCY_QUESTION_HOUSES[qType as string] ?? 1;
  const house = entry.quesitedHouse == null ? fallbackHouse : Number(entry.quesitedHouse);
  if (!Number.isInteger(house) || house < 1 || house > 12) return { replay: null, reason: "所问宫无效，暂不能回放" };
  const granular = entry.granular == null ? {} : record(entry.granular);
  if (!granular) return { replay: null, reason: "传本覆盖无效，暂不能回放" };
  if (Object.keys(granular).some((key) => !GEOMANCY_GRANULAR.some((field) => field.key === key))) {
    return { replay: null, reason: "包含当前暂不支持的传本覆盖" };
  }
  const overrides: Record<string, unknown> = Object.fromEntries(GEOMANCY_GRANULAR.map((field) => [field.key, undefined]));
  for (const field of GEOMANCY_GRANULAR) {
    const raw = granular[field.key];
    if (raw == null) continue;
    const text = String(raw);
    if (!field.options.some((option) => option.value === text)) {
      return { replay: null, reason: `包含当前暂不支持的${field.label}选项` };
    }
    overrides[field.key] = field.boolean ? text === "true" : text;
  }
  return { replay: { ...cast, options: {
    ...overrides, seed: cast.seed, castMethod: cast.method,
    castNumbers: cast.numbers?.join(" "), question: entry.question ?? "", questionType: qType,
    quesitedHouse: house, turnTo: turn, tradition, readingScope: scope, zodiacSystem: zodiac,
    planetaryChart, planetaryChartZodiac, planetaryChartNodes, planetaryChartExtras,
  } } };
}

/** Build a record from the successful result and the request that produced it. */
export function makeGeomancyHistoryEntry(chart: unknown, reading: JsonRecord): JsonRecord | null {
  const params = record(record(chart)?.params), options = record(params?.options) || {};
  if (!params || !planetaryResultMatches(reading, options) || !projectionResultMatches(reading, options)
      || !hakataResultMatches(reading, options) || !sikidyResultMatches(reading, options) || !ifaResultMatches(reading, options)) return null;
  const derived = record(reading.derived);
  // A delayed or partial response must not be recorded under a different turn.
  if (options.turnTo == null ? !!derived : !derived || derived.turn_to !== options.turnTo) return null;
  const settings = record(reading.settings) || {}, judge = record(reading.judge) || {}, ascendant = record(reading.ascendantFigure) || {};
  const method = settings.cast_method ?? options.castMethod ?? "manual";
  const numberSource = method === "numbers" ? (castNumbers(options.castNumbers) ?? castNumbers(settings.cast_numbers)) : null;
  const granular: JsonRecord = {};
  for (const field of GEOMANCY_GRANULAR) if (options[field.key] != null) granular[field.key] = options[field.key];
  const entry: JsonRecord = {
    question: reading.question ?? options.question ?? "", questionType: reading.questionType ?? options.questionType ?? "custom",
    questionTypeZh: reading.questionTypeZh ?? "", quesitedHouse: settings.quesited_house ?? reading.primaryHouse ?? options.quesitedHouse ?? 1,
    judge: reading.structuralOnly === true ? "" : judge.nameZh ?? judge.nameEn ?? "",
    structuralLabel: reading.structuralOnly === true ? record(reading.ifa)?.label : undefined,
    ascendant: ascendant.nameZh ?? "", seed: reading.seed,
    tradition: reading.profileId ?? options.tradition ?? "european_classical", readingScope: reading.readingScope ?? options.readingScope ?? "L3",
    zodiacSystem: reading.zodiacSystem ?? options.zodiacSystem ?? "classical", granular, turnTo: options.turnTo ?? null,
    castMethod: method, castNumbers: numberSource,
    planetaryChart: settings.planetary_chart ?? false, planetaryChartZodiac: settings.planetary_chart_zodiac ?? "classical",
    planetaryChartNodes: settings.planetary_chart_nodes ?? false, planetaryChartExtras: settings.planetary_chart_extras ?? false, ts: Date.now(),
  };
  return geomancyHistoryReplay(entry).replay ? entry : null;
}

export function geomancyReplayOptionsMatch(expected: GeomancyReplay, options: unknown): boolean {
  const actual = record(options);
  const defaults: Record<string, unknown> = { planetaryChart: false, planetaryChartZodiac: "classical", planetaryChartNodes: false, planetaryChartExtras: false };
  return !!actual && Object.keys(expected.options).every((key) => expected.options[key] === (actual[key] ?? defaults[key]));
}

/** Only accept a response as a replay once its successful parameters agree. */
export function geomancyReplayMatches(expected: GeomancyReplay, entry: unknown): boolean {
  const actual = geomancyHistoryReplay(entry).replay;
  return !!actual && geomancyReplayOptionsMatch(expected, actual.options);
}

function sameCast(a: unknown, b: unknown): boolean {
  const first = record(a), second = record(b);
  const x = first && source(first), y = second && source(second);
  return !!x && !!y && x.seed === y.seed && x.method === y.method
    && (first?.tradition ?? "european_classical") === (second?.tradition ?? "european_classical")
    && JSON.stringify(x.numbers) === JSON.stringify(y.numbers);
}

export function writeGeomancyHistory(entry: JsonRecord): GeomancyHistoryState {
  const current = readGeomancyHistory();
  if (current.status !== "ready") return current;
  const first = record(current.entries[0]);
  // Do not overwrite an older entry whose unsupported options we cannot replay.
  const replace = first && sameCast(first, entry) && geomancyHistoryReplay(first).replay;
  const next = replace ? [{ ...first, ...entry }, ...current.entries.slice(1)] : [entry, ...current.entries];
  const target = storage();
  if (!target) return { ...current, status: "unavailable" };
  try {
    // Keep entries beyond the reference's 30 visible rows instead of deleting
    // existing user records as an incidental effect of opening the page.
    target.setItem(GEOMANCY_HISTORY_KEY, JSON.stringify(next));
    return { entries: next, status: "ready" };
  } catch { return { ...current, status: "write-failed" }; }
}
