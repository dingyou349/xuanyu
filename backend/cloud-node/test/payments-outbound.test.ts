import { createSign, createVerify, generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ApiError } from "../src/errors.js";
import { createOrderService } from "../src/orders/service.js";
import { createConfiguredProviderPort, type ProviderPortDeps } from "../src/orders/providers.js";
import type { AlipaySettings, PaymentsSettings, WechatSettings } from "../src/payments/config.js";
import {
  ALIPAY_GATEWAY_URL,
  alipaySignContent,
  createAlipayOutbound,
  encodeAlipayParams,
  verifyAlipayResponse,
} from "../src/payments/outbound/alipay.js";
import {
  createWechatOutbound,
  wechatSignMessage,
} from "../src/payments/outbound/wechat.js";
import type { HttpRequestSpec, HttpResponseSpec, HttpTransport } from "../src/payments/outbound/transport.js";
import { canonicalString } from "../src/payments/shared.js";
import type { OrderRow } from "../src/repos/orders.js";
import type { ProductRow } from "../src/repos/orders.js";
import { createMemoryOrderStores } from "../src/repos/orders.js";

/**
 * B8-3c（task-39 item3）出站签名的 Node 侧自检。
 *
 * 这里只证明「Node 组装的字节与自己的签名/验签自洽」，**不证明与 Java 逐字节相等**——
 * 那是 scripts/payment-parity/outbound.mjs + test/payments-outbound-parity.test.ts 的职责
 * （Java 侧用 ProviderGateway 真方法 / 官方 SDK 产出基准值）。两边分开是因为：
 * - 本文件可在无 maven 环境跑（CI 默认门禁）；
 * - 对拍文件需要 mvn 与 JDK，缺环境时自动跳过而不是让整包失败。
 *
 * 关键断言点（每条都对应 Java 真值，见 ProviderGateway.java 行号注释）：
 * 1. 微信待签串末尾多一个换行、GET body 为空串（:315-320）；
 * 2. Authorization 的字段顺序/引号形态（:321-332）；
 * 3. 响应必须用**平台公钥**验签，失败 400 而不是 502（:351-356）；
 * 4. 支付宝待签串含 sign_type、字典序、跳过空值（AlipaySignature.getSignContent）；
 * 5. 支付宝 page/h5 的 return-url 非 https → 503（:288-303）。
 */

class FakeTransport implements HttpTransport {
  readonly requests: HttpRequestSpec[] = [];
  private readonly queue: HttpResponseSpec[] = [];

  enqueue(response: HttpResponseSpec): void {
    this.queue.push(response);
  }

  async send(request: HttpRequestSpec, timeoutMs: number): Promise<HttpResponseSpec> {
    void timeoutMs;
    this.requests.push(request);
    const next = this.queue.shift();
    if (next === undefined) throw new Error("FakeTransport: 没有预置响应");
    return next;
  }
}

interface KeyFiles {
  readonly dir: string;
  readonly merchantPrivatePath: string;
  readonly merchantPublicPath: string;
  readonly merchantPublicPem: string;
  readonly platformPrivatePem: string;
  readonly platformPublicPath: string;
  readonly alipayPrivatePath: string;
  readonly alipayPublicPath: string;
  readonly alipayPrivatePem: string;
  readonly alipayPublicPem: string;
}

function makeKeyFiles(): KeyFiles {
  const dir = mkdtempSync(join(tmpdir(), "horosa-outbound-"));
  const merchant = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const platform = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const alipay = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const write = (name: string, text: string): string => {
    const path = join(dir, name);
    writeFileSync(path, text, "utf8");
    return path;
  };
  return {
    dir,
    merchantPrivatePath: write("merchant-private.pem", merchant.privateKey),
    merchantPublicPath: write("merchant-public.pem", merchant.publicKey),
    merchantPublicPem: merchant.publicKey,
    platformPrivatePem: platform.privateKey,
    platformPublicPath: write("platform-public.pem", platform.publicKey),
    alipayPrivatePath: write("alipay-private.pem", alipay.privateKey),
    alipayPublicPath: write("alipay-public.pem", alipay.publicKey),
    alipayPrivatePem: alipay.privateKey,
    alipayPublicPem: alipay.publicKey,
  };
}

