import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { promisify } from "node:util";
import { Script } from "node:vm";
import { gunzip } from "node:zlib";
import { HeadlessError, type LocalTool, type ToolArgs, type ToolContext } from "../toolTypes.js";

const unpack = promisify(gunzip);

type SharedQuery = {
  search(db: SqlJsReader, args: ToolArgs, variants: string[]): { total: number; items: unknown[]; [key: string]: unknown };
  categories(db: SqlJsReader, args: ToolArgs, variants: string[]): ToolArgs;
  get(db: SqlJsReader, args: ToolArgs): { found: boolean; person?: ToolArgs; candidates?: unknown[]; [key: string]: unknown };
};

type SampleFilter = { rodden?: string[]; withTime?: boolean };
type SampleRange = { offset?: number; limit?: number };
export type CelebritySampleRow = { fields: ToolArgs; categories: string[]; events: ToolArgs[] };

function sqlJsReader(db: DatabaseSync) {
  return {
    prepare(sql: string) {
      const statement = db.prepare(sql);
      let rows: Iterator<ToolArgs> | undefined;
      let current: ToolArgs = {};
      return {
        bind(params: SQLInputValue[]) { rows = statement.iterate(...params)[Symbol.iterator](); },
        step() {
          const next = rows?.next();
          if (!next || next.done) return false;
          current = next.value;
          return true;
        },
        getAsObject() { return current; },
        free() { rows?.return?.(); },
      };
    },
  };
}

type SqlJsReader = ReturnType<typeof sqlJsReader>;

function eventRows(value: unknown): ToolArgs[] {
  try {
    const events: unknown = JSON.parse(String(value || "[]"));
    return Array.isArray(events) ? events.map(item => ({ type: String(item?.type ?? ""), date: String(item?.date ?? "") })) : [];
  } catch { return []; }
}

export function createCelebrityStore(assetsPath: string) {
  const assets = join(assetsPath, "astrodata");
  let loading: Promise<DatabaseSync> | undefined;
  let query: Promise<SharedQuery> | undefined;
  let closed = false;
  function database() {
    if (closed) throw new HeadlessError(503, "E_CELEBRITY_DB_UNAVAILABLE", "名人库已关闭");
    loading ??= readFile(join(assets, "astrodata-aa.sqlite.gz")).then(unpack).then(bytes => {
      const db = new DatabaseSync(":memory:");
      try {
        db.deserialize(bytes);
        db.exec("PRAGMA query_only=ON");
        return db;
      } catch (error) { db.close(); throw error; }
    }).catch(() => {
      loading = undefined;
      throw new HeadlessError(503, "E_CELEBRITY_DB_UNAVAILABLE", "无法打开随包名人库");
    });
    return loading;
  }
  function queries() {
    query ??= readFile(join(assets, "ai-celebrity-query.js"), "utf8").then(source => {
      const sandbox: { HorosaCelebrityQuery?: SharedQuery } = {};
      // The browser worker consumes this same checked-in asset as a classic script.
      new Script(source, { filename: "ai-celebrity-query.js" }).runInNewContext(sandbox, {
        contextCodeGeneration: { strings: false, wasm: false }, timeout: 1000,
      });
      const api = sandbox.HorosaCelebrityQuery;
      if (!api || typeof api.search !== "function" || typeof api.categories !== "function" || typeof api.get !== "function") throw Error();
      return api;
    }).catch(() => {
      query = undefined;
      throw new HeadlessError(503, "E_CELEBRITY_DB_UNAVAILABLE", "名人查询模块无法加载");
    });
    return query;
  }
  return {
    async read<T>(signal: AbortSignal, run: (query: SharedQuery, db: SqlJsReader) => T) {
      const [db, api] = await Promise.all([database(), queries()]);
      signal.throwIfAborted();
      return run(api, sqlJsReader(db));
    },
    async *sample(options: SampleFilter, range: SampleRange, signal?: AbortSignal): AsyncGenerator<CelebritySampleRow> {
      const db = await database();
      signal?.throwIfAborted();
      const conditions: string[] = [], params: SQLInputValue[] = [];
      if (options.rodden?.length) {
        conditions.push("rodden IN (" + options.rodden.map(() => "?").join(",") + ")");
        params.push(...options.rodden);
      }
      if (options.withTime) conditions.push("has_time = 1");
      const filter = conditions.length ? " WHERE " + conditions.join(" AND ") : "";
      const people = db.prepare(`SELECT title, cid, name, birth_chart, zone, gpsLat, gpsLon, pos, gender, rodden, birth_year, has_time, wiki_summary, evt_json
        FROM person${filter} ORDER BY id LIMIT ? OFFSET ?`);
      const byTitle = db.prepare("SELECT category FROM category WHERE person_title = ? ORDER BY category");
      for (const row of people.iterate(...params, range.limit ?? -1, range.offset ?? 0)) {
        signal?.throwIfAborted();
        const text = (key: string) => String(row[key] ?? "");
        yield {
          fields: { id: text("cid"), name: text("name"), birth: text("birth_chart"), zone: text("zone"), gpsLat: row.gpsLat, gpsLon: row.gpsLon,
            pos: text("pos"), gender: Number(row.gender) === 1 ? "male" : Number(row.gender) === 0 ? "female" : "unknown", rodden: text("rodden"),
            birthYear: row.birth_year, hasTime: Number(row.has_time) === 1 ? "true" : "false", summary: text("wiki_summary") },
          categories: byTitle.all(text("title")).map(category => String(category.category ?? "")).sort(), events: eventRows(row.evt_json),
        };
      }
    },
    async close() {
      if (closed) return;
      closed = true;
      const db = await loading?.catch(() => undefined);
      db?.close();
    },
  };
}

