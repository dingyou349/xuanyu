// CoreTransport 的 TS 移植（backend/src/main/java/com/horosa/mobile/CoreTransport.java）。
// 职责边界：只转发 + 校验 envelope，不做任何算法；上游返回的 Result 必须字节级保真
// （数字写法、键序、null 都由 src/lib/jsonRaw.ts 的解析树 + serializeWithRaw 保证）。
import { createHash } from "node:crypto";

import { apiErrors } from "../errors.js";
import { modulePaths } from "../catalog/modules.js";
import { isZeroDecimal } from "../lib/javaDecimal.js";
import { isRawJsonNumber, parseJsonBody } from "../lib/jsonRaw.js";
import { isJsonObject, stringifyJsonTree } from "../lib/jsonTree.js";
import { coreConfigured, type CoreSettings } from "./coreSettings.js";

export const MAX_CORE_RESPONSE_BYTES = 8 * 1024 * 1024;

/** CoreTransport 固定附加的 12 条预测/星历路径（这些不是目录模块，但必须放行）。 */
export const EXTRA_CORE_PATHS: readonly string[] = [
  "/predict/pd",
  "/predict/solarreturn",
  "/predict/lunarreturn",
  "/predict/planetaryarc",
  "/predict/profection",
  "/predict/solararc",
  "/predict/givenyear",
  "/predict/pdchart",
  "/predict/pd3d",
  "/astroextra/planetreturn",
  "/planetarium/state",
  "/astroextra/progressions",
  "/astroextra/ephemeris",
];

export interface CoreProxyOptions {
  readonly settings: CoreSettings;
  /** PC registry 的 operations[].path（由 src/pc/schema.ts 提供，避免这里反向依赖校验器） */
  readonly pcOperationPaths?: readonly string[];
  /** 测试注入的 fetch 替换（默认 globalThis.fetch） */
  readonly fetchImpl?: typeof fetch;
}

export interface CoreEnvelope {
  readonly tree: Record<string, unknown>;
  readonly rawText: string;
  readonly result: unknown;
}

export interface CoreProxy {
  readonly settings: CoreSettings;
  configured(): boolean;
  version(): string;
  /** 允许的核心路径（绝对路径，含前导 /）。 */
  allowedPaths(): readonly string[];
  postFixed(path: string, args: unknown, python: boolean): Promise<CoreEnvelope>;
  /** 502 CORE_INVALID_RESPONSE（供 /pc/operations 的 Result 校验失败复用）。 */
  upstream(): never;
}

function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function parseBaseUrl(text: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(text);
  } catch {
    throw apiErrors.coreInvalidResponse();
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw apiErrors.coreInvalidResponse();
  if (parsed.username.length > 0 || parsed.password.length > 0) throw apiErrors.coreInvalidResponse();
  if (parsed.search.length > 0 || parsed.hash.length > 0) throw apiErrors.coreInvalidResponse();
  return parsed;
}

function mediaTypeOf(header: string | null): string {
  if (header === null) return "";
  const separator = header.indexOf(";");
  const base = separator >= 0 ? header.slice(0, separator) : header;
  return base.trim().toLowerCase();
}

export function createCoreProxy(options: CoreProxyOptions): CoreProxy {
  const settings = options.settings;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const paths = new Set<string>([...modulePaths(), ...EXTRA_CORE_PATHS, ...(options.pcOperationPaths ?? [])]);
  const allowed = Object.freeze(Array.from(paths).sort());

  async function postFixed(path: string, args: unknown, python: boolean): Promise<CoreEnvelope> {
    if (!paths.has(path)) throw apiErrors.invalidInput();
    const base = python ? settings.pythonUrl : settings.url;
    if (base.trim().length === 0 || (!python && !coreConfigured(settings))) throw apiErrors.coreNotConfigured();
    const baseUrl = parseBaseUrl(base);
    const body = stringifyJsonTree(args);
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (!python) {
      headers.ClientApp = "horosa";
      headers.ClientChannel = "1";
      headers.ClientVer = "1.0";
      headers.Signature = sha256Hex(settings.signatureKey + "1horosa1.0" + body);
    }
    const url = new URL(baseUrl.toString());
    const targetPath = url.pathname.replace(/\/+$/, "") + path;
    url.pathname = targetPath;
    let response: Response;
    try {
      response = await fetchImpl(url, {
        method: "POST",
        headers,
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(settings.timeoutMs),
      });
    } catch (error) {
      if (isTimeoutError(error)) throw apiErrors.coreTimeout();
      throw apiErrors.coreInvalidResponse();
    }
    if (response.status !== 200) {
      await response.text().catch(() => "");
      throw apiErrors.coreInvalidResponse();
    }
    const contentType = mediaTypeOf(response.headers.get("content-type"));
    const pythonMedia = python && contentType === "text/html";
    if (contentType !== "application/json" && !pythonMedia) throw apiErrors.coreInvalidResponse();
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > MAX_CORE_RESPONSE_BYTES) throw apiErrors.coreInvalidResponse();
    let tree: unknown;
    try {
      tree = parseJsonBody(text);
    } catch {
      throw apiErrors.coreInvalidResponse();
    }
    if (!isJsonObject(tree)) throw apiErrors.coreInvalidResponse();
    // CoreTransport.java:96-99：ResultCode 要么是文本 "0"，要么是数值且 signum()==0。
    const resultCode = tree.ResultCode;
    const success = resultCode === "0" || (isRawJsonNumber(resultCode) && isZeroDecimal(resultCode.raw));
    if (!success) throw apiErrors.coreInvalidResponse();
    const result = tree.Result;
    if (!isJsonObject(result) || Object.keys(result).length === 0) throw apiErrors.coreInvalidResponse();
    return { tree, rawText: text, result };
  }

  return {
    settings,
    configured: () => coreConfigured(settings),
    version: () => settings.version,
    allowedPaths: () => allowed,
    postFixed,
    upstream: () => {
      throw apiErrors.coreInvalidResponse();
    },
  };
}

function isTimeoutError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const name = (error as { name?: unknown }).name;
  if (name === "TimeoutError") return true;
  const code = (error as { code?: unknown }).code;
  return code === "UND_ERR_CONNECT_TIMEOUT" || code === "UND_ERR_HEADERS_TIMEOUT" || code === "UND_ERR_BODY_TIMEOUT";
}
