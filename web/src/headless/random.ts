import { buildManticVerbatimSnapshot } from "../ai/original/mantic";
import { buildLingqiSnapshotText } from "../ai/original/mantic/lingqiSnapshot";
import { buildSavedLiuyaoContext } from "../ai/savedLiuyaoContext";
import { buildSavedNativeManticContext } from "../ai/savedManticCaseContext";
import { throwIfAborted } from "../platform/abort";
import { GEOMANCY_ENTROPY_BYTES, MANTIC_ENTROPY_BYTES, newEntropySeed, randomBit, randomInt, seedDisplayText, TAROT_ENTROPY_BYTES } from "../platform/castRandom";
import { liuyaoCastSignature, readLiuyaoCastFields } from "../platform/liuyao/castFields";
import { writeLiuyaoCaseSettings } from "../platform/liuyao/caseSettings";
import { computeLiuyaoCase } from "../platform/liuyao/compute";
import { loadDoctrine } from "../platform/liuyao/data/liuyaoDoctrineCache.js";
import { normalizeLiuyaoSettings } from "../platform/liuyao/liuyaoSchools.js";
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from "../platform/yizhangjing/dayBoundary.js";
import { formatLingqiLunarDate, fromNativeLingqi } from "../renderers/lingqi/lingqiConstants";
import { readLingQiPreferences } from "../renderers/lingqi/lingqiPreferences";
import { liurenEventRequests, optionsFrom } from "../renderers/liureng/liurenSource";
import { enforceSourceCaps, nativeEndpoint, originalDefaults, sourceDeck, validateNativeStarqueResult, type NativeStarqueRequest } from "../renderers/tarot/starqueNativeContract";
import { loadStarqueUiPrefs } from "../renderers/tarot/starqueUiPrefs";
import { normalizeHeadlessSource, objectRecord, type HeadlessSource, type ToolRecord } from "./source";
import type { HeadlessWebContext } from "./types";

const LABELS = { liuyao: "六爻", lingqi: "灵棋经", taixuan: "太玄", jingjue: "荆诀", tarot: "塔罗", geomancy: "天文地占" } as const;
type CaseType = keyof typeof LABELS;
type CaseOptions = Record<string, unknown>;
type MomentOptions = { timeAlg: number; after23NewDay: number; lateZiHourUseNextDay: number };
type BuiltCast = {
  module: string; method: "yarrow" | "coins" | "cast" | "seed"; cast: string;
  inputs: ToolRecord; options: CaseOptions; result: ToolRecord; snapshot: string;
};

function resultFromEnvelope(value: unknown): ToolRecord {
  const envelope = objectRecord(value);
  if (envelope.ResultCode !== 0 && envelope.ResultCode !== "0") throw Error("本机计算服务没有返回有效盘面");
  const result = objectRecord(envelope.Result);
  if (!Object.keys(result).length) throw Error("本机计算服务没有返回有效盘面");
  return result;
}

async function buildLiuyao(method: "yarrow" | "coins", source: HeadlessSource, calendar: MomentOptions): Promise<BuiltCast> {
  const settings = normalizeLiuyaoSettings(null);
  const frozenInputs = method === "coins"
    ? { coinFaces: Array.from({ length: 6 }, () => Array.from({ length: 3 }, () => randomBit() === 1)) }
    : { yarrowRolls: Array.from({ length: 6 }, () => randomInt(16)) };
  const options = { ...calendar, castMode: method, ...frozenInputs, liuyaoSettings: writeLiuyaoCaseSettings(settings) };
  const { date, time, zone, latitude, longitude, gender } = source;
  const result = computeLiuyaoCase({ date, time, zone, lat: latitude, lon: longitude, options, liuyaoSettings: settings });
  if (!result.ok || !result.cast) throw Error(result.error || "六爻代摇未成卦");
  const { lines, moving, guaName } = result.cast;
  const signature = liuyaoCastSignature(readLiuyaoCastFields(key => options[key as keyof typeof options]));
  const savedOptions = { ...options, liuyaoFrozenCast: JSON.stringify({ version: 1, signature, lines, moving }) };
  await loadDoctrine();
  const snapshot = buildSavedLiuyaoContext({ params: { date, time, zone, latitude, longitude, gender, options: savedOptions } });
  if (snapshot.status !== "ready") throw Error(snapshot.content);
  const inputs = "coinFaces" in frozenInputs && frozenInputs.coinFaces
    ? { ...frozenInputs, coins: frozenInputs.coinFaces.map(row => row.filter(Boolean).length) }
    : { ...frozenInputs, yao: lines.map((line, index) => moving.includes(index + 1) ? (line ? 9 : 6) : (line ? 7 : 8)) };
  return { module: "guazhan", method, inputs, options: savedOptions, result: { ...result }, snapshot: snapshot.content,
    cast: `软件代摇 · ${guaName}` };
}

