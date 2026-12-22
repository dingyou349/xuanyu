/**
 * 自动生成文件 —— **请勿手改**（手改会被 check:contract 判为 stale）。
 *
 * 生成链：docs/contract/openapi.v1.json
 *   → node scripts/contract/gen-ts-client.mjs → 本文件
 *
 * 请求通过项目统一传输层发送。
 * 响应形状多为 opaque，本客户端不臆造字段；
 * 需要字段级类型时，在业务层用 zod 之类的校验器从 OpaqueJson 收窄。
 */

import { apiOrigin, sendApiRequest } from "../apiTransport";

/** 契约版本（openapi.v1.json info.version）。 */
export const CONTRACT_VERSION = "1.0.0" as const;
/** 契约声明的本机网关地址（OpenAPI servers[0].url）。 */
export const CONTRACT_SERVER = "http://127.0.0.1:8092" as const;
/** /api/v1 自有路由条数（按 method+path 展开，= x-contract.counts.operations）。 */
export const CONTRACT_OPERATION_COUNT = 84 as const;
/** 旧 PC 核心冻结面条数（.artifacts/endpoint-coverage.json 基准）。 */
export const CONTRACT_BASELINE_ENDPOINTS = 162 as const;

/** JSON 值（opaque 体的通用形状）。 */
export type JsonValue = string | number | boolean | null | JsonValue[] | JsonObject;
/** JSON 对象。 */
export interface JsonObject {
  readonly [key: string]: JsonValue;
}
/** 契约未细化字段的自由 JSON（OpenAPI 里 $ref: OpaqueJson）。 */
export type OpaqueJson = JsonValue;
/** 统一错误体。 */
export interface ApiErrorBody {
  readonly code: string;
  readonly message: string;
}

export type HttpMethod = "DELETE" | "GET" | "PATCH" | "POST";

/** 单个 operation 的静态元数据（与 openapi.v1.json 一一对应）。 */
export interface ApiOperation {
  readonly id: string;
  readonly method: HttpMethod;
  /** 路径模板，含 {name} 占位符。 */
  readonly path: string;
  /** 历史操作说明，不代表当前实现位置。 */
  readonly summary: string;
  readonly tags: readonly string[];
  /** Authorization 头的约束：none（不需要）/ optional（可带）/ required。 */
  readonly auth: "none" | "optional" | "required";
  readonly body: "none" | "text" | "json";
  readonly response: "json" | "text";
  /** 成功状态码（多数 200；POST /api/v1/ai/analyses 为 202）。 */
  readonly successCode: string;
  /** 最初提取契约时的历史源码出处，不指向当前实现。 */
  readonly source: string;
}