const NOW_SECONDS = 1761206400; // 2025-10-23T08:00:00Z（与 B8-2 对拍基准同一时刻）
const NONCE = "parity-nonce-0001";
const ORDER_ID = "11111111-2222-3333-4444-555555555555";
const ORDER_NO = "11111111222233334444555555555555";
const NOTIFY_URL = "https://api.example.test/api/v1/payments/wechat/notify";
const PLATFORM_SERIAL = "PLATFORM-SERIAL-PARITY";

let keys: KeyFiles;

function orderRow(overrides: Partial<OrderRow> = {}): OrderRow {
  return {
    id: ORDER_ID,
    createdAt: new Date(NOW_SECONDS * 1000),
    userId: "user-1",
    productId: "prod-month",
    productName: "会员月卡",
    amountFen: 300,
    durationDays: 30,
    status: "PENDING",
    provider: "wechat",
    transactionId: null,
    refundRequested: false,
    version: 1,
    ...overrides,
  };
}

/** 用平台私钥签微信应答（ts\nnonce\nbody\n），返回可直接塞给 transport 的响应。 */
function wechatSignedResponse(body: string, status = 200): HttpResponseSpec {
  const signer = createSign("RSA-SHA256");
  signer.update(NOW_SECONDS + "\n" + NONCE + "\n" + body + "\n", "utf8");
  const signature = signer.sign(keys.platformPrivatePem, "base64");
  return {
    status,
    headers: {
      "Wechatpay-Timestamp": String(NOW_SECONDS),
      "Wechatpay-Nonce": NONCE,
      "Wechatpay-Serial": PLATFORM_SERIAL,
      "Wechatpay-Signature": signature,
    },
    body,
  };
}

function wechatSettings(overrides: Partial<WechatSettings> = {}): WechatSettings {
  return {
    appId: "wx-parity-app",
    merchantId: "wx-parity-mch",
    privateKeyPath: keys.merchantPrivatePath,
    publicKeyPath: keys.platformPublicPath,
    notifyUrl: NOTIFY_URL,
    serial: "MERCHANT-SERIAL-PARITY",
    platformSerial: PLATFORM_SERIAL,
    apiV3Key: "parity-api-v3-key-0123456789abcd",
    ...overrides,
  };
}

function alipaySettings(overrides: Partial<AlipaySettings> = {}): AlipaySettings {
  return {
    appId: "2021000000000000",
    merchantId: "2088000000000000",
    privateKeyPath: keys.alipayPrivatePath,
    publicKeyPath: keys.alipayPublicPath,
    notifyUrl: "https://api.example.test/api/v1/payments/alipay/notify",
    returnUrl: "https://web.example.test/pay/return",
    ...overrides,
  };
}

function paymentsSettings(wechat: Partial<WechatSettings> = {}, alipay: Partial<AlipaySettings> = {}): PaymentsSettings {
  return { wechat: wechatSettings(wechat), alipay: alipaySettings(alipay) };
}

function expectApiError(error: unknown, status: number, code: string): void {
  expect(error).toBeInstanceOf(ApiError);
  const apiError = error as ApiError;
  expect(apiError.status).toBe(status);
  expect(apiError.code).toBe(code);
}

/** Java AlipaySignature.getSignContent：字典序、跳过空值、含 sign_type。 */
function signWithPrivatePem(content: string, privatePem: string): string {
  const signer = createSign("RSA-SHA256");
  signer.update(content, "utf8");
  return signer.sign(privatePem, "base64");
}

/** 支付宝应答：内层节点 + 外层 sign（内层标量字段 + sign 作为验签参数）。 */
function alipaySignedResponse(method: string, node: Record<string, string>, status = 200): HttpResponseSpec {
  const signContent = canonicalString(node);
  const signature = signWithPrivatePem(signContent, keys.alipayPrivatePem);
  const body = JSON.stringify({ [method.replace(/\./g, "_") + "_response"]: node, sign: signature });
  return { status, headers: {}, body };
}

function parseForm(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of new URLSearchParams(text)) result[key] = value;
  return result;
}

function withoutSign(params: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(params).filter(([key]) => key !== "sign"));
}

function verifyWithPublicPem(content: string, signature: string, publicPem: string): boolean {
  const verifier = createVerify("RSA-SHA256");
  verifier.update(content, "utf8");
  return verifier.verify(publicPem, signature, "base64");
}

beforeAll(() => {
  keys = makeKeyFiles();
});

afterAll(() => {
  rmSync(keys.dir, { recursive: true, force: true });
});

