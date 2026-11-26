import { createReadStream } from "node:fs";
import { mkdir, open, readFile, realpath, rename, stat, unlink, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { basename, dirname, extname, resolve } from "node:path";
import { TextDecoder } from "node:util";
import type { CelebritySampleRow } from "./tools/celebrities.js";

export type JsonObject = Record<string, unknown>;
export type BatchFormat = "csv" | "tsv" | "jsonl" | "json";
export type BatchKind = "natal" | "timepoint";
export type ToolResult = {
  ok: boolean;
  text?: string;
  data?: unknown;
  assumptions?: unknown;
  error?: { code?: string; message?: string; retryable?: boolean };
};
export type CastControls = {
  timeoutMs?: number;
  now?: string;
  timezone?: string;
  noSettings?: boolean;
  signal?: AbortSignal;
};
export interface HeadlessCommandIO {
  call(name: string, args: JsonObject, controls?: CastControls): Promise<ToolResult>;
  cwd: string;
  input: AsyncIterable<Uint8Array | string>;
  write(text: string): void;
  writeError(text: string): void;
  signal?: AbortSignal;
  engineVersion?(): Promise<string>;
  celebrities?(filter: NonNullable<BatchInput["celebrities"]>, range: Pick<BatchInput, "offset" | "limit">, signal?: AbortSignal): AsyncIterable<CelebritySampleRow>;
}

export class HeadlessCommandError extends Error {
  constructor(readonly exitCode: number, message: string) {
    super(message);
  }
}

export function object(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function usageError(message: string): never {
  throw new HeadlessCommandError(2, message);
}

export function optionInteger(raw: unknown, min: number, max: number, label: string): number {
  const value = Number(raw);
  if (String(raw).trim() === "" || !Number.isSafeInteger(value) || value < min || value > max) {
    usageError(label + " 应为 " + min + " 到 " + max + " 的整数。");
  }
  return value;
}

export function objectArgument(raw: string, label: string): JsonObject {
  let value: unknown;
  try { value = JSON.parse(raw); }
  catch { usageError(label + " 应为有效的 JSON 对象。"); }
  if (!object(value)) usageError(label + " 应为 JSON 对象。");
  return value;
}

export type BatchClock = { now?: string; timezone?: string };
const clockPattern = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)(?::(\d\d)(?:\.\d{1,3})?)?\s*(Z|[+-]\d\d:?\d\d)?$/i;
const dayMillis = 86_400_000;

export function resolveBatchClock(now?: string, timezone?: string): BatchClock {
  const zone = timezone || (now ? "Asia/Shanghai" : undefined);
  let formatter: Intl.DateTimeFormat | undefined;
  if (zone) {
    try {
      formatter = new Intl.DateTimeFormat("en-CA", {
        timeZone: zone, calendar: "gregory", hourCycle: "h23", year: "numeric", month: "2-digit",
        day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
      });
    } catch { usageError("--tz 应为 IANA 时区名。"); }
  }
  if (!now) return { timezone: zone };
  const parts = clockPattern.exec(now.trim());
  if (!parts) usageError("--now 应为 YYYY-MM-DD HH:mm 或带偏移的 ISO 时间。");
  const year = Number(parts[1]), month = Number(parts[2]), day = Number(parts[3]);
  const hour = Number(parts[4]), minute = Number(parts[5]), second = Number(parts[6] ?? 0);
  const civil = new Date(0);
  civil.setUTCFullYear(year, month - 1, day);
  civil.setUTCHours(hour, minute, second, 0);
  if (year < 1 || civil.getUTCFullYear() !== year || civil.getUTCMonth() !== month - 1 ||
      civil.getUTCDate() !== day || hour > 23 || minute > 59 || second > 59) usageError("--now 的日期或钟点无效。");
  const requested = civil.getTime();
  if (parts[7]) {
    if (parts[7].toUpperCase() === "Z") return { now: civil.toISOString(), timezone: zone };
    const offsetHours = Number(parts[7].slice(1, 3)), offsetMinutes = Number(parts[7].slice(-2));
    if (offsetHours > 23 || offsetMinutes > 59) usageError("--now 的时区偏移无效。");
    const offset = (offsetHours * 60 + offsetMinutes) * (parts[7][0] === "-" ? -1 : 1);
    return { now: new Date(requested - offset * 60_000).toISOString(), timezone: zone };
  }
  function zonedTime(epoch: number) {
    const fields = Object.fromEntries(formatter!.formatToParts(new Date(epoch)).map(part => [part.type, Number(part.value)]));
    const sameClock = new Date(0);
    sameClock.setUTCFullYear(fields.year!, fields.month! - 1, fields.day!);
    sameClock.setUTCHours(fields.hour!, fields.minute!, fields.second!, 0);
    return sameClock.getTime();
  }
  const candidates = [requested - dayMillis, requested, requested + dayMillis]
    .map(epoch => requested - (zonedTime(epoch) - epoch))
    .filter(epoch => zonedTime(epoch) === requested)
    .sort((a, b) => a - b);
  if (!candidates.length) usageError("--now 在所选时区中没有这个时刻。");
  return { now: new Date(candidates[0]!).toISOString(), timezone: zone };
}

const fieldAliases = {
  id: ["id", "cid", "key", "uid", "编号", "序号"],
  name: ["name", "title", "name_zh", "姓名", "名字", "名称"],
  birth: ["birth", "birth_chart", "birthtime", "birth_datetime", "datetime", "date_time", "出生时间", "生辰", "出生日期时间", "divTime", "div_time", "moment", "起课时间", "起卦时间"],
  date: ["date", "birth_date", "birthdate", "dob", "出生日期", "日期"],
  time: ["time", "birth_time", "tob", "出生时刻", "时刻", "时间"],
  zone: ["zone", "tz", "timezone", "time_zone", "utc_offset", "offset", "时区"],
  lat: ["gpsLat", "latitude", "lat", "纬度"],
  lon: ["gpsLon", "longitude", "lon", "lng", "long", "经度"],
  gender: ["gender", "sex", "性别"],
  place: ["place", "birthplace", "birth_place", "pos", "city", "出生地", "地点"],
  calendar: ["calendar", "历法"],
} as const;
type CaseField = keyof typeof fieldAliases;
export type ColumnMap = Partial<Record<CaseField, string>>;
export type BatchInput = {
  file?: string;
  celebrities?: { rodden?: string[]; withTime?: boolean };
  kind: BatchKind;
  format?: BatchFormat;
  delimiter?: string;
  columns?: ColumnMap;
  offset?: number;
  limit?: number;
  verify?: boolean;
};
type InputError = { code: string; message: string };
export type BatchCase = {
  key: string;
  id: string | null;
  n: number;
  fields: JsonObject;
  categories?: string[];
  events?: JsonObject[];
  source?: JsonObject;
  error?: InputError;
};
type RawRow = { row?: JsonObject; error?: string; categories?: string[]; events?: JsonObject[] };
export type BatchCell = {
  ok: boolean;
  data?: unknown;
  assumptions?: unknown[];
  sections?: { title: string; text: string }[];
  code?: string;
  message?: string;
  retryable?: boolean;
};
export type BatchRow = {
  key: string;
  id?: string;
  n: number;
  ok: boolean;
  input?: JsonObject;
  error?: InputError;
  results: Record<string, BatchCell>;
  ms?: number;
};
export type BatchCast = {
  techniques: string[];
  options?: Record<string, JsonObject>;
  sections?: Record<string, string[]>;
  maxChars: number;
  splitSections?: boolean;
  timeoutMs?: number;
  noSettings?: boolean;
  clock?: BatchClock;
};

async function* utf8(input: AsyncIterable<string | Uint8Array>, fatal = true) {
  const decoder = new TextDecoder("utf-8", { fatal });
  for await (const chunk of input) {
    yield typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true });
  }
  const rest = decoder.decode();
  if (rest) yield rest;
}

