import { createSign } from "node:crypto";

import { apiErrors } from "../../errors.js";
import type { OrderRow } from "../../repos/orders.js";
import type { PayScene } from "../../orders/providers.js";
import { isBlank, privateKeyFromFile, publicKeyFromFile, requireAlipay, type AlipaySettings } from "../config.js";
import {
  amountOf,
  fen,
  formatUuid,
  invalid,
  merchantOrderNo,
  parseJsonObject,
  stringField,
  type JsonObject,
} from "../shared.js";
import type { Confirmation } from "../types.js";
import { verifyAlipaySignature } from "../alipay.js";
import { DEFAULT_OUTBOUND_TIMEOUT_MS, isSuccessStatus, type HttpTransport } from "./transport.js";

/**
 * 支付宝 **出站**（逐行对齐 backend/src/main/java/com/horosa/mobile/ProviderGateway.java:227-309 / :360-397 / :399-455，
 * 其中真正发出请求与签名的是 SDK：DefaultAlipayClient + AlipaySignature，见 :213-225）。
 *
 * 迁移口径的难点是 SDK 内部做了三件事，必须逐条复现（否则签名对不上）：
 * 1. **公共参数集合**：app_id / method / format=json / charset=UTF-8 / sign_type=RSA2 / timestamp /
 *    version=1.0 / biz_content，另有可选 notify_url、return_url（page/h5）。
 * 2. **待签串**：`AlipaySignature.getSignContent`（javap 反编译确认）——取**全部**键（不剔除任何键），
 *    字典序，跳过 key 或 value 为空的项，k=v 以 & 连接；出站签名时 sign 尚未生成，故含 sign_type。
 *    注意这与**回调验签**的 getSignCheckContentV1 不同：后者会先 remove("sign") 与 remove("sign_type")。
 * 3. **响应验签**：应答形如 {"alipay_trade_query_response":{...},"sign":"..."}，
 *    验签对象是内层节点（作为参数字典，剔除 sign/sign_type），sign 取**外层**。
 *
 * 时间戳格式 yyyy-MM-dd HH:mm:ss，Asia/Shanghai（Java 侧 SDK 用 JVM 默认时区，部署环境即 CST；
 * 对拍用例注入固定串，不依赖运行环境时区）。
 */

export const ALIPAY_GATEWAY_URL = "https://openapi.alipay.com/gateway.do";
export const ALIPAY_SIGN_TYPE = "RSA2";
export const ALIPAY_CHARSET = "UTF-8";

export const ALIPAY_METHODS = Object.freeze({
  app: "alipay.trade.app.pay",
  native: "alipay.trade.precreate",
  page: "alipay.trade.page.pay",
  h5: "alipay.trade.wap.pay",
  query: "alipay.trade.query",
  refund: "alipay.trade.refund",
});

export interface AlipayOutboundOptions {
  readonly settings: AlipaySettings;
  readonly transport: HttpTransport;
  /** 注入时钟（时间戳用）；测试固定成 2026-10-23 10:00:00 之类的常量。 */
  readonly now?: () => Date;
  /** 直接注入时间戳文本（优先于 now）：对拍逐字节相等必须两侧用同一串。 */
  readonly timestampText?: () => string;
}

export interface AlipayOutbound {
  pay(order: OrderRow, scene: PayScene, remoteAddress: string): Promise<unknown>;
  sync(order: OrderRow): Promise<Confirmation>;
  refund(order: OrderRow): Promise<Confirmation>;
}

/** Java SimpleDateFormat("yyyy-MM-dd HH:mm:ss") + Asia/Shanghai（无夏令时，固定 +08:00）。 */
export function alipayTimestamp(date: Date = new Date()): string {
  return new Date(date.getTime() + 8 * 3_600_000).toISOString().slice(0, 19).replace("T", " ");
}

/** AlipaySignature.getSignContent：字典序、跳过空 key/value、含全部键（**不**剔除 sign_type）。 */
export function alipaySignContent(params: Readonly<Record<string, string>>): string {
  return Object.keys(params)
    .filter((key) => key !== "" && (params[key] ?? "") !== "")
    .sort()
    .map((key) => key + "=" + (params[key] ?? ""))
    .join("&");
}

