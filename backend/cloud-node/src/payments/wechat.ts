import { createDecipheriv, createVerify } from "node:crypto";

import { ApiError } from "../errors.js";
import { publicKeyFromFile, requireWechat, type WechatSettings } from "./config.js";
import {
  formatUuid,
  invalid,
  objectField,
  parseJsonObject,
  strictBase64,
  stringField,
  type JsonObject,
} from "./shared.js";
import type { Confirmation } from "./types.js";

/**
 * 微信支付 v3 回调（逐行对齐 backend/src/main/java/com/horosa/mobile/ProviderGateway.java:114-176）。
 *
 * 语义要点（与 Spring 逐条一致）：
 * - 验签串 = `timestamp + "\n" + nonce + "\n" + 原始 body + "\n"`，SHA256withRSA；
 * - 时间戳容差 ±300 秒；platform-serial 必须等于配置值；
 * - 平台证书公钥 = PEM 去头尾后 Base64 解 DER(SPKI)；
 * - resource 必须 AEAD_AES_256_GCM，api-v3-key 恰好 32 字节，AAD = associated_data 原文；
 * - 明文 JSON 里 amount.total 必须是 int32 整数（refund 时 amount.refund 必须等于 total）；
 * - event_type 只接受 TRANSACTION.SUCCESS / REFUND.SUCCESS（后者还要求 out_refund_no === "refund" + out_trade_no）。
 */

export const WECHAT_API_V3_KEY_BYTES = 32;
export const WECHAT_TIMESTAMP_TOLERANCE_SECONDS = 300;
export const WECHAT_GCM_TAG_BYTES = 16;
export const WECHAT_EVENT_TRANSACTION_SUCCESS = "TRANSACTION.SUCCESS";
export const WECHAT_EVENT_REFUND_SUCCESS = "REFUND.SUCCESS";
export const WECHAT_ALGORITHM_AEAD_AES_256_GCM = "AEAD_AES_256_GCM";

const INT32_MIN = -2147483648;
const INT32_MAX = 2147483647;

/** 回调头：按名取值、大小写不敏感（等价 HttpServletRequest#getHeader）。 */
export interface WechatHeaders {
  readonly [name: string]: string | undefined;
}

export function wechatNotice(
  headers: WechatHeaders,
  rawBody: string,
  settings: WechatSettings,
  nowSeconds: number,
): Confirmation {
  requireWechat(settings);
  try {
    verifyWechatSignature(headers, rawBody, settings, nowSeconds);
    const root = parseJsonObject(rawBody);
    const resource = objectField(root, "resource");
    if (stringField(resource, "algorithm") !== WECHAT_ALGORITHM_AEAD_AES_256_GCM) throw invalid();
    const key = Buffer.from(settings.apiV3Key, "utf8");
    if (key.length !== WECHAT_API_V3_KEY_BYTES) throw invalid();
    const ciphertext = strictBase64(stringField(resource, "ciphertext"));
    if (ciphertext === null || ciphertext.length <= WECHAT_GCM_TAG_BYTES) throw invalid();
    const payload = ciphertext.subarray(0, ciphertext.length - WECHAT_GCM_TAG_BYTES);
    const tag = ciphertext.subarray(ciphertext.length - WECHAT_GCM_TAG_BYTES);
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(stringField(resource, "nonce"), "utf8"),
    );
    decipher.setAAD(Buffer.from(stringField(resource, "associated_data"), "utf8"));
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(payload), decipher.final()]).toString("utf8");
    const data = parseJsonObject(plaintext);
    const eventType = stringField(root, "event_type");
    const refund = eventType === WECHAT_EVENT_REFUND_SUCCESS;
    if (!refund && eventType !== WECHAT_EVENT_TRANSACTION_SUCCESS) throw invalid();
    if (refund) {
      const outTradeNo = stringField(data, "out_trade_no");
      if (stringField(data, "out_refund_no") !== `refund${outTradeNo}`) throw invalid();
    }
    return wechatConfirmation(data, refund, settings);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw invalid();
  }
}

/**
 * ProviderGateway.java:114-128 verifyWechat（顺序与原实现一致：缺头 → serial → timestamp → 签名）。
 * 出站（wechatRequest:356 对**响应**验签）复用同一实现，故对外导出。
 */
export function verifyWechatSignature(
  headers: WechatHeaders,
  rawBody: string,
  settings: WechatSettings,
  nowSeconds: number,
): void {
  const timestamp = headerValue(headers, "wechatpay-timestamp");
  const nonce = headerValue(headers, "wechatpay-nonce");
  const serial = headerValue(headers, "wechatpay-serial");
  const signature = headerValue(headers, "wechatpay-signature");
  if (timestamp === undefined || nonce === undefined || signature === undefined) throw invalid();
  if (settings.platformSerial !== serial) throw invalid();
  // Java Long.parseLong：只接受可选负号 + 十进制数字（"+123" / " 123" / "1.5" 均抛 NumberFormatException）。
  if (!/^-?\d+$/.test(timestamp)) throw invalid();
  const seconds = Number.parseInt(timestamp, 10);
  if (!Number.isSafeInteger(seconds)) throw invalid();
  if (Math.abs(nowSeconds - seconds) > WECHAT_TIMESTAMP_TOLERANCE_SECONDS) throw invalid();
  const signatureBytes = strictBase64(signature);
  if (signatureBytes === null) throw invalid();
  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${timestamp}\n${nonce}\n${rawBody}\n`, "utf8");
  if (!verifier.verify(publicKeyFromFile(settings.publicKeyPath), signatureBytes)) throw invalid();
}

/** ProviderGateway.java:161-176 wechatConfirmation（出站 sync/refund 复用，故对外导出）。 */
export function wechatConfirmation(
  data: JsonObject,
  refund: boolean,
  settings: WechatSettings,
): Confirmation {
  const state = stringField(data, refund ? "refund_status" : "trade_state");
  const amount = objectField(data, "amount");
  const total = amount["total"];
  if (typeof total !== "number" || !Number.isInteger(total)) throw invalid();
  if (total < INT32_MIN || total > INT32_MAX) throw invalid();
  if (refund) {
    // Java: a.path("refund").asInt(-1) != a.path("total").asInt() → invalid
    if (asIntOr(amount["refund"], -1) !== total) throw invalid();
  }
  return {
    provider: "wechat",
    orderId: formatUuid(stringField(data, "out_trade_no")),
    transactionId: stringField(data, "transaction_id"),
    appId: refund ? settings.appId : stringField(data, "appid"),
    merchantId: stringField(data, "mchid"),
    amountFen: total,
    currency: stringField(amount, "currency"),
    state,
    refund,
  };
}

/** JsonNode.asInt(defaultValue) 的近似实现：整数 / 纯十进制字符串可用，其余回落默认值。 */
function asIntOr(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^-?\d+$/.test(value)) {
    const parsed = Number.parseInt(value, 10);
    if (Number.isSafeInteger(parsed)) return parsed;
  }
  return fallback;
}

function headerValue(headers: WechatHeaders, name: string): string | undefined {
  const direct = headers[name];
  if (typeof direct === "string") return direct;
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower && typeof value === "string") return value;
  }
  return undefined;
}