async function* lines(input: AsyncIterable<string | Uint8Array>, keepPartial = true) {
  let buffer = "";
  for await (const chunk of utf8(input, keepPartial)) {
    buffer += chunk;
    let newline: number;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      yield buffer.slice(0, newline).replace(/\r$/, "");
      buffer = buffer.slice(newline + 1);
    }
  }
  if (buffer && keepPartial) yield buffer;
}

async function* tableRows(input: AsyncIterable<string | Uint8Array>, delimiter: string): AsyncGenerator<RawRow> {
  let header: string[] | undefined;
  let values: string[] = [], field = "", quoted = false, afterQuote = false, skipLf = false;
  const finishRow = (): RawRow | undefined => {
    const row = [...values, field];
    values = [];
    field = "";
    afterQuote = false;
    if (row.every(value => !value.trim())) return undefined;
    if (!header) {
      header = row.map((name, index) => (index === 0 ? name.replace(/^\uFEFF/, "") : name).trim());
      if (new Set(header.map(name => name.toLowerCase())).size !== header.length) usageError("命例文件包含重复的列名。");
      return undefined;
    }
    return { row: Object.fromEntries(header.map((name, index) => [name, row[index] ?? ""])) };
  };
  for await (const chunk of utf8(input)) {
    for (const char of chunk) {
      if (skipLf) {
        skipLf = false;
        if (char === "\n") continue;
      }
      if (quoted) {
        if (char === '"') { quoted = false; afterQuote = true; }
        else field += char;
        continue;
      }
      if (char === '"' && afterQuote) { field += '"'; afterQuote = false; quoted = true; continue; }
      if (char === '"' && field === "") { quoted = true; continue; }
      if (char === delimiter) { values.push(field); field = ""; afterQuote = false; continue; }
      if (char === "\n" || char === "\r") {
        skipLf = char === "\r";
        const row = finishRow();
        if (row) yield row;
        continue;
      }
      if (afterQuote && /\s/.test(char)) continue;
      afterQuote = false;
      field += char;
    }
  }
  if (quoted) yield { error: "数据行的引号未闭合。" };
  else {
    const row = finishRow();
    if (row) yield row;
  }
}

function formatOf(file: string, firstLine: string): BatchFormat {
  const extension = extname(file).toLowerCase();
  if (extension === ".csv" || extension === ".tsv" || extension === ".jsonl" || extension === ".json") {
    return extension.slice(1) as BatchFormat;
  }
  const lead = firstLine.trimStart();
  return lead.startsWith("[") ? "json" : lead.startsWith("{") ? "jsonl" : firstLine.includes("\t") ? "tsv" : "csv";
}

