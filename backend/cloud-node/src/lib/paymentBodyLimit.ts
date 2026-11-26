import { ConfigError } from "../config.js";

/**
 * 支付回调路由级体限（B8-2b 硬化项 1，m00644 第 1 条）。
 *
 * 默认 256KiB = 262144：有意比 Spring 全局 8MiB（backend/src/main/java/com/horosa/mobile/Limits.java:5）更严，
 * 理由是回调报文远小于此，且体限在 parser 阶段生效，超限请求根本不进入验签（不花 CPU、不留副作用）。
 * 运维可用 HOROSA_PAYMENT_BODY_LIMIT_BYTES 覆盖（上限 8MiB 与 Spring 全局对齐，不鼓励放宽）。
 *
 * 非法值必须启动即抛 ConfigError（buildServer 时即失败），而不是等到第一个回调进来才 400。
 */
export const PAYMENT_BODY_LIMIT_ENV = "HOROSA_PAYMENT_BODY_LIMIT_BYTES";
export const DEFAULT_PAYMENT_BODY_LIMIT_BYTES = 256 * 1024;
export const MIN_PAYMENT_BODY_LIMIT_BYTES = 1024;
export const MAX_PAYMENT_BODY_LIMIT_BYTES = 8 * 1024 * 1024;

/**
 * 解析体限：环境变量缺失/空白 → 默认 262144；非十进制整数或越界 → ConfigError。
 * 校验口径与 src/config.ts 的 parseInteger 一致（同一套错误文案风格，便于运维排查）。
 */
export function resolvePaymentBodyLimitBytes(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env[PAYMENT_BODY_LIMIT_ENV];
  const text = typeof raw === "string" ? raw.trim() : "";
  if (text === "") return DEFAULT_PAYMENT_BODY_LIMIT_BYTES;
  if (!/^\d+$/.test(text)) {
    throw new ConfigError(`${PAYMENT_BODY_LIMIT_ENV} 必须是十进制整数，实际 "${text}"`);
  }
  const value = Number.parseInt(text, 10);
  if (!Number.isSafeInteger(value) || value < MIN_PAYMENT_BODY_LIMIT_BYTES || value > MAX_PAYMENT_BODY_LIMIT_BYTES) {
    throw new ConfigError(
      `${PAYMENT_BODY_LIMIT_ENV} 必须在 ${MIN_PAYMENT_BODY_LIMIT_BYTES}–${MAX_PAYMENT_BODY_LIMIT_BYTES} 之间，实际 ${text}`,
    );
  }
  return value;
}
