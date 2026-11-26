import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";

import { findRepoRoot } from "./repo.js";

/**
 * 契约解析器：docs/contract/openapi.v1.json 是 /api/v1 wire format 的唯一真值
 * （由项目维护；最初的来源是现已退役的旧服务）。
 *
 * 本文件不做任何"手抄路由表"的事：Node 的路由集合 100% 来自这里读出的 operations，
 * 启动时断言 operations 数与 spec 的 x-contract.counts.operations 一致，不一致直接抛错。
 */

export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];

export type MigrationBatch = "B8-2" | "B8-3" | "B8-4" | "B8-5";

export interface ContractOperation {
  readonly method: HttpMethod;
  /** OpenAPI 模板路径，例如 /api/v1/orders/{id} */
  readonly path: string;
  /** Fastify/JS 路径，例如 /api/v1/orders/:id */
  readonly fastifyPath: string;
  readonly operationId: string;
  readonly tags: readonly string[];
  /** 迁移批次：由 tag 推导，逐条对齐设计文档 §9.4 的批次列 */
  readonly batch: MigrationBatch;
  /** 历史源码出处，不代表当前实现。 */
  readonly javaSource: string | null;
  /** spec 的 x-shape（当前冻结面全部为 opaque：静态无法从 Java 类型推断字段） */
  readonly shape: string | null;
}

export interface ContractCounts {
  readonly operations: number;
  readonly paths: number;
  readonly proxyRoutes: number;
  readonly baselineEndpoints: number;
  readonly frozenSurfaceTotal: number;
}

export interface ContractSummary {
  readonly repoRoot: string;
  readonly specPath: string;
  readonly openapi: string;
  readonly version: string;
  readonly servers: readonly string[];
  readonly counts: ContractCounts;
  readonly operations: readonly ContractOperation[];
  /** 通配代理（/api/v1/pc-source/core/**），不进 OpenAPI paths，记录在 x-proxy-routes */
  readonly proxyRoutes: readonly { readonly path: string; readonly methods: readonly string[] }[];
}

export class ContractError extends Error {
  readonly code = "CONTRACT_INVALID";

  constructor(message: string) {
    super(`[cloud-node] 契约非法：${message}`);
    this.name = "ContractError";
  }
}

export interface LoadContractOptions {
  readonly repoRoot?: string;
  readonly specPath?: string;
}

export const DEFAULT_SPEC_RELATIVE_PATH = join("docs", "contract", "openapi.v1.json");

/** 允许通过 HOROSA_CONTRACT_SPEC 覆盖（部署产物不带 docs/ 时指向打包出来的副本）。 */
export function resolveSpecPath(options: LoadContractOptions = {}): { repoRoot: string; specPath: string } {
  const repoRoot = findRepoRoot(options.repoRoot);
  const override = options.specPath ?? process.env.HOROSA_CONTRACT_SPEC;
  const specPath =
    override && override.trim() !== ""
      ? isAbsolute(override)
        ? override
        : resolve(repoRoot, override)
      : join(repoRoot, DEFAULT_SPEC_RELATIVE_PATH);
  if (!existsSync(specPath)) throw new ContractError(`契约文件不存在：${specPath}`);
  return { repoRoot, specPath };
}

/**
 * tag → 批次。依据设计文档 §9.4（40 行矩阵）的"批次"列从上到下归纳：
 * payments=#13/#14 → B8-2；auth/me/orders/products=#1–#12 → B8-3；admin=#15–#20 → B8-5；
 * 其余（charts/predict/pc/pc-source/ai/health/modules）=#20–#40 → B8-4。
 * 只用于 501 文案里的批次提示，不参与路由判定。
 */
const TAG_BATCH: Readonly<Record<string, MigrationBatch>> = {
  payments: "B8-2",
  auth: "B8-3",
  me: "B8-3",
  orders: "B8-3",
  products: "B8-3",
  charts: "B8-4",
  predict: "B8-4",
  pc: "B8-4",
  "pc-source": "B8-4",
  ai: "B8-4",
  health: "B8-4",
  modules: "B8-4",
  admin: "B8-5",
};

const DEFAULT_BATCH: MigrationBatch = "B8-4";

function batchForTags(tags: readonly string[]): MigrationBatch {
  for (const tag of tags) {
    const batch = TAG_BATCH[tag];
    if (batch) return batch;
  }
  return DEFAULT_BATCH;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function toFastifyPath(openapiPath: string): string {
  return openapiPath.replace(/{([^}/]+)}/g, (_match, rawName: string) => {
    if (!/^[A-Za-z0-9_]+$/.test(rawName)) {
      throw new ContractError(`路径参数名不合法：${openapiPath} 中的 {${rawName}}`);
    }
    return `:${rawName}`;
  });
}