async function buildLingqi(source: HeadlessSource, question: string, calendarOptions: MomentOptions, ctx: HeadlessWebContext): Promise<BuiltCast> {
  const { date, time, zone, latitude, longitude, pos, gender } = source;
  const moment = { date, time, zone, latitude, longitude, cityName: pos };
  const requestParams = { ...moment, gender, options: calendarOptions };
  const { calendar } = liurenEventRequests(requestParams, optionsFrom(requestParams, true));
  const calendarResponse = await ctx.requestCore<{ result?: { liureng?: {
    nongli?: Parameters<typeof formatLingqiLunarDate>[0]; fourColumns?: Record<string, { ganzi?: string }>;
  } } }>("/api/v1/charts/calculate", calendar);
  const liureng = calendarResponse?.result?.liureng, nongli = liureng?.nongli;
  const values = ["year", "month", "day", "time"].map(key => liureng?.fourColumns?.[key]?.ganzi ?? "");
  if (!nongli || !values.every(value => /^.{2}$/u.test(value))) throw Error("灵棋起课时间的四柱未取得");
  const lunarDate = formatLingqiLunarDate(nongli, { ...calendar.params, ...calendar.params.options, lon: longitude });
  const wuDay = values[2]!.startsWith("戊");
  const timeLines = [`起卦时间:${date} ${time}(${zone})`, ...(lunarDate ? [`农历:${lunarDate}`] : []),
    `四柱:${values.map((value, i) => `${value}${["年", "月", "日", "时"][i]}`).join(" ")}`];
  throwIfAborted(ctx.signal);
  const faces = Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => randomBit() === 1));
  const counts = faces.map(row => row.filter(Boolean).length);
  const inputs = { faces, counts };
  const pan = resultFromEnvelope(await ctx.requestCore("/api/v1/predict/native", {
    endpoint: "lingqijing/pan", params: { ...moment, nongli, ...inputs },
  }));
  if (!fromNativeLingqi(pan) || JSON.stringify(pan.counts) !== JSON.stringify(counts) || JSON.stringify(pan.faces) !== JSON.stringify(faces))
    throw Error("灵棋棋面与起卦结果不一致");
  const { textMode, category, visible } = readLingQiPreferences();
  const workspace = { moment, seedMode: "random", manualMode: false, activeTab: "overview", textMode, category, visible, question };
  const options = { ...calendarOptions, question, category, zhuVisible: visible, wuDay, timeLines };
  const snapshot = buildLingqiSnapshotText({ counts, question, category, zhuVisible: visible, wuDay, timeLines });
  return { module: "lingqijing", method: "cast", inputs, options, result: { ...pan, lingqiWorkspace: workspace },
    snapshot, cast: `软件代摇 · ${String(pan.name)}` };
}

function nativeMoment(source: HeadlessSource) {
  const { date, time, zone, lat, lon, gender, ad } = source;
  const match = /^(-?\d+)-(\d{2})-(\d{2})$/.exec(date)!;
  const [hour, minute, second] = time.split(":").map(Number);
  return { date, time, year: Number(match[1]), month: Number(match[2]), day: Number(match[3]),
    hour, minute, second, zone, lat, lon, gender, ad };
}

async function buildSeededMantic(kind: "jingjue" | "taixuan", source: HeadlessSource, calendar: MomentOptions, ctx: HeadlessWebContext): Promise<BuiltCast> {
  const seed = newEntropySeed(MANTIC_ENTROPY_BYTES);
  const options = { after23NewDay: calendar.after23NewDay, lateZiHourUseNextDay: calendar.lateZiHourUseNextDay, seed };
  const result = resultFromEnvelope(await ctx.requestCore(`/api/v1/reference/python/${kind}/pan`, { ...nativeMoment(source), ...options }));
  const { date, time, zone, latitude, longitude } = source;
  const chart = { kind, recordType: "case", params: { date, time, zone, latitude, longitude, options }, result };
  const snapshot = buildSavedNativeManticContext(chart, kind);
  if (snapshot.status !== "ready") throw Error(snapshot.content);
  return { module: kind, method: "seed", inputs: { seed }, options, result, snapshot: snapshot.content,
    cast: `软件代摇 · 种子 ${seedDisplayText(seed)}` };
}