const text = (maxLength: number) => ({ type: "string", maxLength });
const choice = (...values: string[]) => ({ type: "string", enum: values });
const integer = (minimum: number, maximum: number, defaultValue?: number) => ({ type: "integer", minimum, maximum,
  ...(defaultValue === undefined ? {} : { default: defaultValue }) });
const input = (properties: ToolArgs) => ({ type: "object", additionalProperties: false, properties });

export function createCelebrityTools(store: ReturnType<typeof createCelebrityStore>): LocalTool[] {
  const timeoutMs = 60_000;
  const variants = (value: unknown) => typeof value === "string" && value.trim() ? [value.trim()] : [];
  const year = integer(-3000, 2100);
  async function read<T>(ctx: ToolContext, fn: (query: SharedQuery, db: SqlJsReader) => T) {
    try { return await store.read(ctx.signal, fn); }
    catch (error) {
      ctx.signal.throwIfAborted();
      if (error instanceof HeadlessError) throw error;
      if (String(error).includes("星座")) throw new HeadlessError(422, "E_ARGS_INVALID", "无法识别所给星座");
      throw new HeadlessError(503, "E_CELEBRITY_DB_UNAVAILABLE", "随包名人库查询未完成");
    }
  }
  return [
    {
      name: "search_celebrities", title: "检索名人出生资料", timeoutMs,
      description: "按姓名、地点、简介、出生年、性别、Rodden 评级、星座和分类查询。",
      inputSchema: input({ query: text(60), scope: choice("any", "name", "bio"), gender: choice("male", "female"),
        birthYear: year, birthYearFrom: year, birthYearTo: year, rodden: { type: "array", maxItems: 7, items: choice("AA", "A", "B", "C", "DD", "X", "XX") },
        sun: text(12), moon: text(12), asc: text(12), categories: { type: "array", maxItems: 6, items: text(120) },
        category: text(60), hasTime: { type: "boolean" }, sort: choice("relevance", "name", "birth_asc", "birth_desc"),
        limit: integer(1, 50, 10), offset: { type: "integer", minimum: 0, default: 0 } }),
      outputSchema: { type: "object", required: ["total", "items", "attribution"], properties: { total: { type: "integer" }, items: { type: "array" }, attribution: text(1000) } },
      async run(args, ctx) {
        const since = typeof args.birthYearFrom === "number" ? args.birthYearFrom : -3000;
        const until = typeof args.birthYearTo === "number" ? args.birthYearTo : 2100;
        if (until < since || (typeof args.birthYear === "number" && (args.birthYear < since || args.birthYear > until))) {
          throw new HeadlessError(422, "E_ARGS_INVALID", "出生年筛选范围不一致");
        }
        const limit = Number(args.limit ?? 10);
        const data = await read(ctx, (query, db) => query.search(db, { ...args, query: variants(args.query)[0] }, variants(args.query)));
        return { ok: true, data: { ...data, limit }, summary: `名人库检索 ${data.total} 人` };
      },
    }, {
      name: "list_celebrity_categories", title: "列出名人库分类", timeoutMs,
      description: "查找出生地、生日、出生年及日月升等分类。",
      inputSchema: input({ query: text(60), limit: integer(1, 100, 30) }),
      outputSchema: { type: "object", required: ["items"], properties: { items: { type: "array" } } },
      run: (args, ctx) => read(ctx, (query, db) => query.categories(db, { ...args, query: variants(args.query)[0] }, variants(args.query))),
    }, {
      name: "get_celebrity", title: "读取名人资料详情", timeoutMs,
      description: "通过名人库编号或精确姓名读取出生资料、摘要、分类、事件和来源。",
      inputSchema: input({ id: { ...text(20), pattern: "^adb-\\d+$" }, name: text(80), maxChars: integer(200, 6000, 1500) }),
      outputSchema: { type: "object", required: ["person", "attribution"], properties: { person: { type: "object" }, attribution: text(1000) } },
      async run(args, ctx) {
        const id = variants(args.id)[0], name = variants(args.name)[0];
        if (Boolean(id) === Boolean(name)) throw new HeadlessError(422, "E_ARGS_INVALID", "请指定名人编号或姓名");
        const data = await read(ctx, (query, db) => query.get(db, { ...args, id, name }));
        if (!data.person) {
          return data.candidates?.length ? { ok: false, code: "E_ARGS_INVALID", message: "有同名人物，请按编号查询", data: { candidates: data.candidates } }
            : { ok: false, code: "E_CELEBRITY_NOT_FOUND", message: "名人库中没有此人" };
        }
        return { ok: true, data, summary: "名人资料 " + String(data.person.name ?? "") };
      },
    },
  ];
}
