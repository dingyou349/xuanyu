/**
 * 错误体口径与 Spring 完全一致：{ code, message }（backend/src/main/java/com/horosa/mobile/ApiError.java:28-33，
 * 即 ErrorAdvice#api 返回 Map.of("code", ..., "message", ...)）。状态码与中文文案逐条对齐 ErrorAdvice.java:19-67。
 */
export type ApiErrorCode =
  | "INVALID_INPUT"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "METHOD_NOT_ALLOWED"
  | "BODY_TOO_LARGE"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "CORE_INVALID_RESPONSE"
  | "INTERNAL_ERROR"
  | "NOT_IMPLEMENTED"
  | "PAYMENT_NOT_CONFIGURED"
  | "ORDER_STORAGE_UNAVAILABLE"
  | "PAYMENT_VERIFICATION_FAILED"
  | "MEMBERSHIP_DATA_INCOMPLETE"
  /** ProviderGateway.java:311-313 —— 502 PAYMENT_PROVIDER_UNAVAILABLE「支付渠道无法确认请求」（B8-3c 出站） */
  | "PAYMENT_PROVIDER_UNAVAILABLE"
  /** OrderService.java:109-110 —— 409 ORDER_NOT_PAYABLE（订单状态或渠道不匹配，B8-3b 新增） */
  | "ORDER_NOT_PAYABLE"
  /** OrderService.java:225 —— 409 ORDER_NOT_REFUNDABLE（订单不可退款，B8-3b 新增） */
  | "ORDER_NOT_REFUNDABLE"
  /** AccountService.java:78 —— 409 EMAIL_EXISTS「邮箱已注册」（B8-3a 新增） */
  | "EMAIL_EXISTS"
  | "EMAIL_ADDRESS_INVALID"
  | "EMAIL_DISPOSABLE"
  | "EMAIL_AUTH_DISABLED"
  | "EMAIL_CODE_REQUIRED"
  | "EMAIL_CODE_INVALID"
  | "EMAIL_CODE_COOLDOWN"
  | "EMAIL_DELIVERY_UNAVAILABLE"
  | "EMAIL_VERIFICATION_UNAVAILABLE"
  | "EMAIL_VERIFICATION_PASSWORD_INVALID"
  | "ACCOUNT_MERGE_UNAVAILABLE"
  | "ACCOUNT_MERGE_NOT_AVAILABLE"
  | "ACCOUNT_MERGE_PREVIEW_CHANGED"
  | "ACCOUNT_MERGE_REAUTH_REQUIRED"
  | "ACCOUNT_MERGE_PROVIDER_CONFLICT"
  | "ACCOUNT_MERGE_COMMERCE_REVIEW"
  /** AccountService.java:96-97 —— 429 LOGIN_THROTTLED「登录尝试过多，请稍后重试」（B8-3a 新增） */
  | "LOGIN_THROTTLED"
  /** CoreTransport.java:70 —— 503 CORE_NOT_CONFIGURED「排盘核心未配置」（B8-4） */
  | "CORE_NOT_CONFIGURED"
  /** CoreTransport.java:104-105 —— 504 CORE_TIMEOUT「排盘核心响应超时」（B8-4） */
  | "CORE_TIMEOUT"
  /** CalculationAdmission.java:29-31 —— 429 CALCULATION_THROTTLED「计算请求较多，请稍后重试」（B8-4） */
  | "CALCULATION_THROTTLED"
  /** ChartController.java:186-187 —— 409 SAVE_CONFLICT「保存内容冲突，请使用新的保存请求」（B8-4） */
  | "SAVE_CONFLICT"
  /** ChartController.java:234-236 —— 409 CHART_CONFLICT「记录已更新，请读取最新内容后重试」（B8-4） */
  | "CHART_CONFLICT"
  /** PcSourceRelease.java:28-31 —— 503 PC_SOURCE_NOT_CONFIGURED「完整工作台尚未配置，请完成同源发布后重试」（B8-4） */
  | "PC_SOURCE_NOT_CONFIGURED"
  /** PcSourceRelease.java:40-42 —— 503 PC_SOURCE_RELEASE_INVALID「工作台发布身份无效或计算核心已更新，请重新同步发布」（B8-4） */
  | "PC_SOURCE_RELEASE_INVALID"
  /** AiService.java:141-143 —— 503 AI_NOT_CONFIGURED「AI 服务未配置」（B8-4） */
  | "AI_NOT_CONFIGURED"
  /** AiService.java:127-128 —— 400 AI_SHARE_REQUIRED「请确认共享已预览的命盘事实」（B8-4） */
  | "AI_SHARE_REQUIRED"
  /** AiService.java:130-131 —— 400 AI_PREVIEW_CHANGED「命盘事实已变化，请重新预览」（B8-4） */
  | "AI_PREVIEW_CHANGED"
  /** AiFacts.java:71-72 —— 400 AI_SOURCE_UNSUPPORTED「此存档格式暂不支持 AI 事实提取」（B8-4） */
  | "AI_SOURCE_UNSUPPORTED"
  /** AiFacts.java:49-50 —— 400 AI_SOURCE_INVALID「存档事实无法读取」（B8-4） */
  | "AI_SOURCE_INVALID"
  /** AiService.java:144-145 —— 429 AI_THROTTLED「AI 任务已达限额，请稍后重试」（B8-4） */
  | "AI_THROTTLED"
  /** AiProvider.java:88 —— 502 AI_PROVIDER_ERROR「AI 服务未能完成请求」（B8-4） */
  | "AI_PROVIDER_ERROR"
  /** AiProvider.java:90-95 —— 502 AI_INVALID_RESPONSE / AI_TIMEOUT / AI_INTERRUPTED / AI_UNAVAILABLE（B8-4） */
  | "AI_INVALID_RESPONSE"
  | "AI_TIMEOUT"
  | "AI_INTERRUPTED"
  | "AI_UNAVAILABLE"
  | "AI_HISTORY_UNAVAILABLE"
  | "AI_HISTORY_LIMIT_REACHED"
  | "AI_HISTORY_CAPACITY_REACHED"
  | "AI_CONVERSATION_CONFLICT"
  | "AI_DAILY_QUOTA_EXCEEDED"
  | "AI_QUOTA_UNAVAILABLE"
  | "AI_TRIAL_VERIFICATION_FAILED"
  | "AI_TRIAL_LIMIT_EXCEEDED"
  | "AI_TRIAL_UNAVAILABLE"
  | "AI_MODEL_CATALOG_UNAVAILABLE"
  | "AI_MODEL_NOT_ALLOWED"
  | "AUTH_RATE_LIMITED"
  | "AUTH_THROTTLE_UNAVAILABLE"
  | "OAUTH_NOT_CONFIGURED"
  | "OAUTH_ATTEMPT_EXPIRED"
  | "OAUTH_CONFIRMATION_INVALID"
  | "OAUTH_CANCELLED"
  | "OAUTH_PROVIDER_FAILED"
  | "OAUTH_VERIFIED_EMAIL_REQUIRED"
  | "OAUTH_ACCOUNT_CONFLICT"
  | "OAUTH_LINK_PASSWORD_INVALID"
  | "AVATAR_STORAGE_UNAVAILABLE"
  | "CLOUD_CHART_STORAGE_UNAVAILABLE"
  | "CLOUD_CHART_LIMIT_REACHED"
  | "CLOUD_CHART_CAPACITY_REACHED"
  /** AiService.java:170-172 —— 失败作业的错误码 AI_OWNER_DISABLED（账号停用） */
  | "AI_OWNER_DISABLED";

