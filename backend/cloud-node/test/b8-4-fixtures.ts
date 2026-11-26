// B8-4 测试夹具：CoreProxy 桩、域应用装配、PC 发布清单、AI Provider 桩。
// 约定：所有用例走 fastify.inject()，不监听端口；期望值与 Java 源码逐条对应（不 import 生产实现来"自证"）。
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { FastifyInstance } from "fastify";

import { buildServer } from "../src/app.js";
import { resolveAiConfig } from "../src/ai/config.js";
import type { CloudConfig } from "../src/config.js";
import type { Principal, PrincipalResolver } from "../src/auth/principal.js";
import type { CoreEnvelope, CoreProxy } from "../src/services/coreProxy.js";
import type { CoreSettings } from "../src/services/coreSettings.js";
import type { AiProvider } from "../src/services/aiProvider.js";
import type { RawBodyRouteHandler, RouteHandler } from "../src/routes/contract.js";
import { createMemoryChartRepository, type ChartRepository, type SavedChartRecord } from "../src/repositories/charts.js";
import { configFromEnv, contractFromConfig } from "./helpers.js";

export const TEST_USER_ID = "11111111-1111-4111-8111-111111111111";
export const OTHER_USER_ID = "22222222-2222-4222-8222-222222222222";

/** 固定已登录主体（与 auth 域解耦：charts/predict/pc/ai 只依赖 PrincipalResolver 端口）。 */
export function fixedPrincipal(userId: string = TEST_USER_ID): Principal {
  return { userId, role: "USER" };
}

export function principalResolver(userId: string = TEST_USER_ID): PrincipalResolver {
  const principal = fixedPrincipal(userId);
  return () => principal;
}

export function testCoreSettings(overrides: Partial<CoreSettings> = {}): CoreSettings {
  return Object.freeze({
    url: "http://127.0.0.1:19099",
    pythonUrl: "http://127.0.0.1:19089",
    signatureKey: "test-signature-key",
    version: "core-test-1",
    timeoutMs: 30000,
    pcSourceReleaseFile: "",
    ...overrides,
  });
}

export interface RecordedCoreCall {
  readonly path: string;
  readonly args: unknown;
  readonly python: boolean;
}

export interface StubCore extends CoreProxy {
  readonly calls: RecordedCoreCall[];
  setResult(result: unknown): void;
  setConfigured(value: boolean): void;
}

/** CoreProxy 桩：记录每次 postFixed 的 path/args/python，返回可控的 Result。 */
export function createStubCore(options: { readonly result?: unknown; readonly version?: string; readonly configured?: boolean } = {}): StubCore {
  let result: unknown = options.result ?? { ok: true };
  let configured = options.configured ?? true;
  const calls: RecordedCoreCall[] = [];
  const settings = testCoreSettings({ version: options.version ?? "core-test-1" });
  return {
    settings,
    calls,
    configured(): boolean { return configured; },
    version(): string { return settings.version; },
    allowedPaths(): readonly string[] { return ["/chart"]; },
    async postFixed(path: string, args: unknown, python: boolean): Promise<CoreEnvelope> {
      calls.push({ path, args, python });
      const tree = { ResultCode: "0", Result: result } as Record<string, unknown>;
      return { tree, rawText: JSON.stringify(tree), result };
    },
    upstream(): never {
      throw new Error("stub core.upstream() 被意外调用");
    },
    setResult(value: unknown): void { result = value; },
    setConfigured(value: boolean): void { configured = value; },
  };
}

/** 装配一个只含"本域 handlers"的应用：默认表仍由 buildServer 提供，测试通过 implemented 覆盖。 */
export async function createDomainApp(
  handlers: Readonly<Record<string, RouteHandler | RawBodyRouteHandler>>,
): Promise<FastifyInstance> {
  const config: CloudConfig = configFromEnv({});
  const contract = contractFromConfig(config);
  const app = await buildServer({ config, contract, implemented: handlers });
  await app.ready();
  return app;
}

export function emptyChartRepository(): ChartRepository {
  return createMemoryChartRepository();
}

export interface SeedChartOptions {
  readonly id?: string;
  readonly userId?: string;
  readonly name?: string;
  readonly kind?: string;
  readonly paramsJson?: string;
  readonly resultJson?: string;
  readonly coreVersion?: string;
  readonly createdAt?: number;
}

/** 直接向内存仓储写入一条存档（AI 域的事实摘要只依赖仓储记录，不依赖 charts 端点）。 */
export function seedChart(repository: ChartRepository, options: SeedChartOptions = {}): SavedChartRecord {
  const createdAt = options.createdAt ?? Date.parse("2026-10-23T02:00:00Z");
  const record: SavedChartRecord = {
    id: options.id ?? "chart-1",
    userId: options.userId ?? TEST_USER_ID,
    name: options.name ?? "示例盘",
    kind: options.kind ?? "bazi",
    coreVersion: options.coreVersion ?? "core-test-1",
    calculatedAt: createdAt,
    calculatedAtText: undefined,
    recordType: "chart",
    notes: "",
    settingsJson: "{}",
    clientSaveId: undefined,
    payloadHash: undefined,
    revision: 0,
    updatedAt: createdAt,
    createdAt,
    paramsJson: options.paramsJson ?? JSON_OBJECT_PARAMS,
    resultJson: options.resultJson ?? JSON_OBJECT_RESULT,
  };
  repository.insert(record);
  return record;
}

