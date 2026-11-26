// PC 工作台域运行时（B8-4）：PcSourceController.release + PcOperationController.execute。
// GET /pc-source/release 的失败体/响应头是历史形状（ResultCode/Result + 同名头），不能走通用 {code,message}。
import type { FastifyReply } from "fastify";

import { apiErrors, ApiError } from "../errors.js";
import { readJsonBody, rawJsonRoute } from "../http/jsonBody.js";
import { deepCopyTree } from "../lib/canonical.js";
import { formatInstantLikeJava } from "../lib/instant.js";
import { respondJson, serializeWithRaw } from "../lib/rawJson.js";
import type { PcSchema } from "../pc/schema.js";
import type { CalculationAdmission } from "../services/admission.js";
import type { CoreProxy } from "../services/coreProxy.js";
import type { PcSourceRelease } from "../services/pcSourceRelease.js";
import type { RawBodyRouteHandler, RouteHandler } from "../routes/contract.js";

export const PC_ROUTE_KEYS = [
  "GET /api/v1/pc-source/release",
  "POST /api/v1/pc/operations",
] as const;

export interface PcRuntimeOptions {
  readonly core: CoreProxy;
  readonly pcSchema: PcSchema;
  readonly admission: CalculationAdmission;
  readonly release: PcSourceRelease;
  readonly now?: () => Date;
}

export interface PcRuntime {
  readonly handlers: Readonly<Record<string, RouteHandler | RawBodyRouteHandler>>;
}

/** Java URLEncoder.encode(msg, UTF-8).replace("+", "%20") 的等价物。 */
export function encodeReleaseMessage(message: string): string {
  return encodeURIComponent(message)
    .replace(/[!'()~]/g, (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase());
}

function releaseFailure(reply: FastifyReply, error: ApiError): void {
  const message = error.message;
  reply
    .code(error.status)
    .header("ResultCode", "-1")
    .header("Result", encodeReleaseMessage(message))
    .type("application/json; charset=utf-8")
    .send(serializeWithRaw({
      ResultCode: -1,
      Result: message,
      ResultMessage: message,
      code: error.code,
      message,
    }));
}

export function createPcRuntime(options: PcRuntimeOptions): PcRuntime {
  const core = options.core;
  const pcSchema = options.pcSchema;
  const admission = options.admission;
  const release = options.release;
  const now = options.now ?? (() => new Date());

  const releaseHandler: RouteHandler = async (request, reply) => {
    try {
      if (request.url.includes("?")) throw apiErrors.invalidInput();
      const lengthHeader = request.headers["content-length"];
      if (lengthHeader !== undefined && Number(lengthHeader) > 0) throw apiErrors.invalidInput();
      respondJson(reply, release.identity());
    } catch (error) {
      releaseFailure(reply, error instanceof ApiError ? error : apiErrors.invalidInput());
    }
  };

  const execute: RouteHandler = async (request, reply) => {
    const permit = admission.acquire(request.ip);
    try {
      const body = readJsonBody(request);
      const input = pcSchema.operation(body);
      const envelope = await core.postFixed(input.path, input.input, false);
      pcSchema.success(input.operation, envelope.tree);
      respondJson(reply, {
        version: 1,
        operation: input.operation,
        input: deepCopyTree(input.input),
        response: envelope.tree,
        coreVersion: core.version(),
        receivedAt: formatInstantLikeJava(now()),
      });
    } finally {
      permit.release();
    }
  };

  return {
    handlers: {
      "GET /api/v1/pc-source/release": releaseHandler,
      "POST /api/v1/pc/operations": rawJsonRoute(execute),
    },
  };
}
