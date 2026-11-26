import { createSign } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import type { FastifyInstance } from "fastify";

import { buildServer } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { loadContract } from "../src/contract.js";
import type { AlipaySettings, PaymentsSettings, WechatSettings } from "../src/payments/config.js";
import type { Confirmation, PaymentSink } from "../src/payments/types.js";

/**
 * B8-2 支付回调对拍测试的共享夹具。
 *
 * 用例不复制：直接动态 import scripts/payment-parity/fixtures.mjs —— 与 scripts/payment-parity/run.mjs
 * 用的是同一份 34 例基准（Java/Node 双端对拍），因此 Node 侧重放等价于重放同一批样例。
 * 密钥全部是 fixtures 现场生成的测试密钥（禁止用于真实商户环境）。
 */

export interface ParityCase {
  readonly id: string;
  readonly provider: "wechat" | "alipay";
  readonly expect: "accepted" | "rejected";
  readonly note?: string;
  readonly configPatch?: {
    readonly wechat?: Readonly<Record<string, string>>;
    readonly alipay?: Readonly<Record<string, string>>;
  };
  readonly headers?: Readonly<Record<string, string>> | null;
  readonly body?: string;
  readonly params?: Readonly<Record<string, string>>;
}

export interface ParityFixtures {
  readonly config: {
    readonly wechat: Readonly<Record<string, string>>;
    readonly alipay: Readonly<Record<string, string>>;
  };
  readonly keys: Readonly<Record<string, string | boolean | null | undefined>>;
  readonly cases: readonly ParityCase[];
  readonly meta: { readonly nowSeconds: number; readonly tradeNo: string };
}

export interface LoadedParityFixtures {
  readonly fixtures: ParityFixtures;
  readonly keyFiles: ReadonlyMap<string, string>;
  readonly keyDir: string;
  readonly cleanup: () => void;
}

export async function loadParityFixtures(): Promise<LoadedParityFixtures> {
  const config = loadConfig({ env: {} });
  const moduleUrl = pathToFileURL(join(config.repoRoot, "scripts", "payment-parity", "fixtures.mjs")).href;
  const module = (await import(/* @vite-ignore */ moduleUrl)) as {
    buildFixtures: (options: { nowSeconds: number; keyDir: string }) => ParityFixtures;
  };
  const keyDir = mkdtempSync(join(tmpdir(), "horosa-payment-parity-"));
  const fixtures = module.buildFixtures({ nowSeconds: Math.floor(Date.now() / 1000), keyDir });
  const keyFiles = new Map<string, string>();
  for (const [name, value] of Object.entries(fixtures.keys)) {
    if (typeof value !== "string" || !value.includes("BEGIN")) continue;
    const file = join(keyDir, name + ".pem");
    writeFileSync(file, value, "utf8");
    keyFiles.set(name, file);
  }
  return { fixtures, keyFiles, keyDir, cleanup: () => rmSync(keyDir, { recursive: true, force: true }) };
}

export interface SettingsPatch {
  readonly wechat?: Readonly<Record<string, string>>;
  readonly alipay?: Readonly<Record<string, string>>;
}

/** fixtures 的 kebab 键（app-id / api-v3-key ...）→ PaymentsSettings 的 camel 键。 */
export function paymentsSettingsFor(
  loaded: LoadedParityFixtures,
  patch: SettingsPatch = {},
): PaymentsSettings {
  const requiredFile = (name: string): string => {
    const file = loaded.keyFiles.get(name);
    if (file === undefined) throw new Error("fixture 缺少密钥：" + name);
    return file;
  };
  const wechat: WechatSettings = {
    appId: readFixtureConfig(loaded.fixtures.config.wechat, "app-id"),
    merchantId: readFixtureConfig(loaded.fixtures.config.wechat, "merchant-id"),
    privateKeyPath: requiredFile("wechatMerchantPrivateKeyPem"),
    publicKeyPath: requiredFile("wechatPlatformPublicKeyPem"),
    notifyUrl: readFixtureConfig(loaded.fixtures.config.wechat, "notify-url"),
    serial: readFixtureConfig(loaded.fixtures.config.wechat, "serial"),
    platformSerial: readFixtureConfig(loaded.fixtures.config.wechat, "platform-serial"),
    apiV3Key: readFixtureConfig(loaded.fixtures.config.wechat, "api-v3-key"),
  };
  const alipay: AlipaySettings = {
    appId: readFixtureConfig(loaded.fixtures.config.alipay, "app-id"),
    merchantId: readFixtureConfig(loaded.fixtures.config.alipay, "merchant-id"),
    privateKeyPath: requiredFile("alipayPrivateKeyPem"),
    publicKeyPath: requiredFile("alipayPublicKeyPem"),
    notifyUrl: readFixtureConfig(loaded.fixtures.config.alipay, "notify-url"),
    // fixtures 未提供 return-url（Spring require 不要求），给一个合法 https 占位
    returnUrl: "https://api.horosa.test/pay/return",
  };
  return {
    wechat: applyKebabPatch(wechat, patch.wechat),
    alipay: applyKebabPatch(alipay, patch.alipay),
  };
}