export const JSON_OBJECT_PARAMS =
  '{"date":"1990-01-01","time":"08:00:00","zone":"+08:00","latitude":31.2,"longitude":121.4,"gender":"male"}';
export const JSON_OBJECT_RESULT = '{"kind":"bazi","summary":"甲子"}';

/** 合法的最小模块计算请求（date/time/zone/latitude/longitude/gender 在 ModuleInput 中全部必填）。 */
export function moduleRequest(kind = "bazi"): Record<string, unknown> {
  return {
    kind,
    name: "示例",
    params: {
      date: "1990-01-01",
      time: "08:00:00",
      zone: "+08:00",
      latitude: 31.2,
      longitude: 121.4,
      gender: "male",
    },
  };
}

/** PC 发布清单的指纹规范化文本：键按字典序，字符串用 JSON 字符串，version 为整数字面量。 */
export function pcManifestCanonical(fields: {
  readonly coreFingerprint: string;
  readonly uiFingerprint: string;
  readonly pcGitHead: string;
  readonly manifestSha256: string;
  readonly adapterVersion?: string;
}): string {
  const adapterVersion = fields.adapterVersion ?? "pc-workspace-1";
  return [
    '{"adapterVersion":' + JSON.stringify(adapterVersion),
    '"coreFingerprint":' + JSON.stringify(fields.coreFingerprint),
    '"manifestSha256":' + JSON.stringify(fields.manifestSha256),
    '"pcGitHead":' + JSON.stringify(fields.pcGitHead),
    '"uiFingerprint":' + JSON.stringify(fields.uiFingerprint),
    '"version":1}',
  ].join(",");
}

export interface PcManifest {
  readonly fields: Record<string, unknown>;
  readonly file: string;
  readonly coreFingerprint: string;
  readonly cleanup: () => void;
}

/** 写一份自洽的 7 字段发布清单，并让 coreVersion 等于 coreFingerprint。 */
export function writePcManifest(options: { readonly dir?: string; readonly mutate?: (fields: Record<string, unknown>) => void } = {}): PcManifest {
  const coreFingerprint = "a".repeat(64);
  const uiFingerprint = "b".repeat(64);
  const pcGitHead = "c".repeat(40);
  const manifestSha256 = "d".repeat(64);
  const canonical = pcManifestCanonical({ coreFingerprint, uiFingerprint, pcGitHead, manifestSha256 });
  const releaseFingerprint = createHash("sha256").update(canonical, "utf8").digest("hex");
  const fields: Record<string, unknown> = {
    version: 1,
    releaseFingerprint,
    uiFingerprint,
    coreFingerprint,
    pcGitHead,
    adapterVersion: "pc-workspace-1",
    manifestSha256,
  };
  options.mutate?.(fields);
  const dir = options.dir ?? mkdtempSync(join(tmpdir(), "horosa-pc-manifest-"));
  const file = join(dir, "release.v1.json");
  writeFileSync(file, JSON.stringify(fields, null, 2), "utf8");
  return { fields, file, coreFingerprint, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

export interface StubProvider extends AiProvider {
  readonly calls: { readonly model: string; readonly question: string }[];
}

/** AI Provider 桩：返回固定结论，记录调用次数（异步作业在 whenIdle() 后可见）。 */
export function createStubProvider(options: { readonly content?: string; readonly configuration?: AiProvider["configuration"] extends () => infer R ? R : never } = {}): StubProvider {
  const calls: { model: string; question: string }[] = [];
  const configuration = options.configuration ?? null;
  return {
    configuration: () => configuration,
    async analyze(config, job): Promise<string> {
      calls.push({ model: config.model, question: job.question });
      return options.content ?? "AI 结论正文";
    },
    calls,
  };
}

/** 一个可用的 AI 配置对象（base-url 走回环，需 HOROSA_AI_ALLOW_LOOPBACK_HTTP=true）。 */
export function testAiConfig(): NonNullable<ReturnType<AiProvider["configuration"]>> {
  const configuration = resolveAiConfig({
    HOROSA_AI_BASE_URL: "http://127.0.0.1:18080/v1",
    HOROSA_AI_API_KEY: "test-api-key",
    HOROSA_AI_MODEL: "test-model",
    HOROSA_AI_PROVIDER_LABEL: "test-provider",
    HOROSA_AI_ALLOW_LOOPBACK_HTTP: "true",
  }, "test");
  if (configuration === null) throw new Error("测试 AI 配置解析失败");
  return configuration;
}
