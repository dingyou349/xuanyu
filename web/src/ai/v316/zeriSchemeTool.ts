import { assertAllowedObject, isOneOf, isRecord, pageOf } from "../readOnlyToolHelpers";
import { reqIntOpt } from "./types";

export const ZERI_SCHEME_SCHOOLS = [
  "tianxing",
  "huangli",
  "bazi",
  "ziwei",
  "liureng",
  "taiyi",
  "qimen",
  "qizheng",
  "india",
  "sanshi",
] as const;
export type ZeriSchemeSchool = (typeof ZERI_SCHEME_SCHOOLS)[number];

export const ZERI_SCHEME_MAX = 60;
export const SAVE_ZERI_SCHEME_MAX_CHARS = 30_000;

const CALIBRE_KEYS = [
  "start",
  "end",
  "startDate",
  "endDate",
  "place",
  "pos",
  "zone",
  "gpsLat",
  "gpsLon",
  "hsys",
  "zodiacal",
  "siderealAyanamsa",
] as const;

interface ZeriSchemeStoreApi {
  listSchemes(): Array<{
    id: string;
    name: string;
    savedAt: string;
    config?: Record<string, unknown>;
    tree?: unknown;
  }>;
  listHistory(): Array<{
    at: string;
    config?: Record<string, unknown>;
    tree?: unknown;
  }>;
  saveScheme(
    name: string,
    config: Record<string, unknown>,
    tree: unknown,
  ): { ok: boolean; id?: string; msg?: string };
}

function isZeriSchemeStoreApi(value: unknown): value is ZeriSchemeStoreApi {
  return (
    isRecord(value) &&
    typeof value.listSchemes === "function" &&
    typeof value.listHistory === "function" &&
    typeof value.saveScheme === "function"
  );
}

async function zeriSchemeStoreOf(school: ZeriSchemeSchool): Promise<ZeriSchemeStoreApi> {
  const mod = (await import("../../platform/zeri/schemeStore.js")) as Record<string, unknown>;
  if (school === "tianxing") {
    const api = {
      listSchemes: mod.listSchemes,
      listHistory: mod.listHistory,
      saveScheme: mod.saveScheme,
    };
    if (!isZeriSchemeStoreApi(api)) throw new Error("天星择日方案存储未就绪。");
    return api;
  }
  const store = mod[`${school}ZeriSchemeStore`];
  if (!isZeriSchemeStoreApi(store)) throw new Error(`没有这个择日页的方案存储：${school}`);
  return store;
}

function briefCalibre(cfg: unknown): Record<string, unknown> {
  const outer = isRecord(cfg) ? cfg : {};
  const inner = isRecord(outer.cfg) ? outer.cfg : outer;
  const out: Record<string, unknown> = {};
  for (const key of CALIBRE_KEYS) {
    const val = inner[key];
    if (val !== undefined && val !== null && val !== "") out[key] = val;
  }
  return out;
}

function schemeRowOptions(cfg: unknown): Record<string, unknown> {
  const options = isRecord(cfg) && isRecord(cfg.options) ? cfg.options : null;
  if (!options) return {};
  const scalars: Record<string, unknown> = {};
  const notReplayable: string[] = [];
  for (const [key, value] of Object.entries(options)) {
    if (key.startsWith("_")) continue;
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      scalars[key] = value;
    } else if (value !== null && typeof value === "object") {
      notReplayable.push(key);
    }
  }
  return {
    ...(Object.keys(scalars).length ? { options: scalars } : {}),
    ...(notReplayable.length ? { optionsNotReplayable: notReplayable } : {}),
  };
}

function schemeRowNatal(cfg: unknown): Record<string, unknown> | undefined {
  if (!isRecord(cfg)) return undefined;
  const n = isRecord(cfg.natalInput) && cfg.natalInput.date ? cfg.natalInput : null;
  const label = isRecord(cfg.natal) && typeof cfg.natal.label === "string" ? cfg.natal.label.slice(0, 80) : "";
  if (!n && !label) return undefined;
  const out: Record<string, unknown> = {};
  if (n) {
    for (const key of ["date", "time", "zone", "gender", "cid", "name"]) {
      const val = n[key];
      if (val !== undefined && val !== null && val !== "") {
        out[key] = typeof val === "string" ? val.slice(0, 60) : val;
      }
    }
  }
  if (label) out.label = label;
  return Object.keys(out).length ? out : undefined;
}

function mapSchemeEntry(item: { config?: Record<string, unknown>; tree?: unknown }) {
  const natal = schemeRowNatal(item.config);
  return {
    conditions: item.tree ?? null,
    calibre: briefCalibre(item.config),
    ...schemeRowOptions(item.config),
    ...(natal ? { natal } : {}),
  };
}