describe("微信出站（ProviderGateway.java:227-267 / :315-358）", () => {
  function outbound(transport: FakeTransport, overrides: Partial<WechatSettings> = {}) {
    return createWechatOutbound({
      settings: wechatSettings(overrides),
      transport,
      nowSeconds: () => NOW_SECONDS,
      newNonce: () => NONCE,
    });
  }

  it("APP 下单：URL/body/Authorization 逐字符符合 Java 组装，且待签串末尾多一个换行", async () => {
    const transport = new FakeTransport();
    transport.enqueue(wechatSignedResponse(JSON.stringify({ prepay_id: "wx-prepay-1" })));
    const payload = await outbound(transport).pay(orderRow(), "app", "203.0.113.9");

    expect(transport.requests).toHaveLength(1);
    const request = transport.requests[0]!;
    expect(request.method).toBe("POST");
    expect(request.url).toBe("https://api.mch.weixin.qq.com/v3/pay/transactions/app");
    expect(request.headers["Content-Type"]).toBe("application/json");
    expect(request.headers["Accept"]).toBe("application/json");
    // Java :232-240 LinkedHashMap 的键顺序（场景信息只在 h5 出现）。
    expect(request.body).toBe(
      JSON.stringify({
        appid: "wx-parity-app",
        mchid: "wx-parity-mch",
        description: "会员月卡",
        out_trade_no: ORDER_NO,
        notify_url: NOTIFY_URL,
        amount: { total: 300, currency: "CNY" },
      }),
    );

    const authorization = request.headers["Authorization"] ?? "";
    expect(authorization.startsWith('WECHATPAY2-SHA256-RSA2048 mchid="wx-parity-mch",nonce_str="')).toBe(true);
    expect(authorization).toContain('timestamp="' + NOW_SECONDS + '"');
    expect(authorization).toContain('serial_no="MERCHANT-SERIAL-PARITY"');
    const signature = /signature="([^"]+)"/.exec(authorization)?.[1] ?? "";
    const message = wechatSignMessage("POST", "/v3/pay/transactions/app", String(NOW_SECONDS), NONCE, request.body);
    expect(message.endsWith("\n")).toBe(true);
    expect(verifyWithPublicPem(message, signature, keys.merchantPublicPem)).toBe(true);

    // APP 调起参数（Java :242-263）：package 固定 "Sign=WXPay"，sign 用 appid\nts\nnonce\nprepayid\n。
    expect(payload).toMatchObject({
      appid: "wx-parity-app",
      partnerid: "wx-parity-mch",
      prepayid: "wx-prepay-1",
      package: "Sign=WXPay",
      noncestr: NONCE,
      timestamp: String(NOW_SECONDS),
    });
    const appSign = (payload as { sign: string }).sign;
    const appMessage = "wx-parity-app\n" + NOW_SECONDS + "\n" + NONCE + "\nwx-prepay-1\n";
    expect(verifyWithPublicPem(appMessage, appSign, keys.merchantPublicPem)).toBe(true);
  });

  it("H5 下单：body 追加 scene_info（payer_client_ip + h5_info.type=Wap），返回 h5_url", async () => {
    const transport = new FakeTransport();
    transport.enqueue(wechatSignedResponse(JSON.stringify({ h5_url: "https://wx.example/h5" })));
    const payload = await outbound(transport).pay(orderRow(), "h5", "203.0.113.9");
    expect(transport.requests[0]!.url).toBe("https://api.mch.weixin.qq.com/v3/pay/transactions/h5");
    expect(transport.requests[0]!.body).toContain('"scene_info":{"payer_client_ip":"203.0.113.9","h5_info":{"type":"Wap"}}');
    expect(payload).toEqual({ url: "https://wx.example/h5" });
  });

  it("NATIVE 下单：返回 code_url → {codeUrl}；code_url 为空 → 502", async () => {
    const okTransport = new FakeTransport();
    okTransport.enqueue(wechatSignedResponse(JSON.stringify({ code_url: "weixin://wxpay/abc" })));
    expect(await outbound(okTransport).pay(orderRow(), "native", "203.0.113.9")).toEqual({ codeUrl: "weixin://wxpay/abc" });

    const emptyTransport = new FakeTransport();
    emptyTransport.enqueue(wechatSignedResponse(JSON.stringify({ code_url: "" })));
    await expect(outbound(emptyTransport).pay(orderRow(), "native", "203.0.113.9")).rejects.toSatisfy((error: unknown) => {
      expectApiError(error, 502, "PAYMENT_PROVIDER_UNAVAILABLE");
      return true;
    });
  });

  it("sync：GET 的 body 必须是空串（不是 null/undefined），应答验签后映射 Confirmation", async () => {
    const transport = new FakeTransport();
    transport.enqueue(
      wechatSignedResponse(
        JSON.stringify({
          appid: "wx-parity-app",
          mchid: "wx-parity-mch",
          out_trade_no: ORDER_NO,
          transaction_id: "wx-tx-1",
          trade_state: "SUCCESS",
          amount: { total: 300, currency: "CNY" },
        }),
      ),
    );
    const confirmation = await outbound(transport).sync(orderRow({ provider: "wechat" }));
    const request = transport.requests[0]!;
    expect(request.method).toBe("GET");
    expect(request.url).toBe(
      "https://api.mch.weixin.qq.com/v3/pay/transactions/out-trade-no/" + ORDER_NO + "?mchid=wx-parity-mch",
    );
    expect(request.body).toBe("");
    expect(confirmation).toEqual({
      provider: "wechat",
      orderId: ORDER_ID,
      transactionId: "wx-tx-1",
      appId: "wx-parity-app",
      merchantId: "wx-parity-mch",
      amountFen: 300,
      currency: "CNY",
      state: "SUCCESS",
      refund: false,
    });
  });

  it("refund：out_refund_no=refund<orderNo>，应答补 mchid+refund_status 后映射 refund=true", async () => {
    const transport = new FakeTransport();
    transport.enqueue(
      wechatSignedResponse(
        JSON.stringify({
          out_trade_no: ORDER_NO,
          out_refund_no: "refund" + ORDER_NO,
          status: "SUCCESS",
          amount: { refund: 300, total: 300, currency: "CNY" },
          transaction_id: "wx-tx-1",
        }),
      ),
    );
    const confirmation = await outbound(transport).refund(orderRow({ provider: "wechat", transactionId: "wx-tx-1" }));
    expect(transport.requests[0]!.url).toBe("https://api.mch.weixin.qq.com/v3/refund/domestic/refunds");
    expect(transport.requests[0]!.body).toBe(
      JSON.stringify({
        out_trade_no: ORDER_NO,
        out_refund_no: "refund" + ORDER_NO,
        notify_url: NOTIFY_URL,
        amount: { refund: 300, total: 300, currency: "CNY" },
      }),
    );
    expect(confirmation).toEqual({
      provider: "wechat",
      orderId: ORDER_ID,
      transactionId: "wx-tx-1",
      appId: "wx-parity-app",
      merchantId: "wx-parity-mch",
      amountFen: 300,
      currency: "CNY",
      state: "SUCCESS",
      refund: true,
    });
  });

  it("非 2xx → 502 PAYMENT_PROVIDER_UNAVAILABLE", async () => {
    const transport = new FakeTransport();
    transport.enqueue({ status: 500, headers: {}, body: "{}" });
    await expect(outbound(transport).sync(orderRow())).rejects.toSatisfy((error: unknown) => {
      expectApiError(error, 502, "PAYMENT_PROVIDER_UNAVAILABLE");
      return true;
    });
  });

  it("应答签名无效 → 400（不是 502）；serial 不匹配同样 400", async () => {
    const tampered = new FakeTransport();
    const response = wechatSignedResponse(JSON.stringify({ code_url: "weixin://wxpay/abc" }));
    tampered.enqueue({ ...response, body: JSON.stringify({ code_url: "weixin://wxpay/EVIL" }) });
    await expect(outbound(tampered).pay(orderRow(), "native", "203.0.113.9")).rejects.toSatisfy((error: unknown) => {
      expectApiError(error, 400, "PAYMENT_VERIFICATION_FAILED");
      return true;
    });

    const wrongSerial = new FakeTransport();
    const serialResponse = wechatSignedResponse(JSON.stringify({ code_url: "weixin://wxpay/abc" }));
    wrongSerial.enqueue({
      ...serialResponse,
      headers: { ...serialResponse.headers, "Wechatpay-Serial": "OTHER-SERIAL" },
    });
    await expect(outbound(wrongSerial).pay(orderRow(), "native", "203.0.113.9")).rejects.toSatisfy((error: unknown) => {
      expectApiError(error, 400, "PAYMENT_VERIFICATION_FAILED");
      return true;
    });
  });

  it("配置缺失 → 503 PAYMENT_NOT_CONFIGURED（require 先于签名/网络）", async () => {
    const transport = new FakeTransport();
    await expect(outbound(transport, { appId: "" }).pay(orderRow(), "app", "203.0.113.9")).rejects.toSatisfy(
      (error: unknown) => {
        expectApiError(error, 503, "PAYMENT_NOT_CONFIGURED");
        return true;
      },
    );
    expect(transport.requests).toHaveLength(0);
  });
});