/** AlipaySignature.rsaSign(content, privateKey, "UTF-8", "RSA2")：SHA256withRSA → Base64。 */
export function signAlipayContent(privateKeyPath: string, content: string): string {
  const signer = createSign("RSA-SHA256");
  signer.update(content, "utf8");
  return signer.sign(privateKeyFromFile(privateKeyPath), "base64");
}

/** form-urlencoded 编码（Java URLEncoder 与 URLSearchParams 的编码集在本场景一致，见 docs/parity）。 */
export function encodeAlipayParams(params: Readonly<Record<string, string>>): string {
  const search = new URLSearchParams();
  for (const key of Object.keys(params)) search.append(key, params[key] ?? "");
  return search.toString();
}

/** ProviderGateway.java:269-272 + :274/:291/:298 —— biz_content 的键顺序（Jackson 按 LinkedHashMap 写出）。 */
function alipayBizOrder(order: OrderRow, productCode?: string): Record<string, string> {
  const biz: Record<string, string> = {
    out_trade_no: merchantOrderNo(order.id),
    total_amount: amountOf(order.amountFen),
    subject: order.productName,
  };
  if (productCode !== undefined) biz["product_code"] = productCode;
  return biz;
}

/** 公共参数集合（provider 合约：不含 sign；sign 由调用方最后追加）。 */
export function alipayPublicParams(
  settings: AlipaySettings,
  method: string,
  bizContent: string,
  timestamp: string,
  extra: { readonly returnUrl?: string } = {},
): Record<string, string> {
  const params: Record<string, string> = {
    app_id: settings.appId,
    method,
    format: "json",
    charset: ALIPAY_CHARSET,
    sign_type: ALIPAY_SIGN_TYPE,
    timestamp,
    version: "1.0",
    notify_url: settings.notifyUrl,
    biz_content: bizContent,
  };
  if (extra.returnUrl !== undefined) params["return_url"] = extra.returnUrl;
  return params;
}

/** 应答内层节点 + 外层 sign → 用支付宝公钥验签（SDK DefaultAlipayClient 的默认行为）。 */
export function verifyAlipayResponse(
  method: string,
  root: JsonObject,
  settings: AlipaySettings,
): JsonObject {
  const nodeKey = method.replace(/\./g, "_") + "_response";
  const nodeValue = root[nodeKey];
  if (typeof nodeValue !== "object" || nodeValue === null || Array.isArray(nodeValue)) throw invalid();
  const node = nodeValue as JsonObject;
  const params = new Map<string, string>();
  for (const [key, value] of Object.entries(node)) {
    if (typeof value === "string") params.set(key, value);
    else if (typeof value === "number" || typeof value === "boolean") params.set(key, String(value));
  }
  params.set("sign", stringField(root, "sign"));
  const asRecord: Record<string, string> = {};
  for (const [key, value] of params) asRecord[key] = value;
  verifyAlipaySignature(asRecord, publicKeyFromFile(settings.publicKeyPath));
  return node;
}

