import { createSign, randomUUID } from "node:crypto";

import { apiErrors } from "../../errors.js";
import type { OrderRow } from "../../repos/orders.js";
import type { PayScene } from "../../orders/providers.js";
import { isBlank, privateKeyFromFile, requireWechat, type WechatSettings } from "../config.js";
import { invalid, merchantOrderNo, parseJsonObject, stringField, type JsonObject } from "../shared.js";
import type { Confirmation } from "../types.js";
import { wechatConfirmation, verifyWechatSignature } from "../wechat.js";
import {
  DEFAULT_OUTBOUND_TIMEOUT_MS,
  isSuccessStatus,
  type HttpTransport,
  type HttpResponseSpec,
} from "./transport.js";

/**
 * 微信支付 v3 **出站**（逐行对齐 backend/src/main/java/com/horosa/mobile/ProviderGateway.java）。
 *
 * | Node                                  | Java                                              |
 * |---------------------------------------|---------------------------------------------------|
 * | wechatSignMessage()                    | wechatRequest:319-320 / pay app:260-262 的待签串   |
 * | wechatSignature()                      | sign():107-112（SHA256withRSA + Base64）           |
 * | wechatAuthorization()                  | wechatRequest:321-332（WECHATPAY2-SHA256-RSA2048） |
 * | signWithMerchantKey()                  | 出站用商户私钥；**与**回调验签用的平台公钥不是一对 |
 * | request()                              | wechatRequest:315-358（body 空串、10s、非 2xx→502、响应验签）|
 * | pay()/sync()/refund()                  | pay:227-267 / sync:360-374 / refund:399-423        |
 *
 * 三条容易写错的语义（对拍用例逐条覆盖）：
 * 1. 待签串末尾**多一个换行**：`method\npath\nts\nnonce\nbody\n`（Java 字符串拼接的最后一个 "\n" 不是分隔符）。
 * 2. GET 的 body 是空串（Java `value == null ? "" : ...`），不是省略该行——即 `GET\npath\nts\nnonce\n\n`。
 * 3. 响应必须先用**平台公钥**验签再解析（wechatRequest:356），验签失败 → 400 而不是 502。
 */

export const WECHAT_API_BASE = "https://api.mch.weixin.qq.com";

export interface WechatOutboundOptions {
  readonly settings: WechatSettings;
  readonly transport: HttpTransport;
  /** epoch 秒（Java Instant.now().getEpochSecond()）；测试注入固定值即可复现待签串。 */
  readonly nowSeconds?: () => number;
  /** Java UUID.randomUUID().toString()；测试注入固定 nonce。 */
  readonly newNonce?: () => string;
}

export interface WechatOutbound {
  pay(order: OrderRow, scene: PayScene, remoteAddress: string): Promise<unknown>;
  sync(order: OrderRow): Promise<Confirmation>;
  refund(order: OrderRow): Promise<Confirmation>;
}

/** ProviderGateway.java:319-320 / :260-262 —— 待签串。 */
export function wechatSignMessage(
  method: string,
  path: string,
  timestamp: string,
  nonce: string,
  body: string,
): string {
  return method + "\n" + path + "\n" + timestamp + "\n" + nonce + "\n" + body + "\n";
}

/** ProviderGateway.java:107-112 sign()：商户私钥 SHA256withRSA → Base64。 */
export function signWithMerchantKey(keyPath: string, message: string): string {
  const signer = createSign("RSA-SHA256");
  signer.update(message, "utf8");
  return signer.sign(privateKeyFromFile(keyPath), "base64");
}

export function wechatSignature(settings: WechatSettings, message: string): string {
  return signWithMerchantKey(settings.privateKeyPath, message);
}

/** ProviderGateway.java:321-332 —— Authorization 头（字段顺序与引号形态逐字一致）。 */
export function wechatAuthorization(
  settings: WechatSettings,
  method: string,
  path: string,
  body: string,
  timestamp: string,
  nonce: string,
): string {
  const signature = wechatSignature(settings, wechatSignMessage(method, path, timestamp, nonce, body));
  return (
    'WECHATPAY2-SHA256-RSA2048 mchid="' +
    settings.merchantId +
    '",nonce_str="' +
    nonce +
    '",timestamp="' +
    timestamp +
    '",serial_no="' +
    settings.serial +
    '",signature="' +
    signature +
    '"'
  );
}

