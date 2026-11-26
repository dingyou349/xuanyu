import { readFileSync } from "node:fs";

import { createPrivateKey, createPublicKey, type KeyObject } from "node:crypto";

import { apiErrors } from "../errors.js";

/**
 * 支付渠道配置：逐项对齐 Spring 的 `horosa.payments.{wechat,alipay}.*`
 * （backend/src/main/resources/application.yml:46-62，语义见 ProviderGateway.java:50-62）。
 * 设计文档 §6.4 的环境变量映射：`payments.wechat.*` → `HOROSA_WECHAT_*`、`payments.alipay.*` → `HOROSA_ALIPAY_*`。
 *
 * 与 Spring 一致：**配置不全不在启动期报错**，而是在每次回调时按 ProviderGateway.require() 判定 503
 * （PAYMENT_NOT_CONFIGURED）。这样对拍用例里的 "配置缺省 → 503" 才能逐字复现；
 * 设计文档 §6.4 的启动 fail-fast 留到 B8-3 真正接管流量时再加（见 docs/architecture/2026-10-23-b8-2-payments.md）。
 */

export interface WechatSettings {
  readonly appId: string;
  readonly merchantId: string;
  readonly privateKeyPath: string;
  /** 微信平台证书/公钥路径（验签用；ProviderGateway.java:101-105 读 SPKI base64） */
  readonly publicKeyPath: string;
  readonly notifyUrl: string;
  readonly serial: string;
  readonly platformSerial: string;
  readonly apiV3Key: string;
}

export interface AlipaySettings {
  readonly appId: string;
  readonly merchantId: string;
  readonly privateKeyPath: string;
  /** 支付宝公钥路径（RSA2 验签用） */
  readonly publicKeyPath: string;
  readonly notifyUrl: string;
  readonly returnUrl: string;
}

export interface PaymentsSettings {
  readonly wechat: WechatSettings;
  readonly alipay: AlipaySettings;
}

/** `payload.wechat.merchant-id` 这类 kebab 键 → 环境变量后缀。 */
const WECHAT_ENV: Readonly<Record<keyof WechatSettings, string>> = Object.freeze({
  appId: "HOROSA_WECHAT_APP_ID",
  merchantId: "HOROSA_WECHAT_MERCHANT_ID",
  privateKeyPath: "HOROSA_WECHAT_PRIVATE_KEY_PATH",
  publicKeyPath: "HOROSA_WECHAT_PUBLIC_KEY_PATH",
  notifyUrl: "HOROSA_WECHAT_NOTIFY_URL",
  serial: "HOROSA_WECHAT_SERIAL",
  platformSerial: "HOROSA_WECHAT_PLATFORM_SERIAL",
  apiV3Key: "HOROSA_WECHAT_API_V3_KEY",
});

const ALIPAY_ENV: Readonly<Record<keyof AlipaySettings, string>> = Object.freeze({
  appId: "HOROSA_ALIPAY_APP_ID",
  merchantId: "HOROSA_ALIPAY_MERCHANT_ID",
  privateKeyPath: "HOROSA_ALIPAY_PRIVATE_KEY_PATH",
  publicKeyPath: "HOROSA_ALIPAY_PUBLIC_KEY_PATH",
  notifyUrl: "HOROSA_ALIPAY_NOTIFY_URL",
  returnUrl: "HOROSA_ALIPAY_RETURN_URL",
});

export function loadPaymentsSettings(env: NodeJS.ProcessEnv = process.env): PaymentsSettings {
  return Object.freeze({
    wechat: Object.freeze({
      appId: env[WECHAT_ENV.appId] ?? "",
      merchantId: env[WECHAT_ENV.merchantId] ?? "",
      privateKeyPath: env[WECHAT_ENV.privateKeyPath] ?? "",
      publicKeyPath: env[WECHAT_ENV.publicKeyPath] ?? "",
      notifyUrl: env[WECHAT_ENV.notifyUrl] ?? "",
      serial: env[WECHAT_ENV.serial] ?? "",
      platformSerial: env[WECHAT_ENV.platformSerial] ?? "",
      apiV3Key: env[WECHAT_ENV.apiV3Key] ?? "",
    }),
    alipay: Object.freeze({
      appId: env[ALIPAY_ENV.appId] ?? "",
      merchantId: env[ALIPAY_ENV.merchantId] ?? "",
      privateKeyPath: env[ALIPAY_ENV.privateKeyPath] ?? "",
      publicKeyPath: env[ALIPAY_ENV.publicKeyPath] ?? "",
      notifyUrl: env[ALIPAY_ENV.notifyUrl] ?? "",
      returnUrl: env[ALIPAY_ENV.returnUrl] ?? "",
    }),
  });
}

/** Java String.isBlank() 的等价判定（trim 后为空）。 */
export function isBlank(value: string | undefined): boolean {
  return typeof value !== "string" || value.trim() === "";
}

/** ProviderGateway.java:54-62 —— 五个基础键 + notify-url 必须 https + 微信三个额外键。 */
export function requireWechat(settings: WechatSettings): void {
  for (const value of [settings.appId, settings.merchantId, settings.privateKeyPath, settings.publicKeyPath, settings.notifyUrl]) {
    if (isBlank(value)) throw apiErrors.paymentNotConfigured();
  }
  if (!settings.notifyUrl.startsWith("https://")) throw apiErrors.paymentNotConfigured();
  for (const value of [settings.serial, settings.platformSerial, settings.apiV3Key]) {
    if (isBlank(value)) throw apiErrors.paymentNotConfigured();
  }
}

/** ProviderGateway.java:54-58 —— 支付宝只要求五个基础键。 */
export function requireAlipay(settings: AlipaySettings): void {
  for (const value of [settings.appId, settings.merchantId, settings.privateKeyPath, settings.publicKeyPath, settings.notifyUrl]) {
    if (isBlank(value)) throw apiErrors.paymentNotConfigured();
  }
  if (!settings.notifyUrl.startsWith("https://")) throw apiErrors.paymentNotConfigured();
}

/**
 * ProviderGateway.java:89-93 keyText()：读 PEM 文件 → 去掉 "-----BEGIN/END xxx-----" → 去掉所有空白 →
 * Base64.getDecoder().decode() 得到 DER。这里等价返回 DER Buffer。
 */
export function keyDer(keyPath: string): Buffer {
  const text = readFileSync(keyPath, "utf8")
    .replace(/-----[^-]+-----/g, "")
    .replace(/\s/g, "");
  return Buffer.from(text, "base64");
}

/** 商户私钥：DER(PKCS#8) → KeyObject（对应 Java ProviderGateway.java:95-99 的 PKCS8EncodedKeySpec）。 */
export function privateKeyFromFile(keyPath: string): KeyObject {
  return createPrivateKey({ key: keyDer(keyPath), format: "der", type: "pkcs8" });
}

/** 支付宝/微信验签公钥：DER(SPKI) → KeyObject（对应 Java X509EncodedKeySpec）。 */
export function publicKeyFromFile(keyPath: string): KeyObject {
  return createPublicKey({ key: keyDer(keyPath), format: "der", type: "spki" });
}