export interface ApiErrorBody {
  readonly code: ApiErrorCode;
  readonly message: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;

  constructor(status: number, code: ApiErrorCode, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }

  body(): ApiErrorBody {
    return { code: this.code, message: this.message };
  }
}

export const apiErrors = {
  /** ApiError.java:19-21 —— 400 INVALID_INPUT「请求参数不正确」 */
  invalidInput: (): ApiError => new ApiError(400, "INVALID_INPUT", "请求参数不正确"),
  /** ApiError.java:23-25 —— 404 NOT_FOUND「记录不存在」 */
  notFound: (): ApiError => new ApiError(404, "NOT_FOUND", "记录不存在"),
  /** ApiError.java:44-47 —— 409 CONFLICT「记录冲突，请重试」 */
  conflict: (): ApiError => new ApiError(409, "CONFLICT", "记录冲突，请重试"),
  /** ApiError.java:54-57 —— 405 METHOD_NOT_ALLOWED「请求方法不支持」 */
  methodNotAllowed: (): ApiError => new ApiError(405, "METHOD_NOT_ALLOWED", "请求方法不支持"),
  /** ApiError.java:59-62 —— 415 UNSUPPORTED_MEDIA_TYPE「请求格式不支持」 */
  unsupportedMediaType: (): ApiError => new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "请求格式不支持"),
  /** BodyLimitFilter.java:131-140 —— 413 BODY_TOO_LARGE「请求体过大」 */
  bodyTooLarge: (): ApiError => new ApiError(413, "BODY_TOO_LARGE", "请求体过大"),
  /** ApiError.java:64-67 —— 500 INTERNAL_ERROR「服务处理失败」 */
  internal: (): ApiError => new ApiError(500, "INTERNAL_ERROR", "服务处理失败"),
  /** ProviderGateway.java:64-70 —— 503 PAYMENT_NOT_CONFIGURED「商户支付未配置」（B8-2） */
  paymentNotConfigured: (): ApiError => new ApiError(503, "PAYMENT_NOT_CONFIGURED", "商户支付未配置"),
  /** ProviderGateway.java:68-70 —— 400 PAYMENT_VERIFICATION_FAILED「渠道确认信息不匹配或签名无效」（B8-2） */
  paymentVerificationFailed: (): ApiError =>
    new ApiError(400, "PAYMENT_VERIFICATION_FAILED", "渠道确认信息不匹配或签名无效"),
  /** Historical same-plan periods cannot be allocated safely until repaired. */
  membershipDataIncomplete: (): ApiError =>
    new ApiError(503, "MEMBERSHIP_DATA_INCOMPLETE", "会员历史权益数据不完整，暂无法确认付款"),
  /** ProviderGateway.java:311-313 —— 502 PAYMENT_PROVIDER_UNAVAILABLE「支付渠道无法确认请求」（B8-3c 出站） */
  paymentProviderUnavailable: (): ApiError =>
    new ApiError(502, "PAYMENT_PROVIDER_UNAVAILABLE", "支付渠道无法确认请求"),
  /** OrderService.java:109-110 —— 409 ORDER_NOT_PAYABLE「订单不支持支付或渠道不匹配」（B8-3b） */
  orderNotPayable: (): ApiError => new ApiError(409, "ORDER_NOT_PAYABLE", "订单不支持支付或渠道不匹配"),
  /** OrderService.java:225 —— 409 ORDER_NOT_REFUNDABLE「订单不可退款」（B8-3b） */
  orderNotRefundable: (): ApiError => new ApiError(409, "ORDER_NOT_REFUNDABLE", "订单不可退款"),
  /** AccountService.java:78 —— 409 EMAIL_EXISTS「邮箱已注册」（B8-3a） */
  emailExists: (): ApiError => new ApiError(409, "EMAIL_EXISTS", "邮箱已注册"),
  /** AccountService.java:96-97 —— 429 LOGIN_THROTTLED「登录尝试过多，请稍后重试」（B8-3a） */
  loginThrottled: (): ApiError => new ApiError(429, "LOGIN_THROTTLED", "登录尝试过多，请稍后重试"),
  /** CoreTransport.java:70 —— 503 CORE_NOT_CONFIGURED「排盘核心未配置」 */
  coreNotConfigured: (): ApiError => new ApiError(503, "CORE_NOT_CONFIGURED", "排盘核心未配置"),
  /** CoreTransport.java:104-105 —— 504 CORE_TIMEOUT「排盘核心响应超时」 */
  coreTimeout: (): ApiError => new ApiError(504, "CORE_TIMEOUT", "排盘核心响应超时"),
  /** CoreTransport.java:106-107 —— 502 CORE_INVALID_RESPONSE「排盘核心断开或返回无效数据」 */
  coreInvalidResponse: (): ApiError => new ApiError(502, "CORE_INVALID_RESPONSE", "排盘核心断开或返回无效数据"),
  /** CalculationAdmission.java:29-31 —— 429 CALCULATION_THROTTLED「计算请求较多，请稍后重试」 */
  calculationThrottled: (): ApiError => new ApiError(429, "CALCULATION_THROTTLED", "计算请求较多，请稍后重试"),
  /** ChartController.java:186-187 —— 409 SAVE_CONFLICT「保存内容冲突，请使用新的保存请求」 */
  saveConflict: (): ApiError => new ApiError(409, "SAVE_CONFLICT", "保存内容冲突，请使用新的保存请求"),
  /** ChartController.java:234-236 —— 409 CHART_CONFLICT「记录已更新，请读取最新内容后重试」 */
  chartConflict: (): ApiError => new ApiError(409, "CHART_CONFLICT", "记录已更新，请读取最新内容后重试"),
  /** PcSourceRelease.java:28-31 —— 503 PC_SOURCE_NOT_CONFIGURED */
  pcSourceNotConfigured: (): ApiError =>
    new ApiError(503, "PC_SOURCE_NOT_CONFIGURED", "完整工作台尚未配置，请完成同源发布后重试"),
  /** PcSourceRelease.java:40-42 —— 503 PC_SOURCE_RELEASE_INVALID */
  pcSourceReleaseInvalid: (): ApiError =>
    new ApiError(503, "PC_SOURCE_RELEASE_INVALID", "工作台发布身份无效或计算核心已更新，请重新同步发布"),
  /** AiService.java:141-143 —— 503 AI_NOT_CONFIGURED「AI 服务未配置」 */
  aiNotConfigured: (): ApiError => new ApiError(503, "AI_NOT_CONFIGURED", "AI 服务未配置"),
  /** AiService.java:127-128 —— 400 AI_SHARE_REQUIRED「请确认共享已预览的命盘事实」 */
  aiShareRequired: (): ApiError => new ApiError(400, "AI_SHARE_REQUIRED", "请确认共享已预览的命盘事实"),
  /** AiService.java:130-131 —— 400 AI_PREVIEW_CHANGED「命盘事实已变化，请重新预览」 */
  aiPreviewChanged: (): ApiError => new ApiError(400, "AI_PREVIEW_CHANGED", "命盘事实已变化，请重新预览"),
  /** AiFacts.java:71-72 —— 400 AI_SOURCE_UNSUPPORTED「此存档格式暂不支持 AI 事实提取」 */
  aiSourceUnsupported: (): ApiError => new ApiError(400, "AI_SOURCE_UNSUPPORTED", "此存档格式暂不支持 AI 事实提取"),
  /** AiFacts.java:49-50 —— 400 AI_SOURCE_INVALID「存档事实无法读取」 */
  aiSourceInvalid: (): ApiError => new ApiError(400, "AI_SOURCE_INVALID", "存档事实无法读取"),
  /** AiService.java:144-145 —— 429 AI_THROTTLED「AI 任务已达限额，请稍后重试」 */
  aiThrottled: (): ApiError => new ApiError(429, "AI_THROTTLED", "AI 任务已达限额，请稍后重试"),
  /** AiProvider.java:88 —— 502 AI_PROVIDER_ERROR「AI 服务未能完成请求」 */
  aiProviderError: (): ApiError => new ApiError(502, "AI_PROVIDER_ERROR", "AI 服务未能完成请求"),
  /** AiProvider.java:90-95 —— 502 AI_INVALID_RESPONSE「AI 服务未能完成请求」 */
  aiInvalidResponse: (): ApiError => new ApiError(502, "AI_INVALID_RESPONSE", "AI 服务未能完成请求"),
  /** AiProvider.java:90-91 —— 502 AI_TIMEOUT「AI 服务未能完成请求」 */
  aiTimeout: (): ApiError => new ApiError(502, "AI_TIMEOUT", "AI 服务未能完成请求"),
  /** AiProvider.java:92 —— 502 AI_INTERRUPTED「AI 服务未能完成请求」 */
  aiInterrupted: (): ApiError => new ApiError(502, "AI_INTERRUPTED", "AI 服务未能完成请求"),
  /** AiProvider.java:94 —— 502 AI_UNAVAILABLE「AI 服务未能完成请求」 */
  aiUnavailable: (): ApiError => new ApiError(502, "AI_UNAVAILABLE", "AI 服务未能完成请求"),
  /** B8-1 骨架：未迁移端点的显式占位（501 不返回给正式客户端，由 edge 分流，见设计文档 §9.3） */
  notImplemented: (method: string, path: string, batch: string): ApiError =>
    new ApiError(501, "NOT_IMPLEMENTED", `${method} ${path} not migrated (${batch})`),
};