/** ProviderGateway.java:260-262 —— APP 调起参数的 sign（appid\nts\nnonce\nprepayid\n）。 */
export function wechatAppPaySignature(
  settings: WechatSettings,
  timestamp: string,
  nonce: string,
  prepayId: string,
): string {
  return wechatSignature(
    settings,
    settings.appId + "\n" + timestamp + "\n" + nonce + "\n" + prepayId + "\n",
  );
}

export function createWechatOutbound(options: WechatOutboundOptions): WechatOutbound {
  const { settings, transport } = options;
  const clock = options.nowSeconds ?? ((): number => Math.floor(Date.now() / 1000));
  const newNonce = options.newNonce ?? ((): string => randomUUID());

  async function request(method: "GET" | "POST", path: string, bodyNode: JsonObject | null): Promise<JsonObject> {
    const body = bodyNode === null ? "" : JSON.stringify(bodyNode);
    const timestamp = String(clock());
    const nonce = newNonce();
    const authorization = wechatAuthorization(settings, method, path, body, timestamp, nonce);
    const response: HttpResponseSpec = await transport.send(
      {
        method,
        url: WECHAT_API_BASE + path,
        headers: {
          Authorization: authorization,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body,
      },
      DEFAULT_OUTBOUND_TIMEOUT_MS,
    );
    if (!isSuccessStatus(response.status)) throw apiErrors.paymentProviderUnavailable();
    // wechatRequest:351-356 —— 只取这四个头，然后对响应原文验签（用平台公钥，不是商户私钥）。
    verifyWechatSignature(response.headers, response.body, settings, clock());
    return parseJsonObject(response.body);
  }

  return {
    async pay(order: OrderRow, scene: PayScene, remoteAddress: string): Promise<unknown> {
      requireWechat(settings);
      const orderNo = merchantOrderNo(order.id);
      const body: Record<string, unknown> = {
        appid: settings.appId,
        mchid: settings.merchantId,
        description: order.productName,
        out_trade_no: orderNo,
        notify_url: settings.notifyUrl,
        amount: { total: order.amountFen, currency: "CNY" },
      };
      if (scene === "h5") {
        body["scene_info"] = {
          payer_client_ip: remoteAddress,
          h5_info: { type: "Wap" },
        };
      }
      const response = await request("POST", "/v3/pay/transactions/" + scene, body);
      if (scene === "app") {
        const prepayId = stringField(response, "prepay_id");
        if (isBlank(prepayId)) throw apiErrors.paymentProviderUnavailable();
        const timestamp = String(clock());
        const nonce = newNonce();
        return {
          appid: settings.appId,
          partnerid: settings.merchantId,
          prepayid: prepayId,
          package: "Sign=WXPay",
          noncestr: nonce,
          timestamp,
          sign: wechatAppPaySignature(settings, timestamp, nonce, prepayId),
        };
      }
      const url = stringField(response, scene === "native" ? "code_url" : "h5_url");
      if (isBlank(url)) throw apiErrors.paymentProviderUnavailable();
      return scene === "native" ? { codeUrl: url } : { url };
    },

    async sync(order: OrderRow): Promise<Confirmation> {
      requireWechat(settings);
      const orderNo = merchantOrderNo(order.id);
      const response = await request(
        "GET",
        "/v3/pay/transactions/out-trade-no/" + orderNo + "?mchid=" + settings.merchantId,
        null,
      );
      if (stringField(response, "out_trade_no") !== orderNo) throw invalid();
      return wechatConfirmation(response, false, settings);
    },

    async refund(order: OrderRow): Promise<Confirmation> {
      requireWechat(settings);
      const orderNo = merchantOrderNo(order.id);
      const response = await request("POST", "/v3/refund/domestic/refunds", {
        out_trade_no: orderNo,
        out_refund_no: "refund" + orderNo,
        notify_url: settings.notifyUrl,
        amount: { refund: order.amountFen, total: order.amountFen, currency: "CNY" },
      });
      if (stringField(response, "out_refund_no") !== "refund" + orderNo) throw invalid();
      // refund:418-422 —— 把商户号与 status 补进应答节点，再走同一个 wechatConfirmation。
      const withStatus: JsonObject = {
        ...response,
        mchid: settings.merchantId,
        refund_status: stringField(response, "status"),
      };
      return wechatConfirmation(withStatus, true, settings);
    },
  };
}
