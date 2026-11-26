import { ApiError } from "../errors.js";
import { readProviderJson } from "../http/providerJson.js";
import type { AiConfig } from "./config.js";

const MAX_BYTES = 512 * 1024;
const MAX_MODELS = 2048;
const CACHE_MS = 60_000;
const MIN_REFRESH_MS = 5_000;
const MODEL_DETAILS_TIMEOUT_MS = 3_000;
const unavailable = () => new ApiError(503, "AI_MODEL_CATALOG_UNAVAILABLE", "无法获取服务端模型列表，请稍后重试");
export const MODEL_DETAILS_QUERY = '?include=name,description,context_length,max_output_tokens,type';
const modelTypes = ['chat', 'embedding', 'image', 'rerank', 'moderation', 'tts', 'stt'] as const;

export interface ProviderModelDetails {
  id: string;
  name?: string;
  description?: string;
  contextLength?: number;
  maxOutputTokens?: number;
  type?: typeof modelTypes[number];
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function catalogText(value: unknown, max: number, secret?: string): string | undefined {
  if (typeof value !== 'string' || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value) || (secret && value.includes(secret))) return;
  const text = value.trim().replace(/\s+/gu, ' ');
  if (text && [...text].length <= max && !(secret && text.includes(secret))) return text;
}

function tokenCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

export function validServerModel(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 160 && !/\s|[\x00-\x1f\x7f]|:\/\//.test(value);
}

/** Normalize the fields that may leave the service and drop credential echoes. */
export function sanitizeProviderModelDetails(value: unknown, credential = ''): ProviderModelDetails[] {
  if (!Array.isArray(value) || value.length > MAX_MODELS) return [];
  const secret = credential.trim();
  const seen = new Set<string>();
  const details: ProviderModelDetails[] = [];
  for (const item of value) {
    const row = record(item), { id } = row;
    if (!validServerModel(id) || (secret && id.includes(secret)) || seen.has(id)) continue;
    seen.add(id);
    const name = catalogText(row.name, 120, secret), description = catalogText(row.description, 2000, secret);
    const contextLength = tokenCount(row.contextLength), maxOutputTokens = tokenCount(row.maxOutputTokens);
    const type = modelTypes.find(candidate => row.type === candidate && !(secret && candidate.includes(secret)));
    if (name || description || contextLength || maxOutputTokens || type) {
      details.push({ id, ...(name ? { name } : {}), ...(description ? { description } : {}),
        ...(contextLength ? { contextLength } : {}), ...(maxOutputTokens ? { maxOutputTokens } : {}), ...(type ? { type } : {}) });
    }
  }
  return details;
}

function upstreamDetails(rows: unknown[], credential: string): Map<string, ProviderModelDetails> {
  const details = sanitizeProviderModelDetails(rows.map(item => {
    const row = record(item);
    return { id: row.id, name: row.name, description: row.description, contextLength: row.context_length,
      maxOutputTokens: tokenCount(row.max_output_tokens) ?? tokenCount(record(row.top_provider).max_completion_tokens), type: row.type };
  }), credential);
  return new Map(details.map(model => [model.id, model]));
}

/** Read the catalog using the server's own provider credential. */
export function createModelCatalog(fetchImpl: typeof fetch = fetch) {
  let cached: { identity: string; fetched: number; expires: number; models: string[] } | undefined;
  let pending: { identity: string; work: Promise<string[]> } | undefined;

  async function readRows(endpoint: string, apiKey: string, signal: AbortSignal): Promise<unknown[]> {
    const response = await fetchImpl(endpoint, { method: 'GET', redirect: 'manual', signal,
      headers: { Authorization: `Bearer ${apiKey}` } });
    const rows = record(await readProviderJson(response, MAX_BYTES)).data;
    if (!Array.isArray(rows) || rows.length > MAX_MODELS) throw unavailable();
    return rows;
  }

  async function readExtendedRows(endpoint: string, apiKey: string, signal: AbortSignal, timeoutMs: number): Promise<unknown[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(MODEL_DETAILS_TIMEOUT_MS, Math.ceil(timeoutMs / 2)));
    try { return await readRows(endpoint + MODEL_DETAILS_QUERY, apiKey, AbortSignal.any([signal, controller.signal])); }
    catch { return []; }
    finally { clearTimeout(timer); }
  }

  async function load(config: AiConfig, includeDetails = false): Promise<{ models: string[]; modelDetails: ProviderModelDetails[] }> {
    const timeoutMs = Math.min(config.timeoutMs, 10_000);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const endpoint = config.endpoint.replace(/\/chat\/completions$/, "/models");
      if (endpoint === config.endpoint) throw unavailable();
      const secret = includeDetails ? config.apiKey.trim() : '';
      // The standard endpoint supplies the snapshot IDs and order, including for active providers.
      const [rows, extendedRows] = await Promise.all([
        readRows(endpoint, config.apiKey, controller.signal),
        includeDetails ? readExtendedRows(endpoint, config.apiKey, controller.signal, timeoutMs) : [],
      ]);
      const ids = new Set<string>();
      for (const item of rows) {
        const { id } = record(item);
        if (validServerModel(id) && id !== config.apiKey && !(secret && id.includes(secret))) ids.add(id);
      }
      const models = [...ids];
      if (!includeDetails) return { models, modelDetails: [] };
      const standard = upstreamDetails(rows, secret), extended = upstreamDetails(extendedRows, secret);
      const modelDetails = models.flatMap(id => {
        const base = standard.get(id), detail = extended.get(id);
        return base || detail ? [{ ...base, ...detail, id }] : [];
      });
      return { models, modelDetails };
    } catch {
      throw unavailable();
    } finally { clearTimeout(timer); controller.abort(); }
  }

  return {
    /** Registry probes are fenced by its database lease and must reflect a new network read. */
    async probe(config: AiConfig): Promise<string[]> {
      return (await load(config)).models;
    },
    probeWithDetails: (config: AiConfig) => load(config, true),
    async list(config: AiConfig, refresh = false): Promise<string[]> {
      const identity = `${config.endpoint}\n${config.apiKey}`;
      const now = Date.now();
      if (cached?.identity === identity && cached.expires > now && (!refresh || cached.fetched + MIN_REFRESH_MS > now)) return [...cached.models];
      if (pending?.identity === identity) return [...await pending.work];
      const work = load(config).then(({ models }) => {
        const fetched = Date.now();
        cached = { identity, fetched, expires: fetched + CACHE_MS, models };
        return models;
      });
      const request = { identity, work };
      pending = request;
      try { return [...await work]; }
      finally { if (pending === request) pending = undefined; }
    },
  };
}

/** Existing consumers use cached list semantics; registry explicitly opts in to an uncached probe. */
export type ModelCatalog = Pick<ReturnType<typeof createModelCatalog>, 'list'>;
export type ProviderCatalogProbe = Pick<ReturnType<typeof createModelCatalog>, 'probe'> & Partial<Pick<ReturnType<typeof createModelCatalog>, 'probeWithDetails'>>;
