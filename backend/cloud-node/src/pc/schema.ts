// PcSchema 的 TS 包装（backend/src/main/java/com/horosa/mobile/PcSchema.java）。
// 真正的规则来自 vendored 的 pc-contract/validate.ts（逐行等价物，见该文件头注释）；
// 这里只负责：加载 registry、把 Error 映射成 Spring 口径的 400/502。
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { apiErrors } from "../errors.js";
import { toNativeJson } from "../lib/jsonTree.js";
import { initPcRegistry, validatePcChart, validatePcOperation, validatePcSuccess } from "./validate.js";

export interface PcRegistry {
  readonly operations: Record<string, { readonly path: string; readonly required: readonly string[] }>;
}

export interface PcSchema {
  /** POST /pc/operations 的请求体 → {operation, path, params(native)}；非法 → 400 */
  operation(body: unknown): { operation: string; path: string; input: Record<string, unknown> };
  /** POST /charts 的 pc-v1 分支；非法 → 400 */
  chart(body: unknown): void;
  /** 上游 envelope 结构校验；失败 → 502 CORE_INVALID_RESPONSE */
  success(operation: string, envelope: unknown): void;
  /** registry 里全部 operation → 核心路径（供 CoreTransport 白名单） */
  operationPaths(): readonly string[];
  readonly registry: PcRegistry;
}

const REGISTRY_RELATIVE_PATH = join("pc-contract", "operations.v1.json");

export function createPcSchema(repoRoot: string): PcSchema {
  const file = join(repoRoot, REGISTRY_RELATIVE_PATH);
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8")) as unknown;
  } catch (error) {
    throw new Error("无法读取 PC registry " + file + "：" + (error instanceof Error ? error.message : String(error)));
  }
  initPcRegistry(parsed);
  const registry = parsed as PcRegistry;
  const operations = registry.operations ?? {};
  const paths = Object.values(operations)
    .map((entry) => entry.path)
    .filter((path): path is string => typeof path === "string");

  function toOperation(body: unknown): { operation: string; path: string; input: Record<string, unknown> } {
    const native = toNativeJson(body);
    try {
      validatePcOperation(native);
    } catch {
      throw apiErrors.invalidInput();
    }
    const request = native as { operation: string; params: Record<string, unknown> };
    const definition = operations[request.operation];
    if (definition === undefined || typeof definition.path !== "string") throw apiErrors.invalidInput();
    return { operation: request.operation, path: definition.path, input: request.params };
  }

  return {
    operation: toOperation,
    chart: (body: unknown): void => {
      const native = toNativeJson(body);
      try {
        validatePcChart(native);
      } catch {
        throw apiErrors.invalidInput();
      }
    },
    success: (operation: string, envelope: unknown): void => {
      try {
        validatePcSuccess(operation, toNativeJson(envelope));
      } catch {
        throw apiErrors.coreInvalidResponse();
      }
    },
    operationPaths: () => paths,
    registry,
  };
}
