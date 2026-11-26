import { createHash, randomUUID } from "node:crypto";
import { ensureCollection } from "../store.js";
import { HeadlessError, type LocalTool, type ToolArgs, type ToolContext } from "../toolTypes.js";
import { RECORDS_COLLECTION, writeLocalRecord, type LocalRecord } from "./records.js";

const CASE_TYPES = ["liuyao", "lingqi", "taixuan", "jingjue", "tarot", "geomancy"] as const;
const SOURCE_ERROR_CODES = new Set(["E_ARGS_INVALID", "E_BIRTH_TIME_MISSING", "E_BIRTH_UNPARSEABLE", "E_PLACE_NOT_FOUND"]);
const CLAIMS = "randomCaseClaims";
// Cover the approved call's maximum (30 minutes), while releasing abandoned claims after a crash.
const CLAIM_TTL_MS = 31 * 60_000;

type BuiltRandomCase = {
  module: string;
  title: string;
  time: string;
  method: "yarrow" | "coins" | "cast" | "seed";
  cast: string;
  params: ToolArgs;
  inputs: ToolArgs;
  result: ToolArgs;
  snapshot: string;
  assumptions: string[];
};

function object(value: unknown): ToolArgs {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as ToolArgs : {};
}

function priorRandomCase(records: Record<string, unknown> | undefined, caseType: string, question: string) {
  return Object.values(records ?? {}).find(value => {
    const record = object(value);
    if (record.kind !== "case" || record.caseType !== caseType || record.deletedAt != null) return false;
    let payload = record.payload;
    if (typeof payload === "string") {
      try { payload = JSON.parse(payload); }
      catch { return false; }
    }
    const cast = object(object(payload).randomCast);
    return typeof cast.question === "string" && cast.question.trim() === question;
  }) as LocalRecord | undefined;
}

function requireRecast(prior: LocalRecord | undefined, recast: unknown) {
  if (prior && recast !== true) {
    throw new HeadlessError(409, "E_ARGS_INVALID", `这个问题已经代摇过（事盘「${prior.title}」）。明确请求重摇时可设 recast 为 true。`, { cid: prior.id });
  }
}

async function castRandomCase(args: ToolArgs, ctx: ToolContext) {
  const caseType = CASE_TYPES.find(kind => kind === args.caseType);
  const question = typeof args.question === "string" ? args.question.trim() : "";
  if (!caseType || !question) throw new HeadlessError(400, "E_ARGS_INVALID", "请提供支持的事盘类型和所问");
  const claimKey = createHash("sha256").update(JSON.stringify([caseType, question])).digest("hex");
  const id = `local-${randomUUID()}`;
  await ctx.store.update(draft => {
    ctx.signal.throwIfAborted();
    requireRecast(priorRandomCase(draft[RECORDS_COLLECTION], caseType, question), args.recast);
    const claims = ensureCollection(draft, CLAIMS);
    const wallTime = Date.now();
    for (const [key, value] of Object.entries(claims)) {
      const { expiresAt } = object(value);
      if (typeof expiresAt !== "number" || expiresAt <= wallTime) delete claims[key];
    }
    if (Object.hasOwn(claims, claimKey)) throw new HeadlessError(409, "E_CAST_IN_PROGRESS", "同一问题正在代摇");
    claims[claimKey] = { id, expiresAt: wallTime + CLAIM_TTL_MS };
  });

  let committed = false;
  try {
    ctx.signal.throwIfAborted();
    const now = ctx.now();
    const at = now.toISOString();
    let built: BuiltRandomCase;
    try {
      built = await ctx.web<BuiltRandomCase>("buildRandomCase", { args: { ...args, question }, now: at });
      if (!built?.snapshot?.trim()) throw Error("缺少起卦正文");
    } catch (error) {
      ctx.signal.throwIfAborted();
      const code = object(error).code;
      if (typeof code === "string" && SOURCE_ERROR_CODES.has(code) && error instanceof Error)
        throw new HeadlessError(400, code, error.message);
      throw new HeadlessError(503, "E_CAST_BACKEND_FAILED", "代摇未取得完整起卦结果，请检查本机计算服务");
    }
    const record = await ctx.store.update(draft => {
      ctx.signal.throwIfAborted();
      const claims = ensureCollection(draft, CLAIMS);
      if (object(claims[claimKey]).id !== id) throw new HeadlessError(409, "E_CAST_IN_PROGRESS", "代摇请求已失效");
      const prior = priorRandomCase(draft[RECORDS_COLLECTION], caseType, question);
      requireRecast(prior, args.recast);
      const saved = writeLocalRecord(draft, {
        id, kind: "case", recordType: "case", caseType, sourceModule: built.module,
        title: built.title, time: built.time, notes: question,
        payload: {
          module: built.module, version: 1, savedAt: at, createdBy: "ai-assistant",
          inputs: built.inputs, params: built.params, options: built.params.options, result: built.result, snapshot: built.snapshot,
          randomCast: { by: "software", question, at, method: built.method, recast: Boolean(prior && args.recast) },
        },
      }, now.getTime());
      delete claims[claimKey];
      return saved;
    });
    committed = true;
    return { cid: record.id, created: true, persisted: true, cast: built.cast,
      record: { event: record.title, caseType, divTime: record.time, zone: built.params.zone, module: built.module },
      assumptions: built.assumptions };
  } finally {
    if (!committed) await ctx.store.update(draft => {
      const claims = ensureCollection(draft, CLAIMS);
      if (object(claims[claimKey]).id === id) delete claims[claimKey];
    }).catch(() => { /* If storage is unavailable, the claim will expire. */ });
  }
}

export const randomTools: LocalTool[] = [{
  name: "cast_random_case",
  title: "软件代摇或代抽并保存事盘",
  description: "用户明确要求软件代摇或代抽时使用。每次均须人工确认。同技法、同问题只代摇一次，用户明确要求重摇时可设 recast 为 true。",
  level: "additive",
  approval: true,
  timeoutMs: 120_000,
  inputSchema: {
    type: "object", additionalProperties: false, required: ["caseType", "question"], properties: {
      caseType: { type: "string", enum: CASE_TYPES },
      question: { type: "string", minLength: 1, maxLength: 2000, pattern: "\\S", description: "所问，用作同题校验" },
      method: { type: "string", enum: ["yarrow", "coins"], description: "六爻起法，缺省为蓍草" },
      recast: { type: "boolean", default: false },
      divTime: { type: "string", maxLength: 60 },
      place: { type: "string", maxLength: 80 },
      gpsLat: { type: "number", minimum: -90, maximum: 90 },
      gpsLon: { type: "number", minimum: -180, maximum: 180 },
      zone: { type: "string", pattern: "^[+-]\\d{2}:\\d{2}$" },
      gender: { type: "string", enum: ["male", "female", "unknown"] },
      event: { type: "string", maxLength: 120 },
    },
  },
  outputSchema: { type: "object", required: ["cid", "created"], properties: {
    cid: { type: "string" }, created: { type: "boolean" }, persisted: { type: "boolean" }, cast: { type: "string" },
    record: { type: "object" }, assumptions: { type: "array", items: { type: "string" } },
  } },
  run: castRandomCase,
}];
