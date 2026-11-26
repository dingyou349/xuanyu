// 档案/模块域运行时（B8-4）：ChartController.java 的 8 条端点。
// 装配：createChartsRuntime({core, charts, admission, pcSchema, resolvePrincipal, now})
//   → { handlers, charts }；handlers 的键是契约里的 "<METHOD> <path>" 模板串。
import type { FastifyReply } from "fastify";
import { CLOUD_ARCHIVE_REQUEST_LIMIT_BYTES } from "../../../../shared/api/cloud-archive.mjs";

import { unauthenticatedPrincipal, type Principal, type PrincipalResolver } from "../auth/principal.js";
import { mapModuleArguments } from "../catalog/arguments.js";
import { inputFields, inputText, validateModuleInput } from "../catalog/input.js";
import { directory } from "../catalog/modules.js";
import { ApiError, apiErrors } from "../errors.js";
import { readJsonBody, rawJsonRoute } from "../http/jsonBody.js";
import { canonicalText, deepCopyTree, nodeToString } from "../lib/canonical.js";
import { formatInstantLikeJava } from "../lib/instant.js";
import { javaInstantFromMs, parseJavaInstant, sha256Hex } from "../lib/javaTime.js";
import {
  asDouble, asText, canConvertToInt, codepointLength, getField, hasOwn, isIntegralNumber, isJsonObject, isTextual,
  treeByteLength,
} from "../lib/jsonTree.js";
import { parseJsonBody } from "../lib/jsonRaw.js";
import { respondJson } from "../lib/rawJson.js";
import type { PcSchema } from "../pc/schema.js";
import type { AsyncChartRepository } from "../repos/pg/charts.js";
import type { ChartRepository, SavedChartRecord, SavedChartSummary } from "../repositories/charts.js";
import { DEFAULT_CHART_SUMMARY_PAGE, newChartId } from "../repositories/charts.js";
import type { CalculationAdmission } from "../services/admission.js";
import type { CoreProxy } from "../services/coreProxy.js";
import type { RawBodyRouteHandler, RouteHandler } from "../routes/contract.js";

export const CHARTS_ROUTE_KEYS = [
  "POST /api/v1/charts/calculate",
  "GET /api/v1/modules",
  "GET /api/v1/charts/summaries",
  "GET /api/v1/charts",
  "POST /api/v1/charts",
  "GET /api/v1/charts/{id}",
  "PATCH /api/v1/charts/{id}",
  "DELETE /api/v1/charts/{id}",
] as const;

const SAVE_FIELDS: readonly string[] = [
  "kind", "name", "params", "coreVersion", "result", "calculatedAt",
  "recordType", "notes", "settings", "clientSaveId", "calculationFormat",
];
const PATCH_FIELDS: readonly string[] = ["name", "notes", "expectedRevision"];
const MAX_RESULT_BYTES = 8 * 1024 * 1024;
const MAX_SETTINGS_BYTES = 256 * 1024;
const UUID_PATTERN = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
type ArchiveStore = ChartRepository | AsyncChartRepository;

export const CLOUD_ARCHIVE_ROUTE_KEYS = new Set<string>(CHARTS_ROUTE_KEYS.filter(key =>
  key !== "POST /api/v1/charts/calculate" && key !== "GET /api/v1/modules" && key !== "GET /api/v1/charts"));

export function cloudArchiveRouteAllowed(method: string, path: string): boolean {
  const root = "/api/v1/charts";
  if (path === root || path === root + "/summaries") return CLOUD_ARCHIVE_ROUTE_KEYS.has(`${method} ${path}`);
  const prefix = root + "/";
  return path.startsWith(prefix) && UUID_PATTERN.test(path.slice(prefix.length)) &&
    CLOUD_ARCHIVE_ROUTE_KEYS.has(`${method} ${prefix}{id}`);
}

export function archiveStorageUnavailable(): ApiError {
  return new ApiError(503, "CLOUD_CHART_STORAGE_UNAVAILABLE", "云档案存储暂不可用，请稍后重试");
}