function readFixtureConfig(source: Readonly<Record<string, string>>, key: string): string {
  const value = source[key];
  return typeof value === "string" ? value : "";
}

function applyKebabPatch<T extends object>(base: T, patch: Readonly<Record<string, string>> | undefined): T {
  if (patch === undefined) return base;
  const draft: Record<string, string> = { ...(base as unknown as Record<string, string>) };
  for (const [key, value] of Object.entries(patch)) draft[kebabToCamel(key)] = value;
  return draft as unknown as T;
}

export function kebabToCamel(key: string): string {
  return key.replace(/-([a-z0-9])/g, (_match, char: string) => char.toUpperCase());
}

export interface SinkSpy {
  readonly sink: PaymentSink;
  readonly confirmations: Confirmation[];
  reset: () => void;
}

export function createSinkSpy(): SinkSpy {
  const confirmations: Confirmation[] = [];
  const sink: PaymentSink = {
    confirm: (confirmation: Confirmation): void => {
      confirmations.push(confirmation);
    },
  };
  return {
    sink,
    confirmations,
    reset: () => {
      confirmations.length = 0;
    },
  };
}

export interface PaymentTestServer {
  readonly app: FastifyInstance;
  readonly sink: SinkSpy;
  readonly settings: PaymentsSettings;
  close: () => Promise<void>;
}

/** 进程内装配（不 listen）：固定时钟 + 注入 sink，便于断言副作用。 */
export async function createPaymentServer(options: {
  readonly settings: PaymentsSettings;
  readonly nowSeconds: number;
  /** 显式注入回调体限（字节）；不传则由 HOROSA_PAYMENT_BODY_LIMIT_BYTES 解析，缺省 256KiB。 */
  readonly paymentBodyLimitBytes?: number;
}): Promise<PaymentTestServer> {
  const config = loadConfig({ env: {} });
  const contract = loadContract({ repoRoot: config.repoRoot, specPath: config.specPath });
  const sink = createSinkSpy();
  const app = await buildServer({
    config,
    contract,
    payments: options.settings,
    paymentSink: sink.sink,
    nowSeconds: () => options.nowSeconds,
    paymentBodyLimitBytes: options.paymentBodyLimitBytes,
  });
  return { app, sink, settings: options.settings, close: () => app.close() };
}

/** 按 ProviderGateway.verifyWechat 的签名串规则签名：timestamp + LF + nonce + LF + body + LF。 */
export function signWechat(
  fixtures: ParityFixtures,
  timestamp: string,
  nonce: string,
  body: string,
): string {
  const privateKey = fixtures.keys["wechatPlatformPrivateKeyPem"];
  if (typeof privateKey !== "string") throw new Error("fixture 缺少 wechatPlatformPrivateKeyPem");
  const payload = timestamp + String.fromCharCode(10) + nonce + String.fromCharCode(10) + body + String.fromCharCode(10);
  return createSign("RSA-SHA256").update(payload, "utf8").sign(privateKey, "base64");
}

export function wechatHeaders(
  timestamp: string,
  nonce: string,
  serial: string,
  signature: string,
): Record<string, string> {
  return {
    "Wechatpay-Timestamp": timestamp,
    "Wechatpay-Nonce": nonce,
    "Wechatpay-Serial": serial,
    "Wechatpay-Signature": signature,
  };
}

/** application/x-www-form-urlencoded 报文（与 Servlet 的 body 参数形态一致）。 */
export function formBody(params: Readonly<Record<string, string>>): string {
  return new URLSearchParams(params).toString();
}

/** 32 位 hex → 8-4-4-4-12（ProviderGateway.formatUuid）。 */
export function dashed(hex: string): string {
  return (
    hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) + "-" +
    hex.slice(16, 20) + "-" + hex.slice(20)
  );
}

export function findParityCase(cases: readonly ParityCase[], id: string): ParityCase {
  const found = cases.find((parityCase) => parityCase.id === id);
  if (found === undefined) throw new Error("对拍用例缺失：" + id);
  return found;
}
