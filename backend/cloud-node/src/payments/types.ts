import type { ApiError } from "../errors.js";

/**
 * 支付渠道确认结果（对齐 backend/src/main/java/com/horosa/mobile/ProviderGateway.java 的
 * `record Confirmation(String provider, String orderId, String transactionId, String appId,
 * String merchantId, int amountFen, String currency, String state, boolean refund)`）。
 * B8-2 只做"验签 + 确认"这一段，订单落库由注入的 PaymentSink 接管（B8-3 接入真实订单服务）。
 */
export interface Confirmation {
  readonly provider: "wechat" | "alipay";
  /** 商户订单号：32 位 hex 原文插入横线后的形态（ProviderGateway.java:76-87 uuid()） */
  readonly orderId: string;
  readonly transactionId: string;
  readonly appId: string;
  readonly merchantId: string;
  /** 渠道金额（分）；微信 amount.total、支付宝 total_amount 转分 */
  readonly amountFen: number;
  readonly currency: string;
  readonly state: string;
  readonly refund: boolean;
}

/** 订单落库端口。B8-3 会把 OrderService.confirm() 的实现注入进来；B8-2 默认 NOOP。 */
export interface PaymentSink {
  confirm(confirmation: Confirmation): Promise<void> | void;
}

/** 占位实现：不落库、不抛错（B8-2 只验证回调语义；真正落库在 B8-3）。 */
export const NOOP_PAYMENT_SINK: PaymentSink = Object.freeze({
  confirm: (_confirmation: Confirmation): void => undefined,
});

/** 仅用于类型层：让 PaymentSink 的拒绝路径与 ApiError 保持同一错误口径。 */
export type PaymentSinkError = ApiError;