async function* fileRows(input: AsyncIterable<string | Uint8Array>, options: BatchInput): AsyncGenerator<RawRow> {
  const iterator = utf8(input)[Symbol.asyncIterator]();
  let head = "";
  while ((!head.trim() || !head.includes("\n")) && head.length < 65_536) {
    const chunk = await iterator.next();
    if (chunk.done) break;
    head += chunk.value;
  }
  if (!head) return;
  const firstLine = head.trimStart().split("\n", 1)[0] ?? "";
  const stream = (async function* () {
    try {
      yield head.replace(/^\uFEFF/, "");
      head = "";
      for (;;) {
        const chunk = await iterator.next();
        if (chunk.done) break;
        yield chunk.value;
      }
    } finally { await iterator.return?.(undefined); }
  })();
  const format = options.format ?? formatOf(options.file ?? "", firstLine);
  if (format === "csv" || format === "tsv") {
    const separator = [",", "\t", ";", "|"].reduce((first, candidate) =>
      firstLine.split(candidate).length > firstLine.split(first).length ? candidate : first, ",");
    yield* tableRows(stream, options.delimiter ?? (format === "tsv" ? "\t" : separator));
    return;
  }
  if (format === "jsonl") {
    let n = 0;
    for await (const line of lines(stream)) {
      n++;
      if (!line.trim()) continue;
      let value: unknown;
      try { value = JSON.parse(line); }
      catch (error) { yield { error: `第 ${n} 行不是合法 JSON:${error instanceof Error ? error.message : ""}` }; continue; }
      yield object(value) ? { row: value } : { error: `第 ${n} 行要是 JSON 对象` };
    }
    return;
  }
  let json = "";
  for await (const chunk of stream) json += chunk;
  let value: unknown;
  try { value = JSON.parse(json); }
  catch { usageError("JSON 命例文件无法解析。"); }
  if (object(value)) value = [value];
  if (!Array.isArray(value)) usageError("JSON 命例文件应包含对象数组。");
  for (const row of value) yield object(row) ? { row } : { error: "数组元素要是 JSON 对象" };
}

function plain(value: unknown): string {
  return value == null ? "" : String(value).trim();
}