export interface ChartsRuntimeOptions {
  readonly core: CoreProxy;
  readonly charts: ArchiveStore;
  readonly admission: CalculationAdmission;
  readonly pcSchema: PcSchema;
  readonly resolvePrincipal?: PrincipalResolver;
  readonly now?: () => Date;
  readonly newId?: () => string;
}

export interface ChartsRuntime {
  readonly handlers: Readonly<Record<string, RouteHandler | RawBodyRouteHandler>>;
  readonly charts: ArchiveStore;
}

function canConvertToLong(value: unknown): boolean {
  if (!isIntegralNumber(value)) return false;
  const parsed = BigInt(value.raw);
  return parsed >= -9223372036854775808n && parsed <= 9223372036854775807n;
}

function metadataOf(record: SavedChartSummary): Record<string, unknown> {
  return {
    recordType: record.recordType === "" ? "chart" : record.recordType,
    notes: record.notes,
    settings: parseJsonBody(record.settingsJson.length === 0 ? "{}" : record.settingsJson),
    revision: record.revision,
    updatedAt: javaInstantFromMs(record.updatedAt),
  };
}

function view(record: SavedChartRecord): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: record.id,
    name: record.name,
    kind: record.kind,
  };
  if (record.calculationFormat === "pc-v1") out.calculationFormat = record.calculationFormat;
  out.params = parseJsonBody(record.paramsJson);
  out.coreVersion = record.coreVersion;
  out.result = parseJsonBody(record.resultJson);
  out.calculatedAt = record.calculatedAtText ?? javaInstantFromMs(record.calculatedAt);
  out.createdAt = javaInstantFromMs(record.createdAt);
  Object.assign(out, metadataOf(record));
  return out;
}

function summaryView(record: SavedChartSummary): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: record.id,
    name: record.name,
    kind: record.kind,
  };
  if (record.calculationFormat === "pc-v1") out.calculationFormat = record.calculationFormat;
  out.params = parseJsonBody(record.paramsJson);
  out.coreVersion = record.coreVersion;
  out.calculatedAt = record.calculatedAtText ?? javaInstantFromMs(record.calculatedAt);
  out.createdAt = javaInstantFromMs(record.createdAt);
  Object.assign(out, metadataOf(record));
  return out;
}

function pathId(request: { params: unknown }): string {
  const params = request.params;
  if (!isJsonObject(params as unknown)) return "";
  const value = (params as Record<string, unknown>).id;
  return typeof value === "string" ? value : "";
}

function pageValue(raw: unknown, fallback: number, min: number, max: number): number {
  if (raw === undefined) return fallback;
  if (typeof raw !== "string" || !/^\d+$/.test(raw)) throw apiErrors.invalidInput();
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) throw apiErrors.invalidInput();
  return value;
}

/** The fields needed to reopen a completed calculation (web/src/archive/types.ts). */
function validateNormalizedArchive(body: Record<string, unknown>): void {
  inputText(body, "kind", 1, 80);
  inputText(body, "name", 0, 80);
  const params = getField(body, "params");
  if (!isJsonObject(params) ||
      !["date", "time", "zone", "gender"].every(key => isTextual(getField(params, key))) ||
      !["latitude", "longitude"].every(key => Number.isFinite(asDouble(getField(params, key))))) {
    throw apiErrors.invalidInput();
  }
}