/** Fastify 框架层错误码 → Spring 口径错误体。未识别的 5xx 一律 500 INTERNAL_ERROR（不泄漏堆栈）。 */
export function fromFastifyError(error: unknown): ApiError {
  const fastifyCode = readStringField(error, "code");
  const statusCode = readNumberField(error, "statusCode");
  switch (fastifyCode) {
    case "FST_ERR_CTP_BODY_TOO_LARGE":
      return apiErrors.bodyTooLarge();
    case "FST_ERR_CTP_INVALID_MEDIA_TYPE":
    case "FST_ERR_CTP_UNSUPPORTED_MEDIA_TYPE":
      return apiErrors.unsupportedMediaType();
    case "FST_ERR_CTP_EMPTY_JSON_BODY":
    case "FST_ERR_CTP_INVALID_JSON_BODY":
    case "FST_ERR_CTP_INVALID_CONTENT_LENGTH":
    case "FST_ERR_CTP_INVALID_PARSE":
    case "FST_ERR_BAD_URL":
    case "FST_ERR_VALIDATION":
      return apiErrors.invalidInput();
    default:
      break;
  }
  if (typeof statusCode === "number" && statusCode >= 400 && statusCode < 500) {
    if (statusCode === 413) return apiErrors.bodyTooLarge();
    if (statusCode === 415) return apiErrors.unsupportedMediaType();
    if (statusCode === 405) return apiErrors.methodNotAllowed();
    if (statusCode === 404) return apiErrors.notFound();
    return apiErrors.invalidInput();
  }
  return apiErrors.internal();
}

function readStringField(value: unknown, field: string): string | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const candidate = (value as Record<string, unknown>)[field];
  return typeof candidate === "string" ? candidate : undefined;
}

function readNumberField(value: unknown, field: string): number | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const candidate = (value as Record<string, unknown>)[field];
  return typeof candidate === "number" ? candidate : undefined;
}