export function createAlipayOutbound(options: AlipayOutboundOptions): AlipayOutbound {
  const { settings, transport } = options;
  const now = options.now ?? ((): Date => new Date());
  const timestampText = options.timestampText ?? ((): string => alipayTimestamp(now()));

  function signedParams(
    method: string,
    biz: Record<string, string>,
    extra: { readonly returnUrl?: string } = {},
  ): Record<string, string> {
    const params = alipayPublicParams(
      settings,
      method,
      JSON.stringify(biz),
      timestampText(),
      extra,
    );
    params["sign"] = signAlipayContent(settings.privateKeyPath, alipaySignContent(params));
    return params;
  }

  async function execute(method: string, biz: Record<string, string>): Promise<JsonObject> {
    const params = signedParams(method, biz);
    const response = await transport.send(
      {
        method: "POST",
        url: ALIPAY_GATEWAY_URL,
        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=" + ALIPAY_CHARSET },
        body: encodeAlipayParams(params),
      },
      DEFAULT_OUTBOUND_TIMEOUT_MS,
    );
    if (!isSuccessStatus(response.status)) throw apiErrors.paymentProviderUnavailable();
    const root = parseJsonObject(response.body);
    return verifyAlipayResponse(method, root, settings);
  }

  function requireSuccess(node: JsonObject): void {
    // Java: !res.isSuccess() → unavailable()；isSuccess() 等价于 code == "10000"。
    if (stringField(node, "code") !== "10000") throw apiErrors.paymentProviderUnavailable();
  }

  return {
    async pay(order: OrderRow, scene: PayScene, remoteAddress: string): Promise<unknown> {
      void remoteAddress;
      requireAlipay(settings);
      if (scene === "app") {
        // :273-279 —— product_code=QUICK_MSECURITY_PAY，SDK sdkExecute 返回 orderString（签名串即 public params）。
        const biz = alipayBizOrder(order, "QUICK_MSECURITY_PAY");
        const params = signedParams(ALIPAY_METHODS.app, biz);
        return { orderString: encodeAlipayParams(params) };
      }
      if (scene === "native") {
        // :280-287 —— precreate 走网络，qr_code 必须非空。
        const node = await execute(ALIPAY_METHODS.native, alipayBizOrder(order));
        requireSuccess(node);
        const qrCode = stringField(node, "qr_code");
        if (qrCode === "") throw apiErrors.paymentProviderUnavailable();
        return { codeUrl: qrCode };
      }
      // :288-303 —— page/h5 要求 return-url 是 https，否则 503 PAYMENT_NOT_CONFIGURED。
      const returnUrl = settings.returnUrl;
      if (!returnUrl.startsWith("https://")) throw apiErrors.paymentNotConfigured();
      const productCode = scene === "page" ? "FAST_INSTANT_TRADE_PAY" : "QUICK_WAP_WAY";
      const method = scene === "page" ? ALIPAY_METHODS.page : ALIPAY_METHODS.h5;
      const params = signedParams(method, alipayBizOrder(order, productCode), { returnUrl });
      // pageExecute("GET").getBody() 的等价物：gateway + "?" + 全量参数（含 sign）。
      return { url: ALIPAY_GATEWAY_URL + "?" + encodeAlipayParams(params) };
    },

    async sync(order: OrderRow): Promise<Confirmation> {
      requireAlipay(settings);
      const orderNo = merchantOrderNo(order.id);
      const node = await execute(ALIPAY_METHODS.query, { out_trade_no: orderNo });
      requireSuccess(node);
      if (stringField(node, "out_trade_no") !== orderNo) throw invalid();
      const currency = stringField(node, "trans_currency");
      return {
        provider: "alipay",
        orderId: formatUuid(orderNo),
        transactionId: stringField(node, "trade_no"),
        appId: settings.appId,
        merchantId: settings.merchantId,
        amountFen: fen(stringField(node, "total_amount")),
        currency: isBlank(currency) ? "CNY" : currency,
        state: stringField(node, "trade_status"),
        refund: false,
      };
    },

    async refund(order: OrderRow): Promise<Confirmation> {
      requireAlipay(settings);
      const orderNo = merchantOrderNo(order.id);
      const node = await execute(ALIPAY_METHODS.refund, {
        out_trade_no: orderNo,
        out_request_no: "refund" + orderNo,
        refund_amount: amountOf(order.amountFen),
      });
      // :436-439 —— 四道门：success、fund_change=Y、订单号一致、refund_fee 必须等于订单金额。
      if (
        stringField(node, "code") !== "10000" ||
        stringField(node, "fund_change") !== "Y" ||
        stringField(node, "out_trade_no") !== orderNo ||
        fen(stringField(node, "refund_fee")) !== order.amountFen
      ) {
        throw apiErrors.paymentProviderUnavailable();
      }
      return {
        provider: "alipay",
        orderId: order.id,
        transactionId: stringField(node, "trade_no"),
        appId: settings.appId,
        merchantId: settings.merchantId,
        amountFen: order.amountFen,
        currency: "CNY",
        state: "SUCCESS",
        refund: true,
      };
    },
  };
}