export function createChartsRuntime(options: ChartsRuntimeOptions): ChartsRuntime {
  const core = options.core;
  const charts = options.charts;
  const admission = options.admission;
  const pcSchema = options.pcSchema;
  const resolvePrincipal = options.resolvePrincipal ?? unauthenticatedPrincipal;
  const now = options.now ?? (() => new Date());
  const newId = options.newId ?? newChartId;

  async function principalOf(request: Parameters<PrincipalResolver>[0]): Promise<Principal> {
    return await resolvePrincipal(request);
  }

  async function fromStorage<T>(read: () => T | Promise<T>): Promise<T> {
    try {
      return await read();
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw archiveStorageUnavailable();
    }
  }

  async function own(principal: Principal, id: string): Promise<SavedChartRecord> {
    const record = await fromStorage(() => charts.getOwned(principal.userId, id));
    if (!record) throw apiErrors.notFound();
    return record;
  }

  const calculate: RouteHandler = async (request, reply: FastifyReply) => {
    const body = inputFields(readJsonBody(request), ["kind", "name", "params"]);
    const permit = admission.acquire(request.ip);
    try {
      const validated = validateModuleInput(body);
      const envelope = await core.postFixed(
        validated.module.path,
        mapModuleArguments(validated),
        validated.module.python,
      );
      respondJson(reply, {
        kind: getField(body, "kind"),
        name: getField(body, "name"),
        params: validated.params,
        coreVersion: core.version(),
        result: envelope.result,
        calculatedAt: formatInstantLikeJava(now()),
      });
    } finally {
      permit.release();
    }
  };

  const modules: RouteHandler = async (_request, reply) => {
    respondJson(reply, directory());
  };

  const summaries: RouteHandler = async (request, reply) => {
    const principal = await principalOf(request);
    const { limit, offset } = (request.query ?? {}) as Record<string, unknown>;
    const page = {
      limit: pageValue(limit, DEFAULT_CHART_SUMMARY_PAGE.limit, 1, DEFAULT_CHART_SUMMARY_PAGE.limit),
      offset: pageValue(offset, DEFAULT_CHART_SUMMARY_PAGE.offset, 0, Number.MAX_SAFE_INTEGER),
    };
    respondJson(reply, (await fromStorage(() => charts.listSummaries(principal.userId, page))).map(summaryView));
  };

  const list: RouteHandler = async (request, reply) => {
    const principal = await principalOf(request);
    respondJson(reply, (await fromStorage(() => charts.listByUser(principal.userId))).map(view));
  };

  const save: RouteHandler = async (request, reply) => {
    const principal = await principalOf(request);
    const body = inputFields(readJsonBody(request), SAVE_FIELDS);
    if (hasOwn(body, "calculationFormat")) {
      const format = getField(body, "calculationFormat");
      if (!isTextual(format) || format !== "pc-v1") throw apiErrors.invalidInput();
      const { clientSaveId: _clientSaveId, ...chart } = body;
      pcSchema.chart(chart);
    } else {
      validateNormalizedArchive(body);
    }
    const coreVersion = inputText(body, "coreVersion", 1, 160);
    const result = getField(body, "result");
    if (!isJsonObject(result) || Object.keys(result).length === 0 || treeByteLength(result) > MAX_RESULT_BYTES) {
      throw apiErrors.invalidInput();
    }
    const calculatedAtText = inputText(body, "calculatedAt", 10, 40);
    const calculatedAt = parseJavaInstant(calculatedAtText);
    if (calculatedAt === null) throw apiErrors.invalidInput();
    if (calculatedAt > now().getTime() + 60_000) throw apiErrors.invalidInput();
    const recordType = hasOwn(body, "recordType") ? inputText(body, "recordType", 1, 10) : "chart";
    if (recordType !== "chart" && recordType !== "case") throw apiErrors.invalidInput();
    const notes = hasOwn(body, "notes") ? inputText(body, "notes", 0, 20_000) : "";
    const settings = hasOwn(body, "settings") ? getField(body, "settings") : {};
    if (!isJsonObject(settings) || treeByteLength(settings) > MAX_SETTINGS_BYTES) throw apiErrors.invalidInput();
    let clientSaveId: string | undefined;
    if (hasOwn(body, "clientSaveId")) {
      const value = inputText(body, "clientSaveId", 36, 36);
      if (!UUID_PATTERN.test(value)) throw apiErrors.invalidInput();
      clientSaveId = value.toLowerCase();
    }
    const payload = deepCopyTree(body) as Record<string, unknown>;
    delete payload.clientSaveId;
    payload.recordType = recordType;
    payload.notes = notes;
    payload.settings = deepCopyTree(settings);
    const payloadHash = sha256Hex(canonicalText(payload));
    const timestamp = now().getTime();
    const record: SavedChartRecord = {
      id: newId(),
      userId: principal.userId,
      name: asText(getField(body, "name")),
      kind: asText(getField(body, "kind")),
      calculationFormat: hasOwn(body, "calculationFormat") ? "pc-v1" : undefined,
      coreVersion,
      calculatedAt,
      calculatedAtText,
      recordType,
      notes,
      settingsJson: nodeToString(settings),
      clientSaveId,
      payloadHash,
      revision: 0,
      updatedAt: timestamp,
      createdAt: timestamp,
      paramsJson: nodeToString(getField(body, "params")),
      resultJson: nodeToString(result),
    };
    const saved = await fromStorage(() => charts.saveOnce(record));
    if (saved.payloadHash !== payloadHash) throw apiErrors.saveConflict();
    respondJson(reply, view(saved));
  };

  const get: RouteHandler = async (request, reply) => {
    const principal = await principalOf(request);
    respondJson(reply, view(await own(principal, pathId(request))));
  };

  const patch: RouteHandler = async (request, reply) => {
    const principal = await principalOf(request);
    const id = pathId(request);
    const record = await own(principal, id);
    const body = inputFields(readJsonBody(request), PATCH_FIELDS);
    const expected = getField(body, "expectedRevision");
    if (!canConvertToLong(expected)) throw apiErrors.invalidInput();
    const expectedRevision = BigInt((expected as { raw: string }).raw);
    if (expectedRevision < 0n) throw apiErrors.invalidInput();
    const name = hasOwn(body, "name") ? inputText(body, "name", 0, 80) : undefined;
    const notes = hasOwn(body, "notes") ? inputText(body, "notes", 0, 20_000) : undefined;
    const revision = record.revision;
    if (!Number.isSafeInteger(revision) || revision >= Number.MAX_SAFE_INTEGER || expectedRevision !== BigInt(revision))
      throw apiErrors.chartConflict();
    const updated = await fromStorage(() => charts.updateOwnedMetadata(principal.userId, id, revision, {
      name: name ?? record.name,
      notes: notes ?? record.notes,
      updatedAt: Math.max(now().getTime(), record.updatedAt),
    }));
    if (!updated) {
      await own(principal, id);
      throw apiErrors.chartConflict();
    }
    respondJson(reply, view(updated));
  };

  const remove: RouteHandler = async (request, reply) => {
    const principal = await principalOf(request);
    if (!await fromStorage(() => charts.removeOwned(principal.userId, pathId(request)))) throw apiErrors.notFound();
    respondJson(reply, { ok: true });
  };

  const privateArchive = (handler: RouteHandler): RouteHandler => (request, reply) => {
    reply.header("Cache-Control", "private, no-store");
    return handler(request, reply);
  };
  const handlers: Record<string, RouteHandler | RawBodyRouteHandler> = {
    "POST /api/v1/charts/calculate": rawJsonRoute(calculate),
    "GET /api/v1/modules": modules,
    "GET /api/v1/charts/summaries": privateArchive(summaries),
    "GET /api/v1/charts": privateArchive(list),
    "POST /api/v1/charts": rawJsonRoute(privateArchive(save), CLOUD_ARCHIVE_REQUEST_LIMIT_BYTES),
    "GET /api/v1/charts/{id}": privateArchive(get),
    "PATCH /api/v1/charts/{id}": rawJsonRoute(privateArchive(patch), CLOUD_ARCHIVE_REQUEST_LIMIT_BYTES),
    "DELETE /api/v1/charts/{id}": privateArchive(remove),
  };
  return { handlers, charts };
}

export function createChartsHandlers(options: ChartsRuntimeOptions): Readonly<Record<string, RouteHandler | RawBodyRouteHandler>> {
  return createChartsRuntime(options).handlers;
}

/** 测试/装配便利：给定仓储与解析器，得到 8 条处理器（核心代理与 pcSchema 必填）。 */
export function createChartsRuntimeWithDefaults(
  options: ChartsRuntimeOptions,
): ChartsRuntime {
  return createChartsRuntime(options);
}

export { codepointLength, canConvertToInt };