function coordinates(value: unknown, axis: "lat" | "lon"): number | undefined {
  const text = plain(value);
  if (!text) return undefined;
  if (/^[+-]?\d+(?:\.\d+)?$/.test(text)) return Number(text);
  const compass = /^(\d{1,3})\s*([nsew])\s*(\d{1,2})(?::\s*(\d{1,2}(?:\.\d+)?))?$/i.exec(text);
  const dms = /^(\d{1,3}(?:\.\d+)?)\s*°\s*(?:(\d{1,2}(?:\.\d+)?)\s*['′]?)?\s*(?:(\d{1,2}(?:\.\d+)?)\s*["″])?\s*([nsew])$/i.exec(text);
  const hemisphere = (compass?.[2] ?? dms?.[4])?.toLowerCase();
  if (!hemisphere || !(axis === "lat" ? "ns" : "ew").includes(hemisphere)) return NaN;
  const degree = Number(compass?.[1] ?? dms?.[1]);
  const minutes = Number(compass?.[3] ?? dms?.[2] ?? 0), seconds = Number(compass?.[4] ?? dms?.[3] ?? 0);
  if (minutes >= 60 || seconds >= 60) return NaN;
  return (degree + minutes / 60 + seconds / 3600) * ("sw".includes(hemisphere) ? -1 : 1);
}

function utcOffset(raw: unknown): string | undefined | null {
  const text = plain(raw).replace(/^(utc|gmt)\s*/i, "");
  if (!text) return undefined;
  const offset = /^([+-]?)(\d{1,2})(?::?(\d{2}))?(?::?(\d{2}))?$/.exec(text);
  const decimal = /^([+-]?)(\d{1,2}\.\d+)$/.exec(text);
  if (!offset && !decimal) return null;
  const minutes = Number(offset?.[3] ?? 0), seconds = Number(offset?.[4] ?? 0);
  const sum = offset ? Number(offset[2]) * 3600 + minutes * 60 + seconds : Math.round(Number(decimal![2]) * 3600);
  if (sum > 18 * 3600 || minutes > 59 || seconds > 59) return null;
  if (/^[+-]\d\d:\d\d(?::\d\d)?$/.test(text)) return text;
  const pad = (value: number) => String(value).padStart(2, "0");
  const secondsText = sum % 60 ? ":" + pad(sum % 60) : "";
  return ((offset?.[1] ?? decimal?.[1]) === "-" ? "-" : "+") + pad(Math.floor(sum / 3600)) + ":" +
    pad(Math.floor(sum / 60) % 60) + secondsText;
}

function suppliedFields(row: JsonObject, mapping: ColumnMap | undefined): JsonObject {
  const byName = new Map<string, unknown>();
  for (const [key, value] of Object.entries(row)) {
    const column = key.toLowerCase().trim();
    if (!byName.has(column)) byName.set(column, value);
  }
  const standard: JsonObject = {};
  for (const field of Object.keys(fieldAliases) as CaseField[]) {
    const explicit = mapping?.[field];
    const lower = explicit?.trim().toLowerCase() ?? fieldAliases[field].find(alias => byName.has(alias.toLowerCase()))?.toLowerCase();
    if (lower !== undefined && byName.has(lower)) standard[field] = byName.get(lower);
  }
  return standard;
}

function normalizeRow(item: RawRow, n: number, config: BatchInput): BatchCase {
  const raw = item.row ?? {};
  const fields = suppliedFields(raw, config.columns);
  const id = plain(fields.id) || null;
  const value: BatchCase = { id, key: id ?? "#" + n, n, fields: { ...raw } };
  const fail = (message: string): BatchCase => ({ ...value, error: { code: "E_INPUT_INVALID", message } });
  if (item.error) return fail(item.error);
  if (config.columns && Object.keys(config.columns).some(key => !Object.hasOwn(fields, key))) return fail("命例缺少 --map 指定的列。");
  const date = plain(fields.date), time = plain(fields.time);
  const birth = plain(fields.birth) || (date ? [date, time].filter(Boolean).join(" ") : config.kind === "timepoint" ? time : "");
  if (!birth || Array.from(birth).length > 60) return fail("缺少有效的出生或起课时间。");
  const source: JsonObject = config.kind === "natal" ? { kind: "natal", birth } : { kind: "timepoint", divTime: birth };
  const calendar = plain(fields.calendar).toLowerCase();
  if (["lunar", "农历", "阴历", "農曆", "陰曆"].includes(calendar)) source.calendar = "lunar";
  else if (calendar && !["solar", "公历", "阳历", "公曆", "陽曆", "gregorian"].includes(calendar)) return fail("历法应为 solar 或 lunar。");
  const zone = utcOffset(fields.zone);
  if (zone === null) return fail("时区应为 UTC 偏移。");
  if (zone) source.zone = zone;
  const latitude = coordinates(fields.lat, "lat"), longitude = coordinates(fields.lon, "lon");
  const place = Array.from(plain(fields.place)).slice(0, 80).join("");
  if (latitude !== undefined || longitude !== undefined) {
    if (latitude === undefined || longitude === undefined || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return fail("经纬度应成对提供且不能超出有效范围。");
    source.gpsLat = latitude;
    source.gpsLon = longitude;
    if (place) source.pos = place;
  } else if (place) source.place = place;
  const gender = plain(fields.gender).toLowerCase();
  if (config.kind === "natal" || gender) source.gender = ["male", "m", "男", "1", "乾", "乾造"].includes(gender) ? "male"
    : ["female", "f", "女", "0", "坤", "坤造"].includes(gender) ? "female" : "unknown";
  const name = Array.from(plain(fields.name)).slice(0, 40).join("");
  if (name) source.name = name;
  value.categories = item.categories;
  value.events = item.events;
  value.source = source;
  return value;
}

async function* celebrityRows(config: BatchInput, io: HeadlessCommandIO): AsyncGenerator<RawRow> {
  if (config.celebrities && io.celebrities) {
    for await (const item of io.celebrities(config.celebrities, { offset: config.offset, limit: config.limit }, io.signal)) {
      yield { row: item.fields, categories: item.categories, events: item.events };
    }
    return;
  }
  let offset = 0;
  for (;;) {
    const page = await io.call("search_celebrities", {
      offset, limit: 50, ...(config.celebrities?.rodden?.length ? { rodden: config.celebrities.rodden } : {}),
      ...(config.celebrities?.withTime ? { hasTime: true } : {}),
    }, { signal: io.signal });
    if (!page.ok || !object(page.data) || !Array.isArray(page.data.items)) {
      throw new HeadlessCommandError(5, page.error?.message ?? "无法读取名人库。");
    }
    for (const summary of page.data.items) {
      if (!object(summary) || typeof summary.id !== "string") continue;
      const detail = await io.call("get_celebrity", { id: summary.id }, { signal: io.signal });
      if (!detail.ok || !object(detail.data) || !object(detail.data.person)) {
        throw new HeadlessCommandError(5, detail.error?.message ?? "无法读取名人出生资料。");
      }
      const person = detail.data.person;
      const birth = object(person.birthData) ? person.birthData : {};
      yield { row: { ...summary, ...person, ...birth, id: summary.id },
        categories: Array.isArray(person.categories) ? person.categories.filter(value => typeof value === "string") : [],
        events: Array.isArray(person.events) ? person.events.filter(object) : [] };
    }
    const next = page.data.nextOffset;
    if (typeof next !== "number" || !Number.isSafeInteger(next) || next <= offset) break;
    offset = next;
  }
}

export async function* loadBatchCases(config: BatchInput, io: HeadlessCommandIO): AsyncGenerator<BatchCase> {
  const path = config.file;
  if (path && path !== "-") {
    try { await realpath(path); }
    catch { usageError("命例文件无法读取 " + path); }
  }
  const source = config.celebrities ? celebrityRows(config, io)
    : fileRows(path && path !== "-" ? createReadStream(path) : io.input, config);
  const seen = new Set<string>();
  const offset = config.offset ?? 0;
  let n = config.celebrities && io.celebrities ? offset : 0, count = 0;
  let hadColumns = false;
  for await (const row of source) {
    if (io.signal?.aborted) break;
    n++;
    const value = normalizeRow(row, n, config);
    if (!config.verify && !hadColumns && row.row) {
      hadColumns = true;
      const columns = suppliedFields(row.row, config.columns);
      if (config.columns && Object.keys(config.columns).some(key => !Object.hasOwn(columns, key))) usageError("命例缺少 --map 指定的列。");
      if (!(Object.hasOwn(columns, "birth") || Object.hasOwn(columns, "date") || (config.kind === "timepoint" && Object.hasOwn(columns, "time")))) {
        usageError("命例需要出生或起课时间列，可用 --map birth=列名 指定。");
      }
    }
    if (config.verify) {
      if (n <= offset) continue;
      const explicit = plain(suppliedFields(row.row ?? {}, undefined).id);
      const initial = explicit || "r" + n;
      let key = initial;
      for (let suffix = n; seen.has(key); suffix++) key = initial + "#" + suffix;
      seen.add(key);
      yield { ...value, key, id: key,
        fields: row.error ? { __bad: row.error } : value.fields,
        categories: config.celebrities ? value.categories ?? [] : [], events: config.celebrities ? value.events ?? [] : [] };
    } else {
      const initial = value.key;
      let key = initial;
      for (let suffix = n; seen.has(key); suffix++) key = initial + "#" + suffix;
      seen.add(key);
      if (n <= offset) continue;
      yield key === initial ? value : { ...value, key };
    }
    if (++count === config.limit) break;
  }
}

export function splitSections(content: string): { title: string; text: string }[] {
  const output: { title: string; text: string }[] = [];
  let sectionTitle = "", sectionLines: string[] = [];
  const add = () => {
    if (sectionTitle || sectionLines.some(line => line.trim())) output.push({ title: sectionTitle, text: sectionLines.join("\n") });
    sectionLines = [];
  };
  for (const line of content.split("\n")) {
    const heading = /^(?:\[(.+)\]|【(.+)】)$/.exec(line.trim());
    const title = (heading?.[1] ?? heading?.[2] ?? "").trim();
    if (!title) { sectionLines.push(line); continue; }
    add();
    sectionTitle = title.replace(/^基于.+推运$/, "基于X点推运").replace(/^基于.+起运$/, "基于X起运")
      .replace(/^座运·.+$/, "座运·X").replace(/^专题深化·.+$/, "专题深化·X").replace(/^个性化吉日榜(?:\s|／|$).*$/, "个性化吉日榜");
    sectionLines.push(line);
  }
  add();
  return output;
}

export async function castBatchCase(item: BatchCase, run: BatchCast, io: HeadlessCommandIO): Promise<BatchRow> {
  const results: Record<string, BatchCell> = Object.create(null) as Record<string, BatchCell>;
  const row = { key: item.key, n: item.n, ...(item.id === null ? {} : { id: item.id }), results };
  if (!item.source) return { ...row, ok: false, ...(item.error ? { error: item.error } : {}) };
  const start = performance.now();
  for (const technique of run.techniques) {
    io.signal?.throwIfAborted();
    const args: JsonObject = { technique, source: item.source, maxChars: run.maxChars };
    if (run.options?.[technique]) args.options = run.options[technique];
    if (run.sections?.[technique]) args.sections = run.sections[technique];
    const response = await io.call("cast_technique", args, { ...run.clock, noSettings: run.noSettings, timeoutMs: run.timeoutMs, signal: io.signal });
    if (!response.ok) {
      results[technique] = { ok: false, code: response.error?.code ?? "E_UNKNOWN",
        message: response.error?.message ?? "未取得起盘结果。", ...(response.error?.retryable === true ? { retryable: true } : {}),
        ...(object(response.data) ? { data: response.data } : {}) };
      continue;
    }
    const data = response.data;
    results[technique] = { ok: true, data,
      ...(Array.isArray(response.assumptions) && response.assumptions.length ? { assumptions: response.assumptions } : {}),
      ...(run.splitSections && object(data) && typeof data.content === "string" ? { sections: splitSections(data.content) } : {}) };
  }
  const { kind: _kind, ...input } = item.source;
  return { ...row, input, ok: Object.values(results).every(cell => cell.ok), ms: Math.round(performance.now() - start) };
}

type CatalogRow = { key: string; label: string };
export async function batchCatalog(kind: BatchKind, io: HeadlessCommandIO): Promise<CatalogRow[]> {
  const response = await io.call("list_techniques", { source: kind }, { signal: io.signal });
  if (!response.ok || !object(response.data) || !Array.isArray(response.data.items)) {
    throw new HeadlessCommandError(5, response.error?.message ?? "无法读取技法目录。");
  }
  return response.data.items.flatMap((item): CatalogRow[] => {
    if (!object(item) || typeof item.key !== "string" || item.compute === "stored") return [];
    if (Array.isArray(item.sources) && !item.sources.includes(kind)) return [];
    return [{ key: item.key, label: typeof item.label === "string" ? item.label : item.key }];
  });
}

function requireTechniques(run: BatchCast, catalog: CatalogRow[]): string[] {
  const supported = new Set(catalog.map(item => item.key));
  const requested = run.techniques.length === 1 && run.techniques[0] === "all" ? [...supported] : run.techniques;
  const missing = requested.filter(name => !supported.has(name));
  if (missing.length) usageError("当前来源无法起盘的技法 " + missing.join("、"));
  const overrides = [...Object.keys(run.options ?? {}), ...Object.keys(run.sections ?? {})];
  if (overrides.some(key => !requested.includes(key))) usageError("--options 或 --sections 引用了未选定的技法。");
  if (!requested.length) throw new HeadlessCommandError(5, "没有可按当前来源起盘的技法。");
  return requested;
}

export async function prepareBatchCast(run: BatchCast, kind: BatchKind, io: HeadlessCommandIO, probe: boolean): Promise<BatchCast> {
  if (!run.techniques.length) return run;
  const all = run.techniques.length === 1 && run.techniques[0] === "all";
  const resolved = { ...run, techniques: requireTechniques(run, await batchCatalog(kind, io)) };
  const source = { kind, [kind === "natal" ? "birth" : "divTime"]: "2000-01-01 12:00", zone: "+08:00",
    gpsLat: 39.9, gpsLon: 116.4, gender: "male", name: "探针" };
  if (probe) {
    const result = await castBatchCase({ key: "#probe", n: 0, id: null, fields: {}, source }, resolved, io);
    const failures = Object.entries(result.results).filter(([, cell]) => !cell.ok);
    if (failures.length) {
      const description = failures.map(([key, cell]) => key + " " + (cell.message ?? cell.code)).join("；");
      if (!all || failures.length === resolved.techniques.length) throw new HeadlessCommandError(5, "探针未通过 " + description);
      const blocked = new Set(failures.map(([key]) => key));
      resolved.techniques = resolved.techniques.filter(key => !blocked.has(key));
      io.writeError("批量跳过探针未通过的技法 " + description);
    }
  }
  return resolved;
}

type BatchOptions = BatchInput & BatchCast & {
  out?: string;
  resume?: boolean;
  retryFailed?: boolean;
  overwrite?: boolean;
  progress?: boolean;
  concurrency: number;
  probe: boolean;
  list?: boolean;
  help?: boolean;
};
function readFormat(value: unknown): BatchFormat {
  if (!["csv", "tsv", "jsonl", "json"].includes(String(value))) usageError("--format 应为 csv、tsv、jsonl 或 json。");
  return value as BatchFormat;
}
export function batchKind(value: unknown = "natal"): BatchKind {
  if (value === "natal" || value === "timepoint") return value;
  return usageError("命例来源应为 natal 或 timepoint。");
}
export function batchSections(input: unknown): Record<string, string[]> {
  if (!object(input) || !Object.values(input).every(value => Array.isArray(value) && value.length > 0 &&
    value.length <= 12 && value.every(section => typeof section === "string" && section.trim().length > 0))) {
    usageError("取段参数应为 {技法: [段名, …]}，每个技法最多 12 段。");
  }
  return input as Record<string, string[]>;
}
export function batchColumns(input: unknown): ColumnMap {
  if (!object(input) || Object.entries(input).some(([field, column]) =>
    !Object.hasOwn(fieldAliases, field) || typeof column !== "string" || !column.trim())) {
    usageError("列映射应为 {有效字段: 列名}。");
  }
  return input as ColumnMap;
}
export function batchOverrides(input: unknown): Record<string, JsonObject> {
  if (!object(input) || !Object.values(input).every(object)) usageError("技法设置应为 {技法: {设置键: 值}}。");
  return input as Record<string, JsonObject>;
}

async function batchConfig(argv: string[], io: HeadlessCommandIO): Promise<BatchOptions> {
  const config: BatchOptions = { kind: "natal", techniques: [], concurrency: 1, probe: true, maxChars: 60_000 };
  let rodden: string[] | undefined, withTime = false;
  let now: string | undefined, zone: string | undefined;
  const tokens = argv.flatMap(arg => {
    const pair = /^(--[a-z-]+)=(.*)$/s.exec(arg);
    return pair ? [pair[1]!, pair[2]!] : [arg];
  });
  for (let i = 0; i < tokens.length; i++) {
    const arg = tokens[i]!;
    const take = () => {
      const value = tokens[++i];
      if (value === undefined || value.startsWith("--")) usageError(arg + " 后需要一个值。");
      return value;
    };
    switch (arg) {
      case "--help": case "-h": config.help = true; break;
      case "--list-techniques": config.list = true; break;
      case "--kind": config.kind = batchKind(take()); break;
      case "--format": config.format = readFormat(take()); break;
      case "--delimiter": {
        const value = take();
        config.delimiter = value === "tab" || value === "\\t" ? "\t" : value;
        if (Array.from(config.delimiter).length !== 1 || /[\r\n"]/.test(config.delimiter)) usageError("分隔符应为一个字符。");
        break;
      }
      case "--map": {
        const entries = take().split(",").map(entry => {
          const separator = entry.indexOf("=");
          const field = entry.slice(0, separator).trim(), column = entry.slice(separator + 1).trim();
          if (separator < 1 || !Object.hasOwn(fieldAliases, field) || !column) usageError("--map 应使用有效的字段=列名。");
          return [field, column] as const;
        });
        config.columns = { ...config.columns, ...Object.fromEntries(entries) };
        break;
      }
      case "--celebrities": config.celebrities = {}; break;
      case "--rodden": rodden = take().toUpperCase().split(",").map(value => value.trim()).filter(Boolean); break;
      case "--with-time": withTime = true; break;
      case "--offset": config.offset = optionInteger(take(), 0, 1_000_000_000, arg); break;
      case "--limit": config.limit = optionInteger(take(), 1, 1_000_000_000, arg); break;
      case "-t": case "--techniques": config.techniques = take().split(",").map(name => name.trim()).filter(Boolean); break;
      case "--options": case "--sections": {
        const source = take();
        let value = source;
        if (source.startsWith("@")) {
          try { value = await readFile(resolve(io.cwd, source.slice(1)), "utf8"); }
          catch { usageError(arg + " 文件无法读取。"); }
        }
        const parsed = objectArgument(value, arg);
        if (arg === "--options") config.options = batchOverrides(parsed);
        else config.sections = batchSections(parsed);
        break;
      }
      case "--max-chars": config.maxChars = optionInteger(take(), 500, 60_000, arg); break;
      case "--split-sections": config.splitSections = true; break;
      case "-o": case "--out": config.out = resolve(io.cwd, take()); break;
      case "--resume": config.resume = true; break;
      case "--retry-failed": config.resume = true; config.retryFailed = true; break;
      case "--overwrite": config.overwrite = true; break;
      case "-j": case "--concurrency": config.concurrency = optionInteger(take(), 1, 16, arg); break;
      case "--timeout": config.timeoutMs = optionInteger(take(), 5, 1800, arg) * 1000; break;
      case "--now": now = take(); break;
      case "--tz": zone = take(); break;
      case "--no-probe": config.probe = false; break;
      case "--no-settings": config.noSettings = true; break;
      case "--progress": config.progress = true; break;
      case "--no-progress": case "--quiet": case "-q": config.progress = false; break;
      default:
        if (config.file || (arg.startsWith("-") && arg !== "-")) usageError("未知批量参数 " + arg);
        config.file = arg === "-" ? "-" : resolve(io.cwd, arg);
    }
  }
  config.clock = resolveBatchClock(now, zone);
  if (config.help || config.list) return config;
  if (Boolean(config.file) === Boolean(config.celebrities) || (config.celebrities && config.kind !== "natal")) {
    usageError("请选择一份命例文件（- 用标准输入）或 --celebrities。名人库只支持 natal。");
  }
  if (!config.celebrities && (rodden || withTime)) usageError("--rodden 和 --with-time 只适用于 --celebrities。");
  if (config.celebrities) config.celebrities = { rodden, withTime };
  if (!config.techniques.length || new Set(config.techniques).size !== config.techniques.length ||
    (config.techniques.includes("all") && config.techniques.length !== 1)) usageError("-t 应给互不重复的技法键或 all。");
  if (config.resume && config.overwrite) usageError("--resume 和 --overwrite 不能同时使用。");
  return config;
}

export async function atomicOutput(path: string, output: (handle: Awaited<ReturnType<typeof open>>) => Promise<void>) {
  const temp = path + "." + randomUUID() + ".tmp";
  const handle = await open(temp, "wx", 0o600);
  try {
    try { await output(handle); }
    finally { await handle.close(); }
    await rename(temp, path);
  } finally { await unlink(temp).catch(() => undefined); }
}

async function prepareOutput(file: string, config: BatchOptions, techniques: string[], count: (row: BatchRow) => void) {
  const done = new Set<string>();
  let size: number;
  try { size = (await stat(file)).size; }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return done;
    throw error;
  }
  if (!size) return done;
  if (config.overwrite) {
    await atomicOutput(file, async () => {});
    return done;
  }
  if (!config.resume) usageError("输出已存在。请选择 --resume 或 --overwrite。");
  await atomicOutput(file, async writer => {
    for await (const line of lines(createReadStream(file), false)) {
      if (!line.trim()) continue;
      let row: BatchRow;
      try { row = JSON.parse(line) as BatchRow; }
      catch { continue; }
      if (!row || typeof row.key !== "string" || typeof row.ok !== "boolean" || !object(row.results) || done.has(row.key)) continue;
      const complete = row.error ? !config.retryFailed : techniques.every(name => {
        const cell = row.results[name];
        return object(cell) && typeof cell.ok === "boolean" && (!config.retryFailed || cell.ok);
      });
      if (!complete) continue;
      await writer.writeFile(line + "\n");
      done.add(row.key);
      count(row);
    }
  });
  return done;
}

export const batchHelp = [
  "batch <命例文件|-> -t <技法,…> [-o <结果.jsonl>]",
  "命例支持 CSV、TSV、JSONL、JSON 和 --celebrities。--kind 选择 natal 或 timepoint。",
  "--list-techniques · --format · --map · --delimiter · --offset · --limit · --rodden · --with-time",
  "--options · --sections · --max-chars · --split-sections · --no-settings · --now · --tz",
  "--resume · --retry-failed · --overwrite · --concurrency · --timeout · --no-probe · --progress",
].join("\n");

export async function runHeadlessBatch(argv: string[], io: HeadlessCommandIO): Promise<number> {
  const config = await batchConfig(argv, io);
  if (config.help) { io.write(batchHelp); return 0; }
  if (config.list) {
    const catalog = await batchCatalog(config.kind, io);
    io.write(catalog.map(row => row.key + "\t" + row.label).join("\n"));
    return 0;
  }
  const started = Date.now();
  const out = config.out ?? resolve(io.cwd, "horosa-batch-" + new Date().toISOString().replace(/[:.]/g, "-") + ".jsonl");
  if (config.file && config.file !== "-") {
    const input = await realpath(config.file).catch(() => config.file!);
    const outputs = await Promise.all([out, out + ".summary.json", out + ".log", out + ".lock"].map(path => realpath(path).catch(() => path)));
    if (outputs.includes(input)) usageError("批量输出不能覆盖输入命例。");
  }
  const run = await prepareBatchCast(config, config.kind, io, config.probe);
  await mkdir(dirname(out), { recursive: true });
  let lock;
  try { lock = await open(out + ".lock", "wx", 0o600); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new HeadlessCommandError(5, "输出文件有另一批任务正在使用。");
    throw error;
  }
  try {
    let rows = 0, rowsOk = 0, skipped = 0, computed = 0, failed = 0, inputErrors = 0;
    const errorCodes: Record<string, number> = Object.create(null) as Record<string, number>;
    const byTechnique = Object.fromEntries(run.techniques.map(key => [key, { ok: 0, failed: 0, truncated: 0 }]));
    const addError = (code: string) => { errorCodes[code] = (errorCodes[code] ?? 0) + 1; };
    const count = (row: BatchRow) => {
      rows++;
      if (row.ok) rowsOk++;
      if (row.error) { inputErrors++; addError(row.error.code); }
      for (const [key, cell] of Object.entries(row.results)) {
        if (!object(cell)) continue;
        const summary = Object.hasOwn(byTechnique, key) ? byTechnique[key] : undefined;
        if (summary) {
          summary[cell.ok ? "ok" : "failed"]++;
          if (cell.ok && object(cell.data) && cell.data.truncated === true) summary.truncated++;
        }
        if (!cell.ok) addError(cell.code || "E_UNKNOWN");
      }
    };
    const done = await prepareOutput(out, config, run.techniques, count);
    const writer = await open(out, "a", 0o600);
    const pending: Promise<BatchRow | null>[] = [];
    let jobError: unknown;
    const commitFirst = async () => {
      const row = await pending.shift();
      if (!row || io.signal?.aborted) return;
      await writer.writeFile(JSON.stringify(row) + "\n");
      count(row);
      if (!row.ok) failed++;
      computed++;
      if (config.progress) io.writeError("批量进度 " + computed + " 例，失败 " + failed + " 例。");
    };
    try {
      for await (const item of loadBatchCases(config, io)) {
        if (jobError || io.signal?.aborted) break;
        if (done.has(item.key)) { skipped++; continue; }
        pending.push(castBatchCase(item, run, io).catch(error => {
          if (!io.signal?.aborted) jobError ??= error;
          return null;
        }));
        if (pending.length >= config.concurrency) await commitFirst();
      }
      while (pending.length) await commitFirst();
    } finally {
      await Promise.allSettled(pending);
      await writer.close();
    }
    const interrupted = io.signal?.aborted === true;
    const ended = Date.now();
    const elapsedSec = (ended - started) / 1000;
    const summary = {
      tool: "cast_technique", startedAt: new Date(started).toISOString(), finishedAt: new Date(ended).toISOString(), elapsedSec: Math.round(elapsedSec),
      input: config.celebrities ? { celebrities: true, rodden: config.celebrities.rodden ?? [], withTime: Boolean(config.celebrities.withTime) }
        : { file: config.file === "-" ? "(标准输入)" : config.file },
      out, kind: config.kind, techniques: run.techniques, offset: config.offset ?? 0, limit: config.limit ?? null,
      options: config.options ?? null, sections: config.sections ?? null, maxChars: config.maxChars, concurrency: config.concurrency,
      clock: config.clock?.now || config.clock?.timezone ? { now: config.clock.now ?? null, tz: config.clock.timezone ?? null } : null,
      interrupted, rows, rowsOk, rowsFailed: rows - rowsOk, inputErrors, byTechnique, errorCodes,
      thisRun: { computed, skippedByResume: skipped, failed, casesPerSec: Number((computed / Math.max(elapsedSec, 0.001)).toFixed(3)) },
    };
    await atomicOutput(out + ".summary.json", handle => handle.writeFile(JSON.stringify(summary, null, 2) + "\n"));
    const progress = (interrupted ? "已中断" : "完成") + "，" + basename(out) + " 共 " + rows + " 例，成功 " + rowsOk + " 例。";
    await writeFile(out + ".log", progress + "\n", { flag: "a", mode: 0o600 });
    io.writeError(progress);
    if (interrupted) return 130;
    if (jobError) throw jobError;
    return rows > rowsOk ? 1 : 0;
  } finally {
    await lock.close();
    await unlink(out + ".lock");
  }
}