async function buildTarot(source: HeadlessSource, question: string, now: string, ctx: HeadlessWebContext): Promise<BuiltCast> {
  const prefs = loadStarqueUiPrefs();
  const deck = sourceDeck(prefs?.deckId ?? "rws");
  const spreadType = prefs?.spreadId ?? "three";
  const settings = enforceSourceCaps(deck, { ...originalDefaults(deck), ...prefs?.savedSettings, question }, spreadType);
  const seed = newEntropySeed(TAROT_ENTROPY_BYTES);
  const request: NativeStarqueRequest = { deckId: deck.id, spreadType, seed, settings, reportOptions: { clarifier: false } };
  const reply = await ctx.requestCore("/api/v1/predict/native", { endpoint: nativeEndpoint(deck.id), params: request });
  const reading = validateNativeStarqueResult(reply, request);
  if (!reading.reportPreview) throw Error("塔罗原生报告未取得");
  const cardStyle = prefs?.artStyle === "symbol" ? "symbol" : "real";
  const context = { castTime: `${source.date} ${source.time}`, lat: String(source.latitude), lon: String(source.longitude),
    zone: source.zone, cityName: source.pos, seedMode: "random" };
  const result = { tarot: { school: deck.id, spreadMode: spreadType, castTime: context.castTime, coords: source.pos, cardStyle,
    allowReversed: settings.reversals, nativeSnapshot: { version: 1, formatRevision: 2, savedAt: now, request, result: reading, context, cardStyle } } };
  return { module: "tarot", method: "seed", inputs: { seed }, options: { deckId: deck.id, spreadType, seedMode: "random", seed, question, settings },
    result, snapshot: reading.reportPreview, cast: `软件代摇 · 种子 ${seedDisplayText(seed)}` };
}

async function buildGeomancy(source: HeadlessSource, question: string, ctx: HeadlessWebContext): Promise<BuiltCast> {
  const seed = newEntropySeed(GEOMANCY_ENTROPY_BYTES);
  const options = { question, questionType: "custom", castMethod: "rng", seed, tradition: "european_classical",
    readingScope: "L3", zodiacSystem: "classical", planetaryChart: false, planetaryChartZodiac: "classical",
    planetaryChartNodes: false, planetaryChartExtras: false };
  const result = resultFromEnvelope(await ctx.requestCore("/api/v1/reference/python/geomancy/reading", { ...nativeMoment(source), ...options }));
  const snapshot = buildManticVerbatimSnapshot("geomancy", result, { originalDerivedFigureFields: true });
  if (!snapshot || objectRecord(result.reading).seed !== seed) throw Error("地占护盾或回放种子未取得");
  return { module: "geomancy", method: "seed", inputs: { seed }, options, result, snapshot,
    cast: `软件代摇 · 种子 ${seedDisplayText(seed)}` };
}

/** Uses the workbench engines and freezes the applied inputs before the caller saves a case. */
export async function buildRandomCase(input: unknown, ctx: HeadlessWebContext) {
  const request = objectRecord(input), args = objectRecord(request.args);
  const caseType = args.caseType as CaseType, question = typeof args.question === "string" ? args.question.trim() : "";
  if (!Object.hasOwn(LABELS, caseType) || !question) throw Object.assign(Error("需要事盘类型与所问"), { code: "E_ARGS_INVALID" });
  const now = typeof request.now === "string" ? new Date(request.now) : ctx.now();
  throwIfAborted(ctx.signal);
  const normalized = await normalizeHeadlessSource({ ...args, kind: "timepoint", gender: args.gender ?? "unknown" }, { now: () => now, readRecord: ctx.readRecord });
  if (!normalized.ok) throw Object.assign(Error(normalized.message), { code: normalized.code });
  throwIfAborted(ctx.signal);
  ctx.progress("正在用本机技法起卦", 1, 2);
  const { source, assumptions } = normalized;
  const calendar = { timeAlg: 0, after23NewDay: defaultAfter23NewDay(), lateZiHourUseNextDay: defaultLateZiHourUseNextDay() };
  let cast: BuiltCast;
  switch (caseType) {
    case "liuyao": cast = await buildLiuyao(args.method === "coins" ? "coins" : "yarrow", source, calendar); break;
    case "lingqi": cast = await buildLingqi(source, question, calendar, ctx); break;
    case "taixuan":
    case "jingjue": cast = await buildSeededMantic(caseType, source, calendar, ctx); break;
    case "tarot": cast = await buildTarot(source, question, now.toISOString(), ctx); break;
    case "geomancy": cast = await buildGeomancy(source, question, ctx); break;
  }
  throwIfAborted(ctx.signal);
  if (!cast.snapshot.trim()) throw Error("起卦结果缺少正文");
  const { date, time, zone, latitude, longitude, gender, pos } = source;
  const castTime = `${date} ${time}`;
  const title = (typeof args.event === "string" ? args.event.trim() : "") || `${LABELS[caseType]}占断 ${castTime.slice(0, -3)}`;
  ctx.progress("起卦结果已取得", 2, 2);
  return { ...cast, title, time: castTime, assumptions,
    params: { date, time, zone, latitude, longitude, gender, cityName: pos, options: cast.options } };
}
