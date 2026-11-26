import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { FastifyInstance } from "fastify";

import { buildServer } from "../src/app.js";
import { loadConfig, type CloudConfig } from "../src/config.js";
import { loadContract, type ContractOperation, type ContractSummary, type HttpMethod } from "../src/contract.js";

/**
 * 测试辅助：所有用例都走 fastify.inject()，不监听端口（设计文档 §11.1）。
 * 注意：期望值一律从 docs/contract/openapi.v1.json **独立重新推导**（readSpecOperations），
 * 不复用 src/contract.ts 的解析结果，避免"自己验证自己"。
 */

export function configFromEnv(env: NodeJS.ProcessEnv = {}): CloudConfig {
  return loadConfig({ env });
}

export function contractFromConfig(config: CloudConfig): ContractSummary {
  return loadContract({ repoRoot: config.repoRoot, specPath: config.specPath });
}

export async function createApp(
  options: { readonly env?: NodeJS.ProcessEnv; readonly contract?: ContractSummary } = {},
): Promise<FastifyInstance> {
  const config = configFromEnv(options.env);
  const contract = options.contract ?? contractFromConfig(config);
  return buildServer({ config, contract });
}

export interface SpecOperation {
  readonly method: HttpMethod;
  readonly path: string;
  readonly operationId: string;
  readonly tags: readonly string[];
}

/** 直接读 JSON 逐条枚举 operations（与 src/contract.ts 无关的独立实现）。 */
export function readSpecOperations(specPath: string): readonly SpecOperation[] {
  const doc = JSON.parse(readFileSync(specPath, "utf8")) as {
    paths: Record<string, Record<string, unknown>>;
  };
  const operations: SpecOperation[] = [];
  for (const [path, pathItem] of Object.entries(doc.paths)) {
    for (const [rawMethod, rawOperation] of Object.entries(pathItem)) {
      const method = rawMethod.toUpperCase();
      if (!["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].includes(method)) continue;
      const operation = (typeof rawOperation === "object" && rawOperation !== null ? rawOperation : {}) as {
        operationId?: unknown;
        tags?: unknown;
      };
      const operationId = String(operation.operationId ?? "");
      const tags = Array.isArray(operation.tags)
        ? operation.tags.filter((tag): tag is string => typeof tag === "string")
        : [];
      operations.push({ method: method as HttpMethod, path, operationId, tags });
    }
  }
  return operations;
}

export function sampleUrl(operation: { readonly path: string }): string {
  return operation.path.replace(/\{[^}/]+\}/g, "sample-id");
}

export function routeKeyOf(operation: { readonly method: string; readonly path: string }): string {
  return `${operation.method.toUpperCase()} ${operation.path}`;
}

export interface TempSpec {
  readonly dir: string;
  readonly file: string;
  readonly cleanup: () => void;
}

/** 复制真实契约到临时目录并允许改写，用于验证"路由表真的从 spec 派生"与"启动断言真的会拦错"。 */
export function writeTempSpec(mutate: (doc: Record<string, unknown>) => void): TempSpec {
  const config = configFromEnv();
  const source = readFileSync(config.specPath, "utf8");
  const doc = JSON.parse(source) as Record<string, unknown>;
  mutate(doc);
  const dir = mkdtempSync(join(tmpdir(), "horosa-cloud-node-contract-"));
  const file = join(dir, "openapi.test.json");
  writeFileSync(file, JSON.stringify(doc, null, 2), "utf8");
  return { dir, file, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

export function readContractCounts(specPath: string): Record<string, number> {
  const doc = JSON.parse(readFileSync(specPath, "utf8")) as {
    "x-contract"?: { counts?: Record<string, number> };
  };
  return doc["x-contract"]?.counts ?? {};
}

export function operationAt(operations: readonly ContractOperation[], index: number): ContractOperation {
  const operation = operations[index];
  if (operation === undefined) throw new Error(`operations[${index}] 不存在`);
  return operation;
}