describe("支付宝出站（ProviderGateway.java:227-309 / :360-397 / :399-455）", () => {
  function outbound(transport: FakeTransport, overrides: Partial<AlipaySettings> = {}, timestampText?: string) {
    return createAlipayOutbound({
      settings: alipaySettings(overrides),
      transport,
      timestampText: () => timestampText ?? "2026-10-23 10:00:00",
    });
  }

  it("APP 下单：orderString 是 form-urlencoded 全量参数，签名可用 AlipaySignature.getSignContent 复算", async () => {
    const transport = new FakeTransport();
    const payload = await outbound(transport).pay(orderRow({ provider: "alipay" }), "app", "203.0.113.9");
    expect(transport.requests).toHaveLength(0); // sdkExecute 是离线签名，不发请求
    const orderString = (payload as { orderString: string }).orderString;
    const params = parseForm(orderString);
    expect(params["app_id"]).toBe("2021000000000000");
    expect(params["method"]).toBe("alipay.trade.app.pay");
    expect(params["format"]).toBe("json");
    expect(params["charset"]).toBe("UTF-8");
    expect(params["sign_type"]).toBe("RSA2");
    expect(params["version"]).toBe("1.0");
    expect(params["timestamp"]).toBe("2026-10-23 10:00:00");
    expect(params["notify_url"]).toBe("https://api.example.test/api/v1/payments/alipay/notify");
    expect(JSON.parse(params["biz_content"] ?? "{}")).toEqual({
      out_trade_no: ORDER_NO,
      total_amount: "3.00",
      subject: "会员月卡",
      product_code: "QUICK_MSECURITY_PAY",
    });

    const signature = params["sign"] ?? "";
    // 出站待签串 = getSignContent（含 sign_type），与回调验签的 canonicalString（剔除 sign/sign_type）不同。
    const content = alipaySignContent(withoutSign(params));
    expect(content).toContain("sign_type=RSA2");
    expect(verifyWithPublicPem(content, signature, keys.alipayPublicPem)).toBe(true);
  });

  it("NATIVE 下单：precreate 应答 code=10000 + qr_code → {codeUrl}；qr_code 空 → 502", async () => {
    const transport = new FakeTransport();
    transport.enqueue(
      alipaySignedResponse("alipay.trade.precreate", { code: "10000", msg: "Success", qr_code: "https://qr.alipay.com/abc" }),
    );
    expect(await outbound(transport).pay(orderRow({ provider: "alipay" }), "native", "203.0.113.9")).toEqual({
      codeUrl: "https://qr.alipay.com/abc",
    });
    const request = transport.requests[0]!;
    expect(request.url).toBe(ALIPAY_GATEWAY_URL);
    expect(request.headers["Content-Type"]).toBe("application/x-www-form-urlencoded;charset=UTF-8");
    const params = parseForm(request.body);
    expect(params["method"]).toBe("alipay.trade.precreate");
    expect(JSON.parse(params["biz_content"] ?? "{}")).toEqual({
      out_trade_no: ORDER_NO,
      total_amount: "3.00",
      subject: "会员月卡",
    });
    expect(verifyWithPublicPem(alipaySignContent(withoutSign(params)), params["sign"] ?? "", keys.alipayPublicPem)).toBe(true);

    const empty = new FakeTransport();
    empty.enqueue(alipaySignedResponse("alipay.trade.precreate", { code: "10000", qr_code: "" }));
    await expect(outbound(empty).pay(orderRow({ provider: "alipay" }), "native", "203.0.113.9")).rejects.toSatisfy(
      (error: unknown) => {
        expectApiError(error, 502, "PAYMENT_PROVIDER_UNAVAILABLE");
        return true;
      },
    );
  });

  it("PAGE 下单：return-url 必须 https（否则 503），返回 gateway + 签名参数 URL", async () => {
    const transport = new FakeTransport();
    const payload = await outbound(transport).pay(orderRow({ provider: "alipay" }), "page", "203.0.113.9");
    const url = (payload as { url: string }).url;
    expect(url.startsWith(ALIPAY_GATEWAY_URL + "?")).toBe(true);
    const params = parseForm(url.slice(ALIPAY_GATEWAY_URL.length + 1));
    expect(params["method"]).toBe("alipay.trade.page.pay");
    expect(params["return_url"]).toBe("https://web.example.test/pay/return");
    expect(JSON.parse(params["biz_content"] ?? "{}")["product_code"]).toBe("FAST_INSTANT_TRADE_PAY");
    expect(encodeAlipayParams(params)).toBe(url.slice(ALIPAY_GATEWAY_URL.length + 1));

    const insecure = new FakeTransport();
    await expect(
      outbound(insecure, { returnUrl: "http://web.example.test/pay/return" }).pay(orderRow({ provider: "alipay" }), "page", "203.0.113.9"),
    ).rejects.toSatisfy((error: unknown) => {
      expectApiError(error, 503, "PAYMENT_NOT_CONFIGURED");
      return true;
    });
    expect(insecure.requests).toHaveLength(0);
  });

  it("sync：query 应答映射 Confirmation；trans_currency 空 → CNY", async () => {
    const transport = new FakeTransport();
    transport.enqueue(
      alipaySignedResponse("alipay.trade.query", {
        code: "10000",
        msg: "Success",
        out_trade_no: ORDER_NO,
        trade_no: "2026102322001444555",
        total_amount: "3.00",
        trade_status: "TRADE_SUCCESS",
      }),
    );
    const confirmation = await outbound(transport).sync(orderRow({ provider: "alipay" }));
    expect(confirmation).toEqual({
      provider: "alipay",
      orderId: ORDER_ID,
      transactionId: "2026102322001444555",
      appId: "2021000000000000",
      merchantId: "2088000000000000",
      amountFen: 300,
      currency: "CNY",
      state: "TRADE_SUCCESS",
      refund: false,
    });
  });

  it("refund：四道门（code/fund_change/out_trade_no/refund_fee）任一不满足 → 502", async () => {
    const okTransport = new FakeTransport();
    okTransport.enqueue(
      alipaySignedResponse("alipay.trade.refund", {
        code: "10000",
        msg: "Success",
        fund_change: "Y",
        out_trade_no: ORDER_NO,
        trade_no: "2026102322001444555",
        refund_fee: "3.00",
      }),
    );
    // Java :425-449 —— 退款确认的 orderId 用**带横线的原始 id**（与 query 路径的 uuid 归一化不同）。
    expect(await outbound(okTransport).refund(orderRow({ provider: "alipay", transactionId: "2026102322001444555" }))).toEqual({
      provider: "alipay",
      orderId: ORDER_ID,
      transactionId: "2026102322001444555",
      appId: "2021000000000000",
      merchantId: "2088000000000000",
      amountFen: 300,
      currency: "CNY",
      state: "SUCCESS",
      refund: true,
    });

    const badTransport = new FakeTransport();
    badTransport.enqueue(
      alipaySignedResponse("alipay.trade.refund", {
        code: "10000",
        fund_change: "N",
        out_trade_no: ORDER_NO,
        trade_no: "2026102322001444555",
        refund_fee: "3.00",
      }),
    );
    await expect(
      outbound(badTransport).refund(orderRow({ provider: "alipay", transactionId: "2026102322001444555" })),
    ).rejects.toSatisfy((error: unknown) => {
      expectApiError(error, 502, "PAYMENT_PROVIDER_UNAVAILABLE");
      return true;
    });
  });

  it("code != 10000 → 502；应答签名无效 → 400", async () => {
    const failed = new FakeTransport();
    failed.enqueue(alipaySignedResponse("alipay.trade.query", { code: "40004", msg: "Business Failed" }));
    await expect(outbound(failed).sync(orderRow({ provider: "alipay" }))).rejects.toSatisfy((error: unknown) => {
      expectApiError(error, 502, "PAYMENT_PROVIDER_UNAVAILABLE");
      return true;
    });

    const tampered = new FakeTransport();
    const response = alipaySignedResponse("alipay.trade.query", {
      code: "10000",
      out_trade_no: ORDER_NO,
      trade_no: "2026102322001444555",
      total_amount: "3.00",
      trade_status: "TRADE_SUCCESS",
    });
    const root = JSON.parse(response.body) as Record<string, unknown>;
    root["sign"] = "AAAA" + String(root["sign"]).slice(4);
    tampered.enqueue({ ...response, body: JSON.stringify(root) });
    await expect(outbound(tampered).sync(orderRow({ provider: "alipay" }))).rejects.toSatisfy((error: unknown) => {
      expectApiError(error, 400, "PAYMENT_VERIFICATION_FAILED");
      return true;
    });
  });

  it("verifyAlipayResponse 直接调用也能拒掉被篡改的内层字段（签名覆盖内层全部标量）", () => {
    const node = { code: "10000", out_trade_no: ORDER_NO, total_amount: "3.00" };
    const response = alipaySignedResponse("alipay.trade.query", node);
    const root = JSON.parse(response.body) as Record<string, unknown>;
    (root["alipay_trade_query_response"] as Record<string, string>)["total_amount"] = "9.99";
    expect(() => verifyAlipayResponse("alipay.trade.query", root, alipaySettings())).toThrow(ApiError);
  });
});