/** 全部 /api/v1 操作（键 = operationId）。 */
export const API_OPERATIONS = {
  deleteAiAnalysesById: {
    id: "deleteAiAnalysesById",
    method: "DELETE",
    path: "/api/v1/ai/analyses/{id}",
    summary: "AiController#delete",
    tags: ["ai"],
    auth: "optional",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/AiController.java:26",
  },
  deleteAuthOAuthDiscord: {
    id: "deleteAuthOAuthDiscord",
    method: "DELETE",
    path: "/api/v1/auth/oauth/discord",
    summary: "解绑当前账号的 Discord 第三方登录",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  deleteAuthOAuthGithub: {
    id: "deleteAuthOAuthGithub",
    method: "DELETE",
    path: "/api/v1/auth/oauth/github",
    summary: "解绑当前账号的 GitHub 第三方登录",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  deleteAuthOAuthGoogle: {
    id: "deleteAuthOAuthGoogle",
    method: "DELETE",
    path: "/api/v1/auth/oauth/google",
    summary: "解绑当前账号的 Google 第三方登录",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  deleteAuthOAuthLinuxdo: {
    id: "deleteAuthOAuthLinuxdo",
    method: "DELETE",
    path: "/api/v1/auth/oauth/linuxdo",
    summary: "解绑当前账号的 LINUX DO 第三方登录",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  deleteAuthOAuthQq: {
    id: "deleteAuthOAuthQq",
    method: "DELETE",
    path: "/api/v1/auth/oauth/qq",
    summary: "解绑当前账号的 QQ 第三方登录",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  deleteAuthSessionById: {
    id: "deleteAuthSessionById",
    method: "DELETE",
    path: "/api/v1/auth/sessions/{id}",
    summary: "下线当前账号名下的指定设备会话",
    tags: ["auth"],
    auth: "none",
    body: "none",
    response: "json",
    successCode: "200",
    source: "",
  },
  deleteChartsById: {
    id: "deleteChartsById",
    method: "DELETE",
    path: "/api/v1/charts/{id}",
    summary: "ChartController#delete",
    tags: ["charts"],
    auth: "optional",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/ChartController.java:243",
  },
  getAdminOrders: {
    id: "getAdminOrders",
    method: "GET",
    path: "/api/v1/admin/orders",
    summary: "AdminController#orders",
    tags: ["admin"],
    auth: "optional",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/AdminController.java:48",
  },
  getAdminUsers: {
    id: "getAdminUsers",
    method: "GET",
    path: "/api/v1/admin/users",
    summary: "AdminController#users",
    tags: ["admin"],
    auth: "optional",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/AdminController.java:22",
  },
  getAiAnalyses: {
    id: "getAiAnalyses",
    method: "GET",
    path: "/api/v1/ai/analyses",
    summary: "AiController#list",
    tags: ["ai"],
    auth: "optional",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/AiController.java:24",
  },
  getAiAnalysesById: {
    id: "getAiAnalysesById",
    method: "GET",
    path: "/api/v1/ai/analyses/{id}",
    summary: "AiController#get",
    tags: ["ai"],
    auth: "optional",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/AiController.java:25",
  },
  getAiConversations: {
    id: "getAiConversations",
    method: "GET",
    path: "/api/v1/ai/conversations",
    summary: "AiConversationController#list",
    tags: ["ai"],
    auth: "optional",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/AiConversationController.java:17",
  },
  getAiStatus: {
    id: "getAiStatus",
    method: "GET",
    path: "/api/v1/ai/status",
    summary: "AiController#status",
    tags: ["ai"],
    auth: "optional",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/AiController.java:19",
  },
  getAuthEmailStatus: {
    id: "getAuthEmailStatus",
    method: "GET",
    path: "/api/v1/auth/email/status",
    summary: "读取邮箱验证码能力与当前会话的邮箱验证状态",
    tags: ["auth"],
    auth: "none",
    body: "none",
    response: "json",
    successCode: "200",
    source: "",
  },
  getAuthOAuthDiscordCallback: {
    id: "getAuthOAuthDiscordCallback",
    method: "GET",
    path: "/api/v1/auth/oauth/discord/callback",
    summary: "完成 Discord 授权回调",
    tags: ["auth"],
    auth: "none",
    body: "none",
    response: "text",
    successCode: "200",
    source: "",
  },
  getAuthOAuthGithubCallback: {
    id: "getAuthOAuthGithubCallback",
    method: "GET",
    path: "/api/v1/auth/oauth/github/callback",
    summary: "完成 GitHub 授权回调",
    tags: ["auth"],
    auth: "none",
    body: "none",
    response: "text",
    successCode: "200",
    source: "",
  },
  getAuthOAuthGoogleCallback: {
    id: "getAuthOAuthGoogleCallback",
    method: "GET",
    path: "/api/v1/auth/oauth/google/callback",
    summary: "完成 Google 授权回调",
    tags: ["auth"],
    auth: "none",
    body: "none",
    response: "text",
    successCode: "200",
    source: "",
  },
  getAuthOAuthLinuxdoCallback: {
    id: "getAuthOAuthLinuxdoCallback",
    method: "GET",
    path: "/api/v1/auth/oauth/linuxdo/callback",
    summary: "完成 LINUX DO 授权回调",
    tags: ["auth"],
    auth: "none",
    body: "none",
    response: "text",
    successCode: "200",
    source: "",
  },
  getAuthOAuthProviders: {
    id: "getAuthOAuthProviders",
    method: "GET",
    path: "/api/v1/auth/oauth/providers",
    summary: "读取第三方登录能力与当前绑定状态",
    tags: ["auth"],
    auth: "none",
    body: "none",
    response: "json",
    successCode: "200",
    source: "",
  },
  getAuthOAuthQqCallback: {
    id: "getAuthOAuthQqCallback",
    method: "GET",
    path: "/api/v1/auth/oauth/qq/callback",
    summary: "完成 QQ 授权回调",
    tags: ["auth"],
    auth: "none",
    body: "none",
    response: "text",
    successCode: "200",
    source: "",
  },
  getAuthSessions: {
    id: "getAuthSessions",
    method: "GET",
    path: "/api/v1/auth/sessions",
    summary: "查询当前账号的已登录活跃设备会话列表",
    tags: ["auth"],
    auth: "none",
    body: "none",
    response: "json",
    successCode: "200",
    source: "",
  },
  getAuthSmsStatus: {
    id: "getAuthSmsStatus",
    method: "GET",
    path: "/api/v1/auth/sms/status",
    summary: "查询阿里云短信验证码登录与手机号绑定状态",
    tags: ["auth"],
    auth: "none",
    body: "none",
    response: "json",
    successCode: "200",
    source: "",
  },
  getCharts: {
    id: "getCharts",
    method: "GET",
    path: "/api/v1/charts",
    summary: "ChartController#list",
    tags: ["charts"],
    auth: "optional",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/ChartController.java:108",
  },
  getChartsById: {
    id: "getChartsById",
    method: "GET",
    path: "/api/v1/charts/{id}",
    summary: "ChartController#get",
    tags: ["charts"],
    auth: "optional",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/ChartController.java:216",
  },
  getChartsSummaries: {
    id: "getChartsSummaries",
    method: "GET",
    path: "/api/v1/charts/summaries",
    summary: "ChartController#summaries",
    tags: ["charts"],
    auth: "optional",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/ChartController.java:63",
  },
  getHealth: {
    id: "getHealth",
    method: "GET",
    path: "/api/v1/health",
    summary: "ChartController#health",
    tags: ["health"],
    auth: "none",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/ChartController.java:36",
  },
  getMe: {
    id: "getMe",
    method: "GET",
    path: "/api/v1/me",
    summary: "AccountController#me",
    tags: ["me"],
    auth: "optional",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/AccountController.java:38",
  },
  getMeAvatar: {
    id: "getMeAvatar",
    method: "GET",
    path: "/api/v1/me/avatar",
    summary: "读取当前账号头像",
    tags: ["me"],
    auth: "none",
    body: "none",
    response: "json",
    successCode: "200",
    source: "",
  },
  getMeEntitlements: {
    id: "getMeEntitlements",
    method: "GET",
    path: "/api/v1/me/entitlements",
    summary: "OrderController#entitlements",
    tags: ["me"],
    auth: "optional",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/OrderController.java:66",
  },
  getModules: {
    id: "getModules",
    method: "GET",
    path: "/api/v1/modules",
    summary: "ChartController#modules",
    tags: ["modules"],
    auth: "none",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/ChartController.java:58",
  },
  getOrders: {
    id: "getOrders",
    method: "GET",
    path: "/api/v1/orders",
    summary: "OrderController#list",
    tags: ["orders"],
    auth: "optional",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/OrderController.java:30",
  },
  getOrdersById: {
    id: "getOrdersById",
    method: "GET",
    path: "/api/v1/orders/{id}",
    summary: "OrderController#get",
    tags: ["orders"],
    auth: "optional",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/OrderController.java:35",
  },
  getPcSourceRelease: {
    id: "getPcSourceRelease",
    method: "GET",
    path: "/api/v1/pc-source/release",
    summary: "PcSourceController#release",
    tags: ["pc-source"],
    auth: "none",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/PcSourceController.java:31",
  },
  getProducts: {
    id: "getProducts",
    method: "GET",
    path: "/api/v1/products",
    summary: "OrderController#products",
    tags: ["products"],
    auth: "none",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/OrderController.java:19",
  },
  patchAdminUsersById: {
    id: "patchAdminUsersById",
    method: "PATCH",
    path: "/api/v1/admin/users/{id}",
    summary: "AdminController#status",
    tags: ["admin"],
    auth: "optional",
    body: "json",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/AdminController.java:30",
  },
  patchChartsById: {
    id: "patchChartsById",
    method: "PATCH",
    path: "/api/v1/charts/{id}",
    summary: "ChartController#patch",
    tags: ["charts"],
    auth: "optional",
    body: "json",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/ChartController.java:222",
  },
  patchMe: {
    id: "patchMe",
    method: "PATCH",
    path: "/api/v1/me",
    summary: "修改当前登录用户的显示昵称",
    tags: ["me"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  patchMeAvatar: {
    id: "patchMeAvatar",
    method: "PATCH",
    path: "/api/v1/me/avatar",
    summary: "设置当前账号头像",
    tags: ["me"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAdminOrdersByIdRefund: {
    id: "postAdminOrdersByIdRefund",
    method: "POST",
    path: "/api/v1/admin/orders/{id}/refund",
    summary: "OrderController#refund",
    tags: ["admin"],
    auth: "optional",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/OrderController.java:71",
  },
  postAdminProducts: {
    id: "postAdminProducts",
    method: "POST",
    path: "/api/v1/admin/products",
    summary: "AdminController#product",
    tags: ["admin"],
    auth: "optional",
    body: "json",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/AdminController.java:56",
  },
  postAiAnalyses: {
    id: "postAiAnalyses",
    method: "POST",
    path: "/api/v1/ai/analyses",
    summary: "AiController#submit",
    tags: ["ai"],
    auth: "optional",
    body: "json",
    response: "json",
    successCode: "202",
    source: "backend/src/main/java/com/horosa/mobile/AiController.java:21",
  },
  postAiChatStream: {
    id: "postAiChatStream",
    method: "POST",
    path: "/api/v1/ai/chat/stream",
    summary: "AiController#chat",
    tags: ["ai"],
    auth: "optional",
    body: "json",
    response: "text",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/AiController.java:27",
  },
  postAiConversationsById: {
    id: "postAiConversationsById",
    method: "POST",
    path: "/api/v1/ai/conversations/{id}",
    summary: "AiConversationController#save",
    tags: ["ai"],
    auth: "optional",
    body: "json",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/AiConversationController.java:22",
  },
  postAiPreview: {
    id: "postAiPreview",
    method: "POST",
    path: "/api/v1/ai/preview",
    summary: "AiController#preview",
    tags: ["ai"],
    auth: "optional",
    body: "json",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/AiController.java:20",
  },
  postAuthAccountMergeConfirm: {
    id: "postAuthAccountMergeConfirm",
    method: "POST",
    path: "/api/v1/auth/account/merge/confirm",
    summary: "确认合并登录方式和云档案",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthAccountMergePreview: {
    id: "postAuthAccountMergePreview",
    method: "POST",
    path: "/api/v1/auth/account/merge/preview",
    summary: "验证双方会话并预览合并",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthEmailCode: {
    id: "postAuthEmailCode",
    method: "POST",
    path: "/api/v1/auth/email/code",
    summary: "请求一次性邮箱验证码，匿名请求使用统一回执",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthEmailComplete: {
    id: "postAuthEmailComplete",
    method: "POST",
    path: "/api/v1/auth/email/complete",
    summary: "验证并消费邮箱验证码，按用途签发会话或确认邮箱",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthLogin: {
    id: "postAuthLogin",
    method: "POST",
    path: "/api/v1/auth/login",
    summary: "AccountController#login",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/AccountController.java:22",
  },
  postAuthLogout: {
    id: "postAuthLogout",
    method: "POST",
    path: "/api/v1/auth/logout",
    summary: "AccountController#logout",
    tags: ["auth"],
    auth: "optional",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/AccountController.java:32",
  },
  postAuthLogoutAll: {
    id: "postAuthLogoutAll",
    method: "POST",
    path: "/api/v1/auth/logout-all",
    summary: "注销当前账号在全部设备上的活跃会话",
    tags: ["auth"],
    auth: "none",
    body: "none",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthOAuthDiscordApprove: {
    id: "postAuthOAuthDiscordApprove",
    method: "POST",
    path: "/api/v1/auth/oauth/discord/approve",
    summary: "跨浏览器一键确认或取消 Discord 授权",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthOAuthDiscordFinish: {
    id: "postAuthOAuthDiscordFinish",
    method: "POST",
    path: "/api/v1/auth/oauth/discord/finish",
    summary: "读取授权状态或完成登录与绑定",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthOAuthDiscordStart: {
    id: "postAuthOAuthDiscordStart",
    method: "POST",
    path: "/api/v1/auth/oauth/discord/start",
    summary: "发起 Discord 登录或绑定",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthOAuthGithubApprove: {
    id: "postAuthOAuthGithubApprove",
    method: "POST",
    path: "/api/v1/auth/oauth/github/approve",
    summary: "跨浏览器一键确认或取消 GitHub 授权",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthOAuthGithubFinish: {
    id: "postAuthOAuthGithubFinish",
    method: "POST",
    path: "/api/v1/auth/oauth/github/finish",
    summary: "读取授权状态或完成登录与绑定",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthOAuthGithubStart: {
    id: "postAuthOAuthGithubStart",
    method: "POST",
    path: "/api/v1/auth/oauth/github/start",
    summary: "发起 GitHub 登录或绑定",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthOAuthGoogleApprove: {
    id: "postAuthOAuthGoogleApprove",
    method: "POST",
    path: "/api/v1/auth/oauth/google/approve",
    summary: "跨浏览器一键确认或取消 Google 授权",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthOAuthGoogleFinish: {
    id: "postAuthOAuthGoogleFinish",
    method: "POST",
    path: "/api/v1/auth/oauth/google/finish",
    summary: "读取授权状态或完成登录与绑定",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthOAuthGoogleStart: {
    id: "postAuthOAuthGoogleStart",
    method: "POST",
    path: "/api/v1/auth/oauth/google/start",
    summary: "发起 Google 登录或绑定",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthOAuthLinuxdoApprove: {
    id: "postAuthOAuthLinuxdoApprove",
    method: "POST",
    path: "/api/v1/auth/oauth/linuxdo/approve",
    summary: "跨浏览器一键确认或取消 LINUX DO 授权",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthOAuthLinuxdoFinish: {
    id: "postAuthOAuthLinuxdoFinish",
    method: "POST",
    path: "/api/v1/auth/oauth/linuxdo/finish",
    summary: "读取授权状态或完成登录与绑定",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthOAuthLinuxdoStart: {
    id: "postAuthOAuthLinuxdoStart",
    method: "POST",
    path: "/api/v1/auth/oauth/linuxdo/start",
    summary: "发起 LINUX DO 登录或绑定",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthOAuthQqApprove: {
    id: "postAuthOAuthQqApprove",
    method: "POST",
    path: "/api/v1/auth/oauth/qq/approve",
    summary: "跨浏览器一键确认或取消 QQ 授权",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthOAuthQqFinish: {
    id: "postAuthOAuthQqFinish",
    method: "POST",
    path: "/api/v1/auth/oauth/qq/finish",
    summary: "读取授权状态或完成登录与绑定",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthOAuthQqStart: {
    id: "postAuthOAuthQqStart",
    method: "POST",
    path: "/api/v1/auth/oauth/qq/start",
    summary: "发起 QQ 登录或绑定",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthPassword: {
    id: "postAuthPassword",
    method: "POST",
    path: "/api/v1/auth/password",
    summary: "已登录账号验证当前密码并修改登录密码，撤销其他旧会话并签发新会话",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthRefresh: {
    id: "postAuthRefresh",
    method: "POST",
    path: "/api/v1/auth/refresh",
    summary: "AccountController#refresh",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/AccountController.java:27",
  },
  postAuthRegister: {
    id: "postAuthRegister",
    method: "POST",
    path: "/api/v1/auth/register",
    summary: "AccountController#register",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/AccountController.java:17",
  },
  postAuthSessionsRevokeOthers: {
    id: "postAuthSessionsRevokeOthers",
    method: "POST",
    path: "/api/v1/auth/sessions/revoke-others",
    summary: "注销除当前设备外的全部其他活跃会话",
    tags: ["auth"],
    auth: "none",
    body: "none",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthSmsCode: {
    id: "postAuthSmsCode",
    method: "POST",
    path: "/api/v1/auth/sms/code",
    summary: "请求一次性短信验证码（登录/绑定手机号/更换手机号）",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthSmsComplete: {
    id: "postAuthSmsComplete",
    method: "POST",
    path: "/api/v1/auth/sms/complete",
    summary: "校验短信验证码并完成一键登录/注册或绑定/更换手机号",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postAuthUsername: {
    id: "postAuthUsername",
    method: "POST",
    path: "/api/v1/auth/username",
    summary: "已登录账号绑定或修改唯一用户名（首次绑定免密码，修改已绑定用户名需校验当前密码）",
    tags: ["auth"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "",
  },
  postCharts: {
    id: "postCharts",
    method: "POST",
    path: "/api/v1/charts",
    summary: "ChartController#save",
    tags: ["charts"],
    auth: "optional",
    body: "json",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/ChartController.java:118",
  },
  postChartsCalculate: {
    id: "postChartsCalculate",
    method: "POST",
    path: "/api/v1/charts/calculate",
    summary: "ChartController#calculate",
    tags: ["charts"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/ChartController.java:49",
  },
  postOrders: {
    id: "postOrders",
    method: "POST",
    path: "/api/v1/orders",
    summary: "OrderController#create",
    tags: ["orders"],
    auth: "optional",
    body: "json",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/OrderController.java:24",
  },
  postOrdersByIdPay: {
    id: "postOrdersByIdPay",
    method: "POST",
    path: "/api/v1/orders/{id}/pay",
    summary: "OrderController#pay",
    tags: ["orders"],
    auth: "optional",
    body: "json",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/OrderController.java:41",
  },
  postOrdersByIdSync: {
    id: "postOrdersByIdSync",
    method: "POST",
    path: "/api/v1/orders/{id}/sync",
    summary: "OrderController#sync",
    tags: ["orders"],
    auth: "optional",
    body: "none",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/OrderController.java:60",
  },
  postPaymentsAlipayNotify: {
    id: "postPaymentsAlipayNotify",
    method: "POST",
    path: "/api/v1/payments/alipay/notify",
    summary: "OrderController#alipay",
    tags: ["payments"],
    auth: "none",
    body: "none",
    response: "text",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/OrderController.java:88",
  },
  postPaymentsWechatNotify: {
    id: "postPaymentsWechatNotify",
    method: "POST",
    path: "/api/v1/payments/wechat/notify",
    summary: "OrderController#wechat",
    tags: ["payments"],
    auth: "none",
    body: "text",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/OrderController.java:77",
  },
  postPcOperations: {
    id: "postPcOperations",
    method: "POST",
    path: "/api/v1/pc/operations",
    summary: "PcOperationController#execute",
    tags: ["pc"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/PcOperationController.java:19",
  },
  postPredictNative: {
    id: "postPredictNative",
    method: "POST",
    path: "/api/v1/predict/native",
    summary: "PredictiveController#nativePredictive",
    tags: ["predict"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/PredictiveController.java:151",
  },
  postPredictPd: {
    id: "postPredictPd",
    method: "POST",
    path: "/api/v1/predict/pd",
    summary: "PredictiveController#primaryDirections",
    tags: ["predict"],
    auth: "none",
    body: "json",
    response: "json",
    successCode: "200",
    source: "backend/src/main/java/com/horosa/mobile/PredictiveController.java:46",
  },
} as const satisfies Record<string, ApiOperation>;

/** operationId 字面量联合。 */
export type ApiOperationId = keyof typeof API_OPERATIONS;

/** 路径模板常量（{name} 需由 resolveApiPath 填充）。 */
export const API_PATHS = {
  deleteAiAnalysesById: "/api/v1/ai/analyses/{id}",
  deleteAuthOAuthDiscord: "/api/v1/auth/oauth/discord",
  deleteAuthOAuthGithub: "/api/v1/auth/oauth/github",
  deleteAuthOAuthGoogle: "/api/v1/auth/oauth/google",
  deleteAuthOAuthLinuxdo: "/api/v1/auth/oauth/linuxdo",
  deleteAuthOAuthQq: "/api/v1/auth/oauth/qq",
  deleteAuthSessionById: "/api/v1/auth/sessions/{id}",
  deleteChartsById: "/api/v1/charts/{id}",
  getAdminOrders: "/api/v1/admin/orders",
  getAdminUsers: "/api/v1/admin/users",
  getAiAnalyses: "/api/v1/ai/analyses",
  getAiAnalysesById: "/api/v1/ai/analyses/{id}",
  getAiConversations: "/api/v1/ai/conversations",
  getAiStatus: "/api/v1/ai/status",
  getAuthEmailStatus: "/api/v1/auth/email/status",
  getAuthOAuthDiscordCallback: "/api/v1/auth/oauth/discord/callback",
  getAuthOAuthGithubCallback: "/api/v1/auth/oauth/github/callback",
  getAuthOAuthGoogleCallback: "/api/v1/auth/oauth/google/callback",
  getAuthOAuthLinuxdoCallback: "/api/v1/auth/oauth/linuxdo/callback",
  getAuthOAuthProviders: "/api/v1/auth/oauth/providers",
  getAuthOAuthQqCallback: "/api/v1/auth/oauth/qq/callback",
  getAuthSessions: "/api/v1/auth/sessions",
  getAuthSmsStatus: "/api/v1/auth/sms/status",
  getCharts: "/api/v1/charts",
  getChartsById: "/api/v1/charts/{id}",
  getChartsSummaries: "/api/v1/charts/summaries",
  getHealth: "/api/v1/health",
  getMe: "/api/v1/me",
  getMeAvatar: "/api/v1/me/avatar",
  getMeEntitlements: "/api/v1/me/entitlements",
  getModules: "/api/v1/modules",
  getOrders: "/api/v1/orders",
  getOrdersById: "/api/v1/orders/{id}",
  getPcSourceRelease: "/api/v1/pc-source/release",
  getProducts: "/api/v1/products",
  patchAdminUsersById: "/api/v1/admin/users/{id}",
  patchChartsById: "/api/v1/charts/{id}",
  patchMe: "/api/v1/me",
  patchMeAvatar: "/api/v1/me/avatar",
  postAdminOrdersByIdRefund: "/api/v1/admin/orders/{id}/refund",
  postAdminProducts: "/api/v1/admin/products",
  postAiAnalyses: "/api/v1/ai/analyses",
  postAiChatStream: "/api/v1/ai/chat/stream",
  postAiConversationsById: "/api/v1/ai/conversations/{id}",
  postAiPreview: "/api/v1/ai/preview",
  postAuthAccountMergeConfirm: "/api/v1/auth/account/merge/confirm",
  postAuthAccountMergePreview: "/api/v1/auth/account/merge/preview",
  postAuthEmailCode: "/api/v1/auth/email/code",
  postAuthEmailComplete: "/api/v1/auth/email/complete",
  postAuthLogin: "/api/v1/auth/login",
  postAuthLogout: "/api/v1/auth/logout",
  postAuthLogoutAll: "/api/v1/auth/logout-all",
  postAuthOAuthDiscordApprove: "/api/v1/auth/oauth/discord/approve",
  postAuthOAuthDiscordFinish: "/api/v1/auth/oauth/discord/finish",
  postAuthOAuthDiscordStart: "/api/v1/auth/oauth/discord/start",
  postAuthOAuthGithubApprove: "/api/v1/auth/oauth/github/approve",
  postAuthOAuthGithubFinish: "/api/v1/auth/oauth/github/finish",
  postAuthOAuthGithubStart: "/api/v1/auth/oauth/github/start",
  postAuthOAuthGoogleApprove: "/api/v1/auth/oauth/google/approve",
  postAuthOAuthGoogleFinish: "/api/v1/auth/oauth/google/finish",
  postAuthOAuthGoogleStart: "/api/v1/auth/oauth/google/start",
  postAuthOAuthLinuxdoApprove: "/api/v1/auth/oauth/linuxdo/approve",
  postAuthOAuthLinuxdoFinish: "/api/v1/auth/oauth/linuxdo/finish",
  postAuthOAuthLinuxdoStart: "/api/v1/auth/oauth/linuxdo/start",
  postAuthOAuthQqApprove: "/api/v1/auth/oauth/qq/approve",
  postAuthOAuthQqFinish: "/api/v1/auth/oauth/qq/finish",
  postAuthOAuthQqStart: "/api/v1/auth/oauth/qq/start",
  postAuthPassword: "/api/v1/auth/password",
  postAuthRefresh: "/api/v1/auth/refresh",
  postAuthRegister: "/api/v1/auth/register",
  postAuthSessionsRevokeOthers: "/api/v1/auth/sessions/revoke-others",
  postAuthSmsCode: "/api/v1/auth/sms/code",
  postAuthSmsComplete: "/api/v1/auth/sms/complete",
  postAuthUsername: "/api/v1/auth/username",
  postCharts: "/api/v1/charts",
  postChartsCalculate: "/api/v1/charts/calculate",
  postOrders: "/api/v1/orders",
  postOrdersByIdPay: "/api/v1/orders/{id}/pay",
  postOrdersByIdSync: "/api/v1/orders/{id}/sync",
  postPaymentsAlipayNotify: "/api/v1/payments/alipay/notify",
  postPaymentsWechatNotify: "/api/v1/payments/wechat/notify",
  postPcOperations: "/api/v1/pc/operations",
  postPredictNative: "/api/v1/predict/native",
  postPredictPd: "/api/v1/predict/pd",
} as const satisfies Record<ApiOperationId, `/${string}`>;

/** 需要 JSON 请求体的 operationId。 */
export type JsonBodyOperationId = "deleteAuthOAuthDiscord" | "deleteAuthOAuthGithub" | "deleteAuthOAuthGoogle" | "deleteAuthOAuthLinuxdo" | "deleteAuthOAuthQq" | "patchAdminUsersById" | "patchChartsById" | "patchMe" | "patchMeAvatar" | "postAdminProducts" | "postAiAnalyses" | "postAiChatStream" | "postAiConversationsById" | "postAiPreview" | "postAuthAccountMergeConfirm" | "postAuthAccountMergePreview" | "postAuthEmailCode" | "postAuthEmailComplete" | "postAuthLogin" | "postAuthOAuthDiscordApprove" | "postAuthOAuthDiscordFinish" | "postAuthOAuthDiscordStart" | "postAuthOAuthGithubApprove" | "postAuthOAuthGithubFinish" | "postAuthOAuthGithubStart" | "postAuthOAuthGoogleApprove" | "postAuthOAuthGoogleFinish" | "postAuthOAuthGoogleStart" | "postAuthOAuthLinuxdoApprove" | "postAuthOAuthLinuxdoFinish" | "postAuthOAuthLinuxdoStart" | "postAuthOAuthQqApprove" | "postAuthOAuthQqFinish" | "postAuthOAuthQqStart" | "postAuthPassword" | "postAuthRefresh" | "postAuthRegister" | "postAuthSmsCode" | "postAuthSmsComplete" | "postAuthUsername" | "postCharts" | "postChartsCalculate" | "postOrders" | "postOrdersByIdPay" | "postPcOperations" | "postPredictNative" | "postPredictPd";
/** 需要原始文本请求体的 operationId（第三方回调报文）。 */
export type TextBodyOperationId = "postPaymentsWechatNotify";
/** 无请求体的 operationId。 */
export type NoBodyOperationId = "deleteAiAnalysesById" | "deleteAuthSessionById" | "deleteChartsById" | "getAdminOrders" | "getAdminUsers" | "getAiAnalyses" | "getAiAnalysesById" | "getAiConversations" | "getAiStatus" | "getAuthEmailStatus" | "getAuthOAuthDiscordCallback" | "getAuthOAuthGithubCallback" | "getAuthOAuthGoogleCallback" | "getAuthOAuthLinuxdoCallback" | "getAuthOAuthProviders" | "getAuthOAuthQqCallback" | "getAuthSessions" | "getAuthSmsStatus" | "getCharts" | "getChartsById" | "getChartsSummaries" | "getHealth" | "getMe" | "getMeAvatar" | "getMeEntitlements" | "getModules" | "getOrders" | "getOrdersById" | "getPcSourceRelease" | "getProducts" | "postAdminOrdersByIdRefund" | "postAuthLogout" | "postAuthLogoutAll" | "postAuthSessionsRevokeOthers" | "postOrdersByIdSync" | "postPaymentsAlipayNotify";
/** 返回 text/plain 的 operationId（支付宝回调回 "success"）。 */
export type TextResponseOperationId = "getAuthOAuthDiscordCallback" | "getAuthOAuthGithubCallback" | "getAuthOAuthGoogleCallback" | "getAuthOAuthLinuxdoCallback" | "getAuthOAuthQqCallback" | "postAiChatStream" | "postPaymentsAlipayNotify";
/** 强制要求 Authorization 的 operationId（当前实现全部 required=false，故为空集合）。 */
export type AuthRequiredOperationId = never;

/** 按 operationId 分派请求体类型。 */
export type ApiRequestBodyOf<P extends ApiOperationId> = P extends JsonBodyOperationId
  ? OpaqueJson
  : P extends TextBodyOperationId
    ? string
    : undefined;

/** 按 operationId 分派成功响应体类型。 */
export type ApiResponseBodyOf<P extends ApiOperationId> = P extends TextResponseOperationId ? string : OpaqueJson;

/** HTTP 非 2xx（apiJson）或契约违规（缺路径参数/缺必需请求体）时抛出。 */
export class ApiContractError extends Error {
  readonly operationId: string;
  readonly status: number;
  readonly body: unknown;

  constructor(operationId: string, status: number, body: unknown, message?: string) {
    super(message ?? "API " + operationId + " 失败（HTTP " + status + "）");
    this.name = "ApiContractError";
    this.operationId = operationId;
    this.status = status;
    this.body = body;
  }
}

/** 路径参数（{name} 占位符的值）。 */
export type ApiPathParams = Readonly<Record<string, string | number | boolean>>;

/** 用参数填充路径模板；缺失参数直接抛错（不发出半成品请求）。 */
export function resolveApiPath(id: ApiOperationId, params: ApiPathParams = {}): string {
  const template: string = API_PATHS[id];
  return template.replace(/\{([^}]+)\}/g, (_match: string, key: string) => {
    const value = params[key];
    if (value === undefined) throw new ApiContractError(id, 0, null, "缺少路径参数 " + key + "（" + id + "）");
    return encodeURIComponent(String(value));
  });
}

export interface ApiRequestInit<P extends ApiOperationId> {
  /** 服务地址；默认使用统一 API 配置。 */
  readonly baseUrl?: string;
  /** Bearer 令牌（不带前缀，只传 token 本体）。 */
  readonly token?: string | null;
  /** 路径参数。 */
  readonly params?: ApiPathParams;
  /** 查询串参数（undefined 会被丢弃）。 */
  readonly query?: Readonly<Record<string, string | number | boolean | undefined>>;
  /** 请求体：按 operationId 分派（JSON 体 / 文本体 / 无体）。 */
  readonly body?: ApiRequestBodyOf<P>;
  readonly signal?: AbortSignal;
  readonly headers?: Readonly<Record<string, string>>;
}

export interface ApiResponseResult<P extends ApiOperationId> {
  readonly operationId: P;
  readonly status: number;
  readonly ok: boolean;
  readonly headers: Headers;
  readonly data: ApiResponseBodyOf<P>;
}

function buildUrl<P extends ApiOperationId>(id: P, init: ApiRequestInit<P>): string {
  const base = (init.baseUrl ?? apiOrigin()).replace(/\/+$/, "");
  const path = resolveApiPath(id, init.params);
  const search = new URLSearchParams();
  const query = init.query ?? {};
  for (const key of Object.keys(query)) {
    const value = query[key];
    if (value !== undefined) search.append(key, String(value));
  }
  const suffix = search.toString() === "" ? "" : "?" + search.toString();
  return base + path + suffix;
}

/**
 * 按契约发一次请求。**不因 HTTP 4xx/5xx 抛错**（交给调用方判断 status）；
 * 只在契约违规（缺路径参数、GET 带了 body）时抛 ApiContractError。
 */
export async function apiRequest<P extends ApiOperationId>(
  id: P,
  init: ApiRequestInit<P> = {},
): Promise<ApiResponseResult<P>> {
  const operation = API_OPERATIONS[id];
  const headers: Record<string, string> = { ...(init.headers ?? {}) };
  if (init.token) headers.Authorization = "Bearer " + init.token;

  let body: BodyInit | undefined;
  if (operation.body === "json") {
    if (init.body === undefined) throw new ApiContractError(id, 0, null, "缺少请求体（" + id + "）");
    headers["Content-Type"] = headers["Content-Type"] ?? "application/json";
    body = JSON.stringify(init.body);
  } else if (operation.body === "text") {
    if (typeof init.body !== "string") throw new ApiContractError(id, 0, null, "请求体必须是字符串（" + id + "）");
    headers["Content-Type"] = headers["Content-Type"] ?? "text/plain;charset=UTF-8";
    body = init.body;
  }

  const response = await sendApiRequest(buildUrl(id, init), {
    method: operation.method,
    headers,
    body,
    signal: init.signal,
  });

  const raw = await response.text();
  const isJson = (response.headers.get("Content-Type") ?? "").includes("json");
  let data: unknown = raw;
  if (isJson && raw !== "") {
    try {
      data = JSON.parse(raw);
    } catch {
      data = raw;
    }
  }
  return {
    operationId: id,
    status: response.status,
    ok: response.ok,
    headers: response.headers,
    data: data as ApiResponseBodyOf<P>,
  };
}

/**
 * 语义化封装：2xx 返回 data；否则抛 ApiContractError（body 为错误体，通常是 ApiErrorBody）。
 */
export async function apiJson<P extends ApiOperationId>(
  id: P,
  init: ApiRequestInit<P> = {},
): Promise<ApiResponseBodyOf<P>> {
  const result = await apiRequest(id, init);
  if (!result.ok)
    throw new ApiContractError(id, result.status, result.data, "API " + id + " 失败（HTTP " + result.status + "）");
  return result.data;
}