/** 读契约并做结构校验（条数、operationId 唯一、路径前缀、冻结面计数）。 */
export function loadContract(options: LoadContractOptions = {}): ContractSummary {
  const { repoRoot, specPath } = resolveSpecPath(options);
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(specPath, "utf8"));
  } catch (error) {
    throw new ContractError(`无法解析 ${specPath}：${(error as Error).message}`);
  }
  if (!isRecord(parsed)) throw new ContractError(`${specPath} 顶层不是对象`);

  const openapi = asString(parsed.openapi);
  if (openapi === null || !/^3\.1(\.|$)/.test(openapi)) {
    throw new ContractError(`openapi 版本必须是 3.1.x，实际 ${String(parsed.openapi)}`);
  }
  const info = parsed.info;
  const infoVersion = isRecord(info) ? asString(info.version) : null;

  const paths = parsed.paths;
  if (!isRecord(paths)) throw new ContractError("缺少 paths 对象");

  const serversRaw = parsed.servers;
  const servers = Array.isArray(serversRaw)
    ? serversRaw.map((entry) => (isRecord(entry) ? asString(entry.url) : null)).filter((url): url is string => url !== null)
    : [];

  const contractMeta = parsed["x-contract"];
  const countsRaw = isRecord(contractMeta) ? contractMeta.counts : undefined;
  if (!isRecord(countsRaw)) throw new ContractError("缺少 x-contract.counts（冻结面计数）");
  const counts: ContractCounts = {
    operations: requireCount(countsRaw, "operations"),
    paths: requireCount(countsRaw, "paths"),
    proxyRoutes: requireCount(countsRaw, "proxyRoutes"),
    baselineEndpoints: requireCount(countsRaw, "baselineEndpoints"),
    frozenSurfaceTotal: requireCount(countsRaw, "frozenSurfaceTotal"),
  };

  const operations: ContractOperation[] = [];
  const seenIds = new Map<string, string>();
  const seenRoutes = new Map<string, string>();
  const pathNames = Object.keys(paths).sort();
  for (const path of pathNames) {
    if (!path.startsWith("/api/v1/")) {
      throw new ContractError(`paths 只允许 /api/v1 冻结面，发现 ${path}`);
    }
    const pathItem = paths[path];
    if (!isRecord(pathItem)) throw new ContractError(`paths["${path}"] 不是对象`);
    for (const [rawMethod, rawOperation] of Object.entries(pathItem)) {
      const method = rawMethod.toUpperCase();
      if (!(HTTP_METHODS as readonly string[]).includes(method)) continue;
      if (!isRecord(rawOperation)) throw new ContractError(`${method} ${path} 的 operation 不是对象`);
      const operationId = asString(rawOperation.operationId);
      if (operationId === null) throw new ContractError(`${method} ${path} 缺少 operationId`);
      const previousId = seenIds.get(operationId);
      if (previousId !== undefined) {
        throw new ContractError(`operationId 重复：${operationId}（${previousId} 与 ${method} ${path}）`);
      }
      seenIds.set(operationId, `${method} ${path}`);
      const routeKey = `${method} ${path}`;
      if (seenRoutes.has(routeKey)) throw new ContractError(`路由重复注册：${routeKey}`);
      seenRoutes.set(routeKey, operationId);

      const tags = Array.isArray(rawOperation.tags)
        ? rawOperation.tags.filter((tag): tag is string => typeof tag === "string")
        : [];
      const source = rawOperation["x-source"];
      const javaSource =
        isRecord(source) && asString(source.file) !== null && typeof source.line === "number"
          ? `${String(source.file)}:${source.line}`
          : null;
      operations.push({
        method: method as HttpMethod,
        path,
        fastifyPath: toFastifyPath(path),
        operationId,
        tags,
        batch: batchForTags(tags),
        javaSource,
        shape: asString(rawOperation["x-shape"]),
      });
    }
  }

  if (operations.length !== counts.operations) {
    throw new ContractError(
      `operations 条数与 x-contract.counts.operations 不一致：实际 ${operations.length}，声明 ${counts.operations}` +
        `（${tagSummary(operations)}）`,
    );
  }
  if (pathNames.length !== counts.paths) {
    throw new ContractError(`paths 条数与 x-contract.counts.paths 不一致：实际 ${pathNames.length}，声明 ${counts.paths}`);
  }

  const proxyRoutesRaw = parsed["x-proxy-routes"];
  const proxyRoutes = Array.isArray(proxyRoutesRaw)
    ? proxyRoutesRaw.map((entry) => {
        const record = isRecord(entry) ? entry : {};
        const proxyPath = asString(record.path) ?? "(unknown)";
        const methods = Array.isArray(record.methods)
          ? record.methods.filter((method): method is string => typeof method === "string")
          : [];
        return { path: proxyPath, methods };
      })
    : [];
  if (proxyRoutes.length !== counts.proxyRoutes) {
    throw new ContractError(
      `x-proxy-routes 条数与 counts.proxyRoutes 不一致：实际 ${proxyRoutes.length}，声明 ${counts.proxyRoutes}`,
    );
  }

  return {
    repoRoot,
    specPath,
    openapi,
    version: infoVersion ?? "unknown",
    servers,
    counts,
    operations,
    proxyRoutes,
  };
}

function requireCount(record: Record<string, unknown>, key: string): number {
  const value = record[key];
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new ContractError(`x-contract.counts.${key} 必须是非负整数，实际 ${String(value)}`);
  }
  return value;
}

function tagSummary(operations: readonly ContractOperation[]): string {
  const byTag = new Map<string, number>();
  for (const operation of operations) {
    const tag = operation.tags[0] ?? "(untagged)";
    byTag.set(tag, (byTag.get(tag) ?? 0) + 1);
  }
  return [...byTag.entries()].map(([tag, count]) => `${tag}=${count}`).join(" ");
}

/** 供日志/健康检查使用的紧凑描述。 */
export function describeContract(contract: ContractSummary): string {
  return `paths=${contract.counts.paths} operations=${contract.counts.operations} 基准冻结面=${contract.counts.baselineEndpoints} 通配代理=${contract.counts.proxyRoutes}`;
}