describe("生产装配 createConfiguredProviderPort（B8-3c 起 pay/sync/refund 不再 501）", () => {
  it("按订单 provider 分派；未配置渠道仍先 503；注入 fake transport 可离线跑通", async () => {
    const transport = new FakeTransport();
    transport.enqueue(
      wechatSignedResponse(
        JSON.stringify({
          appid: "wx-parity-app",
          mchid: "wx-parity-mch",
          out_trade_no: ORDER_NO,
          transaction_id: "wx-tx-1",
          trade_state: "SUCCESS",
          amount: { total: 300, currency: "CNY" },
        }),
      ),
    );
    const deps: ProviderPortDeps = { transport, nowSeconds: () => NOW_SECONDS, newNonce: () => NONCE };
    const port = createConfiguredProviderPort(paymentsSettings(), deps);
    const confirmation = await port.sync(orderRow({ provider: "wechat" }));
    expect(confirmation.transactionId).toBe("wx-tx-1");

    // 订单渠道与注入响应不匹配时不会静默成功：alipay 分支向同一 fake transport 取响应 → 队列空 → 抛 FakeTransport。
    await expect(port.sync(orderRow({ provider: "alipay" }))).rejects.toThrow("FakeTransport");

    const unconfigured = createConfiguredProviderPort(paymentsSettings({ appId: "" }), deps);
    await expect(unconfigured.sync(orderRow({ provider: "wechat" }))).rejects.toSatisfy((error: unknown) => {
      expectApiError(error, 503, "PAYMENT_NOT_CONFIGURED");
      return true;
    });
  });

  it("OrderService 端到端：pay 返回渠道 payload 后订单仍 PENDING、provider 已落库", async () => {
    const transport = new FakeTransport();
    transport.enqueue(wechatSignedResponse(JSON.stringify({ code_url: "weixin://wxpay/abc" })));
    const port = createConfiguredProviderPort(paymentsSettings(), {
      transport,
      nowSeconds: () => NOW_SECONDS,
      newNonce: () => NONCE,
    });
    const stores = createMemoryOrderStores();
    const service = createOrderService({ stores, providers: port, now: () => new Date(NOW_SECONDS * 1000) });
    // OrderService.java:27-35 的 productId 是 36 位 uuid（service.ts:215 textField(...,36,36)）。
    const product: ProductRow = {
      id: "99999999-8888-7777-6666-555555555555",
      createdAt: new Date(NOW_SECONDS * 1000),
      name: "会员月卡",
      description: "",
      amountFen: 300,
      durationDays: 30,
      enabled: true,
    };
    stores.products.insert(product);
    const principal = { userId: "user-1", role: "USER" } as const;
    const created = service.create(principal, { productId: "99999999-8888-7777-6666-555555555555" });
    const result = await service.payOrder(principal, created.id, { provider: "wechat", scene: "native" }, "203.0.113.9");
    expect(result.payload).toEqual({ codeUrl: "weixin://wxpay/abc" });
    const stored = stores.orders.findById(created.id);
    expect(stored?.provider).toBe("wechat");
    expect(stored?.status).toBe("PENDING");
  });
});
