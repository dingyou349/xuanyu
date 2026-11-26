import { randomUUID } from "node:crypto";
import { ensureCollection, type LocalStore } from "../store.js";
import { HeadlessError, type LocalTool, type ToolArgs } from "../toolTypes.js";

// Names and data format from Web's versioned schemeStore (upstream v3.15.0).
export const ZERI_SCHEME_SCHOOLS = ["tianxing", "huangli", "bazi", "ziwei", "liureng", "taiyi", "qimen", "qizheng", "india", "sanshi"] as const;
const collection = "zeri";
const schemeMaximum = 60;
const calibreFields = ["start", "end", "startDate", "endDate", "place", "pos", "zone", "gpsLat", "gpsLon", "hsys", "zodiacal", "siderealAyanamsa"];
const isObject = (value: unknown): value is ToolArgs => value !== null && typeof value === "object" && !Array.isArray(value);
type SchemeStore = { version: 1; schemes: ToolArgs[]; history: unknown[] };
const emptyStore: SchemeStore = { version: 1, schemes: [], history: [] };
const storeKey = (school: string) => school === "tianxing" ? "horosa.zeri.schemes.v1" : `horosa.zeri.${school}.schemes.v1`;
const formatKey = (school: string) => school === "tianxing" ? "horosa-zeri-schemes" : `horosa-${school}-zeri-schemes`;

function validateSchool(school: string) {
  if (!(ZERI_SCHEME_SCHOOLS as readonly string[]).includes(school))
    throw new HeadlessError(400, "E_ARGS_INVALID", "没有这个流派的择日方案库");
}

function loadStore(value: unknown): SchemeStore {
  if (value === undefined) return emptyStore;
  if (!isObject(value) || value.version !== 1 || !Array.isArray(value.schemes) || !value.schemes.every(isObject) || !Array.isArray(value.history))
    throw new HeadlessError(503, "E_STORAGE_CORRUPT", "无头择日方案库格式不完整");
  return { version: 1, schemes: value.schemes, history: value.history };
}

function calibre(config: unknown) {
  const outer = isObject(config) ? config : {};
  const data = isObject(outer.cfg) ? outer.cfg : outer;
  return Object.fromEntries(calibreFields.flatMap(key => {
    const value = data[key];
    return typeof value === "number" || (typeof value === "string" && value) ? [[key, value]] : [];
  }));
}

const idSchema = { type: "string" };
export const listZeriSchemes: LocalTool = {
  name: "list_zeri_schemes", title: "查看本机择日方案与最近择时", private: true,
  description: "读取无头存储中所选流派已有的方案和最近择时，返回当时的条件树和时间、地点等口径。",
  inputSchema: { type: "object", additionalProperties: false, required: ["school"], properties: {
    school: { type: "string", enum: ZERI_SCHEME_SCHOOLS },
    history: { type: "boolean", default: true }, limit: { type: "integer", minimum: 1, maximum: 50, default: 20 },
  } },
  outputSchema: { type: "object", required: ["schemes"], properties: {
    school: idSchema, schemes: { type: "array", items: { type: "object", required: ["id", "name"], properties: {
      id: idSchema, name: idSchema, savedAt: idSchema, calibre: { type: "object" },
    } } }, history: { type: "array", items: { type: "object" } },
  } },
  run: (args, ctx) => {
    const school = String(args.school);
    validateSchool(school);
    const store = loadStore(ctx.store.read(collection, storeKey(school)));
    const limit = typeof args.limit === "number" ? args.limit : 20;
    const schemes = store.schemes.filter(row => typeof row.id === "string" && typeof row.name === "string").slice(0, limit)
      .map(row => ({ id: row.id, name: row.name, ...(typeof row.savedAt === "string" ? { savedAt: row.savedAt } : {}),
        conditions: row.tree ?? null, calibre: calibre(row.config) }));
    if (args.history === false) return { school, schemes };
    const history = store.history.filter(isObject).slice(0, limit)
      .map(row => ({ ...(typeof row.at === "string" ? { at: row.at } : {}), conditions: row.tree ?? null, calibre: calibre(row.config) }));
    return { school, schemes, history };
  },
};

function safeJson(value: unknown, depth = 0): boolean {
  if (depth > 50) return false;
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(item => safeJson(item, depth + 1));
  if (!isObject(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return false;
  return Object.entries(value).every(([key, item]) =>
    key !== "__proto__" && key !== "constructor" && key !== "prototype" && safeJson(item, depth + 1));
}

function conditionTree(value: unknown, depth = 0): boolean {
  if (depth > 48 || !isObject(value)) return false;
  if (value.kind === "group" || Array.isArray(value.children) || Array.isArray(value.conditions)) {
    const children = value.children ?? value.conditions;
    return Array.isArray(children) && children.every(child => conditionTree(child, depth + 1));
  }
  return typeof value.type === "string" && value.type.trim().length > 0 &&
    (value.params === undefined || isObject(value.params));
}

function inputError() {
  return new HeadlessError(400, "E_ARGS_INVALID", "需要同一流派的择日方案导出文件，版本为 1，且方案须包含名称与条件树");
}

/** Human-admin ingest only. The operation accepts parsed native exports, never a local file path. */
export async function putZeriImport(store: LocalStore, school: string, input: unknown,
  now: () => Date = () => new Date()): Promise<{ school: string; imported: number; schemes: number }> {
  validateSchool(school);
  const key = storeKey(school);
  if (!isObject(input) || input.version !== 1 || input.format !== formatKey(school) ||
      !Array.isArray(input.schemes) || input.schemes.length > schemeMaximum) throw inputError();
  const imported = input.schemes.map((value: unknown) => {
    if (!isObject(value) || typeof value.name !== "string" || !value.name.trim() || value.name.length > 200 ||
        /[\x00-\x1f\x7f]/.test(value.name) || !safeJson(value.tree) || !conditionTree(value.tree) ||
        (value.config !== undefined && (!isObject(value.config) || !safeJson(value.config))) ||
        (value.id !== undefined && (typeof value.id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(value.id))) ||
        (value.savedAt !== undefined && (typeof value.savedAt !== "string" || value.savedAt.length > 48 || !Number.isFinite(Date.parse(value.savedAt)))))
      throw inputError();
    return { id: value.id ?? `s_${randomUUID()}`, name: value.name, savedAt: value.savedAt ?? now().toISOString(),
      config: structuredClone(value.config ?? {}), tree: structuredClone(value.tree) };
  });
  if (!imported.length) return { school, imported: 0, schemes: loadStore(store.read(collection, key)).schemes.length };
  return store.update(draft => {
    const scope = ensureCollection(draft, collection);
    const current = loadStore(scope[key]);
    const schemes = current.schemes.slice();
    for (const entry of imported) {
      const existing = schemes.findIndex(scheme => scheme.name === entry.name);
      if (existing !== -1) schemes.splice(existing, 1);
      const id = schemes.some(scheme => scheme.id === entry.id) ? `s_${randomUUID()}` : entry.id;
      schemes.unshift({ ...entry, id });
    }
    schemes.splice(schemeMaximum);
    scope[key] = { ...current, schemes };
    return { school, imported: imported.length, schemes: schemes.length };
  });
}
