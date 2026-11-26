import { createVerify, type KeyObject } from "node:crypto";

import { ApiError } from "../errors.js";
import { isBlank, publicKeyFromFile, requireAlipay, type AlipaySettings } from "./config.js";
import { canonicalString, fen, formatUuid, invalid, strictBase64 } from "./shared.js";
import type { Confirmation } from "./types.js";

/**
 * 支付宝异步通知（逐行对齐 ProviderGateway.java:178-199 + OrderController.java:88-99）。
 * - sign_type 必须是 RSA2；签名算法 SHA256withRSA（RSA2）；
 * - 待签名串：剔除 sign / sign_type、剔除空值、key 字典序、k=v 以 & 连接（UTF-8）；
 * - 公钥 = PEM 去头尾后 Base64 解 DER(SPKI)；
 * - total_amount 用 BigDecimal.movePointRight(2).intValueExact() 语义转分（见 shared.ts fen()）。
 */
export const ALIPAY_SIGN_TYPE_RSA2 = "RSA2";

export function alipayNotice(
  params: Readonly<Record<string, string>>,
  settings: AlipaySettings,
): Confirmation {
  requireAlipay(settings);
  try {
    if ((params["sign_type"] ?? "") !== ALIPAY_SIGN_TYPE_RSA2) throw invalid();
    verifyAlipaySignature(params, publicKeyFromFile(settings.publicKeyPath));
    return {
      provider: "alipay",
      orderId: formatUuid(params["out_trade_no"] ?? ""),
      transactionId: params["trade_no"] ?? "",
      appId: params["app_id"] ?? "",
      merchantId: params["seller_id"] ?? "",
      amountFen: fen(params["total_amount"]),
      // Java Map#getOrDefault("currency","CNY")：键存在就用值（空串也算），缺失才 CNY。
      currency: Object.hasOwn(params, "currency") ? (params["currency"] ?? "") : "CNY",
      state: params["trade_status"] ?? "",
      refund: false,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw invalid();
  }
}

/** AlipaySignature.rsaCheckV1（UTF-8 / RSA2）：签名缺失、非法 Base64、验签失败一律 400。 */
export function verifyAlipaySignature(
  params: Readonly<Record<string, string>>,
  publicKey: KeyObject,
): void {
  const signature = params["sign"] ?? "";
  if (isBlank(signature)) throw invalid();
  const signatureBytes = strictBase64(signature);
  if (signatureBytes === null) throw invalid();
  const verifier = createVerify("RSA-SHA256");
  verifier.update(canonicalString(params), "utf8");
  if (!verifier.verify(publicKey, signatureBytes)) throw invalid();
}