export async function executeListZeriSchemes(raw: unknown): Promise<Record<string, unknown>> {
  const args = assertAllowedObject(raw, "list_zeri_schemes", ["school", "history", "limit", "offset"]);
  const school = args.school;
  if (!isOneOf(school, ZERI_SCHEME_SCHOOLS)) throw new Error(`school 须为 ${ZERI_SCHEME_SCHOOLS.join(" / ")} 之一。`);
  const includeHistory = args.history !== false;
  const limit = reqIntOpt(args.limit, 20, 1, 50, "limit 须为 1–50 整数。");
  const offset = reqIntOpt(args.offset, 0, 0, 100_000, "offset 须为 0–100000 整数。");

  const store = await zeriSchemeStoreOf(school);
  const sp = pageOf(store.listSchemes() || [], limit, offset);
  const schemes = sp.rows.map((item) => ({
    id: item.id,
    name: item.name,
    savedAt: item.savedAt,
    ...mapSchemeEntry(item),
  }));
  const hp = includeHistory ? pageOf(store.listHistory() || [], limit, offset) : null;
  const history = hp ? hp.rows.map((entry) => ({ at: entry.at, ...mapSchemeEntry(entry) })) : undefined;

  return {
    school,
    schemes,
    total: sp.total,
    offset: sp.offset,
    nextOffset: sp.nextOffset,
    ...(history && hp ? { history, historyTotal: hp.total, historyNextOffset: hp.nextOffset } : {}),
  };
}

export interface SaveZeriSchemeArgs {
  school: ZeriSchemeSchool;
  name: string;
  conditions: Record<string, unknown>;
  calibre?: Record<string, unknown>;
}

export function validateSaveZeriSchemeArgs(raw: unknown): SaveZeriSchemeArgs {
  const args = assertAllowedObject(raw, "save_zeri_scheme", ["school", "name", "conditions", "calibre"]);
  const school = args.school;
  if (!isOneOf(school, ZERI_SCHEME_SCHOOLS)) throw new Error(`school 须为 ${ZERI_SCHEME_SCHOOLS.join(" / ")} 之一。`);
  const name = typeof args.name === "string" ? args.name.trim() : "";
  if (!name || name.length > 40) throw new Error("方案名须为 1–40 个字符。");
  if (!isRecord(args.conditions)) throw new Error("conditions 必须是一棵条件树对象。");
  let calibre: Record<string, unknown> | undefined;
  if (args.calibre !== undefined) {
    if (!isRecord(args.calibre)) throw new Error("calibre 须为对象。");
    calibre = args.calibre;
  }
  let size = SAVE_ZERI_SCHEME_MAX_CHARS + 1;
  try {
    size = JSON.stringify(args.conditions).length + JSON.stringify(calibre || {}).length;
  } catch {
    size = SAVE_ZERI_SCHEME_MAX_CHARS + 1;
  }
  if (size > SAVE_ZERI_SCHEME_MAX_CHARS) {
    throw new Error(`方案太大（${size} 字符，上限 ${SAVE_ZERI_SCHEME_MAX_CHARS}）。`);
  }
  return { school, name, conditions: args.conditions, calibre };
}

export async function executeSaveZeriScheme(raw: unknown): Promise<{
  id: string;
  name: string;
  school: ZeriSchemeSchool;
  total: number;
  message: string;
}> {
  const args = validateSaveZeriSchemeArgs(raw);
  const store = await zeriSchemeStoreOf(args.school);
  const current = store.listSchemes() || [];
  const normalizedTarget = args.name.toLowerCase();
  if (current.some((item) => String(item?.name || "").trim().toLowerCase() === normalizedTarget)) {
    throw new Error(`已有同名方案「${args.name}」：请更换方案名（本工具只新增，不覆盖已有方案）。`);
  }
  if (current.length >= ZERI_SCHEME_MAX) {
    throw new Error(`该择日页方案已达上限（${ZERI_SCHEME_MAX} 个），请先在择日页删除不用的方案。`);
  }
  const cfg: Record<string, unknown> = {};
  if (args.calibre) {
    for (const key of CALIBRE_KEYS) {
      const val = args.calibre[key];
      if (val !== undefined && val !== null && val !== "") cfg[key] = val;
    }
  }
  const result = store.saveScheme(args.name, Object.keys(cfg).length ? { cfg } : {}, args.conditions);
  if (!result?.ok || !result.id) {
    throw new Error(`方案未能保存：${result?.msg || "本地存储写入失败"}`);
  }
  const after = store.listSchemes() || [];
  if (!after.some((item) => item && item.id === result.id)) {
    throw new Error("本地存储不可写，方案未能保存。");
  }
  return {
    id: result.id,
    name: args.name,
    school: args.school,
    total: after.length,
    message: `已存成择日方案「${args.name}」，在择日页「载入方案」中可直接调用。`,
  };
}
